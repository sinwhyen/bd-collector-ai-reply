"""Build the 0.9.136 Windows replacement from the released 0.9.135 installer."""
import gzip
import hashlib
import io
import json
import tarfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / "outputs"
OLD, NEW = "0.9.135", "0.9.136"
PACKAGE = "BD-Windows-{}-完整安装包-x64.zip"
RUNTIME_SHA256 = "86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6"
GUIDE = (
    "\r\n关机后再次使用\r\n"
    "用原 Windows 账号打开已安装目录里的 Start.cmd，保持服务窗口开启，再用原 Chrome 用户打开达人聊天页。"
    "先看「当前模型」是否是你要用的模型，例如「豆包 Seed 2.1 Lite（火山方舟）」。\r\n"
    "如遇连接错误，等服务就绪后在当前对话点一次「重试生成」。"
    "查看新的请求 ID 和结果，出现这次的推荐回复即可继续。\r\n"
)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def bump(data):
    return data.replace(b"0.9.135-idle", b"0.9.136-restart").replace(OLD.encode(), NEW.encode())


def replace_once(data, old, new):
    if data.count(old) != 1:
        raise ValueError(f"Unexpected installer metadata for {old!r}")
    return data.replace(old, new)


def load_bundle(path, version):
    prefix = f"BD-Setup-{version}/"
    with ZipFile(path) as z:
        files = [p for p in z.namelist() if not p.endswith("/")]
        assert len(files) == len(set(files)) and all(p.startswith(prefix) for p in files)
        return {p.removeprefix(prefix): z.read(p) for p in files}


def build():
    bundle = load_bundle(OUTPUT / PACKAGE.format(OLD), OLD)
    runtime = bundle["runtime/node.exe"]
    assert runtime.startswith(b"MZ") and sha(runtime) == RUNTIME_SHA256
    archive = bundle["application.tar.gz"]
    installer = bundle["install.cjs"]
    assert f"const runtimeHash = '{RUNTIME_SHA256}';".encode() in installer
    assert b"const archiveHash = '" + sha(archive).encode() + b"';" in installer

    overrides = {}
    for local, prefix in [("extension", "extension/"), ("service", "outputs/service/")]:
        for source in (HERE / local).rglob("*.js"):
            overrides[prefix + source.relative_to(HERE / local).as_posix()] = source
    missing = set(overrides)
    guide = bump(bundle["使用说明.txt"]) + GUIDE.encode()
    buffer = io.BytesIO()
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as src, \
            gzip.GzipFile(fileobj=buffer, mode="wb", mtime=0) as gz, \
            tarfile.open(fileobj=gz, mode="w") as dest:
        for member in src:
            if not member.isfile():
                dest.addfile(member)
                continue
            path = member.name
            data = src.extractfile(member).read()
            if path in overrides:
                data = bump(overrides[path].read_bytes())
                missing.remove(path)
            elif path == "extension/manifest.json":
                assert json.loads(data)["version"] == OLD
                data = bump(data)
            elif path == "使用说明.txt":
                assert data == bundle[path]
                data = guide
            if path.startswith(("extension/", "outputs/service/")):
                assert OLD.encode() not in data, path
            member.size = len(data)
            dest.addfile(member, io.BytesIO(data))
    assert not missing, f"Unapplied overlays: {missing}"
    bundle["application.tar.gz"] = buffer.getvalue()
    installer = replace_once(bump(installer), sha(archive).encode(), sha(buffer.getvalue()).encode())
    for operator in (b">", b"==="):
        installer = replace_once(installer, b"parts[2]" + operator + b"135", b"parts[2]" + operator + b"136")
    assert b"manifest.version!=='0.9.136'" in installer
    bundle["install.cjs"] = installer
    bundle["Install.ps1"] = bump(bundle["Install.ps1"])
    bundle["使用说明.txt"] = guide
    target = OUTPUT / PACKAGE.format(NEW)
    temp = target.with_suffix(".zip.tmp")
    with ZipFile(temp, "w") as z:
        for name, data in bundle.items():
            mode = ZIP_STORED if name.endswith(".gz") else ZIP_DEFLATED
            z.writestr(f"BD-Setup-{NEW}/{name}", data, compress_type=mode)
    assert load_bundle(temp, NEW) == bundle
    temp.replace(target)
    print(f"{target}\nSHA256 {sha(target.read_bytes())}")


if __name__ == "__main__":
    build()
