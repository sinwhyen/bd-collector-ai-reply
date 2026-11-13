import struct,json,sys,os
u16=lambda b,o=0:struct.unpack_from('<H',b,o)[0]
u32=lambda b,o=0:struct.unpack_from('<I',b,o)[0]
b=open(sys.argv[1],'rb').read();ss=1<<u16(b,30)
sec=lambda n:b[(n+1)*ss:(n+2)*ss]
difat=list(struct.unpack_from('<109I',b,76)); nxt=u32(b,68)
for _ in range(u32(b,72)):
 d=sec(nxt);difat.extend(struct.unpack('<'+'I'*(ss//4-1),d[:-4]));nxt=u32(d,ss-4)
fat=[]
for n in difat:
 if n<0xfffffffa:fat.extend(struct.unpack('<'+'I'*(ss//4),sec(n)))
def chain(n,table=fat):
 seen=set()
 while n<0xfffffffa and n not in seen:
  seen.add(n);yield n;n=table[n]
def stream(n):return b''.join(sec(x) for x in chain(n))
dirs=stream(u32(b,48));entries=[]
for o in range(0,len(dirs),128):
 d=dirs[o:o+128];name=d[:max(0,u16(d,64)-2)].decode('utf-16le',errors='replace');entries.append((name,d[66],u32(d,116),struct.unpack_from('<Q',d,120)[0]))
entry=next(e for e in entries if e[0] in ('Workbook','Book'))
if entry[3]<4096:
 root=entries[0];mini=stream(root[2]);mf=stream(u32(b,60));table=list(struct.unpack('<'+'I'*(len(mf)//4),mf));wb=b''.join(mini[x*64:(x+1)*64] for x in chain(entry[2],table))[:entry[3]]
else:wb=stream(entry[2])[:entry[3]]
records=[];o=0
while o+4<=len(wb):
 tag,size=struct.unpack_from('<HH',wb,o);records.append((o,tag,wb[o+4:o+4+size]));o+=4+size
sheets=[];strings=[]
for idx,(offset,tag,d) in enumerate(records):
 if tag==0x85:
  n=d[6];wide=d[7]&1;sheets.append((u32(d),d[8:8+n*(2 if wide else 1)].decode('utf-16le' if wide else 'latin1')))
 if tag==0xfc:
  segs=[d];j=idx+1
  while j<len(records) and records[j][1]==0x3c:segs.append(records[j][2]);j+=1
  si=0;pos=8
  def read(n):
   global si,pos
   out=b''
   while n:
    if pos==len(segs[si]):si+=1;pos=0
    take=min(n,len(segs[si])-pos);out+=segs[si][pos:pos+take];pos+=take;n-=take
   return out
  for _ in range(u32(d,4)):
   length=u16(read(2));flags=read(1)[0];rich=u16(read(2)) if flags&8 else 0;ext=u32(read(4)) if flags&4 else 0;wide=bool(flags&1);text=''
   remain=length
   while remain:
    if pos==len(segs[si]):si+=1;pos=0;wide=bool(read(1)[0]&1)
    take=min(remain,(len(segs[si])-pos)//(2 if wide else 1))
    if not take:raise ValueError('split unicode character')
    text+=read(take*(2 if wide else 1)).decode('utf-16le' if wide else 'latin1',errors='replace');remain-=take
   read(rich*4+ext);strings.append(text)
out=[]
for i,(start,name) in enumerate(sheets):
 end=sheets[i+1][0] if i+1<len(sheets) else len(wb);cells=[]
 for offset,tag,d in records:
  if not start<=offset<end:continue
  if tag==0xfd and len(d)>=10:cells.append([u16(d),u16(d,2),strings[u32(d,6)]])
  elif tag==0x203 and len(d)>=14:cells.append([u16(d),u16(d,2),struct.unpack_from('<d',d,6)[0]])
 out.append({'sheet':name,'cells':cells})
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
os.chmod(sys.argv[2],0o600)
print('Read-only text extraction complete; sheets:',len(out))
