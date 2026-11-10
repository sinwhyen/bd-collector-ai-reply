import fs from 'node:fs/promises';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
const data=JSON.parse(await fs.readFile('work/en0918/rows.json','utf8'));
const names={TH:'泰国',PH:'菲律宾',MY:'马来西亚'};
const wb=Workbook.create(),sh=wb.worksheets.add('英文对照');
sh.showGridLines=false;
sh.getRange('A2').values=[['推荐回复英文对照 · 0.9.18']];
sh.getRange('A2:E2').format.font={name:'Arial',size:14,bold:true};
sh.getRange('A3').values=[['黄色行为 AI 英文翻译，待负责人校对；白色行沿用原有英文。编号和本地语原文未改。']];
const rows=[['国家','编号','本地语原文','中文意思','英文'],...data.map(e=>[names[e.country],e.id,e.text,e.zh,e.en])];
const all=sh.getRangeByIndexes(4,0,rows.length,5);all.values=rows;
all.format.font={name:'Arial',size:11};all.format.wrapText=true;all.format.verticalAlignment='top';
const widths=[12,8,66,52,76];
for(let c=0;c<5;c++)sh.getRangeByIndexes(4,c,rows.length,1).format.columnWidth=widths[c];
sh.getRange('A5:E5').format={fill:'#243746',font:{name:'Arial',size:11,bold:true,color:'#FFFFFF'},rowHeight:27,horizontalAlignment:'center',verticalAlignment:'center'};
for(let r=1;r<rows.length;r++){
 const e=data[r-1],lineCounts=rows[r].map((v,c)=>String(v).split('\n').reduce((n,t)=>n+Math.max(1,Math.ceil([...t].reduce((x,ch)=>x+(/[\u2e80-\u9fff]/.test(ch)?1.8:1),0)/(widths[c]*.9))),0));
 const rg=sh.getRangeByIndexes(r+4,0,1,5);
 rg.format.rowHeight=Math.max(48,Math.min(409,Math.max(...lineCounts)*16+15));
 if(e.source==='ai')rg.format.fill='#FFF2CC';
}
sh.freezePanes.freezeRows(5);
sh.tables.add(`A5:E${rows.length+4}`,true,'EnglishReview').style='TableStyleLight1';
// Preserve the explicit yellow/white review legend instead of table banding.
for(let r=0;r<data.length;r++)sh.getRangeByIndexes(r+5,0,1,5).format.fill=data[r].source==='ai'?'#FFF2CC':'#FFFFFF';
wb.recalculate();
console.log((await wb.inspect({kind:'table',range:'英文对照!A5:E8',include:'values',tableMaxRows:4,tableMaxCols:5,tableMaxCellChars:100})).ndjson);
for(const [label,range] of [['top','A1:E9'],['long','A86:E91'],['ph','A92:E97'],['my','A165:E170']]){
 const blob=await wb.render({sheetName:'英文对照',range,scale:1,format:'png'});
 await fs.writeFile(`work/en0918/review-${label}.png`,new Uint8Array(await blob.arrayBuffer()));
}
const output='outputs/英文翻译_待校对.xlsx';await(await SpreadsheetFile.exportXlsx(wb)).save(output);
console.log('Exported',output,data.length,'rows');
