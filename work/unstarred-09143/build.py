"""Build the optional newest unstarred queue on the current release."""
from pathlib import Path
from zipfile import ZipFile
import importlib.util
import io
import tarfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('release', HERE.parent/'progress-card/build.py')
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
old, new = '0.9.142', '0.9.143'
def versioned(data):
    return data.replace(old.encode(), new.encode())
def change(source, before, after):
    assert source.count(before) == 1, before
    return source.replace(before, after)
with ZipFile(release.OUTPUT/release.PACKAGE.format(old)) as z:
    assert z.testzip() is None
    bundle={n.split('/',1)[1]:z.read(n) for n in z.namelist() if not n.endswith('/')}
with tarfile.open(fileobj=io.BytesIO(bundle['application.tar.gz'])) as app:
    def read(name): return versioned(app.extractfile('extension/'+name).read()).decode()
    main,content,panel=map(read,['main-world.js','content.js','reply-console.js'])

main=change(main,'  function listCards() {', '''  // A conversation's unread count and its unanswered label are independent.
  function hasUnrepliedLabel(card) {
    for (const el of card.querySelectorAll('span,div,label,small,[aria-label],[title]')) {
      if (!visible(el) || el.closest(SELECTORS.name) || el.childElementCount > 1) continue;
      if ([el.textContent, origText(el), el.getAttribute('aria-label'), el.getAttribute('title')]
          .some(value=>value && UNREPLIED.test(nospace(value)))) return true;
    }
    return false;
  }
  function listCards(checkLabel = false) {''')
main=change(main,'names, starred: !!star, how: star','names, unrepliedLabel:checkLabel && hasUnrepliedLabel(card), starred: !!star, how: star')
main=change(main,"console.log('[BD自动回复] 从顶部开始，先星标后普通');","console.log('[BD自动回复] 从未回复列表顶部开始');")
main=change(main,'      const cards=listCards();\n      for(const {card,...c} of cards)', '''      const cards=listCards(options.ignoreStarred===true);
      if(!findName && options.ignoreStarred){
        // The unstarred inbox is displayed newest first. Take the first live eligible
        // row in this viewport; earlier pages contained no eligible conversation.
        const fresh=cards.filter(c=>!c.starred && c.unrepliedLabel);
        if(fresh.some(c=>replyScanEligible(c,options))){
          replyScanCursor=null;
          return {cards:fresh.map(({card,...c})=>c),complete:false,foundNormal:true};
        }
      }
      for(const {card,...c} of cards)''')
main=change(main,'if(!findName && options.earlyStar &&','if(!findName && !options.ignoreStarred && options.earlyStar &&')
main=change(main,'    if(!findName&&complete){','    if(!findName&&complete&&!options.ignoreStarred){')
main=change(main,'foundStar:!!scan.foundStar };','foundStar:!!scan.foundStar, foundNormal:!!scan.foundNormal };')
main=change(main,'async function openCard(name, mode)', 'async function openCard(name, mode, ignoreStarred)')
main=change(main,"    const hit = listCards().find(match)","    const hit = listCards(ignoreStarred).find(match)")
main=change(main,"    if (!hit || !match(hit)) throw",'''    if(ignoreStarred && (!hit || !hit.card.isConnected || starOf(hit.card) || !hasUnrepliedLabel(hit.card)))return {ineligible:true};
    if (!hit || !match(hit)) throw''')
main=change(main,'await openCard(m.name,m.mode)', 'await openCard(m.name,m.mode,m.ignoreStarred===true)')
# Do not search an offscreen stale target in newest-first mode. A fresh pass picks again.
main=change(main,"(mode !== 'visible' && (await scanReplyList(name)).hit)","(!ignoreStarred && mode !== 'visible' && (await scanReplyList(name)).hit)")

content=change(content,"      if(msg.action==='autoStart')","      if(msg.action==='arIgnoreStarred')await setIgnoreStarred(msg.value===true);\n      if(msg.action==='autoStart')")
content=change(content,"  const arDay = ",'''  async function setIgnoreStarred(value) {
    if(autoReply.running)throw Error('请先停止自动回复，再切换星标设置。');
    config.autoReply={...(config.autoReply||{}),ignoreStarred:value};
    await saveConfig();
    renderAutoReply();
  }
  const arDay = ''')
