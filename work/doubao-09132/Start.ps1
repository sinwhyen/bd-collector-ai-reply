$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function HasNode {
  if (!(Get-Command node.exe -ErrorAction SilentlyContinue)) { return $false }
  return ([int](& node.exe -p "process.versions.node.split('.')[0]") -ge 20)
}
if (!(HasNode)) {
  if (!(Get-Command winget -ErrorAction SilentlyContinue)) { throw '请从 nodejs.org 安装 Node.js LTS（20 或以上），再双击 Start.cmd。' }
  & winget install --id OpenJS.NodeJS.LTS -e
  $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
  if (!(HasNode)) { throw '请完成 Node.js LTS 安装，重新打开 Start.cmd。' }
}
$arkFile=Join-Path $env:LOCALAPPDATA 'BD-Reply\ark-key.dpapi'
if (!$env:ARK_API_KEY -and (Test-Path -LiteralPath $arkFile)) {
  try {
    $arkSecret=ConvertTo-SecureString ([IO.File]::ReadAllText($arkFile))
    $env:ARK_API_KEY=[Net.NetworkCredential]::new('', $arkSecret).Password
  } catch { Write-Warning '读取豆包密钥失败，可重新运行 Configure-Doubao.cmd。' }
}
if (!$env:ANTHROPIC_API_KEY) {
  if ($env:ARK_API_KEY) { Write-Host '已配置豆包。如暂时只使用豆包，下面的原网关密钥可按回车跳过。' }
  $secret = Read-Host '输入本店 AI 网关密钥（输入隐藏，仅本次运行有效）' -AsSecureString
  $env:ANTHROPIC_API_KEY = [Net.NetworkCredential]::new('', $secret).Password
  if (!$env:ANTHROPIC_API_KEY -and !$env:ARK_API_KEY) { throw '请配置至少一个模型服务的密钥。' }
}
if (!$env:HTTPS_PROXY -and !$env:ALL_PROXY) {
  $target = [Uri]'https://model.hzysofti.cn'
  $proxy = [Net.WebRequest]::GetSystemWebProxy().GetProxy($target)
  if ($proxy -and $proxy -ne $target) { $env:HTTPS_PROXY = $proxy.AbsoluteUri }
}
$env:PORT = '8788'
Write-Host "Chrome 扩展目录：$(Join-Path $PSScriptRoot 'extension')"
Write-Host '服务启动后请保留此窗口。'
& node.exe '.\outputs\service\bd-monitor-server.js'
exit $LASTEXITCODE