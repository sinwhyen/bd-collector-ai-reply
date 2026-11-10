# coding: utf-8
import pathlib,json,shutil,hashlib,subprocess
base=pathlib.Path.cwd();work=base/'work/diagnosis-20261104';out=base/'outputs/诊断与全店七阶段计划_0.9.50';out.mkdir(exist_ok=True,mode=0o700)
load=lambda p:json.loads(p.read_text())
plan=load(work/'all-shop-generation-plan.json');sdk=load(work/'sdk-offline-check.json');env=load(work/'local-environment.json');reg=load(work/'error-regression.json');old=load(base/'work/authorized-manual-20261104/consumed.json')
for src,name in [(work/'all-shop-generation-plan.json','全店七阶段计划.json'),(work/'sdk-offline-check.json','SDK离线参数与地址验证.json'),(work/'error-regression.json','合成异常回归_不是原故障.json'),(work/'local-environment.json','本地配置与环境_无密钥.json'),(work/'mixed-source-metadata.json','混合来源店铺字段统计.json'),(work/'runner-fix-hashes.json','执行器修复版本记录.json'),(work/'environment-dns-failure-20261104.json','当前执行环境DNS实测_不是原异常.json')]:
 shutil.copyfile(src,out/name);(out/name).chmod(0o600)
(out/'成本偏好.json').write_text(json.dumps(plan['costPreference'],ensure_ascii=False,indent=2)+'\n')
node='/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node';command='"'+node+'" "'+str(work/'diagnose-local.cjs')+'" --transport'
(out/'故障诊断报告.md').write_text('''# 首次手册生成故障诊断

## 结论

**当前环境的非模型诊断明确失败在DNS：getaddrinfo ENOTFOUND model.hzysofti.cn（errno=-3008），尚未进入TCP/TLS或HTTP。原请求的完整异常已丢失，不能断言那次21毫秒失败必然同因。另已确诊并修复异常记录丢失。**

历史21毫秒、HTTP状态为空都不足以归因。本轮仅在默认权限内做了一次系统DNS解析，失败后未重试或切换解析器；没有生成、模型探测、鉴权HTTP或付费调用。

## 证据分层

|检查层|本轮证据|能证明/不能证明|
|---|---|---|
|历史记录|1次尝试、21毫秒、httpStatus/usage/providerRequestId均空，errorType=request_failed|没有原异常对象/stack/cause，不能恢复错误码或确认网关受理|
|本地配置|现有.env的Key存在、纯可打印ASCII、无CR/LF、无首尾空白；未输出值或摘要|排除当前明显的空值/换行形态；不证明Key有效、余额或权限|
|SDK参数|安装SDK1.4.0，相同model/max_tokens/system/messages由注入fetch成功处理；响应为固定本地假值|不需模型即可验证本地参数/序列化/响应解析；不证明网关接受模型|
|地址拼接|实际SDK模拟捕获POST https://model.hzysofti.cn/v1/messages|当前配置没有/v1/v1等重复路径；未发真实HTTP|
|执行环境权限|当前Codex执行环境网络受限；本轮无扩权/绕过|不能据策略直接认定原故障就是EPERM|
|DNS/连接/TLS|当前诊断为ENOTFOUND，syscall=getaddrinfo；TLS未开始|确认当前环境解析失败；原请求是否同因仍缺原始异常|
|代理/证书配置|当前进程无代理环境变量；macOS代理启用标记均关闭；未关闭TLS验证，无额外CA环境变量|不能排除外部网络策略、透明代理或当时环境差异|
|HTTP/模型/用量|没有任何新真实请求|不能给出401/403/404、模型不接受、token或实际费用结论|

## 确认的代码缺陷

原执行器依据error.name白名单取异常类别，其他值压成request_failed；只读取error.cause.code，且没有保存stack/cause图。

本机SDK的APIConnectionError继承Error，name仍可能是Error。合成离线回归得到：

`APIConnectionError(name=Error) → TypeError(fetch failed) → Error(code=ENOTFOUND)`

旧写法在这个合成例子中会丢掉异常类别和第三层错误码。**该回归中的ENOTFOUND是合成测试，不是原请求错误。另有独立的当前环境DNS实测同样返回ENOTFOUND；两份记录严格分开，也不能据此回填原请求错误码。**

新safe-errors.cjs保留constructorName/name/code/errno/syscall/httpStatus、全部cause和AggregateError分支及去路径的堆栈帧；循环明确标记。消息只保留技术白名单，未知错误消息不落盘，防止SDK回显请求/响应正文。headers、SDK error payload、认证信息、代理凭据均不序列化。requestID字段读取也已修正。

执行器只替换异常记录和SDK日志关闭设置，未改变模型、网关、材料、输出上限、金额偏好或重试策略。原执行器原文备份为run-once.before-diagnosis.cjs，带SHA256记录；原消耗/关闭记录没有改写。本次未部署插件或服务器新版。

## 缺少的证据

1. 原失败异常的constructor、完整cause/stack已在旧catch内丢失，不能从耗时补造。
2. 当前DNS失败不能区分环境权限/解析配置/上游解析故障。需要本机终端DNS/TLS结果作对照；本轮没有换DNS、代理、域名或申请扩权。
3. 即使DNS/TLS通过，仍不等于HTTP鉴权/网关模型支持已通过。后者只能在下一次明确授权的生成中获取，不做模型探测。

## 最小下一步（不调用模型）

在本机终端执行：

```sh
'''+command+'''
```

读取现有.env，仅输出Key形态与配置元数据；不回显密钥、不发送认证头。--transport只做既有网关的DNS及TLS握手，不发HTTP，不传聊天，也不调用/v1/messages。保留证书验证；发现代理启用或无法读取代理状态则跳过直连，避免绕过代理/环境策略。

结果写到work/diagnosis-20261104/terminal-transport.json，里面只包含脱敏技术信息。无需提供.env。相同诊断已在当前默认权限环境内执行，DNS失败、TLS未执行；本机终端对照尚未执行。当前诊断快照已另存，不会被终端结果覆盖。

若网络问题明确，先按现有配置修复；不关TLS验证、不换网关。之后如需恢复，仅集中申请“PH寄样同一材料、1次生成、探测0、重试0”的新授权；不沿用已关闭旧授权。金额限制继续关闭，无需再次提供金额上限。费用未知仍标未知，不记免费。
''',encoding='utf-8')
rows=[]
for shop in plan['shops']:
 vals=['待核' if c['eligibleCaseCandidates'] is None else str(c['eligibleCaseCandidates']) for c in shop['stages']]
 rows.append('|'+shop['name']+'|'+shop['category']+'|'+'|'.join(vals)+'|')
