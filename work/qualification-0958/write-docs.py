from pathlib import Path
r=Path.cwd();p=r/'outputs/bd-collector-step1-0.9.58'
doc='''# 0.9.58 · 资质区块解析、渲染诊断与最小化窗口回退

## 修复范围与状态

基于0.9.57新建0.9.58，旧版未改。本次只更新插件；AI服务仍使用0.9.57，无需重启或更改模型/网关。新插件的页面build为0.9.58-qualification-20261105；它的AI后台明确接受配套服务0.9.57。

已发现的代码缺口：资质解析曾被readHeader的姓名/类目识别挡住；文本成对解析漏掉同一行、嵌套节点的标签/数字；顶部导航与正文有同名标题，必须排除tab/button/nav，逐个候选找到真实指标区块。新资质流程不依赖姓名头，数字严格限定在销量、合作指标、电商视频内，不拿全页其他数字凑结果。

已实现并离线通过：区块解析10项、后台/最小化窗口broker10项、原AI手动完整链路9项、推荐卡片UI9项。样例1899、96.29%、4170/2166/1123得到条件符合，最高4170。Mock不代表真实TikTok渲染已验证；本轮未读到真实后台页面数据、未调用付费模型、未发送消息。

## 更新步骤

双击 outputs/安装0.9.58资质修复.command，或普通Mac终端执行：

```sh
"/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/work/qualification-0958/install-plugin.cjs" --install
```

仅备份并覆盖原加载目录 ~/Downloads/bd-collector 11，不清Chrome数据，不重启服务。随后chrome://extensions重新加载原插件；刷新所有TikTok聊天/详情页，关闭重开侧边栏。不要卸载重装。Console的[BD版本]应显示runtimeVersion=0.9.58、contentBuild=0.9.58-qualification-20261105；推荐区显示v0.9.58。

如在其他电脑，解压zip覆盖那台电脑原插件目录，再重新加载与刷新；Mac安装脚本仅适合本机原路径。

## 新的读取流程

1. 当前聊天与资料卡名字一致、非输入状态、没有批量任务时，复用更多信息网址捕获；在本机Console记录cid、来源“资料卡更多信息捕获网址的cid参数”、详情地址。URL日志保留cid/shop_id等必要参数，隐藏cname并删除签名/token等参数值；实际导航地址不改成日志里的脱敏地址。
2. chrome.tabs.create(active:false)打开详情；先等待主体非loading，随后依次对销量、合作指标、电商视频执行scrollIntoView，每区块最多等待3秒，数字出现并短暂稳定后进入下一区块。
3. 成交按“成交件数”标签、预计发布率按相应标签、播放按该电商视频区块的眼睛图标旁数字；延续原日期行排序后备解析。支持1,899、1.2万、10K+、--；缺失不当0。沿用既有readDetail/saveDetail保存达人资料；资质不受资料头暂未识别影响。
4. 普通后台页三项始终全空才回退一次 chrome.windows.create({url,state:'minimized',focused:false})。独立窗口使用同一登录环境，依旧不激活聊天之外的窗口；重新执行主体/区块读取。正常读完关闭插件自己开的资源。
5. 后台每次尝试最多约15秒；本次新加一次独立窗口回退，整体上限约30秒。每个区块仍最多等3秒，不会无界卡住。部分字段有值则保留并标缺失，不一律判失败。检测到登录页会明确提示先登录，而不重复开窗口。
6. AI推荐不等待资格任务，不取消已提交的AI预览/请求；批量任务启动时照旧取消资格查询。阈值、最高播放、7天缓存和3秒间隔不变。

最小化窗口也可能被Chrome/TikTok暂停渲染，不能在未实测前保证能读全。失败会清楚列出最终地址、标题、主体状态、三个区块是否存在及原文片段，方便继续定位；绝不把缺失当成条件符合。

## 调试开关与日志

侧边栏顶部“设置 / 备用上传 / 导出” → 勾选“资质调试：保留详情页不关闭” → 点击“保存设置”。默认关闭，配置名qualificationDebugKeepPage。

开启后查询完成不关闭插件打开的后台详情页或最小化窗口。若发生回退，两次尝试的页面都可能保留，日志打印tabId/windowId；负责人可自己切过去或从系统窗口列表恢复最小化窗口。插件不替你激活它们，停止自动扫描后释放任务。调试完成后手动关闭保留页，并取消开关保存。

[BD资质]日志包括：
- cid及来源，打开的规范化详情URL；
- 后台页最终URL与页面标题，足以发现/login等跳转；
- readyState，blocks.sales/blocks.cooperation/blocks.videos是否found；
- 每个区块raw，先脱敏再截断200字；
- 等待主体、滚动哪个区块、解析、是否回退最小化窗口、耗时和三项数值。

sales=销量，cooperation=合作指标，videos=电商视频。页面和Service Worker都有日志，区块诊断及最终位置会镜像到IM页Console。日志仅本机Console，不写进ai-events、请求或安装包；用户名、电话、邮箱、链接、凭据先打码，不保存聊天正文。资质数字与时间范围仍进入既有数值缓存/合作摘要，AI仅在手动推荐时使用数值字段。

## 真实后台验收

1. 打开ornlengfinds。0.9.57留下的“三项全缺失”缓存会自动失效重查，不必等七天。若当前有其他有效缓存，可点标签里的刷新。
2. 应看到成交1899、预计发布率96.29%、电商视频最高4170并显示条件符合；展开检查统计区间、查询时间、读取方式（后台标签页/最小化独立窗口）。平均播放仅参考，不作为阈值。
3. 若仍全空：开启保留详情页开关并保存，再点刷新。检查最终URL/标题是否登录页，三个found和200字raw分别是什么；切到被保留的页面，确认真实数据是否已经出现。把这些[BD资质]日志发回，避免只凭“全缺失”推测原因。
4. 查询中/失败时仍可点AI推荐，输入框草稿不变，聊天页不跳转；批量任务不受干扰。

当前真实后台结果：待负责人验收。离线样例的1899/96.29/4170不是本轮从账号读取到的数据，不作为已验收结论。

## 文件与回滚

新增qualification-dom.js、qualification-diagnostics.js；修改detail-broker.js、content.js、creator-qualification.js、background.js、popup.html/popup.js、manifest.json、reply-console.js/ai-background.js（仅新页面build标识，AI服务版本仍0.9.57）、使用说明.md。main-world、模型/传输、话术库和服务端未改。

zip仅插件运行文件和说明，无原始聊天、案例库、.env、密钥、抓取结果或运行日志。

安装前备份在outputs/backups/0.9.58安装前_时间戳/loaded-plugin。覆盖回原插件目录后重新加载并刷新所有TikTok页。不要卸载。调试保留的页面不会由回滚脚本强行关闭，请自行关闭。
'''
(r/'outputs/0.9.58_资质读取修复与调试.md').write_text(doc)
f=p/'使用说明.md';f.write_text(doc+'\n\n---\n以下是旧版本历史说明；资质流程以以上0.9.58为准。\n\n'+f.read_text())
