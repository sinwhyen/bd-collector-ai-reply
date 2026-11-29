(function(root) {
  'use strict';
  function make(tag, text) {
    const e = document.createElement(tag);
    if(text) e.textContent = text;
    return e;
  }

  function create(host, save) {
    const status = make('div');
    status.setAttribute('aria-live','polite');
    const next = make('div'), basis = make('small'), note = make('small'), suggestion = make('div');
    const edit = make('details'), summary = make('summary','人工修改进度');
    const select = make('select'), field = make('label','调整到 ');
    for (const [code,label] of Object.entries(root.BDC_PROGRESS.STAGES)) select.add(new Option(label,code));
    field.append(select);
    const reason = make('input');
    reason.setAttribute('aria-label','调整原因（选填）');
    reason.placeholder='调整原因（选填）';
    reason.maxLength=240;
    const button = make('button','保存进度');
    const roundButton = make('button','开始新一轮合作');
    const notice = make('div'); notice.setAttribute('role','status');
    edit.append(summary,field,reason,button,roundButton);
    for (const e of [next,basis,note,suggestion,field,reason,notice]) {
      e.style.display='block';
      e.style.marginTop='4px';
    }
    host.append(status,next,basis,note,suggestion,edit,notice);

    let current=null, binding='', lastDisplay=null, busy=false;
    function update(model) {
      const view=model?.view;
      const key=model?.editToken || '';
      if(key!==binding){
        binding=key;
        select.value=view?.stage || 'unconfirmed';
        reason.value='';
        edit.open=false;
        notice.textContent='';
      }
      current=model;
      select.disabled=reason.disabled=button.disabled=roundButton.disabled=busy || !view;
      const display=JSON.stringify([key,model?.message,view?.suggestion,view?.note,view?.basis]);
      if(display===lastDisplay)return;
      lastDisplay=display;
      edit.hidden=!view;
      next.hidden=basis.hidden=note.hidden=suggestion.hidden=!view;
      status.textContent=view ? '第'+view.round+'轮 · '+view.label+'（'+({auto:'按聊天判断',manual:'人工确认',learned:'参考本店纠正记录'}[view.origin]||'按聊天判断')+'）'
        : model?.message || '等待读取当前达人对话';
      next.textContent=view?'下一步 · '+view.next:'';
      basis.textContent=view?'判断依据 · '+view.basis:'';
      note.textContent=view?.note?'人工备注 · '+view.note:'';
      suggestion.textContent=view?.suggestion?'相似情况曾改为「'+view.suggestion.label+'」，请核对本轮后决定是否修改。':'';
    }
    async function commit(newRound) {
      if (busy || !current?.view || !binding) return;
      const initialScope=current.view.scopeToken;
      const payload={stage:newRound?'unconfirmed':select.value,note:reason.value,newRound,
        expectedRound:current.view.round,expectedRevision:current.view.revision,editToken:binding};
      busy=true;
      update(current);
      try {
        await save(payload);
        if(current?.view?.scopeToken===initialScope) {
          notice.textContent=newRound?'已开始新一轮合作。':'进度已保存。';
          edit.open=false;
        }
      } catch (e) {
        if(current?.view?.scopeToken===initialScope) notice.textContent=e.message || '进度未保存，请重试。';
      } finally { busy=false;update(current); }
    }
    button.type=roundButton.type='button';
    button.onclick=()=>void commit(false);
    roundButton.onclick=()=>void commit(true);
    update(null);
    return {update};
  }
  root.BDC_PROGRESS_UI={create};
})(globalThis);
