(function(root){
  'use strict';
  const copy={
    en:['Thank you so much for your trust! I’ll walk you through how to place your order using the coupon.',
      'Please add the three items with the lowest shipping fees from these options to your cart. Send us a screenshot so we can confirm the total. Please do not place your order yet.',
      'Please send me a screenshot like the example below.',
      'Friendly reminder: please wait for us to confirm all the details before placing your order. Orders placed without our prior confirmation will not be reimbursed under this sample program.'],
    TH:['ขอบคุณมากที่ไว้วางใจเรานะคะ ต่อไปเราจะแนะนำวิธีสั่งซื้อโดยใช้คูปองค่ะ','กรุณาเลือกสินค้า 3 ชิ้นที่มีค่าจัดส่งต่ำที่สุดจากรายการนี้ ใส่ตะกร้าแล้วส่งภาพหน้าจอให้เราตรวจสอบยอดรวม กรุณาอย่าเพิ่งสั่งซื้อนะคะ','กรุณาส่งภาพหน้าจอแบบในตัวอย่างด้านล่างค่ะ','ขอแจ้งให้ทราบว่า กรุณารอให้เรายืนยันรายละเอียดทั้งหมดก่อนสั่งซื้อ คำสั่งซื้อที่ทำก่อนเราให้การยืนยันจะไม่ได้รับเงินคืนตามโครงการสินค้าตัวอย่างนี้ค่ะ'],
    VN:['Cảm ơn bạn đã tin tưởng! Mình sẽ hướng dẫn bạn cách đặt hàng bằng mã giảm giá.','Bạn hãy thêm ba sản phẩm có phí vận chuyển thấp nhất trong các lựa chọn này vào giỏ hàng rồi gửi ảnh chụp màn hình để mình kiểm tra tổng tiền. Bạn khoan đặt hàng nhé.','Bạn gửi cho mình ảnh chụp màn hình như hình mẫu bên dưới nhé.','Lưu ý: vui lòng đợi bên mình xác nhận tất cả thông tin trước khi đặt hàng. Đơn đặt trước khi có xác nhận sẽ không được hoàn tiền theo chương trình mua mẫu này.'],
    MY:['Terima kasih atas kepercayaan anda! Saya akan tunjukkan cara membuat pesanan menggunakan baucar.','Sila masukkan tiga produk dengan caj penghantaran terendah daripada pilihan ini ke dalam troli. Hantarkan tangkap layar supaya kami dapat menyemak jumlahnya. Jangan buat pesanan dahulu.','Sila hantarkan tangkap layar seperti contoh di bawah.','Peringatan: sila tunggu pengesahan kami tentang semua butiran sebelum membuat pesanan. Pesanan yang dibuat tanpa pengesahan awal kami tidak akan dibayar balik di bawah program sampel ini.']
  };
  function productId(input){
    const value=String(input||'').trim();
    if(/^\d{15,20}$/.test(value))return value;
    let u;try{u=new URL(value);}catch{return '';}
    if(u.protocol!=='https:' || !/(^|\.)(tiktok\.com|tiktokshop\.com|tiktokshopglobalselling\.com|tiktokglobalshop\.com)$/.test(u.hostname))return '';
    const id=u.pathname.match(/\/(?:product|products|view\/product)\/(\d{15,20})(?:\/|$)/)?.[1] || u.pathname.match(/\/pdp\/(?:[^/]+\/)?(\d{15,20})(?:\/|$)/)?.[1] || u.searchParams.get('product_id');
    return /^\d{15,20}$/.test(id||'')?id:'';
  }
  function plan(cfg,lang){
    const ids=(cfg?.links||[]).map(productId);
    if(ids.length!==3 || ids.some(x=>!x) || new Set(ids).size!==3)throw Error('请为当前店铺保存三个不同的完整商品链接或商品 ID。短链接请先展开。');
    if((!cfg.image?.dataUrl && cfg.image?.asset!=='cart') || !cfg.version)throw Error('请为当前店铺上传并保存购物车示例截图。');
    const lines=copy[lang];if(!lines)throw Error('无法确定店铺发送语言。');
    const text=value=>({type:'text',text:value});
    return [text(lines[0]),...ids.map(id=>({type:'product',id})),...lines.slice(1).map(text),{type:'image',name:cfg.image.name}];
  }
  // Claim each position before an external send. An interrupted or ambiguous send
  // remains claimed until a person verifies the chat. Never assume it failed.
  function advance(old,op){
    const state=old||{next:0,version:op.version,claim:null};
    if(state.version!==op.version || state.next!==op.index || state.next>=8)throw Error('指引配置或发送进度已变化，请查看会话记录。');
    if(op.action==='begin' && !state.claim)return {...state,claim:op.nonce};
    if(op.action==='confirm' && state.claim && state.claim===op.nonce)return {...state,next:state.next+1,claim:null};
    throw Error('该步正在发送或发送结果待人工核对，请勿重复发送。');
  }
  const api={plan,productId,advance,configKey:scope=>'bdSelectionConfig:'+scope,runKey:view=>'bdSelectionRun:'+view.scopeToken+':'+view.round};
  root.BDC_SELECTION=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
