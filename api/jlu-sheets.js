import crypto from "node:crypto";
import { applyCors } from "./_lib/cors.js";
import { requireEditor } from "./_lib/auth.js";
import { readTextFile, getHead, commitFiles } from "./_lib/github.js";

const ROOT="data/jlu-shared/";
const INDEX=ROOT+"index.enc.json";
const validId=id=>typeof id==="string"&&/^jlu-[a-z0-9-]{5,100}$/.test(id);
function problem(status,message){const e=new Error(message);e.status=status;throw e;}
function key(){if(!process.env.EDITOR_AUTH_SECRET)problem(503,"Armazenamento compartilhado não configurado.");return crypto.createHash("sha256").update("terra-omega-jlu-shared-v1\0"+process.env.EDITOR_AUTH_SECRET).digest();}
function seal(value){const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",key(),iv);const bytes=Buffer.concat([c.update(JSON.stringify(value),"utf8"),c.final()]);return JSON.stringify({v:1,iv:iv.toString("base64"),tag:c.getAuthTag().toString("base64"),data:bytes.toString("base64")});}
function open(raw){const x=JSON.parse(raw);if(x.v!==1)throw Error("Versão inválida");const d=crypto.createDecipheriv("aes-256-gcm",key(),Buffer.from(x.iv,"base64"));d.setAuthTag(Buffer.from(x.tag,"base64"));return JSON.parse(Buffer.concat([d.update(Buffer.from(x.data,"base64")),d.final()]).toString("utf8"));}
async function index(ref){try{const x=open((await readTextFile(INDEX,ref)).content);if(!Array.isArray(x.items))throw Error("Índice inválido");return x;}catch(e){if(e.status===404)return {items:[]};throw e;}}
function clean(input){
 if(!input||!validId(input.id)||!input.fields||typeof input.fields!=="object"||Array.isArray(input.fields))problem(400,"Ficha inválida.");
 const fields=Object.fromEntries(Object.entries(input.fields).map(([k,v])=>{if(k.length>150||typeof v!=="string"||v.length>20000||["__proto__","constructor","prototype"].includes(k))problem(400,"Campo inválido.");return [k,v];}));
 if(Object.keys(fields).length>500)problem(400,"Campos demais.");
 const s={id:input.id,title:String(input.title||fields["HERO NAME"]||"Ficha JLU").slice(0,120),fields,createdAt:Number(input.createdAt)||Date.now(),updatedAt:Date.now(),manualTitle:!!input.manualTitle,art:""};
 if(input.art){if(typeof input.art!=="string"||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(input.art))problem(400,"Imagem inválida.");s.art=input.art;}
 for(const k of ["artPlacement","purchasedResolve","exoForce","evolution","kitCredit","originGrants","originGrantReview","autoCosts"]){if(Object.hasOwn(input,k))s[k]=input[k];}
 if(typeof input.permanentAuto==="boolean")s.permanentAuto=input.permanentAuto;
 if(Array.isArray(input.tierSPreSteps)&&input.tierSPreSteps.length===6&&input.tierSPreSteps.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=6))s.tierSPreSteps=input.tierSPreSteps.slice();
 if(typeof input.publicDossier==="string")s.publicDossier=input.publicDossier.trim().slice(0,200);
 if(Buffer.byteLength(JSON.stringify(s),"utf8")>680000)problem(413,"Ficha muito grande para publicação. Reduza a imagem da capa e tente novamente; a ficha local foi preservada.");
 return s;
}
export default async function handler(req,res){
 if(applyCors(req,res))return;
 res.setHeader("Cache-Control","no-store, max-age=0");
 try{
  if(req.method==="GET"){
   const id=req.query?.id;
   if(id===undefined)return res.status(200).json({items:(await index()).items});
   if(!validId(id))problem(400,"ID inválido.");
   // Read index and record at one immutable current revision; clients cannot choose a historical ref.
   const head=await getHead(),x=await index(head);
   const row=x.items.find(r=>r.id===id);if(!row)problem(404,"Ficha não publicada.");
   const record=open((await readTextFile(ROOT+id+".enc.json",head)).content);
   if(record.revision!==row.revision)problem(409,"Ficha atualizada durante a leitura; tente novamente.");
   return res.status(200).json(record);
  }
  if(!["POST","DELETE"].includes(req.method)){res.setHeader("Allow","GET, POST, DELETE, OPTIONS");problem(405,"Método não permitido.");}
  if(!requireEditor(req,res))return;
  const body=req.body||{},head=await getHead(),x=await index(head);
  const id=req.method==="POST"?body.sheet?.id:body.id;
  if(!validId(id))problem(400,"ID inválido.");
  const old=x.items.find(r=>r.id===id);
  if((old?.revision||null)!==(body.expectedRevision||null))problem(409,"A ficha pública mudou. Abra a versão compartilhada atual antes de republicar.");
  const files=[];
  if(req.method==="DELETE"){
   if(!old)problem(404,"Ficha não publicada.");
   x.items=x.items.filter(r=>r.id!==id);
   files.push({path:ROOT+id+".enc.json",delete:true});
  }else{
   if(body.confirmPublic!==true)problem(400,"Confirme a divulgação pública da ficha.");
   if(!old&&x.items.length>=500)problem(409,"Limite de 500 fichas compartilhadas atingido.");
   const s=clean(body.sheet),revision=crypto.randomUUID();
   const row={id,title:s.title,hero:String(s.fields["HERO NAME"]||"").slice(0,120),updatedAt:s.updatedAt,revision,tier:/^[EDCBAS]$/.test(s.fields.Tier)?s.fields.Tier:"",dossier:s.publicDossier||""};
   x.items=x.items.filter(r=>r.id!==id);x.items.push(row);
   files.push({path:ROOT+id+".enc.json",content:seal({sheet:s,revision}),encoding:"utf-8"});
  }
  files.push({path:INDEX,content:seal(x),encoding:"utf-8"});
  await commitFiles(files,"jlu: atualizar fichas compartilhadas",head);
  return res.status(200).json({ok:true,item:x.items.find(r=>r.id===id)||null});
 }catch(e){console.error("JLU shared:",e.code||e.status||e.name);const status=e.status===422?409:e.status||500;return res.status(status>=400&&status<=599?status:500).json({message:status===409?"Conflito de publicação. Atualize a lista e confira a versão antes de tentar novamente.":status>=500?"Não foi possível acessar o armazenamento compartilhado.":e.message});}
}
