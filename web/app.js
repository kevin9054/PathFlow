'use strict';
const $=id=>document.getElementById(id);
const names={fixed:'固定順序',topology:'岔路遠者優先',random:'隨機排序',shortest:'短程優先',
  longest:'長程優先',near:'岔路近者優先',c:'需求高者優先',dc:'岔路＋需求',dl:'岔路＋路長',
  cl:'需求＋路長',dcl:'三特徵混合',independent:'各自走最短路'};
const errors={unreachable:'起終點不連通',reservation:'受預約阻擋',horizon:'超過步數上限',conflict:'路徑有衝突'};
const colors=['#64bcff','#ffc064','#64eabe','#fa8b98','#ddd2ff','#eced80','#71e8f1','#fab2df'];
const lineColor=i=>colors[i%colors.length];
let rows=[],tasks=[],runs=[],tick=0,maxT=0,playing=false,timer,editing=false,historyStack=[],activeSeed=42;
const panels=[0,1].map(j=>{
  const el=document.createElement('div');el.className='panel card';
  el.innerHTML='<div class="cardtop"><span class="badge">'+(j?'B':'A')+'</span>'+
    '<select aria-label="'+(j?'右':'左')+'側策略">'+Object.entries(names).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+
    '</select><span class="status"></span></div><canvas aria-label="NPC 路徑地圖"></canvas><div class="stats"></div><div class="rank"></div>';
  $('boards').appendChild(el);
  const sel=el.querySelector('select'), canvas=el.querySelector('canvas');
  sel.value=j?'topology':'fixed';
  sel.onchange=()=>calculate();
  canvas.onclick=e=>guard(()=>clickCell(j,locate(j,e)));
  canvas.onpointermove=e=>{
    const v=locate(j,e), w=rows[0].length, data=layerValues(runs[j]);
    canvas.title=v<0?'':('('+v%w+', '+Math.floor(v/w)+')　'+(data?'數值 '+data[v]:'點擊角色以追蹤'));
  };
  return {el,sel,canvas};
});
function guard(fn) {
  $('alert').hidden=true;
  try {fn();} catch(error) {pause();$('alert').textContent=error.message;$('alert').hidden=false;}
}
function number(id) {
  const e=$(id);
  if(!e.value || !e.checkValidity()) throw Error('請將「'+e.parentNode.firstChild.textContent+'」設為 '+e.min+' 到 '+e.max+' 的整數。');
  return Number(e.value);
}
function loadScene() {
  const key=$('scene').value;
  if(key==='custom') {
    const seed=number('seed');
    const n=number('count');
    let next=tasks.slice(0,n);
    if(n>tasks.length) {
      const cells=Array.from(rows.join(''),(v,i)=>v==='.'?i:-1).filter(i=>i>=0);
      if(n>cells.length) throw Error('可行走的格數不足。');
      const pick=j=>cells.filter(x=>!tasks.some(a=>x===a[j]));
      const starts=pick(0),goals=pick(1).reverse();
      for(let i=0;i<n-tasks.length;i++) next.push([starts[i],goals[i]]);
    }
    return setCase(rows,next,seed);
  }
  const seed=number('seed'), n=['bay','middle'].includes(key)?2:number('count');
  const s=scene(key,n,seed);setCase(s.rows,s.tasks,seed);
}
function setCase(grid,agents,seed,custom=false) {
  if(custom) $('scene').value='custom';
  rows=grid;tasks=agents;activeSeed=seed;
  $('count').value=tasks.length;$('seed').value=seed;
  $('count').disabled=['bay','middle'].includes($('scene').value);
  $('width').value=rows[0].length;$('height').value=rows.length;
  const choices=tasks.map((_,i)=>'<option value="'+i+'">NPC '+(i+1)+'</option>').join('');
  const last=Number($('who').value);
  $('focus').innerHTML='<option value="-1">全部 NPC</option>'+choices;
  $('who').innerHTML=choices;$('who').value=Math.min(last,agents.length-1);
  calculate();
}
function calculate() {
  pause();tick=0;
  runs=panels.map(p=>simulate(rows,tasks,p.sel.value,activeSeed,Number($('limit').value)));
  maxT=Math.max(0,...runs.map(r=>r.duration||0));
  $('time').max=maxT;$('time').disabled=!maxT;
  runs.forEach((r,j)=>{
    const el=panels[j].el,status=el.querySelector('.status');
    status.textContent=r.status==='ok'?'● 全部可達':errors[r.status];
    status.className='status'+(r.status==='ok'?'':' bad');
    const displays=[['已規劃',r.paths.filter(p=>p.length).length+'<span> / '+tasks.length+'</span>'],
       ['完工步數',r.makespan],['平均等待',r.avg_wait?.toFixed(2)],['平均延遲',r.avg_delay?.toFixed(2)]];
    el.querySelector('.stats').innerHTML=displays.map(([k,v])=>'<div><small>'+k+'</small><b>'+(v??'—')+'</b></div>').join('');
    const rank=r.strategy==='independent'?'各自搜尋，沒有預約':r.status==='unreachable'?'地圖不連通':
        r.order.slice(0,12).map(i=>i+1).join(' → ')+(r.order.length>12?' …':'');
    el.querySelector('.rank').innerHTML='排序 <span>'+rank+'</span><b class="progress"></b>';
  });
  const a=runs[0],b=runs[1];
  let message='';
  if(a.status==='ok'&&b.status==='ok') {
    const delta=b.avg_delay-a.avg_delay;
    message=Math.abs(delta)<1e-8?'兩側平均延遲相同。試試「單側避車格」，看看順序何時會改變成敗。':
      '相較於 A，B 每名 NPC 平均'+(delta>0?'多花':'少花')+' '+Math.abs(delta).toFixed(2)+' 步。延遲包含停等和繞路。';
  } else {
    message=runs.map((r,j)=>r.status==='ok'?'':(j?'B':'A')+' 側'+(r.failed>=0?'的 NPC '+(r.failed+1):'')+errors[r.status]+'。').join('');
    message+=$('scene').value==='middle'?'中央避車格有聯合解，兩種固定排序都可能失敗。':'失敗側僅展示已排定的路徑，不能當成完整解。';
  }
  if(a.status!=='unreachable') message+=' 獨立最短路徑共有 '+a.conflicts.reduce((s,c)=>s+c.count,0)+' 次兩兩衝突。';
  $('note').textContent=message;
  $('agentTable').innerHTML='<thead><tr><th>NPC</th><th>單走步數</th><th>距岔路</th><th>A 順位</th><th>B 順位</th><th>A 抵達</th><th>B 抵達</th></tr></thead><tbody>'+
    tasks.map(([v],i)=>'<tr>'+[i+1,a.raw[i].length?a.raw[i].length-1:'—',a.d[v],...runs.map(r=>r.strategy==='independent'||r.status==='unreachable'?'—':r.order.indexOf(i)+1),
      ...runs.map(r=>r.paths[i].length?r.paths[i].length-1:'—')].map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody>';
  draw();
}
function layerValues(r) {
  if(!r) return null;
  const key=$('layer').value;
  if(key==='degree') {
    const w=rows[0].length,g=rows.join('');
    return Array.from(g,(c,i)=>c!=='.'?0:[i-w,i+w,i%w?i-1:-1,i%w<w-1?i+1:-1].filter(v=>g[v]==='.').length);
  }
  return ['waits','hits','traffic','demand','d'].includes(key)?r[key]:null;
}
function geometry(canvas) {
  const w=rows[0].length,h=rows.length,width=canvas.clientWidth,height=canvas.clientHeight;
  const s=Math.min((width-22)/w,(height-22)/h);
  return {w,h,width,height,s,ox:(width-w*s)/2,oy:(height-h*s)/2};
}
function locate(j,e) {
  const cv=panels[j].canvas, b=cv.getBoundingClientRect(),{ox,oy,s,w,h}=geometry(cv);
  let x=Math.floor((e.clientX-b.left-ox)/s),y=Math.floor((e.clientY-b.top-oy)/s);
  return x<0||x>=w||y<0||y>=h?-1:y*w+x;
}
function draw() {
  if($('lab').hidden || !runs.length) return;
  $('tick').textContent='T '+tick+' / '+maxT;$('time').value=tick;
  const focus=Number($('focus').value), layers=runs.map(layerValues);
  const peak=layers[0]?Math.max(0,...layers[0],...layers[1]):0;
  $('key').textContent=layers[0]?'低 0　▁ ▃ ▅ ▇　高 '+peak+'　·　兩側共用色階':'點擊角色以追蹤　·　空白鍵播放';
  runs.forEach((r,j)=>{
    const cv=panels[j].canvas, ctx=cv.getContext('2d'), {w,width,height,s,ox,oy}=geometry(cv);
    if(width<=22 || height<=22) return;
    const ratio=Math.min(3,window.devicePixelRatio||1);
    if(cv.width!==Math.round(width*ratio)||cv.height!==Math.round(height*ratio)) {
      cv.width=Math.round(width*ratio);cv.height=Math.round(height*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const xy=v=>[ox+(v%w+.5)*s,oy+(Math.floor(v/w)+.5)*s];
    const layer=layers[j];
    ctx.fillStyle='#10212d';ctx.fillRect(0,0,width,height);
    const gap=Math.min(1,s*.05);
    Array.from(rows.join('')).forEach((c,i)=>{
      const [x,y]=xy(i), z=layer&&peak?layer[i]/peak:0;
      ctx.fillStyle=c==='#'?'#516474':z?'hsl('+(172-145*z)+' 62% '+(21+40*z)+'%)':'#192f3e';
      ctx.beginPath();ctx.roundRect(x-s/2+gap/2,y-s/2+gap/2,s-gap,s-gap,Math.min(3,s*.1));ctx.fill();
      if(c==='#'&&s>11) {
        ctx.fillStyle='#70808c';ctx.fillRect(x-s*.34,y-s*.39,s*.68,1);
      }
      if(layer&&s>=25&&c==='.'&&layer[i]>0) {
        ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='11px monospace';ctx.fillText(layer[i],x,y+4);
      }
    });
    function circle(v,radius,color,fill=true,lw=1.5) {
      const [x,y]=xy(v);
      ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
      if(fill){ctx.fillStyle=color;ctx.fill();}else{ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.stroke();}
    }
    const route=$('layer').value==='route';
    ctx.lineJoin='round';ctx.lineCap='round';
    tasks.forEach((a,i)=>{
      if(focus!==-1 && i!==focus) return;
      const p=r.paths[i],color=lineColor(i);
      if(route && p.length>tick) {
        ctx.beginPath();ctx.moveTo(...xy(p[tick]));
        for(let t=tick+1;t<p.length;t++)ctx.lineTo(...xy(p[t]));
        ctx.globalAlpha=focus===i?.98:tasks.length>25?.26:.5;
        ctx.lineWidth=Math.max(1,Math.min(s*.13,3));ctx.strokeStyle=color;
        ctx.setLineDash([s*.22,s*.18]);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
      }
      if(!layer && (tick<p.length || !p.length || editing || focus===i)) {
        circle(a[1],s*.29,color,false,Math.min(2,s*.07));circle(a[1],s*.085,color);
      }
    });
    const index=tasks.map((_,i)=>i).sort((a,b)=>(a===focus)-(b===focus));
    for(const i of index) {
      const p=r.paths[i], v=editing?tasks[i][0]:p[tick];
      if(v===undefined) continue;
      ctx.globalAlpha=focus!==-1&&focus!==i?.23:layer&&focus!==i?.48:1;
      const [x,y]=xy(v),rad=Math.min(21,s*.385);
      circle(v,rad+1,'#0d1923');circle(v,rad,lineColor(i));
      if(s>=15) {
        ctx.fillStyle='#10212d';ctx.font='700 '+Math.min(16,s*(i>98?.32:.43))+'px monospace';
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(i+1,x,y+.5);ctx.textBaseline='alphabetic';
      }
      if(!editing&&p[tick+1]===v) circle(v,rad+2,'white',false,1.4);
      ctx.globalAlpha=1;
    }
    if(r.failed>=0) {
      const [x,y]=xy(tasks[r.failed][0]),a=Math.min(15,s*.3);
      ctx.strokeStyle='#ff6a6a';ctx.lineWidth=3;ctx.beginPath();
      ctx.moveTo(x-a,y-a);ctx.lineTo(x+a,y+a);ctx.moveTo(x+a,y-a);ctx.lineTo(x-a,y+a);ctx.stroke();
    }
    if(r.status==='conflict') for(const hit of r.conflicts)
      if(hit.t===tick) circle(hit.v,s*.46,'#ff5353',false,3);
    panels[j].el.querySelector('.progress').textContent='抵達 '+r.paths.filter(p=>p.length&&p.length<=tick+1).length+' / '+tasks.length;
  });
}
function pause(){playing=false;clearInterval(timer);$('play').textContent='▶ 播放';}
function jump(t){tick=Math.min(maxT,Math.max(0,t));draw();if(tick===maxT)pause();}
function play(){
  if(editing) toggleEdit();
  if(playing||!maxT) return pause();
  if(tick===maxT) jump(0);
  playing=true;$('play').textContent='Ⅱ 暫停';
  timer=setInterval(()=>jump(tick+1),430/Number($('speed').value));
}
function toggleEdit(){
  pause();editing=!editing;$('editor').hidden=!editing;$('edit').textContent=editing?'關閉編輯':'編輯地圖';
  panels.forEach(p=>p.canvas.classList.toggle('editing',editing));
  if(editing){historyStack=[];$('layer').value='route';$('focus').value='-1';}
  jump(0);
}
function keep(){historyStack.push([rows,tasks,activeSeed]);if(historyStack.length>60)historyStack.shift();}
function clickCell(j,v) {
  if(v<0) return;
  if(!editing) {
    const i=runs[j].paths.findIndex(p=>p[tick]===v);
    $('focus').value=Number($('focus').value)===i?-1:i;draw();return;
  }
  const pen=$('pen').value, i=Number($('who').value), w=rows[0].length;
  const a=tasks.map(t=>[...t]),g=rows.slice();
  if(pen==='wall') {
    if(a.some(t=>t.includes(v))) throw Error('這格是起點或終點，請先移動端點。');
    const y=Math.floor(v/w), x=v%w, s=g[y];
    g[y]=s.slice(0,x)+(s[x]==='#'?'.':'#')+s.slice(x+1);
  } else {
    const col=pen==='start'?0:1;
    if(rows.join('')[v]!=='.' || a.some((p,j)=>j!==i && p[col]===v)) throw Error('請選擇沒有相同類型端點的道路。');
    a[i][col]=v;
  }
  keep();setCase(g,a,activeSeed,true);
}
$('blank').onclick=()=>guard(()=>{
  const w=number('width'),h=number('height'),n=Math.min(number('count'),w*h);
  keep();setCase(Array(h).fill('.'.repeat(w)),Array.from({length:n},(_,i)=>[i,w*h-i-1]),number('seed'),true);
});
$('undo').onclick=()=>{if(historyStack.length)setCase(...historyStack.pop(),true);};
$('edit').onclick=$('finish').onclick=toggleEdit;
$('play').onclick=play;
$('reset').onclick=()=>{pause();jump(0);};
$('step').onclick=()=>{pause();if(editing) toggleEdit();jump(tick+1);};
$('time').oninput=()=>{pause();const v=Number($('time').value);if(editing) toggleEdit();jump(v);};
$('speed').onchange=()=>{if(playing){pause();play();}};
$('limit').onchange=()=>guard(calculate);
$('focus').onchange=$('layer').onchange=draw;
$('scene').onchange=()=>guard(()=>{if(editing)toggleEdit();if($('count').disabled && !['bay','middle'].includes($('scene').value))$('count').value=16;loadScene();});
$('run').onclick=()=>guard(loadScene);
$('save').onclick=()=>{
  const data={format:'pathflow-1',grid:rows,tasks,seed:activeSeed,limit:Number($('limit').value),
    runs:runs.map(({strategy,paths,order,status})=>({strategy,paths,order,status}))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='PathFlow-'+activeSeed+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
};
$('load').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const files=Array.from($('file').files);$('file').value='';if(!files.length)return;
  $('alert').hidden=true;pause();
  try {
    if(files.some(f=>f.size>5000000))throw Error('單一檔案上限為 5 MB。');
    let grid,agents,seed=number('seed'),methods=[],limit=256;
    if(files[0].name.toLowerCase().endsWith('.json')) {
      const d=JSON.parse(await files[0].text());
      grid=d.grid;agents=d.tasks;seed=d.seed;
      if(![256,512].includes(d.limit) || !Number.isInteger(seed) || seed<1 || seed>2147483647) throw Error('此頁僅支援 256 或 512 步，種子為正的 31 位元整數。');
      limit=d.limit;methods=d.runs?d.runs.map(r=>r.strategy):[d.strategy];
    } else {
      const map=files.find(f=>f.name.endsWith('.map')), sc=files.find(f=>f.name.endsWith('.scen'));
      if(!map||!sc)throw Error('請同時選取 .map 與 .scen。');
      const lines=(await map.text()).trim().split(/\r?\n/);
      grid=lines.slice(4).map(s=>s.replace(/[T@OW]/g,'#').replace(/[GS]/g,'.'));
      const w=grid[0].length,n=number('count');
      if(lines[1]!=='height '+grid.length || lines[2]!=='width '+w)throw Error('地圖尺寸不符。');
      agents=(await sc.text()).trim().split(/\r?\n/).slice(1,n+1).map(line=>{
        const [,name,width,height,x,y,a,b]=line.split(/\s+/);
        if(name!==map.name||+width!==w||+height!==grid.length||![x,a].every(i=>+i>=0&&+i<w)||![y,b].every(i=>+i>=0&&+i<grid.length))
          throw Error('情境與地圖不符。');
        return [+x+w*y,+a+w*b];
      });
      if(agents.length<n) throw Error('情境中的 NPC 數量不足。');
    }
    if(!Array.isArray(grid)||!grid.every(x=>typeof x==='string')||!Array.isArray(agents)||
       !agents.every(a=>Array.isArray(a)&&a.length===2))throw Error('檔案格式不正確。');
    simulate(grid,agents,'independent',seed);
    $('limit').value=limit;methods.slice(0,2).forEach((k,i)=>{if(Object.hasOwn(names,k))panels[i].sel.value=k;});
    if(editing)toggleEdit();setCase(grid,agents,seed,true);
  } catch(e) {guard(()=>{throw e;});}
};
document.querySelectorAll('[data-tab]').forEach(btn=>btn.onclick=()=>{
  pause();document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b===btn));
  for(const id of ['lab','data','guide']) $(id).hidden=id!==btn.dataset.tab;
  draw();
});
document.addEventListener('keydown',e=>{
  if($('lab').hidden||editing||/INPUT|BUTTON|SELECT|SUMMARY/.test(e.target.tagName)) return;
  if(e.code==='Space'){e.preventDefault();play();}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();pause();jump(tick+(e.key==='ArrowLeft'?-1:1));}
});
window.addEventListener('resize',draw);
guard(loadScene);

