import { applyCors } from "./_lib/cors.js";
import { verifyPassword, createEditorToken, TOKEN_TTL_SECONDS } from "./_lib/auth.js";

const WINDOW_MS=5*60*1000,MAX_FAILURES=5,MAX_KEYS=4096;
const attempts=new Map();
function clientKey(req){return String(req.headers["x-vercel-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim().slice(0,128)||"unknown";}
function checkAttempt(key,now=Date.now()){
 for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
 const current=attempts.get(key);
 return current&&current.count>=MAX_FAILURES?Math.max(1,Math.ceil((current.until-now)/1000)):0;
}
function failAttempt(key,now=Date.now()){
 const old=attempts.get(key);if(!old&&attempts.size>=MAX_KEYS)attempts.delete(attempts.keys().next().value);
 attempts.set(key,old&&old.until>now?{count:old.count+1,until:old.until}:{count:1,until:now+WINDOW_MS});
}

export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  if(applyCors(req,res)) return;

  if(req.method !== "POST"){
    res.setHeader("Allow","POST, OPTIONS");
    return res.status(405).json({error:"method_not_allowed"});
  }

  try {
    const key=clientKey(req),retry=checkAttempt(key);
    if(retry){res.setHeader("Retry-After",String(retry));return res.status(429).json({error:"too_many_attempts",message:"Muitas tentativas. Tente novamente mais tarde."});}
    const password = String((req.body || {}).password || "");
    if(!password || password.length>1024 || !verifyPassword(password)){
      failAttempt(key);
      return res.status(401).json({error:"invalid_credentials",message:"Senha de editor inválida."});
    }

    attempts.delete(key);
    return res.status(200).json({
      token:createEditorToken(),
      expires_in:TOKEN_TTL_SECONDS
    });
  } catch(error){
    console.error(error);
    return res.status(500).json({error:"auth_configuration_error",message:"Autenticação do editor não configurada no servidor."});
  }
}
