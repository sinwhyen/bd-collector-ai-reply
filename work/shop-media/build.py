"""Package shop-scoped images into both release targets over 0.9.138."""
from pathlib import Path
from zipfile import ZipFile
import importlib.util

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('bd_release', HERE.parent / 'progress-card/build.py')
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
old, new = '0.9.138', '0.9.139'

def versioned(data):
    return data.replace(b'0.9.138-progress', b'0.9.139-stage-media').replace(old.encode(), new.encode())

with ZipFile(release.OUTPUT / release.PACKAGE.format(old)) as archive:
    assert archive.testzip() is None
    bundle = {n.split('/',1)[1]: archive.read(n) for n in archive.namelist() if not n.endswith('/')}
overlays = {}
for file in (HERE/'extension').rglob('*'):
    if file.is_file() and file.suffix in {'.js','.json','.html','.png'}:
        data=file.read_bytes()
        overlays[file.relative_to(HERE).as_posix()]=data if file.suffix=='.png' else versioned(data)
assert sum(name.endswith('.png') for name in overlays)==10
guide = ('\r\n菲律宾箱包店阶段发图\r\n在 Bao Daren PH 的选品设置中保存三个商品链接，即可使用内置加购图。'
         '收到购物车图，核对三件商品、运费与小计后，在买样返款进度卡点击「核对后发领券指引」。'
         '券后金额使用文字提醒。订单和评价截图按需示范，遇到退款或佣金疑虑每轮各选一张案例。\r\n')
release.package(bundle,overlays,old,new,versioned,guide,'菲律宾箱包阶段发图')
