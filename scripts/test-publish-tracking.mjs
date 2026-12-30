import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import {checkpointReuseReason,createCheckpointCommit,checkpointJobPhase} from "../api/_lib/github.js";
import {readCheckpointStatus} from "../api/health.js";
import jluSheets from "../api/jlu-sheets.js";
import crypto from "node:crypto";
import {applyCors} from "../api/_lib/cors.js";
let requests=0;
const listeners={};
const backend={isConfigured:()=>true,isAuthenticated:()=>true,endpoint:path=>"https://terra-omega-rpg.vercel.app"+path,publicJson:async()=>{requests++;return {status:"published"};}};
const window={TerraOmegaApp:{backend},TerraOmegaCore:{showToast(){},showConfirm(){},escapeHtml:String,escapeAttr:String}};
const document={getElementById:()=>null,addEventListener:(name,fn)=>{listeners[name]=fn;},dispatchEvent(){},hidden:false};
const context=vm.createContext({window,document,URL,console,sessionStorage:{getItem:()=>null},setTimeout:fn=>{fn();return 1;},clearTimeout(){},CustomEvent:class{}});
for(const path of ["config.js","js/publishing.js","js/history-manager.js"])vm.runInContext(readFileSync(path,"utf8"),context,{filename:path});
const p=window.TerraOmegaApp.publishing;
const sha="a".repeat(40);
const pages="/api/status?sha="+sha,vercel="/api/status?kind=vercel&sha="+sha;
assert.equal(p.shouldTrackDeployment(pages),false);
assert.equal(p.shouldTrackDeployment(vercel),true);
assert.equal(p.shouldTrackDeployment("https://example.com"+vercel),false);
assert.equal(p.shouldTrackDeployment("/api/status?kind=vercel&sha=bad"),false);
assert.equal(p.shouldTrackDeployment("/other?kind=vercel&sha="+sha),false);
assert.equal(await p.waitForDeployment(pages),null);
p.trackDeployment(pages);
assert.equal(requests,0);
assert.equal(await p.waitForDeployment(vercel),true);
assert.equal(requests,1);
window.TerraOmegaConfig.publishing.deploymentStrategy="legacy";
assert.equal(p.shouldTrackDeployment(pages),true);
const delay=window.TerraOmegaApp.historyManager.checkpointDelay;
assert.equal(delay(1,false,0,false),3000);
assert.equal(delay(10,false,0,false),5000);
assert.equal(delay(19,false,0,false),10000);
assert.equal(delay(19,true,0,false),3000);
assert.equal(delay(1,false,0,true),15000);
assert.equal(delay(1,false,1,false),5000);
assert.equal(delay(1,false,2,false),10000);
assert.equal(delay(1,false,8,false),30000);
console.log("Publication tracking: controlled strategy, legacy compatibility and adaptive delays passed.");

