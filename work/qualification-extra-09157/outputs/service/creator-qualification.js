(function(g){'use strict';
const DEFAULTS=Object.freeze({minUnits:500,minRate:60,minViews:1000,videoMode:'max',cacheDays:7});
function number(value){if(typeof value==='number')return Number.isFinite(value)&&value>=0?value:null;const s=String(value??'').normalize('NFKC').replace(/[,\s]/g,'');const m=s.match(/^(\d+(?:\.\d+)?)(万|千|亿|[kmb])?[%+]?\+?$/i);if(!m)return null;const n=Number(m[1])*({'万':1e4,'千':1e3,'亿':1e8,k:1e3,m:1e6,b:1e9}[String(m[2]||'').toLowerCase()]||1);return Number.isFinite(n)?n:null;}
function settings(v={}){const out={...DEFAULTS};for(const k of ['minUnits','minRate','minViews','cacheDays'])if(Number.isFinite(v[k])&&v[k]>=0)out[k]=v[k];if(['max','average','min'].includes(v.videoMode))out.videoMode=v.videoMode;return out;}
function sanitize(v={}){const n=k=>number(v[k]),views=Array.isArray(v.videoViews)?v.videoViews.map(number).filter(x=>x!==null):[];const ranked=Array.isArray(v.topVideoViews)?v.topVideoViews:v.videoViews;return{topVideoViews:Array.isArray(ranked)?ranked.slice(0,3).map(number):[],profileAverageViews:n('profileAverageViews'),unitsSold:n('unitsSold'),fulfillmentRate:n('fulfillmentRate'),videoViews:views,periods:{sales:period(v.periods?.sales),cooperation:period(v.periods?.cooperation),videos:period(v.periods?.videos)},queriedAt:Number.isFinite(v.queriedAt)?v.queriedAt:Date.now(),method:['background_tab','minimized_window','api'].includes(v.method)?v.method:'legacy_detail',incomplete:v.incomplete===true,readerVersion:[58,103,157].includes(v.readerVersion)?v.readerVersion:0};}
function period(s){s=String(s||'').trim();return s.length<=160&&/^\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日\s*[-–—~至]\s*\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日(?:\s*\(GMT[+-]\d+(?::\d+)?\))?$/.test(s)||s.length<=100&&/^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}).{1,8}(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})(?:\s*\(GMT[+-]\d+(?::\d+)?\))?$/.test(s)?s:'';}
function evaluate(raw,cfg={}){const data=sanitize(raw),c=settings(cfg),v=data.videoViews,value=v.length?(c.videoMode==='max'?Math.max(...v):c.videoMode==='min'?Math.min(...v):v.reduce((a,b)=>a+b,0)/v.length):null,label=c.videoMode==='max'?'电商视频最高播放':c.videoMode==='min'?'电商视频最低播放':'电商视频平均播放',fmt=x=>Number.isInteger(x)?String(x):Number(x.toFixed(2)).toString(),failed=[],missing=[];
 const salesOnly=data.fulfillmentRate===null && data.unitsSold!==null && data.unitsSold>=c.minUnits;
 for(const [x,min,name,text]of [[data.unitsSold,c.minUnits,'成交件数','成交'],[data.fulfillmentRate,c.minRate,'履约率','履约率'],[value,c.minViews,'电商视频播放量',label]]){if(salesOnly && name!=='成交件数')continue;if(x===null)missing.push(name);else if(x<min)failed.push(text+' '+fmt(x)+(name==='成交件数'?' 件':name==='履约率'?'%':'')+'（要求 ≥'+min+(name==='履约率'?'%':'')+'）');}
 const original=failed.length?'fail':missing.length?'manual':'pass';
 const ranked=data.topVideoViews;
 const allThree=ranked.length===3 && ranked.every(x=>x!==null && x>1000);
 const averagePass=data.profileAverageViews!==null && data.profileAverageViews>100;
 const strongSales=data.unitsSold!==null && data.unitsSold>=300 && data.fulfillmentRate!==null && data.fulfillmentRate>=80;
 const extraPass=strongSales && (averagePass || allThree);
 let status=original;
 let text;
 if(original==='pass'){
  text=salesOnly?'条件符合（履约率未提供，按成交件数达标判定）':'条件符合';
 }else if(extraPass){
  status='pass';
  text='条件符合（新增条款：成交 ≥300 件、履约率 ≥80%，'+(averagePass?'平均视频播放量 >100':'前三条电商视频播放量均 >1000')+'）';
 }else{
  text=failed.length?'条件不符：'+failed.join('；')+(missing.length?'；缺少'+missing.join('、'):''):'人工判断：缺少'+missing.join('、');
 }
 return{...data,videoMode:c.videoMode,videoValue:value,videoMax:v.length?Math.max(...v):null,videoAverage:v.length?v.reduce((a,b)=>a+b,0)/v.length:null,status,text,originalStatus:original,missing:extraPass?[]:missing,failed:extraPass?[]:failed,label,thresholds:{unitsSold:c.minUnits,fulfillmentRate:c.minRate,videoViews:c.minViews}};}
