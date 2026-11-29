'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const ext=path.resolve(process.argv[2],'extension');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage();
  const video=(rank,views,likes)=>`<article><b>${rank}</b><header>review</header><time>发布时间：11.18.2026</time><span><svg aria-label="eye"></svg>${views}</span><span><svg aria-label="heart"></svg>${likes}</span><a>在TikTok查看视频</a></article>`;
  await page.setContent(`<aside>平均视频播放量 9999</aside><section><h2>销量</h2><div>成交件数 <span>300</span></div></section><section><h2>合作指标</h2><div>预计发布率 <span>80%</span></div></section><section><h2>视频数据</h2><button role="switch" aria-checked="false">仅显示带货视频</button><div>视频数 369</div><div><span>平均视频播放量</span><strong id="avg">10</strong></div></section><section><h2>电商视频</h2>${video(1,1994,26)}${video(2,820,6000)}${video(3,762,15)}</section>`);
  for(const name of ['creator-qualification','qualification-dom'])await page.addScriptTag({path:path.join(ext,name+'.js')});
  const read=()=>page.evaluate(()=>{const {values}=BDC_QUAL_DOM.scan(document);return BDC_QUALIFICATION.evaluate(values);});
  let q=await read();
  assert.equal(q.profileAverageViews,10);assert.deepEqual(q.topVideoViews,[1994,820,762]);assert.equal(q.status,'fail');
  await page.locator('#avg').evaluate(e=>e.textContent='101');
  assert.equal((await read()).status,'pass');
  await page.locator('[role=switch]').evaluate(e=>e.setAttribute('aria-checked','true'));
  assert.equal((await read()).profileAverageViews,null);
  await page.locator('article span:first-of-type').evaluateAll(es=>es.forEach(e=>e.lastChild.textContent='1001'));
  assert.equal((await read()).status,'pass');
  console.log('Verified collection from simulated video-data and ranked e-commerce sections, including likes and the video filter.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
