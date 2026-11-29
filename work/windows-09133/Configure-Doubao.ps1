$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'BD-Reply'
[IO.Directory]::CreateDirectory($folder) | Out-Null
$file = Join-Path $folder 'ark-key.dpapi'
$key = Read-Host '粘贴本账号新建的火山方舟 API Key 原文，按回车保存（输入隐藏）' -AsSecureString
if (!$key.Length) { throw '没有输入密钥。' }
$temp = Join-Path $folder ([guid]::NewGuid().ToString())
$backup = "$temp.previous"
try {
    [IO.File]::WriteAllText($temp, (ConvertFrom-SecureString $key))
    if ([IO.File]::Exists($file)) { [IO.File]::Replace($temp, $file, $backup) }
    else { [IO.File]::Move($temp, $file) }
} finally {
    if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
    if ([IO.File]::Exists($backup)) { [IO.File]::Delete($backup) }
}
Write-Host '密钥已为当前 Windows 用户加密保存。下次生成推荐时生效。'
