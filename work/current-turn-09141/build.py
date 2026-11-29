"""Build over the released Windows system-proxy fix, retaining stage-specific shop media."""
from pathlib import Path
import importlib.util
from zipfile import ZipFile
import io
import tarfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('bd_release', HERE.parent/'progress-card/build.py')
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
old, new = '0.9.140', '0.9.141'
def versioned(b):
    return b.replace(b'0.9.140-ark-route', b'0.9.141-current-turn').replace(old.encode(),new.encode())
def edit(s,a,b):
    assert s.count(a)==1, a[:100]
    return s.replace(a,b)
with ZipFile(release.OUTPUT/release.PACKAGE.format(old)) as z:
    assert z.testzip() is None
    bundle={n.split('/',1)[1]:z.read(n) for n in z.namelist() if not n.endswith('/')}
app=tarfile.open(fileobj=io.BytesIO(bundle['application.tar.gz']))
ext='extension/'
svc='outputs/service/'
out={}
def read(n): return versioned(app.extractfile(n).read()).decode()
d=read(ext+'decision-layer.js')
assert d==read(svc+'decision-layer.js')
d=edit(d,'function evaluate(input={}) {',(HERE/'current-turn.js').read_text()+'\nfunction evaluate(input={}) {')
d=edit(d,' const sceneV3=routeV3.select(d,input.messages);', ''' const turn=supportTurn(input.messages);
 if(turn?.hasCourtesy)d.returnCourtesy=true;
 if(turn?.kind && !d.manual && !d.humanReview?.required && C.shops.includes(input.shop)){
  const kind=turn.kind;
  return {...d,code:'not_applicable',workflow:kind,basis:'LATEST_CREATOR_TURN',label:supportReplies[kind].label,
   needsPurchaseQualification:false,eligibleForPurchaseNegotiation:false,scenario:null,sceneV3:null,persuasion:null,
   intent:false,freeSample:{matched:false},flow:{agreed:false,next:null},promotion:{matched:false},renewal:{matched:false},
   campaignContext:null,refundProgress:{matched:false},progressCard:null};
 }
 const sceneV3=routeV3.select(d,input.messages);''')
d=edit(d,'function ruleOverride(d){','''function ruleOverride(d){
 if(Object.hasOwn(supportReplies,d?.workflow)){
  const {en,zh,label}=supportReplies[d.workflow];
  return {reason:label,items:[{id:d.workflow,sourceId:d.workflow,scene:label,en,zh,text:en}]};
 }''')
d=edit(d,' return checkLegacy(reply,d);',''' if(Object.hasOwn(supportReplies,d?.workflow)){
  const en=String(reply.en||'');
  const all=[en,reply.zh,reply.local].join(' ');
  if(/commission|campaign|make more videos|五星|佣金|活动报名|领券|催拍/i.test(all))return ['CURRENT_TURN_OFF_TOPIC'];
  if(d.workflow==='delivery_support' && !/(?:check|look into|follow up|investigate|verify|track|contact).{0,60}(?:delivery|parcel|order|courier|shipment|carrier|rider|package|status)|(?:check|look into|follow up on) (?:this|it|what happened)/i.test(en))return ['DELIVERY_FOLLOWUP_MISSING'];
  if(d.workflow==='courtesy_reply' && !/thank|welcome|wish|you too|bless|have a (?:great|nice|lovely|wonderful)/i.test(en))return ['COURTESY_REPLY_MISSING'];
 }
 return checkLegacy(reply,d);''')
for p in [ext,svc]:out[p+'decision-layer.js']=d.encode()
m=read(svc+'stage1-materials.js')
m=edit(m,' if (matchedScene) {',''' if (['delivery_support','courtesy_reply'].includes(decision.workflow)){
  const card=D.ruleOverride(decision).items[0];
  requestData.stage=decision.workflow==='delivery_support'?'发货跟进':'复购 / 长期合作';
  requestData.cooperation.stage=requestData.stage;
  requestData.standardReplies=[{id:'STD1',sourceId:card.sourceId,quote:card.en,meaningZh:card.zh}];
  requestData.cases=[];requestData.library=[];requestData.manual=null;
  businessInstructions=decision.workflow==='delivery_support'
   ? '依最近达人连续消息，处理未收货或派送失败。先体谅等待，再说会帮忙核实派送并在有进展时告知，请达人别着急。普通派送未到可先安抚，analysis.nextStep提醒BD核实物流。不声称已查件、已联系快递或承诺到货时间；不转入活动、评价、拍视频或索要已给过的资料。'
   : '本轮只有致谢或祝福。自然简短回应对方的好意，有祝福就回祝；不重新邀请、催进度或布置任务。';
 } else if (matchedScene) {''')
