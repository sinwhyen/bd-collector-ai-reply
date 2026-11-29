"""Build matching browser and service updates from the last verified Windows release."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
spec = spec_from_file_location("release", HERE.parent / "progress-card" / "build.py")
release = module_from_spec(spec)
spec.loader.exec_module(release)
old, new = "0.9.156", "0.9.157"


def versioned(data):
    return data.replace(old.encode(), new.encode())


if __name__ == "__main__":
    prefix = f"BD-Setup-{old}/"
    with ZipFile(release.OUTPUT / release.PACKAGE.format(old)) as bundle:
        assert bundle.testzip() is None
        files = {name.removeprefix(prefix): bundle.read(name)
                 for name in bundle.namelist() if not name.endswith("/")}
    overlays = {path.relative_to(HERE).as_posix(): versioned(path.read_bytes())
                for folder in ["extension", "outputs/service"]
                for path in (HERE / folder).glob("*.js")}
    release.package(files, overlays, old, new, versioned,
                    "\r\n资质审核增加成交、履约和视频播放量的组合条件。\r\n",
                    "新增资质通过条件")