counts=plan['counts']
text='''# 全部已登记店铺 × 七阶段：覆盖与分批生成计划

## 目标与范围

目标保留三类产物：七阶段通用BD手册、六店各自专属手册、可追溯脱敏案例库。不是训练/微调，不将所有原始文件整包外发，也不把“全部资产登记”误作“解除所有生成调用阻断”。

Bao Daren TH/PH/MY/VN均为箱包；F Thailand、F PHILIPPINES为泳衣。菲律宾箱包与泳衣严格分开，不能因国家相同混案例或政策。

## 已有机器筛选候选问答覆盖

表中数字复用0.9.50既有quality-audit的eligibleCases。它不是成功案例数、可直接外发数或人工审核通过数。0表示旧保守提取未找到合格问答，不等于没有发生过相关业务。

|店铺|类目|开场|介绍合作|寄样|收集地址|发货跟进|催发视频|复购/长期|
|---|---|---:|---:|---:|---:|---:|---:|---:|
'''+ '\n'.join(rows)+'''

共42个店铺阶段：20个有候选、15个已有框架但暂无合格问答、7个TH旧数据追溯/隐私/阶段与划分待补。所有现有候选的独立人工结果核实数为0；不得称为已证明有效或成交案例。当前没有已生成并审核启用的正式阶段手册。

## 数据复用与隔离

'''
text+='|店铺|清洗后对话|总结集|评估集|近重复隔离|可用总结对话|\n|---|---:|---:|---:|---:|---:|\n'
for s in plan['shops']:
 d=s['data']
 if 'usable' in d:text+='|'+s['name']+'|'+'|'.join(str(d[k]) for k in ['usable','summary','evaluation','nearDuplicateQuarantine','eligibleSummary'])+'|\n'
