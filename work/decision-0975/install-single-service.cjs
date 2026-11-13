'use strict';const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const W=path.resolve(__dirname,'../..'),S=path.join(W,'outputs/BD监控-0.9.75'),P=path.join(W,'outputs/bd-collector-step1-0.9.75'),loaded=path.join(require('os').homedir(),'Downloads/bd-collector 11'),NODE='/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function lsof(args){try{return cp.execFileSync('/usr/sbin/lsof',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']});}catch(e){if(e.status===1)return'';throw e;}}
function unescapePath(raw){const chunks=[];for(let i=0;i<raw.length;){const m=raw.slice(i).match(/^\\x([a-f0-9]{2})/i);if(m){chunks.push(Buffer.from([parseInt(m[1],16)]));i+=4;}else{const c=String.fromCodePoint(raw.codePointAt(i));chunks.push(Buffer.from(c));i+=c.length;}}return Buffer.concat(chunks).toString('utf8');}
function listeners(port){return[...new Set(lsof(['-nP','-iTCP:'+port,'-sTCP:LISTEN','-t']).trim().split(/\s+/).filter(s=>/^\d+$/.test(s)).map(Number))];}
function cwd(pid){const line=lsof(['-a','-p',String(pid),'-d','cwd','-Fn']).split('\n').find(s=>s.startsWith('n'));return line?unescapePath(line.slice(1)):null;}
async function get(port,endpoint){const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),2500);try{const r=await fetch('http://127.0.0.1:'+port+endpoint,{signal:ctl.signal});return await r.json();}finally{clearTimeout(timer);}}
function inspected(){const found=[];for(const port of [8787,8788])for(const pid of listeners(port)){const dir=cwd(pid),allowed=port===8787?[path.join(W,'outputs/BD监控-0.9.45')]:[path.join(W,'outputs/BD监控-0.9.51'),path.join(W,'outputs/BD监控-0.9.53'),path.join(W,'outputs/BD监控-0.9.54'),path.join(W,'outputs/BD监控-0.9.55'),path.join(W,'outputs/BD监控-0.9.57'),path.join(W,'outputs/BD监控-0.9.60'),path.join(W,'outputs/BD监控-0.9.61'),path.join(W,'outputs/BD监控-0.9.62'),path.join(W,'outputs/BD监控-0.9.63'),path.join(W,'outputs/BD监控-0.9.64'),path.join(W,'outputs/BD监控-0.9.65'),path.join(W,'outputs/BD监控-0.9.66'),path.join(W,'outputs/BD监控-0.9.67'),path.join(W,'outputs/BD监控-0.9.68'),path.join(W,'outputs/BD监控-0.9.69'),path.join(W,'outputs/BD监控-0.9.70'),path.join(W,'outputs/BD监控-0.9.71'),path.join(W,'outputs/BD监控-0.9.72'),path.join(W,'outputs/BD监控-0.9.73'),path.join(W,'outputs/BD监控-0.9.74'),S];if(!allowed.includes(dir))throw Error('PORT_'+port+'_OWNED_BY_UNEXPECTED_SERVICE_NO_PROCESS_STOPPED');found.push({port,pid,cwd:dir});}return found;}
async function stop(item){console.log('停止已核实服务：PID='+item.pid+'，端口='+item.port+'，目录='+item.cwd);process.kill(item.pid,'SIGTERM');for(let i=0;i<50;i++){if(!listeners(item.port).includes(item.pid))return;await sleep(100);}throw Error('OLD_SERVICE_DID_NOT_STOP');}
async function main(){
 if(process.argv[2]!=='--install')throw Error('EXPLICIT_INSTALL_REQUIRED');
 const envText=fs.readFileSync(path.join(W,'outputs/BD监控-0.9.45/.env'),'utf8'),match=envText.match(/^\s*ANTHROPIC_API_KEY\s*=\s*(.*?)\s*$/m),configuredKey=match?.[1].replace(/^(['"])(.*)\1$/,'$2');if(process.env.ANTHROPIC_API_KEY&&process.env.ANTHROPIC_API_KEY!==configuredKey)throw Error('SHELL_API_KEY_CONFLICT_WITH_MONITOR_ENV');
 const proof=JSON.parse(fs.readFileSync(S+'/gateway-smoke-proof.json'));if(crypto.createHash('sha256').update(fs.readFileSync(S+'/network/shared-transport.cjs')).digest('hex')!==proof.transportImplementationHash)throw Error('TRANSPORT_HASH_MISMATCH');
 if(!fs.existsSync(path.join(loaded,'manifest.json')))throw Error('EXISTING_EXTENSION_DIRECTORY_NOT_FOUND');
 const items=inspected();for(const item of items){const state=await get(item.port,'/api/status');if(state.tasks?.some(t=>t.running))throw Error('BATCH_TASK_RUNNING_STOP_IT_BEFORE_SERVICE_UPDATE');if(item.port===8788){const ai=await get(8788,'/api/ai-status');if(ai.activeRequests>0)throw Error('AI_REQUEST_RUNNING_WAIT_BEFORE_RESTART');}}
 const stamp=new Date().toISOString().replace(/[:.]/g,'-'),backup=path.join(W,'outputs/backups/0.9.75安装前_'+stamp);fs.mkdirSync(backup,{recursive:true});fs.cpSync(loaded,path.join(backup,'loaded-plugin'),{recursive:true});fs.writeFileSync(path.join(backup,'服务与回滚索引.json'),JSON.stringify({previous:items,newService:S,newPlugin:P,loadedPlugin:loaded},null,2)+'\n');
 for(const item of items)for(const name of ['monitor-data.json','human-test-metrics.jsonl']){const src=path.join(item.cwd,name);if(fs.existsSync(src))fs.copyFileSync(src,path.join(backup,path.basename(item.cwd)+'_'+name));}
 const priorData=items.find(x=>x.port===8788)||items.find(x=>x.port===8787);if(priorData&&fs.existsSync(path.join(priorData.cwd,'monitor-data.json'))&&!fs.existsSync(path.join(S,'monitor-data.json')))fs.copyFileSync(path.join(priorData.cwd,'monitor-data.json'),path.join(S,'monitor-data.json'));
 // Preserve existing phase-1 technical history; no chat files or legacy text-bearing logs.
 for(const name of ['stage1-calls.jsonl','stage1-events.jsonl'])if(!fs.existsSync(path.join(S,name))){for(const version of ['0.9.74','0.9.73','0.9.72','0.9.71','0.9.70','0.9.69','0.9.68','0.9.67','0.9.66','0.9.65','0.9.64','0.9.63','0.9.62','0.9.61','0.9.60','0.9.57','0.9.55','0.9.54']){const prior=path.join(W,'outputs/BD监控-'+version,name);if(fs.existsSync(prior)){fs.copyFileSync(prior,path.join(S,name));break;}}}
 const existingNew=items.find(x=>x.cwd===S&&x.port===8788);let child=null,health;
 if(existingNew){health=await get(8788,'/api/health');if(health.version!=='0.9.75')throw Error('NEW_DIRECTORY_PROCESS_HAS_STALE_CODE_RESTART_MANUALLY');}
 else{
  for(const item of items.filter(x=>x.port===8788))await stop(item);
  child=cp.spawn(NODE,['bd-monitor-server.js'],{cwd:S,env:{...process.env,PORT:'8788',BD_MONITOR_ROOT:S,BD_ENV_DIR:path.join(W,'outputs/BD监控-0.9.45')},stdio:'inherit'});
  child.on('error',()=>{});for(let i=0;i<30;i++){try{health=await get(8788,'/api/health');if(health.version==='0.9.75')break;}catch{}if(child.exitCode!==null)break;await sleep(300);}
  if(health?.version!=='0.9.75'){child.kill();throw Error('NEW_SERVICE_START_FAILED_OLD_8787_WAS_NOT_STOPPED');}
 }
 for(const item of items.filter(x=>x.port===8787))await stop(item);
 if(listeners(8787).length||listeners(8788).length!==1)throw Error('SINGLE_SERVICE_NOT_CONFIRMED');
 const ai=await get(8788,'/api/ai-status');if(ai.transportImplementationHash!==proof.transportImplementationHash)throw Error('LIVE_TRANSPORT_HASH_MISMATCH');
 const receipt={version:'0.9.75',at:new Date().toISOString(),singleMonitorConfirmed:true,port:8788,pid:health.pid,serviceDirectory:S,transportImplementationHash:ai.transportImplementationHash,oldServicesStopped:items.filter(x=>x.cwd!==S),backupDirectory:backup,loadedPlugin:loaded};
 fs.cpSync(P,loaded,{recursive:true});fs.writeFileSync(S+'/deployment-receipt.json',JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
 console.log('\n已接入运行：只保留0.9.75服务127.0.0.1:8788；8787旧服务已停止。');console.log('回滚备份：'+backup);console.log('插件原目录已更新0.9.75。请在chrome://extensions重新加载现有插件，刷新TikTok和侧边栏。');console.log('下一步：重新加载扩展并刷新所有TikTok标签，确认Console [BD版本]为0.9.75-d09-consent-20261110；再手动点AI推荐，不自动发送。');console.log('请保持此终端开启。Ctrl+C只停止本服务，不会自动启动旧服务。');
 if(child){process.on('SIGINT',()=>child.kill('SIGTERM'));process.on('SIGTERM',()=>child.kill('SIGTERM'));child.once('exit',code=>{console.log('0.9.75服务已退出：'+code);process.exitCode=code||0;});}
}
module.exports={unescapePath,listeners,cwd,inspected};if(require.main===module)main().catch(e=>{console.error('安装未完成：'+(/^[A-Z0-9_]+$/.test(e.message)?e.message:e.code||'LOCAL_ERROR'));console.error('没有发起模型请求。保留所有旧目录和备份；请先核对服务状态。');process.exitCode=1;});
