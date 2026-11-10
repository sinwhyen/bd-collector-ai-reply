from pathlib import Path
import json,subprocess,zipfile,shutil,xml.etree.ElementTree as ET
w=Path('work/vn-bags');out=Path('outputs/越南箱包话术库_BaoDarenVN_2026-11-03');p=Path('outputs/bd-collector-step1-0.9.47');t=out/'工具';S=json.loads((w/'final-summary.json').read_text());V=json.loads((w/'evaluation.json').read_text());E=json.loads((w/'entries.json').read_text())
report='''# Bao Daren VN 越南箱包：数据整理与回测

## 数据概况

本地来源：肖巧玉_越南箱包_2026-11-03.json。94段对话、94个不同creatorName；原始13071条消息（BD8418、达人2655、system1725、unknown273）。norm.js整理后12931条。BD消息发送者标签Bao Daren VN出现5467次，与全部记录的shopName一致。

可解析/推算日期：2025-11-01 16:28至2026-10-30 17:57。没有年份、星期或相对日期的，沿用原msgutil.js按updatedAt推算，不宣称全部都有明确完整时间戳；原文件命名日期不是最后一条聊天日期。

达人非纯媒体文本2451条：越南语1886（76.9%）、英文128（5.2%）、混合116（4.7%）、其他321（13.1%）。按越南语字母、无声调常用词与英文词表做启发式分类；OK等英语短答计英文，数字、表情、无法辨识短答等可能归其他，非按人数或人工逐条鉴定。比例四舍五入不一定合计100%。

结果标签：已返款81段、已发货13段。它们是导出标注，不将同意合作、寄样或已发货当作实际成交，不推算销量和GMV。

## 新话术库

本店VN独立库32条，均逐条回查来自已返款标注对话的BD原话，不混用其他店的商品、币种、佣金或寄样承诺。每条有阶段、场景、原话、中文意思、备注和en；31条英文为AI翻译并整行标黄，1条英文从双语原话中摘取，需越南BD校对。

七步覆盖：开场6、介绍合作7、寄样8、收集地址0、发货跟进1、催发视频5、复购/长期合作5。成功标注对话中找到2条地址相关BD消息，但未找到可安全直接复用的通用收集地址原话，因此保留缺口，不虚构。寄样阶段包括已确认用券选款流程；例如三件选品模板仅用于双方已约定三件方案，不代表全店统一条件。

FOLLOW只给礼貌询问意愿/困难的手动候选；先确认合作与真实收货，再跟进拍摄。NEXT沿用现有编号结构。本版不增加自动发送频率，不照搬历史密集催促。

## 箱包特有问题

- C028明确问有没有防水款；BD当时提到第一款、第三款，但未能在通用文字中可靠锁定SKU，不能推广为所有款防水。
- C039反馈红色包材质不好、上镜不好并询问退回；历史BD建议填入物品、整理褶皱。只能作为历史应对线索，不能认定一定是运输造成，更不能保证整理即可修复。
- 有多段款式/颜色选择沟通，适合用选款话术推进；不据此保证库存。
- 尺寸/容量、手机/平板/电脑/A4能否装入，没有足够可复用且对应款号的参数证据。重量、肩带、调节、五金及舒适度关键词线索也不足以形成可靠性能结论。均返回人工核实，不自行生成确定参数。
- 拍摄相关可复用内容是询问时间、是否遇到困难、逐款拍摄与视频链接跟进；不把不同历史视频数量写成统一政策，不新增投流或时效承诺。
- 价格与运费分别拦截为人工核实，不拿历史金额回答今天的价格或运费。支持越南语、英文、混合表达及无声调越南语；有声调文本不盲目折叠，避免把“mẫu（样品）”和“màu（颜色）”混成同一词。

## 回测方法与结果

先用交接norm.js整理，再去Bao Daren VN标签和未识别的带逗号星期行；unknown273条不强行当达人；token关键词消息整条排除。进一步清理后回测输入12229条消息，匿名会话C001起；这些处理文件只在本地，未交付或打包。

算法沿用eval.js：达人连续发言结束后，后面存在BD回复时计候选轮次；取下一条BD文本，规范空白后与库原话开头28字符做前缀匹配。能映射到话术编号的计known有效样本；前三推荐含该编号计hit。

- 总对话94。
- 候选应答轮次1825。
- 有效回测样本72，仅占候选3.95%。
- 前三命中18。
- 前三命中率18/72=25.0%。
- 有推荐1272/1825=69.7%，这是覆盖率，不是语义正确率。

此数据同时用于整理/调规则和回测，为样本内回顾性评估，未做独立盲测，25.0%偏低、有效样本有限，不能当成熟质量结论。未命中也不能直接认定原话术效果差；历史下一条BD可能是重复活动、评价相关、个人信息、短答或不合适的回复。本版没有为抬高指标把这些重新收录。

72个有效样本中54个未命中，按达人文本启发式分类：其他短答/未覆盖25、通用同意/问候/确认24、返款佣金收款3、样品选款1、视频素材1。该分类不是人工语义评分；历史下一条没有映射到本库的1753轮不计入有效分母。

旧TH、PH、MY三个店对原回测数据逐轮比较：40/246/243段，528/3564/3565轮，推荐对象完全相同，合计7657轮。现有五家店的SHOPS对象逐项一致，编号和原规则未改。

## 敏感内容与排除

C001、2026-08-30、1条消息命中token关键词，未发现凭据赋值/长令牌结构；按要求保守整条剔除，不展示原文。不能据此认定账户泄露。检查消息、媒体文本、记录附加字段及导出其他文本，没有发现其他匹配；二进制图片缩略图不作为文字扫描对象。

不收录好评/五星/评价返现、真实达人用户名/昵称、电话、地址、账号、邮箱和链接。已对新32条本地原文及英文检查源数据中的达人标识，未发现命中。过期活动、跨店/跨语复制、无法确认的商品性能和承诺不进入本库。

所有数据处理、规则回测与Excel生成均在本地完成，本次没有调用外部模型、没有发送真实消息。插件ZIP不含源JSON、去图副本、normalized/eval数据、.env、Key或调试日志。

## 插件接入与验收

新版本0.9.47，基于0.9.46复制，旧版目录不动。VN通过后台店名Bao Daren VN识别，未知店名不按国家套用；已有手动选店与按shop_id保存选择继续使用。界面显示“越南箱包店 · Bao Daren VN”，支持本地语/英文填入，绝不自动发送。

本次越南店仅启用本地规则推荐，VN的自动AI补位及AI再想想不会发请求；UI明确提示待确认接入。当前任务没有授权扩大历史数据向外部模型的发送，因此没有改正在运行的AI服务器，也没有实施此前待确认的作战手册/RAG任务。其他店已有AI流程保持原样。

本地验证：六店隔离、未知店/国家冲突、5条越南语/英文/混合/无声调用例、6类人工边界、32条成功来源与英文/隐私检查通过。实际推荐UI函数在mock DOM下验证手动选库、config恢复、本地语英文只填框不发送；13组原邀请/采集/联系人搜索/图片/商品/看门狗等模拟回归通过。全部交付JS通过node --check，Excel四表渲染、公式缓存、错误扫描和ZIP CRC检查完成。

尚未在真实Chrome/TikTok安装测试；真实后台需确认店名识别、手动保存、刷新恢复以及双语填入。

## 需越南BD确认

1. 英文31条AI译文的语气、称呼与商品术语。
2. 尺寸、容量、防水、材质、重量、肩带、五金、舒适度和具体SKU的对应，不把历史一句回答当现行规格。
3. 现行合作条件、三件选品是否适用、每件视频数量、优惠/佣金有效期及真实客服/物流状态。
4. 提供已验证、安全的收集地址流程原话，补齐第4阶段。
5. 后续先给补充样本做越南语人工评估，再决定能否作为高频使用库；不要只凭本次25%字面回测判断成交效果。
'''
(out/'回测与数据报告.md').write_text(report)
helper=(w/'clean_eval.cjs').read_text().replace("const C=JSON.parse(fs.readFileSync('work/vn-bags/local-conv-norm.json'));", "if(!process.argv[2]||!process.argv[3])throw Error('用法：node prepare_eval.js norm.json eval.json');const C=JSON.parse(fs.readFileSync(process.argv[2]));").replace("fs.writeFileSync('work/vn-bags/local-conv-eval.json',JSON.stringify(conv));", "fs.writeFileSync(process.argv[3],JSON.stringify(conv));")
(t/'prepare_eval.js').write_text(helper)
(t/'越南维护说明.md').write_text('''# 越南箱包库维护\n\nlib_vn.py为L及EN/EN_SOURCE，rules_vn.py为规则/跟进/NEXT，genlib2.py和tpl2.js已加入VN、店铺元信息、按店名识别、人工边界及无声调兼容。原五店内容保留，新增条目只追加。英文31条待越南BD校对。\n\n生成：python3 genlib2.py reply-lib.js。\n\n回测数据仅放本地：\nnode norm.js /本地原始.json /本地norm.json\nnode prepare_eval.js /本地norm.json /本地eval.json\nnode eval.js /本地eval.json VN\n\nprepare_eval会去标签、排除unknown和凭据类关键词消息，匿名化会话编号；输出仍含私人聊天，不要分发或打包。第4阶段保持缺口，不虚构地址收集要求。\n''')
notes='''\n\n# 0.9.47 越南箱包独立话术库\n\n新增VN：Bao Daren VN，32条本店原话，每条都有英文/中文。31条英文AI翻译待越南BD校对，1条摘取原文英文段。店铺名精确识别，未知时手动选择“越南箱包店 · Bao Daren VN”，按shop_id保存，语言偏好按店隔离。\n\n本地回测18/72=25.0%，是有限的样本内字面命中率；不作为最终语义质量或成交效果结论。商品参数、防水、运费、返款及数量等需人工核实。收集地址阶段没有可安全直接复用原话，不编造。\n\nVN本次仅启用本地规则推荐，AI接入待确认，不向外部模型发VN请求；其他店已有AI不改。没有上传历史聊天或调用付费模型。本次不实施待确认的作战手册/RAG功能。\n\n更新：覆盖原Chrome加载目录，重新加载扩展，刷新TikTok及侧边栏，不卸载重装。旧0.9.46未改。\n'''
with(p/'使用说明.md').open('a')as f:f.write(notes)
# All unchanged runtime modules must match prior version exactly.
changed=[]
for f in p.iterdir():
 if f.is_file()and f.read_bytes()!=(Path('outputs/bd-collector-step1-0.9.46')/f.name).read_bytes():changed.append(f.name)
