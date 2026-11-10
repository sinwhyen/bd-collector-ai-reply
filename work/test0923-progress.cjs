const fs=require('fs'),vm=require('vm'),assert=require('assert');const src=fs.readFileSync('outputs/bd-collector-step1-0.9.23/content.js','utf8');
let current,accepted=false;const buttons=[],store={'bdBatch:seller.example':{items:[{name:'legacy'}],mapping:'map',limit:5}};
const A={shopId:'A',shopName:'TH Shop',region:'th',key:'id:A'},B={shopId:'B',shopName:'MY Shop',region:'my',key:'id:B'};
store['bdBatch:seller.example:id:A']={items:[{name:'Aonly',rawType:'买样返款',rawState:'已收货'}],shopScope:A,mapping:'A-map',limit:10};
class E{constructor(){this.value='';this.onclick=null;}addEventListener(){}after(el){buttons.push(el);}remove(){this.removed=true;}}
const root=()=>{const els={};return{querySelector:s=>els[s]||=new E()};};
const ctx={URL,HOST:'seller.example',taskShop:()=>current,leaseShop:null,structuredClone,confirm:()=>accepted,runState:{batchRunning:false},batchState:null,batchControl:'',batchRender:()=>{},runBatch:()=>{},setLocal:async(k,v)=>{store[k]=structuredClone(v);return true;},getLocal:async k=>structuredClone(store[k]),document:{createElement:()=>new E()},navigator:{clipboard:{writeText:async()=>{}}},toast:()=>{}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.23/task-scope.js','utf8'),ctx);
vm.runInContext(src.slice(src.indexOf('  const taskStorageKey ='),src.indexOf('  const INVITE_CONFIRM_MS')),ctx);vm.runInContext(src.slice(src.indexOf('  const batchKey ='),src.indexOf('  function batchRender(')),ctx);
vm.runInContext(src.slice(src.indexOf('  function setupBatch(root)'),src.indexOf('  async function runSingle(')),ctx);
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 current=A;const ra=root();ctx.setupBatch(ra);await flush();assert(ra.querySelector('.batchNames').value.startsWith('Aonly'));assert.equal(buttons.length,0);
 current=B;const rb=root();ctx.setupBatch(rb);await flush();assert.equal(rb.querySelector('.batchNames').value,'');assert.equal(buttons.length,1);
 accepted=false;await buttons[0].onclick();assert(!store['bdBatch:seller.example:id:B']);
 accepted=true;await buttons[0].onclick();assert.equal(store['bdBatch:seller.example:id:B'].shopScope.shopId,'B');assert(rb.querySelector('.batchNames').value.startsWith('legacy'));assert.equal(store['bdBatch:seller.example'].items[0].name,'legacy');assert.equal(store['bdBatch:seller.example:id:A'].items[0].name,'Aonly');
 console.log('PASS progress: shop-specific restore; no automatic wrong-shop legacy restore; explicit confirmed copy; old progress and other shop untouched');
})().catch(e=>{console.error(e);process.exitCode=1;});
