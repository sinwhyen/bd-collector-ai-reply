from pathlib import Path
import shutil,json
base=Path('outputs/bd-collector-step1-0.9.39');p=Path('outputs/bd-collector-step1-0.9.40');shutil.copytree(base,p)
m=json.loads((p/'manifest.json').read_text());m['version']='0.9.40';(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
shutil.copy2('outputs/泰国泳衣话术库_FThailand_2026-11-01/工具/reply-lib.js',p/'reply-lib.js')
f=p/'content.js';s=f.read_text();a=s.index('  function replyShop()');z=s.index('\n  // 读改写 replyLog',a)
s=s[:a]+'''  function replyShopChoiceKey(){
    const u=new URL(location.href),shop=readShop();
    return u.searchParams.get('shop_id')?'id:'+u.searchParams.get('shop_id'):'page:'+u.origin+u.pathname+':'+(shop.country||config.region||'')+':'+(shop.name||'');
  }
  function replyShop(){
    const R=globalThis.BDC_REPLY,choice=config.replyShopChoices?.[replyShopChoiceKey()];
    if(choice&&R?.SHOPS?.[choice])return choice;
    const shop=readShop();return R?.shopFor(shop.country||'',config.region||guessRegion(),shop.name||'')||null;
  }
  function ensureReplyShopChooser(){
    if(!ui?.replyBox||!globalThis.BDC_REPLY)return;
    let select=ui.replyBox.querySelector('.rpShop');
    if(!select){
      const row=document.createElement('label');row.className='rpLanguageRow rpShopRow';row.textContent='话术店铺：';
      select=document.createElement('select');select.className='rpShop';const automatic=document.createElement('option');automatic.value='';automatic.textContent='自动识别店铺';select.append(automatic);
      for(const [code,shop]of Object.entries(BDC_REPLY.SHOPS)){const opt=document.createElement('option');opt.value=code;opt.textContent=shop.label||shop.name||code;select.append(opt);}
      select.onchange=async()=>{const choices={...(config.replyShopChoices||{})},key=replyShopChoiceKey();if(select.value)choices[key]=select.value;else delete choices[key];config.replyShopChoices=choices;rp=null;rpView=null;aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};await saveConfig();void scan();};
      row.append(select);const hint=document.createElement('small');hint.className='rpShopHint';ui.replyBox.prepend(hint);ui.replyBox.prepend(row);
    }
    const choice=config.replyShopChoices?.[replyShopChoiceKey()]||'',actual=readShop(),code=replyShop();select.value=choice;
    select.disabled=!!(runState.batchRunning||runState.singleRunning||runState.inviteRunning);
    const hint=ui.replyBox.querySelector('.rpShopHint');hint.textContent=choice?'已手动指定本店话术库：'+(BDC_REPLY.SHOPS[code]?.label||code):code?'已识别：'+(BDC_REPLY.SHOPS[code]?.label||code):'未识别店铺（'+(actual.name||'未读到店名')+'），请手动选择；不会仅按国家套用话术库。';
  }
''' + s[z:]
s=s.replace("if (!shop) { rp = null; return renderReply('这个店还没有话术库'); }", "if (!shop) { rp = null; return renderReply('请先选择对应店铺的话术库'); }")
s=s.replace("ensureReplyModule();diagnoseReply(msg);", "ensureReplyModule();ensureReplyShopChooser();diagnoseReply(msg);")
s=s.replace("${({ TH: '泰国', PH: '菲律宾', MY: '马来西亚' }[rp.shop] || rp.shop)}店话术库", "${globalThis.BDC_REPLY?.SHOPS?.[rp.shop]?.label||rp.shop}话术库")
s=s.replace("category:/swim|bikini|泳衣/i.test(shop.name||'')?'泳衣':'箱包'", "category:globalThis.BDC_REPLY?.SHOPS?.[replyShop()]?.category||(/swim|bikini|泳衣/i.test(shop.name||'')?'泳衣':'箱包')")
s=s.replace("const consoleState=()=>({...getBatchState(),shop:taskShop(),", "const consoleState=()=>({...getBatchState(),replyLibrary:replyShop(),shop:taskShop(),")
f.write_text(s)
f=p/'popup.js';s=f.read_text().replace("(/^(TH|PH|MY)$/.test(e.shop || '') ? e.shop : 'TH')", "(Object.hasOwn(globalThis.BDC_REPLY?.SHOPS||{},e.shop||'') ? e.shop : 'TH')").replace("(/^(TH|PH|MY)$/.test(e.shop || '') ? e.shopName || '' : e.shop || '')", "(Object.hasOwn(globalThis.BDC_REPLY?.SHOPS||{},e.shop||'') ? e.shopName || '' : e.shop || '')")
s=s.replace("({ TH: '泰国', PH: '菲律宾', MY: '马来西亚' }[lib] || lib)","(globalThis.BDC_REPLY?.SHOPS?.[lib]?.label || lib)");f.write_text(s)
f=p/'sidepanel.js';s=f.read_text().replace("const code=String(state?.shop?.region||'').toUpperCase();", "const code=state?.replyLibrary||globalThis.BDC_REPLY?.shopFor('',state?.shop?.region||'',state?.shop?.shopName||'');");f.write_text(s)
print('created',p)
