/* Aiden bounded JavaScript function interpreter. Parses and interprets an
   explicitly limited grammar; never evals, calls JS code, or exposes host APIs. */
(function(root){
 "use strict";
 const LIMIT=16000,STEPS=12000,MAX_STRING=4096,MAX_VALUE=1e100,keywords=new Set("function return const let if else true false null var class new this super import export default async await yield with switch case break continue throw try catch finally do while for in of instanceof typeof delete void debugger enum implements interface package private protected public static arguments eval".split(" "));
 class Unsupported extends Error{}
 function tokenize(text){
  if(typeof text!=="string"||text.length>LIMIT)throw new Unsupported("Safe JS accepts at most 16,000 source characters.");
  const tokens=[];let i=0;const push=(type,value,pos)=>{tokens.push({type,value,pos});if(tokens.length>3500)throw new Unsupported("Too many tokens.")};
  while(i<text.length){const p=i,c=text[i];if(/\s/.test(c)){i++;continue}
   if(text.startsWith("//",i)){const n=text.indexOf("\n",i+2);i=n<0?text.length:n+1;continue}
   if(text.startsWith("/*",i)){const n=text.indexOf("*/",i+2);if(n<0)throw Error("Unclosed comment.");i=n+2;continue}
   if(c==='"'||c==="'"){let s="",closed=false;i++;while(i<text.length){const x=text[i++];if(x===c){closed=true;break}if(x==="\n"||x==="\r")throw Error("Unclosed string.");if(x==="\\"){const q=text[i++],map={"n":"\n","r":"\r","t":"\t","\\":"\\","'":"'","\"":'"'};if(!Object.hasOwn(map,q))throw new Unsupported("Only simple string escapes are supported.");s+=map[q]}else s+=x;if(s.length>MAX_STRING)throw Error("String limit exceeded.")}if(!closed)throw Error("Unclosed string.");push("literal",s,p);continue}
   const number=text.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);if(number){if(/^0[0-9]/.test(number[0]))throw new Unsupported("Leading zero number literals are unsupported.");i+=number[0].length;const n=Number(number[0]);if(!Number.isFinite(n)||Math.abs(n)>MAX_VALUE)throw Error("Number out of bounds.");push("literal",n,p);continue}
   const name=text.slice(i).match(/^[A-Za-z][A-Za-z0-9_]{0,63}/);if(name){i+=name[0].length;const v=name[0];if(v==="true"||v==="false"||v==="null")push("literal",v==="true"?true:v==="false"?false:null,p);else push(keywords.has(v)?"keyword":"id",v,p);continue}
   const op=["===","!==","<=",">=","&&","||","**","==","!="].find(x=>text.startsWith(x,i))||("+-*/%<>=!?:;,.(){}".includes(c)?c:null);
   if(!op)throw new Unsupported("Unsupported token near offset "+p+".");i+=op.length;push("op",op,p)
  }tokens.push({type:"eof",value:"",pos:i});return tokens
 }
 const PRE={"||":1,"&&":2,"===":3,"!==":3,"<":4,">":4,"<=":4,">=":4,"+":5,"-":5,"*":6,"/":6,"%":6};
 function parse(text){
  const ts=tokenize(text);let p=0,depth=0,nodes=0;
  const peek=()=>ts[p],take=()=>ts[p++],is=v=>peek().value===v&&peek().type!=="literal",eat=v=>{if(is(v)){take();return true}return false},need=v=>{if(!eat(v))throw Error("Expected "+v+" near offset "+peek().pos+".")};
  const id=()=>{const t=take();if(t.type!=="id")throw new Unsupported("Expected a plain identifier near offset "+t.pos+".");return t.value};
  const node=(x)=>{if(++nodes>1600)throw new Unsupported("Program is too complex.");return x};
  const rec=fn=>{if(++depth>70)throw new Unsupported("Expression/block nesting limit.");try{return fn()}finally{depth--}};
  function primary(){return rec(()=>{
   if(eat("(")){const x=expr(0);need(")");return x}
   if(is("!")||is("-")||is("+")){const op=take().value;return node({k:"un",op,x:primary()})}
   if(peek().type==="literal")return node({k:"lit",v:take().value});
   let name=id();if(eat(".")){if(name!=="Math")throw new Unsupported("Only allowlisted Math methods can be accessed.");name+="."+id()}
   if(eat("(")){const args=[];if(!is(")")){do{args.push(expr(0));if(args.length>12)throw new Unsupported("Too many arguments.")}while(eat(","))}need(")");return node({k:"call",name,args})}
   if(name.includes("."))throw new Unsupported("Only Math method calls are supported.");return node({k:"var",name})
  })}
  function expr(min){return rec(()=>{let left=primary();
   while(peek().type==="op"&&Object.hasOwn(PRE,peek().value)&&PRE[peek().value]>=min){const op=take().value,prec=PRE[op];left=node({k:"bin",op,a:left,b:expr(prec+(op==="**"?0:1))})}
   if(min===0&&eat("?")){const yes=expr(0);need(":");left=node({k:"ternary",test:left,yes,no:expr(0)})}
   return left
  })}
  function block(){return rec(()=>{need("{");const stmts=[];while(!is("}")){if(peek().type==="eof")throw Error("Unclosed function/block.");stmts.push(stmt())}need("}");return stmts})}
  function stmt(){return rec(()=>{
   if(eat("return")){if(/[\n\r]/.test(text.slice(ts[p-1].pos+6,peek().pos)))throw new Unsupported("Keep the expression on the same line as return.");const x=expr(0);need(";");return node({k:"return",x})}
   if(eat("const")||eat("let")){const name=id();need("=");const x=expr(0);need(";");return node({k:"bind",name,x})}
   if(eat("if")){need("(");const test=expr(0);need(")");const yes=is("{")?block():[stmt()];const no=eat("else")?(is("{")?block():[stmt()]):[];return node({k:"if",test,yes,no})}
   throw new Unsupported("Only return, const/let declarations, and if/else are supported inside functions (near offset "+peek().pos+").")
  })}
  const functions=new Map();
  while(peek().type!=="eof"){
   if(!eat("function"))throw new Unsupported("Safe JS accepts named function declarations only; no top-level execution, imports or browser APIs.");
   const name=id();if(functions.has(name)||name==="Math"||functions.size>=50)throw Error("Duplicate or excessive function declarations.");
   need("(");const args=[];if(!is(")")){do{const a=id();if(args.includes(a)||args.length>=12)throw Error("Invalid parameter list.");args.push(a)}while(eat(","))}need(")");functions.set(name,{args,body:block()});
  }if(!functions.size)throw new Unsupported("No supported named functions found.");return functions
 }
 function bound(v){if(v===null||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=MAX_VALUE||typeof v==="string"&&v.length<=MAX_STRING)return v;throw Error("Result must be a finite bounded number, string, boolean or null.")}
 const numeric=x=>{if(typeof x!=="number")throw Error("Numeric operation needs numbers.");return x};
 function execute(functions,name,args){
  let steps=0,calls=0;const tick=()=>{if(++steps>STEPS)throw Error("Operation limit reached.")};
  const math={abs:Math.abs,min:Math.min,max:Math.max,round:Math.round,floor:Math.floor,ceil:Math.ceil,sqrt:Math.sqrt,pow:Math.pow,trunc:Math.trunc};
  function invoke(n,values){
   tick();if(n.startsWith("Math.")){const key=n.slice(5);if(!Object.hasOwn(math,key)||!values.length||key==="pow"&&values.length!==2||!["min","max","pow"].includes(key)&&values.length!==1)throw new Unsupported("Unsupported Math method/arguments.");return bound(math[key](...values.map(numeric)))}
   const f=functions.get(n);if(!f)throw new Unsupported("Unknown or unsupported function: "+n);if(values.length!==f.args.length)throw Error("Expected "+f.args.length+" arguments.");if(++calls>32)throw Error("Call-depth limit reached.");
   const env=new Map(f.args.map((k,i)=>[k,bound(values[i])]));
   try{const result=block(f.body,env);if(!result)throw Error("Function did not return a value.");return bound(result.value)}finally{calls--}
  }
  function evalNode(n,env){tick();switch(n.k){
   case "lit":return n.v;
   case "var":if(!env.has(n.name))throw Error("Unknown variable: "+n.name);return env.get(n.name);
   case "un":{const x=evalNode(n.x,env);return n.op==="!"?!x:bound(n.op==="-"?-numeric(x):numeric(x))}
   case "ternary":return evalNode(evalNode(n.test,env)?n.yes:n.no,env);
   case "call":return invoke(n.name,n.args.map(x=>evalNode(x,env)));
   case "bin":{
    const a=evalNode(n.a,env);if(n.op==="&&")return a&&evalNode(n.b,env);if(n.op==="||")return a||evalNode(n.b,env);const b=evalNode(n.b,env);
    switch(n.op){case "===":case "==":return a===b;case "!==":case "!=":return a!==b;case "<":return numeric(a)<numeric(b);case ">":return numeric(a)>numeric(b);case "<=":return numeric(a)<=numeric(b);case ">=":return numeric(a)>=numeric(b);case "+":if(typeof a==="string"&&typeof b==="string")return bound(a+b);return bound(numeric(a)+numeric(b));case "-":return bound(numeric(a)-numeric(b));case "*":return bound(numeric(a)*numeric(b));case "/":return bound(numeric(a)/numeric(b));case "%":return bound(numeric(a)%numeric(b));case "**":if(Math.abs(numeric(b))>32)throw Error("Exponent outside supported range.");return bound(numeric(a)**b)}
   }
  }throw Error("Invalid expression.")}
  function block(stmts,env){for(const s of stmts){tick();if(s.k==="return")return {value:evalNode(s.x,env)};if(s.k==="bind"){if(env.has(s.name)||env.size>=64)throw Error("Duplicate or too many variables.");env.set(s.name,bound(evalNode(s.x,env)))}else if(s.k==="if"){const scoped=new Map(env),r=block(evalNode(s.test,env)?s.yes:s.no,scoped);if(r)return r}}return null}
  return invoke(name,args.map(bound))
 }
 function run(text,name,args){return execute(parse(text),name,args)}
 root.AidenSafeJS={parse,execute,run,Unsupported};if(typeof module!=="undefined")module.exports=root.AidenSafeJS;
})(globalThis);
