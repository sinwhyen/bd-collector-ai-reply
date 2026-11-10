from pathlib import Path
import re,json,zipfile
p=Path('outputs/bd-collector-step1/content.js');s=p.read_text()
s=s.replace("  let config =", "  const runState = { batchRunning: false, inviteRunning: false, singleRunning: false, inviteStop: false };\n  let config =",1)
s=s.replace("  let autoActive = false, autoTarget = '';", "  let autoTarget = '';")
s=s.replace("  let batchState = null, batchRunning = false, batchControl = '';", "  let batchState = null, batchControl = '';")
for old,new in [('autoActive','singleRunning'),('batchRunning','batchRunning'),('inviteRunning','inviteRunning'),('inviteStop','inviteStop')]:
 # Replace references only after shared declaration; restore class names in HTML/selectors.
 start=s.index('  let config =');s=s[:start]+re.sub(r'\b'+old+r'\b','runState.'+new,s[start:])
s=s.replace('.runState.inviteStop', '.inviteStop').replace('class="runState.inviteStop"','class="inviteStop"')
a=s.index('  let batchState =')
s=s[:a]+'''  function refreshTaskButtons() {
    if (!ui?.chatBox) return;
    const busy = runState.singleRunning || runState.batchRunning || runState.inviteRunning;
    for (const button of ui.chatBox.querySelectorAll('.autoStart, .batchStart, .batchResume, .invitePreview, .inviteConfirm')) {
      button.disabled = contextInvalid || busy || (button.classList.contains('inviteConfirm') && button.dataset.ready !== 'true');
      button.title = busy ? '已有任务在运行' : '';
    }
    let hint = ui.chatBox.querySelector('.taskBusyHint');
    if (!hint) { hint = document.createElement('div'); hint.className = 'taskBusyHint'; ui.chatBox.prepend(hint); }
    hint.textContent = busy ? '已有任务在运行' : '';
  }
''' +s[a:]
s=s.replace("      q('.inviteConfirm').disabled = false;", "      q('.inviteConfirm').dataset.ready = 'true';\n      refreshTaskButtons();")
s=s.replace("plan = null; q('.inviteConfirm').disabled = true;", "plan = null; q('.inviteConfirm').dataset.ready = 'false'; q('.inviteConfirm').disabled = true;")
s=s.replace("results = []; q('.inviteConfirm').disabled = true;", "results = []; q('.inviteConfirm').dataset.ready = 'false'; refreshTaskButtons();")
s=s.replace('finally { runState.inviteRunning = false; }', 'finally { runState.inviteRunning = false; refreshTaskButtons(); }')
s=s.replace("    root.querySelector('.autoStart').disabled = true;", '    refreshTaskButtons();')
s=s.replace("finally { runState.batchRunning = false; root.querySelector('.autoStart').disabled = contextInvalid; }", 'finally { runState.batchRunning = false; refreshTaskButtons(); }')
s=s.replace("runSingle(item.name, root.querySelector('.autoStatus'), annotation)", "runSingle(item.name, root.querySelector('.autoStatus'), annotation, true)")
s=s.replace('async function runSingle(name, status, annotation = null)', 'async function runSingle(name, status, annotation = null, fromBatch = false)')
s=s.replace('if (!contextAlive() || runState.singleRunning) return;', "if (!contextAlive() || runState.singleRunning || runState.inviteRunning || (runState.batchRunning && !fromBatch)) { status.textContent = '已有任务在运行'; return; }")
s=s.replace('    runState.singleRunning = true;', '    runState.singleRunning = true;\n    refreshTaskButtons();')
s=s.replace('finally { runState.singleRunning = false; autoAnnotation = null; }', 'finally { runState.singleRunning = false; autoAnnotation = null; refreshTaskButtons(); }')
s=s.replace('    setupInvite(root);', '    setupInvite(root);\n    refreshTaskButtons();')
p.write_text(s)
p=Path('outputs/bd-collector-step1/manifest.json');d=json.loads(p.read_text());d['version']='0.8.33';p.write_text(json.dumps(d,ensure_ascii=False,indent=2))
