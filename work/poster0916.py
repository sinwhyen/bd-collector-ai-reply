from pathlib import Path
import json
b=Path('outputs/bd-collector-step1-0.9.16');p=b/'manifest.json';d=json.loads(p.read_text());d['version']='0.9.16';p.write_text(json.dumps(d,ensure_ascii=False,indent=2))
p=b/'content.js';s=p.read_text();a=s.index('        <img class="posterImg"');z=s.index('      </div>',a);s=s[:a]+'''        <div class="tip">去插件弹窗上传海报（点击浏览器工具栏的BD话术采集器图标）</div>
        <div class="posterGallery"></div><div class="posterErr" style="color:#cf1322;font-size:11px"></div>
''' +s[z:]
a=s.index("    const POSTER_KEY =");z=s.index('    let sendSteps =',a)
s=s[:a]+'''    const POSTER_KEY = 'bdInvitePoster';
    let posters = [], poster = null, posterVer = 0;
    const showPoster = () => {
      const gallery=q('.posterGallery');gallery.replaceChildren();
      posters.forEach((p,i)=>{const row=document.createElement('div');const img=document.createElement('img');img.src=p.thumb||p.dataUrl;img.alt='海报'+(i+1);img.style.cssText='width:70px;height:70px;object-fit:contain';const label=document.createElement('span');label.textContent='海报'+(i+1)+' '+p.name;row.append(img,label);gallery.append(row);});
      renderSteps();
    };
    const updatePosters = value => {
      posters=Array.isArray(value)?value.filter(p=>p&&typeof p.dataUrl==='string'):[];
      poster=posters[0]||null;posterVer++;
      console.log('[BD海报] 页面读取',posters.length,'张',posters.map(p=>({name:p.name,size:p.size??Math.floor((p.dataUrl.split(',')[1]?.length||0)*.75)})));
      showPoster();invalidate();
    };
    getLocal('bdInvitePosters').then(async value=>{if(!Array.isArray(value)){const old=await getLocal(POSTER_KEY);value=old?.dataUrl?[old]:[];}updatePosters(value);});
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local')return;
      if(changes.config?.newValue?.inviteSteps && !runState.inviteRunning)sendSteps=structuredClone(changes.config.newValue.inviteSteps);
      if(changes.bdInvitePosters)updatePosters(changes.bdInvitePosters.newValue);
      else if(changes.config?.newValue?.inviteSteps && !runState.inviteRunning)renderSteps();
    });
''' +s[z:];p.write_text(s)
p=b/'popup.html';s=p.read_text().replace('<div class="stats" id="stats">', '''<section id="posterManager" style="border-top:1px solid #ddd;padding-top:10px;margin-top:12px">
    <h2 style="font-size:14px">活动海报（最多3张）</h2>
    <label>添加海报（jpg/png/webp，单张≤5MB）<input id="posterAdd" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
    <div id="posterMessage" role="status" style="color:#b42318;white-space:pre-wrap"></div><div id="posterItems"></div>
  </section>
  <div class="stats" id="stats">''');p.write_text(s)