text+=f'''
五店已有{counts['existingFiveShopConversations']}个清洗后对话，{counts['summary']}总结、{counts['evaluation']}评估；{counts['quarantinedSummary']}个总结对话因近重复隔离，{counts['eligibleSummary']}个可继续挑证据。没有重清洗、重分组、重跑既有来源配对或修改冻结14例评分标准。

TH另外找到旧回测文件《conv_th.json》：40段、4879条消息，本地副本一致；记录无shop/shopName。沿用用户原交接中Bao Daren TH的用途映射，不重问已明确店名。记录自身无店铺字段，原始来源追溯待补。归一化不等于已脱敏，86条规则话术也不能代替独立划分证明。旧回测不能直接转为新总结集，同时继续声称独立评估，须先核对旧用途。这批仅列为待核来源，未并入生成/检索，不能拿F Thailand代替。

混合来源S7仅做shopName字段计数：73条中2条明确VN（已在既有成果内），71条为空；不按语言猜店。该补查不是重新清洗。未知归属部分继续在待核资产区，不用于生成。

现有103个评估对话与14例冻结对照仍隔离。若以后确要把旧评估也用于知识库，先封存评估结论、另建独立评估集并记录迁移，不能一边总结一边用同一对话评测。

## 具体缺口与补证方式

- 地址：五店当前均0。不得外发真实地址；只提取“已提供/待核/要求补充哪些非敏感信息”的事件证据及匿名消息ref，不把地址已提供升级为已发货。
- 发货：五店当前均0。定向回查已清洗历史中的发货问答；追踪号、手机号、私人链接剔除；没有证据就标未知，不推断时效。
- PH合作介绍、MY开场/视频、PH泳衣和VN长期合作等0项：先复用清洗对话和两个标准文件的对应流程，再定向补必要前文，不重跑全量清洗。不为凑章节编造真实案例。
- TH：沿用原交接店铺映射，补原始来源追溯、隐私、阶段和对话级去重/划分证据，只增量处理此前未纳入框架的数据。
- 所有店铺的现行业务配置均未确认；佣金、库存、寄样、优惠、运费、奖励和历史活动日期不能作为当前承诺。
- 旧统计的unsafeRetainedMessages=0是当时自动规则结果；已发现句内自报姓名漏脱敏。出网候选做已修复规则的差量检查和人工签核，不把旧数字当作全量隐私证明。

## 两个标准文件的角色

'''
for s in plan['standards']:
 text+='- '+s['fileName']+'：`'+s['absolutePath']+'`。'+s['languageScope']+'；具体店铺及业务生效日期未知。\n'
