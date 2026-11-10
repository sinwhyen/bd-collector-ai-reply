from pathlib import Path
import json,zipfile
b=Path('outputs/bd-collector-step1');p=b/'content.js';s=p.read_text();s=s.replace('  const parseBatch = value => {', "  const cleanBatchCell = value => String(value || '').replace(/[\\u200b-\\u200f\\u2060\\ufeff]/g, '').replace(/[\\u00a0\\u3000]/g, ' ').trim();\n  const parseBatch = value => {")
s=s.replace("const columns = line.split('\\t').map(value => value.trim());", "const normalized = line.replace(/[\\u200b-\\u200f\\u2060\\ufeff]/g, '').replace(/[\\u00a0\\u3000]/g, ' ');\n      const columns = (normalized.includes('\\t') ? normalized.split('\\t') : normalized.trim().split(/ {2,}/)).map(cleanBatchCell);")
s=s.replace("rows.push({ name, rawType:", "rows.push({ name, original: line, rawType:")
s=s.replace("const typeValue = mappings.get(item.rawType) || item.rawType;", "const rawType = cleanBatchCell(item.rawType), rawState = cleanBatchCell(item.rawState);\n    const typeValue = cleanBatchCell(mappings.get(rawType) || rawType);")
s=s.replace("const stateValue = mappings.get(item.rawState) || item.rawState;", "const stateValue = cleanBatchCell(mappings.get(rawState) || rawState);")
s=s.replace('    if (!state) return;\n    const success', '''    const preview = root.querySelector('.batchParsePreview');
    if (preview) {
      preview.replaceChildren();
      const [defaultType, defaultState] = root.querySelector('.batchDefaultState').value.split('|');
      for (const row of parseBatch(root.querySelector('.batchNames').value).slice(0,5)) {
        const effective = !row.rawState && defaultState ? { ...row, rawType: row.rawType || defaultType, rawState: defaultState } : row;
        const parsed = batchAnnotation(effective, root.querySelector('.batchMapping').value);
        const line = document.createElement('div');
        line.textContent = [row.name, parsed.type, parsed.state || '留空', parsed.note || '识别成功'].join(' | ');
        if (parsed.note) { line.style.color = '#c62828'; line.textContent += ' | 原始文字：' + row.original; }
        preview.appendChild(line);
      }
    }
    if (!state) return;
    const success''')
s=s.replace('    names.addEventListener(\'input\', () => batchRender(root));', "    names.addEventListener('input', () => batchRender(root));\n    root.querySelector('.batchDefaultState').addEventListener('change', () => batchRender(root));\n    root.querySelector('.batchMapping').addEventListener('input', () => batchRender(root));")
s=s.replace('<div class="batchCount">共 0 个</div>', '<div class="batchCount">共 0 个</div><div class="batchParsePreview" style="font-size:12px;white-space:pre-wrap"></div>')
s=s.replace("(autoAnnotation?.state || (autoAnnotation?.hasColumns ? '' : '待判断'))", "(autoAnnotation ? autoAnnotation.state : '待判断')")
p.write_text(s)
p=b/'status-config.js';s=p.read_text().replace("'免费样品': ['已发货'", "'免费样品': ['破冰', '已发货'");p.write_text(s)
p=b/'manifest.json';d=json.loads(p.read_text());d['version']='0.8.35';p.write_text(json.dumps(d,ensure_ascii=False,indent=2))
with zipfile.ZipFile('outputs/bd-collector-step1-0.8.35.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in b.iterdir():z.write(p,'bd-collector-step1/'+p.name)
