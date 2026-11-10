const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync('outputs/bd-collector-step1/content.js','utf8');
const fn=source.slice(source.indexOf('  function refreshTaskButtons()'),source.indexOf('  let batchState ='));
for(const active of [null,'singleRunning','batchRunning','inviteRunning']) {
 const runState={singleRunning:false,batchRunning:false,inviteRunning:false};if(active)runState[active]=true;
 const buttons=['autoStart','batchStart','batchResume','invitePreview','inviteConfirm'].map(name=>({dataset:{ready:'true'},classList:{contains:n=>n===name}}));
 const hint={textContent:''};
 vm.runInNewContext(fn+'refreshTaskButtons();',{runState,contextInvalid:false,ui:{chatBox:{querySelectorAll:()=>buttons,querySelector:()=>hint}}});
 assert(buttons.every(button=>button.disabled===!!active));
 assert.equal(hint.textContent,active?'已有任务在运行':'');
}
assert(!/(?<![.\w])inviteRunning\s*=/.test(source));
console.log('三种任务按钮互斥及空闲恢复：通过');
