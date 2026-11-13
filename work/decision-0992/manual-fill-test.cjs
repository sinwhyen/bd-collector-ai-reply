const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.92/content.js','utf8');
const fn=src.slice(src.indexOf('  async function useReply('),src.indexOf('\n  // 打开页面时：',src.indexOf('  async function useReply(')));
const calls=[],ctx={currentDecision:()=>({}),rp:{convKey:'a',at:'now',shop:'PH'},config:{},aiView:{key:'a',handoff:true},stage1Key:()=> 'a',readCard:()=>({}),cardKeyOf:()=> 'a',curCardKey:'a',staleKey:'',replyText:e=>e.en,toast:()=>{},rpArm:null,hashStr:()=> 'hash',mainRequest:async(...a)=>calls.push(a),rpTracks:[],rpUpdate:()=>{},trackAIPick:()=>{},Date};vm.createContext(ctx);vm.runInContext(fn+'\nglobalThis.fill=useReply;',ctx);
(async()=>{
 const card={ai:true,blocked:true,en:'Candidate for manual review',id:'1'};
 assert.equal(await ctx.fill(card,'fill','en'),true);assert.equal(calls.length,1);assert.equal(calls[0][0],'BD_FILL_REPLY');
 ctx.config.killSwitch=true;await ctx.fill(card,'fill','en');assert.equal(calls.length,1);
 ctx.config.killSwitch=false;ctx.aiView.key='old';await ctx.fill(card,'fill','en');assert.equal(calls.length,1);
 ctx.aiView.key='a';ctx.curCardKey='different';await ctx.fill(card,'fill','en');assert.equal(calls.length,1);
 assert(src.includes('const usable = c => c && !c.blocked && !aiView.handoff && !config.killSwitch;'));
 console.log('PASS manual fill: flagged/handoff candidate allowed; kill, stale request, wrong conversation blocked; automatic executor unchanged; no send');
})().catch(e=>{console.error(e);process.exitCode=1;});
