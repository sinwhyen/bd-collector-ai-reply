from pathlib import Path
p=Path('outputs/bd-collector-step1-0.9.15/content.js');s=p.read_text();s=s.replace("posters.splice(i,1); poster=", "posters.splice(i,1); sendSteps.forEach(step=>{if(step.type==='poster'){if(step.poster===i)step.poster=-1;else if(step.poster>i)step.poster--;}});config.inviteSteps=structuredClone(sendSteps);saveConfig(); poster=")
s=s.replace("const summary = [plan.poster ? '[海报]' : '', plan.needText ? item.text : '', plan.products.length ? '[商品 ' + plan.products.map(p => p.id).join('/') + ']' : ''].filter(Boolean).join(' ');", "const summary = item.steps.map(step=>step.label+(step.type==='text'?'：'+step.text:'')).join(' → ');")
# Persist migrated legacy steps without destroying absent posters before async load.
s=s.replace('    renderSteps();\n    // 商品 ID', '    if (!Array.isArray(config.inviteSteps)) { config.inviteSteps=structuredClone(sendSteps);saveConfig(); }\n    renderSteps();\n    // 商品 ID')
# Restore hidden panel on any unexpected promise rejection terminating task.
s=s.replace("q('.inviteConfirm').onclick = async () => {", "q('.inviteConfirm').onclick = async () => {")
p.write_text(s)
