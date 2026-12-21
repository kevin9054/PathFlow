"""Optional desktop/mobile smoke test. Pass a standalone HTML or web/index.html."""
from pathlib import Path
import sys
import os
from playwright.sync_api import sync_playwright
import tempfile

with sync_playwright() as pw, tempfile.TemporaryDirectory() as td:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    pg=browser.new_page(viewport=dict(width=1400,height=925))
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.goto(Path(sys.argv[1] if len(sys.argv)>1 else 'web/index.html').resolve().as_uri())
    assert pg.locator('.status').all_text_contents()==['● 全部可達']*2
    if len(sys.argv)>2: pg.screenshot(path=sys.argv[2],full_page=True)
    pg.select_option('#scene','bay')
    assert '阻擋' in pg.locator('.status').first.inner_text()
    assert pg.locator('.stats').last.locator('b').all_text_contents()[1:]==['7','0.50','1.50']
    pg.click('#step')
    assert 'T 1 / 7' in pg.inner_text('#tick')
    pg.click('#play')
    pg.wait_for_function("document.querySelector('#tick').textContent.includes('T 2 /')",timeout=5000)
    pg.click('#play')
    pg.click('#reset')
    for key in ['d','demand','traffic','waits','hits','degree','none','route']:
        pg.select_option('#layer',key)
    with pg.expect_download() as download:
        pg.click('#save')
    saved=Path(td)/'bay.json'
    download.value.save_as(saved)
    pg.select_option('#scene','middle')
    assert all('阻擋' in s for s in pg.locator('.status').all_text_contents())
    pg.set_input_files('#file',saved)
    pg.wait_for_function("document.querySelector('#scene').value==='custom'")
    assert '可達' in pg.locator('.status').last.inner_text()
    pg.click('#edit')
    pg.fill('#width','10')
    pg.fill('#height','10')
    pg.click('#blank')
    pg.locator('canvas').first.click(position=dict(x=280,y=120))
    pg.click('#undo')
    pg.click('#finish')
    pg.set_input_files('#file',['examples/bay.map','examples/bay.scen'])
    pg.wait_for_function("document.querySelector('#width').value==='5'")
    pg.select_option('#scene','open')
    pg.fill('#count','100')
    pg.click('#run')
    assert pg.locator('#agentTable tbody tr').count()==100
    for scenario,winner in [(3,1),(7,0)]:
        pg.click('[data-tab=data]')
        pg.click(f'[data-replay="{scenario}"]')
        assert '可達' in pg.locator('.status').nth(winner).inner_text()
        assert '可達' not in pg.locator('.status').nth(1-winner).inner_text()
        pg.select_option('#limit','512')
        assert pg.locator('.status').all_text_contents()==['● 全部可達']*2
        assert pg.locator('.stats').nth(1-winner).locator('b').all_text_contents()[1]==('263' if scenario==3 else '397')
    for w in [1366,390,360]:
        pg.set_viewport_size(dict(width=w,height=860))
        for tab in ['data','guide','lab']:
            pg.click('[data-tab='+tab+']')
            assert pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth+1'),(w,tab)
    assert not errors,errors
    assert pg.locator('#alert').is_hidden()
    browser.close()
    print('UI tests passed')
