"""Add the approved refund wording to the existing reply materials."""
from pathlib import Path
from zipfile import ZipFile
import importlib.util
import io
import tarfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('bd_release', HERE.parent / 'progress-card/build.py')
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
old, new = '0.9.141', '0.9.142'

def versioned(data):
    return data.replace(old.encode(), new.encode())

with ZipFile(release.OUTPUT / release.PACKAGE.format(old)) as z:
    assert z.testzip() is None
    bundle = {n.split('/', 1)[1]: z.read(n) for n in z.namelist() if not n.endswith('/')}

name = 'outputs/service/stage1-materials.js'
with tarfile.open(fileobj=io.BytesIO(bundle['application.tar.gz'])) as app:
    source = versioned(app.extractfile(name).read()).decode()
guidance = (HERE.parent / 'current-turn-09141/refund-confirmation.js').read_text()
anchor = 'function createMaterials('
assert source.count(anchor) == 1 and 'function refundConfirmationGuidance' not in source
source = source.replace(anchor, guidance + '\n' + anchor)
anchor = ' const reductions={'
assert source.count(anchor) == 1
source = source.replace(anchor, """ const refundGuidance = refundConfirmationGuidance(rows, decision);
 if (refundGuidance) {
  businessInstructions += '\\n' + refundGuidance;
  if (shop === 'PH' || shop === 'PH_SWIM') {
   businessInstructions += " 菲律宾店参考表达（按实际已知信息调整；已有完整资料只需确认是否沿用，已登记或付款的不重新登记或计时）：Thank you for filming the videos and sharing your feedback. I know this took time, and I really appreciate it! Could you confirm whether the details you just sent are for the GCash or Maya account you’d like us to refund? Once we’ve verified your videos and payout details, we’ll register your refund, and you’ll receive it within 24 hours. I’ll follow up personally and message you as soon as the transfer is made.";
  }
 }
""" + anchor)
release.package(bundle, {name:source.encode()}, old, new, versioned,
                '\r\n0.9.142：加入核实收款资料、登记返款及安抚达人的参考话术。\r\n', '返款确认话术')
