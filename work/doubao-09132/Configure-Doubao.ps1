$ErrorActionPreference='Stop'
$folder=Join-Path $env:LOCALAPPDATA 'BD-Reply'
[IO.Directory]::CreateDirectory($folder) | Out-Null
$file=Join-Path $folder 'ark-key.dpapi'
$key=Read-Host '请输入火山方舟 API Key（输入隐藏）' -AsSecureString
if (!$key.Length) { throw '未输入密钥。' }
$tmp=Join-Path $folder ([guid]::NewGuid().ToString())
[IO.File]::WriteAllText($tmp,(ConvertFrom-SecureString $key))
if ([IO.File]::Exists($file)) {
  [IO.File]::Replace($tmp,$file,$null)
} else {
  [IO.File]::Move($tmp,$file)
}
Write-Host '已为当前 Windows 用户加密保存。重新运行 Start.cmd 后，可在回复模型中选择豆包。'