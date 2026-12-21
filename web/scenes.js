'use strict';
function scene(key, count, seed) {
  if(key==='bay'||key==='middle') {
    const rows=[key==='bay'?'#.###':'##.##','.....'];
    return {rows,tasks:[[5,9],[9,5]]};
  }
  let x=seed|0;
  function random(n) {x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n;}
  function shuffle(a) {
    for(let i=a.length-1;i>0;--i) {
      let j=random(i+1); [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const w=count<=40?21:32,h=count<=40?13:32;
  const mx=w>>1, my=h>>1;
  const rows=Array.from({length:h},(_,y)=>Array.from({length:w},(_,i)=>{
    const a=Math.abs(i-mx), b=Math.abs(y-my);
    if(key==='depot') {
      if(a===5 && b!==3 && b!==0) return '#';
      if(a<=2 && b===2 || a===2 && b===1 || a===8 && b>=2 && b<=4) return '#';
    }
    if(key==='cross' && (a>2 && b>2)) return '#';
    if(key==='doors' && i===mx && b!==Math.floor(h/4)) return '#';
    if(key==='random' && random(100)<16) return '#';
    return '.';
  }).join(''));
  const open=Array.from(rows.join(''),(c,i)=>c==='.'?i:-1).filter(i=>i>=0);
  if(count>open.length) throw Error('道路不足，請減少 NPC 數量或改用其他地圖。');
  let starts=shuffle(open.slice()).slice(0,count);
  if(key==='depot' || key==='doors') {
    const left=shuffle(open.filter(v=>v%w<mx-2));
    const right=shuffle(open.filter(v=>v%w>mx+2));
    if(left.length>=Math.ceil(count/2) && right.length>=Math.ceil(count/2))
      starts=starts.map((_,i)=>i%2?right.pop():left.pop());
  }
  let goals=shuffle(open.slice()).slice(0,count);
  if(key==='depot'||key==='doors'||key==='cross') {
    goals=starts.map(v=>w*h-1-v);
    if(goals.some(v=>rows.join('')[v]!=='.')) goals=shuffle(open.slice()).slice(0,count);
  }
  return {rows,tasks:starts.map((v,i)=>[v,goals[i]])};
}
if(typeof module!=='undefined') module.exports=scene;
