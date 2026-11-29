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
    Write-Host '本机服务：当前进程没有返回 AI 引擎版本，无法确认它是 0.9.135。请核对运行的 BD 服务窗口。'; exit 1
}
if ([string]$state.replyEngineBuild -notmatch '^\d{1,4}(\.\d{1,4}){1,3}$') { Write-Host '本机服务：版本字段无法识别。'; exit 1 }
Write-Host ('本机服务：运行中的 AI 引擎 ' + $state.replyEngineBuild)
if ([string]$state.replyEngineBuild -ne '0.9.135') {
    Write-Host '版本提示：当前服务与截图中的页面版本 0.9.135 不一致。'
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
    Write-Host '本机服务：当前目录或运行时与 0.9.135 安装包不匹配，未执行程序。'; exit 1
}
& $exe (Join-Path $PSScriptRoot 'check.cjs') --service $service
exit $LASTEXITCODE
