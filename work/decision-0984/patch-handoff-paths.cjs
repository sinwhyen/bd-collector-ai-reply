const fs=require('fs'),P='outputs/bd-collector-step1-0.9.84/',S='outputs/BD监控-0.9.84/';let s=fs.readFileSync(P+'content.js','utf8');
function r(a,b){if(!s.includes(a))throw Error('MISSING '+a.slice(0,80));s=s.replace(a,b);}
r("    // 开着网页翻译、达人最后几条没读到原文：不拿译文去匹配", `    const review=currentDecision();
    if(review.humanReview?.required){const scopeKey=currentRuleScope();rp={convKey:curCardKey,shop,scopeKey,sig:'manual-repeat:'+hashStr(JSON.stringify(review.humanReview)),data:BDC_DECISION.ruleOverride(review),at:new Date().toISOString()};ruleWarning='';ruleBlocked=false;aiEpoch++;aiView={key:'',cards:[],loading:false,handoff:true,reason:review.humanReview.reason,error:''};stage1Preview=null;renderDecision();renderReply(review.humanReview.reason);return;}
    // 开着网页翻译、达人最后几条没读到原文：不拿译文去匹配`);
r("  async function prepareStage1Preview(){", "  async function prepareStage1Preview(){\n    const review=currentDecision().humanReview;if(review?.required)throw Error(review.reason);");
r("    const disabled=!!blocked||ruleBlocked", "    const review=currentDecision().humanReview;\n    const disabled=review?.required||!!blocked||ruleBlocked");
r("(aiView.loading?'AI推荐中（不发送）…'", "(review?.required?review.reason:aiView.loading?'AI推荐中（不发送）…'");
r("warning.hidden=!aiView.handoff;warning.textContent=aiView.handoff?'建议转人工：'+aiView.reason:'';", "warning.hidden=!review?.required&&!aiView.handoff;warning.textContent=review?.required?review.reason:aiView.handoff?'建议转人工：'+aiView.reason:'';");
r("of aiView.cards.entries()", "of (review?.required?[]:aiView.cards).entries()");
r("  async function generateAI(manual=false){", "  async function generateAI(manual=false){\n    const review=currentDecision().humanReview;if(review?.required){aiEpoch++;aiView={key:'',cards:[],loading:false,handoff:true,reason:review.reason,error:''};stage1Preview=null;renderAICards();return;}");
r("    const shop = replyShop(), d = currentDecision(), language = replyLanguage(shop);", "    const shop = replyShop(), d = currentDecision(), language = replyLanguage(shop);\n    if(d.humanReview?.required)throw Error(d.humanReview.reason);");
r("    const blocked = inviteBlockReason(name, true, false);", "    const review=currentDecision().humanReview;if(review?.required){arLog(name,'转人工',review.reason);return{kind:'skip',reason:review.reason,handoff:review.reason};}\n    const blocked = inviteBlockReason(name, true, false);");
fs.writeFileSync(P+'content.js',s);
s=fs.readFileSync(S+'stage1-materials.js','utf8');r(" const selected=cases.filter", " if(decision.humanReview?.required)throw Object.assign(Error('HUMAN_REPEAT_SAMPLE_REVIEW'),{code:'HUMAN_REPEAT_SAMPLE_REVIEW'});\n const selected=cases.filter");fs.writeFileSync(S+'stage1-materials.js',s);
s=fs.readFileSync(S+'stage1-service.js','utf8');r("AI_MODEL_CONTEXT_LIMIT:", "HUMAN_REPEAT_SAMPLE_REVIEW:'历史有样品批准/打包/发货记录，达人本次再次索样：转人工查看当前销售量，未调用模型。',AI_MODEL_CONTEXT_LIMIT:");fs.writeFileSync(S+'stage1-service.js',s);
