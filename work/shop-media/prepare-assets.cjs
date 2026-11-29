// Apply opaque privacy masks at original resolution. Coordinates use a 480px-wide preview.
const {PNG}=require('pngjs'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const rules=require('./PH/阶段发图规则.json');
const input=process.argv[2],out=path.join(__dirname,'extension/media/PH');
const masks={
 refund1:[[426,0,472,30],[5,150,64,248]],refund2:[[421,31,468,126],[2,248,16,262]],
 refund3:[[0,0,154,19],[5,126,18,141],[6,199,94,224],[438,156,468,187]],
 commission1:[[428,52,471,133],[2,148,16,166]],commission2:[[424,50,468,132],[1,146,16,164]],
 commission3:[[428,24,473,106],[3,152,17,170]]
};
fs.mkdirSync(out,{recursive:true});
for(const [id,asset] of Object.entries(rules.assets)){
 const data=fs.readFileSync(path.join(input,path.basename(asset.archivePath)));
 if(crypto.createHash('sha256').update(data).digest('hex')!==asset.sha256)throw Error('素材校验失败 '+id);
 const png=PNG.sync.read(data);
 for(const [x1,y1,x2,y2] of masks[id]||[]){
   const scale=png.width/480;
   for(let y=Math.floor(y1*scale);y<Math.min(png.height,Math.ceil(y2*scale));y++)
     for(let x=Math.floor(x1*scale);x<Math.min(png.width,Math.ceil(x2*scale));x++)
       png.data.writeUInt32BE(0x606060ff,(png.width*y+x)*4);
 }
 fs.writeFileSync(path.join(out,id+'.png'),masks[id]?PNG.sync.write(png):data);
}
