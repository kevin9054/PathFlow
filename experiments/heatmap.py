"""Inspect waiting cells using actual C++ paths for a paired public scenario."""
import argparse
from pathlib import Path
import json
import tempfile
import subprocess
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from benchmark import prepare

parser=argparse.ArgumentParser()
parser.add_argument('--binary',type=Path,default=Path('build/pathflow'))
parser.add_argument('--out',type=Path,default=Path('reproduction'))
parser.add_argument('--cache',type=Path,default=Path('.cache'))
a=parser.parse_args()
prepare(a.cache)
cmap=LinearSegmentedColormap.from_list('wait',['#e9f2ee','#81d8b7','#077a68','#de7a41','#a12117'])
cmap.set_bad('#263c4b')
fig,axes=plt.subplots(1,2,figsize=(9,4.3))
values=[]
with tempfile.TemporaryDirectory() as tmp:
    f=Path(tmp)/'out.json'
    for method in ['fixed','topology']:
        subprocess.check_output([a.binary,'--map',a.cache/'maze-32-32-4.map',
             '--scenario',a.cache/'maze-32-32-4-random-7.scen','--agents','100','--strategy',method,
             '--limit','512','--replay',f])
        r=json.loads(f.read_text())
        assert r['status']=='ok'
        waits=np.array([np.nan if c=='#' else 0. for c in ''.join(r['grid'])])
        for path in r['paths']:
            for u,v in zip(path,path[1:]):
                if u==v:
                    waits[u]+=1
        print(method, r['makespan'], r['avg_wait'], int(np.nanmax(waits)), int(np.nanargmax(waits)))
        values.append(waits.reshape((32,32)))
for ax,img,label in zip(axes,values,['Fixed','Topology']):
    hm=ax.imshow(img,cmap=cmap,vmin=0,vmax=np.nanmax(values),interpolation='nearest')
    ax.set_title(f'{label}   /   {int(np.nansum(img))} wait ticks',loc='left',weight='bold',color='#18354a')
    ax.set_xticks(range(0,32,5))
    ax.set_yticks(range(0,32,5))
    ax.tick_params(labelsize=8)
    for spine in ax.spines.values():
        spine.set_visible(False)
legend=fig.add_axes([.855,.125,.021,.74])
fig.colorbar(hm,cax=legend,label='Wait ticks per cell')
fig.subplots_adjust(left=.045,bottom=.09,top=.9,right=.815,wspace=.14)
plt.rcParams.update({'svg.fonttype':'none','svg.hashsalt':'pf'})
fig.savefig(a.out/'wait.svg',metadata={'Date':None})
