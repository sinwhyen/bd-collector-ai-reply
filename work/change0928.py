from pathlib import Path
import shutil,json
b=Path('outputs');p=b/'bd-collector-step1-0.9.28';shutil.copytree(b/'bd-collector-step1-0.9.27',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.28';f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'main-world.js';s=f.read_text();s=s.replace("const listFor = input => [...document.querySelectorAll(SELECTORS.list)].find(n => n.contains(input));","const listFor = input => input&&[...document.querySelectorAll(SELECTORS.list)].find(n => n.contains(input));")
s=s.replace("  const searchInput = () => [...document.querySelectorAll(SELECTORS.search)].find(visible);",'''  const searchInput = () => {
    for(const list of document.querySelectorAll(SELECTORS.list)){
      const input=[...list.querySelectorAll(SELECTORS.search)].find(el=>visible(el)&&!el.disabled&&!el.closest('#workbench-container,[class*="chatRoom-"]'));
      if(input)return input;
    }
    return null;
  };
  function contactDiagnostics(started=Date.now()){
    const input=searchInput(),list=listFor(input);
    return {placeholder:input?.getAttribute('placeholder')||'',region:list?String(list.className):'未找到左侧会话列表',inputValue:input?.value||'',elapsedMs:Date.now()-started,names:resultCards(input).map(cardNames)};
  }''')
s=s.replace("if (!input) throw new Error('未找到搜索框');","if (!input) throw new Error('未找到左侧会话搜索框');",1)
s=s.replace("    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, name);","    input.focus();\n    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, name);",1)
s=s.replace("    if (handler) callReact(handler,input,'change');\n  }\n  const avatarLoaded", "    if (handler) callReact(handler,input,'change');\n    console.log('[BD点击] 左侧会话搜索框',contactDiagnostics());\n  }\n  const avatarLoaded")
s=s.replace("    let lastChange = Date.now(), avatarSince = 0, avatarCard = null;","    const started=Date.now();\n    let lastChange = Date.now(), avatarSince = 0, avatarCard = null;")
s=s.replace("console.log('[BD点击] 搜索诊断', { 卡片数量:","console.log('[BD点击] 搜索诊断', { ...contactDiagnostics(started),卡片数量:")
s=s.replace("if (cards.length === 1 && !matchesFor(searchInput(), name).length) throw new Error('搜索结果名字不一致：卡片显示 ' + cardNames(cards[0]).join(' / '));","if (!matchesFor(searchInput(), name).length) throw new Error('搜索结果名字不一致：搜索到 ' + cards.map(card=>cardNames(card).join(' / ')).join('、'));")
s=s.replace("const switchedTo = name => [...document.querySelectorAll(SELECTORS.header)].some(header => visible(header) &&\n    [...header.querySelectorAll('*')].some(el => sameName(el, name)));","const switchedTo = name => [...document.querySelectorAll(SELECTORS.header)].some(header => visible(header) &&\n    [header,...header.querySelectorAll('*')].some(el => nospace(origText(el))===nospace(name)));")
a=s.index("      const input = [...document.querySelectorAll(SELECTORS.search)].find(visible);")
s=s[:a]+s[a:].replace("const input = [...document.querySelectorAll(SELECTORS.search)].find(visible);","const input = searchInput();",1)
s=s.replace("if (attempt > 1) await delay(1500);","if (attempt > 1) {setSearch('');await delay(150);setSearch(name);}")
s=s.replace("            ready = await readyContact(name);\n            reactClick(ready.card);","""            ready = await readyContact(name);
            // Sending reorders/replaces the list. Never click a retained readiness element.
            const freshInput=searchInput(),fresh=matchesFor(freshInput,name);
            if(freshInput?.value!==name||fresh.length!==1||!fresh[0].isConnected)throw new Error('点击前会话列表已刷新，重新搜索');
            reactClick(fresh[0]);""")
# MAIN-world reset bridge: independent bounded stages and fresh DOM after each stage.
a=s.index('  let busy = false;')
s=s[:a]+'''  async function resetInvite(name){
    const started=Date.now(),warnings=[];
    const stage=async(label,fn)=>{try{await fn();console.log('[BD复位]',name,'|',label,'| 完成');}catch(e){warnings.push(label+'：'+e.message);console.log('[BD复位]',name,'|',label,'| 警告:',e.message);}};
    await stage('关闭图片弹窗',async()=>{if(imageDialog()&&!await cancelImageDialog(name))throw new Error('图片弹窗无法关闭');});
    await stage('关闭其他浮层',async()=>{
      for(let i=0;i<3;i++){
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));
        await delay(100);
      }
    });
    await stage('焦点 blur',async()=>document.activeElement?.blur?.());
    await stage('清空右侧商品搜索',async()=>{
      const pane=currentProductPane();if(pane&&productSearchInput(pane))await writeProductSearch('',name);
    });
    await stage('切回个人主页',async()=>{
      if(!coreTabs())return;
      const result=await switchTab('profile','个人主页',pane=>!!pane&&paneShown(pane),name);
      if(!result.ok)throw new Error('未切回个人主页');
    });
    await stage('清空左侧会话搜索',async()=>setSearch(''));
    let signature='',stableSince=Date.now(),stable=false;
    await stage('等待会话列表稳定',async()=>{
      const deadline=Date.now()+5000;
      while(Date.now()<deadline){
        const input=searchInput();
        if(input&&listFor(input)){
          const cards=resultCards(input),next=JSON.stringify([cards.length,cards[0]?cardNames(cards[0]):[]]);
          if(next!==signature){signature=next;stableSince=Date.now();}
          else if(Date.now()-stableSince>=1000){stable=true;break;}
        }else stableSince=Date.now();
        await delay(100);
      }
      if(!stable)throw new Error('5秒内列表未稳定');
    });
    const blocked=!!imageDialog()||[...document.querySelectorAll('.arco-modal,[role="dialog"]')].some(visible);
    console.log('[BD复位]',name,'| 结束 | 列表稳定:',stable,'| 仍有弹窗:',blocked,'| 警告:',warnings,'| 用时:',Date.now()-started,'| 搜索框:',contactDiagnostics(started));
    return {blocked,warnings,stable};
  }
'''+s[a:]
s=s.replace("'BD_SHOW_PROFILE'].includes(m.type)","'BD_SHOW_PROFILE', 'BD_INVITE_RESET'].includes(m.type)")
s=s.replace("SEND_IMAGE|SEND_PRODUCT|SHOW_PROFILE)$","SEND_IMAGE|SEND_PRODUCT|SHOW_PROFILE|INVITE_RESET)$")
s=s.replace("    try {\n      if (m.type === 'BD_FILL_REPLY')", "    try {\n      if(m.type==='BD_INVITE_RESET'){const result=await resetInvite(m.name);reply(true,'',result);return;}\n      if (m.type === 'BD_FILL_REPLY')")
f.write_text(s)
f=p/'content.js';s=f.read_text();s=s.replace("type !== 'BD_SHOW_PROFILE'","!['BD_SHOW_PROFILE','BD_INVITE_RESET'].includes(type)")
s=s.replace('SEND_IMAGE|SEND_PRODUCT|SHOW_PROFILE|READ_MESSAGES','SEND_IMAGE|SEND_PRODUCT|SHOW_PROFILE|INVITE_RESET|READ_MESSAGES')
s=s.replace("  // 会话底部", "  // 会话底部",1)
s=s.replace("if(readCard().name!==name)","if(inviteNormalize(readCard().name).toLowerCase()!==inviteNormalize(name).toLowerCase())").replace("if(!current||readCard().name!==name)","if(!current||inviteNormalize(readCard().name).toLowerCase()!==inviteNormalize(name).toLowerCase())")
s=s.replace("if (card.name !== item.name || !c) return false;","if (inviteNormalize(card.name).toLowerCase() !== inviteNormalize(item.name).toLowerCase() || !c) return false;")
needle="          } finally {\n            render();\n            await setLocal(taskStorageKey(real ? 'bdInviteResults'"
repl="""          } finally {
            try{
              const reset=await mainRequest('BD_INVITE_RESET',item.name,25000);
              console.log('[BD复位]',item.name,'| content 收到:',reset);
              if(reset.blocked){runState.inviteStop=true;q('.inviteStatus').textContent='复位后仍有弹窗，请手动关闭后继续';}
            }catch(error){console.log('[BD复位]',item.name,'| 复位失败:',error.message);}
            render();
            await setLocal(taskStorageKey(real ? 'bdInviteResults'"""
assert needle in s;s=s.replace(needle,repl)
f.write_text(s)
