const assert=require('assert');require('../outputs/bd-collector-step1-0.9.14/reply-lib.js');const R=BDC_REPLY;
const cases=[['MY','Ada sampel percuma tak?',21],['MY','kena bayar dulu ke?',22],['PH','Wla po kayong available for free samples?',19],['PH','pwede po ba COD?',23],['TH','ต้องจ่ายเงินก่อนไหมคะ',21]];
for(const [shop,text,id]of cases)assert.equal(R.suggest([{sender:'creator',text}],3,shop).items[0]?.id,id,text);
const bd='Syg, sila pilih 3 item drpd produk ni masuk cart…';assert.equal(R.suggest([{sender:'bd',text:bd},{sender:'creator',text:'[图片]'}],3,'MY').items[0]?.id,34);
const texts={TH:['มีสีไหนเหลือ','ลิงก์เสีย','ขอตัวอย่างซ้ำ','ไอเดียสถานที่ถ่าย'],PH:['anong kulay ang natitira','sira ang link','paulit-ulit na sample','saan mag-shoot'],MY:['warna apa yang tinggal','pautan rosak','mohon sampel berulang','lokasi penggambaran']};
for(const [shop,list]of Object.entries(texts)){const old={TH:82,PH:69,MY:65}[shop];assert.equal(R.SHOPS[shop].ENTRIES.length,old+4);for(let i=0;i<4;i++)assert.equal(R.suggest([{sender:'creator',text:list[i]}],3,shop).items[0]?.id,old+i+1,shop+list[i]);}
assert.equal(R.shopFor('马来西亚',''),'MY');assert.equal(R.shopFor('越南',''),null);console.log('20条推荐与国家识别验收、3店条数检查通过');
