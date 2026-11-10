from pathlib import Path
import shutil,json
b=Path('outputs');p=b/'bd-collector-step1-0.9.29';shutil.copytree(b/'bd-collector-step1-0.9.28',p)
m=json.loads((p/'manifest.json').read_text());m['version']='0.9.29';scripts=m['content_scripts'][1]['js'];scripts.insert(scripts.index('content.js'),'batch-messages.js');(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
(p/'batch-messages.js').write_text('''(function(g){
'use strict';
const fresh=type=>({type,texts:[''],imageKey:'',productId:''});
function convertOldSteps(config,posters=[]){
 if(Array.isArray(config.messages))return structuredClone(config.messages);
 const templates=config.inviteTemplates||config.templates||[config.inviteTemplate1||'',config.inviteTemplate2||'',config.inviteTemplate3||''];
 const mode=config.inviteKind||config.inviteMode||'text';
 const steps=config.inviteSteps||(mode==='poster'?[{type:'poster'}]:mode==='poster_text'?[{type:'poster'},{type:'text'}]:[{type:'text'}]).concat((config.inviteProductIds||config.productIds||[]).map(id=>({type:'product',id})));
 return steps.map(s=>s.type==='text'?{...fresh('text'),texts:s.texts||s.versions||(s.text?[s.text]:s.template?[templates[s.template-1]||'']:templates.filter(Boolean).length?templates.filter(Boolean):[''])}:s.type==='poster'?{...fresh('image'),imageKey:posters[s.poster??0]?.key||'legacy:'+String(s.poster??0)}:{...fresh('product'),productId:String(s.id||'')});
}
const image=(m,posters)=>posters.find(p=>p.key===m.imageKey)||(String(m.imageKey).startsWith('legacy:')?posters[Number(m.imageKey.split(':')[1])]:null);
function validate(messages,posters){
 if(!Array.isArray(messages)||!messages.length||messages.length>5)return '消息列表必须为 1–5 条（旧配置未截断，请保留备份后调整）';
 for(const [i,m]of messages.entries()){
  const prefix='第 '+(i+1)+' 条：';
  if(!['text','image','product'].includes(m.type))return prefix+'类型无效';
  if(m.type==='text'&&(!Array.isArray(m.texts)||!m.texts.some(t=>typeof t==='string'&&t.trim())))return prefix+'文字版本为空';
  if(m.type==='image'&&!image(m,posters)?.dataUrl)return prefix+'请去插件弹窗上传并选择图片';
  if(m.type==='product'&&!/^\\d{15,20}$/.test(m.productId||''))return prefix+'商品 ID 必须为 15–20 位纯数字';
 }return '';
}
function resolve(messages,name,posters,random=Math.random){return messages.map((m,i)=>{
 const label=(m.type==='text'?'文字':m.type==='image'?'图片':'商品卡')+(i+1);
 if(m.type==='text'){const versions=m.texts.map((text,index)=>({text,index})).filter(v=>v.text.trim()),pick=versions[Math.floor(random()*versions.length)];return {type:'text',label,text:pick.text.replaceAll('{达人名}',name).replaceAll('{name}',name),version:pick.index+1};}
 if(m.type==='image')return {type:'poster',label,posterData:structuredClone(image(m,posters))};
 return {type:'product',label,id:m.productId};
});}
g.BDC_MESSAGES={fresh,convertOldSteps,validate,resolve,image};
})(globalThis);
''')
f=p/'content.js';s=f.read_text();s=s.replace("  function setupInvite(root) {","  let inviteController=null;\n  function setupInvite(root) {")
s=s.replace("${[1,2,3].map(n => `<label>消息模板 ${n}<textarea class=\"inviteTemplate\" rows=\"2\" placeholder=\"支持 {name}\"></textarea></label>`).join('')}",'<div class="legacyTemplates" style="display:none">${[1,2,3].map(n => `<textarea class="inviteTemplate"></textarea>`).join(\'\')}</div>')
s=s.replace('<div class="lab">发送步骤</div><div class="sendStepList"></div><button class="addSendStep" type="button">+ 添加内容</button>','<div style="display:flex;justify-content:space-between;align-items:center"><b>消息列表</b><button class="addSendStep" type="button">新增消息</button></div><div class="sendStepList"></div>')
s=s.replace('      <div class="posterBox">','      <div class="posterBox" style="display:none">')
a=s.index('      if(changes.config?.newValue?.inviteSteps');z=s.index('    // 商品 ID：可以都不填',a)
s=s[:a]+'''      if(changes.config?.newValue?.messages&&!runState.inviteRunning){config.messages=structuredClone(changes.config.newValue.messages);renderSteps();invalidate();}
      if(changes.bdInvitePosters)updatePosters(changes.bdInvitePosters.newValue);
    });
    const Model=globalThis.BDC_MESSAGES;
    function convertOldSteps(cfg=config){return Model.convertOldSteps(cfg,posters);}
    if(!Array.isArray(config.messages)){
      config.inviteLegacyBackup={steps:structuredClone(config.inviteSteps||[]),templates:[...box.querySelectorAll('.inviteTemplate')].map(e=>e.value),at:new Date().toISOString()};
      config.messages=convertOldSteps();saveConfig();
    }
    let stepMenu=null,stepMenuButton=null;
    function closeStepMenu(){stepMenu?.remove();stepMenu=null;stepMenuButton=null;}
    const outsideStepMenu=event=>{if(stepMenu&&!event.composedPath().includes(stepMenu)&&!event.composedPath().includes(stepMenuButton))closeStepMenu();};
    root.addEventListener('pointerdown',outsideStepMenu);document.addEventListener('pointerdown',outsideStepMenu);
    root.addEventListener('keydown',event=>{if(event.key==='Escape')closeStepMenu();});
    function persistSteps(redraw=true){saveConfig();invalidate();if(redraw)renderSteps();}
    function renderSteps(){
      closeStepMenu();const list=q('.sendStepList');list.replaceChildren();
      q('.addSendStep').disabled=config.messages.length>=5||runState.inviteRunning;
      for(const [i,message]of config.messages.entries()){
        const card=document.createElement('div');card.className='messageCard';card.style.cssText='border:1px solid #ddd;padding:8px;margin:8px 0;border-radius:8px;min-width:0';
        const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;gap:6px';
        const number=document.createElement('b');number.textContent=String(i+1);
        const type=document.createElement('select');for(const [v,t]of [['text','文字'],['image','图片'],['product','商品卡']])type.add(new Option(t,v));type.value=message.type;type.onchange=()=>{config.messages[i]=Model.fresh(type.value);persistSteps();};
        const more=document.createElement('button');more.textContent='⋯';more.title='编辑';more.type='button';more.style.marginLeft='auto';
        more.onclick=()=>{
          if(stepMenuButton===more){closeStepMenu();return;}closeStepMenu();stepMenuButton=more;
          const menu=document.createElement('div');menu.className='stepMenu';stepMenu=menu;
          for(const [label,action]of [['上移','up'],['下移','down'],['重置','reset'],['删除','delete']]){
            const button=document.createElement('button');button.textContent=label;button.type='button';button.disabled=action==='up'&&i===0||action==='down'&&i===config.messages.length-1;
            button.onclick=()=>{if(button.disabled)return;if(action==='delete')config.messages.splice(i,1);else if(action==='reset')config.messages[i]=Model.fresh(message.type);else{const j=i+(action==='up'?-1:1);[config.messages[i],config.messages[j]]=[config.messages[j],config.messages[i]];}persistSteps();};menu.append(button);
          }box.append(menu);const rect=more.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(window.innerWidth-104,rect.right-96))+'px';menu.style.top=Math.max(4,Math.min(window.innerHeight-150,rect.bottom+3))+'px';
        };
        head.append(number,type,more);card.append(head);
        if(message.type==='text'){
          if(!message.texts?.length)message.texts=[''];
          message.texts.forEach((text,v)=>{
            const row=document.createElement('div'),input=document.createElement('textarea');input.rows=3;input.value=text;input.placeholder='文字版本 '+(v+1);input.style.cssText='width:100%;box-sizing:border-box';input.oninput=()=>{message.texts[v]=input.value;persistSteps(false);};row.append(input);
            const variable=document.createElement('button');variable.type='button';variable.textContent='达人名称变量';variable.onclick=()=>{const a=input.selectionStart??input.value.length,b=input.selectionEnd??a;input.value=input.value.slice(0,a)+'{达人名}'+input.value.slice(b);message.texts[v]=input.value;persistSteps(false);input.focus();input.setSelectionRange?.(a+5,a+5);};
            const templates=document.createElement('select');templates.add(new Option('话术模板',''));
            const entries=globalThis.BDC_REPLY?.SHOPS?.[replyShop()]?.ENTRIES||[];
            entries.forEach((entry,index)=>templates.add(new Option((index+1)+' · '+String(entry.cn||entry.meaning||entry.text||entry.th||'').slice(0,35),String(index))));
            templates.onchange=()=>{if(templates.value==='')return;const entry=entries[Number(templates.value)];input.value=entry.text||entry.th||'';message.texts[v]=input.value;templates.value='';persistSteps(false);};
            const ai=document.createElement('button');ai.textContent='AI话术 · 即将上线';ai.disabled=true;
            const minus=document.createElement('button');minus.type='button';minus.textContent='－';minus.disabled=message.texts.length===1;minus.onclick=()=>{message.texts.splice(v,1);persistSteps();};row.append(variable,templates,ai,minus);card.append(row);
          });
          const add=document.createElement('button');add.textContent='➕ 添加版本';add.type='button';add.onclick=()=>{message.texts.push('');persistSteps();};card.append(add);
        }else if(message.type==='image'){
          const select=document.createElement('select');select.add(new Option('请选择这条消息的图片',''));
          posters.forEach((poster,index)=>select.add(new Option(poster.name||'图片'+(index+1),poster.key||'legacy:'+index)));select.value=message.imageKey||'';select.onchange=()=>{message.imageKey=select.value;persistSteps();};
          const image=Model.image(message,posters);if(image){const preview=document.createElement('img');preview.src=image.thumb||image.dataUrl;preview.style.cssText='display:block;max-width:100%;height:100px;object-fit:contain';card.append(preview);}
          const tip=document.createElement('div');tip.textContent='去插件弹窗上传（点浏览器右上角插件图标），然后在本条消息选择图片';card.append(select,tip);
        }else{
          const input=document.createElement('input');input.placeholder='商品 ID';input.value=message.productId||'';input.inputMode='numeric';input.style.cssText='width:100%;box-sizing:border-box;font:12px monospace;min-width:0';input.oninput=()=>{input.value=input.value.replace(/[^0-9]/g,'');message.productId=input.value;persistSteps(false);};card.append(input);
        }
        list.append(card);
      }
      q('.stepWarning').textContent=config.messages.length>5?'旧配置超过5条，已完整保留，请调整后再运行':'';
    }
    q('.addSendStep').onclick=()=>{if(config.messages.length>=5)return;config.messages.push(Model.fresh('text'));persistSteps();};
    renderSteps();
'''+s[z:]
s=s.replace('sendSteps, posterVer','config.messages, posterVer')
a=s.index("      if (!sendSteps.length) return '请添加发送步骤';");z=s.index("      return '';",a)
s=s[:a]+"      const messageError=Model.validate(config.messages,posters);if(messageError)return messageError;\n"+s[z:]
s=s.replace("const needText=sendSteps.some(s=>s.type==='text');","const needText=config.messages.some(s=>s.type==='text');")
a=s.index('      const seq=sendSteps.map(');z=s.index('      const all = await inviteSentAll();',a)
s=s[:a]+"      const seq=config.messages.map((m,i)=>(m.type==='text'?'文字':m.type==='image'?'图片':'商品卡')+(i+1));\n      const prod={ids:config.messages.filter(m=>m.type==='product').map(m=>({id:m.productId,label:'商品'+m.productId}))};\n"+s[z:]
a=s.index('        const resolved=sendSteps.map(');z=s.index('\n        return {name,',a);s=s[:a]+"        const resolved=Model.resolve(config.messages,name,posters);"+s[z:]
s=s.replace("templates: needText ? templates.map(t => t.text) : []","templates: config.messages.filter(m=>m.type==='text').flatMap(m=>m.texts).filter(Boolean)")
a=s.index("products: prod.ids, poster: sendSteps.some(");z=s.index(' };',a);s=s[:a]+"products: prod.ids, poster: null"+s[z:]
s=s.replace(" + (seq.length > 4 ? '\\n⚠ 超过 4 条：达人回复前只剩 1 次跟进机会' : '')",'')
s=s.replace("q('.invitePreviewText').style.background = seq.length > 4 ? '#fffbe6' : '';","q('.invitePreviewText').style.background = '';")
# Extract controls without changing executor body.
s=s.replace("    q('.inviteConfirm').onclick = async () => {","    async function startBatch() {")
s=s.replace("    q('.inviteStop').onclick = async () => { stopLocalTasks('已停止；已经提交的当前操作不会撤回'); await taskLease('BD_TASK_RELEASE','批量任务',true); await refreshLeaseState(); };","    async function stopBatch(){stopLocalTasks('已停止；已经提交的当前操作不会撤回');await taskLease('BD_TASK_RELEASE','批量任务',true);await refreshLeaseState();}\n    q('.inviteStop').onclick=()=>stopBatch();")
needle="    q('.inviteCopy').onclick = () =>"
s=s.replace(needle,"""    function getBatchState(){return structuredClone({running:runState.inviteRunning,config:{messages:config.messages},plan,results});}
    function setBatchConfig(value){if(runState.inviteRunning||taskDraining)throw new Error('任务运行中不能修改批量配置');if(!Array.isArray(value.messages))throw new Error('缺少消息列表');config.messages=structuredClone(value.messages);persistSteps();return getBatchState();}
    inviteController={getBatchState,setBatchConfig,startBatch,stopBatch,convertOldSteps};
    q('.inviteConfirm').onclick=()=>startBatch();
"""+needle)
f.write_text(s)
# Stable image keys in the existing working native popup uploader. Legacy index references are upgraded before deletion.
f=p/'popup.js';s=f.read_text();s=s.replace("posters.length+'/3 张'+(posters.length>=3","posters.length+'/5 张'+(posters.length>=5").replace('all.length+files.length>3','all.length+files.length>5').replace('最多保存3张','最多保存5张')
s=s.replace('all[index]=value;','all[index]={...value,key:p.key||value.key};')
s=s.replace("resolve({dataUrl:String(reader.result)","resolve({key:crypto.randomUUID(),dataUrl:String(reader.result)")
s=s.replace("all.splice(index,1);const cfg=latest.config||{};","const cfg=latest.config||{};if(Array.isArray(cfg.messages))cfg.messages=cfg.messages.map(m=>m.type==='image'&&String(m.imageKey).startsWith('legacy:')?{...m,imageKey:all[Number(m.imageKey.split(':')[1])]?.key||'deleted:'+crypto.randomUUID()}:m);all.splice(index,1);")
s=s.replace("else posters=data[KEY];log('读取');render();","else posters=data[KEY];if(posters.some(p=>!p.key)){posters=posters.map(p=>({...p,key:p.key||crypto.randomUUID()}));await write({[KEY]:posters});}log('读取');render();")
f.write_text(s);f=p/'popup.html';f.write_text(f.read_text().replace('最多3张','最多5张'))
