from pathlib import Path
text = r'''@echo off
chcp 65001 >nul
setlocal
set "BD_SERVER=http://192.168.1.20:8787"
set "BD_TARGET=D:\BD插件\bd-collector"
set "BD_SELF=%~f0"
echo 正在更新 BD 插件，请勿关闭本窗口……
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:BD_SELF,[Text.Encoding]::UTF8); & ([scriptblock]::Create(($t -split '(?m)^::BD_POWERSHELL\r?$',2)[1]))"
set "BD_RESULT=%ERRORLEVEL%"
pause
exit /b %BD_RESULT%
::BD_POWERSHELL
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = [Console]::OutputEncoding
$temporary = Join-Path $env:TEMP ('bd-plugin-update-' + [guid]::NewGuid().ToString('N'))
$backup = $null
try {
    $base = $env:BD_SERVER.TrimEnd('/')
    if ($base -notmatch '^https?://') { throw '服务器地址必须以 http:// 或 https:// 开头' }
    $target = [IO.Path]::GetFullPath($env:BD_TARGET)
    if ($target.TrimEnd('\') -eq [IO.Path]::GetPathRoot($target).TrimEnd('\')) { throw '安装目录不能是磁盘根目录' }
    $latest = (Invoke-WebRequest -UseBasicParsing -Uri ($base + '/api/version') -TimeoutSec 15).Content | ConvertFrom-Json
    if ($latest.version -notmatch '^\d+(\.\d+){1,3}$') { throw '服务器版本信息无效' }
    New-Item -ItemType Directory -Path $temporary -Force | Out-Null
    $archive = Join-Path $temporary 'plugin.zip'
    Invoke-WebRequest -UseBasicParsing -Uri ($base + '/api/download') -OutFile $archive -TimeoutSec 120
    if ($latest.sha256 -and (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $latest.sha256) { throw '下载文件校验失败，请重试' }
    $stage = Join-Path $temporary 'stage'
    Expand-Archive -LiteralPath $archive -DestinationPath $stage -Force
    $manifests = @(Get-ChildItem -LiteralPath $stage -Filter 'manifest.json' -Recurse -File)
    if ($manifests.Count -ne 1) { throw 'ZIP 中必须只有一个插件 manifest.json' }
    $manifest = Get-Content -LiteralPath $manifests[0].FullName -Raw -Encoding UTF8 | ConvertFrom-Json
    if ([version]$manifest.version -ne [version]$latest.version) { throw 'ZIP 版本与 latest.json 不一致' }
    $source = $manifests[0].Directory.FullName
    if (Test-Path -LiteralPath $target) {
        $backup = $target + '.backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,6)
        Copy-Item -LiteralPath $target -Destination $backup -Recurse -Force
    }
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination $target -Recurse -Force
    $installed = Get-Content -LiteralPath (Join-Path $target 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ([version]$installed.version -ne [version]$latest.version) { throw '覆盖后版本校验失败' }
    Write-Host ('已安装版本：' + $installed.version)
    if ($backup) { Write-Host ('上一版备份：' + $backup) }
    Write-Host '更新完成，请回到浏览器点「重新加载插件」' -ForegroundColor Green
    Write-Host '重新加载后请刷新所有 TikTok 后台页面。不要删除插件重装。'
    exit 0
} catch {
    Write-Host ('更新失败：' + $_.Exception.Message) -ForegroundColor Red
    if ($backup) {
        try { Get-ChildItem -LiteralPath $backup -Force | Copy-Item -Destination $target -Recurse -Force; Write-Host '已用备份恢复原文件。' } catch { Write-Host ('自动恢复失败，请从备份恢复：' + $backup) }
    }
    exit 1
} finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Recurse -Force -ErrorAction SilentlyContinue }
}
'''
for p in [Path('outputs/更新BD插件.bat'),Path('outputs/BD监控-0.9.24/更新BD插件.bat')]:
    p.write_bytes(text.replace('\n','\r\n').encode('utf-8'))
