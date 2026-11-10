# coding: utf-8
from pathlib import Path
import json,shutil,subprocess,hashlib
base=Path.cwd();w=base/'work/proxy-transport-20261104';out=base/'outputs/Mac代理诊断与同路由生成准备_0.9.50';out.mkdir(exist_ok=True,mode=0o700)
node='/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node'
command=('bd_diag_node="'+node+'"\n'+'bd_diag_dir="'+str(w)+'"\n'+
 '"$bd_diag_node" "$bd_diag_dir/diagnose-proxy.cjs" --diagnose &&\n'+
 '"$bd_diag_node" "$bd_diag_dir/prepare-generation.cjs"\n')
(w/'Mac代理诊断.command').write_text('#!/bin/zsh\n# Only diagnose and prepare. Never invoke generation here.\n'+command,encoding='utf-8');(w/'Mac代理诊断.command').chmod(0o700)
(out/'Mac终端完整命令.txt').write_text(command,encoding='utf-8')
text='''# Mac代理诊断修正与生成命令准备

## 本次状态

已修复工具与共用传输，12项协议模拟及1项完整SDK原生HTTP链路模拟通过。**你的上一份skipped_to_avoid_bypassing_proxy_or_environment_policy表示未执行DNS/TLS，既不是通过，也不是网络失败。** 之前Codex进程中不走代理的ENOTFOUND不能用来证明你Mac代理路线不可达。

本轮没有向网关重发生成、没有模型探测或付费调用。没有关闭代理、修改系统设置、关闭证书校验或切换网关/模型。

## 读取了什么、旧SDK实际用什么

- 旧结果记录了HTTP/HTTPS/SOCKS启用，但没有保存代理的实际地址/端口。新工具只读scutil --proxy的全局实际值：HTTPSProxy/HTTPSPort、SOCKSProxy/SOCKSPort及例外/PAC开关；不会把作用域配置误当全局配置。
- 只输出经校验的host/port和开关，不输出认证头、代理用户名/密码或API Key。
- 现有一次性执行器用SDK1.4.0默认fetch，未读取macOS scutil。你上次返回的进程无环境代理变量且Node环境代理开关关闭，所以“系统代理开着”不等于旧SDK用了它。
- 修复后，诊断connectTarget与新本机生成执行器createSDKClient共用shared-transport.cjs。SDK显式安装同一routedFetch/代理隧道连接器，不再靠系统代理被Node自动发现。
- 本次只接本机单次手册工具；生产服务器和插件SDK路径未部署改动，不能声称全项目已经使用代理。

## 路由规则与支持范围

现有HTTPS_PROXY/ALL_PROXY优先；随后使用系统HTTPS目标代理，再使用系统SOCKS5。尊重已有NO_PROXY/系统例外。不会猜端口或在连接失败后切换路线。系统HTTPSProxy是HTTPS目标使用的HTTP CONNECT入口，不擅自当作“到代理自身也必须TLS”；环境https://代理则验证两层TLS。

- HTTP代理：只发送不带认证的CONNECT model.hzysofti.cn:443。建立隧道后验证目标证书。
- HTTPS代理：先验证代理证书，再CONNECT，再验证目标证书。
- SOCKS5：仅协商无认证方法，发送域名类型ATYP3，让代理解析目标域名；不发送用户名/密码。
- PAC/WPAD：本版本不猜测PAC最终路线。缺少“当前目标已解析的有效代理地址/端口/明确DIRECT结果”时精确报缺，不默认为直连。
- 认证代理：URL中含凭据、HTTP407、SOCKS要求认证时停止。当前不允许携带认证信息，因此需要既有的无认证本地入口，不能让你把密码发出来。

## 结果分层

JSON分别记录：

1. dns.localTarget：代理负责解析时为not_required_proxy_resolves_target，不做本地网关DNS探测，不会因此判网关失败。
2. dns.proxyEndpoint：仅解析代理主机（IP入口不需要DNS）。失败表示无法解析代理端点，不等于网关域名不存在。
3. layers.proxy_tcp / proxy_tls：代理连接及必要的代理证书校验。
4. layers.proxy_connect或socks_greeting/socks_connect：隧道是否建立、是否要求认证。不会发送认证信息。
5. layers.target_tls：目标网关TLS是否通过，rejectUnauthorized始终true。

隧道建立说明代理已建立目标连接，不冒充独立验证了远端DNS。目标TLS通过仅表示该条网络路线可用，**不证明API Key、模型权限或生成已经成功**。

诊断不向目标网关发HTTP/API请求，不发送聊天。HTTP代理的CONNECT本身是代理控制请求，因此单独计数proxyConnectRequests，不笼统写“所有HTTP请求为0”；targetHttpRequests和modelRequests为0。

## 完整Mac终端命令

复制执行以下整段：

```sh
'''+command+'''
```

也可执行：

```sh
zsh "'''+str(w/'Mac代理诊断.command')+'''"
```

第一步失败会返回非零，第二步不会执行；不会重复旧的跳过分支。旧diagnose-local.cjs --transport入口也已转交新工具，但推荐使用上面的明确新路径。

结果文件：
- work/proxy-transport-20261104/proxy-diagnostic.json：实际路由、分层结果、脱敏异常。
- 只有TLS成功才准备generation-plan.json，状态PREPARED_NOT_AUTHORIZED。

## 一次手册生成的后续命令

网络通过后，prepare-generation.cjs会输出本机完整生成命令。它锁定：现有PH寄样材料哈希、5标准参考+第2/5/6例13条证据、claude-sonnet-5-5、输出2048、最多1次、探测0、重试0、thinking/缓存关闭。金额限制关闭，不再索要预算上限，未知费用不记免费。

准备过程不会发送请求，也不会创建generation-approval.json。旧已消耗授权不复用。本轮仍未授权新的一次生成；需要你确认该单批后，才创建有效新授权。若你直接运行生成命令而没有新授权，会本地报NEW_BATCH_APPROVAL_REQUIRED，不读取或发送密钥。

生成前会重新读取同一代理配置，校验路由指纹、Node版本、共用传输代码哈希和30分钟内的诊断。任何变化都要求重新诊断，避免诊断与实际SDK走不同路线。不会自动修改代理或降级TLS。

## 目前准确缺少的证据/配置

当前Codex进程的scutil视图看不到你终端已启用的实际代理端点。没有猜测127.0.0.1的任何端口；缺的是同一Mac终端里的HTTPSProxy/HTTPSPort或SOCKSProxy/SOCKSPort实际值。新命令会自行读取，正常情况下无需手填。

如果新结果是PAC_EFFECTIVE_PROXY_REQUIRED，需要当前目标的现有PAC解析结果；如果是PROXY_AUTH_REQUIRED_NO_CREDENTIALS_SENT，需要既有无认证入口或另行明确认证边界；不会索要密码或改系统配置。

## 文件与验证

仅修改本地诊断入口，新增代理选择、共用传输、准备和受授权保护的单次执行工具；原入口备份在此work目录。0.9.50插件、生产服务器、原材料和旧已消耗记录未动，不部署新版。

离线测试覆盖真实scutil结构解析、未显式配置不直连、HTTP CONNECT、SOCKS5域名转发、407/认证方法停止、双层证书验证开关、SDK注入同连接器及目标端点限制。TLS行为为内存模拟，实际Mac代理/TLS结果仍待你运行上述命令，不能写已通过。
'''
(out/'修正说明与完整命令.md').write_text(text,encoding='utf-8')
for src,dst in [('sdk-native-offline.json','SDK原生HTTP链路离线结果.json'),('offline-tests.json','离线测试结果.json'),('current-read-only-check.json','当前进程只读配置检查.json')]:shutil.copyfile(w/src,out/dst)
files=['proxy-policy.cjs','shared-transport.cjs','diagnose-proxy.cjs','prepare-generation.cjs','generate-once.cjs','test-offline.cjs','test-sdk-native.cjs']
checks=[]
for f in files:
 r=subprocess.run([node,'--check',str(w/f)],capture_output=True,text=True);assert r.returncode==0,(f,r.stderr);checks.append(f)
r=subprocess.run([node,'--check',str(base/'work/diagnosis-20261104/diagnose-local.cjs')],capture_output=True,text=True);assert r.returncode==0,r.stderr
assert not (w/'generation-approval.json').exists()
assert not (w/'generation-consumed.json').exists()
old=json.loads((base/'work/authorized-manual-20261104/approval.json').read_text());assert old['authorizationClosed'] and not old['startApproved']
result={'syntaxChecked':len(checks)+1,'syntaxFailures':0,'mockTests':13,'newModelRequests':0,'newAuthorizationCreated':False,'oldAuthorizationClosed':True,'actualMacProxyTLS':'not_yet_run','sourceHashes':{f:hashlib.sha256((w/f).read_bytes()).hexdigest() for f in files}}
(out/'交付验证.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
for p in out.iterdir():
 if p.is_file():p.chmod(0o600)
print(str(out));print(json.dumps(result,ensure_ascii=False))
