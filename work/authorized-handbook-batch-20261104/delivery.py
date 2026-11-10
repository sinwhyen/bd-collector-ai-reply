# coding: utf-8
from pathlib import Path
import json,hashlib,subprocess,shutil
base=Path.cwd();w=base/'work/authorized-handbook-batch-20261104';out=base/'outputs/全店BD手册批次_2026-11-04';load=lambda p:json.loads(p.read_text());m=load(w/'manifest.json');state=load(w/'state.json')
for source,name in [('manifest.json','任务清单与来源版本.json'),('test-report.json','材料与首批基础检查_离线结果.json'),('controller-test-report.json','批次控制_Mock结果.json'),('previous-generation-audit.json','已有生成记录核对.json'),('current-verified-route-check.json','当前执行权限EPERM证据.json'),('source-identity-check.json','补全材料的源对话身份核对.json')]:shutil.copyfile(w/source,out/name)
shutil.copyfile(w/'materials/standards-index.json',out/'两个标准文件的筛选与引用索引.json')
command='zsh "'+str(w/'一键执行全部手册.command')+'"'
(out/'启动整批命令.txt').write_text(command+'\n',encoding='utf-8')
text='''# 全店BD手册批次：执行状态与单次启动

## 当前事实

**真实生成尚未开始：本批新模型调用0次，首批基础质量检查尚未取得真实结果。当前目录中的六店七阶段文件与通用文件是状态/缺证索引，不能冒充已经生成的手册正文。**

你已明确授权首批通过后全店批量。授权已写入本批封闭清单，不需要逐店、逐章或再次给金额上限。

当前阻断不是授权、单价或材料准备，而是执行权限：本进程在默认权限下连接你已验证的127.0.0.1代理端口时返回EPERM（syscall=connect，errno=-1），发生在proxy_tcp阶段。未进入CONNECT/TLS，没有加载API Key到模型客户端，也没有生成请求。没有申请扩权、修改代理、改直连、换网关或关闭证书验证。

这不是对你Mac终端网络的否定，也不能回填为上次21毫秒失败的根因。你终端的CONNECT/TLS记录仍保留；当前拒绝证据另存。

## 只需启动一次

在**此前代理诊断通过的Mac终端**运行：

```sh
'''+command+'''
```

也可双击work/authorized-handbook-batch-20261104/一键执行全部手册.command。

脚本会读取现有系统代理/现有.env，使用已验证的共用传输。代理路由、Node或传输版本变化，或上次检查超过30分钟时，只做必要的代理/TLS网络检查；不做模型能力探测、不查余额。

随后自动执行：首批1次 → 本地基础检查 → 合格后全部分块/店阶段/通用汇总。不再询问每章授权，不自动重试任何已尝试单元。当前授权文件已经存在，不要手改批准文件。

## 明确数量与范围

'''
text+=f'''- 五店符合条件总结对话387个（392个可用总结中，另有5个已知语义/图片缺口会话暂待补证），上下文消息46635条。
- 保留103个评估对话及既有14例冻结对照隔离，不用于生成。
- 32个近重复总结对话隔离，混合文件71条无店铺记录不猜归属。
- 新增本地匿名相邻问答案例候选{m['summaryCoverage']['caseCandidates']}条，**不是成功案例数或已获BD认可的话术数**；结果未知，后续逐条人工核实。
- 首批固定3例13证据5参考，完整紧凑请求哈希仍为{m['tasks'][0]['requestHash']}，输出2048，不扩大首批。
- 全批两个标准文件筛选后保留96条参考（含原5条），单元格定位和排除原因已记录；它们不是成功证据或现行政策。
- 基于材料量形成最多{len(m['tasks'])}个单次单元：首批1、资料分块117、同店同阶段必要合并33、通用阶段7。不是已经执行的调用数；不额外安排付费自评、探测、A/B或润色循环。
- 不是机械套2048：后续单元按材料设置4096/5120/6144/7168/8192上限；实际输出和费用以usage/账单为准。

'''
text+='''## 六店身份

|后台店名|国家|类目|内部shopId|现有后台数字ID|
|---|---|---|---|---|
'''
for s in m['stores']:text+='|'+s['name']+'|'+s['country']+'|'+s['category']+'|'+s['internalShopId']+'|'+('、'.join(s['backendShopIds']) or '未知，不猜测')+'|\n'
text+='''
PH/MY/VN缺后台数字ID不影响已明确的原始店名绑定，但必须由你集中核实后再补；不会按国家把菲律宾泳衣和箱包混在一起。TH的86条原话术保留；40段旧TH回测不转作总结资料，独立总结来源缺失，因此TH七章先标待补证，不让模型凑店铺案例。

## 材料完整性与隐私

复用原对话身份、总结/评估划分、近重复隔离及来源配对成果，只为本轮新增范围补足本地原文上下文，不重新分组或重建原库。原文件、原评估和0.9.50均未改。

可逆编码用texts/times字典及每条消息序号、角色、来源快照保留上下文，逐条往返校验，不以省token为由截断。分块以完整对话为边界；超出单体保护容量的材料留本地待补证，不静默切半。目前分块117个，必要合并33个用于不同材料的汇总，不是对同一稿反复润色。

手机号、地址、姓名/称呼、账号、链接和凭据在本地遮蔽。无法安全拆分的身份/联系/评价整句剔除，保留消息ref和原因；若同时移除业务条件，必须标未知，不能补写。凭据关键词命中只在材料纳入排除索引中记匿名编号/日期/条数，不展示字符串；不宣称每次关键词命中都是真凭据。图片/缩略图不发送。

全部当前政策配置仍未确认：佣金、奖励、寄样、商品性能、发货条件及日期均单独存null/待确认，历史与标准不自动升格。没有结果证据的案例统一未知；不因未回复判无效，不把同意/地址/寄样/视频/订单混称成交。

## 首批检查与停机

完整正文且stop_reason非max_tokens、JSON/店/阶段范围、原引用存在、示例逐字对应、标准与真实案例区分、隐私/跨店/不支持承诺/结果与跟进等均由本地检查。不是付费模型自评，也不等于当地BD语言/效果审核。

首批失败、截断或基础内容检查不合格：保存产物/状态，停止后续，绝不再发首批或追加润色。

后续独立单元失败：记录失败，不重发；保留已完成部分。网络、鉴权、模型不可用、输出隐私等系统性问题：立即停止。材料形态连续重复失败也停止，避免制造失败请求。

## 断点与避免重复计费

每个单元先写独占尝试标记与started_unknown状态，再发1次请求。已有成功产物复用；已失败不自动重试。中断时状态不明确的首批必须先核对，不能盲重发；首批已通过后未知的其他单元保留待核，继续时不会重发它。

正常中断后再次启动同一命令只处理未执行项。系统性问题先修复，再用run.cjs --resume-after-fix继续未执行项；这不是重试失败项。首批失败不能用此参数跳过质量门槛。本批完成或首批失败后授权自动关闭，全局生产调用阻断不变。

## 保存与审核

- drafts/：真实返回的逐单元版本、原文、结构化稿、质量检查和来源哈希。
- 六店七阶段手册、通用手册：随进度刷新，缺证、失败、未执行明确标记。只有draft.status=generated_pending_review才算已生成；仍待BD审核，active=false。
- 店铺阶段完成表、任务状态、批次进度与用量：随每个单元更新。
- technical-metrics.jsonl：仅技术指标、usage、匿名标识、耗时和错误图，不写请求/结果正文。
- 脱敏案例库与来源索引：本地候选资料，未人工核实，不伪称新生成的正式案例库。

多分块只有一部分成功时，合并仅使用成功稿，并记录missingDependencyUnits/partialCoverage，不能宣称已覆盖所有来源。所有版本不覆盖旧版，不写生产active指针；人工审核通过前不启用。代码改动只在本地批次工具，插件和服务器不部署、不自动发送。

## 成本

金额限制关闭，amount=null，不等于零预算；次数限制独立：每任务最多1次。当前价格未知，不再作为执行阻断；费用待账单核对，不套历史截图、不保证严格金额封顶。实际usage中的输入/输出/其他字段、耗时、完成状态和请求ID保留。未返回usage的调用单列未知，不能当作0用量免费。

## 当前仍需集中说明

1. 当前执行环境EPERM必须由同一已验证Mac终端启动；不是再次申请批次授权。
2. TH独立总结来源、PH/MY/VN后台数字ID、原有5个语义/图片缺口待补。
3. 现行政策及生成后本地语言/业务内容须当地BD审核；本批不等人工逐章确认才继续生成，但任何产物都不自动进入生产。
4. 原始聊天、.env、私有映射、密钥和日志都不打包成zip；本批没有新增外部向量服务或微调训练。
'''
(out/'执行说明_先读.md').write_text(text,encoding='utf-8')
for f in ['build.cjs','privacy.cjs','package.cjs','quality.cjs','run.cjs','report.cjs','test.cjs','test-control.cjs','verify-source-identities.cjs']:
 r=subprocess.run(['/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node','--check',str(w/f)],capture_output=True,text=True);assert r.returncode==0,(f,r.stderr)
a=load(w/'authorization.json');assert a['approved'] and state['modelCalls']==0
checks={'syntaxFiles':9,'failures':0,'dataAndGateMockChecks':8,'controllerMockScenarios':5,'actualModelCalls':0,'realGatePassed':False,'firstRequestHash':m['tasks'][0]['requestHash'],'allTaskUnitCeiling':len(m['tasks']),'authorizationAlreadyApproved':True,'sourceVersion':'0.9.50 unchanged','codeVersion':'local-batch-tool-v1','codeHashes':{f:hashlib.sha256((w/f).read_bytes()).hexdigest() for f in ['build.cjs','privacy.cjs','package.cjs','quality.cjs','run.cjs','report.cjs']}}
(out/'本地工具版本与检查.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n')
for p in out.iterdir():
 if p.is_file():p.chmod(0o600)
print(str(out));print(json.dumps(checks,ensure_ascii=False))