text+='''
复用此前已读的标准引用登记，不重复解析原工作簿。主文件以中文/马来语为主，辅助文件含PH/TH/VN翻译列。用于目标、进入条件、流程和建议表达；不当作成功案例或当前政策。现有5条已审核范围参考继续保留；其他阶段需定向选取对应原文、注明单元格并过滤违规和个人信息，不假定两个文件已经覆盖全部七阶段。

标准与历史/现行配置冲突时列待确认。好评、五星、评价奖励/返现绑定内容不纳入；不能删除评价条件后改成无条件退款承诺。跨国货币、收款方式、寄样和商品事实不得混用。

## 分批路线（只是计划，本轮授权0次）

|波次|范围|调用规划|前置条件|
|---|---|---|---|
|D0|当前故障的本机DNS/TLS证据|模型0次|现有配置、不绕过策略、不发模型探测|
|G1|PH寄样当前3例13证据+5参考|仅拟申请新的一次，探测0/重试0，输出2048|先核对诊断结果；旧授权已关闭，新批次按请求哈希确认|
|G2|五店其余19个有候选阶段|按每阶段1稿暂排，逐批审定；不自动排队调用|语义/隐私/政策审查；小样本章节可暂缓；扩展严格scope校验并先离线验证|
|L3|五店15个零候选章节+TH7个阶段|先本地补证，当前模型0次|有证据才拟生成；不足明确标缺，不用模型补写事实|
|G4|七阶段通用手册|后续按每阶段1稿规划，另批确定次数|从已审核店章节与标准表达提炼共同原则，不混传原始聊天或推广店铺承诺|

不把表格的章节数当作已授权调用数，不自动拆分/追加重试。未来每批都给出店/阶段/材料哈希/调用次数；金额限制关闭的偏好延续，不再把缺少人民币上限当本批次准入条件。价格未知时记录未知，后续核账，不称免费或保证严格金额封顶。

## 三类产物如何落地

1. 通用手册：七阶段的通用沟通目标、信息充分性检查、风险和下一步，不携带某店特定价格/政策/成功承诺。引用已审核店章节版本及STD来源。
2. 专属手册：每店各阶段目标、条件、顾虑、历史应对、下一步、跟进、限制、来源；结果未知/节奏无依据就明确标缺。与版本化现行业务配置分开。
3. 脱敏案例库：沿用匿名caseId/conversationId、原句、角色、消息ref、日期/范围、来源哈希、阶段、结果类型及核实状态。地址/账号/凭据不进入正文；私有来源映射只在本地。检索按店隔离。

正式稿均先待审核，不改生产active指针；审核后版本化启用，并可回滚。低证据章节可以只保留“待补证”的状态，不假装生成了完整七阶段经验。

## 当前实现差距（未悄悄放开）

现有manual-pilot/validateCandidate仍硬限定PH寄样，不能直接拿来批准别的店/阶段。TH尚未加入五店手册/检索映射；通用手册也没有正式生产入口。后续需要manifest驱动范围校验、版本/阶段索引及店隔离测试，完成后再逐批授权；本轮不扩展生产能力。
'''
(out/'全店七阶段覆盖与分批计划.md').write_text(text,encoding='utf-8')
(out/'最小下一步.md').write_text('''# 最小下一步

1. 在本机终端运行以下诊断命令。它不调用模型、不发HTTP、不发送密钥或聊天；只向既有网关做DNS/TLS，代理开启时不强行直连。

```sh
'''+command+'''
```

2. 查看work/diagnosis-20261104/terminal-transport.json：
   - DNS失败：按返回完整异常链定位解析/环境权限，不重试模型。
   - TLS失败：按证书/连接错误定位，不能关闭证书验证或换网关绕过。
   - 代理检测导致跳过：按既有代理/管理员环境处理，不强制直连。
   - DNS/TLS通过：仍未验证鉴权或模型。使用已修复异常记录的下一批单次生成获取真实证据，不另加模型探测。

3. 需要恢复时，只集中确认一个新批次：Bao Daren PH寄样、当前5标准+3案例13证据、claude-sonnet-5-5、输出2048、最多1次、探测0、重试0。材料不变只核哈希；如出现真实敏感信息/范围错误才修正。此次诊断没有新生成授权。

金额限制仍关闭，不再要求金额上限。无账单时费用待核，不记免费。其他店、阶段、A/B、自动回复和发送都不包含在此最小批次中。
''',encoding='utf-8')
(out/'本轮完成与未完成.md').write_text('''# 本轮状态

已完成：历史记录/执行器/SDK检查；配置形态、代理启用标记及地址拼接离线验证；异常类/深层cause丢失的明确代码修复与合成回归；六店七阶段覆盖与缺口/分批计划。

已实测：当前执行环境DNS返回ENOTFOUND，未进入TLS/HTTP。未定位：原请求是否同因、以及当前DNS失败的环境/解析器具体原因。原catch未保留证据，不把21毫秒当原因。

未执行：真实模型重试、付费探测、TCP/TLS连接、HTTP、全量数据重清洗、评估划分更改、部署和自动发送。仅做系统DNS诊断。

本轮只修复本地一次性执行器的诊断记录，原文备份及哈希保留。没有修改0.9.50插件/服务器发布代码，不发布或部署新版本；旧消耗记录与关闭授权保持。

运行日志只保留技术元数据和脱敏异常图，不保存认证头、代理凭据、请求/聊天/结果正文。合成ENOTFOUND明确标为测试，不冒充历史异常。

今后金额限制默认关闭、amount=null（不是0预算）；调用次数仍逐批独立授权。本轮模型调用0次。
''',encoding='utf-8')
for p in out.iterdir():
 if p.is_file():p.chmod(0o600)
print(str(out))
