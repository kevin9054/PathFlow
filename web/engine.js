/* PathFlow interactive solver. Same indexing, time model and tie-break as C++.
   The actual experiment always uses the native executable. */
'use strict';
function simulate(rows, tasks, strategy, seed=42, limit=256) {
  const w=rows[0].length, h=rows.length, n=w*h;
  const grid=rows.join(''), k=tasks.length;
  if (!k || k>500 || !w || !h || w>64 || h>64 || rows.some(s=>s.length!==w || /[^.#]/.test(s)))
    throw Error('請用 1–64 格的矩形地圖與 1–500 名 NPC。');
  const free=v=>Number.isInteger(v) && grid[v]==='.';
  for (const j of [0,1]) {
    const cells=tasks.map(t=>t[j]);
    if (!cells.every(free) || new Set(cells).size!==k) throw Error('起點和終點須在道路上，同類端點不可重複。');
  }
  const adj=Array.from(grid,(_,u)=>free(u)?
    [u-w,u%w<w-1?u+1:-1,u+w,u%w?u-1:-1].filter(free):[]);
  const q=[], d=new Int32Array(n).fill(-1);
  for (let i=0;i<n;i++) if(adj[i].length>=3) {q.push(i);d[i]=0;}
  for(let i=0;i<q.length;i++) for(const v of adj[q[i]]) if (d[v]===-1) {
    d[v]=d[q[i]]+1;q.push(v);
  }
  const size=grid.split('.').length-1;
  for(let i=0;i<n;i++) if(d[i]===-1 && free(i)) d[i]=size;
  const incoming=new Int32Array(n*(limit+1)).fill(-1);
  const parent=new Int32Array(incoming.length), seen=new Int32Array(incoming.length);
  let stamp=0, failure='';
  function astar([start,end],timed) {
    stamp++;
    let cut=false;
    const dist=timed?null:new Int32Array(n).fill(1e9);
    const heap=[];
    // The numeric key is ((f * (n+1) + h) * n + cell).
    function push(v,t,prev) {
      const id=timed?t*n+v:v;
      if(timed?seen[id]===stamp:dist[v]<=t) return;
      if(!timed) dist[v]=t;
      seen[id]=stamp;parent[id]=prev;
      const h=Math.abs(v%w-end%w)+Math.abs(Math.floor(v/w)-Math.floor(end/w));
      const key=((t+h)*(n+1)+h)*n+v;
      let i=heap.length;
      while(i>0 && heap[(i-1)>>1]>key) {heap[i]=heap[(i-1)>>1];i=(i-1)>>1;}
      heap[i]=key;
    }
    function pop() {
      const top=heap[0],last=heap.pop();
      if(heap.length) {
        let i=0;
        while(2*i+1<heap.length) {
          let j=2*i+1;
          if(j+1<heap.length&&heap[j+1]<heap[j]) j++;
          if(heap[j]>=last) break;
          heap[i]=heap[j];i=j;
        }
        heap[i]=last;
      }
      return top;
    }
    push(start,0,-1);
    while(heap.length) {
      const key=pop(), u=key%n, z=Math.floor(key/n), t=Math.floor(z/(n+1))-z%(n+1);
      if(!timed && dist[u]!==t) continue;
      const id=timed?t*n+u:u;
      if(u===end) {
        const path=[];
        for(let j=id;j!==-1;j=parent[j]) path.push(j%n);
        return path.reverse();
      }
      if(timed && t===limit) {cut=true;continue;}
      const off=(t+1)*n;
      for(const v of adj[u]) {
        if(timed && (incoming[off+v]>=0 || incoming[off+u]===v)) continue;
        push(v,t+1,id);
      }
      if(timed && incoming[off+u]<0) push(u,t+1,id);
    }
    failure=timed?(cut?'horizon':'reservation'):'unreachable';
    return [];
  }
  const raw=tasks.map(a=>astar(a,false));
  const demand=new Int32Array(n), waits=new Int32Array(n), traffic=new Int32Array(n);
  const hits=new Int32Array(n), conflicts=[], occupied=new Map(), edges=new Map();
  for(const p of raw) p.forEach((v,t)=>{
    demand[v]++;
    const id=t*n+v, occ=occupied.get(id)||0;
    occupied.set(id,occ+1);
    if(occ) {hits[v]+=occ;conflicts.push({v,t,count:occ});}
    if(t) {
      const u=p[t-1], opp=edges.get(id*n+u)||0, move=(t*n+u)*n+v;
      if(opp) {hits[v]+=opp;conflicts.push({v,t,count:opp});}
      edges.set(move,(edges.get(move)||0)+1);
    }
  });
  const order=tasks.map((_,i)=>i);
  const result={grid:rows,tasks,strategy,seed,limit,order,raw,paths:tasks.map(()=>[]),
    d,demand,hits,conflicts,traffic,waits,status:'ok',failed:-1};
  if(failure) return {...result,status:'unreachable',failed:raw.findIndex(p=>!p.length)};
  if(strategy==='independent') {
    result.paths=raw;
    if(conflicts.length) result.status='conflict';
  } else {
    if(strategy==='random') {
      let x=seed|0;
      for(let i=k-1;i>0;--i) {
        x^=x<<13;x^=x>>>17;x^=x<<5;
        const j=(x>>>0)%(i+1);
        [order[i],order[j]]=[order[j],order[i]];
      }
    } else {
      const scores=order.map(()=>0);
      function add(values,weight) {
        const low=Math.min(...values), span=Math.max(...values)-low;
        if(span>0) values.forEach((v,i)=>scores[i]+=weight*((v-low)/span));
      }
      const name=({topology:'d',longest:'l',shortest:'s',fixed:''})[strategy]??strategy;
      if(name.includes('d') || name==='near') add(tasks.map(t=>d[t[0]]),name==='near'?-5:5);
      if(name.includes('c')) add(raw.map(p=>p.reduce((s,v)=>s+demand[v],0)/p.length),3);
      if(name.includes('l') || name==='s') add(raw.map(p=>p.length-1),name==='s'?-2:2);
      order.sort((a,b)=>scores[b]-scores[a]||a-b);
    }
    for(const i of order) {
      const path=astar(tasks[i],true);
      if(!path.length) {result.status=failure;result.failed=i;break;}
      path.forEach((v,t)=>incoming[t*n+v]=t?path[t-1]:v);
      result.paths[i]=path;
    }
  }
  let wait=0, time=0, total=0;
  result.paths.forEach(p=>{
    time=Math.max(time,p.length-1);total+=Math.max(0,p.length-1);
    p.forEach((v,t)=>{traffic[v]++;if(t&&p[t-1]===v){wait++;waits[v]++;}});
  });
  result.duration=time;
  if(result.status==='ok') Object.assign(result,{makespan:time,soc:total,avg_wait:wait/k,
    avg_delay:(total-raw.reduce((s,p)=>s+p.length-1,0))/k});
  return result;
}
if(typeof module!=='undefined') module.exports=simulate;