assert set(changed)=={'manifest.json','content.js','reply-lib.js','使用说明.md'},changed
for f in list(p.glob('*.js'))+list(t.glob('*.js')):subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
with zipfile.ZipFile('outputs/bd-collector-step1-0.9.47.zip','w',zipfile.ZIP_DEFLATED)as z:
 for f in sorted(p.iterdir()):assert f.is_file();z.write(f,f.relative_to(p.parent))
with zipfile.ZipFile('outputs/bd-collector-step1-0.9.47.zip')as z:
 assert z.testzip()is None
 assert len([n for n in z.namelist()if n.endswith('.json')])==1
 assert not any(any(x in n for x in ['.env','肖巧玉','local-conv','ai-log','node_modules'])for n in z.namelist())
shutil.copy2(p/'reply-lib.js',out/'reply-lib.js')
for f in out.glob('*.inspect.ndjson'):f.unlink()
book=out/'越南箱包店话术库_Bao Daren VN_2026-11-03.xlsx';ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(book)as z:
 assert z.testzip()is None
 sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'));cells={c.attrib['r']:c for c in sheet.findall('.//m:c',ns)}
 assert abs(float(cells['B34'].find('m:v',ns).text)-.25)<1e-10
 for f in z.namelist():
  if f.startswith('xl/worksheets/sheet')and f.endswith('.xml'):assert not any(c.attrib.get('t')=='e'for c in ET.fromstring(z.read(f)).findall('.//m:c',ns))
