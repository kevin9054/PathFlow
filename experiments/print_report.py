"""Print the authored research report and its first two pages. Requires Chromium and CJK fonts."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page=browser.new_page()
    page.emulate_media(media='print')
    page.goto(Path('docs/report.html').resolve().as_uri())
    page.evaluate('document.fonts.ready')
    assert page.evaluate('Array.from(document.images).every(i=>i.naturalWidth>0)')
    gaps=page.evaluate("""Array.from(document.querySelectorAll('section'),s=>{
        const f=s.querySelector('footer');
        return Math.floor(f.getBoundingClientRect().top-f.previousElementSibling.getBoundingClientRect().bottom)
    })""")
    print('Space before footers (px)',gaps)
    if len(gaps)!=12 or min(gaps)<8:
        raise ValueError('Check font availability, page count or overflow')
    for name, pages in [('report','1-12'),('summary','1-2')]:
        page.pdf(path='docs/PathFlow-'+name+'.pdf',page_ranges=pages,print_background=True,
                 prefer_css_page_size=True,tagged=True)
    browser.close()
