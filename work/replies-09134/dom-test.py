"""Exercise the production chat-row reader on synthetic translated and untranslated pages."""
import html
import json
from pathlib import Path
import subprocess
import tempfile

here = Path(__file__).resolve().parent / 'extension'
source = (here/'content.js').read_text()
def section(start, end):
    return source[source.index(start):source.index(end,source.index(start))]
script = '\n'.join([
    (here/'creator-intent.js').read_text(),
    section('  function applicationElements', '  function srcKey('),
    section('  const ORIG =','  let fillAt'),
    section('  function extract(container','  // 滚动加载'),
    """const runState={singleRunning:false},site=()=>({}),readShop=()=>({name:''}),rowMedia=()=>[],requestThumb=()=>{};
    const result=[...document.querySelectorAll('main')].map(room=>extract(room).map(m=>[m.sender,!!m.sampleApplication,!!m.productOnly,m.text,!!m.noOrig]));
    document.getElementById('result').textContent=JSON.stringify(result);"""
])
card = '<section><header><span>免费样品申请</span><span>待审核</span></header><div>Red ₱417.17</div><footer><button>拒绝</button><button>同意</button></footer></section>'
english = card.replace('免费样品申请','Free sample request').replace('待审核','Pending review').replace('拒绝','Reject').replace('同意','Approve')
english = english.replace('<header>','<header style="display:flex;gap:20px">')
body = '<main><div><div>'+card+'</div></div></main><main><div><p>11:34 AM</p>'+english+'<p>Thank you</p></div></main><main><div><a href="https://www.tiktok.com/view/product/123456">Selected bag</a></div></main>'
with tempfile.TemporaryDirectory(prefix='bd-dom-') as temp:
    root=Path(temp); page=root/'test.html'
    page.write_text('<meta charset=utf-8><style>main{width:800px}section{margin:auto;width:400px}</style>'+body+'<pre id="result"></pre><script>'+script+'</script>')
    cmd=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+str(root/'profile'),'--dump-dom',page.as_uri()]
    r=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=30)
    if r.returncode: raise RuntimeError('Chrome exit '+str(r.returncode)+': '+r.stderr.decode()[-750:])
    result=json.loads(html.unescape(r.stdout.decode().split('<pre id="result">',1)[1].split('</pre>',1)[0]))
    assert len(result[0])==1 and result[0][0][:3]==['creator',True,False],result
    assert [m[0] for m in result[1]]==['system','creator','creator'] and result[1][1][1],result
    assert result[2][0][:3]==['creator',False,True],result
    print('Passed Chrome DOM extraction for centered application cards, neighboring messages and an anchored product link.')