content=change(content,"    for (const c of unreplied) {","    for (const c of unreplied) {\n      if(set.ignoreStarred && (c.starred || !c.unrepliedLabel))continue;")
content=change(content,"target = star || (complete && !starWaiting ? ready[0] : null) || null","target = (set.ignoreStarred ? ready[0] : star || (complete && !starWaiting ? ready[0] : null)) || null")
content=change(content,"if (!autoReply.dry && !confirm('正式自动回复：会一直扫描「未回复」列表里的达人（星标未回复优先），自动发送推荐内容，直到点「停止」。确定开始？')) return;", """const priority=arSettings().ignoreStarred?'仅回复带未回复标记的非星标达人，从最新开始':'星标未回复优先';
    if (!autoReply.dry && !confirm('正式自动回复：'+priority+'，自动发送推荐内容，直到点「停止」。确定开始？')) return;""")
content=change(content,"'星标未回复优先；同一达人至少间隔 '","priority+'；同一达人至少间隔 '")
content=change(content,"cycle:scanCycle,earlyStar:true,","cycle:scanCycle,earlyStar:!set.ignoreStarred,ignoreStarred:set.ignoreStarred===true,")
content=change(content,"if(!list.complete&&!list.foundStar)arLog('', '扫描中', '本段未找到可处理星标，将从当前位置继续向下检索');","if(!list.complete&&!list.foundStar&&!list.foundNormal)arLog('', '扫描中', '本段没有可处理的目标，继续向下查找');")
content=change(content,"'本次处理结束，下一轮回到顶部；先星标，再普通，已处理且无新消息的跳过'","'本次处理结束，下一轮回到顶部；'+priority")
content=change(content,"    await mainRequest('BD_OPEN_CARD', name, 26000);","    const opened=await mainRequest('BD_OPEN_CARD', name, 26000, {ignoreStarred:arSettings().ignoreStarred===true});\n    if(opened?.ineligible)return {kind:'stopped',reason:'会话资格已变化，重新从顶部查找'};")
content=change(content,"        await dispatchMain(type,name,timeout,{...extra,mode:'locate'});","        const located=await dispatchMain(type,name,timeout,{...extra,mode:'locate'});\n        if(located?.ineligible)return located;")
content=change(content,"自动回复「未回复」达人（星标未回复优先）</summary>","自动回复「未回复」达人</summary><label><input type=\"checkbox\" class=\"arIgnoreStar\"> 忽略星标达人（仅回复非星标，最新优先）</label>")
content=change(content,"      const setNum = ","      box.querySelector('.arIgnoreStar').onchange=e=>void setIgnoreStarred(e.target.checked).catch(err=>arLog('','设置失败',err.message));\n      const setNum = ")
content=change(content,"    box.querySelector('.arDry').disabled = autoReply.running;", """    box.querySelector('.arIgnoreStar').checked=arSettings().ignoreStarred===true;
    box.querySelector('.arIgnoreStar').disabled=autoReply.running;
    box.querySelector('.arDry').disabled = autoReply.running;""")

panel=change(panel,"autoTitle.textContent='自动回复「未回复」达人（星标未回复优先）'","autoTitle.textContent='自动回复「未回复」达人'")
panel=change(panel," const autoCard=document.createElement('section');",""" const ignoreLabel=document.createElement('label'), ignoreBox=document.createElement('input');
 ignoreLabel.className='dryRun';ignoreBox.type='checkbox';ignoreLabel.append(ignoreBox,' 忽略星标达人');
 ignoreBox.onchange=()=>void refresh('arIgnoreStarred',{value:ignoreBox.checked});
 const autoCard=document.createElement('section');""")
panel=change(panel,'autoCard.append(autoDry,autoActions','autoCard.append(ignoreLabel,autoDry,autoActions')
panel=change(panel,'renderAutoWithRecords(a);if(a){const st=',"""renderAutoWithRecords(a);if(a){
 ignoreBox.checked=a.settings?.ignoreStarred===true;ignoreBox.disabled=a.running;
 sub.textContent=ignoreBox.checked?'仅回复带「未回复」标记的非星标达人 · 每次从最新开始':'面向未回复达人 · 星标未回复优先';
 const st=""")
out={'extension/'+name:source.encode() for name,source in [('content.js',content),('main-world.js',main),('reply-console.js',panel)]}
release.package(bundle,out,old,new,versioned,'\r\n自动回复可勾选「忽略星标达人」，只回复带未回复标记的非星标达人，每次处理后从最新消息重新查找。\r\n','非星标达人最新优先')
