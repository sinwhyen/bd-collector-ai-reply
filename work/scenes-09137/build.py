"""Package the reviewed scenario rules with the last Windows x64 release."""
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
OLD, NEW = "0.9.136", "0.9.137"
PACKAGE = "BD-Windows-{}-完整安装包-x64.zip"
RUNTIME_HASH = "86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6"
GUIDE = (
    "\r\n本次话术更新\r\n"
    "通用场景和店铺差异 v3 已随包安装。店铺匹配后，规则推荐和 AI 使用对应店铺的规则。"
    "覆盖升级后，重新加载原插件并刷新聊天页。\r\n"
    "可在一次已有的买样返款对话里点「准备发送内容预览」核对规则，此操作不调用模型。\r\n"
)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def versioned(data):
    return data.replace(b"0.9.136-restart", b"0.9.137-scenes").replace(OLD.encode(), NEW.encode())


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
    mirrors = {"decision-layer.js", "stage1-context.js", "buy-sample-flow.js", "creator-intent.js",
               "scene-routing-v3.js", "scene-evidence-v3.js"}
    for name in sorted(mirrors):
        put(HERE / "extension" / name, "outputs/service/" + name)
    for prefix in ["extension/", "outputs/service/"]:
        assert prefix + "scene-rules-v3.js" in overlays
    return overlays


def build():
    bundle = load_bundle()
    old_archive = bundle["application.tar.gz"]
    installer = bundle["install.cjs"]
    runtime = bundle["runtime/node.exe"]
    assert runtime.startswith(b"MZ") and sha(runtime) == RUNTIME_HASH
    assert sha(old_archive).encode() in installer and RUNTIME_HASH.encode() in installer
    guide = versioned(bundle["使用说明.txt"]) + GUIDE.encode()
    overlays = release_overlays()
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
                assert json.loads(data)["version"] == NEW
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
        guard = b"parts[2]" + op + b"136"
        assert installer.count(guard) == 1
        installer = installer.replace(guard, b"parts[2]" + op + b"137")
    assert b"manifest.version!=='0.9.137'" in installer
    bundle.update({"install.cjs": installer, "Install.ps1": versioned(bundle["Install.ps1"]), "使用说明.txt": guide})
    target = OUTPUT / PACKAGE.format(NEW)
    prefix = f"BD-Setup-{NEW}/"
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


if __name__ == "__main__":
    build()
