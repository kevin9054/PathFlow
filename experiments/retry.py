"""Exploratory two-pass schedules, replayed from fixed-seed paired observations."""
from pathlib import Path
import csv
import sys
from statistics import mean

def analyze(folder):
    cases={}
    with (folder/'trials.csv').open() as f:
        for r in csv.DictReader(f):
            if r['seed']=='42':
                key=r['map'],r['scenario'],r['agents']
                cases.setdefault(key,{})[r['strategy']]=r
    assert len(cases)==500
    result=[]
    for method in ['fixed','topology','random','longest','shortest','c','dc','dl','cl','dcl']:
        times=[]
        solved=rescued=attempts=0
        for case in cases.values():
            first=case['fixed']
            times.append(float(first['total_ms']))
            if first['status']=='ok':
                solved+=1
            elif method!='fixed':
                alt=case[method]
                attempts+=1
                times[-1]+=float(alt['total_ms'])
                if alt['status']=='ok':
                    solved+=1
                    rescued+=1
        result.append(dict(fallback=method,retries=attempts,rescued=rescued,success=solved,
                           mean_estimated_ms=round(mean(times),6)))
    with (folder/'retry.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(result[0]))
        w.writeheader()
        w.writerows(result)
    for row in result: print(row)
if __name__=='__main__':
    analyze(Path(sys.argv[1] if len(sys.argv)>1 else 'results'))
