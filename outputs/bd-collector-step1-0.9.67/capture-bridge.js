(()=>{'use strict';if(window.top!==window||!/\/affiliate\/creator\/detail\/?$/.test(location.pathname))return;const nonce=crypto.randomUUID();let enabled=false,read=false,count=0;
 const publish=()=>{if(read)window.postMessage({type:'BD_API_CAPTURE_CONFIG',nonce,enabled},location.origin);};
 window.addEventListener('message',event=>{if(event.source!==window||event.origin!==location.origin)return;const m=event.data;if(m?.type==='BD_API_CAPTURE_READY'){publish();return;}if(m?.nonce!==nonce)return;if(m.type==='BD_API_CAPTURE_ACK')console.log('[BD接口抓取]',m.enabled?'已开启（仅字段结构，不记录数据值）':'已关闭');if(m.type==='BD_API_CAPTURE_RECORD'&&enabled&&count++<120)void chrome.runtime.sendMessage({type:'BD_API_CAPTURE_RECORD',record:m.record}).catch(()=>{});});
 chrome.storage.local.get('config').then(({config={}})=>{enabled=config.apiCaptureMode===true;read=true;publish();}).catch(()=>{});
 chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.config){enabled=changes.config.newValue?.apiCaptureMode===true;read=true;publish();}});
})();
