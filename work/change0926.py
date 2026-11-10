from pathlib import Path
import shutil,json
b=Path('outputs');p=b/'bd-collector-step1-0.9.26';shutil.copytree(b/'bd-collector-step1-0.9.25',p)
s=b/'BD监控-0.9.26';shutil.copytree(b/'BD监控-0.9.25',s,ignore=shutil.ignore_patterns('updates'));(s/'updates').mkdir()
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.26';f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'invite-policy.js';t=f.read_text();a=t.index(' const BLOCKED=');z=t.index(' function messageTime',a)
t=t[:a]+''' // Only bottom composer replacement text may call notice(). Chat history is never a restriction source.
 const BLOCKED=/你已被屏蔽|blocked/i;
 const LIMIT=/每周最多可以向未联系达人发送5条消息|每週最多可以向未聯繫達人發送5條消息/i;
 function notice(text,hasEditor=false){
  if(hasEditor)return '';
  const x=flat(text),weekly=LIMIT.test(x)||(/5messages/i.test(x)&&/(?:perweek|aweek|eachweek|weekly)/i.test(x));
  return BLOCKED.test(x)?'已被屏蔽，跳过':weekly?'本周已达 5 条上限，跳过':'';
 }
'''+t[z:]
a=t.index('  const notices=');z=t.index('\n }\n const uncertain',a)
t=t[:a]+"  return {baseline,source,replied,reason:skipReplied&&replied?'已回复，跳过':''};"+t[z:]
t=t.replace("r.reason==='已达上限，跳过'","r.reason==='本周已达 5 条上限，跳过'")
f.write_text(t)
f=p/'content.js';t=f.read_text();a=t.index('  // 只识别屏蔽和连续');z=t.index('  // ---------------- 批量任务上报',a)
t=t[:a]+'''  const flatSpace = text => String(text || '').replace(/\\s+/g, ' ').trim();
  // Read only the composer area BELOW the message viewport, excluding history, top bar and extension panel.
  function inviteBottomState() {
    const room=document.querySelector(AUTO_SELECTORS.chatRoom);
    if(!room)return {text:'',hasEditor:false};
    const history=room.querySelector('.chatd-scrollView-content');
    const viewport=room.querySelector('.chatd-scrollView')||history;
    if(!viewport)return {text:'',hasEditor:false};
    const boundary=viewport.getBoundingClientRect().bottom;
    const inBottom=el=>{
      if(host.contains(el)||history?.contains(el)||el.closest(AUTO_SELECTORS.topBar)||!el.getClientRects().length)return false;
      const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
      return rect.top>=boundary-2&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)>0;
    };
    const hasEditor=[...room.querySelectorAll('textarea,input,[contenteditable="true"]')].some(el=>
      inBottom(el)&&!el.disabled&&!el.readOnly&&el.getAttribute('aria-disabled')!=='true'&&
      (el.isContentEditable||el.tagName==='TEXTAREA'||el.tagName==='INPUT'&&['text','search',''].includes(el.type||'')));
    const leaves=[...room.querySelectorAll('*')].filter(el=>!el.children.length&&inBottom(el));
    // Prefer recovered original; retain rendered language as a fallback when translation stripped original data.
    const original=leaves.map(el=>origOf(el)||'').join(' '),shown=leaves.map(el=>el.innerText||el.textContent||'').join(' ');
    return {text:flatSpace(original)+'\\n'+flatSpace(shown),hasEditor};
  }
  function inviteBottomText(){return inviteBottomState().text;}
  function inviteBlockReason(name, useHistory, log=true) {
    if(readCard().name!==name)return '';
    const bottom=inviteBottomState(),reason=globalThis.BDC_INVITE_POLICY.notice(bottom.text,bottom.hasEditor);
    if(log||reason)console.log('[BD邀请]',name,'| 底部输入区:',bottom.text.slice(0,60),'| 可输入框:',bottom.hasEditor,'| 结论:',reason||'继续发送');
    return reason;
  }
'''+t[z:]
a=t.index('  async function inviteNoticeReason(');z=t.index('  async function inviteReplyCheck(',a)
t=t[:a]+'''  async function inviteNoticeReason(name) {
    const room=document.querySelector(AUTO_SELECTORS.chatRoom);
    if(room)await fillOrig(room);
    if(readCard().name!==name)throw new Error('提示检查时会话已切换');
    return inviteBlockReason(name,false);
  }
'''+t[z:]
t=t.replace("    const raw=extract(container,{ignoreSwap:true});\n    const messages=", "    await fillOrig(container);\n    const current=document.querySelector(AUTO_SELECTORS.wheelContent);\n    if(!current||readCard().name!==name)throw new Error('回复检查时会话已切换');\n    const raw=extract(current,{ignoreSwap:true});\n    const messages=")
t=t.replace('已达上限跳过 ${counts.limitSkipped}','本周上限跳过 ${counts.limitSkipped}')
f.write_text(t)
f=s/'dashboard.html';f.write_text(f.read_text().replace('已达上限跳过 ${t.limitSkipped','本周上限跳过 ${t.limitSkipped'))
