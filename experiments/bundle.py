"""Build a single offline simulator. No CDNs, accounts or HTTP server."""
from pathlib import Path
import re
import sys

def bundle():
    web=Path(__file__).resolve().parents[1]/'web'
    html=(web/'index.html').read_text(encoding='utf-8')
    html=html.replace('<link rel="stylesheet" href="style.css">',
                      '<style>'+(web/'style.css').read_text(encoding='utf-8')+'</style>')
    def source(match):
        js=(web/match.group(1)).read_text(encoding='utf-8')
        if '</script' in js.lower():
            raise ValueError('Unexpected script delimiter')
        return '<script>'+js+'</script>'
    return re.sub(r'<script src="([a-z]+\.js)"></script>',source,html)

if __name__=='__main__':
    Path(sys.argv[1] if len(sys.argv)>1 else 'PathFlow.html').write_text(bundle(),encoding='utf-8')
