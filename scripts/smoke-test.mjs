const args=process.argv.slice(2);
function value(name,fallback=""){
  const index=args.indexOf(name);
  return index>=0&&args[index+1]?args[index+1]:fallback;
}
function has(name){ return args.includes(name); }

const base=value("--url");
const expectedSha=value("--expected-sha");
const waitSeconds=Math.max(0,Number(value("--wait","0"))||0);
const apiMode=has("--api");

if(!base){
  console.error("Uso: node scripts/smoke-test.mjs --url <URL> [--api] [--expected-sha <sha>] [--wait <segundos>]");
  process.exit(2);
}

const root=base.endsWith("/")?base:base+"/";
const deadline=Date.now()+waitSeconds*1000;
const boundedFetch=(url,options={})=>fetch(url,{...options,signal:AbortSignal.timeout(15000)});

async function fetchText(url){
  const response=await boundedFetch(url,{headers:{"cache-control":"no-cache"}});
  if(!response.ok) throw new Error(url+" respondeu HTTP "+response.status);
  return {response,text:await response.text()};
}

async function staticSmoke(){
  const stamp=Date.now();
  const home=await fetchText(root+"?smoke="+stamp);
  if(!/<title[\s>]/i.test(home.text)) throw new Error("HTML principal não contém <title>");
  if(!home.text.includes("js/characters.js")) throw new Error("HTML principal não carrega js/characters.js");
  if(!home.text.includes("js/admin-loader.js")) throw new Error("HTML principal não carrega o lazy loader administrativo");

  const assets=[
    "terra-omega.css",
    "js/characters.js",
    "js/admin-loader.js",
    "js/admin-foundation.js",
    "js/integrity-checker.js",
    "data/character-overrides.js",
    "data/character-meta.js",
    "data/character-media.js"
  ];

  for(const asset of assets){
    const result=await boundedFetch(root+asset+"?smoke="+stamp,{headers:{"cache-control":"no-cache"}});
    if(!result.ok) throw new Error(asset+" respondeu HTTP "+result.status);
    const length=Number(result.headers.get("content-length")||0);
    if(length===0){
      const body=await result.text();
      if(!body.trim()) throw new Error(asset+" retornou conteúdo vazio");
    }
  }

  return true;
}

