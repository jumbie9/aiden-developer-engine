const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),crypto=require("node:crypto").webcrypto;
const root=path.resolve(__dirname,"..");
const E=()=>({children:[],value:"",hidden:false,disabled:false,textContent:"",dataset:{},classList:{toggle(){}},append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=[...xs]},setAttribute(){},querySelector(){return E()},focus(){},click(){},remove(){}});
function fakeDB(){const data=new Map();return {open(){const q={};queueMicrotask(()=>{q.result={createObjectStore(){},transaction(){let aborted=false;const tx={abort(){aborted=true;tx.onabort?.()},objectStore:()=>({get(key){const r={};queueMicrotask(()=>{r.result=structuredClone(data.get(key));r.onsuccess?.();if(!aborted)queueMicrotask(()=>tx.oncomplete?.())});return r},put(value,key){data.set(key,structuredClone(value))}})};return tx}};q.onsuccess?.()});return q}}}
const db=fakeDB(),downloads=[];class U extends URL{static createObjectURL(b){downloads.push(b);return "blob:test"}static revokeObjectURL(){}}
function context(){
const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),els=new Map();for(const m of html.matchAll(/<(\w+)[^>]*\bid="([^"]+)"[^>]*>/g)){assert(!els.has(m[2]));const e=E();e.tagName=m[1];e.id=m[2];els.set(e.id,e)}
for(const [id,val] of [["rule","zero"],["template","html"],["draftPath","generated.js"],["draftLanguage","javascript"],["modelTier","compact"]])els.get(id).value=val;
const model={loaded:false,ready(){return this.loaded},async load(){this.loaded=true},async draft(){return {text:"function triple(n){return n*3;}"}},stop(){this.loaded=false}};
const c={console,URL:U,TextEncoder,TextDecoder,Uint8Array,DataView,crypto,Blob,indexedDB:db,location:{pathname:"/aiden-developer-engine/"},document:{getElementById:i=>els.get(i),querySelectorAll:s=>s===".view"?["editor","proposals","history","exports"].map(i=>els.get(i)):[],createElement:E,body:E()},setTimeout:()=>1,clearTimeout(){},confirm:()=>true,AidenDevModel:model};
vm.createContext(c);for(const f of ["safe-js.js","core.js","zip.js","app.js"])vm.runInContext(fs.readFileSync(path.join(root,f),"utf8"),c);return {els,run:s=>vm.runInContext(s,c)};
}
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
const h=context();await tick();assert.equal(h.run("ready"),true);assert.equal(h.run("selected"),"calculator.js");
await h.els.get("applyRule").onclick();await h.els.get("runChecks").onclick();assert.equal(h.els.get("testCount").textContent,"5 / 5");assert.equal(h.els.get("approve").disabled,false);
await h.els.get("approve").onclick();assert.equal(h.run("state().history.length"),2);
await h.els.get("exportApproved").onclick();assert.ok(downloads.at(-1).size>500);
await h.els.get("exportBackup").onclick();const backup=downloads.at(-1);assert.equal(JSON.parse(await backup.text()).payload.history.length,2);
const r=context();await tick();assert.equal(r.run("state().history.length"),2);
await r.run("restoreVersion(state().history[1])");assert.equal(r.run("state().history.length"),3);
await r.els.get("loadModel").onclick();r.els.get("goal").value="Write triple";await r.els.get("modelDraft").onclick();assert.equal(r.run("selected"),"generated.js");assert.ok(r.run("state().draft.files.some(x=>x.path==='generated.js')"));assert.equal(r.run("C.head(state()).project.files.some(x=>x.path==='generated.js')"),false);
await r.els.get("restoreBackup").onchange({target:{files:[{size:backup.size,text:()=>backup.text()}],value:""}});assert.equal(r.run("state().history.length"),2);
console.log("PASS: simulated browser DOM and IndexedDB: proposal, 5 tests, explicit checkpoint, source/backup download, reload persistence, rollback, mocked model draft, backup restore.");
})().catch(e=>{console.error(e.message);console.error(e.stack?.slice(-1600));process.exitCode=1});
