from pathlib import Path
import json,hashlib
r=Path.cwd();p=r/'outputs/bd-collector-step1-0.9.59';w=r/'work/rule-ui-0959'
audit={'version':'0.9.59','ruleLibraryUnchangedSha256':hashlib.sha256((p/'reply-lib.js').read_bytes()).hexdigest(),'specificChatExportFound':False,'reproduction':{'library':'PH','previousBdEntry':49,'previousBdScene':'发货很久了，催拍视频','creatorText':'synthetic unmatched text; not actual creator data','beforeContextBackfill':[],'afterContextBackfill':[53,52],'oldCacheKey':'only last message sender/text, unchanged across backfill','fixedCacheKey':'same-store/conversation + relevant original-message window incl last15BD'},'renderFindings':['renderReply cleared rpList before any temporary warning; no prior card preservation','sidepanel used one combined AI/rule card container on every refresh'],'directAiOverwriteOfRuleData':False,'realModelCallsThisTask':0}
(w/'cause-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
doc='''# 0.9.59 · 规则推荐与AI分区、历史上下文缓存修复

## 查明了什么

话术库reply-lib.js在0.9.54、0.9.57、0.9.58和本版字节相同，SHA256为d2e5df97224eafac1219dc62593c24eb7e2ebe5b5c9d9ab26e62c907e9412db7，没有改坏规则文件或编号。

“没有匹配到常见问题，请人工回复”原来只在rp.data.items确实为0时显示，并不是AI失败直接把规则结果赋成0。发现并复现的缓存问题：updateReply只用最后一条消息sender/text作缓存key。先看到达人尾句、没有前面的BD话术时，缓存0条；稍后历史BD内容加载出来，尾句相同，就跳过了suggest重新匹配。

复现使用PH库第49条“发货很久了，催拍视频”和一条无关键词的测试回复：只有尾句时0条；补入BD49后，引擎实际返回53、52，理由正是“按流程：上一步是『发货很久了，催拍视频』”。旧缓存key不变，新版会重新计算。没有对itzmehjam硬编码任何编号。

还有两处显示问题：页面renderReply收到临时提示也先清空规则列表；侧边栏将AI和规则卡片混在replyCards里整块重画。本版均改为独立区域、独立状态。

本地没有找到itzmehjam的聊天导出原文，不能声称已经重放并确定其只触发了其中某一个分支。已用实际updateReply/渲染函数证明以上缺陷和修复，真实聊天验收仍请负责人刷新后确认。[BD规则]日志给出店铺、输入指纹、读取消息数、回看BD条数、规则名和编号，不打印聊天正文，方便核对前文是否真的读到了。

## 新行为

页面和侧边栏均为：
1. AI推荐区：AI按钮、资质、AI状态/错误、分析、输入预览及AI卡片。
2. 规则推荐区：本店话术卡片、编号、匹配理由和独立状态。

AI未调用、超预算、连接失败、模型成功返回、资质刷新，只能改AI/资质区域，不清规则数据。刷新推荐明确调用规则刷新接口；同一输入的刷新不会清AI卡片或发起模型调用。规则区真正匹配不到时统一显示“话术库没有匹配，可以点 AI 推荐”。

规则缓存按当前会话+店铺+相关原文窗口计算，包含向前最多15条BD（与既有流程引擎回看范围一致）及其间达人消息；补历史、原文恢复或前文更正都会触发重算，不再只看尾句。使用已有cleanBuffer的原文规范化，匹配引擎/关键词/NEXT/FOLLOW/编号全部不改。

临时资料卡刷新、消息区域重建、原文尚未准备好时，保留同一对话已有规则卡片并注明状态；暂不可安全填入时禁用填入，不拿译文乱匹配。真实换达人、换店铺或收到新的有效聊天问题时仍会重算/清理旧上下文，不能把上一个人的建议一直保留。

规则卡片和AI卡片各自的填入来源/索引、语言切换保留；均只填入、不发送。旧卡片回调有上下文/店铺/输入指纹检查，防止切会话后填错。

## 安装与重新加载

新插件目录：outputs/bd-collector-step1-0.9.59/；zip同名。旧0.9.58保留。

双击 outputs/安装0.9.59推荐分区修复.command，或普通Mac终端执行：

```sh
"/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/work/rule-ui-0959/install-plugin.cjs" --install
```

仅备份并覆盖原加载目录 ~/Downloads/bd-collector 11，不清存储、不重启服务。到chrome://extensions重新加载原插件，刷新全部TikTok聊天页，关闭重开侧边栏。不要卸载重装。Console [BD版本]应为runtimeVersion=0.9.59、contentBuild=0.9.59-rule-regions-20261105；推荐区显示v0.9.59。AI配套服务仍为0.9.57，不需要换服务、模型或网关。

## 真实后台验收

1. 打开itzmehjam，等资料卡/消息原文就绪。确认AI区在上、规则区在下，规则区恢复卡片和流程理由；若前文已包含库49，应能看到53、52。若没有，查看[BD规则]中的回看BD数量与输出编号；需要时向上加载前文再点刷新推荐，不能在没有读到前文时凭空推荐特定阶段。
2. 点AI推荐，成功、失败或超预算时，规则卡片和原匹配理由都保持。请求仅手动触发，填入不发送。
3. 刷新资质、刷新推荐，规则卡片仍在；本地语/英文切换两区正常。
4. 换到真正无匹配的对话，规则区出现“话术库没有匹配，可以点 AI 推荐”。换店/换达人不沿用旧卡片。

## 检查结果与边界

离线56项通过：上下文与实际updateReply11项、实际页面渲染8项、实际侧边栏渲染8项、既有资质解析/后台窗口20项、原手动AI完整链路Mock9项。全部JS语法检查通过。本轮没有真实模型调用、没有发送消息，也没有声称itzmehjam真实后台已验收。

只改插件：新增rule-context.js；修改content.js、reply-console.js、sidepanel.html、manifest.json、ai-background.js（仅构建标识/版本提示）、使用说明.md。reply-lib.js、main-world.js、资质解析/窗口broker、发送/采集执行文件和服务端未改。

zip只含运行文件和说明，无原始聊天、案例、日志、.env或密钥。安装器打印outputs/backups/0.9.59安装前_时间戳。回滚时把其中loaded-plugin覆盖回原目录，重新加载并刷新全部TikTok页；无需卸载。
'''
(r/'outputs/0.9.59_规则与AI分区修复.md').write_text(doc)
f=p/'使用说明.md';f.write_text(doc+'\n\n---\n以下为旧版本历史说明，推荐显示逻辑以上文为准。\n\n'+f.read_text())
