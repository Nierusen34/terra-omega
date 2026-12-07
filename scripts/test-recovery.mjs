import assert from "node:assert/strict";
import {createEditorToken} from "../api/_lib/auth.js";
import {restoreContentSnapshot} from "../api/_lib/github.js";
import publish from "../api/publish.js";

process.env.GITHUB_TOKEN="synthetic-test-token";
process.env.GITHUB_REPOSITORY="test/isolated";
process.env.GITHUB_BRANCH="main";
process.env.EDITOR_AUTH_SECRET="synthetic-test-secret-only";
const head="a".repeat(40),target="b".repeat(40),newCommit="c".repeat(40);
const required=["content-overrides.js","character-overrides.js","character-meta.js","character-media.js","media-library.js","graph-overrides.js","organizations.js","sessions.js","timeline.js","private-character-data.enc.json","private-sessions.enc.json","characters.js","locations.js","cities.js","teams.js","events.js","relations.js","visibility.js","private-static-blocks.enc.json","private-table-draft.enc.json","jlu-shared/index.enc.json","jlu-shared/jlu-example.enc.json"].map(x=>"data/"+x);
const content=Object.fromEntries(required.map(p=>[p,"synthetic fixture "+p]));
const entries=required.map((path,i)=>({path,type:"blob",mode:"100644",sha:i.toString(16).padStart(40,"0"),size:Buffer.byteLength(content[path])}));
const writes=[],reads=[];
let truncated=false,wrongBlob=false;
const json=(body,status=200)=>new Response(JSON.stringify(body),{status});
globalThis.fetch=async(input,opts={})=>{
  const u=new URL(input);
  assert.equal(u.origin,"https://api.github.com");
  assert.ok(u.pathname.startsWith("/repos/test/isolated/"));
  const p=u.pathname.slice("/repos/test/isolated".length),method=opts.method||"GET";
  if(method==="GET"){
    if(p==="/git/ref/heads/main")return json({object:{sha:head}});
    if(p==="/git/commits/"+head)return json({tree:{sha:"current-tree"}});
    if(p==="/git/commits/"+target)return json({tree:{sha:"target-tree"}});
    if(p==="/git/trees/current-tree")return json({truncated,tree:[...entries,{path:"images/characters/new.png",type:"blob",sha:"new",mode:"100644"}]});
    if(p==="/git/trees/target-tree")return json({truncated:false,tree:[{...entries[0],sha:"old"},{path:"images/characters/old.png",type:"blob",sha:"old-image",mode:"100644"},{path:"js/app.js",type:"blob",sha:"unmanaged"}]});
    if(p.startsWith("/contents/")){
      const path=decodeURIComponent(p.slice("/contents/".length));
      reads.push({path,ref:u.searchParams.get("ref")});
      assert.equal(u.searchParams.get("ref"),head);
      const e=entries.find(x=>x.path===path);assert.ok(e);
      return json({type:"file",sha:wrongBlob?"wrong":e.sha,content:Buffer.from(content[path]).toString("base64")});
    }
  }else{
    const body=JSON.parse(opts.body);
    writes.push({p,method,body});
    if(p==="/git/trees"&&method==="POST")return json({sha:"restored-tree"});
    if(p==="/git/commits"&&method==="POST")return json({sha:newCommit});
    if(p==="/git/refs/heads/main"&&method==="PATCH")return json({object:{sha:newCommit}});
  }
  throw Error("Unexpected mock request "+method+" "+p);
};
async function backup(auth=true){
  const res={headers:{},code:0,body:null,setHeader(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};
  await publish({method:"POST",headers:{authorization:auth?"Bearer "+createEditorToken():""},body:{action:"export-backup"}},res);
  return res;
}
const denied=await backup(false);assert.equal(denied.code,401);assert.equal(reads.length,0);
const valid=await backup();assert.equal(valid.code,200);assert.equal(valid.body.backup.head_sha,head);
assert.deepEqual(Object.keys(valid.body.backup.files).sort(),required.slice().sort());
assert.equal(reads.length,required.length);assert.ok(reads.every(x=>x.ref===head));assert.equal(writes.length,0);
assert.match(valid.headers["Cache-Control"],/no-store/);
wrongBlob=true;assert.equal((await backup()).code,409);wrongBlob=false;
truncated=true;assert.equal((await backup()).code,409);
const options={paths:["data/content-overrides.js"],prefixes:["images/characters/"]};
await assert.rejects(restoreContentSnapshot(target,head,options),e=>e.code==="incomplete_tree");
truncated=false;
await assert.rejects(restoreContentSnapshot(target,"d".repeat(40),options),e=>e.code==="head_conflict");
assert.equal(writes.length,0);
const result=await restoreContentSnapshot(target,head,options);
assert.equal(result.sha,newCommit);assert.equal(writes.length,3);
assert.deepEqual(writes[0].body.tree.map(x=>x.path).sort(),["data/content-overrides.js","images/characters/new.png","images/characters/old.png"]);
assert.equal(writes[0].body.tree.find(x=>x.path.endsWith("new.png")).sha,null);
assert.deepEqual(writes[1].body.parents,[head]);assert.equal(writes[2].body.force,false);
console.log("Recuperação isolada: snapshot fixado no SHA, cofres/fichas incluídos, autenticação, integridade, conflitos e restauração restrita aprovados.");
