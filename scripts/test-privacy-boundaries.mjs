import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import login from "../api/login.js";
const sandbox={self:{addEventListener(){}}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(new URL("../sw.js",import.meta.url),"utf8")+"\n;globalThis.policy={privateRequest,cacheable};",sandbox);
const {privateRequest,cacheable}=sandbox.policy;
const request=(method="GET",authorization=false)=>({method,headers:{has:k=>k==="authorization"&&authorization}});
for(const path of ["/api/master","/terra-omega/api/session","/data/private-sessions.js","/data/jlu-shared/index.enc.json","/data/%70rivate-test.js","/data/test%2eenc%2ejson"]){
 assert.equal(privateRequest(request(),new URL("https://example.test"+path)),true,path);
}
assert.equal(privateRequest(request("POST"),new URL("https://example.test/data/public.js")),true);
assert.equal(privateRequest(request("GET",true),new URL("https://example.test/data/public.js")),true);
assert.equal(privateRequest(request(),new URL("https://example.test/data/public.js")),false);
const response=(value,ok=true,type="basic")=>({ok,type,headers:{get:()=>value}});
for(const control of ["private","PUBLIC, NO-STORE","max-age=30, private=\"foo\"","no-store, max-age=0"]){
 assert.equal(cacheable(response(control)),false,control);
 assert.equal(cacheable(response(control),true),false,control);
}
assert.equal(cacheable(response("public, max-age=60")),true);
assert.equal(cacheable(response("",false,"opaque")),false);
assert.equal(cacheable(response("",false,"opaque"),true),true);
assert.equal(cacheable(response("",false)),false);
// In-memory login only: never call production or inspect production secrets.
process.env.EDITOR_AUTH_SECRET="test-only-local-secret";
process.env.EDITOR_PASSWORD_HASH=crypto.createHash("sha256").update("synthetic-test-password").digest("hex");
async function attempt(password,ip,method="POST",origin=""){
 const headers={host:"localhost:3000", "x-forwarded-proto":"http","x-vercel-forwarded-for":ip};
 if(origin)headers.origin=origin;
 const result={code:0,headers:{},body:null};
 const res={setHeader:(k,v)=>{result.headers[k]=v;},status:n=>{result.code=n;return res;},json:b=>{result.body=b;return res;},end:()=>res};
 await login({method,headers,body:{password}},res);return result;
}
const bad="wrong",good="synthetic-test-password";
for(let i=0;i<5;i++)assert.equal((await attempt(bad,"192.0.2.1")).code,401);
const blocked=await attempt(good,"192.0.2.1");
assert.equal(blocked.code,429);assert.ok(Number(blocked.headers["Retry-After"])>0);
assert.equal((await attempt(good,"192.0.2.2")).code,200);
assert.equal((await attempt(bad,"192.0.2.3")).code,401);
assert.equal((await attempt(good,"192.0.2.3")).code,200);
for(let i=0;i<5;i++)assert.equal((await attempt(bad,"192.0.2.3")).code,401);
assert.equal((await attempt(good,"192.0.2.3")).code,429);
assert.equal((await attempt(good,"192.0.2.4","GET")).code,405);
assert.equal((await attempt(good,"192.0.2.4","POST","https://untrusted.example")).code,403);
assert.equal((await attempt(good,"192.0.2.4","OPTIONS","https://untrusted.example")).code,403);
console.log("PWA: exclusão de rotas privadas e política de cache; login: limite local, reset e CORS aprovados.");
