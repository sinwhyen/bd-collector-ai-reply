'use strict';
// Repeatable patch after generating reply-lib.js: a social account is not a payment account.
const fs=require('fs'),path=require('path');
const old='"re": "gcash|maya|e-?wallet|bank|account"';
const wallet=String.raw`\bgcash\b|\bmaya\b|\be-?wallet\b|\bbank\b|\b(?:payment|payout|refund|wallet)\s+account\b|\baccount\s+(?:number|details)\b`;
for(const folder of ['outputs/BD监控-0.9.78','outputs/bd-collector-step1-0.9.78']){
 const f=path.resolve(folder,'reply-lib.js');let s=fs.readFileSync(f,'utf8');const replacement='"re": '+JSON.stringify(wallet);
 if(s.includes(replacement))continue;
 if(s.split(old).length!==2)throw Error('EXPECTED_SINGLE_PH_WALLET_RULE');
 fs.writeFileSync(f,s.replace(old,replacement));
}