m=edit(m,' const reductions={',''' if(decision.returnCourtesy)businessInstructions+=' 达人在本轮有感谢或祝福，请自然致谢或回祝；同时完整回应这轮的实际问题。';
 const reductions={''')
m=edit(m,'function createMaterials(', (HERE/'refund-confirmation.js').read_text()+'\nfunction createMaterials(')
m=edit(m,' const reductions={', " businessInstructions+=' '+refundConfirmationGuidance(rows,decision);\n const reductions={")
out[svc+'stage1-materials.js']=m.encode()
q=read(ext+'followup-qualification.js')
q=edit(q," if(decision.workflow==='video_followup_acknowledgement')"," if(['delivery_support','courtesy_reply'].includes(decision.workflow))return {skip:true,stage:decision.label,reason:'本轮回应当前消息，无需重新审核合作资格'};\n if(decision.workflow==='video_followup_acknowledgement')")
out[ext+'followup-qualification.js']=q.encode()
c=read(ext+'content.js')
c=edit(c,"    if(qualificationTyping()||document.visibilityState!=='visible'){qualificationPending='输入结束后查询资质';renderQualification();return;}","    if(document.visibilityState!=='visible'){qualificationPending='聊天页回到前台后查询资质';renderQualification();return;}")
c=edit(c,"qualificationIdentity().name)||qualificationTyping())throw Error('聊天或输入状态变化，稍后查询')","qualificationIdentity().name))throw Error('聊天状态变化，稍后查询')")
c=edit(c,"(!needsQualification()||qualificationTyping()||nameKey(qualificationIdentity().name)","(!needsQualification()||nameKey(qualificationIdentity().name)")
c=edit(c,'输入框聚焦、批量任务运行期间延后查询。','使用本店当前达人的有效缓存；需要审核时先查资质，再生成回复。')
a=c.index('    const decision = currentDecision();',c.index('async function waitForPurchaseQualification'))
b=c.index('\n  }',a)
c=c[:a]+'''    const scope=currentRuleScope();
    const id=()=>{const {shopId,name}=qualificationIdentity();return BDC_QUALIFICATION.key(shopId,name);};
    const target=id();
    if(currentDecision().manual || qualificationFollowup().skip)return;
    const deadline=Date.now()+32000;
    // A timer may already be fetching details for this creator or the previous one.
    while(qualificationBusy && scope===currentRuleScope() && Date.now()<deadline)await sleep(150);
    if(scope!==currentRuleScope() || id()!==target)throw Error('资质查询对象已切换，请在当前对话重新生成。');
    if(!qualificationCurrent(true) && !qualificationBusy)await qualificationTick(false);
    if(scope!==currentRuleScope() || id()!==target)throw Error('资质查询对象已切换，请在当前对话重新生成。');
    if(currentDecision().manual || qualificationFollowup().skip)return;
    if(!qualificationCurrent(true) || currentDecision().code==='pending')
      throw Error('本轮须先确认达人资质。'+qualificationView().text+'；请在资质栏核对后再生成。');'''+c[b:]
a=c.index("    if (currentDecision().code === 'free_sample_video') arLog")
b=c.index("    if (autoReply.stop)",a)
c=c[:a]+"""    await waitForPurchaseQualification();
    arLog(name,'① 资质',qualificationView().text);
"""+c[b:]
c=edit(c,"'资质未确认：AI照常推荐，不承诺寄样也不拒绝；请BD先确认资质'","'等待达人资质确认，再生成合作回复'")
c=edit(c,"    if(decision.humanReview?.required)return null;\n    const kind=BDC_STAGE_MEDIA","    if(decision.humanReview?.required || ['delivery_support','courtesy_reply'].includes(decision.workflow))return null;\n    const kind=BDC_STAGE_MEDIA")
c=edit(c,"    const handoff = sc &&", "    const handoff = d.workflow==='delivery_support' && !autoReply.dry ? '已回复达人，请 BD 查询本单派送情况，并把结果告知达人。' : sc &&")
out[ext+'content.js']=c.encode()
guide='\r\n0.9.141：需要资质的合作回复先核对资质。识别达人连续反馈的配送异常，正式自动回复确认发送后交由 BD 查件。对感谢与祝福作礼貌回应。\r\n'
release.package(bundle,out,old,new,versioned,guide,'物流跟进与资质先查')
