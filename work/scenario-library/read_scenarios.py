#!/usr/bin/env python3
"""读《BD回复场景库》xlsx → 规范化的场景 JSON（只用 Python 标准库，表格以后增加内容时重新运行即可）。

用法：python3 -I read_scenarios.py 场景库.xlsx 输出.json
处理：
- 按表头名字取列（列顺序变了也能读）；
- 编号重复（如两个 B01）时，用「编号 + 场景名称」区分，内部 key 加 -2、-3；
- 旧版格式的行（「识别信号（必须有）」写在「所属阶段」里、反面例子写在「参考话术2」里）自动挪回去；
- 状态为空按「启用」（测试期，负责人 2026-11-08 确认）；「草稿」「停用」不给 AI；
- =DISPIMG(...) 是表格里嵌的图片，读不到，记为 image 引用，提示人工发图。
"""
import json, re, sys, zipfile, hashlib
import xml.etree.ElementTree as ET

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}


def read_xlsx(path):
    z = zipfile.ZipFile(path)
    shared = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS):
            shared.append(''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])))
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    target = {r.get('Id'): r.get('Target') for r in rels}
    sheets = {}
    for s in wb.find('m:sheets', NS):
        rid = s.get('{%s}id' % NS['r'])
        p = target[rid].lstrip('/')
        p = p if p.startswith('xl/') else 'xl/' + p
        rows = []
        for row in ET.fromstring(z.read(p)).iter('{%s}row' % NS['m']):
            cells = {}
            for c in row.findall('m:c', NS):
                ref = c.get('r'); col = 0
                for ch in re.match(r'[A-Z]+', ref).group(0):
                    col = col * 26 + ord(ch) - 64
                t = c.get('t'); v = c.find('m:v', NS); f = c.find('m:f', NS); val = ''
                if t == 's' and v is not None: val = shared[int(v.text)]
                elif t == 'inlineStr': val = ''.join(x.text or '' for x in c.iter('{%s}t' % NS['m']))
                elif v is not None: val = v.text or ''
                if f is not None and 'DISPIMG' in (f.text or ''): val = '=DISPIMG(' + (re.search(r'"(ID_[0-9A-F]+)"', f.text or '') or [None, ''])[1] + ')'
                elif t == 'str' and 'DISPIMG' in val: pass
                cells[col - 1] = val
            if cells:
                rows.append([cells.get(i, '') for i in range(max(cells) + 1)])
        sheets[s.get('name')] = rows
    return sheets


CN = {'一': 1, '二': 2, '三': 3, '四': 4, '1': 1, '2': 2, '3': 3, '4': 4}


def together(focus):
    """「参考话术1一定要和参考话术2一起发送」→ [[1, 2]]；只写「一定要和参考话术二一起发送」→ 和 1 一起"""
    groups = []
    for m in re.finditer(r'(?:参考话术([一二三四1-4]))?[^。\n，,]{0,8}?和参考话术([一二三四1-4])一起发送', focus or ''):
        a, b = CN.get(m.group(1) or '1'), CN[m.group(2)]
        groups.append(sorted({a, b}))
    return groups


def lines(v):
    return [x.strip() for x in str(v or '').split('\n') if x.strip()]