const outcome=window.TerraOmegaApp.historyManager.checkpointOutcome;
assert.deepEqual(checkpointJobPhase([{name:"browser-jlu (mobile-chromium)",status:"in_progress"}]),{phase:"browser"});
assert.deepEqual(checkpointJobPhase([{name:"preflight",conclusion:"failure"}]),{failure_stage:"quality"});
assert.deepEqual(checkpointJobPhase([{name:"browser-jlu (desktop-chromium)",conclusion:"failure"}]),{failure_stage:"browser"});
assert.deepEqual(checkpointJobPhase([{name:"trigger-vercel",conclusion:"failure",steps:[{name:"Confirm candidate is still main",conclusion:"failure"}]}]),{failure_stage:"candidate"});
assert.deepEqual(checkpointJobPhase([{name:"trigger-vercel",status:"in_progress",steps:[{name:"Verify production after deploy",status:"in_progress"}]}]),{phase:"verify"});
assert.deepEqual(checkpointJobPhase([{name:"trigger-vercel",conclusion:"failure",steps:[{name:"Verify production after deploy",conclusion:"failure"}]}]),{failure_stage:"verify"});
const newer="b".repeat(40);
assert.equal(outcome({status:"published",production_sha:sha},sha),"validated");
assert.equal(outcome({status:"published",production_sha:newer,production_relation:"superseded"},sha),"superseded");
assert.equal(outcome({status:"published",production_sha:newer,production_relation:"different"},sha),"waiting");
assert.equal(outcome({status:"failed",production_sha:sha},sha),"failed-live");
assert.equal(outcome({status:"failed",production_sha:newer},sha),"failed");
assert.equal(outcome({status:"unavailable"},sha),"unavailable");
assert.equal(outcome({status:"pending",production_sha:sha},sha),"waiting");
const now=Date.now(),current={message:"[vercel-hook] deploy: checkpoint",committer:{date:new Date(now-1000).toISOString()},tree:{sha:"tree"},parents:[{sha:"c".repeat(40)}]};
assert.equal(checkpointReuseReason(current,{status:"pending",run_id:1},sha,newer,now),"in-progress");
assert.equal(checkpointReuseReason(current,{status:"pending"},sha,newer,now),"recent");
assert.equal(checkpointReuseReason(current,{status:"published"},sha,newer,now),"recent");
assert.equal(checkpointReuseReason(current,{status:"failed"},sha,newer,now),null);
assert.equal(checkpointReuseReason(current,{status:"unavailable"},sha,newer,now),"status-unavailable");
assert.equal(checkpointReuseReason(current,null,sha,sha,now),"already-live");
assert.equal(checkpointReuseReason({...current,committer:{date:new Date(now-26*60000).toISOString()}},{status:"pending"},sha,newer,now),null);
assert.equal(checkpointReuseReason({message:"content: update"},{status:"pending",run_id:1},sha,newer,now),null);
process.env.GITHUB_TOKEN="synthetic-test-token";
process.env.GITHUB_REPOSITORY="test/isolated";
process.env.GITHUB_BRANCH="main";
process.env.VERCEL_ENV="production";
process.env.VERCEL_GIT_COMMIT_SHA=newer;
let run={id:1,name:"Vercel production checkpoint",status:"completed",conclusion:"success"};
let comparison={status:"ahead",ahead_by:2,behind_by:0};
let permissionDenied=false,writes=0;
const json=(body,status=200)=>new Response(JSON.stringify(body),{status});
globalThis.fetch=async(input,opts={})=>{
 const u=new URL(input),method=opts.method||"GET";
 assert.equal(u.origin,"https://api.github.com");
 if(method!=="GET"){writes++;return json({sha:"d".repeat(40)});}
 if(u.pathname.endsWith("/git/ref/heads/main"))return json({object:{sha}});
 if(u.pathname.endsWith("/git/commits/"+sha))return json(current);
 if(u.pathname.endsWith("/actions/runs"))return permissionDenied?json({},403):json({workflow_runs:run?[run]:[]});
 if(u.pathname.includes("/compare/"))return json(comparison);
 throw Error("Unexpected test request: "+u.pathname);
};
assert.equal((await readCheckpointStatus(sha)).production_relation,"superseded");
comparison={status:"diverged",ahead_by:1,behind_by:1};
assert.equal((await readCheckpointStatus(sha)).production_relation,"different");
process.env.VERCEL_GIT_COMMIT_SHA=sha;
assert.equal((await readCheckpointStatus(sha)).production_relation,"exact");
process.env.VERCEL_GIT_COMMIT_SHA=newer;
permissionDenied=true;assert.equal((await readCheckpointStatus(sha)).status,"unavailable");
permissionDenied=false;run={...run,status:"in_progress",conclusion:null};
const resumed=await createCheckpointCommit("[vercel-hook] deploy: checkpoint",sha);
assert.equal(resumed.sha,sha);assert.equal(resumed.reused,true);assert.equal(writes,0);
process.env.VERCEL_GIT_COMMIT_SHA=sha;
const live=await createCheckpointCommit("[vercel-hook] deploy: checkpoint",sha);
assert.equal(live.reuseReason,"already-live");assert.equal(writes,0);
// Direct dashboard publication uses the displayed revision, never requests
// a second history download/confirmation, and stops on already-live response.
let directCalls=[];
backend.request=async(path,options)=>{directCalls.push({path,options});return {sha,reuse_reason:"already-live"};};
await window.TerraOmegaApp.historyManager.requestDirectCheckpoint({head_sha:sha,sync:{state:"development"},history:[]});
assert.equal(directCalls.length,1);
assert.equal(directCalls[0].options.method,"POST");
assert.equal(directCalls[0].options.body.expected_head,sha);
assert.equal(window.TerraOmegaApp.historyManager.getCheckpointStatus().state,"success");
await window.TerraOmegaApp.historyManager.requestDirectCheckpoint({head_sha:sha,sync:{state:"synced"},history:[]});
assert.equal(directCalls.length,1);
console.log("Checkpoint: supersessão, validação, status indisponível e reutilização sem POST duplicado aprovados.");

