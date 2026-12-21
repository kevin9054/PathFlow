"""Paired trial schedule. Run from the repository root. No third-party packages."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import platform
import random
import subprocess
import sys
import time
import urllib.request
import zipfile

MAPS = ['empty-32-32','random-32-32-10','random-32-32-20','maze-32-32-2','maze-32-32-4']
SIZES = [5,10,25,50,100]
METHODS = ['fixed','shortest','longest','topology','c','dc','dl','cl','dcl']
SEEDS = [42, 617, 1229, 2309, 7919]
SOURCE = 'https://www.movingai.com/benchmarks/mapf/'
PIN = {'mapf-map.zip':'9da2e4c5ce03aa4e063b3a283ce874590b36cc4f31a297fe7ecb00d105abf288',
       'mapf-scen-random.zip':'20b7838f7a51f13e90a63ee138e9435fb4e41b0381becbc7313b7d3a7d859276'}
FIELDS = ('map scenario agents strategy seed limit status failed free prep_ms plan_ms total_ms '
          'static_expanded expanded initial_vertex initial_swap makespan soc avg_wait avg_delay p95_delay').split()

def prepare(cache):
    cache.mkdir(parents=True, exist_ok=True)
    for name, digest in PIN.items():
        file = cache/name
        if not file.exists():
            print('Downloading',SOURCE+name,flush=True)
            with urllib.request.urlopen(SOURCE+name,timeout=120) as f:
                data=f.read()
            if hashlib.sha256(data).hexdigest()!=digest:
                raise ValueError('Upstream archive changed. Verify the data before updating PIN.')
            file.write_bytes(data)
        if hashlib.sha256(file.read_bytes()).hexdigest()!=digest:
            raise ValueError(f'Checksum mismatch for {file}')
        with zipfile.ZipFile(file) as z:
            for m in MAPS:
                if name=='mapf-map.zip':
                    (cache/(m+'.map')).write_bytes(z.read(m+'.map'))
                else:
                    for i in range(1,21):
                        label=f'{m}-random-{i}.scen'
                        (cache/label).write_bytes(z.read('scen-random/'+label))

def schedule(smoke):
    rand=random.Random(2701)
    for name in (MAPS if not smoke else MAPS[::3]):
        for i in range(1,21 if not smoke else 2):
            for n in (SIZES if not smoke else [5,25]):
                jobs=[(method,42) for method in METHODS]+[('random',seed) for seed in SEEDS]
                rand.shuffle(jobs)
                for method,seed in jobs:
                    yield name,i,n,method,seed

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--binary',type=Path,default=Path('build/pathflow'))
    p.add_argument('--out',type=Path,default=Path('reproduction'))
    p.add_argument('--cache',type=Path,default=Path('.cache'))
    p.add_argument('--smoke',action='store_true')
    p.add_argument('--prepare-only', action='store_true')
    args=p.parse_args()
    prepare(args.cache)
    if args.prepare_only:
        return
    args.out.mkdir(exist_ok=True, parents=True)
    target=args.out/'trials.csv'
    if target.exists():
        raise FileExistsError('Choose an empty --out directory to preserve earlier results')
    start=time.monotonic()
    total=0
    with target.open('x',newline='') as f:
        out=csv.DictWriter(f,fieldnames=FIELDS,lineterminator='\n')
        out.writeheader()
        for name,i,n,method,seed in schedule(args.smoke):
            cmd=[args.binary,'--map',args.cache/(name+'.map'),
                 '--scenario',args.cache/f'{name}-random-{i}.scen','--agents',str(n),
                 '--strategy',method,'--limit','256','--seed',str(seed)]
            row=json.loads(subprocess.check_output(cmd,timeout=120))
            out.writerow(dict(map=name,scenario=i,**row))
            total+=1
            if total%350==0:
                f.flush()
                print(total,name,round(time.monotonic()-start,1),'s',flush=True)
    meta=dict(archives=PIN,runs=total,seed_order=2701,python=sys.version.split()[0],
              platform=platform.system(),machine=platform.machine(),limit=256,
              binary_sha256=hashlib.sha256(args.binary.read_bytes()).hexdigest())
    (args.out/'environment.json').write_text(json.dumps(meta,indent=2)+'\n')
    print('Completed',total,'trials')
if __name__=='__main__':
    main()
