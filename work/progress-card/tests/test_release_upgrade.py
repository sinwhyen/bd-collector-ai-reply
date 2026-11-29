"""Exercise the actual release's installer on disposable 0.9.137 and 0.9.138 directories."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from tempfile import mkdtemp
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
OUTPUTS = HERE.parents[2] / 'outputs'
sandbox = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(mkdtemp(prefix='bd138-upgrade-'))
sandbox.mkdir(exist_ok=True)
app = sandbox / '实际安装路径 BD' / 'app'

def install(version):
    release = sandbox / ('release-' + version)
    with ZipFile(OUTPUTS / f'BD-Windows-{version}-完整安装包-x64.zip') as bundle:
        bundle.extractall(release)
    folder = release / ('BD-Setup-' + version)
    subprocess.run(['node', '-e', 'require(process.argv[1]).install(process.argv[2])',
                    str(folder / 'install.cjs'), str(app)], check=True)

install('0.9.137')
service = app / 'outputs/service'
configfile = service / 'stage1-settings.json'
config = json.loads(configfile.read_text())
config['localUpgradeTest'] = 'preserve-this-setting'
configfile.write_text(json.dumps(config))
dummy = service / '.env'
dummy.write_text('FIXTURE_ONLY=sample\n')
digest = lambda p: hashlib.sha256(p.read_bytes()).digest()
saved = {file: digest(file) for file in [configfile, dummy]}
install('0.9.138')
assert all(digest(file) == value for file, value in saved.items())
assert json.loads((app / 'extension/manifest.json').read_text())['version'] == '0.9.138'
assert any(app.parent.glob('app.backup-*'))
for name in ['scene-rules-v3.js','scene-routing-v3.js','scene-evidence-v3.js','stage1-context.js','decision-layer.js','buy-sample-flow.js','creator-intent.js','progress-card.js','creator-qualification.js']:
    assert digest(app/'extension'/name) == digest(service/name), name
print('Upgrade preserved the synthetic key/settings and backed up 0.9.137. UI/service rules are byte-identical.')
print(app)
