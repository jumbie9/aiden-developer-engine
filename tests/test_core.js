const assert=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
globalThis.crypto??=crypto.webcrypto;const S=require("../safe-js.js"),C=require("../core.js"),Z=require("../zip.js");
(async()=>{
 assert.equal(S.run("function add(a,b){ return a+b; }","add",[2,3]),5);
 assert.equal(S.run("function f(a,b){ if(b===0){return null;} return a/b; }","f",[4,0]),null);
 assert.equal(S.run('function f(n){ const x = Math.abs(n); return x>3 ? "big" : "small"; }',"f",[-4]),"big");
 assert.equal(S.run("function f(a){ if(a<0) return -a; else return a; }","f",[-3]),3);
 for(const bad of ["fetch('https://example.com');","function x(){ return window.location; }","function x(){ return Function('alert(1)')(); }","function x(){ while(true){} }","function x(){ return 1==1; }","function x(){ return\n 1; }","function x(){ return 012; }","function class(){ return 1; }"]){assert.throws(()=>S.parse(bad),bad)}
 assert.throws(()=>S.run("function x(){ return fetch('https://example.com'); }","x",[]),/Unknown/);
 assert.throws(()=>S.run("function x(){ return x(); }","x",[]),/depth/);
 assert.throws(()=>S.run("function x(){ return 1 / 0; }","x",[]),/finite/);
 assert.equal(C.validPath("../evil.js"),false);assert.equal(C.validPath("secrets/private_key.py"),false);assert.equal(C.validPath("src/main.js"),true);
 let s=C.initial();let original=s.head;let initial=await C.proposal(s);assert.equal(initial.result.length,4);assert.ok(initial.result.every(x=>x.passed));assert.equal(initial.same,true);
 s.draft=C.rule(s.draft,"zero","calculator.js");let r=await C.proposal(s);assert.equal(r.result.length,5);assert.ok(r.result.every(x=>x.passed));assert.equal(r.canTested,true);
 const approved=await C.approve(s,r,"Guard division");assert.equal(approved.history.length,2);assert.ok(C.head(approved).project.files.find(f=>f.path==="calculator.js").text.includes("b === 0"));
 let broken={...approved,draft:C.updateFile(approved.draft,"calculator.js","function add(a,b){return a-b;}")};broken.draft.tests=[];const fail=await C.proposal(broken);assert.ok(fail.failed>0);assert.equal(fail.canTested,false);await assert.rejects(C.approve(broken,fail,"Bad"),/Failing/);
 let stale={...s,draft:C.updateFile(s.draft,"README.md","changed")};await assert.rejects(C.approve(stale,r,"Stale"),/stale/);
 const altered={...approved,draft:{...approved.draft,tests:approved.draft.tests.map(x=>x.id==="add-positive"?{...x,expected:1}:x)}};await assert.rejects(C.proposal(altered),/Protected test/);
 let restored=C.rollback(approved,original);assert.equal(restored.history.length,3);assert.ok(!C.head(restored).project.files.find(f=>f.path==="calculator.js").text.includes("b === 0"));
 let b=C.blank(restored);assert.equal(b.draft.files.length,0);b.draft=C.template("html");let manual=await C.proposal(b);assert.equal(manual.canManual,true);assert.equal(manual.canTested,false);assert.equal(C.head(await C.approve(b,manual,"HTML review",true)).kind,"manual");
 let badJson={...b,draft:C.updateFile(b.draft,"settings.json","{")};assert.equal((await C.proposal(badJson)).canManual,false);
 const backup=await C.backup(approved);assert.equal((await C.restore(backup)).head,approved.head);backup.payload.draft.files[0].text="tampered";await assert.rejects(C.restore(backup),/integrity/);
 const zip=Z.zip(C.head(approved).project.files.map(f=>({name:f.path,text:f.text})));fs.writeFileSync("/tmp/aiden-dev-test.zip",Buffer.from(await zip.arrayBuffer()));assert.equal(Z.crc32(new TextEncoder().encode("123456789")),0xcbf43926);assert.throws(()=>Z.zip([{name:"../bad",text:"x"}]));
 console.log("PASS: real bounded JS function execution, rejected host APIs/unsupported syntax, protected regression tests, stale proposal gate, five passing improvement cases, manual review, rollback, verified backup, ZIP/path restrictions.");
})().catch(e=>{console.error(e);process.exitCode=1});
