'use strict';
const {chromium}=require('/Users/yunfankuajing/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert/strict');
const dir=__dirname,ext=path.resolve('outputs/bd-collector-step1-0.9.83'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'bd-0981-export-')),downloadDir=path.join(profile,'downloads');fs.mkdirSync(downloadDir);
const fixture=JSON.parse(fs.readFileSync(dir+'/archive-fixture.json'));
async function launch(){return chromium.launchPersistentContext(profile,{headless:true,executablePath:'/Users/yunfankuajing/Library/Caches/ms-playwright/chromium-1223/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',acceptDownloads:true,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--disable-background-networking']});}
(async()=>{
 let context=await launch();const errors=[],network=[];
 try{
  await context.route(/^https?:\/\//,route=>{network.push(route.request().url().split('?')[0]);return route.abort();});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000}),id=new URL(worker.url()).host;
  await worker.evaluate(async records=>{await chrome.storage.local.set(Object.fromEntries(records.map(r=>['bdAutoReplyArchive.v1.'+r.id,r])));},fixture);
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  const cdp=await context.newCDPSession(page);await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir,eventsEnabled:true});
  await page.goto('chrome-extension://'+id+'/auto-reply-export.html');
  await page.getByText('共 3 位店铺达人，3 轮处理记录。', {exact:false}).waitFor();
  await page.getByRole('button',{name:'导出全部 Excel'}).click();
  await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('已导出到'),{},{timeout:15000});
  const downloads=await worker.evaluate(()=>chrome.downloads.search({state:'complete'}));assert(downloads.length);assert(downloads[0].filename.startsWith(downloadDir));
  const bytes=fs.readFileSync(downloads[0].filename);assert.equal(bytes.readUInt32LE(0),0x04034b50);fs.writeFileSync(dir+'/浏览器导出_模拟验收.xlsx',bytes);
  await page.screenshot({path:dir+'/export-page.png',fullPage:true});
  // Popup is a real extension document; its export works without an executing TikTok tab.
  const popup=await context.newPage();popup.on('pageerror',e=>errors.push(e.message));await popup.goto('chrome-extension://'+id+'/popup.html');
  const opened=context.waitForEvent('page');await popup.locator('#autoReplyExport').click();const export2=await opened;await export2.waitForLoadState();assert(export2.url().endsWith('/auto-reply-export.html'));
  const panel=await context.newPage();panel.on('pageerror',e=>errors.push(e.message));await panel.goto('chrome-extension://'+id+'/sidepanel.html');await panel.locator('#tabReply').click();
  const opened2=context.waitForEvent('page');await panel.getByRole('button',{name:'导出自动回复 Excel'}).click();assert((await opened2).url().includes('auto-reply-export.html'));
  await context.close();context=await launch();
  const w2=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});const persisted=await w2.evaluate(async()=>Object.keys(await chrome.storage.local.get(null)).filter(k=>k.startsWith('bdAutoReplyArchive.v1.')).length);assert.equal(persisted,3);
  assert.deepEqual(errors,[]);fs.writeFileSync(dir+'/export-browser-results.json',JSON.stringify({passed:7,extensionVersion:'0.9.83',storageAfterRestart:persisted,downloadBytes:bytes.length,pageErrors:errors,realModelCalls:0,realMessagesSent:0,profile:'isolated temporary profile'},null,2));console.log('PASS real extension export, download completed, popup/sidepanel entry, browser restart (7 checks)');
 }finally{await context.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
