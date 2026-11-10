from pathlib import Path
import shutil,json,subprocess,zipfile
b=Path('outputs');p=b/'bd-collector-step1-0.9.46';shutil.copytree(b/'bd-collector-step1-0.9.45',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.46';f.write_text(json.dumps(m,ensure_ascii=False,indent=2))
f=p/'content.js';s=f.read_text().replace("({index,ai:false,local:e.text||e.th,en:e.en,zh:e.zh})", "({index,id:e.id,scene:e.scene,note:e.note,ai:false,local:e.text||e.th,en:e.en,zh:e.zh})").replace("({index,ai:true,local:e.local,en:e.en,zh:e.zh})", "({index,scene:e.step,ai:true,local:e.local,en:e.en,zh:e.zh})");f.write_text(s)
f=p/'reply-console.js';s=f.read_text().replace("box.className='card';const text=", "box.className='replyCard';const title=document.createElement('b');title.className='replyCardTitle';title.textContent=(card.ai?'AI · ':card.id?'#'+card.id+' ':'')+(card.scene||'推荐回复');const text=").replace("text.style.whiteSpace='pre-wrap';", "text.className='replyCardText';").replace("text.textContent=(card.ai?'AI · ':'')+", "text.textContent=").replace("zh.textContent=card.zh;", "zh.className='replyCardZh';zh.textContent=card.zh;const note=document.createElement('div');note.className='replyCardNote';note.textContent=card.note?'备注：'+card.note:'';note.hidden=!card.note;const actions=document.createElement('div');actions.className='replyCardActions';").replace("box.append(text,zh,fill);", "actions.append(fill);box.append(title,text,zh,note,actions);");f.write_text(s)
f=p/'sidepanel.html';s=f.read_text().replace('</style>', '''
/* Reply cards have their own layout; invitation message grids stay scoped to .card. */
#replyCards{display:flex;flex-direction:column;gap:10px;min-width:0}
#replyCards .replyCard{display:block;box-sizing:border-box;width:100%;min-width:0;padding:12px;border:1px solid #dde1e6;border-radius:9px;background:#fff}
.replyCardTitle{display:block;font-size:14px;line-height:1.5;margin-bottom:8px}
.replyCardText{display:block;width:100%;box-sizing:border-box;font-size:15px;line-height:1.55;white-space:pre-wrap;word-break:normal;overflow-wrap:anywhere;writing-mode:horizontal-tb}
.replyCardZh{display:block;font-size:13px;color:#89909c;line-height:1.6;margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere}
.replyCardNote{display:block;color:#c97600;font-size:12px;line-height:1.6;margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere}.replyCardNote[hidden]{display:none}
.replyCardActions{display:flex;justify-content:flex-start;margin-top:10px}.replyCardActions button{white-space:nowrap;flex:none;padding:6px 18px;margin:0}
</style>''');f.write_text(s)
with(p/'使用说明.md').open('a')as f:f.write('\n\n0.9.46：侧边栏推荐回复改用独立replyCard纵向布局，标题/原文/中文/备注/按钮分行，修复误用批量消息三列grid导致正文窄列、按钮竖排。content仅为侧边栏补传已有编号、场景、备注；推荐、AI调用及发送逻辑不改。服务器继续使用0.9.45。\n')
for f in p.glob('*.js'):subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
with zipfile.ZipFile(b/'bd-collector-step1-0.9.46.zip','w',zipfile.ZIP_DEFLATED)as z:
 for f in p.iterdir():z.write(f,f.relative_to(p.parent))
with zipfile.ZipFile(b/'bd-collector-step1-0.9.46.zip')as z:assert z.testzip()is None
assert "box.className='card'"not in (p/'reply-console.js').read_text()
assert "id:e.id,scene:e.scene,note:e.note"in(p/'content.js').read_text()
print('0.9.46 packaged; all JS syntax and ZIP checks passed; dedicated card layout and metadata verified.')
