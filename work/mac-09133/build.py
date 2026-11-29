"""Build the standalone macOS update command from the existing BD release."""
import base64
import hashlib
import io
from pathlib import Path
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'outputs'
SERVICE = OUT / 'BD监控-0.9.127'
RELEASE = '0.9.133'
FILES = (
    'ai-models.js', 'ark-chat.js', 'env-loader.cjs', 'model-config.js',
    'reply-format-recovery.js', 'reply-output-contract.js', 'stage1-materials.js',
    'stage1-service.js',
)
files = {}
for source in sorted((OUT / 'bd-collector-step1-0.9.132').iterdir()):
    if source.suffix not in {'.css', '.html', '.js', '.json', '.md'}:
        continue
    data = source.read_bytes()
    if source.name == 'ai-models.js':
        data = (SERVICE / source.name).read_bytes()
    elif source.name == 'manifest.json':
        data = data.replace(b'"version": "0.9.132"', b'"version": "0.9.133"')
    elif source.name in {'ai-background.js', 'reply-console.js', 'content.js'}:
        data = data.replace(b'0.9.127-campaign-registration-20261113', b'0.9.133-ark-20261122')
        if source.name == 'content.js':
            data = data.replace(b"version:'0.9.127'", b"version:'0.9.133'").replace(b"version: '0.9.127'", b"version: '0.9.133'").replace(b'v0.9.127 ', b'v0.9.133 ')
        if source.name == 'ai-background.js':
            data = data.replace('插件0.9.127需要配套0.9.127服务'.encode(), '插件 0.9.133 需要配套的本地服务'.encode()).replace('请运行0.9.127启动脚本并保持终端开启'.encode(), '请双击本次 Mac 一键安装命令启动本地服务'.encode())
    files['extension/' + source.name] = data
for name in FILES:
    content = (SERVICE / name).read_bytes()
    if name == 'stage1-service.js' and b"replyEngineBuild:'0.9.133'" not in content:
        anchor = b"function status(){return{ok:true,"
        assert content.count(anchor) == 1
        content = content.replace(anchor, anchor + b"replyEngineBuild:'0.9.133',")
    files['outputs/BD监控-0.9.127/' + name] = content
for name in ('outputs/启动本机BD回复服务.command', 'outputs/配置豆包 API Key.command', 'work/doubao-09132/ark-key-dialog.py'):
    files[name] = (ROOT / name).read_bytes()

buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as archive:
    for name, data in files.items():
        info = zipfile.ZipInfo(name)
        info.compress_type = zipfile.ZIP_DEFLATED
        archive.writestr(info, data)
payload = buf.getvalue()
script = (HERE / 'install.py').read_text().replace('EXPECTED_SHA256', hashlib.sha256(payload).hexdigest())
command = OUT / '安装0.9.133_豆包与AI回复更新.command'
command.write_bytes(b'#!/bin/zsh\nexec /usr/bin/python3 - "$0" <<\'BD_INSTALLER_PY\'\n' +
                    script.encode() + b'\nBD_INSTALLER_PY\n# BD_PAYLOAD\n' + base64.encodebytes(payload))
command.chmod(0o755)
print(command)
