/* Optional Node.js cross-language regression tests. No NPM dependencies. */
'use strict';
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const simulate=require('../web/engine.js'),scene=require('../web/scenes.js');
const binary=process.argv[2]||'build/pathflow';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pathflow-'));
const [map,scen,file]=['test.map','test.scen','out.json'].map(name=>path.join(tmp,name));
let cases=0;
try {
  for (const [name,k,seed] of [['bay',2,1],['middle',2,3],['depot',16,42],
      ['doors',20,13],['cross',25,31],['random',25,95],['open',12,223]]) {
    const {rows,tasks}=scene(name,k,seed), w=rows[0].length, h=rows.length;
    fs.writeFileSync(map,['type octile','height '+h,'width '+w,'map',...rows].join('\n')+'\n');
    const records=tasks.map(([a,b])=>[0,'test.map',w,h,a%w,Math.floor(a/w),b%w,Math.floor(b/w),0].join(' '));
    fs.writeFileSync(scen,['version 1',...records].join('\n')+'\n');
    for(const method of ['topology','fixed','longest','shortest','random','c','dc','dl','cl','dcl','near']) {
      execFileSync(binary,['--map',map,'--scenario',scen,'--strategy',method,'--agents',String(k),
        '--seed',String(seed),'--replay',file]);
      const ref=JSON.parse(fs.readFileSync(file)),web=simulate(rows,tasks,method,seed);
      for(const key of ['status','failed','paths','makespan','soc'])
        assert.deepEqual(web[key],ref[key],name+' '+method+' '+key);
      if(web.status!=='unreachable') {
        assert.deepEqual(web.order,ref.order);
        assert.equal(web.conflicts.reduce((s,a)=>s+a.count,0),ref.initial_swap+ref.initial_vertex);
      }
      cases++;
    }
  }
  console.log(cases+' C++ and JS cases agree');
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }
