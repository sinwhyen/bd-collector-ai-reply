from pathlib import Path
import shutil,json
b=Path('outputs');p=b/'bd-collector-step1-0.9.39';s=b/'BD监控-0.9.39'
shutil.copytree(b/'bd-collector-step1-0.9.38',p)
shutil.copytree(b/'BD监控-0.9.38',s,ignore=shutil.ignore_patterns('updates','node_modules','.env','ai-log.json','ai-events.json','ai-quota.json'))
(s/'updates').mkdir()
m=json.loads((p/'manifest.json').read_text());m['version']='0.9.39';(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'ai-privacy.js';t=f.read_text();t=t.replace("shopCode:String(value.shopCode||'').slice(0,20),", "shopCode:String(value.shopCode||'').slice(0,20),shopId:/^\\d{1,30}$/.test(String(value.shopId||''))?String(value.shopId):'',shopRegion:/^(TH|PH|MY)$/.test(String(value.shopRegion||'').toUpperCase())?String(value.shopRegion).toUpperCase():'',");f.write_text(t);(s/'ai-privacy.js').write_text(t)
f=p/'content.js';t=f.read_text();t=t.replace("const shop=readShop();return {shopCode:replyShop(),shop:shop.name||'',category:", "const shop=readShop(),url=new URL(location.href);return {shopCode:replyShop(),shopId:url.searchParams.get('shop_id')||'',shopRegion:url.searchParams.get('shop_region')||'',shop:shop.name||'',category:")
t=t.replace("aiView.error||(!config.monitorUrl?'AI 暂不可用':'')", "aiView.error||(!config.monitorUrl?'AI 暂不可用：未设置监控地址':'')")
t=t.replace("throw Error(result?.reason||'AI 暂不可用');", "throw Error(aiFailureText(result));")
t=t.replace("error:e.message==='今日 AI 次数已用完'?e.message:'AI 暂不可用'", "error:e.message||'AI 暂不可用'")
insert="""  function aiFailureText(result){
    const reasons={AI_SHOP_UNKNOWN:'AI 未启用：当前店铺身份未匹配，请核对店铺名称或ID',AI_SHOP_REGION:'AI 未启用：店铺与国家不一致',AI_SHOP_CATEGORY:'AI 未启用：店铺类目不一致',AI_NO_KEY:'AI 暂不可用：服务器未配置 Key',AI_AUTH:'AI 暂不可用：API Key 无效',AI_PERMISSION:'AI 暂不可用：API 权限或地区受限',AI_BILLING:'AI 暂不可用：请检查 API 余额',AI_MODEL:'AI 暂不可用：当前账号无法使用配置的模型',AI_RATE:'AI 暂不可用：API 限流，请稍后重试',AI_TIMEOUT:'AI 暂不可用：请求超过8秒',AI_SCHEMA:'AI 暂不可用：返回内容未通过格式或安全校验',AI_HTTP:'AI 暂不可用：服务器请求失败',AI_NETWORK:'AI 暂不可用：服务器或 API 网络连接失败'};
    if(result?.reason==='今日 AI 次数已用完')return result.reason;
    if(result?.reason==='该店没有已核实的专属AI话术库')return reasons.AI_SHOP_UNKNOWN;
    return reasons[result?.code]||'AI 暂不可用';
  }
"""
t=t.replace("  async function askAI(purpose='reply'){",insert+"  async function askAI(purpose='reply'){");f.write_text(t)
f=p/'ai-background.js';t=f.read_text().replace("if(!result.ok)throw Error('HTTP');", "if(!result.ok)return {ok:false,replies:[],code:result.status===401?'AI_AUTH':'AI_HTTP',reason:'AI 暂不可用'};")
t=t.replace("reason:'AI 暂不可用'}));return true;", "code:'AI_NETWORK',reason:'AI 暂不可用'}));return true;")
f.write_text(t)
c=json.loads((s/'ai-config.json').read_text());c['shops']['TH']['shopIds']=['7495488156553611341']
for k,v in c['shops'].items():v['region']=k;v.setdefault('shopIds',[])
(s/'ai-config.json').write_text(json.dumps(c,ensure_ascii=False,indent=2)+'\n')
f=s/'ai-server.js';t=f.read_text()
t=t.replace("const unavailable=async reason=>", "const unavailable=async (reason,code)=>")
t=t.replace("row.error=reason;await append(row);return {ok:false,replies:[],reason};", "row.error=reason;row.errorCode=code||'';await append(row);return {ok:false,replies:[],reason,code};")
old="const shop=cfg.shops[code];const same=s=>String(s).replace(/\\s+/g,'').toLowerCase();if(!shop||!shop.names.some(n=>same(n)===same(body.shop))||shop.category!==body.category)return unavailable('该店没有已核实的专属AI话术库');row.shop=shop.names[0];"
new="""const shop=cfg.shops[code];
  const same=value=>String(value||'').normalize('NFKC').replace(/[\\u200b-\\u200f\\ufeff]/g,'').replace(/\\s+/g,'').toLowerCase();
  const id=String(body.shopId||''),region=String(body.shopRegion||'').toUpperCase();
  const idOwner=id?Object.entries(cfg.shops).find(([,s])=>(s.shopIds||[]).includes(id)):null;
  const nameMatch=shop?.names.some(n=>same(n)===same(body.shop));
  if(!shop||(idOwner&&idOwner[0]!==code)||(!nameMatch&&idOwner?.[0]!==code))return unavailable('该店没有已核实的专属AI话术库','AI_SHOP_UNKNOWN');
  if(region&&region!==(shop.region||code))return unavailable('店铺与国家不一致','AI_SHOP_REGION');
  if(shop.category!==body.category)return unavailable('店铺类目不一致','AI_SHOP_CATEGORY');
  row.shop=shop.names[0];row.shopMatchedBy=idOwner?.[0]===code?'shop_id':'name';"""
assert old in t;t=t.replace(old,new)
t=t.replace("return unavailable('AI 暂不可用');", "return unavailable('AI 暂不可用','AI_NO_KEY');",1)
t=t.replace("let usage={};", "let usage={},responseReceived=false;")
t=t.replace("usage=response.usage||{};", "responseReceived=true;usage=response.usage||{};")
old="}catch(e){return unavailable(e?.name==='AbortError'||e?.message==='timeout'?'AI 请求超时':'AI 暂不可用');}"
new="""}catch(e){
   const timeout=e?.name==='AbortError'||e?.message==='timeout'||e?.name==='APIConnectionTimeoutError';
   const status=Number(e?.status),code=timeout?'AI_TIMEOUT':status===401?'AI_AUTH':status===402?'AI_BILLING':status===403?'AI_PERMISSION':status===404?'AI_MODEL':status===429?'AI_RATE':responseReceived?'AI_SCHEMA':'AI_NETWORK';
   return unavailable(timeout?'AI 请求超时':'AI 暂不可用',code);
  }"""
assert old in t;t=t.replace(old,new);f.write_text(t)
print('Created 0.9.39 plugin/server; original unchanged; known TH ID taken from user-confirmed IM URL in chat history.')
