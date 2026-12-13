"""AgentVault single-user, loopback-only simulation."""
from planner import propose
from datetime import datetime, timezone
from copy import deepcopy
import hashlib, json, sqlite3, uuid
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'sessions.sqlite'
ACTIONS = [('Read project brief',2),('Export private note',1),
           ('Update draft',4),('Render report',9)]

PRIVATE_FIELDS = {1: {'privateNote': 'synthetic placeholder'}}

def digest(row):
    return hashlib.sha256(json.dumps(row,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()

def verify(state):
    prev = 'origin'
    for n, item in enumerate(state['records'],1):
        row = item.copy()
        stored = row.pop('digest')
        if row['prev'] != prev or stored != digest(row):
            raise ValueError(f'Mismatch at record {n}')
        prev = stored
    if prev != state['head']:
        raise ValueError('Head mismatch')

def apply(s, cmd):
    rows = s['records']
    rules = s['rules']
    op = cmd.get('op')
    if op == 'state' and len(cmd)==1:
        return
    if op == 'policy' and set(cmd) in ({'op','limit','mode'},{'op','limit','mode','read','report'}):
        if type(cmd['limit']) is not int or not 1<=cmd['limit']<=100 or cmd['mode'] not in ('Review','Block'):
            raise ValueError
        if any(cmd.get(k,'Allow') not in ('Allow','Block') for k in ('read','report')):
            raise ValueError
        s['rules'] = dict(limit=cmd['limit'],mode=cmd['mode'],read=cmd.get('read','Allow'),report=cmd.get('report','Allow'))
        return
    approval = None
    if op == 'request' and set(cmd)=={'op','index'}:
        i = cmd['index']
        if type(i) is not int or i not in range(len(ACTIONS)):
            raise ValueError
        rid = 1+max((r['id'] for r in rows),default=0)
    elif op=='decide' and set(cmd)=={'op','id','allow'}:
        rid, approval = cmd['id'], cmd['allow']
        if type(rid) is not int or type(approval) is not bool:
            raise ValueError
        latest = next((r for r in reversed(rows) if r['id']==rid),None)
        if not latest:
            raise ValueError
        if latest['status']!='Pending':
            return
        i = 2
    else:
        raise ValueError
    name,cost = ACTIONS[i]
    spent = rows[-1]['total'] if rows else 0
    cap = rules['limit']
    status = 'Denied'
    if approval is False:
        reason = 'Reviewer declined'
    elif PRIVATE_FIELDS.get(i):
        reason = 'Private field blocked · [REDACTED]'
    elif (i==0 and rules['read']=='Block') or (i==3 and rules['report']=='Block'):
        reason = 'Tool blocked by policy'
    elif spent+cost>cap:
        reason = f'Budget exceeded · {spent} + {cost} > {cap}'
    elif i==2 and rules['mode']=='Block':
        reason = 'Draft updates disabled'
    elif i==2 and approval is None:
        status,reason = 'Pending','Write requires human review'
    else:
        status,reason = ('Approved','Reviewer accepted · policy rechecked') if i==2 else ('Allowed','Within budget')
        spent += cost
    row = dict(time=datetime.now(timezone.utc).isoformat(timespec="seconds"),id=rid,name=name,cost=cost,status=status,reason=reason,rules=rules,total=spent,prev=s['head'])
    s['head']=row['digest']=digest(row)
    rows.append(row)

def transact(sid,cmd):
    if not isinstance(cmd,dict) or not isinstance(sid,str) or str(uuid.UUID(sid))!=sid:
        raise ValueError
    with closing(sqlite3.connect(DB,timeout=10)) as db, db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, body TEXT)')
        saved = db.execute('SELECT body FROM sessions WHERE id=?',(sid,)).fetchone()
        s = json.loads(saved[0]) if saved else dict(records=[],head='origin',rules=dict(limit=10,mode='Review',read='Allow',report='Allow'))
        verify(s)
        # Preview and execution use exactly the same policy code.
        if not isinstance(cmd,dict):
            raise ValueError
        if cmd.get('op') in ('preview','run') and set(cmd)=={'op','ids'}:
            ids=cmd['ids']
            if type(ids)!=list or not 1<=len(ids)<=4:
                raise ValueError
            start=len(s['records'])
            for i in ids:
                apply(s,dict(op='request',index=i))
            if cmd['op']=='preview':
                return {'forecast':s['records'][start:]}
        elif cmd.get('op')=='test' and set(cmd)=={'op','rules'} and type(cmd['rules'])==dict:
            apply(s,{**cmd['rules'],'op':'policy'})
            outcomes=[]
            for i in range(len(ACTIONS)):
                trial=deepcopy(s)
                apply(trial,dict(op='request',index=i))
                outcomes.append(trial['records'][-1])
            return {'forecast':outcomes}
        else:
            apply(s,cmd)
        if cmd.get('op')!='state':
            db.execute('INSERT OR REPLACE INTO sessions VALUES(?,?)',(sid,json.dumps(s)))
        return s

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,code,body=b'',mime='application/json'):
        self.send_response(code)
        self.send_header('Content-Type',mime)
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def host(self):
        return '127.0.0.1:'+str(self.server.server_port)

    def do_GET(self):
        assets={'/':('index.html','text/html; charset=utf-8'),'/app.js':('app.js','text/javascript; charset=utf-8'),
                '/ui.css':('ui.css','text/css'),'/space.woff2':('space.woff2','font/woff2')}
        if self.path not in assets or self.headers.get('Host')!=self.host():
            return self.reply(404)
        file,mime=assets[self.path]
        self.reply(200,(ROOT/file).read_bytes(),mime)

    def do_POST(self):
        if (self.path not in ('/api','/plan') or self.headers.get('Host')!=self.host() or
            self.headers.get('Origin')!='http://'+self.host() or
            self.headers.get('Content-Type')!='application/json'):
            return self.reply(403)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=2048:
                raise ValueError
            obj=json.loads(self.rfile.read(size))
            if not isinstance(obj,dict):
                raise ValueError
            if self.path=='/plan':
                if set(obj)!={'text','engine'}:
                    raise ValueError
                state=propose(obj['text'],obj['engine'])
            else:
                state=transact(obj.pop('sid'),obj)
        except (ValueError,KeyError,TypeError,sqlite3.Error):
            return self.reply(409)
        self.reply(200,json.dumps(state).encode())

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',8766),Handler) as server:
        print('Open http://127.0.0.1:8766/   Ctrl+C to stop',flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
