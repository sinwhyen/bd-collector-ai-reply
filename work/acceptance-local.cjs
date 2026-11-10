const assert=require('assert');require('./library-update/reply-lib.js');
const cases={TH:[['มีสีไหนเหลือ',83],['ลิงก์เสีย',84],['ไอเดียสถานที่ถ่าย',86]],PH:[['anong kulay ang natitira',70],['sira ang link',71],['saan mag-shoot',73]],MY:[['warna apa yang tinggal',66],['pautan rosak',67],['lokasi penggambaran',69]]};
for(const [shop,examples]of Object.entries(cases))for(const [text,id]of examples){const res=BDC_REPLY.suggest([{sender:'creator',text}],3,shop);assert.equal(res.items[0]?.id,id,shop+' '+text);}
console.log('9条当地语言验收通过');