process.env.EDITOR_AUTH_SECRET="synthetic-test-secret";
const jluId="jlu-test-789",jluRevision="revision-1",jluRecord={sheet:{id:jluId,fields:{"HERO NAME":"Synthetic"}},revision:jluRevision};
function sealFixture(value){
 const key=crypto.createHash("sha256").update("terra-omega-jlu-shared-v1"+String.fromCharCode(0)+process.env.EDITOR_AUTH_SECRET).digest();
 const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key,iv);
 const bytes=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
 return JSON.stringify({v:1,iv:iv.toString("base64"),tag:cipher.getAuthTag().toString("base64"),data:bytes.toString("base64")});
}
const indexFixture={items:[{id:jluId,title:"Synthetic",revision:jluRevision}]};
let refs=[];
globalThis.fetch=async(input,opts={})=>{
 const u=new URL(input);
 assert.equal(opts.method||"GET","GET");
 if(u.pathname.endsWith("/git/ref/heads/main"))return json({object:{sha}});
 if(u.pathname.includes("/contents/data/jlu-shared/")){
  refs.push(u.searchParams.get("ref"));
  const value=u.pathname.endsWith("/index.enc.json")?indexFixture:jluRecord;
  return json({type:"file",sha:"blob",content:Buffer.from(sealFixture(value)).toString("base64")});
 }
 throw Error("Unexpected JLU request");
};
async function callJlu(query,method="GET",headers={}){
 const res={headers:{},code:0,body:null,setHeader(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};
 await jluSheets({method,headers,query,body:{}},res);return res;
}
let jlu=await callJlu({id:jluId,ref:newer});assert.equal(jlu.code,200);
assert.equal(jlu.body.revision,jluRevision);assert.deepEqual(refs,[sha,sha]);assert.match(jlu.headers["Cache-Control"],/no-store/);
refs=[];jlu=await callJlu({id:"jlu-not-listed"});assert.equal(jlu.code,404);assert.deepEqual(refs,[sha]);
refs=[];jlu=await callJlu({},"POST");assert.equal(jlu.code,401);assert.deepEqual(refs,[]);
console.log("Fichas JLU: índice/registro na mesma revisão corrente e autenticação de escrita aprovados.");

// All three supported sites must be able to read the public library with an
// actual browser Origin. Never grant access to lookalike or arbitrary origins.
const canonicalHost="terra-omega-rpg.vercel.app";
const trustedOrigins=["https://terra-z.vercel.app","https://terra-omega-rpg.vercel.app","https://nierusen34.github.io"];
process.env.ALLOWED_ORIGINS="";
for(const origin of trustedOrigins){
 const headers={origin,host:canonicalHost,"x-forwarded-proto":"https"};
 const indexResponse=await callJlu({},"GET",headers);
 assert.equal(indexResponse.code,200);assert.equal(indexResponse.headers["Access-Control-Allow-Origin"],origin);
 const sheetResponse=await callJlu({id:jluId},"GET",headers);
 assert.equal(sheetResponse.code,200);assert.equal(sheetResponse.headers["Access-Control-Allow-Origin"],origin);
 const writeResponse=await callJlu({},"POST",headers);
 assert.equal(writeResponse.code,401,"Allowed CORS origin must not grant editor access");
}
for(const origin of ["https://terra-z.vercel.app.example.test","https://unknown.vercel.app","null"]){
 const denied=await callJlu({},"GET",{origin,host:canonicalHost});
 assert.equal(denied.code,403);assert.equal(denied.headers["Access-Control-Allow-Origin"],undefined);
}
const preflight={headers:{},code:0,setHeader(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},end(){}};
assert.equal(applyCors({method:"OPTIONS",headers:{origin:trustedOrigins[0],host:canonicalHost}},preflight),true);
assert.equal(preflight.code,204);assert.equal(preflight.headers["Access-Control-Allow-Origin"],trustedOrigins[0]);
console.log("CORS: três origens oficiais, leitura pública, preflight e bloqueio de origens não autorizadas aprovados.");
const events={},scope="https://example.test/";
let cached=null,cacheMode="",offline=false,responded=false;
const mockCache={async put(_key,res){cached=res.clone();},async match(){return cached?.clone();}};
const swContext=vm.createContext({URL,Request,Response,console,
 self:{registration:{scope},location:{origin:"https://example.test"},addEventListener(name,fn){events[name]=fn;}},
 caches:{async open(){return mockCache;}},
 fetch:async(_request,options)=>{cacheMode=options?.cache;if(offline)throw new Error("offline");return new Response("fresh",{headers:{"Cache-Control":"public"}});}
});
vm.runInContext(readFileSync("sw.js","utf8")+"\n;self.policy={networkFirst,privateRequest};",swContext);
const publicAsset=new Request(scope+"js/jlu-sheet.js");
assert.equal(await (await swContext.self.policy.networkFirst(publicAsset)).text(),"fresh");
assert.equal(cacheMode,"no-cache");
offline=true;assert.equal(await (await swContext.self.policy.networkFirst(publicAsset)).text(),"fresh");
events.fetch({request:new Request(scope+"api/jlu-sheets"),respondWith(){responded=true;}});
assert.equal(responded,false);
console.log("PWA: revalidação de código, fallback offline e exclusão de API aprovados.");


// Canonical URLs preserve the route, not old query strings or installation paths.
const routerSource=readFileSync("js/router.js","utf8");
const buildSource=routerSource.slice(routerSource.indexOf("function buildUrl("),routerSource.indexOf("function writeRoute("));
const shareUrl=(origin,pathname,route,config={})=>new Function("location","window","normalizeRoute",buildSource+"\nreturn buildUrl;")({origin,pathname,search:"?private=test"},{TerraOmegaConfig:config},r=>r)(route);
for(const origin of trustedOrigins)assert.equal(shareUrl(origin,"/terra-z/","/capa/ficha"),"https://terra-omega-rpg.vercel.app/#/capa/ficha");
assert.equal(shareUrl("http://localhost:8000","/preview/","/capa/ficha"),"http://localhost:8000/preview/#/capa/ficha");
assert.equal(shareUrl(trustedOrigins[0],"/","/capa/ficha",{publicSiteUrl:"https://example.test/"}),trustedOrigins[0]+"/#/capa/ficha");
const sheetSource=readFileSync("js/jlu-sheet.js","utf8");
const problemSource=sheetSource.slice(sheetSource.indexOf("function sharedProblem("),sheetSource.indexOf("async function sharedPublicRequest("));
const classify=new Function(problemSource+"\nreturn sharedFailureDetail;")();
for(const status of [401,403,404,409,429,503])assert.match(classify({status,message:"private-data"},true),new RegExp("HTTP "+status));
assert.match(classify({},false),/JLU-OFFLINE/);
assert.match(classify({code:"JLU_TIMEOUT"},true),/JLU-TEMPO/);
assert.match(classify({code:"JLU_CONFIG"},true),/JLU-CONFIG/);
assert.match(classify({code:"JLU_RESPONSE"},true),/JLU-RESPOSTA/);
assert.match(classify({name:"TypeError"},true),/JLU-REDE/);
assert.doesNotMatch(classify({message:"private-data"},true),/private-data/);
const requestSource=sheetSource.slice(sheetSource.indexOf("function sharedProblem("),sheetSource.indexOf("function sharedMessage("));
const getPublicRequest=(backend,online,timer)=>new Function("sharedBackend","navigator","AbortController","setTimeout","clearTimeout",requestSource+"\nreturn sharedPublicRequest;")(()=>backend,{onLine:online},AbortController,timer,()=>{});
const timeoutRequest=getPublicRequest({request:async(_path,options)=>{assert.equal(options.cache,"no-store");assert.equal(options.signal.aborted,true);return {}; }},true,fn=>{fn();return 1;});
await assert.rejects(timeoutRequest("/api/jlu-sheets"),{code:"JLU_TIMEOUT"});
await assert.rejects(getPublicRequest({},true,()=>0)("/api/jlu-sheets"),{code:"JLU_CONFIG"});
await assert.rejects(getPublicRequest({request:()=>{throw Error("unexpected request");}},false,()=>0)("/api/jlu-sheets"),{code:"JLU_OFFLINE"});
console.log("Diagnóstico JLU: categorias, limite de consulta e links canônicos aprovados.");
