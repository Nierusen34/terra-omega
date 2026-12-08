import assert from "node:assert/strict";
import { normalizeGraph, enforceGraphProtection, GRAPH_LIMITS } from "../api/graph.js";
import graphHandler from "../api/graph.js";
const base={version:3,nuclei:[],quadrants:[],nodes:Array.from({length:181},(_,i)=>({id:"n"+i,label:"Entidade "+i,kind:"custom",visibility:"public",nuclei:[]})),edges:[]};
const state={privateGraph:{nodes:[{id:"n0"}],edges:[]},privateData:{characters:{}},taxonomy:{characters:{}},publicGraph:{nuclei:[]},overrides:{}};
const fails=(fn,code,status)=>assert.throws(fn,e=>e.code===code&&e.status===status);
assert.equal(normalizeGraph(base).nodes.length,181);
assert.equal(normalizeGraph({...base,nodes:Array.from({length:GRAPH_LIMITS.nodes},(_,i)=>({id:"n"+i,label:"Entidade "+i}))}).nodes.length,GRAPH_LIMITS.nodes);
fails(()=>normalizeGraph({...base,nodes:Array.from({length:GRAPH_LIMITS.nodes+1},(_,i)=>({id:"n"+i,label:"Entidade"}))}),"graph_limit_exceeded",413);
const edges=Array.from({length:501},(_,i)=>({id:"e"+i,from:"n"+(i%180),to:"n"+((i+1)%180),type:"other"}));
assert.equal(normalizeGraph({...base,edges}).edges.length,501);
fails(()=>normalizeGraph({...base,edges:Array.from({length:GRAPH_LIMITS.edges+1},(_,i)=>({id:"e"+i,from:"n0",to:"n1"}))}),"graph_limit_exceeded",413);
fails(()=>normalizeGraph({...base,edges:[{id:"e",from:"n0",to:"missing"}]}),"invalid_graph_endpoint",400);
fails(()=>normalizeGraph({...base,edges:[{id:"e",from:"n0",to:"n1"},{id:"e",from:"n1",to:"n2"}]}),"invalid_graph_id",400);
fails(()=>normalizeGraph({...base,edges:[{id:"e",from:"n0",to:"n1",note:"x".repeat(1201)}]}),"graph_field_limit",413);
fails(()=>enforceGraphProtection(normalizeGraph({...base,nodes:base.nodes.slice(1)}),state),"protected_graph_omission",409);
fails(()=>enforceGraphProtection(normalizeGraph(base),state),"protected_graph_downgrade",409);
assert.equal(enforceGraphProtection(normalizeGraph({...base,nodes:base.nodes.slice(1)}),state,["node:n0"]).nodes.length,180);
const g=normalizeGraph({...base,nodes:base.nodes.map((n,i)=>i===0?{...n,kind:"character",ref:"Synthetic private"}:n),edges:[{id:"e",from:"n0",to:"n1",type:"ally"}]});
const secured=enforceGraphProtection(g,{...state,privateData:{characters:{"Synthetic private":{profile:{}}}}});
assert.equal(secured.nodes[0].visibility,"master");assert.equal(secured.edges[0].visibility,"master");
const spoiler=enforceGraphProtection(normalizeGraph({...base,nodes:base.nodes.map((n,i)=>i===0?{...n,kind:"character",ref:"Synthetic spoiler"}:n),edges:[{id:"e",from:"n0",to:"n1",type:"ally"}]}),{...state,privateGraph:{nodes:[],edges:[]},taxonomy:{characters:{"Synthetic spoiler":{visibility:"spoiler"}}}});
assert.equal(spoiler.nodes[0].visibility,"spoiler");assert.equal(spoiler.edges[0].visibility,"spoiler");
const secretNucleus={id:"private-only",label:"Synthetic secret nucleus",color:"#333333"};
fails(()=>enforceGraphProtection(normalizeGraph({...base,nuclei:[secretNucleus]}),{...state,privateGraph:{nodes:[],edges:[],nuclei:[secretNucleus]}}),"private_graph_nucleus_conflict",409);
// Authenticated endpoint rejects anonymous callers before contacting GitHub.
for(const method of ["GET","POST"]){
 const out={headers:{},status:0};
 const res={setHeader:(k,v)=>out.headers[k]=v,status:n=>{out.status=n;return res;},json:()=>res,end:()=>res};
 await graphHandler({method,headers:{host:"localhost:3000","x-forwarded-proto":"http"},body:{}},res);
 assert.ok([401,503].includes(out.status));
 assert.match(out.headers["Cache-Control"],/no-store/);
}
console.log("Grafo: limites sem truncamento, integridade, proteção Mestre/Spoiler e autenticação aprovados.");
