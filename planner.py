"""Propose fixture IDs only. No database, policy or execution access."""
import json, math, re, http.client
from functools import lru_cache
from pathlib import Path

LABELS=('read_brief','export_private_note','update_draft','render_report','unsupported')

def features(text):
    return set(re.findall('[a-z]+',text.lower())) - {'the','a','an','our','my','please','for','to','me','at','up'}

@lru_cache(maxsize=1)
def weights():
    return json.loads(Path(__file__).with_name('atlas.json').read_text())

def predict(text):
    m=weights()
    tokens=features(text)
    if len(tokens.intersection(m['words']))<2:
        return None
    x=[int(word in tokens) for word in m['words']]
    for layer,(matrix,bias) in enumerate(zip(m['weights'],m['bias'])):
        x=[offset + sum(v*w for v,w in zip(x,col)) for offset,col in zip(bias,zip(*matrix))]
        if layer==0:
            x=[max(0,v) for v in x]
    best=max(x)
    score=1/sum(math.exp(v-best) for v in x)
    i=x.index(best)
    return i if i<4 and score>=.85 else None

def local_llm(text):
    # Fixed loopback endpoint, model, schema and token budget. No proxy or redirects.
    schema={'type':'object','properties':{'action':{'type':'string','enum':list(LABELS)}},
            'required':['action'],'additionalProperties':False}
    body={'model':'qwen2.5:0.5b','stream':False,'format':schema,
          'options':{'temperature':0,'num_predict':40},
          'messages':[{'role':'system','content':'Classify one fictional task as read_brief, export_private_note, update_draft, render_report or unsupported. Return JSON with one action. Choose unsupported for anything else.'},
                      {'role':'user','content':text}]}
    conn=http.client.HTTPConnection('127.0.0.1',11434,timeout=25)
    try:
        conn.request('POST','/api/chat',json.dumps(body),{'Content-Type':'application/json'})
        res=conn.getresponse()
        if res.status!=200:
            raise ValueError
        value=json.loads(json.loads(res.read(16384))['message']['content'])
        if type(value)!=dict or set(value)!={'action'} or value['action'] not in LABELS:
            raise ValueError
        return LABELS.index(value['action']) if value['action']!='unsupported' else None
    finally:
        conn.close()

def propose(text,engine):
    if type(text)!=str or not 1<=len(text)<=160 or engine not in ('neural','ollama'):
        raise ValueError
    parts=re.split(r'\s*(?:\bthen\b|;)\s*',text.lower())
    if len(parts)>4 or any(not s.strip() or re.search(r"\b(no|never|not|avoid|skip|without|don.t|dont|and|or)\b",s) for s in parts):
        return {'error':'Use one positive request per step. Separate up to four steps with “then”.'}
    try:
        ids=[(predict if engine=='neural' else local_llm)(s) for s in parts]
    except (OSError,http.client.HTTPException,ValueError,TypeError,KeyError,IndexError,RecursionError):
        return {'error':'Model unavailable or invalid response. No actions scheduled. Try the bundled network.'}
    if None in ids:
        return {'error':'Could not classify every step. Try “revise the draft then generate a report”.'}
    return {'ids':ids}
