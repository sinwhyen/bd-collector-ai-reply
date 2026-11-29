"""Build the Windows x64 installer and the update command for existing Mac installations."""
import base64
import gzip
import hashlib
import io
import json
import os
import tarfile
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / "outputs"
OLD, NEW = "0.9.137", "0.9.138"
PACKAGE = "BD-Windows-{}-完整安装包-x64.zip"
RUNTIME_HASH = "86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6"
GUIDE = (
    "\r\n0.9.138 买样返款跟进\r\n"
    "打开达人聊天侧栏，可查看和人工修改买样返款进度。标记转人工的达人由人工跟进。\r\n"
    "每台电脑在对应店铺展开「同意买样后 · 商品与购物车示例」，填写三个不同商品的完整链接或 ID，"
    "上传购物车示例图，点「保存本店指引」。\r\n"
    "达人同意买样后，发送顺序为感谢说明、三张商品卡、三条购物车及退款说明、示例图。"
    "发送状态待核对时请先查看本轮聊天记录。\r\n"
)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def versioned(data):
    return data.replace(b"0.9.137-scenes", b"0.9.138-progress").replace(OLD.encode(), NEW.encode())


def load_bundle():
    prefix = f"BD-Setup-{OLD}/"
    with ZipFile(OUTPUT / PACKAGE.format(OLD)) as z:
        files = [p for p in z.namelist() if not p.endswith("/")]
        assert len(files) == len(set(files)) and all(p.startswith(prefix) for p in files)
        return {p[len(prefix):]: z.read(p) for p in files}


def release_overlays():
    overlays = {}

    def put(source, target):
        if target in overlays:
            raise ValueError(f"Duplicate overlay for {target}")
        overlays[target] = versioned(source.read_bytes())

    for folder, destinations in [
        ("shared", ["extension", "outputs/service"]),
        ("extension", ["extension"]),
        ("service", ["outputs/service"]),
    ]:
        for f in sorted((HERE / folder).rglob("*")):
            if f.is_file() and f.suffix in {".js", ".json", ".html", ".cjs"}:
                for dest in destinations:
                    put(f, dest + "/" + f.relative_to(HERE / folder).as_posix())
    return overlays


def build_mac(app_archive, version=NEW, title="买样返款进度与连续发送"):
    base = OUTPUT / "安装0.9.134_佣金报名与商品申请.command"
    marker = b"\n# BD_PAYLOAD\n"
    bootstrap, encoded = base.read_bytes().rsplit(marker, 1)
    previous = base64.b64decode(encoded)
    assert bootstrap.count(sha(previous).encode()) == 1
    mac_service = "outputs/BD监控-0.9.127/"
    with ZipFile(io.BytesIO(previous)) as old:
        files = {name: old.read(name) for name in (
            "outputs/启动本机BD回复服务.command", "outputs/配置豆包 API Key.command",
            "work/doubao-09132/ark-key-dialog.py",
        )}
    with tarfile.open(fileobj=io.BytesIO(app_archive), mode="r:gz") as app:
        for member in app:
            if not member.isfile():
                continue
            name = member.name
            if name.startswith("extension/"):
                destination = name
            elif name.startswith("outputs/service/") and name.endswith((".js", ".cjs", ".html")):
                destination = mac_service + name.removeprefix("outputs/service/")
            else:
                continue
            data = app.extractfile(member).read()
            if name == "extension/ai-background.js":
                data = data.replace(b"Start.cmd", "启动本机BD回复服务.command".encode())
            files[destination] = data
    packed = io.BytesIO()
    with ZipFile(packed, "w") as archive:
        for name, data in sorted(files.items()):
            archive.writestr(name, data, compress_type=ZIP_DEFLATED)
    payload = packed.getvalue()
    bootstrap = bootstrap.replace(b"0.9.134", version.encode()).replace(sha(previous).encode(), sha(payload).encode())
    command = OUTPUT / f"安装{version}_{title}.command"
    with tempfile.NamedTemporaryFile(dir=OUTPUT, delete=False) as f:
        temp = Path(f.name)
    try:
        temp.write_bytes(bootstrap + marker + base64.encodebytes(payload))
        temp.chmod(0o755)
        with ZipFile(io.BytesIO(base64.b64decode(temp.read_bytes().rsplit(marker, 1)[1]))) as check:
            assert check.testzip() is None and json.loads(check.read("extension/manifest.json"))["version"] == version
        os.replace(temp, command)
    finally:
        temp.unlink(missing_ok=True)
    print(f"{command}\nSHA256 {sha(command.read_bytes())}")


def package(bundle, overlays, old, new, versioned, guide_text, title):

    old_archive = bundle["application.tar.gz"]
    installer = bundle["install.cjs"]
    runtime = bundle["runtime/node.exe"]
    assert runtime.startswith(b"MZ") and sha(runtime) == RUNTIME_HASH
    assert sha(old_archive).encode() in installer and RUNTIME_HASH.encode() in installer
    guide = versioned(bundle["使用说明.txt"]) + guide_text.encode()
    output = io.BytesIO()
    with tarfile.open(fileobj=io.BytesIO(old_archive), mode="r:gz") as original, \
            gzip.GzipFile(fileobj=output, mode="wb", mtime=0) as gz, \
            tarfile.open(fileobj=gz, mode="w") as updated:
        for member in original:
            if not member.isfile():
                updated.addfile(member)
                continue
            name = member.name
            data = original.extractfile(member).read()
            if name in overlays:
                data = overlays.pop(name)
            elif name.startswith(("extension/", "outputs/service/")) and name.endswith((".js", ".json", ".html")):
                data = versioned(data)
            elif name == "使用说明.txt":
                data = guide
            if name == "extension/manifest.json":
                assert json.loads(data)["version"] == new
            member.size = len(data)
            updated.addfile(member, io.BytesIO(data))
        for name, data in sorted(overlays.items()):
            member = tarfile.TarInfo(name)
            member.size = len(data)
            member.mode = 0o644
            updated.addfile(member, io.BytesIO(data))
    bundle["application.tar.gz"] = output.getvalue()
    installer = versioned(installer).replace(sha(old_archive).encode(), sha(output.getvalue()).encode())
    for op in (b">", b"==="):
        guard = b"parts[2]" + op + old.split(".")[-1].encode()
        assert installer.count(guard) == 1
        installer = installer.replace(guard, b"parts[2]" + op + new.split(".")[-1].encode())
    assert f"manifest.version!=='{new}'".encode() in installer
    bundle.update({"install.cjs": installer, "Install.ps1": versioned(bundle["Install.ps1"]), "使用说明.txt": guide})
    target = OUTPUT / PACKAGE.format(new)
    prefix = f"BD-Setup-{new}/"
    with tempfile.NamedTemporaryFile(dir=target.parent, suffix=".tmp", delete=False) as temp:
        staged = Path(temp.name)
    try:
        with ZipFile(staged, "w") as z:
            for name, data in bundle.items():
                compression = ZIP_STORED if name.endswith(".gz") else ZIP_DEFLATED
                z.writestr(prefix + name, data, compress_type=compression)
        with ZipFile(staged) as z:
            assert z.testzip() is None and all(z.read(prefix + p) == b for p, b in bundle.items())
        staged.chmod(0o644)
        os.replace(staged, target)
    finally:
        staged.unlink(missing_ok=True)
    print(f"{target}\nSHA256 {sha(target.read_bytes())}")
    if title is not None:
        build_mac(output.getvalue(), new, title)


if __name__ == "__main__":
    package(load_bundle(), release_overlays(), OLD, NEW, versioned, GUIDE, "买样返款进度与连续发送")
