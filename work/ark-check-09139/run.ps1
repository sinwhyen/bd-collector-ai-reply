$ErrorActionPreference = 'Stop'
function Read-BdStatus([string]$endpoint) {
    $req = [Net.HttpWebRequest]::Create("http://127.0.0.1:8788/api/$endpoint")
    $req.Proxy = $null
    $req.AllowAutoRedirect = $false
    $req.Timeout = 3500
    $req.ReadWriteTimeout = 3500
    $resp = $req.GetResponse()
    try {
        if ([int]$resp.StatusCode -ne 200) { throw 'Unexpected local response' }
        $reader = New-Object IO.StreamReader($resp.GetResponseStream())
        try { return ($reader.ReadToEnd() | ConvertFrom-Json) } finally { $reader.Dispose() }
    } finally { $resp.Close() }
}

try { $health = Read-BdStatus 'health' } catch {
    Write-Host '本机服务：无法读取 8788 的健康状态。请确认原来的 BD 服务窗口仍在运行。'; exit 1
}
if ($health.service -ne 'bd-monitor' -or $health.ok -ne $true) {
    Write-Host '本机服务：8788 有响应，但响应不符合 BD 健康接口。'; exit 1
}
try { $state = Read-BdStatus 'ai-status' } catch {
    Write-Host '本机服务：BD 已响应，无法取得 AI 服务状态。'; exit 1
}
if (!$state.ok -or !$state.pid -or $state.pid -ne $health.pid) {
    Write-Host '本机服务：AI 状态未就绪或服务刚刚切换，请稍后再运行本工具。'; exit 1
}
if (!$state.replyEngineBuild) {
    Write-Host '本机服务：当前进程没有返回 AI 引擎版本，无法确认它是 0.9.139。请核对运行的 BD 服务窗口。'; exit 1
}
if ([string]$state.replyEngineBuild -notmatch '^\d{1,4}(\.\d{1,4}){1,3}$') { Write-Host '本机服务：版本字段无法识别。'; exit 1 }
Write-Host ('本机服务：运行中的 AI 引擎 ' + $state.replyEngineBuild)
if ([string]$state.replyEngineBuild -ne '0.9.139') {
    Write-Host '版本提示：当前服务与截图中的页面版本 0.9.139 不一致。'
}
try {
    $service = [string]$state.serviceDirectory
    if ($service -notmatch '^[a-zA-Z]:\\') { throw 'Invalid path' }
    $service = [IO.Path]::GetFullPath($service)
    if (!$service.EndsWith('\outputs\service', [StringComparison]::OrdinalIgnoreCase)) { throw 'Unknown layout' }
    $app = (Get-Item -LiteralPath $service).Parent.Parent.FullName
    $exe = Join-Path $app 'runtime\node.exe'
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $exe).Hash
    if ($hash -ne '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6') { throw 'Unexpected runtime' }
} catch {
    Write-Host '本机服务：当前目录或运行时与 0.9.139 安装包不匹配，未执行程序。'; exit 1
}

# Probe the user's effective Windows route to Ark itself. HEAD sends no chat or API key.
$uri = [Uri]'https://ark.cn-beijing.volces.com/api/v3/chat/completions'
$route = [Net.WebRequest]::GetSystemWebProxy()
try {
    $via = $route.GetProxy($uri)
    if ($null -eq $via -or $via -eq $uri) { Write-Host 'Windows 针对此域名选择：直连' }
    else { Write-Host 'Windows 针对此域名选择：代理' }
} catch { Write-Host 'Windows 针对此域名选择：无法判断' }

Write-Host '检查一：安装包 Node 的默认连接方式'
& $exe (Join-Path $PSScriptRoot 'check.cjs') --service $service
$nodeStatus = $LASTEXITCODE
Write-Host '检查二：Windows 系统设置的连接方式'
$resp = $null
$winStatus = 0
try {
    $req = [Net.HttpWebRequest]::Create($uri)
    $req.Proxy = $route
    $req.Method = 'HEAD'
    $req.AllowAutoRedirect = $false
    $req.Timeout = 12000
    $resp = $req.GetResponse()
} catch [Net.WebException] {
    $resp = $_.Exception.Response
    if (!$resp) { Write-Host ('Windows 连接结果：' + $_.Exception.Status) }
} catch { Write-Host 'Windows 连接结果：未取得响应。' }
if ($resp) {
    try { $winStatus = [int]$resp.StatusCode; Write-Host ('Windows 连接结果：HTTP ' + $winStatus) }
    finally { $resp.Close() }
}
if ($winStatus -eq 407 -or $nodeStatus -eq 3) { Write-Host '判断：至少一条路径要求代理身份验证。' }
elseif ($nodeStatus -eq 0 -and $winStatus -gt 0) { Write-Host '判断：两种路径目前都收到 HTTP 响应。请回到原对话，点一次重试生成。' }
elseif ($nodeStatus -eq 2 -and $winStatus -gt 0) { Write-Host '判断：Windows 路径收到了响应，Node 默认路径连接失败。请保留这几行结果以核对本地服务的代理或证书设置。' }
elseif ($nodeStatus -eq 2) { Write-Host '判断：两种路径当前都未收到 HTTP 响应。请核对这台电脑到方舟的网络连接。' }
elseif ($nodeStatus -eq 0) { Write-Host '判断：Node 默认路径当前已收到 HTTP 响应。请回到原对话重试一次。' }
else { Write-Host '判断：检查未完整运行，请保留以上结果。' }
