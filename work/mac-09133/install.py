import base64
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import urllib.request
from zipfile import ZipFile

VERSION = '0.9.133'
ARK = 'doubao-seed-2-1-lite-260915'
SERVICE_DIR = 'BD监控-0.9.127'
LOCAL = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def workspace(command):
    candidates = [*command.parents, Path.home() / 'Documents/ChatGPT/BD数据采集+AI回复']
    for root in candidates:
        if (root / 'outputs' / SERVICE_DIR / 'bd-monitor-server.js').is_file():
            return root
    raise RuntimeError('找不到原 BD 项目。请把此命令放回项目的 outputs 文件夹后双击。')


def request(endpoint):
    with LOCAL.open('http://127.0.0.1:8788/api/' + endpoint, timeout=5) as response:
        return json.load(response)


def listening_pid():
    result = subprocess.run(['/usr/sbin/lsof', '-nP', '-iTCP:8788', '-sTCP:LISTEN', '-t'],
                            capture_output=True, text=True)
    if result.returncode == 1 and not result.stderr and not result.stdout:
        return None
    pids = set(result.stdout.split())
    if result.returncode or len(pids) != 1:
        raise RuntimeError('无法确认 8788 端口所属进程。')
    return int(pids.pop())


def running(service):
    pid = listening_pid()
    if pid is None:
        return None
    health = request('health')
    status = request('ai-status')
    cwd = subprocess.check_output(['/usr/sbin/lsof', '-a', '-p', str(pid), '-d', 'cwd', '-Fi'], text=True)
    if (health.get('service') != 'bd-monitor' or health.get('pid') != pid or
            status.get('serviceDirectory') != str(service) or
            'i' + str(service.stat().st_ino) not in cwd.splitlines()):
        raise RuntimeError('8788 端口正在运行其他服务，请核对后重试。')
    return status


def stop(pid):
    if listening_pid() != pid:
        raise RuntimeError('服务进程在安装期间发生变化，请重新双击安装。')
    os.kill(pid, signal.SIGTERM)
    for _ in range(80):
        if listening_pid() != pid:
            return
        time.sleep(0.1)
    raise RuntimeError('原服务尚未退出，请稍后重试。')


def start(root, service):
    launcher = root / 'outputs/启动本机BD回复服务.command'
    child = subprocess.Popen([str(launcher)], cwd=service, start_new_session=True,
                             stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(70):
        if child.poll() is not None:
            raise RuntimeError('启动失败。可双击“启动本机BD回复服务.command”查看原因。')
        try:
            if request('health').get('pid') == child.pid:
                return
        except OSError:
            pass
        time.sleep(0.2)
    child.terminate()
    raise RuntimeError('本地服务启动超时。')


def put(path, data, mode):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix='.bd-install-', delete=False) as f:
        temp = Path(f.name)
        try:
            f.write(data)
            f.flush()
            os.fchmod(f.fileno(), mode)
            os.fsync(f.fileno())
        except BaseException:
            temp.unlink()
            raise
    try:
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def update(command):
    root = workspace(command)
    service = root / 'outputs' / SERVICE_DIR
    dest = Path.home() / 'Downloads/bd-collector 11'
    manifest = dest / 'manifest.json'
    if not manifest.is_file() or not (dest / 'auto-reply-archive.js').is_file():
        raise RuntimeError('找不到本机原来加载的 BD 插件目录：' + str(dest))
    current = json.loads(manifest.read_bytes())
    if current.get('name') != 'BD话术采集器 · 人工回复测试版':
        raise RuntimeError('现有目录中的插件名称与 BD 插件不符。')
    if tuple(map(int, current['version'].split('.'))) > tuple(map(int, VERSION.split('.'))):
        raise RuntimeError('已安装更高版本。')
    encoded = command.read_bytes().rsplit(b'\n# BD_PAYLOAD\n', 1)[1]
    packed = base64.b64decode(encoded)
    if hashlib.sha256(packed).hexdigest() != 'EXPECTED_SHA256':
        raise RuntimeError('安装命令不完整，请重新获取。')
    backups = root / 'outputs/backups'
    backups.mkdir(exist_ok=True)
    with (backups / '.mac-upgrade.lock').open('a') as lock, ZipFile(io.BytesIO(packed)) as archive:
        fcntl.flock(lock, fcntl.LOCK_EX)
        before = running(service)
        changes = []
        for name in archive.namelist():
            path = (dest / name[len('extension/'):]) if name.startswith('extension/') else root / name
            data = archive.read(name)
            mode = 0o755 if name.endswith('.command') else 0o644
            if not path.is_file() or path.read_bytes() != data or (mode == 0o755 and not os.access(path, os.X_OK)):
                changes.append((name, path, data, mode))
        # Update the manifest only after installing the runtime files it describes.
        changes.sort(key=lambda entry: entry[0] == 'extension/manifest.json')
        restart = before and (before.get('replyEngineBuild') != VERSION or not before.get('arkKeyReload') or
                              any(path.parent == service for _, path, _, _ in changes))
        if restart and (before.get('activeRequests') or any(t.get('state') == 'running' for t in request('status').get('tasks', []))):
            raise RuntimeError('当前有任务运行，完成后再双击安装即可。')
        originals = []
        backup = Path(tempfile.mkdtemp(prefix=VERSION + '-Mac-', dir=backups)) if changes else None
        stopped = False
        started = False
        try:
            for name, path, data, mode in changes:
                saved = None
                if path.exists():
                    saved = backup / name
                    saved.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(path, saved)
                originals.append((path, saved))
                put(path, data, mode)
            if restart:
                stop(before['pid'])
                stopped = True
            if not before or stopped:
                start(root, service)
                started = True
            after = running(service)
            if not after or after.get('replyEngineBuild') != VERSION or not after.get('arkKeyReload') or ARK not in [m['id'] for m in after['models']]:
                raise RuntimeError('无法从本地服务确认新版模型配置。')
            if json.loads(manifest.read_bytes())['version'] != VERSION:
                raise RuntimeError('插件版本核对失败。')
        except BaseException:
            if started:
                owned = running(service)
                if owned:
                    stop(owned['pid'])
            for path, saved in reversed(originals):
                if saved:
                    put(path, saved.read_bytes(), saved.stat().st_mode & 0o777)
                else:
                    path.unlink(missing_ok=True)
            if stopped:
                start(root, service)
            raise
        print('BD 插件 ' + VERSION + ' 已安装到 ' + str(dest), flush=True)
        print('本地回复服务已就绪。方舟密钥' + ('已配置。' if after.get('arkKeyConfigured') else '可通过“配置豆包 API Key.command”录入。'))
        if backup:
            print('安装前备份位于 ' + str(backup))
        print('请在 Chrome 扩展程序页重新加载原 BD 插件，再刷新已打开的 TikTok 聊天页。')


if __name__ == '__main__':
    try:
        update(Path(sys.argv[1]).resolve())
    except Exception as error:
        print('安装未完成。' + str(error), file=sys.stderr)
        sys.exit(1)
