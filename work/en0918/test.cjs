const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const dir='outputs/bd-collector-step1-0.9.18';
const s=fs.readFileSync(dir+'/content.js','utf8');
const engine=file=>{const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(file,'utf8'),ctx);return ctx.BDC_REPLY;};
const old=engine('outputs/bd-collector-step1-0.9.17/reply-lib.js'),now=engine(dir+'/reply-lib.js');
const plain=x=>JSON.parse(JSON.stringify(x));
for(const code of ['TH','PH','MY']){
 const before=plain(old.SHOPS[code]),after=plain(now.SHOPS[code]);
 for(const e of after.ENTRIES){assert(e.en?.trim());assert.equal(e.th,e.text);delete e.en;delete e.text;delete e.enSource;}
 assert.deepStrictEqual(after,before,'original fields and all rules unchanged');
 let checks=0;
 for(const conv of JSON.parse(fs.readFileSync(`work/library-update/回测数据/conv_${code.toLowerCase()}.json`))){
  const msgs=conv.msgs.map(m=>({sender:m.s==='unknown'?'creator':m.s,text:m.x}));
  for(let i=0;i<msgs.length;i++)if(msgs[i].sender==='creator'){
   const a=plain(old.suggest(msgs.slice(0,i+1),3,code)),b=plain(now.suggest(msgs.slice(0,i+1),3,code));
   for(const e of b.items){delete e.en;delete e.text;delete e.enSource;}
   assert.deepStrictEqual(b,a);checks++;
  }
 }
 assert.equal(fs.readFileSync(`work/en0918/before-${code.toLowerCase()}.txt`,'utf8'),fs.readFileSync(`work/en0918/after-${code.toLowerCase()}.txt`,'utf8'));
 console.log(code,'all original rules/fields unchanged; suggestion snapshots identical:',checks);
}
class E{
 constructor(tag){this.tagName=tag;this.children=[];this.style={};this.hidden=false;this.disabled=false;this._text='';this.value='';this.className='';this.classList={remove(){},toggle(){}};}
 appendChild(x){this.children.push(x);return x;}append(...xs){xs.forEach(x=>this.appendChild(x));}
 set textContent(x){this._text=x;this.children=[];}get textContent(){return this._text;}
}
const calls=[],logs=[];let saved={};const input=new E('textarea');let shop='TH';
const select=new E('select'),opt=new E('option');select.querySelector=()=>opt;
const replyBox=new E('div');replyBox.querySelector=()=>select;
const ctx={globalThis:{BDC_REPLY:now},config:{},ui:{replyBox,rpLib:new E(),rpList:new E(),rpMore:new E(),rpReason:new E()},rpView:'',rp:null,rpArm:null,rpTracks:[],REPLY_ARM_MS:3000,
 document:{createElement:tag=>new E(tag)},replyShop:()=>shop,readCard:()=>({}),cardKeyOf:()=> 'conv',curCardKey:'conv',staleKey:null,hashStr:t=>t,
 mainRequest:async(type,unused,timeout,data)=>{calls.push({type,...data});input.value=data.text;},toast:()=>{},copyText:async()=>true,
 rpUpdate:()=>{},saveConfig:async()=>{saved=plain(ctx.config);},Date,URL,location:{href:'https://example.test/seller/im'}};vm.createContext(ctx);
