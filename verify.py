"""Offline verifier for AgentVault exports. No server or database required."""
import argparse, hashlib, json
from pathlib import Path

def unique(pairs):
    obj=dict(pairs)
    if len(obj)!=len(pairs):
        raise ValueError("Duplicate field")
    return obj

def check(raw,expected=None):
    doc=json.loads(raw,object_pairs_hook=unique)
    if type(doc)!=dict or set(doc)!={'records','head'} or type(doc['records'])!=list or not doc['records']:
        raise ValueError("Expected a nonempty AgentVault export")
    prev='origin'
    for i,row in enumerate(doc['records'],1):
        if type(row)!=dict or set(row) not in (set('id name cost status reason rules total prev digest'.split()),set('time id name cost status reason rules total prev digest'.split())):
            raise ValueError(f"Invalid record {i}")
        stored=row.pop('digest')
        encoded=json.dumps(row,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
        if row['prev']!=prev or hashlib.sha256(encoded).hexdigest()!=stored:
            raise ValueError(f"Mismatch at record {i}")
        prev=stored
    if doc['head']!=prev:
        raise ValueError("Export head mismatch")
    if expected is not None and expected!=prev:
        raise ValueError("Checkpoint mismatch")
    return len(doc['records']),prev

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=Path)
    parser.add_argument('--head',help='Previously retained digest of the last record')
    args=parser.parse_args()
    try:
        count,head=check(args.file.read_bytes(),args.head)
    except (ValueError,OSError,RecursionError) as exc:
        parser.exit(1,f'FAIL: {exc}\n')
    print(f'PASS | {count} linked records | {head}')
    print('Checkpoint matched' if args.head else 'Internal consistency only. No external checkpoint supplied.')
