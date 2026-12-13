import json
from unittest.mock import patch
from planner import propose

def classify(text):
    return propose(text,'neural')

for prompt,ids in [
 ('Please view our project summary',[0]),('Can you share my confidential memo?',[1]),
 ('Modify the working copy',[2]),('Could you compile a monthly report?',[3]),
 ('Revise our proposal then prepare a weekly report',[2,3]),
 ('Read my brief then export private notes then update a draft then make a report',[0,1,2,3])]:
    assert classify(prompt)=={'ids':ids},prompt
for prompt in ['book an appointment','never send a private note','purple','update draft then pause','read the brief and edit the draft']:
    assert 'error' in classify(prompt),prompt
with patch('planner.http.client.HTTPConnection') as factory:
    conn=factory.return_value
    response=conn.getresponse.return_value
    response.status=200
    for value in [{'action':'read_brief'},{'action':'unknown'},{'action':'read_brief','cost':0}]:
        response.read.return_value=json.dumps({'message':{'content':json.dumps(value)}})
        result=propose('Read my brief','ollama')
        if value=={'action':'read_brief'}: assert result=={'ids':[0]}
        else: assert 'error' in result
    conn.request.side_effect=ConnectionError
    assert 'error' in propose('Read my brief','ollama')
print('PASS real local neural predictions and abstentions, mocked Ollama response validation and downtime')
