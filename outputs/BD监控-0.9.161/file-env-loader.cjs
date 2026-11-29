'use strict';

const fs = require('fs');
const path = require('path');
const settings = new Set([
  'ANTHROPIC_API_KEY', 'ARK_API_KEY', 'ANTHROPIC_BASE_URL', 'AI_TIMEOUT_MS',
  'AI_PER_PC_PER_MINUTE', 'AI_GLOBAL_DAILY_LIMIT', 'BD_TOKEN', 'PORT'
]);
let arkFileRoot;

function readSettings(root) {
  const values = new Map();
  let text;
  try {
    text = fs.readFileSync(path.join(root, '.env'), 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return values;
    throw new Error('无法读取服务器.env');
  }
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match && settings.has(match[1]) && !values.has(match[1])) {
      values.set(match[1], match[2].replace(/^(['"])(.*)\1$/, '$2'));
    }
  }
  return values;
}

function loadEnv(root) {
  const values = readSettings(root);
  // Track file-based credentials, including an initially empty setup. An
  // explicit process credential remains available for environment-only setups.
  if (process.env.ARK_API_KEY === undefined || (process.env.BD_ENV_DIR && values.has('ARK_API_KEY'))) {
    arkFileRoot = root;
  }
  for (const [name, value] of values) {
    if (process.env[name] === undefined) process.env[name] = value;
  }
}

function currentArkKey() {
  return arkFileRoot ? readSettings(arkFileRoot).get('ARK_API_KEY') : process.env.ARK_API_KEY;
}

module.exports = { loadEnv, currentArkKey };