function showFindings() {
  const methods=['fixed','random','shortest','longest','topology'];
  const body=methods.map(method=>{
    const v=published.stats[method];
    return '<tr><td>'+names[method]+'</td><td>'+v.success+' / '+v.n+'</td><td>'+
      (100*v.rate).toFixed(1)+'%</td><td>'+Number(v.avg_delay).toFixed(3)+'</td><td>'+
      Number(v.makespan).toFixed(2)+'</td><td>'+Number(v.median_ms).toFixed(2)+'</td></tr>';
  }).join('');
  $('findings').innerHTML='<article><h2>走廊裡的優勢，沒有延伸到整批地圖</h2>'+
    '<p>在 42 組雙向走廊中，讓離岔路較遠的 NPC 先規劃，成功 38 組，固定順序成功 19 組。換到 500 個公開地圖案例，兩者只差一組，而且方向反轉。</p>'+
    '<div class="overflow"><table><thead><tr><th>排序</th><th>成功數</th><th>成功率</th><th>平均延遲</th><th>平均完工</th><th>中位耗時 ms</th></tr></thead><tbody>'+body+'</tbody></table></div>'+
    '<p>5 張地圖 × 20 組情境 × 5 種人數。規劃上限 256 步。成功率與耗時包含所有案例，延遲與完工步數只計五種策略都成功的 467 組。隨機排序採種子 42。此處顯示 C++ 實測值，互動模式使用 JavaScript。</p>'+
    '<h2>換一組起終點，結果就會反轉</h2><p>在 maze-32-32-4 的同一張地圖、同樣 100 個 NPC 下，兩種排序有五個案例的成敗不同。下面兩個按鈕各載入其中一組，路徑會即時重算。</p>'+
    '<div class="actions"><button data-replay="3">情境 03 · 岔路優先成功</button><button data-replay="7">情境 07 · 固定順序成功</button></div>'+
    '<h2>把上限從 256 改成 512 步</h2><p>按上方任一情境後，只更動「步數上限」。情境 03 的固定順序要 263 步，情境 07 的岔路優先要 397 步。原本超出 256 步的 57 次試跑在 512 步內全部成功。合併原結果，固定順序和岔路優先都能完成 495／500 組。</p>'+
    '<h2>什麼時候該看延遲？</h2><p>若玩家關心全隊通過的時間，長程優先在共同成功案例裡平均花 64.25 步，固定順序平均花 68.07 步。這是本批場景的結果，無法保證適用於其他地圖。比較 50 與 100 人時，還要注意共同成功的樣本由 98 組降至 69 組。</p>'+
    '<p>資料來源為 <a href="https://www.movingai.com/benchmarks/mapf.html">Moving AI Lab</a>（Nathan Sturtevant，Stern et al., 2019）。場景座標以一維索引重編，採 <a href="https://opendatacommons.org/licenses/by/1-0/">ODC-By 1.0</a>。</p></article>';
  document.querySelectorAll('[data-replay]').forEach(button=>{
    button.onclick=()=>guard(()=>{
      if(editing)toggleEdit();
      panels[0].sel.value='fixed';panels[1].sel.value='topology';
      $('limit').value='256';$('layer').value='traffic';
      document.querySelector('[data-tab="lab"]').click();
      setCase(published.grid.slice(),published.tasks[button.dataset.replay].map(t=>t.slice()),42,true);
      window.scrollTo(0,0);
    });
  });
}
showFindings();