function key(shopId,name){return String(shopId||'').trim()+'|'+String(name||'').normalize('NFKC').trim().replace(/^@/,'').toLowerCase();}
// 读到几项数据：成交件数、履约率、电商视频播放量
function dataCount(v){return v?[number(v.unitsSold)!==null,number(v.fulfillmentRate)!==null,(v.videoViews||[]).some(x=>number(x)!==null)].filter(Boolean).length:0;}
function hasData(v){return dataCount(v)>0;}
// 0.9.61：一项都没读到（失败 / 超时）不算缓存；有缺项的 24 小时后重查；三项齐全按 cacheDays（默认 7 天）
function fresh(v,now=Date.now(),cfg={}){const n=dataCount(v);if(!n||!Number.isFinite(v.queriedAt)||now<v.queriedAt)return false;if(n<3&&![103,157].includes(v.readerVersion))return false;if(v.readerVersion!==157 && number(v.unitsSold)>=300 && number(v.fulfillmentRate)>=80 && evaluate(v,cfg).originalStatus!=='pass')return false;
 const full=settings(cfg).cacheDays*86400000,ttl=n<3||v.incomplete===true?Math.min(full,86400000):full;return now-v.queriedAt<ttl;}
function age(at,now=Date.now()){const m=Math.max(0,Math.floor((now-at)/60000));return m<1?'刚刚查询':m<60?m+' 分钟前查询':m<1440?Math.floor(m/60)+' 小时前查询':Math.floor(m/1440)+' 天前查询';}
function payload(v,cfg={}){if(!v)return null;const d=evaluate(v,cfg);return{profileAverageViews:d.profileAverageViews,topVideoViews:d.topVideoViews,thresholds:d.thresholds,...(d.fulfillmentRate===null && d.thresholds.unitsSold!==DEFAULTS.minUnits?{minUnitsWhenRateMissing:d.thresholds.unitsSold}:{}),unitsSold:d.unitsSold,fulfillmentRate:d.fulfillmentRate,videoMax:d.videoMax,videoAverage:d.videoAverage,videoValue:d.videoValue,videoMode:d.videoMode,result:d.status,queriedAt:d.queriedAt};}
function view(root,model,onRefresh){let box=root.querySelector('.bdQualification');if(!box){box=document.createElement('details');box.className='bdQualification';box.style.cssText='font-size:12px;max-width:100%;';const summary=document.createElement('summary'),body=document.createElement('div'),refresh=document.createElement('button');body.className='bdQualificationBody';body.style.whiteSpace='pre-line';refresh.textContent='刷新';refresh.className='bdQualificationRefresh';refresh.type='button';box.append(summary,body,refresh);root.append(box);}const sig=JSON.stringify(model);if(box._bdQualSig===sig)return box;box._bdQualSig=sig;box.querySelector('summary').textContent=model.text;box.querySelector('summary').style.color={pass:'#188038',fail:'#b42318',manual:'#9a6700',loading:'#777',idle:'#777'}[model.status]||'#777';box.querySelector('.bdQualificationBody').textContent=model.detail||'';const b=box.querySelector('button');b.disabled=false;b.title=model.busy?'正在查询，稍后再点':'';b.onclick=onRefresh;return box;}
g.BDC_QUALIFICATION={DEFAULTS,number,settings,sanitize,evaluate,key,fresh,hasData,dataCount,age,payload,view};if(typeof module!=='undefined')module.exports=g.BDC_QUALIFICATION;
})(globalThis);
