"""Read recorded measurements, verify the exact paired schedule and draw results."""
from pathlib import Path
import sys
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from benchmark import schedule, MAPS, SIZES, SEEDS

PRIMARY=['fixed','random','shortest','longest','topology']
LABELS=['Fixed','Random','Shortest','Longest','Topology']
COLORS=['#4f6078','#815acf','#cd7812','#3072cb','#008574']
KEY=['map','scenario','agents']
GROUP=KEY+['strategy','seed']
QUALITY=['makespan','soc','avg_wait','avg_delay','p95_delay']
MAP_NAMES=['Open','Noise 10%','Noise 20%','Maze 2','Maze 4']

def inspect(data):
    expected={tuple(x) for x in schedule(False)}
    if len(data)!=len(expected) or set(data[GROUP].itertuples(index=False,name=None))!=expected:
        raise ValueError('Incomplete, duplicated or unexpected sample')
    if set(data.status)-{'ok','reservation','horizon','unreachable'} or set(data.limit)!={256}:
        raise ValueError('Unexpected status or horizon')
    ok=data.status=='ok'
    if data.loc[ok,QUALITY].isna().any().any() or data.loc[~ok,QUALITY].notna().any().any():
        raise ValueError('False successes or missing costs')
    if (data.groupby(KEY)[['initial_vertex','initial_swap','static_expanded']].nunique()>1).any().any():
        raise ValueError('Inconsistent independent baselines')
    data['solved']=ok.astype(int)

def paired(primary,out):
    pivot=primary.pivot(index=KEY,columns='strategy',values='solved')
    diff=pivot.topology-pivot.fixed
    # Resample scenario IDs within each fixed map, keeping all nested agent counts.
    rng=np.random.default_rng(9881)
    clusters=diff.groupby(level=['map','scenario']).mean().unstack().loc[MAPS].to_numpy()
    sampled=np.array([rng.choice(row,(10000,20),replace=True).mean(axis=1) for row in clusters])
    ci=np.percentile(sampled.mean(axis=0)*100,[2.5,97.5])
    print('D vs fixed, paired difference (points) and cluster bootstrap CI',diff.mean()*100,ci)
    cases=pd.DataFrame({'fixed_only':(diff==-1),'topology_only':(diff==1),
                        'both':(pivot.topology+pivot.fixed==2),'neither':(pivot.topology+pivot.fixed==0)})
    cases.groupby(level=0).sum().to_csv(out/'paired.csv')
    pivot.to_csv(out/'cases.csv')
    common=pivot.index[pivot[PRIMARY].min(axis=1)==1]
    return primary.set_index(KEY).loc[common].reset_index()

def save(df,name,out):
    df.to_csv(out/(name+'.csv'),float_format='%.6f')
    print(df.round(4).to_string())

def charts(primary,matched,by_map,out):
    plt.rcParams.update({'font.size':10,'text.color':'#172d41','axes.labelcolor':'#365069',
                         'axes.spines.top':False,'axes.spines.right':False,
                         'axes.edgecolor':'#cddee3','svg.fonttype':'none','svg.hashsalt':'pf',
                         'xtick.color':'#455b72','ytick.color':'#455b72'})
    fig,axes=plt.subplots(2,2,figsize=(11.8,7.7))
    for ax,(frame,col,mode,title,unit) in zip(axes.flat,[
        (primary,'solved','mean','A   /   All agents routed','Success (%)'),
        (primary,'total_ms','median','B   /   End-to-end planning','Median (ms)'),
        (matched,'avg_wait','mean','C   /   Waiting per agent','Ticks'),
        (matched,'makespan','mean','D   /   Last arrival','Ticks')]):
        for m,label,c,marker in zip(PRIMARY,LABELS,COLORS,'os^Dx'):
            values=frame[frame.strategy==m].groupby('agents')[col].agg(mode).reindex(SIZES)
            if col=='solved': values=values*100
            ax.plot(range(5),values,marker=marker,ms=5,lw=1.8,color=c,label=label)
        ax.set_xticks(range(5),SIZES)
        ax.set_xlabel('Agents')
        ax.set_title(title,loc='left',pad=11,weight='bold')
        ax.set_ylabel(unit)
        ax.grid(axis='y',alpha=.16)
        ax.set_ylim(bottom=0)
    fig.legend(*axes.flat[0].get_legend_handles_labels(),loc='upper center',ncol=5,frameon=False)
    fig.tight_layout(rect=(0,.04,1,.93),h_pad=2,w_pad=2)
    counts=matched.groupby('agents').size().reindex(SIZES,fill_value=0)//5
    fig.text(.5,.012,'A/B: 100 cases per size.    C/D: same solved cases across all five methods (n = '+
             ', '.join(map(str,counts))+').    Random uses seed 42.',ha='center',color='#53667a')
    fig.savefig(out/'scaling.svg',metadata={'Date':None})
    plt.close(fig)
    fig,ax=plt.subplots(figsize=(8.4,3.5))
    vals=by_map.loc[MAPS,PRIMARY].to_numpy()*100
    ax.imshow(vals,aspect='auto',vmin=0,vmax=100,cmap='GnBu')
    for y,x in np.ndindex(vals.shape):
        ax.text(x,y,f'{vals[y,x]:.0f}%',ha='center',va='center',
                color='white' if vals[y,x]>68 else '#173141',weight='bold')
    ax.set_xticks(range(5),LABELS)
    ax.set_yticks(range(5),MAP_NAMES)
    ax.set_title('All agents routed   /   100 instances per cell',loc='left',weight='bold',pad=10)
    fig.tight_layout()
    fig.savefig(out/'maps.svg',metadata={'Date':None})
    plt.close(fig)

def main(folder):
    out=Path(folder)
    data=pd.read_csv(out/'trials.csv')
    inspect(data)
    full=data[data.seed==SEEDS[0]]
    primary=full[full.strategy.isin(PRIMARY)].copy()
    matched=paired(primary,out)
    counts=full.groupby('strategy').agg(n=('solved','size'),success=('solved','sum'),
             rate=('solved','mean'),median_ms=('total_ms','median'),p95_ms=('total_ms',lambda x:x.quantile(.95)))
    quality=matched.groupby('strategy')[QUALITY+['expanded']].mean()
    save(counts.join(quality),'summary',out)
    save(matched.groupby(['agents','strategy']).agg(n=('soc','size'),wait=('avg_wait','mean'),
         delay=('avg_delay','mean'),soc=('soc','mean'),makespan=('makespan','mean')),'matched',out)
    by_map=primary.groupby(['map','strategy']).solved.mean().unstack()
    save(by_map,'maps',out)
    save(primary.groupby(['agents','strategy']).agg(rate=('solved','mean'),
         median_ms=('total_ms','median'),p95_ms=('total_ms',lambda x:x.quantile(.95)),
         prep_ms=('prep_ms','median'),expanded=('expanded','median')),'scaling',out)
    save(data[data.strategy=='random'].groupby('seed').solved.agg(['sum','mean']),'random',out)
    print(pd.crosstab(full.strategy,full.status))
    print(pd.read_csv(out/'paired.csv'))
    charts(primary,matched,by_map,out)
if __name__=='__main__':
    main(sys.argv[1] if len(sys.argv)>1 else 'results')
