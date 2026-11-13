// Read-only QA of the workbook actually downloaded by the extension. No reauthoring.
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {FileBlob,SpreadsheetFile} from '@oai/artifact-tool';
const here=new URL('.',import.meta.url),book=await SpreadsheetFile.importXlsx(await FileBlob.load(fileURLToPath(new URL('浏览器导出_模拟验收.xlsx',here))));
const summary=await book.inspect({kind:'sheet',include:'id,name',maxChars:2500});
await fs.writeFile(new URL('xlsx-inspect.txt',here),summary.ndjson);
for(const [sheetName,range,name] of [['达人总览','A1:J4','overview'],['回复明细','I1:N4','details'],['聊天上下文','F1:L5','context'],['AI候选','F1:M4','candidates'],['导出说明','A1:B14','notes']]){
 const image=await book.render({sheetName,range,scale:1,format:'png'});
 await fs.writeFile(new URL('xlsx-'+name+'.png',here),new Uint8Array(await image.arrayBuffer()));
}
console.log('PASS imported and rendered all 5 sheets from the browser download');