(out/'插件更新与验收.md').write_text('''# 0.9.47更新\n\n差异文件：manifest.json、content.js、reply-lib.js、使用说明.md。旧版不动。VN独立库及识别；保留现有手动选择保存。VN本次不新增外部AI调用。其他运行模块逐字节未改。\n\n验收：Mình muốn lấy mẫu thử→首条9；Tôi chọn màu nào?→首条10；Can I get a coupon?→首条13；Mình đã đăng video rồi, link đây→首条20；co mau nao khong→首条10。防水、手机电脑容量、运费、价格、未收货和拒绝合作等返回人工确认。\n\n六店名称隔离/未知店拦截通过；旧五店库对象相同；旧三店7657轮推荐结果相同；13组运行回归mock通过；手动选择config恢复、本地语英文只填框验证通过。所有交付JS语法、Excel四表及ZIP检查通过。真实后台仍需安装后验收。\n\n安装：覆盖Chrome原加载目录→扩展页面重新加载→刷新TikTok及侧边栏；不要卸载重装。回滚时恢复0.9.46文件到同一目录，再重新加载并刷新页面。\n''')
print(json.dumps({'version':'0.9.47','changes':changed,'templates':32,'top3':'18/72=25.0%','zip':'outputs/bd-collector-step1-0.9.47.zip','workbook':str(book)},ensure_ascii=False,indent=2))
