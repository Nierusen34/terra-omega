import crypto from "node:crypto";
import {getHead,readTextFile,commitFiles} from "./github.js";
import {parseDataAssignment,renderContentOverrides} from "./data-files.js";
export const STATIC_VAULT_PATH="data/private-static-blocks.enc.json";
export const STATIC_IDS=new Set(["tz-0019","tz-0020","tz-0032","tz-0033","tz-0376","tz-0377","tz-0378","tz-0379",...Array.from({length:16},(_,i)=>"tz-"+String(381+i).padStart(4,"0"))]);
function fault(status,msg){const e=new Error(msg);e.status=status;throw e;}
function key(){const s=process.env.EDITOR_AUTH_SECRET;if(!s)fault(503,"Cofre indisponível.");return crypto.createHash("sha256").update("terra-omega-static-vault-v1\0"+s).digest();}
function seal(data){const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",key(),iv);const cipher=Buffer.concat([c.update(JSON.stringify(data),"utf8"),c.final()]);return JSON.stringify({version:1,algorithm:"aes-256-gcm",iv:iv.toString("base64url"),tag:c.getAuthTag().toString("base64url"),ciphertext:cipher.toString("base64url")})+"\n";}
export async function readStaticVault(){let file;try{file=await readTextFile(STATIC_VAULT_PATH);}catch(e){if(e.status===404)return null;throw e;}const env=JSON.parse(file.content);if(env.version!==1||env.algorithm!=="aes-256-gcm")fault(500,"Formato de cofre inválido.");const d=crypto.createDecipheriv("aes-256-gcm",key(),Buffer.from(env.iv,"base64url"));d.setAuthTag(Buffer.from(env.tag,"base64url"));return JSON.parse(Buffer.concat([d.update(Buffer.from(env.ciphertext,"base64url")),d.final()]).toString("utf8"));}
export function extractRestricted(html,overrides){
 const matches=[...html.matchAll(/data-visibility="restricted"/g)],blocks=[],seen=new Set();
 if(matches.length!==6)fault(409,"O inventário de blocos mudou. Revise antes de migrar.");
 for(const m of matches){
  const start=html.lastIndexOf("<",m.index),tag=html.slice(start).match(/^<(div|table)\b/)?.[1];
  if(!tag)fault(409,"Estrutura de bloco inesperada.");
  const re=new RegExp("<(/?)"+tag+"\\b[^>]*>","g");re.lastIndex=start;let depth=0,match;
  while((match=re.exec(html))){depth+=match[1]?-1:1;if(depth===0)break;}
  if(!match||depth!==0)fault(409,"Bloco incompleto.");
  const end=re.lastIndex,source=html.slice(start,end),ids=[...source.matchAll(/data-edit-id="([^"]+)"/g)].map(x=>x[1]);
  if(blocks.some(x=>start<x.end&&end>x.start)||ids.some(x=>!STATIC_IDS.has(x)||seen.has(x)))fault(409,"Identificadores de conteúdo inesperados.");
  ids.forEach(x=>seen.add(x));
  blocks.push({slot:"restricted-"+(blocks.length+1),start,end,html:source,overrides:Object.fromEntries(ids.filter(x=>Object.hasOwn(overrides,x)).map(x=>[x,overrides[x]]))});
 }
 if(seen.size!==STATIC_IDS.size)fault(409,"Inventário de edição incompleto.");
 let output=html;for(const b of blocks.slice().reverse())output=output.slice(0,b.start)+'<template data-private-slot="'+b.slot+'"></template>'+output.slice(b.end);
 const publicOverrides={...overrides};for(const id of seen)delete publicOverrides[id];
 return {html:output,publicOverrides,blocks:blocks.map(({slot,html,overrides})=>({slot,html,overrides}))};
}
export async function migrateStaticBlocks(req,res){
 if(req.method!=="POST"||req.body?.confirm!==true)fault(400,"Confirmação explícita necessária.");
 const head=await getHead();
 const [html,overrides,existing]=await Promise.all([readTextFile("index.html"),readTextFile("data/content-overrides.js"),readStaticVault()]);
 if(existing)fault(409,"Migração já realizada.");
 const result=extractRestricted(html.content,parseDataAssignment(overrides.content,"contentOverrides"));
 const encrypted=seal({version:1,createdAt:new Date().toISOString(),blocks:result.blocks});
 const commit=await commitFiles([{path:"index.html",content:result.html,encoding:"utf-8"},{path:"data/content-overrides.js",content:renderContentOverrides(result.publicOverrides),encoding:"utf-8"},{path:STATIC_VAULT_PATH,content:encrypted,encoding:"utf-8"}],"security: migrate restricted static blocks to encrypted editor vault [vercel-hook]",head);
 return res.status(200).json({ok:true,sha:commit.sha,count:result.blocks.length});
}
