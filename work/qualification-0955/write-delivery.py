from pathlib import Path
r=Path.cwd();p=r/'outputs/bd-collector-step1-0.9.55';s=r/'outputs/BD监控-0.9.55'
command='#!/bin/zsh\nset -eu\nexec "/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" "'+str(r/'work/qualification-0955/install-single-service.cjs')+'" --install\n'
for f in [r/'outputs/安装0.9.55资质判断.command',s/'启动监控.command',s/'启动人工回复测试.command']:
 f.write_text(command);f.chmod(0o755)
for f in s.glob('START_HERE_*.md'):f.unlink()
doc='''# 0.9.55 · 达人资质自动判断

## 安装与重新加载

准备目录：
- 插件：outputs/bd-collector-step1-0.9.55/
- 配套服务：outputs/BD监控-0.9.55/（将数值资质附入AI合作摘要；不改变推荐匹配）
- 安装包：outputs/bd-collector-step1-0.9.55.zip

旧0.9.54和0.9.53目录保持原样。本轮未替换正在运行的插件/服务，未调用付费模型，未发送消息。

在普通Mac终端执行：

```sh
"/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/work/qualification-0955/install-single-service.cjs" --install
```

也可双击 outputs/安装0.9.55资质判断.command。此脚本先备份原加载目录和服务索引，再停止已核实目录的旧8788服务、启动0.9.55。批量任务或AI请求运行中拒绝升级。原Key继续从既有服务.env读取，不放到命令中。保持终端开启。

然后到chrome://extensions对原BD插件点“重新加载”，刷新TikTok后台聊天页，关闭再打开侧边栏。不要卸载重装。安装脚本会更新原加载目录 ~/Downloads/bd-collector 11，保留扩展ID与Chrome存储；如是其他电脑，覆盖该电脑原插件文件夹后重新加载，不要使用这个Mac专用安装脚本。

单独只覆盖插件也能查询资质，但AI请求带入资质需要配套0.9.55服务，所以本机建议完整安装。

## 使用与规则

打开当前达人的对话、顶栏与资料卡名字一致后，自动复用既有更多信息网址捕获 → background打开详情页 → readDetail/readEcomVideos → saveDetail → 关闭自己打开的标签页流程。新功能没有新写一套详情采集器。

输入框仍聚焦时延后，失去焦点后再查；页面在后台也延后。批量任务运行中不自动查；批量任务新开始时取消尚未完成的自动资质查询。详情页沿用原采集流程短暂前台加载；如果用户切到其他标签页，不强行再抢回焦点。不会关闭手动打开的详情页。

推荐模块AI推荐右侧显示可展开标签：
- 绿色：条件符合。
- 红色：列出所有低于阈值的指标，注明实际值与要求。
- 黄色：已有值达标、但有指标缺失时显示人工判断及缺少项。
- 灰色：查询资质中，或输入/批量任务结束后再查。

展开可看成交件数、预计发布率、最高播放、平均播放参考、各区块统计时间范围和查询时间。旁边有刷新按钮。缺少统计日期时明确“未读到”，不沿用其他区块的日期猜测。

默认判断：成交件数≥500、预计发布率≥60%、电商视频最高播放≥1000。按最后补充要求使用最高值；平均值仅供参考，不能用它代替最高值验收。

ornlengfinds样例：1899件、96.29%、视频4170/2166/1123时判断条件符合；最高播放4170，平均约2486.33。此例已在离线固定样本验证，尚未读取真实账号页面确认。

完整字段加载且稳定后关页；缺字段时最多等待约24秒收集，再关闭并将缺失标人工判断，后台总超时30秒。网络失败则显示具体人工判断原因，不伪造数值。

## 配置、缓存、隐私

阈值集中于creator-qualification.js的DEFAULTS，并可由chrome.storage.local的config.creatorQualification覆盖：

```json
{"minUnits":500,"minRate":60,"minViews":1000,"videoMode":"max","cacheDays":7}
```

videoMode可为max / average / min，默认max。修改配置后页面刷新生效；旧缓存按新阈值重新判断。

缓存key为bdCreatorQualifications，按shop_id+规范化用户名隔离；有效期7天。bdCooperationSummaries中同身份的qualification字段记录数值资质摘要。7天内再次打开无需详情页，显示N分钟前/天前查询。刷新可主动重查；缺失字段结果也缓存，避免反复开页，可手动刷新。

AI预览及请求中的cooperation.qualification只带成交、履约率、最高/平均/用于判断的播放值、取值方式、结果枚举与数字查询时间。不带用户名、简介、邮箱、详情URL或视频标题；服务端再次白名单筛选。未查得则为null，不当成0。资质不会自动改写原话术匹配、自动调用模型或自动发送。

数字兼容1.2万、10K+、1,899、96.29%；--、空白、不可解析值为缺失。成交只读销量区块、预计发布率只读合作指标区块，避免误用全页面其他指标。视频优先读取可识别眼睛图标计数，原有日期行解析作后备；真实DOM结构仍需下面验收。

## 验收状态与真实后台检查

准备完成：新版本插件、服务、安装命令、zip与回滚说明。
离线通过：22项资质/控制器检查及46项原推荐/HTTP/UI回归；全部JS语法检查。没有将Mock称为真实后台通过。
真实后台待确认：
1. 打开ornlengfinds，确认标签绿色、成交1899、履约率96.29%、最高4170；统计日期对应页面。
2. 低成交达人显示实际成交及≥500要求；多项不符全部列出。
3. 缺预计发布率/视频的达人显示黄色人工判断，不当作0。
4. 7天内再开同一达人不新建详情页；点刷新后重新读取。
5. 聚焦聊天输入框时不打开详情；移出焦点后查询。批量运行中不查；原推荐、批量采集/邀请正常。
6. 点AI发送内容预览，检查cooperation.qualification只有数值与枚举；AI仍仅手动生成、只填入。

真实后台与模型内容审核：待负责人验收；本轮真实模型调用0、发送消息0。没有部署或启用自动发送。

## 改动文件与回滚

插件新增creator-qualification.js；修改content.js、background.js、stage1-context.js、ai-background.js（服务版本提示）、reply-console.js、sidepanel.html、manifest.json、使用说明.md。
服务新增creator-qualification.js；修改stage1-context.js、stage1-materials.js（只增加数值摘要）、stage1-service.js/bd-monitor-server.js/package.json（版本同步）、启动脚本和本文档。网关、模型与代理传输不变。

安装器打印 outputs/backups/0.9.55安装前_时间戳。Ctrl+C停止新服务，把其中loaded-plugin覆盖回原加载目录，Chrome重新加载并刷新TikTok；按服务与回滚索引.json恢复旧服务。旧版全部保留。zip仅含插件运行文件和使用说明，不含案例、原始聊天、.env、密钥或日志。
'''
(r/'outputs/0.9.55_资质判断_使用与验收.md').write_text(doc)
(s/'START_HERE_0.9.55.md').write_text(doc)
f=p/'使用说明.md';f.write_text(doc+'\n\n---\n以下是旧版使用说明，资质功能以上文为准。\n\n'+f.read_text())