def main(src, out):
    sheets = read_xlsx(src)
    rows = [r for r in sheets['场景库'] if any(str(x).strip() for x in r)]
    head = [h.strip() for h in rows[0]]
    def col(r, name, nth=0):
        idx = [i for i, h in enumerate(head) if h == name]
        return str(r[idx[nth]]).strip() if len(idx) > nth and idx[nth] < len(r) else ''
    seen, scenarios, problems = {}, [], []
    for n, r in enumerate(rows[1:], start=2):
        sid = col(r, '场景编号')
        name = col(r, '场景名称'); stage = col(r, '所属阶段')
        if not sid:
            if name and any(col(r, k) for k in ['识别信号（必须有）', '回复重点', '是否转人工']):
                sid = 'AUTO-' + hashlib.sha1(name.encode('utf-8')).hexdigest()[:10]
                problems.append(f'第{n}行场景编号为空：生成内部编号 {sid}（{name}），原表未修改；建议以后补正式编号')
            else:
                if name: problems.append(f'第{n}行 {name}：缺编号且没有识别/回复/转人工内容，未导入')
                continue
        must, mustnot = lines(col(r, '识别信号（必须有）')), lines(col(r, '识别信号（不能有）'))
        refs = [col(r, '参考话术1'), col(r, '参考话术2'), col(r, '参考话术3', 0), col(r, '参考话术3', 1)]
        anti = col(r, '反面例子（错在哪）')
        fixed = []
        if not must and '\n' in stage:  # 旧版格式：阶段格里其实是识别信号
            parts = lines(stage); must = parts[1:] if len(parts) > 1 else parts; stage = parts[0]; fixed.append('识别信号写在「所属阶段」里，已挪回')
        refs2 = []
        for x in refs:
            if x.startswith('「') and '错在' in x:  # 旧版格式：反面例子写在参考话术里
                anti = (anti + '\n' if anti and anti != '（暂无）' else '') + x; fixed.append('反面例子写在「参考话术」里，已挪回'); continue
            if x and x != '（暂无）': refs2.append(x)
        if not any(x for x in [must, refs2, col(r, '回复重点')]):
            problems.append(f'第{n}行 {sid}：没有内容，跳过'); continue
        status = col(r, '状态') or '启用（状态为空，测试期按启用）'
        k = sid; seen[sid] = seen.get(sid, 0) + 1
        if seen[sid] > 1: k = f'{sid}-{seen[sid]}'; problems.append(f'第{n}行 编号 {sid} 重复（{name}），内部编号记为 {k}')
        refs_out = []
        for i, x in enumerate(refs2, 1):
            if x.startswith('=DISPIMG'):
                refs_out.append({'n': i, 'image': x[9:-1], 'zh': '', 'note': '表格里的图片，插件读不到，需 BD 手动发图'}); problems.append(f'{k} 参考话术{i} 是图片，需人工发送')
            else:
                refs_out.append({'n': i, 'zh': x, 'hash': hashlib.sha1(x.encode()).hexdigest()[:12]})
        focus = col(r, '回复重点')
        scenarios.append({'key': k, 'id': sid, 'row': n, 'type': col(r, '合作类型') or '通用', 'name': name, 'stage': stage, 'must': must, 'mustNot': mustnot,
                          'creatorSays': col(r, '达人常见原话'), 'forbidden': lines(col(r, '禁止事项')), 'focus': focus, 'refs': refs_out, 'antiExample': anti,
                          'tone': col(r, '语气 / 长度'), 'market': col(r, '市场 / 语言'), 'handoff': col(r, '是否转人工'), 'next': col(r, '下一步动作'), 'related': col(r, '相关场景'),
                          'status': status, 'enabled': not re.match(r'^(草稿|停用)', status), 'together': together(focus), 'fixed': fixed})
    types = []
    for r in [x for x in sheets.get('合作类型判断', []) if any(str(v).strip() for v in x)][1:]:
        r = [str(v).strip() for v in r] + [''] * 6
        types.append({'type': r[0], 'definition': r[1], 'signals': lines(r[2]), 'exclude': lines(r[3]), 'flow': r[4], 'forbidden': lines(r[5])})
    guide = {str(r[0]).strip(): str(r[1]).strip() for r in sheets.get('填写说明', [])[1:] if len(r) > 1 and str(r[0]).strip()}
    data = {'source': src.split('/')[-1], 'shop': 'PH', 'scenarios': scenarios, 'types': types, 'guide': guide, 'problems': problems}
    json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'场景 {len(scenarios)} 个（给 AI 的 {sum(s["enabled"] for s in scenarios)} 个），合作类型 {len(types)} 个')
    for p in problems: print('  ·', p)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
