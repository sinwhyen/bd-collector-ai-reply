"""Build the Windows 0.9.135 update from the distributed 0.9.134 package."""
import hashlib
import io
import tarfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

here = Path(__file__).resolve().parent
out = here.parents[1] / 'outputs'
old, new = '0.9.134', '0.9.135'
name = 'BD-Windows-{}-完整安装包-x64.zip'

def upgrade(data):
    return data.replace(b'0.9.134-creator-intent', b'0.9.135-idle').replace(old.encode(), new.encode())

def sha(data):
    return hashlib.sha256(data).hexdigest().encode()

with ZipFile(out / name.format(old)) as z:
    bundle = {p.split('/', 1)[1]:z.read(p) for p in z.namelist() if not p.endswith('/')}
archive = bundle['application.tar.gz']
assert sha(archive) in bundle['install.cjs'] and sha(bundle['runtime/node.exe']) in bundle['install.cjs']
buffer = io.BytesIO()
with tarfile.open(fileobj=io.BytesIO(archive),mode='r:gz') as src, tarfile.open(fileobj=buffer,mode='w:gz') as dest:
    for member in src:
        if not member.isfile():
            dest.addfile(member)
            continue
        data = src.extractfile(member).read()
        if member.name in {'extension/content.js','extension/reply-console.js','extension/detail-broker.js'}:
            data = (here/Path(member.name).name).read_bytes()
        elif member.name in {'extension/ai-background.js','extension/manifest.json','outputs/service/stage1-service.js','使用说明.txt'}:
            data = upgrade(data)
        member.size = len(data)
        dest.addfile(member,io.BytesIO(data))
bundle['application.tar.gz'] = buffer.getvalue()
bundle['install.cjs'] = upgrade(bundle['install.cjs']).replace(sha(archive), sha(buffer.getvalue())).replace(b'parts[2]>134', b'parts[2]>135').replace(b'parts[2]===134', b'parts[2]===135')
for item in ['Install.ps1','使用说明.txt']:
    bundle[item] = upgrade(bundle[item])
target = out / name.format(new)
temporary = target.with_suffix('.zip.tmp')
with ZipFile(temporary,'w') as z:
    for path,data in bundle.items():
        z.writestr('BD-Setup-'+new+'/'+path,data,compress_type=ZIP_STORED if path.endswith('.gz') else ZIP_DEFLATED)
with ZipFile(temporary) as z:
    assert z.testzip() is None
temporary.replace(target)
print(target)
