'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

const extension = path.resolve(process.argv[2]);

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-scenario-ui-'));
const seller = 'https://seller.tiktokshopglobalselling.com/affiliate/im?shop_region=PH&shop_id=8647201452420596813';
const other = seller+'&creator_id=second';
const fixture = `<!doctype html><meta charset="utf-8"><style>
body{margin:12px;font:16px Arial}.chatRoom-test{width:700px}.chatd-scrollView-content>div{padding:12px}.bd{text-align:right}
aside{position:absolute;left:760px;top:45px;padding:20px;width:225px}aside img{display:block;width:70px;height:70px;border-radius:50%}
</style><header>Bao Daren PH</header><main class="chatRoom-test">
<div class="chatRoomTopBar-test"><strong class="uname-test">sample_creator</strong></div>
<div class="chatd-scrollView"><div class="chatd-scrollView-content">
<div class="bd">You can buy the samples first and we will refund the amount after the videos.</div>
<div>When do I get a refund?</div><div class="bd">Within 24 hours after we verify all three video links.</div><div>I agree to buy the samples.</div></div></div>
<textarea placeholder="发送消息"></textarea><button onclick="window.sent++">Send</button></main>
<aside><img src="/fixture-avatar.png" alt=""><p>sample_creator</p><p>Followers</p><p>2000</p><p>More information</p></aside>
<script>window.sent=0</script>`;

async function main() {
  const context = await chromium.launchPersistentContext(profile, {
    headless:true, executablePath:process.env.BD_CHROMIUM, viewport:{width:1280,height:830},
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-background-networking','--disable-extensions-except='+extension,'--load-extension='+extension]
  });
  try {
    await context.route(/^https?:\/\//, route => {
      if (route.request().url() === seller) return route.fulfill({contentType:'text/html',body:fixture});
      if (route.request().url() === other) return route.fulfill({contentType:'text/html',body:fixture.replaceAll('sample_creator','second_creator')});
      return route.abort();
    });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    await worker.evaluate(async () => {
      globalThis.fetch = async () => new Response('{}',{status:503});
      const {config={}} = await chrome.storage.local.get('config');
      await chrome.storage.local.set({config:{...config,aiAutoRecommend:false,panelHidden:true}});
    });
    const page = await context.newPage();
    await page.goto(seller);
    const panel = await context.newPage();
    await panel.goto(new URL('sidepanel.html',worker.url()).href);
    await panel.locator('#tabReply').click();
    await page.bringToFront();
    const edit = panel.locator('details').filter({has:panel.getByText('人工修改进度',{exact:true})});
    const progress = edit.locator('..');
    async function waitForStage(text) {
      await progress.getByText(text,{exact:false}).first().waitFor({timeout:18000});
    }
    async function mark(stage,note) {
      if (!(await edit.evaluate(e=>e.open))) await edit.locator('summary').click();
      await edit.locator('select').selectOption(stage);
      await edit.getByRole('textbox').fill(note);
      await edit.getByRole('button',{name:'保存进度'}).click();
    }
    await waitForStage('已同意选品');
    const guide=panel.locator('details').filter({has:panel.getByText('同意买样后 · 商品与购物车示例',{exact:true})});
    await guide.locator('summary').click();
    for(let i=1;i<=3;i++)await guide.getByLabel('商品链接 '+i).fill('https://shop.tiktok.com/view/product/123456789012345670'+i);
    await guide.locator('input[type=file]').setInputFiles({name:'cart-fixture.png',mimeType:'image/png',
      buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+r64sAAAAASUVORK5CYII=','base64')});
    await guide.getByRole('button',{name:'保存本店指引'}).click();
    await guide.getByText('已保存本店三个商品和购物车示例图。').waitFor();
    assert.equal(await guide.locator('img').getAttribute('alt'),'cart-fixture.png');
    await panel.getByRole('button',{name:'当前达人转人工'}).click();
    await panel.getByText('sample_creator · BD 手动转人工',{exact:false}).waitFor();
    const initial=await panel.evaluate(async seller=>{
      const [tab]=(await chrome.tabs.query({currentWindow:true})).filter(t=>t.url===seller);
      const state=await chrome.tabs.sendMessage(tab.id,{type:'BD_REPLY_CONSOLE',action:'get'});
      return {tabId:tab.id,editToken:state.progress.editToken,revision:state.progress.view.revision,round:state.progress.view.round};
    },seller);
    await mark('picking','示例：同事已在本次合作发链接');
    await waitForStage('等购物车（人工确认）');
    const stale=await panel.evaluate(({tabId,editToken,revision,round})=>chrome.tabs.sendMessage(tabId,{
      type:'BD_REPLY_CONSOLE',action:'correctProgress',
      value:{editToken,expectedRevision:revision,expectedRound:round,stage:'closed'}
    }),initial);
    assert.equal(stale.ok,false);
    assert.equal(await page.getByPlaceholder('发送消息',{exact:true}).inputValue(),'');
    await page.reload();
    await waitForStage('等购物车（人工确认）');
    await panel.reload();
    await panel.locator('#tabReply').click();
    await waitForStage('等购物车（人工确认）');
    await panel.getByText('sample_creator · BD 手动转人工',{exact:false}).waitFor();
    await panel.getByRole('button',{name:'已处理',exact:true}).click();
    await panel.getByText('sample_creator · BD 手动转人工',{exact:false}).waitFor({state:'hidden'});
    assert.equal(await progress.getByText('人工备注 · 示例：同事已在本次合作发链接',{exact:true}).count(),1);
    await worker.evaluate(async()=>{
      const {config}=await chrome.storage.local.get('config');
      await chrome.storage.local.set({config:{...config,panelHidden:false,replyOpen:true,collapsed:false}});
    });
    const small=page.locator('.progressCard');
    await small.getByText('等购物车（人工确认）',{exact:false}).waitFor({timeout:12000});
    await small.locator('summary').click();
    await small.getByRole('button',{name:'开始新一轮合作'}).click();
    await waitForStage('第2轮 · 待判断（人工确认）');
    await page.locator('.chatRoomTopBar-test').evaluate(node=>{
      node.innerHTML='<strong class="uname-test">switching_creator</strong>';
    });
    await edit.waitFor({state:'hidden',timeout:10000});
    await page.locator('.chatRoomTopBar-test').evaluate(node=>{
      node.innerHTML='<strong class="uname-test">sample_creator</strong>';
    });
    await waitForStage('第2轮 · 待判断（人工确认）');
    await page.goto(other);
    await page.getByText('second_creator',{exact:true}).first().waitFor();
    await waitForStage('第1轮 · 已同意选品');
    assert.equal(await progress.getByText('人工备注 · 示例：同事已在本次合作发链接',{exact:true}).count(),0);
    await page.goto(seller);
    await waitForStage('第2轮 · 待判断（人工确认）');
    const counts=await worker.evaluate(async()=>{
      const keys=Object.keys(await chrome.storage.local.get(null));
      return [keys.filter(k=>k.startsWith('bdProgressRecord:')).length,keys.filter(k=>k.startsWith('bdProgressChange:')).length];
    });
    assert.deepEqual(counts,[2,2]);
    assert.equal(await page.evaluate(()=>window.sent),0);
    console.log('Chrome extension: consent, correction and note persist after reload; both panels agree, a new round stays isolated from the second creator, and zero messages were sent.');
  } finally {
    await context.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
}
main().catch(error=>{ console.error(error);process.exitCode=1; });
