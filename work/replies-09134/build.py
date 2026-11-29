"""Apply this release to the matched 0.9.133 platform packages."""
import base64
import hashlib
import io
from pathlib import Path
import re
import tarfile
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

here = Path(__file__).resolve().parent
out = here.parents[1] / 'outputs'
old, new = '0.9.133', '0.9.134'
mac = next(out.glob('安装0.9.133*.command')).read_bytes()
head, encoded = mac.rsplit(b'\n# BD_PAYLOAD\n', 1)
old_payload = base64.b64decode(encoded)
digest = lambda data: hashlib.sha256(data).hexdigest().encode()
assert head.count(digest(old_payload)) == 1
with ZipFile(io.BytesIO(old_payload)) as z:
    files = {n:z.read(n) for n in z.namelist()}
for path in (here/'extension').iterdir():
    if path.is_file():
        files['extension/'+path.name] = path.read_bytes()
service = 'outputs/BD监控-0.9.127/'
shared = ['creator-intent.js', 'decision-layer.js', 'stage1-context.js']
for name in shared:
    files[service+name] = files['extension/'+name]
for path in (here/'service').glob('*.js'):
    files[service+path.name] = path.read_bytes()
payload = io.BytesIO()
with ZipFile(payload,'w',ZIP_DEFLATED) as z:
    for n, data in files.items(): z.writestr(n,data)
data = payload.getvalue()
command = out/'安装0.9.134_佣金报名与商品申请.command'
command.write_bytes(head.replace(old.encode(),new.encode()).replace(digest(old_payload),digest(data))+
                    b'\n# BD_PAYLOAD\n'+base64.encodebytes(data))
command.chmod(0o755)

previous = out/'BD-Windows-0.9.133-完整安装包-x64.zip'
target = out/'BD-Windows-0.9.134-完整安装包-x64.zip'
with ZipFile(previous) as z:
    win = {n.split('/',1)[1]:z.read(n) for n in z.namelist() if not n.endswith('/')}
old_app = win['application.tar.gz']
assert digest(old_app) in win['install.cjs']
assert digest(win['runtime/node.exe']) in win['install.cjs']
with tarfile.open(fileobj=io.BytesIO(old_app), mode='r:gz') as t:
    app = {m.name:t.extractfile(m).read() for m in t.getmembers() if m.isfile()}
for n,data in files.items():
    if n.startswith('extension/') and not n.endswith('.md'):
        if n == 'extension/ai-background.js':
            data = data.replace('请双击本次 Mac 一键安装命令启动本地服务'.encode(),'请在本机安装目录双击 Start.cmd 并保持服务窗口开启'.encode())
        app[n] = data
for n in shared+['stage1-materials.js']:
    app['outputs/service/'+n] = files[service+n]
# Keep platform-specific Ark diagnostics and Windows credential storage.
def upgrade(data):
    return data.replace(old.encode(),new.encode())
app['outputs/service/stage1-service.js'] = upgrade(app['outputs/service/stage1-service.js'])
app['使用说明.txt'] = upgrade(app['使用说明.txt'])
packed = io.BytesIO()
with tarfile.open(fileobj=packed,mode='w:gz',format=tarfile.PAX_FORMAT) as t:
    for n,data in sorted(app.items()):
        member=tarfile.TarInfo(n)
        member.size=len(data)
        t.addfile(member,io.BytesIO(data))
win['application.tar.gz'] = packed.getvalue()
win['install.cjs'] = upgrade(win['install.cjs']).replace(digest(old_app),digest(packed.getvalue())).replace(b'parts[2]>133',b'parts[2]>134').replace(b'parts[2]===133',b'parts[2]===134')
win['Install.ps1'] = upgrade(win['Install.ps1'])
win['使用说明.txt'] = app['使用说明.txt']
with ZipFile(target.with_suffix('.zip.tmp'),'w') as z:
    for n,data in win.items():
        z.writestr('BD-Setup-'+new+'/'+n,data,compress_type=ZIP_STORED if n.endswith('.gz') else ZIP_DEFLATED)
target.with_suffix('.zip.tmp').replace(target)
print(command.name, target.name)
