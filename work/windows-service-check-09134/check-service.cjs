'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {setTimeout: wait} = require('node:timers/promises');

const runtimeHash = '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6';
const base = 'http://127.0.0.1:8788';

function probe(url = base) {
  return new Promise(resolve => {
    let timer;
    function finish(state) { clearTimeout(timer); resolve(state); }
    const req = http.get(url + '/api/health', {agent:false}, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('error', () => finish('interrupted'));
      res.on('data', part => {
        text += part;
        if (text.length > 16384) { finish('unexpected'); res.destroy(); }
      });
      res.on('end', () => {
        let data;
        try { data = JSON.parse(text); } catch { /* Unexpected service response. */ }
        finish(res.statusCode === 200 && data?.ok === true && data.service === 'bd-monitor' ? 'healthy' : 'unexpected');
      });
    });
    req.on('error', err => finish(err.code === 'ECONNREFUSED' ? 'offline' : 'interrupted'));
    timer = setTimeout(() => { finish('interrupted'); req.destroy(); }, 2500);
  });
}

function verifyNode(file) {
  if (crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== runtimeHash)
    throw Error('node.exe 与 0.9.134 安装包的校验值不同。请重新解压官方 BD 完整安装包后运行 Install.cmd 修复。');
}

function ensureRuntime(dir, bundled = path.join(__dirname, 'runtime')) {
  for (const name of ['Start.cmd','Start.ps1','outputs/service/bd-monitor-server.js','extension/manifest.json']) {
    if (!fs.statSync(path.join(dir,name),{throwIfNoEntry:false})?.isFile())
      throw Error('选中的目录缺少 ' + name + '。请选 0.9.134 实际安装目录中的 Start.cmd。');
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(dir,'extension','manifest.json'),'utf8').replace(/^\uFEFF/,''));
  if (manifest.name !== 'BD话术采集器 · 人工回复测试版' || manifest.version !== '0.9.134')
    throw Error('这个检查工具适用于 BD 0.9.134。请核对所选的 Start.cmd。');

  const runtime = path.join(dir,'runtime');
  const node = path.join(runtime,'node.exe');
  if (fs.existsSync(node)) { verifyNode(node); return false; }
  const source = path.join(bundled,'node.exe');
  verifyNode(source);
  fs.mkdirSync(runtime,{recursive:true});
  const license = path.join(runtime,'LICENSE.txt');
  if (!fs.existsSync(license)) fs.copyFileSync(path.join(bundled,'LICENSE.txt'),license,fs.constants.COPYFILE_EXCL);
  fs.copyFileSync(source,node,fs.constants.COPYFILE_EXCL);
  verifyNode(node);
  return true;
}

function powershell(args, env = process.env) {
  const exe = path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  return execFileSync(exe,['-NoProfile','-STA','-Command',args],{env,encoding:'utf8',windowsHide:true}).trim();
}

function chooseFolder() {
  const selected = powershell(`
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
    Add-Type -AssemblyName System.Windows.Forms
    $picker = New-Object Windows.Forms.OpenFileDialog
    $picker.Title = '选中同事平时使用的 BD 工作台 Start.cmd，然后点打开'
    $picker.Filter = 'BD 启动文件 (Start.cmd)|Start.cmd'
    $usual = Join-Path $env:LOCALAPPDATA 'BD-Reply\\app'
    if (Test-Path -LiteralPath $usual) { $picker.InitialDirectory = $usual }
    try { if ($picker.ShowDialog() -eq 'OK') { [Console]::WriteLine($picker.FileName) } }
    finally { $picker.Dispose() }`);
  if (!selected) return null;
  if (path.basename(selected).toLowerCase() !== 'start.cmd') throw Error('请选择 BD 安装目录中的 Start.cmd。');
  return path.dirname(selected);
}

function show(state) {
  if (state === 'healthy') {
    console.log('结果：这台电脑的 BD 本地服务连接正常。');
    console.log('请保持 BD 服务窗口开启，返回聊天页再点「生成推荐」。');
  } else if (state === 'unexpected') {
    console.log('结果：8788 有响应，但响应与 BD 健康接口不符。请将本结果发给协助排查的人。');
  } else if (state === 'interrupted') {
    console.log('结果：与 127.0.0.1:8788 的连接被中断或超时。请将本结果和服务窗口最后一条报错一起反馈。');
  }
}

async function main() {
  console.log('正在检查这台 Windows 的 BD 本地服务（127.0.0.1:8788）…');
  const before = await probe();
  if (before !== 'offline') { show(before); return; }
  console.log('8788 当前没有服务接收连接。请选择平时启动 BD 用的 Start.cmd。');
  const dir = chooseFolder();
  if (!dir) { console.log('结果：未选择 BD 安装目录，服务尚未启动。'); return; }
  if (ensureRuntime(dir)) console.log('已用安装包内校验通过的文件补齐缺少的 runtime\\node.exe。');
  const state = await probe();
  if (state !== 'offline') { show(state); return; }
  powershell(`$ErrorActionPreference='Stop'; Start-Process -WindowStyle Normal -FilePath (Join-Path $env:SystemRoot 'System32\\cmd.exe') -ArgumentList '/d /c Start.cmd' -WorkingDirectory $env:BD_START_ROOT`,{...process.env,BD_START_ROOT:dir});
  console.log('已打开原 Start.cmd。只用豆包时，遇到可选的 Claude 密钥提示请直接按回车，然后保持服务窗口开启。');
  for (let i=0;i<45;i++) {
    await wait(1000);
    const after = await probe();
    if (after !== 'offline') { show(after); return; }
  }
  console.log('结果：启动后仍未连到 8788。请看另一个 Start.cmd 窗口，如在等待回车先按回车；如有红字，请截第一条报错。');
}

if (require.main === module) main().catch(err => { console.error('结果：' + err.message); process.exitCode=1; });
module.exports = {probe,ensureRuntime};
