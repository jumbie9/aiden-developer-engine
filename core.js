(function(root){
 "use strict";
 const S=root.AidenSafeJS||(typeof module!=="undefined"?require("./safe-js.js"):null),ENC=new TextEncoder(),MAX_FILES=40,MAX_FILE=65536,MAX_TOTAL=512*1024,MAX_VERSIONS=20,MAX_BACKUP=16*1024*1024,SCHEMA="aiden-developer-v1";
 const exts=new Set("js mjs ts py html css json md txt csv xml yaml yml sql java cs cpp c h sh bat ps1".split(" "));
 const iso=()=>new Date().toISOString(),uuid=()=>root.crypto.randomUUID().replaceAll("-",""),bytes=t=>ENC.encode(t).length;
 function validPath(p){if(typeof p!=="string"||p.length>160||!p||p.includes("..")||p.split("/").length>6)return false;const segments=p.split("/");if(segments.some(x=>!/^[-A-Za-z0-9_][A-Za-z0-9_.-]{0,78}$/.test(x)||/(^|[_.-])(password|credentials|secret|token|private[-_]?key|id_rsa|env)([_.-]|$)/i.test(x)))return false;return exts.has(segments.at(-1).split(".").at(-1).toLowerCase())&&segments.at(-1).includes(".")&&!["aiden-tests.json","aiden-project-manifest.json"].includes(p)}
 function files(input){if(!Array.isArray(input)||input.length>MAX_FILES)throw Error("Project may contain at most "+MAX_FILES+" files.");const seen=new Set();let total=0;return input.map(f=>{if(!f||!validPath(f.path)||seen.has(f.path)||typeof f.text!=="string"||/\x00/.test(f.text)||bytes(f.text)>MAX_FILE)throw Error("Invalid, duplicate, confidentially named or oversized source file.");seen.add(f.path);total+=bytes(f.text);if(total>MAX_TOTAL)throw Error("Project exceeds 512 KiB.");return {path:f.path,text:f.text}}).sort((a,b)=>a.path.localeCompare(b.path))}
 const scalar=v=>v===null||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e100||typeof v==="string"&&v.length<=4096;
 function tests(input){
  if(!Array.isArray(input)||input.length>80||bytes(JSON.stringify(input))>128*1024)throw Error("Use up to 80 test cases and 128 KiB of test data in a JSON array.");const seen=new Set();return input.map(t=>{if(!t||typeof t.id!=="string"||!/^[A-Za-z0-9_-]{1,60}$/.test(t.id)||seen.has(t.id)||!validPath(t.file)||!/\.m?js$/i.test(t.file)||typeof t.fn!=="string"||!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(t.fn)||!Array.isArray(t.args)||t.args.length>12||!t.args.every(scalar)||!Object.hasOwn(t,"expected")||!scalar(t.expected)||t.tolerance!==undefined&&(!Number.isFinite(t.tolerance)||t.tolerance<0||t.tolerance>1))throw Error("Invalid or duplicate test case. Use id, file, fn, args and expected; tolerance is optional (0–1).");seen.add(t.id);return {id:t.id,file:t.file,fn:t.fn,args:t.args.slice(),expected:t.expected,...(t.tolerance!==undefined?{tolerance:t.tolerance}:{})}}).sort((a,b)=>a.id.localeCompare(b.id))
 }
 function project(p){return {files:files(p?.files),tests:tests(p?.tests)}}
 function canonical(v){if(v===null||typeof v!=="object")return JSON.stringify(v);if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}"}
 async function hash(v){return [...new Uint8Array(await root.crypto.subtle.digest("SHA-256",ENC.encode(typeof v==="string"?v:canonical(v))))].map(x=>x.toString(16).padStart(2,"0")).join("")}
 function reportTests(p,suite=p.tests){
  const fs=new Map(p.files.map(x=>[x.path,x.text])),cache=new Map(),results=[];
  for(const t of suite){let actual,err=null;
   try{if(!fs.has(t.file))throw Error("Test source file missing.");if(!cache.has(t.file)){try{cache.set(t.file,{parsed:S.parse(fs.get(t.file))})}catch(e){cache.set(t.file,{error:e.message})}}const c=cache.get(t.file);if(c.error)throw Error(c.error);actual=S.execute(c.parsed,t.fn,t.args);if(t.tolerance!==undefined&&typeof t.expected==="number"&&typeof actual==="number"?Math.abs(actual-t.expected)>t.tolerance:actual!==t.expected)err="Expected "+JSON.stringify(t.expected)+", got "+JSON.stringify(actual)+"."}
   catch(e){err=e.message||"Execution rejected."}
   results.push({id:t.id,file:t.file,fn:t.fn,passed:err===null,message:err||"Matched expected value.",...(actual!==undefined?{actual}:{})})
  }return results;
 }
 function checks(p){
  return p.files.map(f=>{if(/\.json$/i.test(f.path)){try{JSON.parse(f.text);return {path:f.path,status:"passed",detail:"JSON syntax parses."}}catch{return {path:f.path,status:"failed",detail:"JSON syntax invalid."}}}
   if(/\.m?js$/i.test(f.path)){try{S.parse(f.text);return {path:f.path,status:"passed",detail:"Bounded JS grammar accepted; behavior depends on tests."}}catch(e){return {path:f.path,status:"unsupported",detail:"Not validated by bounded JS: "+e.message}}}
   return {path:f.path,status:"untested",detail:"Stored source only. Browser does not execute this file type."}
  })
 }
 function suite(base,candidate){
  const b=tests(base),c=tests(candidate),all=new Map(b.map(t=>[t.id,t]));
  for(const t of c){if(all.has(t.id)&&canonical(all.get(t.id))!==canonical(t))throw Error("Protected test "+t.id+" was changed. Add a new case with a different ID instead.");all.set(t.id,t)}
  return tests([...all.values()])
 }
 function diff(a,b){
  const before=new Map(a.files.map(f=>[f.path,f.text])),after=new Map(b.files.map(f=>[f.path,f.text])),out=[];
  for(const path of [...new Set([...before.keys(),...after.keys()])].sort()){
   const x=before.get(path),y=after.get(path);if(x===y)continue;
   const old=(x??"").split("\n"),next=(y??"").split("\n");let start=0,end=0;while(start<Math.min(old.length,next.length)&&old[start]===next[start])start++;while(end<Math.min(old.length-start,next.length-start)&&old[old.length-1-end]===next[next.length-1-end])end++;
   const removed=old.slice(start,old.length-end),added=next.slice(start,next.length-end),lines=[{type:"head",text:(x===undefined?"Added":y===undefined?"Removed":"Modified")+" "+path},{type:"head",text:"@@ from line "+(start+1)+" @@"},...removed.slice(0,180).map(t=>({type:"remove",text:"- "+t})),...added.slice(0,180).map(t=>({type:"add",text:"+ "+t}))];
   if(removed.length>180||added.length>180)lines.push({type:"head",text:"Diff truncated; review the full file in editor."});out.push({path,lines})
  }return out;
 }
 function version(v){if(!v||!/^[a-f0-9]{32}$/.test(v.id)||typeof v.label!=="string"||!v.label.trim()||v.label.length>120||!Number.isFinite(Date.parse(v.at))||!["initial","tested","manual","rollback"].includes(v.kind)||typeof v.summary!=="string"||v.summary.length>400)return null;return {id:v.id,label:v.label,at:v.at,kind:v.kind,summary:v.summary,project:project(v.project)}}
 function state(raw){if(!raw||typeof raw.name!=="string"||!raw.name.trim()||raw.name.length>100||!Array.isArray(raw.history)||!raw.history.length||raw.history.length>MAX_VERSIONS)throw Error("Invalid workspace backup.");const history=raw.history.map(v=>{const a=version(v);if(!a)throw Error("Invalid version record.");return a});if(new Set(history.map(v=>v.id)).size!==history.length||!history.some(v=>v.id===raw.head))throw Error("Invalid version history head.");return {name:raw.name,history,head:raw.head,draft:project(raw.draft)}}
 const head=s=>s.history.find(v=>v.id===s.head);
 function checkpoint(s,p,label,kind,summary){if(!label.trim()||label.length>120)throw Error("Enter a checkpoint label (1–120 characters).");const v={id:uuid(),at:iso(),label:label.trim(),kind,summary,project:project(p)};return state({...s,head:v.id,history:[v,...s.history].slice(0,MAX_VERSIONS),draft:v.project})}
 const INITIAL="function add(a, b) {\n  return a + b;\n}\n\nfunction multiply(a, b) {\n  return a * b;\n}\n\nfunction divide(a, b) {\n  return a / b;\n}\n";
 const t=(id,file,fn,args,expected)=>({id,file,fn,args,expected});
 function initial(){
  const p={files:[{path:"calculator.js",text:INITIAL},{path:"README.md",text:"# Calculator demo\n\nA simple arithmetic library. Run the test suite, then try the division-by-zero improvement.\n"}],tests:[t("add-positive","calculator.js","add",[2,3],5),t("add-negative","calculator.js","add",[-2,3],1),t("multiply","calculator.js","multiply",[6,7],42),t("divide","calculator.js","divide",[12,3],4)]};
  const v={id:uuid(),at:iso(),label:"Starter calculator",kind:"initial",summary:"Original starter workspace.",project:p};return state({name:"Aiden calculator",history:[v],head:v.id,draft:p})
 }
 function blank(s){return checkpoint(s,{files:[],tests:[]},"New blank workspace","initial","New workspace started; earlier versions retained.")}
 function updateFile(p,path,text,replace=true){if(!validPath(path))throw Error("Use a simple, supported source path.");const exists=p.files.some(f=>f.path===path);if(exists&&!replace)throw Error("File already exists.");return project({...p,files:[...p.files.filter(f=>f.path!==path),{path,text}]})}
 function rule(p,kind,path){
  const f=p.files.find(x=>x.path===path);if(!f||!/\.m?js$/i.test(path))throw Error("Select a JavaScript source file.");
  let text=f.text,added=[];
  if(kind==="zero"){const old="return a / b;";if(text.split(old).length!==2||!S.parse(text).has("divide"))throw Error("The selected file does not contain the expected unique divide function.");text=text.replace(old,"if (b === 0) { return null; }\n  return a / b;");added=[t("divide-zero",path,"divide",[9,0],null)]}
  else if(kind==="square"){if(S.parse(text).has("square"))throw Error("square already exists.");text+="\nfunction square(n) {\n  return n * n;\n}\n";added=[t("square-positive",path,"square",[5],25),t("square-negative",path,"square",[-4],16)]}
  else if(kind==="clamp"){if(S.parse(text).has("clamp"))throw Error("clamp already exists.");text+="\nfunction clamp(value, low, high) {\n  return Math.min(high, Math.max(low, value));\n}\n";added=[t("clamp-low",path,"clamp",[-2,0,10],0),t("clamp-high",path,"clamp",[20,0,10],10),t("clamp-middle",path,"clamp",[5,0,10],5)]}
  else throw Error("Unknown local improvement.");
  return project({...updateFile(p,path,text),tests:suite(p.tests,added)})
 }
 function template(kind){
  if(kind==="calculator")return {files:[{path:"calculator.js",text:INITIAL}],tests:initial().draft.tests};
  if(kind==="greeting")return {files:[{path:"greeting.js",text:'function greet(name) {\n  return "Hello, " + name + "!";\n}\n'}],tests:[t("greet","greeting.js","greet",["Rohan"],"Hello, Rohan!")]};
  if(kind==="temperature")return {files:[{path:"temperature.js",text:"function toFahrenheit(celsius) {\n  return celsius * 9 / 5 + 32;\n}\nfunction toCelsius(fahrenheit) {\n  return (fahrenheit - 32) * 5 / 9;\n}\n"}],tests:[t("freeze","temperature.js","toFahrenheit",[0],32),t("boil","temperature.js","toFahrenheit",[100],212),t("inverse","temperature.js","toCelsius",[68],20)]};
  if(kind==="html")return {files:[{path:"index.html",text:'<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>Hello World</title><link rel="stylesheet" href="style.css"></head>\n<body><main><h1>Hello World!</h1><p>Welcome to my website.</p></main></body>\n</html>\n'},{path:"style.css",text:"body { font-family: system-ui; background: #122435; color: #e8f7f4; margin: 0; }\nmain { max-width: 42rem; margin: 4rem auto; padding: 2rem; }\n"}],tests:[]};
  if(kind==="python")return {files:[{path:"main.py",text:'print("Hello World!")\n'}],tests:[]};
  throw Error("Choose a local template.");
 }
 async function proposal(s){
  const base=head(s).project,candidate=project(s.draft),protectedSuite=suite(base.tests,candidate.tests),baseline=reportTests(base,base.tests),result=reportTests(candidate,protectedSuite),staticChecks=checks(candidate);
  const altered=diff(base,candidate),changedTests=canonical(base.tests)!==canonical(protectedSuite);
  const invalid=staticChecks.some(x=>x.status==="failed"),failed=result.filter(x=>!x.passed),same=!altered.length&&!changedTests;
  const covered=new Set(protectedSuite.map(t=>t.file));const untested=altered.filter(x=>candidate.files.some(f=>f.path===x.path)&&!covered.has(x.path)).map(x=>x.path);
  return {base:s.head,digest:await hash(candidate),suiteDigest:await hash(protectedSuite),candidate:{...candidate,tests:protectedSuite},baseline,result,staticChecks,altered,changedTests,untested,failed:failed.length,invalid,same,canTested:!same&&!invalid&&!failed.length&&result.length>0,canManual:!same&&!invalid&&!failed.length&&result.length===0}
 }
 async function approve(s,report,label,manual=false){
  const fresh=await proposal(s);if(!report||report.base!==s.head||report.digest!==fresh.digest||report.suiteDigest!==fresh.suiteDigest)throw Error("Proposal is stale. Run checks again on the current draft.");
  if(manual?!fresh.canManual:!fresh.canTested)throw Error("Failing/protected tests or invalid JSON prevent checkpoint approval.");
  return checkpoint(s,fresh.candidate,label,manual?"manual":"tested",manual?"Manual review only; no runnable behavior tests.":fresh.result.length+" / "+fresh.result.length+" test cases passed; "+fresh.untested.length+" changed files lack behavior-test coverage.")
 }
 function rollback(s,id){const v=s.history.find(x=>x.id===id);if(!v)throw Error("Version unavailable.");return checkpoint(s,v.project,"Restored "+v.label.slice(0,100),"rollback","Restored an earlier snapshot; current source and tests replaced, later versions retained.")}
 async function backup(s){const payload=state(s);return {schema:SCHEMA,created:iso(),payload,sha256:await hash(payload)}}
 async function restore(pack){if(pack?.schema!==SCHEMA||!Number.isFinite(Date.parse(pack.created)))throw Error("Not a Developer Engine backup.");const payload=state(pack.payload);if(await hash(payload)!==pack.sha256)throw Error("Backup integrity check failed.");return payload}
 root.AidenDevCore={MAX_FILES,MAX_FILE,MAX_TOTAL,MAX_VERSIONS,MAX_BACKUP,validPath,project,files,tests,state,head,initial,blank,updateFile,rule,template,reportTests,checks,suite,diff,proposal,approve,rollback,backup,restore,hash,canonical,checkpoint};
 if(typeof module!=="undefined")module.exports=root.AidenDevCore;
})(globalThis);
