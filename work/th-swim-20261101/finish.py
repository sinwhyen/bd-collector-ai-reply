from pathlib import Path
import json,shutil,subprocess,zipfile,hashlib
w=Path('work/th-swim-20261101');out=Path('outputs/泰国泳衣话术库_FThailand_2026-11-01');p=Path('outputs/bd-collector-step1-0.9.40');tools=out/'工具';S=json.loads((w/'final-summary.json').read_text());V=json.loads((w/'evaluation.json').read_text())
s=(w/'clean_eval.cjs').read_text().replace("const C=JSON.parse(fs.readFileSync('work/th-swim-20261101/local-conv-norm.json'));", "if(!process.argv[2]||!process.argv[3])throw Error('用法: node prepare_eval.js norm.json eval.json');const C=JSON.parse(fs.readFileSync(process.argv[2]));").replace("fs.writeFileSync('work/th-swim-20261101/local-conv-eval.json',JSON.stringify(conv));", "fs.writeFileSync(process.argv[3],JSON.stringify(conv));")
(tools/'prepare_eval.js').write_text(s)
report=f'''# F Thailand 泰国泳衣：本地整理与回测报告

## 数据概况

来源：吴芳_泰国泳衣_2026-11-01.json。按records计180段，creatorName不同值180个。原始消息16,283条（BD 11,605、达人1,967、system 2,596、unknown 115）；norm.js整理后16,244条。原始messageCount不是纯文本消息数。

店铺是F Thailand：BD原始消息中发送者标签出现8,975次，180条记录的shopName均一致。标准化可解析时间范围2026-03-31 08:21至2026-11-01 16:59。有整理日期16,006条，其余238条无日期；无年份、星期及相对日期沿用msgutil.js按updatedAt推算，不宣称所有时间都来自明确完整日期。

达人非纯媒体文本1,856条：泰语1,473（79.4%）、英文210（11.3%）、泰英混合104（5.6%）、其他69（3.7%）。这是按泰文字母和至少2字母拉丁片段的启发式脚本分类，不是按人统计；文本商品卡、LINE等缩写也可能影响分类，不能视为人工语言鉴定。

成功进展对话48段：已收货8、视频已发40。其余破冰40、本月已注册21、购物车选品4、资质差暂不合作29、状态为空38。状态不等于实际销售额或已成交订单，不自行统计成交金额。

## 本店话术与七步流程

新增TH_SWIM独立库32条，本地语原话均逐条回查本店成功进展对话，未用其他店内容补空。编号1–32；现有TH86/PH73/MY69条及其编号、规则保留。英文31条为AI翻译、黄色整行待泰国BD校对；1条原来就是英文，en与原文相同。

开场4、介绍合作8、寄样6、收集地址0、发货跟进2、催发视频7、复购/长期合作5。没有找到成功进展对话中可复用的收集地址原话，所以保留缺口而不虚构。寄样阶段包括选款及已确认用券下单的安全操作，不替用户新增免费寄样或返款承诺。

跟进仅给礼貌询问意愿/困难/拍摄计划的候选；确认收货后才使用已收货话术。FOLLOW/NEXT延续现有结构，不新增自动发送、不把历史密集催促变成固定跟进时限。具体频次由BD按真实会话决定。

## 泳衣特有线索

以下是关键词检索后的线索数，可能包含重复/陈述，不等于独立问题人数：

|类型|消息数|对话数|发现与处理|
|---|---:|---:|---|
'''
for q in S['swimQuestions']:report+=f"|{q['category']}|{q['messages']}|{q['conversations']}|{q['finding']}|\n"
report+='''
有尺码/身材、弹性与面料、颜色款式、海边/泳池行程和视频审核个案。没有找到明确“面料是否透”的提问，也没有足够证据写平台泳衣审核规则。此类以及地址、金额/返款/佣金、每件视频数量不一致等问题，规则返回人工核实提示，AI也不会自动补猜答案。达人拒绝或不便合作时不继续给催促候选。已收货状态不能由一句未来式“收到后再拍”自动当作物流事实，BD仍须核实。

## 回测方法及结果

沿用交接eval.js：达人连续发言结束、后面存在BD消息时计候选轮次；取下一条BD文字，规范空白，与话术原文开头28字符做前缀比较。能映射到本库编号的才是known有效样本。推荐前三包含该编号计hit。同一份数据用于选话术和调规则、再回测，属于回顾性样本内评估，非盲测或独立测试集。未做人为增加“期望答案”，也没有把库外话术算作命中。

复用norm.js/原msgutil.js，额外去F Thailand标签及工具未识别的带逗号星期行；unknown 115条排除，不把未知角色强行算达人；回测输入用C001起的匿名会话名。16244条整理消息进一步清理后，输入剩16016条。回测仍只处理有有效角色及文字的消息。图片只有媒体占位，不读取图片像素。

- 候选应答轮次：1423。
- 有效样本：25（仅占候选1.76%，分母很小）。
- 前三命中：6。
- 前三命中率：6 / 25 = **24.0%**。
- 有候选推荐：948 / 1423 = 66.6%，这是覆盖率，不是准确率。
- 第一轮3/25；根据实际平台视频分享文本、视频码格式及泰语常见短答补充规则后变为6/25，未扩大有效分母。

24.0%偏低且样本少，不能当作成熟高准确率库。大量历史下一条BD是库外短确认、过期活动、评价/收款承诺或商品卡；为抬高回测数字收回这些内容会违背本次要求。历史BD下一条也不一定是最佳回复，本指标不是语义质量评估。

有效但未命中的19轮，主要类型（启发式归类）：通用同意/问候/确认13；其他短答或未覆盖5；物流/寄样1。另1398轮下一条BD在库外，按达人文本归类：其他短答/未覆盖665、通用确认418、视频链接90、样品选款74、物流69、返款佣金58、尺码20、审核2、面料2；不能把这些直接算为语义回答错误。

现有三店对原回测数据逐轮比较：TH 40段/528轮、PH 246段/3564轮、MY 243段/3565轮，修改前后recommendation对象完全一致，旧库编号和匹配不变。

## 隐私与排除

不打包原始JSON、去图副本、norm/eval聊天数据或任何.env/密钥。工具仅含通用代码、已审核模板和规则。新32条中未发现源数据中的达人用户名/昵称、手机号、地址、账号、邮箱、URL；没有评价、五星、评价返现或索取银行卡/身份证的话术。没有带入其他店名、商品参数、币种或承诺。

消息及记录附加文本未检出Cookie/sid_ucp/token类凭证。另有1处关键词命中：匿名资料156的第1条电商视频标题含Cookie字词，无Cookie赋值/长令牌凭证结构；该资料不能关联本次导出会话，发送日期不适用，标题不收录且不展示原文。没有因此推断账户泄露。

评价/测评关键词宽口径线索134段/785条（包括普通视频测评，不能据此宣称全部违规）；银行卡/身份索取27段/51条；跨店/跨语线索30段/64条；历史活动月份/倍数143段/1477条；未核实平台审核说法1段/1条。这些类目可能重叠，本库保守不收相应高风险承诺。

## 插件0.9.40与验收

从0.9.39复制，旧版本未改。reply-lib.js新增TH_SWIM及明确的店铺元信息；shopFor改为按确切后台店名识别，不再按国家直接选库。F Thailand（或F 泰国）选泳衣库，Bao Daren TH仍选箱包库。未知名称返回null。页面推荐区增加“话术店铺”手动选项，保存到config.replyShopChoices，按shop_id隔离；没有shop_id时按页面/国家/读到的店名保存；无法区分两个无ID且未读到店名的同地区页面时，请BD每次核对手动库名。

本地语/英文沿用按店铺及ID存储偏好，只填入不自动发。导出、弹窗统计识别TH_SWIM；邀请的“话术模板”取执行页实际库，避免仍按TH国家取箱包库。批量执行、消息发送桥、图片/商品发送、任务锁、看门狗、采集与监控协议不改。

已完成本地模拟：4店身份分离、未知/国家冲突拦截、4条泰语/英文/混合验收、6类人工边界、32条成功来源逐条核验、手动选择及config恢复、两种语言只调用填框不发送；13组既有邀请/采集/搜索/图片/商品/锁/看门狗等回归通过。全部插件JS及交付工具JS通过node --check；Excel公式检查与4个表渲染检查通过。

未在真实TikTok/Chrome安装运行，没有触发真实发送，也没有调用外部大模型。这次只更新本地规则推荐；若希望AI服务器也生成新店回复，需另行把新reply-lib.js和F Thailand注册信息同步到AI服务器，0.9.39服务器不会自动把泳衣库当作箱包库。

## 需要泰国BD确认

1. 当前合作方案的每件/每月视频数量，是否仍用券下单，库存与真实发货状态；不照搬历史佣金活动。
2. 各款尺码表、面料名称/弹性及透肤事实；不要保证一定合身或不透。
3. 提供已验证的平台寄样/地址处理话术，补齐第4阶段。
4. 英文31条AI译文的语气和专业词，校对后更新EN，不改既有编号。
5. 审核/申诉由人工按实际提示确认；本报告没有新增任何平台政策结论。
6. 实机打开F Thailand会话确认自动选库；未识别时手动选“泰国泳衣店 · F Thailand”，刷新确认保存，再测试本地语/英文填入但不发送。
'''
(out/'回测与数据报告.md').write_text(report)
(tools/'生成与回测说明.md').write_text('''# 本店维护

lib_th_swim.py：L列表编号从1开始，本地语原话、中文意思和备注；EN/EN_SOURCE保留逐条英文及来源。rules_th_swim.py：RULES、IMAGE_RULES、FOLLOW、NEXT。genlib2.py/tpl2.js已加入TH_SWIM、店铺元信息及按名字匹配。

运行python3 genlib2.py reply-lib.js生成四店引擎。原三店L及规则从现有生成工具复制，已逐项与0.9.39生产库比较一致；不要为了整理新店改旧编号。新的泳衣条目也应追加，更新规则引用后核对。

只在本地运行回测，数据不提供在本目录：

```bash
node norm.js /你本地的原始导出.json /你本地的norm.json
node prepare_eval.js /你本地的norm.json /你本地的eval.json
node eval.js /你本地的eval.json TH_SWIM
```

大文件可先在本地删messages[].images[].thumb，删不删不影响话术统计。prepare_eval.js去店铺标签/逗号星期行、排除unknown、匿名化会话编号。生成的norm/eval文件仍有私人聊天文本，不能发给同事或打包。

本库收集地址阶段没有成功原话；manual_*规则返回人工处理并禁止AI自动猜测。FOLLOW仅给手动跟进候选，不设置新的自动发送间隔。英文黄色行需本地BD校对；已保留原文为英文的一条。
''')
notes='''

# 0.9.40 F Thailand泰国泳衣独立话术库

新增TH_SWIM 32条（英文31条AI翻译待泰国BD校对、1条沿用英文），与Bao Daren TH箱包库分开。推荐区新增“话术店铺”，按确切店名自动识别，未知名称手动选择并按当前shop_id保存。不会仅按国家套用箱包库；旧语言偏好仍按库/店铺ID隔离。

使用时确认选中“泰国泳衣店 · F Thailand”。本地语/英文填入仍只写输入框，不自动发送。当前32条均出自本店已收货或视频已发对话；收集地址未找到安全成功原话，保留缺口；尺码、面料、审核、金额、视频数量等不确定事项提示人工核实。不要把历史活动、不同视频数量或BD对平台的说法当作现行统一规则。

回测25个可映射样本中命中6个，前3命中率24.0%，样本少且非盲测；详见单独回测报告，不宣称高准确率。旧三店对其原始回测数据逐轮结果一致，编号不变。批量执行/采集/图片/商品/锁/看门狗未改。

本版AI店铺元信息能区分箱包/泳衣，但若AI服务器尚未同步TH_SWIM专属库，AI仍会明确提示身份未匹配；本次没有调用AI或上传本地聊天数据。含manual_*提示的问题不自动请求AI猜测。

更新：用新版内容覆盖Chrome原加载目录→chrome://extensions重新加载→刷新TikTok后台，不卸载重装。原0.9.39未改。
'''
with(p/'使用说明.md').open('a') as f:f.write(notes)
changes=[f.relative_to(p).as_posix()for f in p.iterdir()if f.is_file() and f.read_bytes()!=(Path('outputs/bd-collector-step1-0.9.39')/f.name).read_bytes()]
(out/'插件更新与验收.md').write_text('''# 0.9.40安装及验收

修改文件：'''+', '.join(changes)+'''。

reply-lib.js新增独立TH_SWIM及店名识别；content.js手动选库/保存、库名/类目、人工边界；popup.js统计和Excel日志导出支持TH_SWIM；sidepanel.js话术模板取实际执行页库；manifest版本；使用说明。

未改MAIN发送桥、背景运行/任务锁、看门狗、消息模型/图片编解码/采集侧边栏；新旧三店原回测7577个达人轮次推荐结果完全一致。插件20个JS通过语法检查，交付工具JS同步检查，旧13组功能模拟回归通过。DOM mock验证手动选库/配置恢复/本地语英文填入，未在真实后台发送。

验收用例（新店TH_SWIM）：
- กดขอตัวอย่างไปแล้วค่ะ → 首条6号。
- What colors can I choose? → 首条8号。
- ได้รับชุดแล้วค่ะ → 首条18号（BD先确认签收）。
- video uploaded โพสต์แล้วค่ะ → 首条22号（确认已收到链接后使用）。
- มีไซส์ XL ไหมคะ → 人工核实，不承诺合身。
- 店名F Thailand → TH_SWIM；Bao Daren TH → TH；只有国家“泰国”、没有店名 → null，请手动选库。

安装请覆盖原加载目录、重新加载扩展、刷新TikTok；不要卸载。打开当前F Thailand会话核对库名，手动选择后刷新仍保持；切换英文后填入，核对输入框文字但不要点发送。推荐库选择按shop_id存储，没读到ID时请每次核对是否选对。
''')
js=list(p.glob('*.js'))+list(tools.glob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
assert json.loads((p/'manifest.json').read_text())['version']=='0.9.40'
zipPath=Path('outputs/bd-collector-step1-0.9.40.zip')
with zipfile.ZipFile(zipPath,'w',zipfile.ZIP_DEFLATED)as z:
 for f in sorted(p.iterdir()):
  assert f.is_file() and f.suffix.lower() in ['.js','.json','.html','.md'],f
  assert f.name not in ['.env','ai-log.json','monitor-data.json']
  z.write(f,f.relative_to(p.parent))
with zipfile.ZipFile(zipPath)as z:assert z.testzip() is None;assert len([n for n in z.namelist()if n.endswith('.json')])==1
shutil.copy2(p/'reply-lib.js',out/'reply-lib.js')
# Only inspected public templates/report are delivered. No source/normalized conversations, avatars or credentials copied.
for extra in out.glob('*.inspect.ndjson'):extra.unlink()
print(json.dumps({'version':'0.9.40','changes':changes,'jsChecks':len(js),'zip':str(zipPath),'zipBytes':zipPath.stat().st_size,'sha256':hashlib.sha256(zipPath.read_bytes()).hexdigest(),'report':str(out/'回测与数据报告.md')},ensure_ascii=False,indent=2))