vm.runInContext(s.slice(s.indexOf('  function replyLanguageKey('),s.indexOf('  async function copyText(')),ctx);
vm.runInContext(s.slice(s.indexOf('  async function useReply('),s.indexOf('  // 打开页面时：接着追踪')),ctx);
const eventCode=s.slice(s.indexOf("    q('.rpLanguage').onchange ="),s.indexOf("    q('.saveDetail').onclick"));
ctx.q=()=>select;vm.runInContext(eventCode,ctx);
const fixtures={TH:[21],PH:[19,23,24],MY:[21,22,34]};
(async()=>{
 for(const [c,ids]of Object.entries(fixtures)){
  shop=c;ctx.config.replyLanguages={};
  for(const id of ids){
   const entry=now.SHOPS[c].ENTRIES.find(e=>e.id===id);
   ctx.rp={shop:c,at:c+id,convKey:'conv',data:{reason:'test',items:[entry]}};
   ctx.rpView='';ctx.renderReply();assert.equal(select.value,'local');
   let card=ctx.ui.rpList.children[0];assert.equal(card.children.find(x=>x.className==='rpTh').textContent,entry.th);
   let row=card.children.at(-1);await row.children[0].onclick();assert.equal(input.value,entry.th);
   await row.children[1].onclick();assert.equal(input.value,entry.en);
   row.children[2].onclick();assert.equal(card.children.find(x=>x.className==='rpOther').hidden,false);
   select.value='en';await select.onchange({target:select});
   card=ctx.ui.rpList.children[0];assert.equal(card.children.find(x=>x.className==='rpTh').textContent,entry.en);
   row=card.children.at(-1);await row.children[0].onclick();assert.equal(input.value,entry.en);await row.children[1].onclick();assert.equal(input.value,entry.th);
   ctx.config.replyLanguages={};
  }
 }
 // Per-country persistence, with fresh config after a simulated reload.
 ctx.config={};for(const [c,l]of [['TH','local'],['PH','en'],['MY','en']]){shop=c;ctx.rp={shop:c,at:c,convKey:'conv',data:{items:[]}};await select.onchange({target:{value:l}});}
 ctx.config=plain(saved);assert.equal(ctx.replyLanguage('TH'),'local');assert.equal(ctx.replyLanguage('PH'),'en');assert.equal(ctx.replyLanguage('MY'),'en');
 ctx.location.href='https://example.test/seller/im?shop_id=first';ctx.rp.shop='TH';await select.onchange({target:{value:'en'}});
 ctx.location.href='https://example.test/seller/im?shop_id=second';await select.onchange({target:{value:'local'}});assert.equal(ctx.replyLanguage('TH'),'local');
 ctx.config=plain(saved);ctx.location.href='https://example.test/seller/im?shop_id=first';assert.equal(ctx.replyLanguage('TH'),'en');ctx.location.href='https://example.test/seller/im';
 const missing={id:999,th:'original',zh:'中文'};ctx.rp={shop:'TH',at:'missing',convKey:'conv',data:{items:[missing]}};ctx.config.replyLanguages.TH='en';ctx.rpView='';ctx.renderReply();
 assert.equal(ctx.ui.rpList.children[0].children.find(x=>x.className==='rpTh').textContent,'original');await ctx.useReply(missing,'fill','en');assert.equal(input.value,'original');
 ctx.config.replyLanguages.TH='local';ctx.rpView='';ctx.renderReply();assert(ctx.ui.rpList.children[0].children.at(-1).children[1].disabled);
 assert(calls.length>=29);assert(calls.every(c=>c.type==='BD_FILL_REPLY'));assert.equal(now.suggest([{sender:'creator',text:'ต้องจ่ายเงินก่อนไหมคะ'}],3,'TH').items[0].id,21);
 const rows=require('./rows.json');for(const e of rows){const rx=/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;assert.deepEqual(e.text.match(rx),e.en.match(rx));assert.equal(e.text.split('\n').length,e.en.split('\n').length);for(const t of e.text.match(/\{[^{}]+\}/g)||[])assert(e.en.includes(t));}
 fs.writeFileSync('work/en0918/ui-test.json',JSON.stringify({fills:calls.length,onlyFill:true,persistence:saved},null,2));
 console.log('PASS actual renderReply/useReply/onchange: TH + PH/MY each 3, both languages, alternate buttons, persistence, missing English fallback, fill-only bridge, emoji/newlines/placeholders');
})().catch(e=>{console.error(e);process.exitCode=1;});
