'use strict';const fs=require('fs'),path=require('path');
function loadEnv(root){try{for(const line of fs.readFileSync(path.join(root,'.env'),'utf8').split(/\r?\n/)){const m=/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);if(m&&['ANTHROPIC_API_KEY','ARK_API_KEY','ANTHROPIC_BASE_URL','AI_TIMEOUT_MS','AI_PER_PC_PER_MINUTE','AI_GLOBAL_DAILY_LIMIT','BD_TOKEN','PORT'].includes(m[1])&&process.env[m[1]]===undefined)process.env[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');}}catch(e){if(e.code!=='ENOENT')throw Error('无法读取服务器.env');}}
module.exports={loadEnv};
