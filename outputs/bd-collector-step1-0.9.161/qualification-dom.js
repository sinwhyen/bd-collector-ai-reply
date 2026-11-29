(function(g){'use strict';
const TITLES={videoStats:/^(视频数据|video (?:data|performance|metrics|analytics|statistics|stats))$/i,sales:/^(销量|sales)$/i,cooperation:/^(合作指标|collaboration metrics|cooperation metrics|collaboration performance)$/i,videos:/^(电商视频|带货视频|e-?commerce videos?|shoppable videos?|shop videos?|product videos?)$/i};
const LABELS={videoStats:/^(?:平均视频播放量|平均视频观看量|(?:average|avg\.?) video views)$/i,sales:/^(成交件数|units sold|items sold)$/i,cooperation:/^(预计发布率|estimated (?:post|publish|publication) rate|expected (?:post|publication) rate|post rate|fulfil?lment rate)$/i};
const NUMBER=/^\d[\d,.]*(?:\s*(?:万|千|亿|[kmb]))?\s*(?:%|\+)?\+?$/i;
const norm=s=>String(s||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/g,' ').trim();
const text=e=>norm(e?.getAttribute?.('data-bd-orig')||e?.innerText||e?.textContent||'');
function nodes(root,exclude){return root?[...root.querySelectorAll('*')].filter(e=>!exclude?.contains?.(e)&&!/^(SCRIPT|STYLE|NOSCRIPT|IFRAME)$/.test(e.tagName)):[];}
function tokens(root,exclude){if(!root)return[];const doc=root.ownerDocument||g.document;if(!doc?.createTreeWalker)return[text(root)];const out=[],walker=doc.createTreeWalker(root,4);let n;while((n=walker.nextNode())){const p=n.parentElement;if(!p||exclude?.contains?.(p)||/^(SCRIPT|STYLE|NOSCRIPT)$/.test(p.tagName))continue;const t=norm(n.nodeValue);if(t)out.push(t);}return out;}
function locate(doc,kind,exclude){const all=nodes(doc.body,exclude),heads=all.filter(e=>Object.values(TITLES).some(re=>re.test(text(e)))&&!Array.from(e.children||[]).some(c=>text(c)===text(e)));let best={heading:null,root:null},bestScore=-1;
 for(const head of heads.filter(e=>TITLES[kind].test(text(e)))){
  let nav=false;for(let p=head,d=0;p&&p!==doc.body&&d<4;p=p.parentElement,d++)if(/^(NAV|BUTTON|A)$/.test(p.tagName)||p.getAttribute('role')==='tab'||/arco-tabs-tab|tab-title|tab-item|tabs-header/.test(p.getAttribute('class')||'')){nav=true;break;}if(nav)continue;
  let fallback=head.parentElement&&head.parentElement!==doc.body?head.parentElement:head,score=0;
  for(let p=head.parentElement,depth=0;p&&p!==doc.body&&depth<9;p=p.parentElement,depth++){
   if(heads.some(h=>h!==head&&p.contains(h)&&!TITLES[kind].test(text(h))))break;
   const tx=text(p);if(tx.length>text(head).length)fallback=p;
   const hasMarker=kind==='videoStats'?/平均视频(?:播放|观看)量|(?:average|avg\.?) video views/i.test(tx):kind==='videos'?/\d|--/.test(tx)&&!!p.querySelector('svg,[data-icon],[data-testid],[class*="video"],a[href*="video"]'):/成交件数|units sold|items sold|预计发布率|estimated.{0,15}rate|expected.{0,15}rate|post rate|fulfil?lment rate/i.test(tx);
   if(hasMarker&&(kind==='videos'?videos(p,exclude).length>0:metric(p,kind,exclude)!==''))return{heading:head,root:p};
   score=Math.max(score,(hasMarker?10:0)+(/^(SECTION|ARTICLE)$/.test(p.tagName)||/card|section/i.test(p.getAttribute('class')||'')?3:0));
  }
  if(score>bestScore){bestScore=score;best={heading:head,root:fallback};}
 }return best;}
function tileMetric(root,kind,exclude){
 const rx=LABELS[kind];
 for(const label of nodes(root,exclude).filter(e=>rx.test(text(e).replace(/[:：]\s*$/,'')))){
  for(let tile=label.parentElement,depth=0;tile&&root.contains(tile)&&depth<4;tile=tile.parentElement,depth++){
   const ts=tokens(tile,exclude);if(ts.some(t=>Object.values(TITLES).some(r=>r.test(t))))break;
   if(ts.filter(t=>Object.values(LABELS).some(r=>r.test(t))).length>1)break;
   const nums=[];for(let i=0;i<ts.length;i++){
    let v=ts[i];if(NUMBER.test(v)){
     if(/^(%|万|千|亿|[kmb]|\+)$/i.test(ts[i+1]||''))v+=ts[++i];
     if(kind==='cooperation'&&!v.includes('%'))continue;
     nums.push(v);
    }
   }
   if(nums.length===1)return nums[0];
   if(ts.some(t=>/^(--|—|–|N\/A)$/i.test(t)))return '--';
  }
 }return '';
}
function metric(root,kind,exclude){if(!root)return'';const tile=tileMetric(root,kind,exclude);if(tile)return tile;const rx=LABELS[kind],list=tokens(root,exclude),inline=kind==='videoStats'?/^(?:平均视频播放量|平均视频观看量|(?:average|avg\.?) video views)\s*[:：]?\s*(\d[\d,.]*\s*(?:万|千|亿|[kmb])?\s*\+?|--|—)$/i:kind==='sales'?/^(?:成交件数|units sold|items sold)\s*[:：]?\s*(\d[\d,.]*\s*(?:万|千|亿|[kmb])?\s*\+?|--|—)$/i:/^(?:预计发布率|estimated (?:post|publish|publication) rate|expected (?:post|publication) rate|post rate|fulfil?lment rate)\s*[:：]?\s*(\d[\d,.]*\s*%?|--|—)$/i;
 for(const el of [root,...nodes(root,exclude)]){const t=text(el);if(t.length<=100){const m=t.match(inline);if(m)return m[1];}}
 for(let i=0;i<list.length;i++){const direct=list[i].match(inline);if(direct)return direct[1];if(rx.test(list[i].replace(/[:：]\s*$/,''))){for(let j=i+1;j<Math.min(list.length,i+6);j++){const v=list[j];if(/^(--|—|–|N\/A)$/i.test(v))return'--';if(NUMBER.test(v))return kind==='cooperation'&&list[j+1]==='%'?v+'%':v;if(/^[?？:：()（）ℹ]+$/.test(v))continue;break;}}}return'';}
function videos(root,exclude){if(!root)return[];const values=[],containers=new Set();for(const icon of nodes(root,exclude).filter(e=>/^(SVG|I|SPAN|USE|svg|use)$/.test(e.tagName))){const signature=[icon.getAttribute('class'),icon.getAttribute('aria-label'),icon.getAttribute('data-icon'),icon.getAttribute('data-testid'),icon.getAttribute('href'),icon.getAttribute('xlink:href'),icon.querySelector('use')?.getAttribute('href'),icon.querySelector('use')?.getAttribute('xlink:href'),icon.querySelector('title')?.textContent].join(' ');if(!/eye|visibility|view[_ -]?(?:count|num|s\b)|播放|观看/i.test(signature))continue;for(let p=icon.parentElement,depth=0;p&&root.contains(p)&&depth<4;p=p.parentElement,depth++){const nums=tokens(p,exclude).filter(t=>NUMBER.test(t)||/^--$/.test(t));if(nums.length===1){if(!containers.has(p)){containers.add(p);values.push(nums[0]);}break;}}}
 // Reuse the existing date-row ordering fallback only inside the identified e-commerce section.
 if(!values.length){const ts=tokens(root,exclude),date=/(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/;for(let i=0;i<ts.length;i++)if(date.test(ts[i])&&ts[i].length<45){for(let j=i+1;j<Math.min(ts.length,i+5)&&!date.test(ts[j]);j++)if(NUMBER.test(ts[j])){values.push(ts[j]);break;}}}
 return values;}
// Keep the rank slots. A missing count for video 2 cannot be filled by video 4.
function rankedViews(root,rawViews,exclude){
 if(!root)return [];
 const date=/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})\b/;
 const lines=tokens(root,exclude),dates=[];
 for(let i=0;i<lines.length;i++)if(date.test(lines[i]) && lines[i].length<45)dates.push(i);
 if(!dates.length)return rawViews.slice(0,3);
 return dates.slice(0,3).map((at,index)=>{
  const following=lines.slice(at+1,dates[index+1]??lines.length);
  const counts=[];
  for(const token of following){
   if(NUMBER.test(token)||/^(?:--|—|–|N\/A)$/iu.test(token))counts.push(token);
   else if(counts.length || !/^[\s:：]*$/u.test(token))break;
   if(counts.length===2)break;
  }
  return counts.length===2?counts[0]:null;
 });
}
function scan(doc,{exclude}={}){const Q=g.BDC_QUALIFICATION,blocks={},raw={};for(const kind of Object.keys(TITLES)){const b=locate(doc,kind,exclude),ts=tokens(b.root,exclude);blocks[kind]={heading:b.heading,root:b.root,found:!!b.heading,raw:ts.join(' ').slice(0,1000),period:ts.map(t=>Q.sanitize({periods:{sales:t}}).periods.sales).find(Boolean)||''};raw[kind]=kind==='videos'?videos(b.root,exclude):kind==='videoStats' && b.root?.querySelector('[role="switch"][aria-checked="true"],input[type="checkbox"]:checked')?'':metric(b.root,kind,exclude);}
 return{values:Q.sanitize({topVideoViews:rankedViews(blocks.videos.root,raw.videos,exclude),profileAverageViews:raw.videoStats,unitsSold:raw.sales,fulfillmentRate:raw.cooperation,videoViews:raw.videos,periods:{sales:blocks.sales.period,cooperation:blocks.cooperation.period,videos:blocks.videos.period},readerVersion:157}),raw,blocks};}
async function collect(doc,{exclude,deadline=Date.now()+14000,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms)),progress=async()=>{},diagnostic=()=>{},alive=()=>true}={}){
 const start=now();let last,values=g.BDC_QUALIFICATION.sanitize({readerVersion:157});const update=()=>{last=scan(doc,{exclude});values=g.BDC_QUALIFICATION.sanitize({profileAverageViews:last.values.profileAverageViews??values.profileAverageViews,unitsSold:last.values.unitsSold??values.unitsSold,fulfillmentRate:last.values.fulfillmentRate??values.fulfillmentRate,topVideoViews:last.values.topVideoViews.length?last.values.topVideoViews:values.topVideoViews,videoViews:last.values.videoViews.length?last.values.videoViews:values.videoViews,periods:{sales:last.values.periods.sales||values.periods.sales,cooperation:last.values.periods.cooperation||values.periods.cooperation,videos:last.values.periods.videos||values.periods.videos},readerVersion:157});diagnostic(last);return last;};
 await progress('等待页面主体',values);
 const bodyEnd=Math.min(deadline,now()+3000);while(alive()&&now()<bodyEnd){const s=update();if(doc.readyState!=='loading'&&doc.body&&(Object.values(s.blocks).some(b=>b.found)||text(doc.body).length>100))break;await sleep(200);}
 const entries=Object.entries({sales:'销量',cooperation:'合作指标',videos:'电商视频',videoStats:'视频数据'});
 const present=(v,k)=>k==='videoStats'?v.profileAverageViews!==null || (v.unitsSold!==null && v.unitsSold<300) || (v.fulfillmentRate!==null && v.fulfillmentRate<80) || (v.topVideoViews.length===3 && v.topVideoViews.every(x=>x!==null && x>1000)):k==='sales'?v.unitsSold!==null:k==='cooperation'?v.fulfillmentRate!==null:v.videoViews.length>0;
 let pass=0;
 while(alive()&&now()<deadline){
  pass++;
  for(const[kind,name]of entries){
   if(!alive()||now()>=deadline)break;
   if((pass>1 || kind==='videoStats') && present(values,kind))continue;
   await progress('滚动加载'+name,values);
   let lastRoot=null,lastSignature='',stableAt=now();const end=Math.min(deadline,now()+3000);
   while(alive()&&now()<end){
    const s=update(),b=s.blocks[kind];
    if(b.root&&b.root!==lastRoot){b.root.scrollIntoView({block:'center',behavior:'auto'});lastRoot=b.root;}
    const signature=JSON.stringify(s.raw[kind]);if(signature!==lastSignature){lastSignature=signature;stableAt=now();}
    if(present(s.values,kind)&&lastRoot&&now()-stableAt>=400)break;
    await sleep(200);
   }
   update();await progress('解析字段',values);
  }
  if(entries.every(([k])=>present(values,k)))break;
  await sleep(200);
 }
 return{values,blocks:last?.blocks||{},elapsedMs:now()-start,complete:values.unitsSold!==null&&values.fulfillmentRate!==null&&values.videoViews.length>0};}
g.BDC_QUAL_DOM={TITLES,locate,tokens,metric,videos,scan,collect};if(typeof module!=='undefined')module.exports=g.BDC_QUAL_DOM;
})(globalThis);
