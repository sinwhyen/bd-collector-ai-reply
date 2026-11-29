"""Use Windows' per-destination route for the Ark provider in the Windows release."""
from pathlib import Path
from zipfile import ZipFile
import importlib.util
import io
import tarfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('bd_release', HERE.parent / 'progress-card/build.py')
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
old, new = '0.9.139', '0.9.140'

def versioned(data):
    return data.replace(b'0.9.139-stage-media', b'0.9.140-ark-route').replace(old.encode(), new.encode())

def replace_once(data, old_text, new_text):
    assert data.count(old_text) == 1, old_text
    return data.replace(old_text, new_text)

with ZipFile(release.OUTPUT / release.PACKAGE.format(old)) as archive:
    assert archive.testzip() is None
    bundle = {name.split('/', 1)[1]: archive.read(name) for name in archive.namelist() if not name.endswith('/')}

prefix = 'outputs/service/'
overlays = {prefix + name: (HERE / name).read_bytes() for name in
            ['ark-windows-transport.cjs', 'ark-request.ps1', 'check-ark.cjs']}
with tarfile.open(fileobj=io.BytesIO(bundle['application.tar.gz']), mode='r:gz') as app:
    stage = versioned(app.extractfile(prefix+'stage1-service.js').read())
    # Pass undefined by default and let complete() choose the production transport.
    overlays[prefix+'stage1-service.js'] = replace_once(stage, b'arkFetch=globalThis.fetch', b'arkFetch')
    ark = app.extractfile(prefix+'ark-chat.js').read()
    ark = replace_once(ark, b"const INPUT_LIMITS", b"const {fetchArk} = require('./ark-windows-transport.cjs');\n\nconst INPUT_LIMITS")
    ark = replace_once(ark, b'fetchImpl = fetch)', b'fetchImpl = fetchArk)')
    ark = replace_once(ark, b"  {codes:['CERT_HAS_EXPIRED'", """  {codes:['ARK_CONNECT_FAILED'], beforeSend:true, hint:'Windows 无法连接到代理或火山方舟。'},
  {codes:['ARK_WINDOWS_TRANSPORT'], hint:'Windows 未返回完整的方舟响应，请运行安装目录内的 Check-Ark.cmd 检查线路。'},
  {codes:['ARK_TLS_TRUST', 'CERT_HAS_EXPIRED'""".encode())
    overlays[prefix+'ark-chat.js'] = ark
    start = app.extractfile('Start.ps1').read()
    overlays['Start.ps1'] = replace_once(start, b'$env:PORT', "Write-Host '豆包连接使用当前 Windows 用户的系统网络设置。'\r\n$env:PORT".encode())
overlays['Check-Ark.cmd'] = b'@echo off\r\nchcp 65001 >nul\r\n"%~dp0runtime\\node.exe" "%~dp0outputs\\service\\check-ark.cjs"\r\nset "result=%ERRORLEVEL%"\r\npause\r\nexit /b %result%\r\n'
guide = ('\r\nWindows 豆包连接\r\n每次请求使用当前 Windows 用户针对方舟域名的系统代理设置。'
         '双击安装目录中的 Check-Ark.cmd 可在同一条线路上做无密钥检查，HTTP 401 表示已收到鉴权响应。\r\n')
release.package(bundle, overlays, old, new, versioned, guide, None)
