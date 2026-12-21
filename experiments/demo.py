"""Record the actual local simulator in discrete steps. Needs Playwright, Chromium, ffmpeg."""
from pathlib import Path
import os
import sys
import tempfile
import subprocess
from playwright.sync_api import sync_playwright

CSS="""
body{background:#eef3ef}
header,.title,.toolbar,.playbar,.under,.insight,details,footer{display:none!important}
.wrap{max-width:1230px;padding:0 25px}
.boards{margin:0;gap:20px}
.cardtop{padding:9px 16px}
.stats{padding:9px 0}
.rank{padding:6px 13px}
#stage{height:106px;display:flex;align-items:center;gap:20px}
#stage strong{font:700 30px Arial;color:#087858}
#stage b{font-size:26px;border-left:1px solid #95b2aa;padding-left:20px}
#stage span{margin-left:auto;font:600 18px monospace}
#lower{position:absolute;bottom:0;left:0;right:0;height:113px;background:#112f34;color:white;padding:14px 51px}
#lower b{font-size:24px;display:block;color:white}
#lower span{display:block;font-size:19px;color:#a7e1cc;margin-top:5px}
"""
def record(pg,work):
    pg.goto(Path('PathFlow.html').resolve().as_uri())
    pg.add_style_tag(content=CSS)
    pg.evaluate("""() => {
      document.querySelector('#lab').insertAdjacentHTML('afterbegin','<div id="stage"><strong>PathFlow</strong><b></b><span></span></div>');
      document.body.insertAdjacentHTML('beforeend','<div id="lower"><b></b><span></span></div>');
    }""")
    lines=[]
    def shot(t,seconds,title,body,note):
        idx=len(lines)//2
        pg.evaluate("""([t,title,body,note])=>{
          jump(t);
          document.querySelector('#stage b').textContent=title;
          document.querySelector('#stage span').textContent='T '+tick+' / '+maxT+'    •    '+tasks.length+' NPC';
          document.querySelector('#lower b').textContent=body;
          document.querySelector('#lower span').textContent=note;
        }""",[t,title,body,note])
        name=f'{idx:03}.png'
        pg.screenshot(path=work/name)
        lines.extend([f"file '{name}'",f'duration {seconds}'])
    def choose(name):
        pg.evaluate("""key=>{$('scene').value=key;loadScene()}""",name)
    def layer(key):
        pg.evaluate("k=>{$('layer').value=k;draw()}",key)
    a='01　同一張地圖，誰先走？'
    shot(0,6,a,'16 名 NPC 要到貨站的另一側。兩邊只改變規劃順序。','左側按編號排路徑，右側讓離岔路較遠的人先規劃。')
    for t in range(1,34):
        shot(t,.25,a,'每一步都要避免同格碰撞與迎面交換。','虛線是剩餘路徑，空心圓是目的地。抵達後下一步移除。')
    layer('hits')
    shot(0,5,a,'各走各的最短路徑，這一組原本有 47 次兩兩衝突。','熱圖顯示協調前的衝突。正式解必須通過獨立驗證器。')
    choose('bay')
    layer('route')
    a='02　唯一的避車格'
    shot(0,7,a,'一號從左出發，二號從右出發。只有一號旁邊有空間可讓路。','左側一號先規劃，二號無路可排。右側先保留二號的直行路徑。')
    for t in range(1,8):
        shot(t,1.5,a,'看右側的一號如何進入避車格，再回到走廊。','先規劃者的路徑會寫入預約表，後規劃者可以等待或繞路。')
    choose('middle')
    shot(0,7,'03　兩種順序都失敗','避車格移到中央後，必須連先走的人都配合。','聯合 BFS 可以在 6 步完成。固定先行者的最短路徑會排除這個解。')
    shot(0,7,'03　走廊實驗的界線','共 42 個可解走廊。岔路遠者優先成功 38 組，固定順序成功 19 組。','剩下四例都在正中央。這批人工地圖只能解釋會車機制。')
    for k,title,fail,end in [(3,'04　迷宮情境 03','固定順序',263),(7,'05　迷宮情境 07','岔路遠者優先',397)]:
        pg.evaluate("""k=>document.querySelector('[data-replay="'+k+'"]').click()""",k)
        shot(0,7,title,fail+'在 256 步內無法讓所有 NPC 抵達。','來源為 Moving AI Lab 的 maze-32-32-4。背景顯示各格實際佔用時間。')
        pg.evaluate("()=>{$('limit').value='512';calculate()}")
        layer('none')
        for t in [0,10,20,30,50,80,110,150,200,256,end]:
            shot(t,.75,title,'只改變上限，從 256 步增加到 512 步。','時間軸採抽樣快轉，'+fail+'在第 '+str(end)+' 步完成。')
        layer('waits')
        shot(0,6,title,'先分辨搜尋被截斷，還是預約真的擋住了路。','這裡是等待熱圖。所有 57 次被截斷的搜尋，延長上限後都找到解。')
    pg.evaluate("""()=>{$('count').value=16;$('limit').value='256';panels[1].sel.value='longest'}""")
    choose('depot')
    layer('route')
    a='06　回到整批實驗'
    shot(0,8,a,'5 張地圖、100 份情境、5 種人數，共 500 個配對案例。','256 步內，固定順序成功 492 組，岔路優先成功 491 組。延長截斷案例後兩者都成功 495 組。')
    for t in range(0,34,2):
        shot(t,.5,a,'在五種策略共同成功的 467 組中，長程優先的平均延遲較低。','整批平均每人額外步數由 0.946 降至 0.709。畫面是示意貨站，數字來自公開地圖。')
    shot(0,7,'07　結論與限制','局部岔路資訊有助於特定會車，無法保證一般地圖的成功率。','C++17 研究核心　／　Python 實驗分析　／　Moving AI Lab，Stern et al. 2019，ODC-By 1.0')
    (work/'frames.txt').write_text('\n'.join(lines+[lines[-2]])+'\n')
    print(len(lines)//2,'simulation frames',flush=True)

if __name__=='__main__':
    dest=Path(sys.argv[1] if len(sys.argv)>1 else 'docs/PathFlow-demo.mp4').resolve()
    with tempfile.TemporaryDirectory() as temp:
        work=Path(temp)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
            page=browser.new_page(viewport={'width':1280,'height':720})
            record(page,work)
            browser.close()
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','concat','-safe','0',
            '-i','frames.txt','-vf','fps=4,format=yuv420p','-c:v','libx264','-threads','3',
            '-preset','fast','-crf','22','-movflags','+faststart',dest],cwd=work,check=True)
