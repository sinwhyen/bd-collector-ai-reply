"""Materialize the pending changes over the last release in a temporary test directory."""
from pathlib import Path
import io
import shutil
import tarfile
import tempfile
from zipfile import ZipFile

SOURCE = Path(__file__).resolve().parents[1]
release = SOURCE.parents[1] / 'outputs/BD-Windows-0.9.137-完整安装包-x64.zip'
out = Path(tempfile.mkdtemp(prefix='bd-progress-unpacked-'))
with ZipFile(release) as z, tarfile.open(fileobj=io.BytesIO(z.read('BD-Setup-0.9.137/application.tar.gz'))) as tar:
    for item in tar:
        if not item.isfile() or not item.name.startswith(('extension/', 'outputs/service/', 'outputs/BD监控-0.9.38 2/node_modules/')):
            continue
        assert '..' not in Path(item.name).parts
        dest = out / item.name
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open('wb') as f:
            shutil.copyfileobj(tar.extractfile(item), f)
for src, target in [('shared','extension'),('shared','outputs/service'),('extension','extension'),('service','outputs/service')]:
    directory = SOURCE / src
    if directory.exists():
        shutil.copytree(directory, out / target, dirs_exist_ok=True)
print(out)
