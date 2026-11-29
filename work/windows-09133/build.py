"""Build a complete x64 Windows distribution from the existing Windows release."""
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import zipfile

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'outputs'
VERSION = '0.9.133'
NODE = 'node-v24.22.3-win-x64'
ROOT = 'BD-Setup-0.9.133/'
PREFIX = 'outputs/service/'
RUNTIME_HASH = '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6'
ARCHIVE_HASH = 'e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def windows(text, bom=False):
    return ('\ufeff' if bom else '').encode() + text.replace('\r\n','\n').replace('\n','\r\n').encode()

def launcher(script):
    return windows('@echo off\nchcp 65001 >nul\nsetlocal\n"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0' + script + '.ps1"\nset "result=%ERRORLEVEL%"\npause\nexit /b %result%\n')

def subst(data, old, new):
    old, new = old.encode(), new.encode()
    assert data.count(old) == 1, old
    return data.replace(old, new)

def bundled(name):
    if name.startswith('outputs/BD监控-0.9.38 2/node_modules/'):
        return True
    if not name.startswith(PREFIX):
        return False
    rel = name[len(PREFIX):]
    if '/' not in rel:
        return rel.endswith(('.js','.cjs','.html','.json'))
    if rel.startswith('network/'):
        return True
    if rel.startswith('knowledge-tools/'):
        return rel.split('/')[1] in ('retrieve.js','privacy.js')
    parts = rel.split('/')
    if parts[0] == 'local-knowledge':
        return parts[1] in {'stage1','quality-audit.json','source-pair-audit.json','PH','PH_SWIM','TH_SWIM','MY','VN'}
    return False

def build(node_zip):
    assert sha(node_zip.read_bytes()) == ARCHIVE_HASH
    with zipfile.ZipFile(node_zip) as z:
        exe = z.read(NODE+'/node.exe')
        license_text = z.read(NODE+'/LICENSE')
    assert sha(exe) == RUNTIME_HASH
    with zipfile.ZipFile(OUT/'BD-Windows-0.9.131.zip') as previous:
        files = {n[len('BD-Windows/'):]: previous.read(n) for n in previous.namelist()
                 if n.startswith('BD-Windows/') and not n.endswith('/') and bundled(n[len('BD-Windows/'):])}
    # Reuse exactly the core files and extension that shipped in the latest release.
    mac = (OUT/'安装0.9.133_豆包与AI回复更新.command').read_bytes()
    with zipfile.ZipFile(io.BytesIO(base64.b64decode(mac.rsplit(b'\n# BD_PAYLOAD\n',1)[1]))) as release:
        for n in release.namelist():
            if n.startswith('extension/') and not n.endswith('.md'):
                files[n] = release.read(n)
            if n.startswith('outputs/BD监控-0.9.127/'):
                files[PREFIX + Path(n).name] = release.read(n)
    manifest = json.loads(files['extension/manifest.json'])
    assert manifest['version'] == VERSION
    files['extension/ai-background.js'] = subst(files['extension/ai-background.js'],
        '请双击本次 Mac 一键安装命令启动本地服务', '请在本机安装目录双击 Start.cmd 并保持服务窗口开启')
    files[PREFIX+'file-env-loader.cjs'] = files[PREFIX+'env-loader.cjs']
    files[PREFIX+'env-loader.cjs'] = (HERE/'windows-ark-key.cjs').read_bytes()
    files[PREFIX+'ark-chat.js'] = subst(files[PREFIX+'ark-chat.js'],
        'await response.body?.cancel();', """if (response.status === 404) {
      const body = await response.json().catch(() => null);
      if (body?.error?.code === 'ModelNotOpen') throw Object.assign(failure('ARK_MODEL_NOT_OPEN'), { status:404 });
    } else {
      await response.body?.cancel();
    }""")
    files[PREFIX+'stage1-service.js'] = subst(files[PREFIX+'stage1-service.js'],
        'if(arkReasons[code])return', """if(e.code==='ARK_MODEL_NOT_OPEN')return await fail(code,'方舟账号尚未开通所选模型（ModelNotOpen）。请在北京地域的开通管理中开通 '+modelConfig.id+'，再点生成推荐。');
  if(arkReasons[code])return""")
    config_name = PREFIX+'human-test-config.json'
    config = json.loads(files[config_name])
    config['allowedExtensionIds'] = []
    files[config_name] = json.dumps(config, indent=2).encode()
    with zipfile.ZipFile(OUT/'Windows插件ID登记与验证.zip') as z:
        files['Register.ps1'] = windows(z.read('Register.ps1').decode('utf-8-sig'),True)
    for name in ('Configure-Doubao','Start','Register'):
        files[name+'.cmd'] = launcher(name)
        if name != 'Register':
            files[name+'.ps1'] = windows((HERE/(name+'.ps1')).read_text(),True)
    files['使用说明.txt'] = windows((HERE/'使用说明.txt').read_text(),True)
    # UTF-8 PAX names include the Windows SDK dependency path used by the transport.
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out, mode='wb', mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode='w', format=tarfile.PAX_FORMAT) as tar:
            for name,data in sorted(files.items()):
                info = tarfile.TarInfo(name); info.size = len(data)
                tar.addfile(info,io.BytesIO(data))
    app = out.getvalue()
    installer = subst((HERE/'install.cjs').read_bytes(), 'PACKAGE_SHA256', sha(app))
    target = OUT/'BD-Windows-0.9.133-完整安装包-x64.zip'
    temp = target.with_suffix('.zip.tmp')
    with zipfile.ZipFile(temp,'w') as z:
        for name,data in {'Install.cmd':launcher('Install'), 'Install.ps1':windows((HERE/'Install.ps1').read_text(),True),
                          'install.cjs':installer, 'application.tar.gz':app,'runtime/node.exe':exe,
                          'runtime/LICENSE.txt':license_text,'使用说明.txt':files['使用说明.txt']}.items():
            z.writestr(ROOT+name,data,compress_type=zipfile.ZIP_STORED if name.endswith('.gz') else zipfile.ZIP_DEFLATED)
    temp.replace(target)
    print(target, target.stat().st_size, sha(target.read_bytes()), len(files))

if __name__ == '__main__':
    build(Path(sys.argv[1]))
