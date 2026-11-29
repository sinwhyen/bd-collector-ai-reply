'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {PassThrough} = require('node:stream');
const cp = require('node:child_process');
const service = path.resolve(process.argv[2]);
const fixtureModel = 'doubao-seed-2-1-lite-260915';
const prompt = '请核对三件商品和运费。';
const key = 'local-fixture-only';
const request = {model:fixtureModel, messages:[{role:'user', content:prompt}]};
let result;
const calls = [];

// Exercise the deployed Windows dispatch through the child boundary. Never contact Ark.
cp.execFile = (exe, args, options, callback) => {
  assert.match(exe, /powershell\.exe$/i);
  assert.equal(args.at(-1), path.join(service, 'ark-request.ps1'));
  assert.ok(options.windowsHide);
  assert.ok(!args.join(' ').includes(key) && !args.join(' ').includes(prompt));
  const stdin = new PassThrough();
  let payload = '';
  stdin.setEncoding('utf8').on('data', part => { payload += part; });
  stdin.on('end', () => {
    calls.push(JSON.parse(payload));
    if (result === 'aborted') {
      options.signal.addEventListener('abort', () => callback(new Error('aborted')), {once:true});
    } else {
      callback(null, typeof result === 'string' ? result : JSON.stringify(result));
    }
  });
  return {stdin};
};
const {complete} = require(path.join(service, 'ark-chat.js'));
const {endpoint, fetchArk} = require(path.join(service, 'ark-windows-transport.cjs'));
Object.defineProperty(process, 'platform', {value:'win32'});
(async () => {
  result = {status:200, requestId:'fixture-request', body:JSON.stringify({model:fixtureModel,
    choices:[{finish_reason:'stop', message:{content:'三件商品'}}]})};
  const answer = await complete(request, key, 2000);
  assert.equal(answer.data.content[0].text, '三件商品');
  assert.equal(answer.request_id, 'fixture-request');
  assert.deepEqual(calls[0], {authorization:'Bearer ' + key, method:'POST', body:JSON.stringify(request)});
  for (const status of [401, 403, 407, 429, 502]) {
    result = {status, body:''};
    await assert.rejects(complete(request, key, 2000), {code:'ARK_HTTP_ERROR', status});
  }
  result = {status:404, body:'{"error":{"code":"ModelNotOpen"}}'};
  await assert.rejects(complete(request, key, 2000), {code:'ARK_MODEL_NOT_OPEN'});
  result = {status:401, body:''};
  assert.equal((await fetchArk(endpoint, {method:'HEAD'})).status, 401);
  assert.deepEqual(calls.at(-1), {method:'HEAD'});
  assert.throws(() => fetchArk('https://wrong.invalid/', {method:'POST'}), {code:'ARK_INVALID_DESTINATION'});
  result = {error:'ReceiveFailure'};
  await assert.rejects(complete(request, key, 2000), err => err.arkTransport.retrySafeBeforeSend === false);
  result = 'aborted';
  const before = calls.length;
  const keepAlive = setInterval(() => {}, 100);
  try { await assert.rejects(complete(request, key, 25), {code:'AI_TIMEOUT'}); }
  finally { clearInterval(keepAlive); }
  assert.equal(calls.length, before + 1);
  console.log('Windows production dispatch checked with mock child: key isolation, JSON, HTTP statuses, HEAD, timeout, one attempt.');
})().catch(e => {console.error(e); process.exitCode = 1;});
