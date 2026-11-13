(function(g){
  'use strict';
  const clean=v=>String(v||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/g,' ').trim();
  function region(v){
    const t=clean(v).toLowerCase();
    for(const [code,re] of Object.entries({th:/^(th|泰国|thailand)$/,ph:/^(ph|菲律宾|philippines)$/,my:/^(my|马来西亚|malaysia)$/,vn:/^(vn|越南|vietnam|viet nam)$/,id:/^(id|印尼|印度尼西亚|indonesia)$/,sg:/^(sg|新加坡|singapore)$/}))if(re.test(t))return code;
    return t;
  }
  function identity(raw={}){
    const shopId=clean(raw.shopId),shopName=clean(raw.shopName),r=region(raw.region||raw.country),name=shopName.toLowerCase();
    if(!shopId&&!name)return null;
    return {shopId,shopName,region:r,key:shopId?'id:'+shopId:'name:'+r+':'+name};
  }
  function fromUrl(url,raw={}){
    let id='',r='';try{const u=new URL(url);id=u.searchParams.get('shop_id')||'';r=u.searchParams.get('shop_region')||'';}catch{}
    return identity({...raw,shopId:id||raw.shopId,region:r||raw.region});
  }
  function same(a,b){
    if(!a||!b)return false;
    if(a.shopId&&b.shopId)return a.shopId===b.shopId;
    return !!a.shopName&&!!b.shopName&&clean(a.shopName).toLowerCase()===clean(b.shopName).toLowerCase()&&(!a.region||!b.region||a.region===b.region);
  }
  g.BDC_TASK_SCOPE={identity,fromUrl,same};
})(globalThis);
