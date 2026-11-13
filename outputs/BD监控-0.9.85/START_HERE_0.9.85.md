# 0.9.85：Haiku 回复 JSON 格式约束适配（待真实验证）

日期2026-11-12，基于当前安装0.9.84。构建号 `0.9.85-schema-20261112`。未安装、未重启服务，本轮真实模型调用0次、真实发送0次；旧版完整保留。

## 实际失败证据

请求 `1316a960-a361-4065-82de-5512f19f9155`：北京时间2026-11-12 14:34左右，Haiku `claude-haiku-4-5-20251001`，HTTP200，end_turn，输入9372、输出693 token，耗时7568ms；1个文字块、963字符，validJSONObjects=0，错误AI_JSON_PARSE。

这不是该请求的网络或鉴权失败，也没有max_tokens截断标记。日志遵守不存正文的要求，不能还原具体错字、引号或判断它是普通文本还是畸形JSON。没有用新付费调用复现、没有读取或输出Key。

同版历史还有两次max_tokens截断，属于另一错误；输出上限继续2400，保留独立截断提示，不混作JSON语法错误。费用待账单核对，不记为免费。

## 本次适配

过去仅用system文字要求JSON。新增 `reply-output-contract.js`，给Haiku使用网关公开示例的 `output_format: {type:'json_schema', schema:...}` 和 `anthropic-beta: structured-outputs-2025-11-13` 请求头，仍为原Messages API、原SDK1.4.0、原代理传输。请求schema不含聊天或个人信息，定义analysis、候选字段、best、handoff、reason。三条候选的数量、隐私、引用、业务决策、安全及模型返回身份仍由原校验检查，不合格不填入。

不发送未确认的output_config、thinking、缓存、tool_choice，不运行任何工具，不增加额外修复请求。Sonnet保持原text-json路径。Haiku与Sonnet输入容量、2400输出上限、价格未知均保持。model仍为发起时所选，不自动切换或降级。

- ai-config.json / model-config.js：模型独立的outputFormat配置，状态接口公开格式约束模式与“真实兼容待验证”。
- stage1-materials.js：预览body和实际body同源，Haiku请求附schema。
- stage1-service.js：同一次Messages请求附文档beta头，预览返回requestOptions；技术日志增加约束模式/版本。400、422和返回仍非JSON给出具体提示，仍只调用一次。
- stage1-privacy.js（两端一致）/ model-output.js：保留安全解析，不补引号、不修写内容；新增有限枚举的JSON错误分类、数字位置及首尾是否花括号，帮助后续定位，不记录返回片段。
- content.js：错误显示格式分类及“已请求JSON Schema（网关文档模式）”。其他插件改动仅同步版本号。
- 所有0.9.84再次索样转人工、D09/D10/E04/A01、订单资料跟进、六店隔离、销量资质、语言、批量、导出和迟到保护保留。

## 文档依据与未验证范围

1. 网关公开“创建格式化输出”示例：
   https://pye0bn2lo4.apifox.cn/485371677e0
   已有2026-11-12公开GET文档快照，示例是/v1/messages、output_format、上述beta头。示例模型是Sonnet4.5，不是当前Haiku；响应示例还混有OpenAI格式，不能视为实际服务兼容证据。
2. Anthropic官方更新确认Haiku4.5支持结构化输出：
   https://claude.com/resources/articles/structured-outputs-on-the-claude-developer-platform
3. 官方当前文档说明GA使用output_config.format；旧output_format需保留beta头：
   https://platform.claude.com/docs/en/build-with-claude/structured-outputs#migrating-from-the-beta

本版沿用网关**明确写出的旧beta形状**，不把官方GA参数擅自套给网关。本地SDK序列化与Mock成功不代表当前令牌分组、当前Haiku网关链路真的支持。公开文档已核对，真实兼容、真实格式成功率、延迟/费用仍未验证。如果网关400或继续忽略schema，提示负责人按请求ID向供应商核对，不自动尝试其他参数、模型或重复收费。

## 安装与真实后台验证（负责人操作）

1. 结束正在运行的批量/自动回复任务，双击 `outputs/安装0.9.85_Haiku格式约束.command`，保持终端开启。
2. 安装器会备份原加载目录，切到0.9.85服务并更新原 `~/Downloads/bd-collector 11`。不复制.env，不删除扩展。
3. 在 `chrome://extensions` 对原插件点“重新加载”；刷新TikTok聊天页并重新打开侧边栏，确认页面0.9.85，Console构建号 `0.9.85-schema-20261112`。
4. 选Haiku，点“准备发送内容预览”（不调用模型），可见实际body新增output_format与schema；Sonnet预览不包含该字段。
5. 负责人确认后，在可正常推荐的对话里**手动点击一次**“AI 推荐”。出现3张AI候选并记录同一请求ID/token才算本次真实返回成功。该点击会产生正常模型费用，不由安装脚本自动执行。检查填入只填不发。
6. 若400/422，或显示“已请求JSON格式约束，但…仍不是合法…”，截图连同请求ID交回。不要反复点，不自动切换。没有免费/预算封顶保证。

## 离线验证

`work/decision-0985/verification.json`：25套测试、15个场景，104个运行JS/CJS语法检查；旧决策与业务回归全过。

`schema-output-results.json`：11项专项检查。使用受保护模块加载同一SDK1.4.0，仅覆盖fetch为本地假响应，验证SDK实际POST URL、model、body、schema及beta头与预览一致。模拟200、400、忽略schema、JSON字段错误、max_tokens、错模型及日志隐私，不进行DNS/TLS/模型请求。

`delivery-verification.json`：旧版哈希、共享代码一致性、受保护传输哈希和安装状态。真实网关/真实后台未验收；无付费探测。

## 回滚

安装器生成 `outputs/backups/0.9.85安装前_时间/` 并输出路径，包含loaded-plugin与“服务与回滚索引.json”。停止0.9.85终端，按索引恢复原加载目录和0.9.84服务；或停掉新服务后重新运行0.9.84原安装脚本。重新加载扩展、刷新TikTok和侧边栏；不要删除插件。旧版源码、代理和受保护传输未修改。
