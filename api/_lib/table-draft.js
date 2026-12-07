import crypto from "node:crypto";
import {readTextFile,getHead,commitFiles} from "./github.js";
const PATH="data/private-table-draft.enc.json";
function fault(status,message){const e=new Error(message);e.status=status;throw e;}
function key(){
 const secret=process.env.EDITOR_AUTH_SECRET;if(!secret)fault(503,"Cofre de rascunhos indisponível.");
 return crypto.createHash("sha256").update("terra-omega-table-draft-v1\0"+secret).digest();
}
function seal(value){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key(),iv);const ciphertext=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);return JSON.stringify({version:1,algorithm:"aes-256-gcm",iv:iv.toString("base64url"),tag:cipher.getAuthTag().toString("base64url"),ciphertext:ciphertext.toString("base64url")});}
function unseal(raw){const e=JSON.parse(raw);if(e.version!==1||e.algorithm!=="aes-256-gcm")fault(500,"Formato de rascunho inválido.");const d=crypto.createDecipheriv("aes-256-gcm",key(),Buffer.from(e.iv,"base64url"));d.setAuthTag(Buffer.from(e.tag,"base64url"));return JSON.parse(Buffer.concat([d.update(Buffer.from(e.ciphertext,"base64url")),d.final()]).toString("utf8"));}
async function current(){try{return unseal((await readTextFile(PATH)).content);}catch(e){if(e.status===404)return null;throw e;}}
function validateDraft(d){
 if(!d||typeof d!=="object"||Array.isArray(d)||d.version!==1||typeof d.title!=="string"||!["characters","npcs","goals","clues","log"].every(k=>Array.isArray(d[k])))fault(400,"Rascunho inválido.");
 if(Buffer.byteLength(JSON.stringify(d),"utf8")>200000)fault(413,"Rascunho excede o limite de 200 KB.");
 return d;
}
export async function tableDraft(req,res){
 if(req.method==="GET")return res.status(200).json({ok:true,record:await current()});
 const head=await getHead(),old=await current(),body=req.body||{};
 if((old?.revision||null)!==(body.expectedRevision||null))fault(409,"A cópia protegida mudou; consulte a versão atual antes de salvar.");
 const record={revision:crypto.randomUUID(),savedAt:new Date().toISOString(),draft:validateDraft(body.draft)};
 await commitFiles([{path:PATH,content:seal(record),encoding:"utf-8"}],"master: salvar rascunho privado da mesa",head);
 return res.status(200).json({ok:true,revision:record.revision,savedAt:record.savedAt});
}
