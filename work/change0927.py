from pathlib import Path
import shutil,json
b=Path('outputs');p=b/'bd-collector-step1-0.9.27';shutil.copytree(b/'bd-collector-step1-0.9.26',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.27';f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'main-world.js';s=f.read_text();a=s.index('  function reactClick(');z=s.index('  function waitFor(',a)
s=s[:a]+'''  function makeReactEvent(el, type='click', options={}) {
    const rect=el?.getBoundingClientRect?.()||{left:0,top:0,width:0,height:0};
    const keyboard=/key/.test(type),key=options.key||'',keyCode=options.keyCode||0;
    const init={bubbles:true,cancelable:true,view:window,button:0,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2,...options};
    const nativeEvent=keyboard?new KeyboardEvent(type,{...init,key}):new MouseEvent(type,init);
    if(keyboard)for(const k of ['keyCode','which'])try{Object.defineProperty(nativeEvent,k,{value:keyCode});}catch(_){}
    return {persist(){},preventDefault(){nativeEvent.preventDefault();},stopPropagation(){nativeEvent.stopPropagation();},
      isDefaultPrevented(){return false;},isPropagationStopped(){return false;},nativeEvent,type,
      target:options.target||el,currentTarget:el,key,keyCode,which:keyCode,code:options.code||'',charCode:keyCode,
      button:0,clientX:init.clientX,clientY:init.clientY,isComposing:false};
  }
  function callReact(fn,el,type='click',options={}) {
    try {
      const value=fn(makeReactEvent(el,type,options));
      if(value&&typeof value.catch==='function')value.catch(error=>console.log('[BD React] 异步回调失败:',type,error.message));
      return {ok:true,value};
    }catch(error){console.log('[BD React] 回调失败，尝试备用方式:',type,error.message);return {ok:false,error};}
  }
  function reactClick(el) {
    const chain=[];
    for(let n=el;n&&chain.length<10;n=n.parentElement)chain.push(n);
    for(const eventName of ['onClick','onMouseDown'])for(const n of chain)for(const p of props(n)){
      if(typeof p?.[eventName]!=='function')continue;
      if(callReact(p[eventName],n,eventName==='onClick'?'click':'mousedown').ok)return true;
    }
    throw new Error('未找到可用 React onClick/onMouseDown');
  }
'''+s[z:]
s=s.replace("handler({ target: input, currentTarget: input, nativeEvent: {}, preventDefault() {}, stopPropagation() {} })","callReact(handler,input,'change')")
s=s.replace("handler({ target: el, currentTarget: el, nativeEvent: {}, preventDefault() {}, stopPropagation() {} })","callReact(handler,el,'change')")
s=s.replace("handler({ preventDefault() {}, stopPropagation() {}, currentTarget: link, target: link, nativeEvent: {}, button: 0 });","if(!callReact(handler,link,'click').ok)link.click();")
a=s.index('  function productEnterEvent(');z=s.index('  function productInputAt(',a)
s=s[:a]+s[z:]
s=s.replace("const pending=callback(productEnterEvent(fresh.input,handler));","const called=callReact(callback,fresh.owner,handler==='onKeyPress'?'keypress':'keydown',{target:fresh.input,key:'Enter',code:'Enter',keyCode:13});\n          if(!called.ok)throw called.error;\n          const pending=called.value;")
s=s.replace("const got = () => composerImages().length > before;","const got = () => !!imageDialog() || composerImages().length > before;")
a=s.index("      if (m.type === 'BD_SEND_IMAGE') {");z=s.index("      if (m.type === 'BD_SHOW_PROFILE')",a)
s=s[:a]+'''      if (m.type === 'BD_SEND_IMAGE') {
        const result=await sendPoster(m);reply(result.ok,result.reason,result.extra);return;
      }
'''+s[z:]
a=s.index('  let busy = false;')
s=s[:a]+'''  const IMAGE_DIALOG_SELECTOR='.arco-modal, .arco-modal-wrapper, [role="dialog"]';
  const imageLabel=el=>[origText(el),el.textContent||''].map(x=>x.replace(/\\s+/g,''));
  function imageButton(dialog,kind){
    const names=kind==='confirm'?['确认','Confirm','ยืนยัน']:['取消','Cancel','ยกเลิก'];
    return dialog&&[...dialog.querySelectorAll('button,[role="button"]')].find(el=>visible(el)&&!el.disabled&&imageLabel(el).some(text=>names.some(n=>n.toLowerCase()===text.toLowerCase())));
  }
  function imageDialog(){
    const roots=[...document.querySelectorAll(IMAGE_DIALOG_SELECTOR)].filter(visible).filter(el=>{
      if(!imageButton(el,'confirm')||!imageButton(el,'cancel'))return false;
      return !!el.querySelector('img')||imageLabel(el).some(text=>/发送图片|Sendimage|Sendphoto|ส่งรูป/i.test(text));
    });
    // Select the innermost matching dialog, never unrelated document buttons.
    return roots.find(el=>!roots.some(other=>other!==el&&el.contains(other)))||null;
  }
  function posterMouse(el){
    if(!el)throw new Error('未找到图片弹窗按钮');
    const r=el.getBoundingClientRect(),o={bubbles:true,cancelable:true,view:window,button:0,clientX:r.left+r.width/2,clientY:r.top+r.height/2};
    for(const type of ['pointerdown','mousedown','pointerup','mouseup','click'])el.dispatchEvent(type.startsWith('pointer')?new PointerEvent(type,{...o,pointerType:'mouse'}):new MouseEvent(type,o));
  }
  const posterWays=[['完整鼠标事件',el=>posterMouse(el)],['click()',el=>el.click()],['reactClick',el=>reactClick(el)]];
  async function cancelImageDialog(name){
    for(const [method,run] of posterWays){
      const dialog=imageDialog();if(!dialog)return true;
      const button=imageButton(dialog,'cancel');let error='';
      try{if(!button)throw new Error('取消按钮未找到');run(button);}catch(e){error=e.message;}
      const closed=await waitFor(()=>!imageDialog(),1500,'').then(()=>true,()=>false);
      console.log('[BD海报]',name,'| 取消按钮:',button?imageLabel(button):'无','| 点击方式:',method,'| 已关闭:',closed,'| 错误:',error);
      if(closed)return true;
    }
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));
    return waitFor(()=>!imageDialog(),1500,'').then(()=>true,()=>false);
  }
  async function sendPoster(m){
    let clicked=false,method='',via='',owned=false;
    const extra=()=>({clicked,method,via});
    try{
      if(!switchedTo(m.name))throw new Error('聊天对象不一致');
      if(imageDialog())throw new Error('已有发送图片弹窗，请先手动关闭');
      const editor=currentEditor();if(!editorUsable(editor))throw new Error('聊天输入框不可用');
      if(flat(displayed(editor))||composerImages().length)throw new Error('输入框有草稿');
      const file=await dataUrlFile(m.dataUrl,m.fileName,m.mime),before=composerImages().length,histBefore=historyImageCount();
      owned=true;via=await putImage(file,before);
      if(!via)throw new Error('海报放不进输入框');
      await waitFor(()=>imageDialog()||composerImages().length>before,10000,'海报预览或弹窗没出现');
      // Some versions first show a composer preview; open its send-image dialog without Enter.
      if(!imageDialog()){
        if(m.dry){
          const preview=composerImages().at(-1);if(preview)removePreview(preview);
          throw new Error('未出现发送图片弹窗（仅输入区预览），未执行发送');
        }
        for(const [label,run] of posterWays){
          if(imageDialog()||historyImageCount()>histBefore)break;
          const button=sendButton();if(!button||!sendEnabled())continue;
          clicked=true;try{run(button);}catch(e){console.log('[BD海报]',m.name,'| 打开弹窗:',label,e.message);}
          await waitFor(()=>imageDialog()||historyImageCount()>histBefore,1500,'').catch(()=>{});
        }
        if(!imageDialog()&&historyImageCount()>histBefore)return {ok:true,reason:'',extra:extra()};
      }
      console.log('[BD海报]',m.name,'| 弹窗出现:',!!imageDialog(),'| 确认按钮:',imageDialog()?imageLabel(imageButton(imageDialog(),'confirm')):'无');
      if(!imageDialog())throw new Error('发送图片弹窗未出现');
      if(m.dry){
        if(!await cancelImageDialog(m.name))throw new Error('试运行取消图片弹窗失败');
        method='试运行：弹窗已出现并取消';return {ok:true,reason:'',extra:extra()};
      }
      for(const [label,run] of posterWays){
        if(!switchedTo(m.name))throw new Error('确认图片前会话已切换');
        if(!imageDialog())break;
        const button=imageButton(imageDialog(),'confirm');let error='';
        try{if(!button)throw new Error('确认按钮未找到');clicked=true;run(button);}catch(e){error=e.message;}
        const ok=await waitFor(()=>!imageDialog()&&historyImageCount()>histBefore,1500,'').then(()=>true,()=>false);
        console.log('[BD海报]',m.name,'| 确认按钮:',button?imageLabel(button):'无','| 点击方式:',label,'| 弹窗关闭:',!imageDialog(),'| 新图片:',historyImageCount()>histBefore,'| 成功:',ok,'| 错误:',error);
        method=label;if(ok)return {ok:true,reason:'',extra:extra()};
        // Dialog closed already: do not click any other send button or risk duplicate sends.
        if(!imageDialog())break;
      }
      throw new Error('图片发送未确认（需弹窗关闭且出现新图片消息）');
    }catch(error){
      let clean=true;
      if(owned){
        clean=await cancelImageDialog(m.name);
        for(const preview of composerImages())try{removePreview(preview);}catch(_){}
      }
      console.log('[BD海报]',m.name,'| 失败:',error.message,'| 清理弹窗:',clean);
      return {ok:false,reason:error.message+(clean?'':'；图片弹窗无法关闭，请手动关闭后继续'),extra:{...extra(),cleanupFailed:!clean}};
    }
  }
'''+s[a:]
f.write_text(s)
