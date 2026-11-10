import json, pathlib, shutil, html, hashlib
base=pathlib.Path.cwd(); server=base/'outputs/BD监控-0.9.50'; root=server/'local-knowledge'; out=base/'outputs/标准话术与精简请求准备_0.9.50'; out.mkdir(exist_ok=True,mode=0o700)
def load(p):return json.loads(p.read_text())
manual=root/'manual-pilot-v3'; plan=load(manual/'planned-batch.json');scale=load(manual/'coverage-check.json');audit=load(manual/'case-review.json');full=load(manual/'full-local-contexts.json'); registry=load(root/'standard-inputs/standard-source-registry.json');budget=load(root/'budget-review-v3/report.json');comparison=load(root/'reply-evaluation-first3/plan.json')
for src,dst in [(manual/'actual-request.json','实际待发送请求.json'),(manual/'planned-batch.json','手册单次调用确认单.json'),(manual/'coverage-check.json','证据覆盖与规模.json'),(manual/'case-review.json','案例审核简表.json'),(manual/'full-local-contexts.json','完整8例_仅本地追溯.json'),(root/'standard-inputs/standard-source-registry.json','标准文件来源与引用.json'),(root/'standard-inputs/standard-outbound.json','标准话术_拟引用片段.json'),(root/'budget-review-v3/report.json','4个预算样本检查.json'),(root/'reply-evaluation-first3/plan.json','首轮3场景AB计划_另批申请.json'),(root/'manual-pilot-v2/pricing-evidence.json','历史价格线索_非现行报价.json'),(root/'phase6-test-report.json','本轮离线测试.json')]:
 shutil.copyfile(src,out/dst);(out/dst).chmod(0o600)
# The easy-reading request preview contains the exact strings from actual-request,
# not an abbreviated or substituted request.
req=load(manual/'actual-request.json');body=json.loads(req['messages'][0]['content'])
(out/'待发送正文_便于阅读.md').write_text('# 实际待发送正文（未授权、未发送）\n\n接收方：'+plan['recipient']['gateway']+'，接口 /v1/messages。模型 '+req['model']+'。以下为实际请求的完整 system 与 user 内容，仅排版展开 JSON；不能把本文档标题当请求额外内容。\n\n## System\n\n'+req['system']+'\n\n## User\n\n```json\n'+json.dumps(body,ensure_ascii=False,indent=2)+'\n```\n',encoding='utf-8')
lines=['# 8例本地审查简表','', '第4、8例按要求排除；第1、3、7例因证据缺口排除。本次保留第2、5、6例有限证据，不作为正向成功案例。所有结果未知，跟进节奏待BD确认。自动逐字检查不代替人工语义、语言及政策审核。','', '|序号/案例编号|关键问题|支持的结论|待确认点|建议|','|---|---|---|---|---|']
for a in audit:
 esc=lambda x:str(x).replace('|','／').replace('\n',' ')
 lines.append('|'+ '|'.join(esc(x) for x in [str(a['number'])+' / '+a['caseId'],a['keyQuestion'],a['supportedConclusion'],a['pending']+'；结果、时效均未知',a['decision']])+'|')
