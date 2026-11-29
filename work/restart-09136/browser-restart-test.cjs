'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

const extension = path.resolve(process.argv[2]);
const modelId = 'doubao-seed-2-1-lite-260915';
const fixtureUrl = 'https://seller.tiktokshopglobalselling.com/affiliate/im?shop_region=PH&shop_id=1234';
const build = fs.readFileSync(path.join(extension, 'ai-background.js'), 'utf8')
  .match(/AI_CONTENT_BUILD\s*=\s*'([^']+)'/)[1];
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-chrome-reboot-'));

async function boot(previous) {
  const ctx = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: process.env.BD_CHROMIUM,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [
      '--disable-background-networking',
      '--proxy-server=http://127.0.0.1:9',
      '--proxy-bypass-list=<-loopback>',
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--disable-extensions-except=' + extension,
      '--load-extension=' + extension
    ]
  });
  try {
    await ctx.route(/^https?:\/\//, route => route.request().url() === fixtureUrl
      ? route.fulfill({contentType:'text/html', body:'<meta charset=utf-8><div class="chatRoom-test"><div class="chatd-scrollView-content">BD fixture</div></div>'})
      : route.abort());
    const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', {timeout:15000});
    const state = await worker.evaluate(async ({previous,modelId}) => {
      const saved = await chrome.storage.local.get(['config','bdClientId']);
      if (!previous) {
        await chrome.storage.local.set({config:{
          ...saved.config, aiModel:modelId, aiEnabled:true, aiAutoRecommend:false,
          panelHidden:true, killSwitch:false
        }});
      }
      const bootId = crypto.randomUUID();
      self.fixtureCalls = [];
      self.fetch = async (url, options = {}) => {
        const {origin,pathname} = new URL(url);
        if (origin !== 'http://127.0.0.1:8788') throw Error('External network blocked');
        const body = options.body ? JSON.parse(options.body) : {};
        self.fixtureCalls.push({pathname, clientId:body.clientId, modelId:body.modelId,
          header:options.headers?.['X-BD-Extension-ID'], previewId:body.previewId});
        if (pathname === '/api/health') return Response.json({
          ok:true,service:'bd-monitor',pid:1234,version:'0.9.127',replyEngineBuild:chrome.runtime.getManifest().version
        });
        if (pathname === '/api/stage1-preview') return Response.json({ok:true,previewId:'mock-'+bootId});
        if (pathname === '/api/stage1-reply') return Response.json(previous
          ? {ok:true, cards:[{customer:'fixture reply'}]}
          : {ok:false, code:'AI_NETWORK', reason:'测试：连接方舟失败', diagnostics:{
              apiAttempted:true, requestId:'fake-network-error', arkTransport:{retrySafeBeforeSend:false}
            }});
        return new Response(null, {status:404});
      };
      return {id:chrome.runtime.id, bootId, savedModel:saved.config?.aiModel, savedClient:saved.bdClientId};
    }, {previous, modelId});
    if (previous) {
      assert.equal(state.id, previous.id, 'extension ID changed across restart');
      assert.equal(state.savedClient, previous.clientId, 'client ID lost across restart');
      assert.equal(state.savedModel, modelId, 'selected model lost across restart');
    }
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    const isolated = new Set();
    cdp.on('Runtime.executionContextCreated', ({context}) => {
      if (context.auxData?.type === 'isolated') isolated.add(context.id);
    });
    cdp.on('Runtime.executionContextDestroyed', data => isolated.delete(data.executionContextId));
    cdp.on('Runtime.executionContextsCleared', () => isolated.clear());
    await cdp.send('Runtime.enable');
    await page.goto(fixtureUrl);
    await page.waitForFunction(() => [...document.querySelectorAll('div')].some(el => el.shadowRoot?.querySelector('.replyBox')));
    let contentWorld;
    for (const id of isolated) {
      const {result} = await cdp.send('Runtime.evaluate', {contextId:id,
        expression:'typeof BDC_STAGE1_CONTEXT === "object" && chrome.runtime.id',returnByValue:true});
      if (result.value === state.id) contentWorld = id;
    }
    assert.ok(contentWorld, 'actual extension content script must be loaded in the synthetic chat');
    const evaluate = async expression => {
      const result = await cdp.send('Runtime.evaluate',{contextId:contentWorld,expression,awaitPromise:true,returnByValue:true});
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description || 'content script evaluation threw');
      return result.result.value;
    };
    const message = (type, value) => evaluate('chrome.runtime.sendMessage('+JSON.stringify({type,value})+')');
    const context = await evaluate('BDC_STAGE1_CONTEXT.prepare([{sender:"creator",text:"Can I join your plan?"}])');
    const common = {modelId,contentBuild:build,shopCode:'PH',shopRegion:'PH',conversationToken:'synthetic-conversation'};
    const preview = await message('BD_AI_PREVIEW', {...common,context});
    assert.equal(preview.ok,true,JSON.stringify(preview));
    assert.equal(preview.previewId,'mock-'+state.bootId);
    const reply = await message('BD_AI_GENERATE', {...common,previewId:preview.previewId,trigger:'manual'});
    if (previous) {
      assert.equal(reply.ok,true,JSON.stringify(reply));
      assert.equal(reply.cards[0].customer,'fixture reply');
    } else {
      assert.equal(reply.code,'AI_NETWORK',JSON.stringify(reply));
    }
    const {bdClientId,fixtureCalls} = await worker.evaluate(async () => ({
      ...(await chrome.storage.local.get('bdClientId')),fixtureCalls:self.fixtureCalls
    }));
    assert.match(bdClientId,/^[0-9a-f-]{36}$/);
    const apiCalls = fixtureCalls.filter(call => ['/api/stage1-preview','/api/stage1-reply'].includes(call.pathname));
    assert.deepEqual(apiCalls.map(call => call.pathname),['/api/stage1-preview','/api/stage1-reply']);
    for (const call of apiCalls) {
      assert.equal(call.modelId,modelId);
      assert.equal(call.clientId,bdClientId);
      assert.equal(call.header,state.id);
    }
    return {id:state.id, clientId:bdClientId, previewId:preview.previewId};
  } finally { await ctx.close(); }
}

(async () => {
  const initial = await boot(null);
  const restarted = await boot(initial);
  assert.notEqual(initial.previewId,restarted.previewId);
  console.log('通过：独立 Chrome 完整退出并重启后，扩展 ID、客户端 ID 和豆包选择均保留；真实聊天页扩展消息路径能重新预览、获取模拟推荐，两个会话均未连接外部服务。');
})().catch(error => { console.error(error);process.exitCode=1; })
  .finally(() => fs.rmSync(profile,{recursive:true,force:true}));
