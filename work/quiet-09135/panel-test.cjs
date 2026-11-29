'use strict';
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

(async () => {
  const extension = path.resolve(process.argv[2]);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-quiet-browser-'));
  const ctx = await chromium.launchPersistentContext(temp, {
    headless: true, executablePath: process.env.BD_CHROMIUM, ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--disable-background-networking', '--disable-extensions-except='+extension, '--load-extension='+extension]
  });
  try {
    const url = 'https://seller.tiktokshopglobalselling.com/affiliate/im?shop_region=PH&shop_id=1234';
    await ctx.route(/^https?:\/\//, route => {
      if (route.request().url() === url) return route.fulfill({contentType:'text/html',body:
        '<meta charset=utf-8><div class="chatRoom-test"><div class="chatd-scrollView-content">BD fixture</div></div>'});
      return route.abort();
    });
    const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    await worker.evaluate(async () => {
      const {config={}} = await chrome.storage.local.get('config');
      await chrome.storage.local.set({config:{...config,panelHidden:true,aiAutoRecommend:true}});
    });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.reads = 0;
      window.addEventListener('message', event => {
        if (event.source === window && event.data?.type === 'BD_SYNC_IDENTITY') window.reads++;
      });
    });
    const reports=[];
    page.on('console', msg => { if (/\[BD (AI|读取)\]|\[BD读取\]/.test(msg.text())) reports.push(msg.text()); });
    await page.goto(url);
    await page.waitForFunction(() => [...document.querySelectorAll('div')].some(el => el.shadowRoot?.querySelector('.replyBox')));
    const reads = () => page.evaluate(() => window.reads);
    async function watchIdle() {
      await page.evaluate(()=>document.body.append(document.createElement('div')));
      const initial = await reads();
      await page.waitForTimeout(4600);
      assert.equal(await reads(),initial,'closed panel started another conversation scan');
    }
    await watchIdle();
    assert.equal(await reads(),0);
    const panel = await ctx.newPage();
    await panel.goto(new URL('sidepanel.html',worker.url()).href);
    await panel.locator('#tabReply').click();
    await page.bringToFront();
    await page.waitForFunction(()=>window.reads>0,undefined,{timeout:9000});
    await panel.locator('#tabInvite').click();
    await page.bringToFront();
    await page.waitForTimeout(1000);
    await watchIdle();
    const beforeReopen = await reads();
    await panel.locator('#tabReply').click();
    await page.bringToFront();
    await page.waitForFunction(n=>window.reads>n,beforeReopen,{timeout:9000});
    await panel.close();
    await page.waitForTimeout(1000);
    await watchIdle();
    assert.deepEqual(reports,[],'unready chat retried AI repeatedly');
    console.log('通过：实际扩展在模拟会话中首次未打开面板零次扫描，打开后读取，切离和关闭后停止，重开恢复。');
  } finally { await ctx.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
