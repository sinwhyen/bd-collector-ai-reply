import fs from 'node:fs/promises';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
const D=JSON.parse(await fs.readFile('work/workbooks-data.json','utf8'));
const names={TH:'泰国',PH:'菲律宾',MY:'马来西亚'};
const out='outputs/library-update';
for(const [code,S] of Object.entries(D.shops)){
 const wb=Workbook.create();
 const rate=D.results[code];const ai=S.new.filter(x=>x.ai).length;
 const info=[['项目','说明'],['店铺',`Bao Daren ${code} · 晶晶+欧阳补充版`],['同事对话数','本次只有整理好的话术，没有聊天记录'],['同事成交数','本次只有整理好的话术，没有聊天记录'],['新增',`新增4条，其中${ai}条AI翻译；已有编号1–${S.oldCount}不变。`],['基准与新版',`${rate.before[3]}/${rate.before[2]} → ${rate.after[3]}/${rate.after[2]}（${(100*rate.rate).toFixed(2)}%）`],['口径','前3条推荐命中数÷可识别为旧库回复的样本数；不代表所有轮次准确率。'],['来源优先级','主：回复达人话术(2).xls；辅：话术整理-菲泰南.xls。联合归因晶晶+欧阳，单条作者无法区分。'],['优点1','库存颜色、链接故障、重复样品等例外处理更具体。'],['优点2','拍摄指导包含产品卖点、场景和视频形式，便于执行。'],['待改1','评价奖励、五星及返款挂钩内容不收录。'],['待改2','旧活动日期、具体佣金承诺及跨国币种不可照搬。'],['待改3','样品资格和销量门槛需业务确认，避免与既有合作承诺冲突。'],['校对要求',`本次新增的 ${ai} 条为 AI 翻译，请会当地语言的同事校对；校对后把备注里的『需校对』删掉。`],['共同问题对照',Object.entries(D.topics[code]).map(([k,v])=>`${k}：${v}段`).join('；')+'。按原回测对话去重计数；排除含中文的达人消息；问题类别可重叠。'],['发布限制','黄色行是AI译文，未经本地BD校对不要直接发送。回测不下降不能证明新增场景的实际效果。']];
 const entries=[['编号','阶段','使用场景','当地语言原话／新增译文','中文意思／来源中文','备注'],...S.entries.map((e,i)=>[i+1,...e])];
 const excluded=[['类别／来源','处理','原因'],['五星好评、带图评价、每条评价奖励','不收录','固定规则；不得将返款与好评绑定'],['收集评价、平台退货兜底','不收录','固定规则'],['个人账号、手机号、姓名','不收录','仅保留通用称呼；新条目无具体个人标识'],['旧日期、额外佣金与定额奖励','暂不加入','缺乏现行活动依据，避免形成未经确认的承诺'],['辅文件：GCash与泰铢混用','不收录该跨国活动例句','币种和支付方式需按国家核对'],['主文件第45行：投流码','复用旧编号：TH61／PH51／MY49','语义重复，不新增'],['辅文件杨勤辉第18行：购物车截图','复用旧编号：TH39／PH32／MY31','语义重复，不新增'],['主文件第38行：期待视频','复用旧编号：TH60／PH50／MY50','语义重复，不新增']];
 for(const [name,rows,widths]of [['说明',info,[22,105]],['话术库',entries,[8,22,34,78,65,78]],['已排除内容',excluded,[48,52,60]]]){
  const sh=wb.worksheets.add(name);sh.showGridLines=false;const cols=rows[0].length;
  sh.getRangeByIndexes(0,0,rows.length,cols).values=rows;
  const all=sh.getRangeByIndexes(0,0,rows.length,cols);all.format.font={name:'Arial',size:11};all.format.wrapText=true;all.format.verticalAlignment='top';
  all.format.rowHeight= name==='话术库'?100:55;
  for(let c=0;c<cols;c++)sh.getRangeByIndexes(0,c,rows.length,1).format.columnWidth=widths[c];
  sh.getRangeByIndexes(0,0,1,cols).format={fill:'#17365D',font:{bold:true,color:'#FFFFFF',size:11},rowHeight:30};
  for(let r=1;r<rows.length;r++){ const lines=Math.max(...rows[r].map((v,c)=>String(v??'').split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/(widths[c]*0.65))),0))); sh.getRangeByIndexes(r,0,1,cols).format.rowHeight=Math.max(name==='话术库'?70:36,Math.min(409,lines*15+12)); }
  sh.freezePanes.freezeRows(1);
  if(name==='话术库')for(const entry of S.new)if(entry.ai)sh.getRangeByIndexes(entry.id,0,1,cols).format.fill='#FFF2CC';
 }
 wb.recalculate();
 console.log((await wb.inspect({kind:'table',range:'话术库!A'+(S.oldCount+2)+':F'+(S.entries.length+1),include:'values',tableMaxRows:4,tableMaxCols:3})).ndjson);
 for(const [sheetName,range] of [['说明','A1:B8'],['话术库',`A${S.oldCount+1}:F${S.oldCount+5}`],['已排除内容','A1:C5']]){
  const preview=await wb.render({sheetName,range,scale:1,format:'png'});await fs.writeFile(`work/${code}-${sheetName}.png`,new Uint8Array(await preview.arrayBuffer()));
 }
 await(await SpreadsheetFile.exportXlsx(wb)).save(`${out}/${names[code]}店话术库_BaoDaren${code}_2026-11-01_含晶晶+欧阳.xlsx`);
}
