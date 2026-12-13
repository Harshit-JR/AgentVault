from contextlib import closing
import server, tempfile, uuid, json, sqlite3
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy

with tempfile.TemporaryDirectory() as tmp:
    server.DB=Path(tmp)/'test.sqlite'
    sid=str(uuid.uuid4())
    def send(**cmd):
        return server.transact(sid,cmd)
    def request(i):
        return send(op='request',index=i)
    def approve(i):
        return send(op='decide',id=i,allow=True)
    request(2)
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(approve,[1]*6))
        list(pool.map(request,[0]*8))
    s=send(op='state')
    assert len(s['records'])==10 and s['records'][-1]['total']==10
    assert sum(r['status']=='Allowed' for r in s['records'])==3
    assert not server.transact(str(uuid.uuid4()),dict(op='state'))['records']
    sid=str(uuid.uuid4())
    request(2)
    request(3)
    assert approve(1)['records'][-1]['status']=='Denied'
    sid=str(uuid.uuid4())
    request(2)
    send(op='policy',limit=5,mode='Block')
    assert approve(1)['records'][-1]['reason']=='Draft updates disabled'
    s=request(1)
    assert '[REDACTED]' in json.dumps(s) and 'synthetic placeholder' not in json.dumps(s)
    for cmd in [dict(op='request',index=4),dict(op='request',index=1,cost=0)]:
        try: send(**cmd)
        except ValueError: pass
        else: raise AssertionError
    for mode in ['edit','shorten']:
        changed=deepcopy(s)
        if mode=='edit': changed['records'][0]['name']='Edited title'
        else: changed['records'].pop()
        with closing(sqlite3.connect(server.DB)) as db, db:
            db.execute('UPDATE sessions SET body=? WHERE id=?',(json.dumps(changed),sid))
        try: request(0)
        except ValueError: pass
        else: raise AssertionError
print('PASS concurrency, duplicate approval, budget, isolation, policy, redaction, validation, stored edit and truncation')

with tempfile.TemporaryDirectory() as tmp:
    server.DB=Path(tmp)/'test.sqlite'
    sid=str(uuid.uuid4())
    ids=[1,2,3]
    initial=send(op='state')
    forecast=send(op='preview',ids=ids)['forecast']
    assert [r['status'] for r in forecast]==['Denied','Pending','Allowed']
    assert send(op='state')==initial
    try: send(op='run',ids=[0,6])
    except ValueError: pass
    else: raise AssertionError
    assert send(op='state')==initial
    assert send(op='run',ids=ids)['records'][-1]['total']==9
    strict=dict(limit=20,mode='Block',read='Block',report='Block')
    assert all(r['status']=='Denied' for r in send(op='test',rules=strict)['forecast'])
    assert send(op='state')['rules']==initial['rules']
    assert approve(2)['records'][-1]['status']=='Denied'
    send(op='policy',**strict)
    assert request(3)['records'][-1]['status']=='Denied'
    assert request(0)['records'][-1]['status']=='Denied'
    assert request(2)['records'][-1]['status']=='Denied'
print('PASS non-mutating plan and policy previews, atomic plan rollback and tool permissions')
