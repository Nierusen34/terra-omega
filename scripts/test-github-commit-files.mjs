import assert from "node:assert/strict";
import { commitFiles } from "../api/_lib/github.js";
const originalFetch=globalThis.fetch;
const originalToken=process.env.GITHUB_TOKEN;
process.env.GITHUB_TOKEN="test-only";
const head="a".repeat(40), next="b".repeat(40);
async function scenario(files,{failBlob=false,conflict=false,expected=head}={}){
  const calls=[]; let active=0,maxActive=0,blobs=0;
  globalThis.fetch=async (url,opts={})=>{
    const path=new URL(url).pathname;
    const method=opts.method||"GET";
    const body=opts.body?JSON.parse(opts.body):null;
    calls.push({path,method,body});
    const ok=data=>new Response(JSON.stringify(data),{status:200});
    if(path.includes("/git/ref/heads/")) return ok({object:{sha:head}});
    if(method==="GET"&&path.includes("/git/commits/"))return ok({tree:{sha:"tree0"}});
    if(path.endsWith("/git/blobs")){
      const n=++blobs; active++;maxActive=Math.max(maxActive,active);
      await new Promise(resolve=>setTimeout(resolve,10));
      active--;
      if(failBlob&&n===1)return new Response("test failure",{status:500});
      return ok({sha:"blob"+n});
    }
    if(path.endsWith("/git/trees"))return ok({sha:"tree1"});
    if(path.endsWith("/git/commits"))return ok({sha:next});
    if(method==="PATCH"&&path.includes("/git/refs/heads/")){
      if(conflict)return new Response("non-fast-forward",{status:422});
      return ok({object:{sha:next}});
    }
    throw Error("Unexpected request "+method+" "+path);
  };
  let result,error;
  try{result=await commitFiles(files,"test",expected);}catch(e){error=e;}
  return {calls,maxActive,blobs,result,error,active};
}
const f=(path,content,encoding="utf-8")=>({path,content,encoding});
try{
  const files=[f("a","one"),f("b","two"),f("c","three"),f("d","one"),{path:"e",delete:true},f("f","four"),f("g","four","base64")];
  const good=await scenario(files);
  assert.equal(good.error,undefined);
  assert.equal(good.result.sha,next);
  assert.equal(good.blobs,5);
  assert.equal(good.maxActive,3);
  const tree=good.calls.find(c=>c.path.endsWith("/git/trees")).body;
  assert.deepEqual(tree.tree.map(e=>e.path),files.map(e=>e.path));
  assert.equal(tree.tree[0].sha,tree.tree[3].sha);
  assert.equal(tree.tree[4].sha,null);
  assert.notEqual(tree.tree[5].sha,tree.tree[6].sha);
  assert.deepEqual(good.calls.filter(c=>c.method==="PATCH").map(c=>c.body),[{sha:next,force:false}]);
  assert.deepEqual(good.calls.find(c=>c.method==="POST"&&c.path.endsWith("/git/commits")).body.parents,[head]);
  const failed=await scenario(files,{failBlob:true});
  assert.equal(failed.error.status,500);
  assert.equal(failed.active,0);
  assert.equal(failed.blobs,3);
  assert.ok(!failed.calls.some(c=>c.path.endsWith("/git/trees")||c.method==="PATCH"));
  const stale=await scenario(files,{expected:next});
  assert.equal(stale.error.code,"head_conflict");
  assert.equal(stale.calls.length,1);
  const raced=await scenario(files,{conflict:true});
  assert.equal(raced.error.status,422);
  assert.equal(raced.calls.filter(c=>c.method==="PATCH").length,1);
  const deletion=await scenario([{path:"a",delete:true}]);
  assert.equal(deletion.blobs,0);
  assert.equal(deletion.result.sha,next);
  console.log("GitHub commitFiles: bounded concurrency, dedup, order, deletion, atomic ref and conflict tests passed.");
}finally{
  globalThis.fetch=originalFetch;
  if(originalToken===undefined)delete process.env.GITHUB_TOKEN;else process.env.GITHUB_TOKEN=originalToken;
}
