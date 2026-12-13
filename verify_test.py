from verify import check
from pathlib import Path
import json
raw=Path('example.json').read_bytes()
count,head=check(raw)
assert count==3 and check(raw,head)==(3,head)
for case in ['title','order','tail','checkpoint','malformed','duplicate']:
    doc=json.loads(raw)
    rows=doc['records']
    if case=='title': rows[0]['name']='Edited title'
    if case=='order': rows.reverse()
    if case in ['tail','checkpoint']: rows.pop()
    if case=='checkpoint': doc['head']=rows[-1]['digest']
    test=json.dumps(doc)
    if case=='malformed': test='{'
    if case=='duplicate': test='{"head":"x",'+test[1:]
    try: check(test,head if case=='checkpoint' else None)
    except ValueError: continue
    raise AssertionError(case)
print('PASS standalone export verification, edits, order, truncation, checkpoint and invalid JSON')
