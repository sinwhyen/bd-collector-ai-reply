"""Build matching browser and service updates from the last verified Windows release."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
spec = spec_from_file_location("release", HERE.parent / "progress-card" / "build.py")
release = module_from_spec(spec)
spec.loader.exec_module(release)
old, new = "0.9.145", "0.9.146"


def versioned(data):
    return data.replace(old.encode(), new.encode())


if __name__ == "__main__":
    prefix = f"BD-Setup-{old}/"
    with ZipFile(release.OUTPUT / release.PACKAGE.format(old)) as bundle:
        assert bundle.testzip() is None
        files = {name.removeprefix(prefix): bundle.read(name)
                 for name in bundle.namelist() if not name.endswith("/")}
    files['使用说明.txt'] = files['使用说明.txt'].replace(
        '每次处理后按所选时间顺序重新查找'.encode(), '最近优先每次重新查找，最早优先从当前位置向上继续'.encode())
    overlays = {path.relative_to(HERE).as_posix(): versioned(path.read_bytes())
                for folder in ["extension", "outputs/service"]
                for path in (HERE / folder).glob("*.js")}
    release.package(files, overlays, old, new, versioned,
                    "\r\n选择「最早优先」后，插件定位到未回复列表底部，逐条向上回复。勾选「忽略星标达人」会跳过星标。\r\n",
                    "从最早未回复逐条向上")
