'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const env = require('./file-env-loader.cjs');

let lastEnvelope;
let savedKey;
function currentArkKey() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return env.currentArkKey();
  const file = path.join(process.env.LOCALAPPDATA,'BD-Reply','ark-key.dpapi');
  let envelope;
  try {
    envelope = fs.readFileSync(file,'utf8').trim();
  } catch (err) {
    lastEnvelope = savedKey = undefined;
    return err.code === 'ENOENT' ? env.currentArkKey() : undefined;
  }
  if (envelope === lastEnvelope) return savedKey;
  savedKey = lastEnvelope = undefined;
  if (!envelope || !/^[0-9a-f]+$/i.test(envelope)) return undefined;
  const decrypt = "$ErrorActionPreference='Stop';$s=ConvertTo-SecureString ([Console]::In.ReadToEnd());[Console]::Out.Write([Net.NetworkCredential]::new('',$s).Password)";
  try {
    const shell = path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    savedKey = execFileSync(shell,['-NoProfile','-NonInteractive','-Command',decrypt],{
      input:envelope,encoding:'utf8',windowsHide:true,stdio:['pipe','pipe','pipe'],timeout:10000,maxBuffer:32768
    }).trim();
    lastEnvelope = envelope;
    return savedKey;
  } catch { return undefined; }
}
module.exports = { loadEnv:env.loadEnv, currentArkKey };
