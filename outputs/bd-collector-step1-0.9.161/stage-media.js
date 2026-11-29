(function(root){
  'use strict';
  const guides={
    couponTotal:{label:'券后金额截图提醒',text:'Please apply the coupon in your cart, then send a screenshot showing all three items, the discount, shipping and the final total. Please wait for us to confirm the amount before placing the order.',textOnly:true},
    coupon:{label:'商品页领券',text:'Please open one of the three product links and tap Chat at the bottom left, as shown below. Ask customer service for the coupon and let me know once you have messaged them. After applying it, please send your cart screenshot showing the discount, shipping fee and final total. Please wait for us to confirm before paying.'},
    refund:{label:'退款案例',text:'I understand why you want to check before paying. Here is feedback from a creator who received a sample reimbursement. We can go over the requirements for your own order before you decide.'},
    commission:{label:'佣金活动案例',text:'Here is a previous creator’s confirmation that their campaign commission was paid. I can explain how this month’s registration and commission are calculated for your videos.'},
    order:{label:'订单截图示例',text:'Please send the order details showing the order number and total paid, like the example below. You can cover your address and other personal details.'},
    review:{label:'评价截图示例',text:'Here is an example of the My Reviews screen. Please send a screenshot showing your own product reviews. You can cover any personal details.'}
  };
  function matches(info){
    return info?.shopCode==='PH' && (!info.shopRegion || info.shopRegion.toUpperCase()==='PH') &&
      (info.shopId ? info.shopId==='8647201452420596813' : /^(bao\s*daren\s*ph|包达伦\s*ph|宝达伦\s*ph)$/i.test((info.shop||'').trim()));
  }
  function recommend(view,decision,rows){
    if(!view || view.shop!=='PH' || decision.humanReview?.required || decision.code==='reject_qualification' || decision.qualification?.status==='fail')return null;
    const live=rows.filter(m=>m.sender==='bd'||m.sender==='creator');
    if(live.at(-1)?.sender!=='creator')return null;
    const recent=live.slice(live.findLastIndex(m=>m.sender==='bd')+1);
    const t=recent.map(m=>m.text||'').join(' ').toLowerCase();
    const image=recent.some(m=>m.hasImage||m.images?.length||/^\[(?:图片|image|图片\/媒体)\]$/i.test(m.text));
    const doubt=/real\b|legit|guarantee|scam|proof|(?:can i|how (?:can|do) i|can.t|don.t) trust|worried|afraid|(?:are you|make|be) sure|really|what if|won.t|don.t|will i (?:really )?(?:get|receive)|totoo|sigurado|baka|hindi.*(?:bayad|balik)|担心|不放心|怀疑|真的|真假|不退|怕|靠谱吗|凭证/iu;
    const scene=decision.sceneV3||{};
    if(['REFUND_STATUS_UNKNOWN','REFUND_REVIEW','E01'].includes(scene.key))return null;
    if(scene.key!=='H03' && doubt.test(t) && /commission|komisyon|佣金/iu.test(t))return 'commission';
    if(doubt.test(t) && /refund|reimburs|money back|balik.*(?:pera|bayad)|退款|返款|不退|不返/iu.test(t) &&
      ['negotiating','agreed','picking','cart','coupon','price_review','price_confirmed'].includes(view.stage))return 'refund';
    if(view.stage==='coupon' && !image && /(?:got|received|claimed|applied|nakuha|natanggap).{0,22}(?:coupon|voucher)|(?:已领|领到|收到|用好).{0,5}券/iu.test(t) &&
      !/not|haven.t|didn.t|wala|hindi|没|还未|[?？]/iu.test(t))return 'couponTotal';
    if(view.stage==='cart' && !/(?:already (?:paid|ordered)|order number|i paid|已下单|已付款|订单号|换款|其他款|four items|四件)/iu.test(t) && (image||/my cart|cart screenshot|购物车|加购/i.test(t)))return 'coupon';
    if(view.stage==='paid_reported' && !image && !scene.orderScreenshotProvided &&
      (scene.key==='C03'||/order.{0,18}(screenshot|example)|which screenshot|订单.{0,9}(截图|示例)/i.test(t)))return 'order';
    if(['delivered','videos_reported'].includes(view.stage) && !image &&
      /(?:how|what|where|which|example|sample|screenshot|paano|怎么|哪|示例|截图)/iu.test(t) &&
      /review|feedback|评价/iu.test(t))return 'review';
    return null;
  }
  function assetFor(kind,view){
    return ['refund','commission'].includes(kind)?kind+(1+(parseInt(view.scopeToken.slice(0,7),16)+view.round)%3):kind;
  }
  function key(view,kind){return 'bdStageMedia:'+view.scopeToken+':'+view.round+':'+kind;}
  const hints={
    "negotiating": "讲清合作方式，等待明确同意。",
    "agreed": "依原进度发送感谢说明、三张商品卡、加购与金额说明、截图请求、未经确认下单的退款提醒，最后发送本店加购示例。示例图里的两件商品只用于演示画面，本轮选三件。",
    "picking": "换款先要喜欢的款式图并核库存；多于三件请选定三件，等更新后的购物车截图。",
    "cart": "说明从商品页左下角 Chat 联系客服索券，发商品页面领券图。让达人联系后告知，领券后回购物车应用优惠，提交付款前的金额截图。",
    "coupon": "联系过客服则等发券；已收到券则请回购物车，显示折扣、运费与最终金额。专用券后购物车原图待补，目前用文字引导。",
    "price_review": "BD 核对三件商品、运费、优惠和本单金额，有差异时说明需补的资料。",
    "price_confirmed": "告诉达人已核准的金额，可以下单。",
    "paid_reported": "先核对订单与支付状态；需要示范订单截图时发送本店订单图，付款已确认后收集缺少的返款资料。达人已发齐则直接确认收到。",
    "materials": "说明收货后每款各拍一条并挂对应商品链接，三款共三条。后续可继续拍摄赚佣金。沿用本店约定的核验和24小时返款条件。",
    "delivered": "发评价截图示例，只补缺失记录。"
};
  const api={hints,guides,matches,recommend,assetFor,key};
  root.BDC_STAGE_MEDIA=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