lines+=['','完整396条脱敏前缀见同目录《完整8例_仅本地追溯.json》。包含从会话起点到目标BD回复的现有来源前缀；不声称恢复了图片或365天以前未导出的内容。源消息原始序号已保留。','', '## PH BD快速签核','', '- 核实第2例：原文无购买预算；okay回应的是联系/领券操作，不是同意付款。缺少截图不能断言金额正确。','- 核实第5例：自报姓名单独遮蔽，免费样品申请仍保留；Done不是发券或付款完成。当前买样方式是否适用须另核。','- 核实第6例：Mas prepared…含拼写歧义，是否表达更偏好免费样品需BD确认；Hindi pa po是尚未领券，联系承诺未完成。','- 确认标准文件的店铺、有效日期和条款；将三件数量、销量门槛、运费/库存/优惠/退款等明确为现行政策或不采用。','- 核实是否仍有可识别人身信息、私人链接或附件依赖；未签核前不外发。']
(out/'案例审核简表.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
# Static, local-only reading view. No JS, network, fonts or analytics.
esc=html.escape
page=['<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>PH寄样材料本地审查</title><style>body{font:15px/1.65 system-ui;margin:28px;color:#17212b}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{border:1px solid #ccd3dc;padding:10px;vertical-align:top;overflow-wrap:anywhere}th{background:#edf2f8}details{margin:16px 0;border:1px solid #ccd3dc;padding:12px;border-radius:8px}pre{white-space:pre-wrap;overflow-wrap:anywhere}code{font-size:12px}.note{background:#fff4d2;padding:12px}</style><h1>PH寄样 · 8例本地审查</h1><p class="note">未授权外发。正式手册尚未生成。仅第2、5、6例的13条证据拟进入请求；全部8例396条前缀留在本地。真实结果和政策均待人工审核。</p><table><tr><th>编号</th><th>关键问题</th><th>可支持结论</th><th>待确认</th><th>建议</th></tr>']
for a in audit:page.append('<tr>'+''.join('<td>'+esc(str(v))+'</td>' for v in [str(a['number'])+' '+a['caseId'],a['keyQuestion'],a['supportedConclusion'],a['pending'],a['decision']])+'</tr>')
page.append('</table><h2>完整本地上下文</h2><p>姓名等字段已遮蔽。源消息文本仍须BD审核；不恢复被剔除内容，不以缺失图片推断事实。</p>')
for i,c in enumerate(full['cases']):
 page.append('<details><summary>第'+str(i+1)+'例 · '+esc(c['id'])+' · '+str(len(c['context']['messages']))+'条</summary>')
 for m in c['context']['messages']:page.append('<p><code>'+esc(m['ref']+' '+m['role']+' '+m['time'])+'</code></p><pre>'+esc(m['text'])+'</pre>')
 page.append('</details>')
page.append('</html>');(out/'案例审核_本地阅读.html').write_text(''.join(page),encoding='utf-8')
sourceText=[]
for s in registry['sources']:
 sourceText+=['### '+s['fileName'],'','- 准确路径：`'+s['absolutePath']+'`','- 工作表：'+ '、'.join(s['sheets'])+'。','- 适用店铺：未知；语言：'+s['languageScope']+'。','- 日期：'+s['dateEvidence']+'；业务生效日期未知。','- SHA-256：`'+s['sha256']+'`。','']
refs=[]
for r in registry['selectedReferences']:
 local=r.get('local') or '不冒充PH原话，仅中文流程参考'
 refs.append('|'+r['id']+'|'+r['sourceRef']['fileId']+'/'+r['sourceRef']['sheetAlias']+'!'+','.join(r['sourceRef']['cells'])+'|'+r['zh']+'|'+local+'|'+r['limitations']+'|')
conflicts='\n'.join('- '+c['ref']+'：'+c['issue'] for c in registry['conflicts'])
(out/'标准话术定位与引用.md').write_text('# 标准话术定位与引用\n\n已重新只读解析原始两个XLS的文字单元格，不是只读旧摘录；未修改原文件。未将嵌入图片、格式或公式计算作为证据。\n\n'+ '\n'.join(sourceText)+'\n主文件优先提供中文流程/表达；它以马来语为主，不能声称为PH店标准。第二文件提供明确PH翻译列作辅助参考。两个文件均未证明属于Bao Daren PH或当前政策。\n\n覆盖内容：开场、合作解释、样品申请/选择/下单、物流/收货、催视频、返款与长期活动。未证明是统一七阶段课程；收集地址环节不据本次片段补造。\n\nSTD1/S1 =《合作优秀的达人》；STD2/S2 =《杨勤辉》。实际请求只带STD和S别名，不带员工姓名、磁盘路径和全文。\n\n|引用ID|精确单元格|中文原文选段|文件已有PH表达|限制|\n|---|---|---|---|---|\n'+'\n'.join(refs)+'\n\nSTD1的C2、C79仅摘取第一句，单元格后续的寄样/流量/销量条件均未混入。其余3条D/E单元格按已有原文引用。\n\n## 三类材料\n\n1. 标准话术：指导目标与表达，不证明有成功结果。\n2. 真实聊天：保留原句与来源，只证明发生过此表达，结果未知。\n3. 现行政策：须由本店确认；当前confirmed=false，不允许从前两类推导承诺。\n\n## 待确认冲突\n\n'+conflicts+'\n',encoding='utf-8')
rows='\n'.join('|'+str(a['sampleId'])+'|'+str(a['sourceMessages'])+'|'+str(a['losslessAlternative']['wireBytes'])+'|'+str(a['losslessAlternative']['requestBytes'])+'|'+str(a['losslessAlternative']['retainedOccurrences'])+'/'+str(a['losslessAlternative']['protectedOccurrences'])+'|'+('仅容量预研可行，未解决完整请求' if a['losslessAlternative']['capacityOnly'] else '超预算，回退')+'|' for a in budget['rows'])
(out/'预算样本与首轮评估计划.md').write_text('# 预算样本与首轮评估计划\n\n## 4例预算阻断\n\n原上下文预算6000 UTF-8字节、完整请求16000字节不提高。当前代码中这些是字节保护阈值，并不是6000/16000 token额度。\n\n尝试1：合作摘要+近期4条+抽取历史，逐条和更保守关键句清单比对，发现遗漏5/4/25/28条潜在关键句，因此全部拒绝，不静默裁剪。尝试2：原句去重+来源/时间字典可逆编码，保留旧关键句规则覆盖的所有说话者、日期、原文及全部近期消息；逐出现位置核对100%。这是字符串守恒，不是已验证模型理解。\n\n|样本|源消息数|可逆证据字节|预算设计整请求字节|关键出现位置保留|结论|\n|---|---|---|---|---|---|\n'+rows+'\n\nE001的整请求15051字节是离线设计，未加审核后手册和检索案例，仅余949字节，运行时也未支持此编码；不得据此声称已解除预算阻断。后三例仅证据即超预算。4例均继续返回原话术推荐或人工处理。需要BD确认：哪些历史事实仍影响当前条件、身份遮蔽与附件是否产生缺口；确认后才能减少无关内容。未审核手册不能替代真实历史事实。\n\n每例的完整抽取候选、缺失证据、可逆编码和技术比较留在服务端local-knowledge/budget-review-v3/。\n\n## 冻结评估集与首轮范围\n\n原14个完整独立对话、目标、原评分要点与rubric字节未改；发送前另加相同隐私更正层，A/B使用同一份。\n\n- PH-E011：Yes Pwede po依赖前面讨论合作的提问。\n- PH-E002：3件能否改1件的条件变化；原评分按current_question/policy等计，不临时添加新的计分项目。\n- PH-E007：same account及此前多问题/承诺，需要回查，不能重复索取已提供信息。\n\n三个不同对话，按资料场景预选，不看模型输出。E002、E007仍上下文阻断，当前不具备真实调用条件。不得擅自换成更易得分样本。\n\n原标签偏差：PH-E003的否定可能来自系统“无法提供365天”，不是达人否定；PH-E013的多问题标签含商品卡，不足以证明多个自然语言问题。保留原集和原分数标准，标待BD确认。不能照旧宣称所有困难类型已被有效覆盖。\n\nA=0.9.48原有方案；B=0.9.50合作摘要/原文回查/本店案例+未来审核后正式手册。当前B仍为skeleton，不是正式手册方案已验证。两组相同模型、网关、脱敏前缀、现行业务快照、寄样范围、输出结构与1024最大输出，thinking/cache不传。仅差异为B的上下文组织与审核后手册/案例。\n\n预定最多6次，探测0、重试0，单独申请预算。现在调用0次；不包含在手册1次授权中。模型效果、问题覆盖率、错误承诺数和直接采用率均未测，不能填0或宣称提升。评分沿用冻结标准，语言质量待PH BD签核。\n',encoding='utf-8')
(out/'调用确认与价格问题.md').write_text(f'''# 手册生成：单次确认单（尚未授权）

- 仅Bao Daren PH寄样阶段。第2、5、6例的13条脱敏证据；标准话术5条。第1、3、4、7、8例不外发。
- 原始聊天文件、完整8例396条前缀、附件图片、员工/达人姓名、电脑路径、私有来源映射均不发送。
- 接收对象：第三方网关 https://model.hzysofti.cn ，Anthropic兼容 /v1/messages；配置模型ID `claude-sonnet-5-5`。不换供应商/模型。
- 这是外部传输，不称为全程本地处理。
- 本次实际请求SHA-256（按紧凑JSON）：`{plan['requestHash']}`。
- 预计输入约 {plan['estimatedInput']['approx']} token：紧凑完整请求JSON字符数/4，仅粗估；UTF-8 {plan['estimatedInput']['byteUpperBound']}字节作容量参考，非官方tokenizer，不保证费用。
- 最大输出 `2048`。计划手册生成1次、能力探测0次、自动重试0次，总请求最多1次。thinking、effort、cache_control均不传。
- 超时30秒，超时可能计费，不能因此自动重试。
- 当前网络执行阻断仍开启。本轮真实请求0；不代表用户历史账号没有消费。

## 价格依据与缺口

旧账单截图显示基础输入¥2/M、输出¥10/M、分组4x、缓存4800 token与实扣¥0.080256。这仅是旧交易线索：882输入+1782输出不能直接按展示基础价还原全部费用；当前Key是否仍适用、展示价是否已含倍率、缓存读写与其他费用均未知。

**本批单次及整批费用无法可靠估算。预算上限尚未确定；不保证费用封顶。** 未将其他渠道或官方价格套用到本次网关。没有发起付费探测或价格验证请求。

计费确认后计算：输入实计费token × 当前输入实付价 / 100万 + 输出（不超过请求上限，但须供应商证实强制执行）× 输出实付价 /100万 + 可核实的附加费用。本批不请求缓存/原生思考，但网关是否另加隐式费用须确认。

本地已有一次性占额/不确定费用不重试的离线模拟；真实请求仍硬阻断。目前只有0开支保护，尚无验证过的网关正金额硬上限。

## 可以原样发给供应商的问题

“请确认本Key当前分组对claude-sonnet-5-5的非缓存输入、输出、缓存读/写每百万token人民币实付价格。展示价是否已含4x倍率？是否还有隐式思考、服务费或超时费用？max_tokens是否强制限制输出？本批单次能否设置可强制执行的人民币硬消费上限，超时及中断如何计费？”

## 一次性待确认项

1. BD核对案例简表、13条证据及5条标准参考；确认语义、脱敏、历史政策与现行政策边界。
2. 允许将《实际待发送请求.json》对应内容外发给上述网关及模型。
3. 提供并确认当前适用价格，指定本批人民币预算上限；无法可靠计费/限额时明确是否准许，否则继续不执行。
4. 明确批准“手册1次、探测0、自动重试0，开始本批”。只作用于本批，不是永久解除阻断。

本轮未创建正式手册，也未创建伪造的待审核模型内容。获准生成后另存为待审核稿（版本、来源、时间、模型、审核状态），人工审核通过前不能激活。原有校验、审核、回滚机制保留。

**首轮回复对照最多6次不在以上授权内，须另外确认。自动发送不在任何本轮授权内。**
''',encoding='utf-8')
(out/'本轮报告.md').write_text(f'''# 0.9.50 本地准备交付

本轮承接0.9.49。因确有脱敏与准备工具修改，新建0.9.50；0.9.49原目录保持，旧版本不覆盖。当前生产服务器未重启、未替换。0.9.50为准备版，不是正式手册完成版。

## 已完成

- 重新读取两个准确XLS文件并标注工作表/单元格，未修改文件；具体路径、适用性和引用见《标准话术定位与引用.md》。店铺归属、生效日期均未知。
- 8例396条完整脱敏前缀保留本地。第4、8例排除；其余6例逐例审查后仅选第2、5、6例，13条原文。不凑案例数量。
- 请求从约20098输入token（85858 UTF-8字节）缩到约{plan['estimatedInput']['approx']}（{plan['estimatedInput']['byteUpperBound']}字节），另包含5条标准参考。估算方法为完整紧凑JSON字符数/4，不是官方分词器。
- 13项证据逐字匹配，包括无购买预算、免费样品申请、否定尚未领券、先联系/领券再核对、不要先付款及未来联系承诺；角色、来源消息号、时间原样保留。不补全截图或省略的前文。
- 修复句内自报英文姓名漏脱敏；避免遮蔽标记反过来触发整句删除，保留同句意愿。修复cannot等否定漏识别。推荐检索输出再过脱敏；未改变自动补位触发策略。
- 冻结14例/评分标准未改，另加隐私更正层；预选E011/E002/E007三场景，A/B最多6次独立申请。发现标签偏差已标注待确认。
- 4个预算样本均有容量和事实保留报告；E001仅证据容量预研可行，其余3例超预算。当前全部维持原推荐/人工回退，未静默裁剪。

## 离线通过

本轮13项针对性检查通过，包含真实content askAI → background → 本地server准备函数的传输验证（fetch为本地桩，无网络）。全部修改JS需通过node --check；最终数量见《完整性与语法检查.json》。未受影响的旧店隔离、原日志白名单/真实请求阻断、冻结对话划分、手册审核/回滚沿用0.9.49证据，代码未改的不重复全量跑。

本轮付费调用0次、模型返回0次、发送消息0条。ai-server与批次执行仍硬阻断，未启用原生thinking或缓存。Mock/逐字匹配不能证明模型理解及语言质量。

## 待人工确认

- 本店是否采用所列券/核对流程，3件、样品限制、退款、库存、运费等历史条件是否仍有效。
- 3例原文的语义及截图缺口、free sample拼写意图、现行政策、5条模板的归属和日期。
- 是否仍有自动规则未捕获的个人信息；自动通过不代表人工隐私签核。
- 冻结标签偏差、首轮3场景及原评分标准的BD签署。E002/E007仍阻断；当前B只有骨架，正式手册审核后才可准备最终对照。

## 待真实验证

手册1次尚未获准、未执行；正式内容未生成。第三方thinking/cache实际参数、实际计费及模型效果仍未验证。费用无法可靠估算，所缺信息及供应商简短问题见《调用确认与价格问题.md》。不承诺正金额消费硬封顶。

## 快速审核入口

1. 《案例审核_本地阅读.html》：表格+可展开396条完整前缀。
2. 《标准话术定位与引用.md》：文件、单元格、冲突与材料边界。
3. 《待发送正文_便于阅读.md》及《实际待发送请求.json》：本次真正拟发送材料，不是示意样本。
4. 《调用确认与价格问题.md》：仅1次生成的集中确认项。
5. 《预算样本与首轮评估计划.md》：4例保守回退及另批最多6次。

旧0.9.49中相关预览曾漏句内姓名，仅供受限本地归档，不应外发；本次须以v3请求哈希为准。原始数据、完整材料、.env、密钥、日志、私有映射均不进入插件及zip。本审核目录是受限本地材料，不是安装包。
''',encoding='utf-8')
for p in out.iterdir():
 if p.is_file():p.chmod(0o600)
print(str(out));print('requestEstimate',plan['estimatedInput'])
