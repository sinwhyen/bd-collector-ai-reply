const rawPost=window.postMessage.bind(window);window.__requests=[];
window.postMessage=(m,...rest)=>{if(m?.type?.startsWith('BD_'))window.__requests.push({type:m.type,text:m.text,id:m.id,dry:m.dry});return rawPost(m,...rest);};
window.__errors=[];window.addEventListener('error',e=>{__errors.push(e.message);});window.addEventListener('unhandledrejection',e=>{__errors.push(String(e.reason));});
__seed({config:{bdName:'模拟BD',region:'th',collapsed:false,sites:{[location.hostname]:{containerSel:'#msgs',containerSig:[]}},inviteSteps:[{type:'text',template:1},{type:'poster',poster:0},{type:'text',template:2},{type:'product',id:'1234567890123456789'}]},records:[],creators:{}});
// Create one synthetic poster; no real user image is uploaded.
const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;canvas.getContext('2d').fillRect(0,0,64,64);const data=canvas.toDataURL('image/png');const store=__store();store.bdInvitePosters=[{dataUrl:data,thumb:data,name:'模拟海报.png',type:'image/png',size:100}];__seed(store);
const restore=document.createElement('button');restore.textContent='模拟弹窗：恢复面板';restore.onclick=()=>chrome.storage.local.set({config:{...__store().config,panelHidden:false}});document.body.prepend(restore);
const run=document.createElement('button');run.textContent='运行模拟验收';document.body.prepend(run);const result=document.createElement('pre');result.id='testResult';document.body.prepend(result);
run.onclick=async()=>{
 try{
 const R=panel(),q=s=>R.querySelector(s);const assert=(x,msg)=>{if(!x)throw new Error(msg);};const set=(sel,value)=>{q(sel).value=value;q(sel).dispatchEvent(new Event('input',{bubbles:true}));};
 assert(q('.sendStepList').children.length===4,'4个步骤未显示');
 set('.inviteNames','creator_normal');set('.inviteCampaign','mock-'+Date.now());const ts=R.querySelectorAll('.inviteTemplate');ts[0].value='สวัสดีค่ะ {name} A';ts[1].value='ขอบคุณค่ะ {name} B';ts[0].dispatchEvent(new Event('input',{bubbles:true}));
 await q('.invitePreview').onclick();assert(!q('.inviteConfirm').disabled,'预览失败：'+q('.inviteStatus').textContent);
 assert(q('.invitePreviewText').textContent.includes('A')&&q('.invitePreviewText').textContent.includes('B'),'预览缺少某条文字');
 result.textContent='预览通过；正在执行试运行…';await q('.inviteConfirm').onclick();
 result.textContent='步骤执行结束\n'+q('.inviteResults').textContent+'\n请求：'+JSON.stringify(__requests.filter(m=>/^BD_(INVITE_DRY|SEND_IMAGE|SEND_PRODUCT|INVITE_SEND)$/.test(m.type)))+'\n错误：'+JSON.stringify(__errors);
 }catch(e){result.textContent='验收失败：'+e.message+'\n'+JSON.stringify(__errors);}
};
