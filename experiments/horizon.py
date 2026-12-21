"""Sensitivity check. Re-run truncated cases, keeping all settings except the horizon."""
import argparse
from pathlib import Path
import csv
import json
import subprocess
from benchmark import prepare, FIELDS

p=argparse.ArgumentParser()
p.add_argument('--binary',type=Path,default=Path('build/pathflow'))
p.add_argument('--out',type=Path,default=Path('reproduction'))
p.add_argument('--cache',type=Path,default=Path('.cache'))
a=p.parse_args()
prepare(a.cache)
with (a.out/'trials.csv').open() as source, (a.out/'horizon512.csv').open('w',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=FIELDS,lineterminator='\n')
    writer.writeheader()
    for row in csv.DictReader(source):
        if row['status']!='horizon':
            continue
        m,i=row['map'],row['scenario']
        cmd=[a.binary,'--map',a.cache/(m+'.map'),'--scenario',a.cache/f'{m}-random-{i}.scen',
             '--agents',row['agents'],'--strategy',row['strategy'],'--seed',row['seed'],'--limit','512']
        rec=json.loads(subprocess.check_output(cmd,timeout=120))
        writer.writerow(dict(map=m,scenario=i,**rec))
        f.flush()
