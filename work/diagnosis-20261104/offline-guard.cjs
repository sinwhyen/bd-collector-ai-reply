'use strict';
let blocked=0;function denied(){blocked++;throw Object.assign(new Error('DIAGNOSTIC_NETWORK_DENIED'),{code:'EPERM'});}
function install(){globalThis.fetch=async()=>denied();require('net').Socket.prototype.connect=denied;require('tls').connect=denied;const dns=require('dns');dns.lookup=denied;dns.resolve=denied;dns.promises.lookup=async()=>denied();dns.promises.resolve=async()=>denied();}
module.exports={install,blocked:()=>blocked};
