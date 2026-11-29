$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$caption = 'BD 工作台 0.9.133'
$choice = [Windows.Forms.MessageBox]::Show("替换旧版请选「是」，然后选同事原来存放 Start.cmd 的文件夹。请先关闭旧服务窗口。全新安装请选「否」。", $caption, 'YesNoCancel', 'Question')
if ($choice -eq 'Cancel') { exit 0 }
$dest = Join-Path $env:LOCALAPPDATA 'BD-Reply\app'
if ($choice -eq 'Yes') {
    $dialog = New-Object Windows.Forms.FolderBrowserDialog
    $dialog.Description = '选择原 BD 安装目录（包含 Start.cmd、extension、outputs）'
    $dialog.ShowNewFolderButton = $false
    if ($dialog.ShowDialog() -ne 'OK') { exit 0 }
    $dest = $dialog.SelectedPath
    if ((Split-Path $dest -Leaf) -eq 'extension' -and (Test-Path -LiteralPath (Join-Path $dest 'manifest.json'))) { $dest = Split-Path $dest -Parent }
    if (!(Test-Path -LiteralPath (Join-Path $dest 'extension\manifest.json'))) { throw '选中的文件夹没有已安装的 BD 插件。' }
}
& (Join-Path $PSScriptRoot 'runtime\node.exe') (Join-Path $PSScriptRoot 'install.cjs') $dest
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "插件位置：$(Join-Path $dest 'extension')"
Write-Host '旧版：在原 Chrome 配置的扩展程序页点重新加载，再刷新聊天页。首次安装：选择加载已解压的扩展程序，并运行 Register.cmd 登记 ID。'
Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c Start.cmd' -WorkingDirectory $dest
