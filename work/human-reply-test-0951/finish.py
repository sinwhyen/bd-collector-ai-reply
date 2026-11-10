from pathlib import Path
import json
W=Path.cwd();P=W/'outputs/bd-collector-step1-0.9.51';S=W/'outputs/BD监控-0.9.51'
f=P/'ai-background.js';t=f.read_text().replace("const clientId=await ensureBDClientId()", "if(msg.type==='BD_AI_REPLY'&&!humanTest)return{ok:false,replies:[],code:'AI_TEST_ONLY',reason:'自动补位保持阻断；请手动点AI再想想进行人工测试'};\n  const clientId=await ensureBDClientId()")
f.write_text(t)
f=P/'reply-console.js';t=f.read_text();t=t.replace("r.preview?'本地预览 · '", "r.preview?.testMode?['人工测试：'+r.preview.model,'手册：'+(r.preview.manualStatus==='approved'?'已审核 '+r.preview.manualVersion:r.preview.manualStatus==='pending_review_test'?'待审核稿（仅测试） '+r.preview.manualVersion:'无可用正式手册，本次未使用骨架'),'请求：'+r.preview.requestId,'耗时 '+r.preview.elapsedMs+'ms','输入/输出 token '+(r.preview.inputTokens??'未知')+'/'+(r.preview.outputTokens??'未知'),'参考案例：'+(r.preview.caseIds||[]).join('、')].join(' · '):r.preview?'本地预览 · '")
t=t.replace("el('replyShop').textContent=r.shop;", "el('replyShop').textContent=r.shop+(r.identity?' · 后台店铺：'+r.identity.shop+' · shopId='+r.identity.shopId:'');")
t+='''\n(async()=>{const box=document.createElement('div');box.id='humanTestService';box.style.cssText='padding:8px;background:#fff3cd;font-size:12px;white-space:normal;overflow-wrap:anywhere';box.textContent='人工回复测试版：仅点“AI 再想想”发起一次模型请求，可能产生费用；不会自动发送。服务连接中…';document.getElementById('replyStatus').before(box);for(const b of document.querySelectorAll('button'))if(b.textContent.trim()==='AI 再想想')b.textContent='AI 再想想（人工测试）';try{const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),3000);let r;try{r=await fetch('http://127.0.0.1:8788/api/runtime',{signal:ctl.signal});}finally{clearTimeout(timer);}const s=await r.json();box.textContent='人工回复测试 · 服务 '+s.version+' · 模型 '+s.model+' · '+(s.apiKeyConfigured?'Key已配置':'服务端未读到Key')+' · 正式手册：'+(s.manuals.some(m=>m.stages.some(x=>x.status==='approved'))?'查看本次请求版本':'无')+'。只允许手动点击请求模型（可能产生费用）；不自动发送。';}catch{box.textContent='人工测试服务未连接：请先启动0.9.51服务（本机8788）。原监控8787保持不变；无可用正式手册。';}})();\n'''
f.write_text(t)
# Local executable starts with existing credentials in memory; no model request at startup.
cmd='''#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
export BD_ENV_DIR="../BD监控-0.9.45"
export PORT=8788
exec "/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" bd-monitor-server.js
'''
f=S/'启动人工回复测试.command';f.write_text(cmd);f.chmod(0o700)
# Keep a normal dependency declaration, plus exact already-installed SDK adapter fallback.
f=P/'使用说明.md';f.write_text(f.read_text()+'''\n\n## 0.9.51 人工回复测试\n本版只新增人工测试入口，自动补位及生产调用阻断不变。AI再想想（人工测试）会发送当前会话的脱敏材料到既有网关，可能产生费用。仅支持已核实的Bao Daren PH店。服务端本机8788，原监控8787不改。没有生成成功的手册，因此显示“无可用正式手册”，不将骨架作为正式手册。候选仍只填入、不发送。需要启动同版本服务、重新加载此扩展、刷新TikTok聊天页及侧边栏。\n''')
