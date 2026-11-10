from pathlib import Path
import re,json,zipfile
base=Path('outputs/bd-collector-step1')
source=(base/'content.js').read_text();m=re.search(r"  const SAMPLE_TYPES = .*?\n  };",source,re.S);config=m.group(0).strip();config=config.replace("'已拉黑']", "'已拉黑', '资质差暂不合作', '重复索要样品', '第三方']")
(base/'status-config.js').write_text("// 状态选项的唯一配置；不迁移或修改已保存记录。\n(() => {\n"+config+"\nObject.values(OUTCOMES).forEach(Object.freeze);\nObject.freeze(OUTCOMES); Object.freeze(SAMPLE_TYPES);\nglobalThis.BDC_STATUS_CONFIG = Object.freeze({ SAMPLE_TYPES, OUTCOMES });\n})();\n")
for filename in ['content.js','popup.js']:
 p=base/filename;s=p.read_text();s=re.sub(r"(?m)^\s*const SAMPLE_TYPES = .*?\n\s*};", "\n"+('  ' if filename=='content.js' else '')+"const { SAMPLE_TYPES, OUTCOMES } = globalThis.BDC_STATUS_CONFIG;",s,count=1,flags=re.S);p.write_text(s)
p=base/'manifest.json';d=json.loads(p.read_text());d['version']='0.8.34'
for c in d['content_scripts']:
 if 'content.js' in c['js']: c['js'].insert(0,'status-config.js')
p.write_text(json.dumps(d,ensure_ascii=False,indent=2))
p=base/'popup.html';s=p.read_text().replace('<script src="popup.js">','<script src="status-config.js"></script>\n  <script src="popup.js">');p.write_text(s)
p=base/'content.js';s=p.read_text();s=s.replace('<div class="batchCount">共 0 个</div>', '''<div class="batchCount">共 0 个</div>
      <label>本批状态（仅补充名单中未填写状态的行）<select class="batchDefaultState"><option value="">不指定</option>${SAMPLE_TYPES.map(type => `<optgroup label="${type}">${OUTCOMES[type].map(outcome => `<option value="${type}|${outcome}">${outcome}</option>`).join('')}</optgroup>`).join('')}</select></label>''')
s=s.replace("      batchState = { mapping:", "      const [defaultType, defaultState] = root.querySelector('.batchDefaultState').value.split('|');\n      for (const row of names) if (!row.rawState && defaultState) { row.rawType ||= defaultType; row.rawState = defaultState; }\n      batchState = { mapping:")
p.write_text(s)
with zipfile.ZipFile('outputs/bd-collector-step1-0.8.34.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in base.iterdir():z.write(p,'bd-collector-step1/'+p.name)