async function apiSmoke(){
  const response=await boundedFetch(root.replace(/\/$/,"")+"/api/health?smoke="+Date.now(),{
    headers:{"cache-control":"no-cache"}
  });
  if(!response.ok) throw new Error("/api/health respondeu HTTP "+response.status);
  const body=await response.json();
  if(body.ok!==true) throw new Error("/api/health não retornou ok:true");
  if(body.private_character_profiles!==true) throw new Error("Backend ainda não anuncia private_character_profiles:true");

  if(expectedSha){
    const deployed=String(body.deployment_commit||"");
    if(!deployed) throw new Error("Backend não informou deployment_commit");
    if(deployed!==expectedSha){
      const error=new Error("Deploy ainda está em "+deployed.slice(0,12)+"; esperado "+expectedSha.slice(0,12));
      error.code="WAIT_FOR_SHA";
      throw error;
    }
  }
  const shared=await boundedFetch(root+"api/jlu-sheets?smoke="+Date.now(),{headers:{"cache-control":"no-cache"}});
  if(!shared.ok)throw new Error("Biblioteca JLU compartilhada indisponível");
  const {items}=await shared.json();
  if(!Array.isArray(items)||items.some(row=>!/^jlu-[a-z0-9-]{5,100}$/.test(row?.id||"")||typeof row.revision!=="string"||!row.revision)||new Set(items.map(row=>row.id)).size!==items.length)throw new Error("Índice público JLU inválido");
  // Validate actual published records anonymously, not only the existence of the list.
  // Bounded sampling avoids fetching hundreds of illustrated sheets on every checkpoint.
  const sample=items.slice().sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0)).slice(0,5);
  for(let offset=0;offset<sample.length;offset+=2){
    await Promise.all(sample.slice(offset,offset+2).map(async row=>{
      const r=await boundedFetch(root+"api/jlu-sheets?id="+encodeURIComponent(row.id),{headers:{"cache-control":"no-cache"}});
      if(!r.ok)throw new Error("Ficha JLU pública indisponível: HTTP "+r.status);
      const record=await r.json();
      if(record?.sheet?.id!==row.id||record.revision!==row.revision||!record.sheet.fields||!String(r.headers.get("cache-control")||"").includes("no-store"))throw new Error("Revisão pública JLU não confirmada");
    }));
  }
  console.log("✓ Biblioteca JLU: "+items.length+" fichas listadas; "+sample.length+" revisões abertas sem autenticação");
  // A bare HTTP request is not equivalent to a browser on an alternate alias.
  // Test the real Origin header on the canonical production backend.
  if(new URL(root).hostname==="terra-omega-rpg.vercel.app"){
    for(const origin of ["https://terra-z.vercel.app","https://nierusen34.github.io"]){
      const headers={origin,"cache-control":"no-cache"};
      const list=await boundedFetch(root+"api/jlu-sheets?smoke="+Date.now(),{headers});
      if(!list.ok||list.headers.get("access-control-allow-origin")!==origin)throw new Error("Biblioteca bloqueada para "+origin+" (HTTP "+list.status+")");
      const actual=(await list.json()).items;
      if(!Array.isArray(actual)||actual.length!==items.length||items.some(row=>!actual.some(x=>x.id===row.id&&x.revision===row.revision)))throw new Error("Biblioteca divergente para "+origin);
      if(sample.length){
        const row=sample[0],record=await boundedFetch(root+"api/jlu-sheets?id="+encodeURIComponent(row.id),{headers});
        if(!record.ok||record.headers.get("access-control-allow-origin")!==origin||(await record.json()).revision!==row.revision)throw new Error("Ficha oficial bloqueada para "+origin);
      }
      const deniedWrite=await boundedFetch(root+"api/jlu-sheets",{method:"POST",headers:{origin,"content-type":"application/json"},body:"{}"});
      if(deniedWrite.status!==401)throw new Error("A origem oficial não pode substituir autenticação de editor: "+origin);
    }
    const outsider=await boundedFetch(root+"api/jlu-sheets",{headers:{origin:"https://terra-z.vercel.app.example.invalid"}});
    if(outsider.status!==403||outsider.headers.has("access-control-allow-origin"))throw new Error("Origem não autorizada não foi bloqueada");
    console.log("✓ CORS: domínio antigo e GitHub Pages listam e abrem fichas; edição anônima e origem não autorizada bloqueadas");
  }
  const denied=await boundedFetch(root+"api/jlu-sheets",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
  if(denied.status!==401)throw new Error("Publicação anônima JLU não retornou 401");
  // Read-only anonymous probes: never submit data or print private response bodies.
  for(const path of ["api/master","api/master?action=template","api/publish","api/session"]){
    for(const authorization of [null,"Bearer invalid.token"]){
      const headers={"cache-control":"no-cache"};if(authorization)headers.authorization=authorization;
      const r=await boundedFetch(root+path,{headers,redirect:"manual"});
      if(r.status!==401)throw new Error("Acesso anônimo não rejeitado: "+path+" HTTP "+r.status);
      if(!String(r.headers.get("cache-control")||"").includes("no-store"))throw new Error("Resposta privada sem no-store: "+path);
    }
  }
  console.log("✓ 10 verificações de acesso anônimo a rotas privadas aprovadas");
  const portrait=root+"api/media?path="+encodeURIComponent("images/characters/riot.jpg")+"&v="+Date.now();
  const [full,thumb]=await Promise.all([boundedFetch(portrait),boundedFetch(portrait+"&thumb=1")]);
  if(!full.ok||!thumb.ok||!String(thumb.headers.get("content-type")||"").startsWith("image/"))throw new Error("Retrato ou miniatura indisponível");
  const fullBytes=(await full.arrayBuffer()).byteLength,thumbBytes=(await thumb.arrayBuffer()).byteLength;
  if(!thumbBytes||thumbBytes>fullBytes)throw new Error("Miniatura inválida ou maior que o original");
  console.log("✓ Retrato Riot: original "+fullBytes+" bytes, navegação "+thumbBytes+" bytes"+(thumbBytes===fullBytes?" (fallback)":""));
  return body;
}

async function attempt(){
  // Check the expected live revision before re-downloading static assets on every retry.
  if(apiMode) await apiSmoke();
  await staticSmoke();
}

let lastError=null;
do{
  try{
    await attempt();
    console.log("✓ Smoke test aprovado:",base);
    if(expectedSha) console.log("✓ Commit esperado ativo:",expectedSha.slice(0,12));
    process.exit(0);
  }catch(error){
    lastError=error;
    if(Date.now()>=deadline) break;
    console.log("Aguardando deploy:",error.message);
    await new Promise(resolve=>setTimeout(resolve,10000));
  }
}while(Date.now()<=deadline);

console.error("✗ Smoke test reprovado:",lastError?lastError.message:"erro desconhecido");
process.exit(1);
