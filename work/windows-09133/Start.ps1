$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$node = Join-Path $PSScriptRoot 'runtime\node.exe'
$service = Join-Path $PSScriptRoot 'outputs\service'
$arkFile = Join-Path $env:LOCALAPPDATA 'BD-Reply\ark-key.dpapi'
$settingsDir = if ($env:BD_ENV_DIR) { $env:BD_ENV_DIR } else { $service }
$settingsFile = Join-Path $settingsDir '.env'
$hasFileKey = (Test-Path -LiteralPath $settingsFile) -and (Select-String -LiteralPath $settingsFile -Pattern '^\s*(ARK_API_KEY|ANTHROPIC_API_KEY)\s*=\s*\S+' -Quiet)
if (!$env:ANTHROPIC_API_KEY -and !$env:ARK_API_KEY -and !$hasFileKey -and !(Test-Path -LiteralPath $arkFile)) {
    $option = Read-Host '首次配置：1 豆包，2 原 Claude 网关，直接按回车先启动服务'
    if ($option -eq '1') { & (Join-Path $PSScriptRoot 'Configure-Doubao.ps1') }
    if ($option -eq '2') {
        $secret = Read-Host '输入本店 Claude 网关密钥（输入隐藏，本次启动有效）' -AsSecureString
        $env:ANTHROPIC_API_KEY = [Net.NetworkCredential]::new('', $secret).Password
    }
} elseif (!$env:ANTHROPIC_API_KEY -and !$hasFileKey) {
    $secret = Read-Host '如同时使用 Claude，可输入网关密钥；只用豆包直接按回车' -AsSecureString
    if ($secret.Length) { $env:ANTHROPIC_API_KEY = [Net.NetworkCredential]::new('', $secret).Password }
}
if (!$env:HTTPS_PROXY -and !$env:ALL_PROXY) {
    $uri = [Uri]'https://model.hzysofti.cn'
    $proxy = [Net.WebRequest]::GetSystemWebProxy().GetProxy($uri)
    if ($proxy -and $proxy -ne $uri) { $env:HTTPS_PROXY = $proxy.AbsoluteUri }
}
$env:PORT = '8788'
Write-Host "Chrome 插件目录：$(Join-Path $PSScriptRoot 'extension')"
Write-Host '请保持本窗口开启。豆包可在运行中用 Configure-Doubao.cmd 更换密钥。'
& $node (Join-Path $service 'bd-monitor-server.js')
exit $LASTEXITCODE
