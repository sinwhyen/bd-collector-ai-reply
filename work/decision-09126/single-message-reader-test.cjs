const A=require('assert/strict'),fs=require('fs'),vm=require('vm');
const s=fs.readFileSync('outputs/bd-collector-step1-0.9.126/content.js','utf8');const c={};vm.createContext(c);vm.runInContext(s.slice(s.indexOf('  function rowsRoot'),s.indexOf('  function textRect')),c);
function el(text,kids=[]){return {innerText:text,children:kids,childNodes:kids.length?kids:[{nodeType:3,nodeValue:text}],querySelector:()=>null,matches:()=>false,getBoundingClientRect:()=>({top:0})};}
const leaf=el('Can I request a sample?'),bubble=el(leaf.innerText,[leaf]),row=el(leaf.innerText,[bubble]),root=el(leaf.innerText,[row]);A.equal(c.collectRows(c.rowsRoot(root)).length,1);A.equal(c.collectRows(c.rowsRoot(root))[0].innerText,leaf.innerText);
A.equal(c.collectRows(c.rowsRoot(leaf)).length,1);A.equal(c.collectRows(c.rowsRoot(el(''))).length,0);
const rows=el('chat',[el('hello'),el('yes')]);A.equal(c.collectRows(c.rowsRoot(rows)).length,2);
A(s.includes('(options.forceOriginal || runState.singleRunning)?autoContainer:chosen'));
console.log('PASS single nested message, leaf message, empty container, multiple rows; forced AI scan selects live chat root');
