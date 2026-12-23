/* Optional local WebLLM drafting via the previously used Aiden worker. */
(function(root){
 "use strict";
 let worker=null,pending=null,seq=0,ready=false,model="";
 const script=document.currentScript?.src,workerURL=script?new URL("browser_engine_worker.js?v=1.0",script).href:"./browser_engine_worker.js";
 const IDS=new Set(["Qwen2.5-0.5B-Instruct-q4f16_1-MLC","Qwen2.5-0.5B-Instruct-q4f32_1-MLC","Qwen2.5-1.5B-Instruct-q4f16_1-MLC","Qwen2.5-1.5B-Instruct-q4f32_1-MLC"]);
 function stop(reason="Browser model stopped."){worker?.terminate();worker=null;ready=false;model="";if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error(reason))}}
 function call(type,data,progress,timeout){
  if(!worker||pending)return Promise.reject(Error("Model is unavailable or busy."));
  return new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>stop("Browser model timed out."),timeout);pending={id,type,resolve,reject,timer,progress};try{worker.postMessage({id,type,...data})}catch(e){stop("Browser worker unavailable.")}})
 }
 async function load(tier,progress){
  if(ready||pending)throw Error("Model already loaded or busy.");if(!window.isSecureContext||!window.Worker)throw Error("Requires HTTPS or localhost and Worker support.");
  stop();const w=new Worker(workerURL,{type:"module"});worker=w;
  w.onmessage=({data})=>{if(worker!==w||!pending||data?.id!==pending.id)return;const p=pending;
   if(data.type==="progress"){p.progress?.(String(data.message||"Loading…").slice(0,400));return}
   pending=null;clearTimeout(p.timer);
   if(data.type==="error"){p.reject(Error(String(data.message||"Model failed.")));return}
   if(p.type==="load"&&data.type==="ready"&&IDS.has(data.model)){p.resolve(data);return}
   if(p.type==="code"&&data.type==="code"&&data.model===model&&typeof data.answer==="string"&&data.answer.length<=12000){p.resolve(data);return}
   p.reject(Error("Invalid model response."));
  };
  w.onerror=()=>{if(worker===w)stop("Browser worker stopped or was blocked.")};
  try{const r=await call("load",{tier},progress,900000);model=r.model;ready=true;return model}catch(e){stop();throw e}
 }
 async function draft(question,language,progress){
  if(!ready)throw Error("Load Browser AI first.");
  if(!question.trim()||question.length>800)throw Error("Draft request plus included source must be at most 800 characters.");
  try{const r=await call("code",{question,language},progress,300000);const blocks=[...r.answer.matchAll(/```[^\n]*\n([\s\S]*?)```/g)];if(blocks.length!==1||!blocks[0][1].trim())throw Error("Model did not return one complete source block. Try a simpler task.");return {text:blocks[0][1].trimEnd()+"\n",incomplete:r.finish!=="stop"}}catch(e){stop();throw e}
 }
 root.AidenDevModel={load,draft,stop,ready:()=>ready,label:()=>model};
})(globalThis);
