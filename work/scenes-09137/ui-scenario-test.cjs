'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

const extension = path.resolve(process.argv[2]);
const old = process.argv.includes('--baseline');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-scenario-ui-'));
const seller = 'https://seller.tiktokshopglobalselling.com/affiliate/im?shop_region=PH&shop_id=8647201452420596813';
const fixture = `<!doctype html><meta charset="utf-8"><style>
body{margin:12px;font:16px Arial}.chatRoom-test{width:700px}.chatd-scrollView-content>div{padding:12px}.bd{text-align:right}
aside{position:absolute;left:760px;top:45px;padding:20px;width:225px}aside img{display:block;width:70px;height:70px;border-radius:50%}
</style><header>Bao Daren PH</header><main class="chatRoom-test">
<div class="chatRoomTopBar-test"><strong class="uname-test">sample_creator</strong></div>
<div class="chatd-scrollView"><div class="chatd-scrollView-content">
<div class="bd">Would you like to join our monthly double commission campaign?</div>
<div>How do I register for the commission program?</div></div></div>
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
    const card = panel.locator('#ruleReplyCards .replyCard').first();
    try {
      await card.waitFor({timeout:16000});
    } catch (err) {
      const status = await panel.locator('#ruleReplyStatus').textContent();
      throw new Error('No rule card in the side panel: '+status,{cause:err});
    }
    const selected = await card.locator('.replyCardText').textContent();
    assert.match(selected,/register|registration/i);
    if (!old) {
      assert.match(selected,/month/i);
      assert.match(selected,/double.commission/i);
      assert.doesNotMatch(selected,/remember to register|register again yourself/i);
    }
    await card.getByRole('button',{name:'填入',exact:true}).click();
    await page.waitForFunction(text=>document.querySelector('textarea').value===text,selected,{timeout:9000});
    assert.equal(await page.evaluate(()=>window.sent),0);
    console.log('Chrome side panel read the creator conversation, displayed the campaign rule, filled the matching English text and sent zero messages.');
  } finally {
    await context.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
}
main().catch(error=>{ console.error(error);process.exitCode=1; });
