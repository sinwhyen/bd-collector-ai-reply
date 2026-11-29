'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { execFileSync } = require('node:child_process');

const service = 'outputs/service/';
const keep = new Set(['ai-config.json', 'human-test-config.json', 'human-test-manuals.json', 'stage1-settings.json'].map(f => service + f));
const packageRoot = __dirname;
const archiveHash = 'PACKAGE_SHA256';
const runtimeHash = '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6';
const digest = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function preserve(oldRoot, newRoot, relative = '') {
  for (const entry of fs.readdirSync(path.join(oldRoot, relative), {withFileTypes: true})) {
    const name = relative ? relative + '/' + entry.name : entry.name;
    const oldPath = path.join(oldRoot, name);
    const newPath = path.join(newRoot, name);
    const existing = fs.lstatSync(newPath, {throwIfNoEntry: false});
    if (entry.isSymbolicLink()) throw Error('原目录中有链接，请先确认其用途：' + oldPath);
    if (!existing) {
      if (entry.isDirectory()) fs.mkdirSync(newPath);
      else { fs.copyFileSync(oldPath, newPath); continue; }
    } else if (existing.isDirectory() !== entry.isDirectory()) {
      throw Error('文件与原安装目录冲突：' + name);
    }
    if (entry.isDirectory()) preserve(oldRoot, newRoot, name);
    else if (keep.has(name) || name.startsWith(service + 'local-knowledge/')) fs.copyFileSync(oldPath, newPath);
  }
}

function contains(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!path.isAbsolute(rel) && rel.split(path.sep)[0] !== '..');
}

function install(selected) {
  let target = path.resolve(selected);
  if (path.basename(target).toLowerCase() === 'extension' && fs.existsSync(path.join(target,'manifest.json'))) target = path.dirname(target);
  if (fs.lstatSync(target, {throwIfNoEntry:false})?.isSymbolicLink()) throw Error('请选择原安装目录的实际路径。');
  fs.mkdirSync(path.dirname(target), {recursive:true});
  target = path.join(fs.realpathSync(path.dirname(target)), path.basename(target));
  const source = fs.realpathSync(packageRoot);
  if (contains(target,source) || contains(source,target) || target === path.parse(target).root) throw Error('请把安装包单独解压到临时目录，然后选择原 BD 安装目录。');
  const hadTarget = fs.existsSync(target);
  if (hadTarget && fs.readdirSync(target).length) {
    const manifest = path.join(target,'extension','manifest.json');
    if (!fs.existsSync(manifest) || !fs.existsSync(path.join(target,service,'bd-monitor-server.js'))) throw Error('所选目录不是原 BD 程序目录。请选择包含 Start.cmd、extension 和 outputs 的文件夹。');
    const old = JSON.parse(fs.readFileSync(manifest,'utf8').replace(/^\uFEFF/, ''));
    if (old.name !== 'BD话术采集器 · 人工回复测试版') throw Error('扩展名称不匹配，请核对安装目录。');
    const parts = String(old.version).split('.').map(Number);
    if (parts[0]>0 || parts[1]>9 || parts[1]===9 && (parts[2]>133 || parts[2]===133 && (parts[3]||0)>0)) throw Error('当前电脑已装有更新版本，请保留该版本。');
  }
  const archive = path.join(source,'application.tar.gz');
  const runtime = path.join(source,'runtime','node.exe');
  if (digest(archive) !== archiveHash || digest(runtime) !== runtimeHash) throw Error('安装包校验失败，请重新解压完整 ZIP。');

  const staging = fs.mkdtempSync(path.join(path.dirname(target),'.bd-install-'));
  let backup;
  try {
    const tar = process.platform==='win32' ? path.join(process.env.SystemRoot,'System32','tar.exe') : 'tar';
    execFileSync(tar, ['-xzf',archive,'-C',staging], {stdio:'pipe'});
    fs.cpSync(path.join(source,'runtime'),path.join(staging,'runtime'),{recursive:true});
    if (hadTarget) preserve(target, staging);
    const manifest = JSON.parse(fs.readFileSync(path.join(staging,'extension','manifest.json'),'utf8'));
    const api = require(path.join(staging,service,'stage1-service.js')).createStage1({root:path.join(staging,service)}).status();
    if (manifest.version!=='0.9.133' || api.replyEngineBuild!==manifest.version || !api.models.some(m=>m.id==='doubao-seed-2-1-lite-260915')) throw Error('本地服务与插件校验未通过。');
    if (hadTarget) {
      backup = target + '.backup-' + crypto.randomUUID().slice(0,8);
      fs.renameSync(target, backup);
    }
    try { fs.renameSync(staging, target); }
    catch (err) { if (backup) fs.renameSync(backup, target); throw err; }
  } finally {
    if (fs.existsSync(staging)) fs.rmSync(staging,{recursive:true,force:true});
  }
  if (backup) console.log('原目录备份：' + backup);
  console.log('安装完成：' + target);
  return target;
}

async function main() {
  if (!process.argv[2]) throw Error('请双击 Install.cmd。');
  const lock = net.createServer(s=>s.destroy());
  try {
    await new Promise((resolve,reject)=>{lock.once('error',reject);lock.listen(8788,'127.0.0.1',resolve);});
    install(process.argv[2]);
  } catch(err) {
    if (err.code==='EADDRINUSE') throw Error('8788 端口正在使用。请等任务结束，关闭旧 BD 服务窗口后再次双击 Install.cmd。');
    throw err;
  } finally { if (lock.listening) lock.close(); }
}
if (require.main===module) main().catch(err=>{console.error('安装未完成：'+err.message);process.exitCode=1;});
module.exports={install};
