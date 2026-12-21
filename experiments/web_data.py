"""Embed two contrasting Moving AI cases and summary rows in the offline page.
Moving AI Lab (Sturtevant), ODC-By 1.0, see docs/data.md.
"""
import csv
from pathlib import Path
import json
import sys

folder=Path(sys.argv[1] if len(sys.argv)>1 else 'results')
cache=Path(sys.argv[2] if len(sys.argv)>2 else '.cache')
name='maze-32-32-4'
grid=(cache/(name+'.map')).read_text().splitlines()[4:]
tasks={}
for i in [3,7]:
    data=(cache/f'{name}-random-{i}.scen').read_text().splitlines()[1:101]
    coords=[list(map(int,line.split()[4:8])) for line in data]
    tasks[i]=[[x+32*y,u+32*v] for x,y,u,v in coords]
with (folder/'summary.csv').open() as f:
    stats={r['strategy']:r for r in csv.DictReader(f)}
obj={'grid':[s.replace('@','#') for s in grid], 'tasks':tasks,'stats':stats}
Path('web/findings.js').write_text('/* Moving AI Lab, ODC-By 1.0. See docs/data.md */\n'
                                    +'const published='+json.dumps(obj,separators=(',',':'))+';\n')
