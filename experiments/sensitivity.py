"""Audit horizon matching and quantify success after lifting the bound only for cuts."""
import csv
from pathlib import Path
import sys
from collections import Counter
folder=Path(sys.argv[1] if len(sys.argv)>1 else 'results')
def read(name):
    with (folder/name).open() as f:
        return list(csv.DictReader(f))
def key(r):
    return tuple(r[k] for k in ('map','scenario','agents','strategy','seed'))
base=read('trials.csv')
extra=read('horizon512.csv')
cut={key(r) for r in base if r['status']=='horizon'}
retry={key(r):r for r in extra}
if len(cut)!=len(extra) or cut!=retry.keys() or any(r['limit']!='512' for r in extra):
    raise ValueError('Unmatched horizon sensitivity data')
print('Expanded horizon:',Counter(r['status'] for r in extra))
with (folder/'sensitivity.csv').open('w',newline='') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['strategy','n','success_256','reservation','horizon','success_after_retry'])
    for m in sorted({r['strategy'] for r in base}):
        rows=[r for r in base if r['strategy']==m and r['seed']=='42']
        c=Counter(r['status'] for r in rows)
        success=sum(retry.get(key(r),r)['status']=='ok' for r in rows)
        w.writerow([m,len(rows),c['ok'],c['reservation'],c['horizon'],success])
