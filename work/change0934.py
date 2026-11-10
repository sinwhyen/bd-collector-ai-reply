from pathlib import Path
import shutil,json
p=Path('outputs/bd-collector-step1-0.9.34');shutil.copytree('outputs/bd-collector-step1-0.9.33',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.34';f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'main-world.js';s=f.read_text();a=s.index('  function setSearch(name)');b=s.index('  const avatarLoaded',a)
s=s[:a]+'''  function setSearch(name,dispatch=true){
    const input=searchInput();if(!input)throw new Error('未找到左侧会话搜索框');
    input.focus();const previous=input.value;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,name);
    input._valueTracker?.setValue(previous);
    if(dispatch)input.dispatchEvent(new Event('input',{bubbles:true}));
    console.log('[BD点击] 左侧会话搜索框',{...contactDiagnostics(),hasFocus:document.hasFocus(),visibility:document.visibilityState});
    return input;
  }
  const contactNames=()=>JSON.stringify(resultCards(searchInput()).map(cardNames));
  async function triggerContactSearch(name){
    const before=contactNames(),started=Date.now();let winner='';
    const effective=()=>searchInput()?.value===name&&(matchesFor(searchInput(),name).length>0||contactNames()!==before);
    const check=()=>waitFor(effective,1500,'搜索未生效').then(()=>true,()=>false);
    const ways=[
      ['input事件',async()=>setSearch(name)],
      ['React onChange',async()=>{const input=setSearch(name,false);let tried=false;for(const prop of props(input))if(typeof prop?.onChange==='function'){tried=true;callReact(prop.onChange,input,'change');}if(!tried)throw new Error('输入框没有React onChange');}],
      ['回车',async()=>{const input=setSearch(name,false);for(const type of ['keydown','keypress','keyup']){const event=new KeyboardEvent(type,{key:'Enter',code:'Enter',bubbles:true,cancelable:true});for(const key of ['keyCode','which'])Object.defineProperty(event,key,{value:13});input.dispatchEvent(event);}}],
      ['清空后逐字输入',async()=>{const empty=setSearch('');for(const prop of props(empty))if(typeof prop?.onChange==='function')callReact(prop.onChange,empty,'change');await delay(100);let value='';for(const char of name){value+=char;const input=setSearch(value);for(const prop of props(input))if(typeof prop?.onChange==='function')callReact(prop.onChange,input,'change');await delay(60);}}]
    ];
    for(const [method,run]of ways){let error='';try{guardOperation();await run();}catch(e){error=e.message;}
      const ok=await check();console.log('[BD点击] 搜索触发',{name,method,effective:ok,error,hasFocus:document.hasFocus(),visibility:document.visibilityState,...contactDiagnostics(started)});
      if(ok){winner=method;break;}
    }
    if(!winner){const names=resultCards(searchInput()).map(cardNames);throw new Error(names.length?'搜索未生效：搜索到 '+names.map(x=>x.join('/')).join('、'):'未找到该达人的会话');}
    return winner;
  }
  async function confirmContactHeader(name){
    if(!topBarText()){console.log('[BD点击] 顶栏为空，等待2秒',name);await delay(2000);}
    await waitFor(()=>switchedTo(name),6000,'调用 React 后聊天顶栏未切换');
    if(!topBarText()){await delay(2000);if(!switchedTo(name))throw new Error('调用 React 后聊天顶栏未切换（顶栏为空）');}
  }
'''+s[b:]
a=s.index("      if (m.type === 'BD_SEARCH_CONTACT') {",s.index('const name = m.name.trim()'));b=s.index('      } else {',a)
s=s[:a]+'''      if (m.type === 'BD_SEARCH_CONTACT') {
        await triggerContactSearch(name);await readyContact(name);
'''+s[b:]
s=s.replace("if (attempt > 1) {setSearch('');await delay(150);setSearch(name);}","if (attempt > 1) {setSearch('');await delay(150);await triggerContactSearch(name);}")
s=s.replace("await waitFor(() => switchedTo(name), 8000, '调用 React 后聊天顶栏未切换');","await confirmContactHeader(name);")
f.write_text(s)
f=p/'content.js';s=f.read_text().replace("mainRequest('BD_CLICK_CONTACT', item.name, 60000)","mainRequest('BD_CLICK_CONTACT', item.name, 90000)");f.write_text(s)
f=p/'sidepanel.js';s=f.read_text().replace("await chrome.tabs.update(tabId,{active:true});receive", "const executionTab=await chrome.tabs.update(tabId,{active:true});await chrome.windows.update(executionTab.windowId,{focused:true});receive");f.write_text(s)
