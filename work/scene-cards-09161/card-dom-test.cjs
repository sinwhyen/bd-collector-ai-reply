'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const dir=path.resolve(process.argv[2],'extension');
const source=fs.readFileSync(path.join(dir,'content.js'),'utf8');
const snippet=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)+1));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage();
  await page.setContent('<section style="width:900px"><div><article style="width:380px"><div><b>免费样品</b><p>10.13_87</p><div>ID:7712369315141617414</div><div>4 个商品</div></div><aside><img><span>₱12.45</span></aside></article></div><div><p>Thank you!</p></div></section>');
  await page.addScriptTag({path:path.join(dir,'creator-intent.js')});
  await page.addScriptTag({content:snippet('  function applicationElements','  function textRect')});
  const result=await page.evaluate(()=>{
   const root=document.querySelector('section'),apps=applicationElements(root);
   return collectRows(rowsRoot(root,apps.cards),0,apps).map(row=>({tag:row.tagName,product:apps.products.has(row),text:row.innerText.trim()}));
  });
  assert.equal(result.length,2);assert.equal(result[0].tag,'ARTICLE');assert.equal(result[0].product,true);assert.equal(result[1].text,'Thank you!');
  console.log('Verified multi-item card grouping in Chrome.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
