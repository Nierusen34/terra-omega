import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

// Narrow allowlist. Privacy, visibility, media, character sheets and all code
// always take the complete browser-test path. An explicitly computed empty
// diff against the verified live ancestor has identical content. Unknown changes fail closed.
const allowed = new Set(["data/organizations.js"]);
export function classify(changes) {
  return Array.isArray(changes) &&
    changes.every(row => row.status === "M" && allowed.has(row.path))
    ? "standard" : "full";
}
const git = (...args) => execFileSync("git",args,{encoding:"utf8",timeout:30000});
export function parseDiff(raw) {
  const fields=raw.split("\0");
  if(fields.pop() !== "" || fields.length % 2) throw new Error("Invalid diff");
  const rows=[];
  for(let i=0;i<fields.length;i+=2) rows.push({status:fields[i],path:fields[i+1]});
  return rows;
}
async function main(){
  let mode="full";
  try {
    const head=process.env.GITHUB_SHA;
    const response=await fetch("https://terra-omega-rpg.vercel.app/api/health?smart_publish="+Date.now(),{
      headers:{"cache-control":"no-cache"},signal:AbortSignal.timeout(10000),redirect:"error"
    });
    if(!response.ok) throw new Error("Production health unavailable");
    const health=await response.json();
    const base=health.deployment_commit;
    if(health.ok!==true || health.deployment_env!=="production" ||
       !/^[a-f0-9]{40}$/.test(base||"") || !/^[a-f0-9]{40}$/.test(head||""))
      throw new Error("Unknown production revision");
    git("merge-base","--is-ancestor",base,head);
    const changes=parseDiff(git("diff","--name-status","--no-renames","-z",base,head,"--"));
    mode=classify(changes);
    if(mode==="standard"&&changes.length){
      const prefix=/^\s*\(function\(\)\{\s*"use strict";\s*window\.TerraOmegaData = window\.TerraOmegaData \|\| \{\};\s*(?:\/\/[^\n]*\n\s*)*window\.TerraOmegaData\.organizations = /;
      const suffix=/;\s*\}\)\(\);\s*$/;
      for(const revision of [base,head]){
        const source=git("show",revision+":data/organizations.js");
        if(!prefix.test(source)||!suffix.test(source))throw new Error("Unknown editorial format");
        if(!Array.isArray(JSON.parse(source.replace(prefix,"").replace(suffix,""))))throw new Error("Invalid editorial payload");
      }
    }
    console.log("Production revision:",base.slice(0,12),"candidate:",head.slice(0,12),"changed files:",changes.length);
  }catch(error){mode="full";console.log("Full validation fallback:",error.message.split("\n")[0]);}
  appendFileSync(process.env.GITHUB_OUTPUT,"mode="+mode+"\n");
  console.log("Smart Publish:",mode);
}
function selfTest(){
  const m=path=>({status:"M",path});
  assert.equal(classify([m("data/timeline.js")]),"full");
  assert.equal(classify([m("data/organizations.js")]),"standard");
  assert.equal(classify([m("data/organizations.js"),m("data/timeline.js")]),"full");
  assert.equal(classify([]),"standard");
  for(const changes of [null,[m("api/publish.js")],[m("data/timeline.js"),m("data/private-character-data.enc.json")],[m("data/visibility.js")],[m("data/character-overrides.js")],[m(".github/workflows/vercel-deploy-hook.yml")],[{status:"D",path:"data/timeline.js"}],[{status:"A",path:"data/timeline.js"}]]) assert.equal(classify(changes),"full");
  assert.deepEqual(parseDiff("M\0data/timeline.js\0"),[m("data/timeline.js")]);
  assert.throws(()=>parseDiff("M\0"));
  console.log("Smart Publish classifier self-tests passed.");
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.includes("--test")) selfTest(); else await main();
}
