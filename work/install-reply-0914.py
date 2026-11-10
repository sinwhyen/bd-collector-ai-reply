from pathlib import Path
import json,shutil,hashlib,zipfile
src=Path('/Users/yunfankuajing/Downloads/bd-collector-step1-0.9.13');dst=Path('outputs/bd-collector-step1-0.9.14');shutil.copytree(src,dst)
shutil.copy2('outputs/library-update/给Code_推荐回复_补充晶晶+欧阳/reply-lib.js',dst/'reply-lib.js')
p=dst/'manifest.json';d=json.loads(p.read_text());d['version']='0.9.14';p.write_text(json.dumps(d,ensure_ascii=False,indent=2))
p=dst/'content.js';s=p.read_text().replace("'TH' / 'PH' / null", "'TH' / 'PH' / 'MY' / null").replace("rp.shop === 'PH' ? '菲律宾' : '泰国'", "({ TH: '泰国', PH: '菲律宾', MY: '马来西亚' }[rp.shop] || rp.shop)");p.write_text(s)
p=dst/'popup.js';s=p.read_text().replace("['TH', 'PH'].map", "['TH', 'PH', 'MY'].map").replace('TH|PH','TH|PH|MY').replace("lib === 'PH' ? '菲律宾' : '泰国'", "({ TH: '泰国', PH: '菲律宾', MY: '马来西亚' }[lib] || lib)")
s=s.replace("shop = 'TH' / 'PH'", "shop = 'TH' / 'PH' / 'MY'").replace('// 两个店的编号', '// 三个店的编号');s=s.replace("replyShopName(e), lib, e.creator", "replyShopName(e), ({ TH: '泰国', PH: '菲律宾', MY: '马来西亚' }[lib] || lib), e.creator");p.write_text(s)
p=dst/'使用说明.md';p.write_text(p.read_text()+'''\n## 推荐回复话术库（2026-11-01，插件0.9.14）\n- 泰国店86条（新增83–86），菲律宾店73条（新增70–73），马来西亚店69条（新增66–69）。已有编号保持不变。\n- 推荐框支持“马来西亚店话术库”，推荐记录按TH/PH/MY区分，导出显示对应国家。\n- 配套Excel中标黄的11条AI翻译仍在校对中，需当地BD校对后再用；另1条沿用来源马来语原话。插件本轮仅集成推荐库，不修改采集、发送、监控或详情功能。\n- 更新：覆盖原插件文件夹→chrome://extensions点击刷新→刷新TikTok后台页面。不要删除插件重装，以免本机数据丢失。\n''')
changed=[p.name for p in dst.iterdir() if p.is_file() and p.read_bytes()!=(src/p.name).read_bytes()];assert set(changed)=={'reply-lib.js','manifest.json','content.js','popup.js','使用说明.md'},changed
Path('work/0914-diff.json').write_text(json.dumps(changed,ensure_ascii=False))
with zipfile.ZipFile('outputs/bd-collector-step1-0.9.14.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in dst.rglob('*'):
  if p.is_file():z.write(p,p.relative_to(dst.parent))
print('只改动：',changed)
