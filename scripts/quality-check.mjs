import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";

const root=process.cwd();
const failures=[];
const warnings=[];
const passes=[];

function rel(file){ return path.relative(root,file).replaceAll("\\","/"); }
function pass(message){ passes.push(message); console.log("✓",message); }
function warn(message){ warnings.push(message); console.warn("⚠",message); }
function fail(message){ failures.push(message); console.error("✗",message); }
function exists(relative){ return fs.existsSync(path.join(root,relative)); }
function read(relative){ return fs.readFileSync(path.join(root,relative),"utf8"); }

function walk(dir,filter){
  const base=path.join(root,dir);
  if(!fs.existsSync(base)) return [];
  const out=[];
  for(const entry of fs.readdirSync(base,{withFileTypes:true})){
    const full=path.join(base,entry.name);
    if(entry.isDirectory()) out.push(...walk(rel(full),filter));
    else if(!filter || filter(full)) out.push(full);
  }
  return out;
}

function checkSyntax(){
  const files=[
    path.join(root,"config.js"),
    path.join(root,"terra-omega.js"),
    ...walk("js",file=>file.endsWith(".js")),
    ...walk("data",file=>file.endsWith(".js")),
    ...walk("api",file=>file.endsWith(".js"))
  ].filter(fs.existsSync);

  let broken=0;
  for(const file of files){
    const result=spawnSync(process.execPath,["--check",file],{encoding:"utf8"});
    if(result.status!==0){
      broken++;
      fail("JavaScript inválido em "+rel(file)+": "+String(result.stderr||result.stdout).trim());
    }
  }
  if(!broken) pass("Sintaxe JavaScript válida em "+files.length+" arquivos");
}

function loadTerraData(){
  const sandbox={window:{TerraOmegaData:{}}};
  sandbox.window.window=sandbox.window;
  vm.createContext(sandbox);

  const ordered=[
    "data/characters.js",
    "data/character-overrides.js",
    "data/character-meta.js",
    "data/character-media.js",
    "data/media-library.js",
    "data/relations.js",
    "data/graph-overrides.js",
    "data/locations.js",
    "data/events.js",
    "data/timeline.js",
    "data/cities.js",
    "data/teams.js",
    "data/organizations.js",
    "data/sessions.js",
    "data/visibility.js",
    "data/content-overrides.js"
  ];

  for(const file of ordered){
    if(!exists(file)) continue;
    try{
      vm.runInContext(read(file),sandbox,{filename:file,timeout:2000});
    }catch(error){
      fail("Não foi possível carregar "+file+": "+error.message);
    }
  }
  return sandbox.window.TerraOmegaData || {};
}

function checkIndexAssets(){
  const html=read("index.html");
  const refs=[];

  for(const match of html.matchAll(/<(?:script|link)\b[^>]+(?:src|href)="([^"]+)"/gi)){
    const value=match[1];
    if(!value || /^(?:https?:|data:|#)/i.test(value)) continue;
    const clean=value.split(/[?#]/)[0].replace(/^\.?\//,"");
    if(clean) refs.push(clean);
  }

  const missing=[...new Set(refs)].filter(file=>!exists(file));
  if(missing.length) fail("index.html referencia arquivos inexistentes: "+missing.join(", "));
  else pass("Todos os "+new Set(refs).size+" assets locais referenciados pelo index existem");

  const ids={};
  for(const match of html.matchAll(/\sid="([^"]+)"/g)){
    ids[match[1]]=(ids[match[1]]||0)+1;
  }
  const duplicated=Object.entries(ids).filter(([,count])=>count>1);
  if(duplicated.length) fail("IDs HTML duplicados: "+duplicated.map(([id,count])=>id+" ("+count+")").join(", "));
  else pass("IDs HTML estáticos são únicos");

  const adminLoader=read("js/admin-loader.js");
  if(!html.includes('src="js/admin-loader.js"')) fail("Carregador administrativo não está conectado ao index.html");
  if(!adminLoader.includes('"js/integrity-checker.js"')) fail("Verificador de integridade não está registrado no lazy loader");
  else pass("Ferramentas administrativas usam carregamento sob demanda");

  const directlyLoadedAdmin=[
    "js/admin-panel.js","js/editor.js","js/private-content.js","js/master-workspace.js",
    "js/publishing.js","js/master-migration.js","js/media-manager.js","js/media-library.js",
    "js/portrait-browser.js","js/character-editor.js","js/organization-editor.js","js/taxonomy-manager.js",
    "js/session-editor.js","js/timeline-editor.js","js/integrity-checker.js",
    "js/history-manager.js","js/visibility-manager.js"
  ].filter(src=>html.includes('src="'+src+'"'));
  if(directlyLoadedAdmin.length) fail("Módulos administrativos ainda carregados no boot: "+directlyLoadedAdmin.join(", "));
  else pass("Módulos administrativos foram removidos do carregamento inicial");
}

function checkPerformanceBudget(){
  const html=read("index.html");
  const scripts=[...html.matchAll(/<script\s+src="([^"]+)"/g)].map(match=>match[1]);
  const localScripts=scripts.filter(src=>!/^https?:/i.test(src));

  if(localScripts.length>40){
    fail("Boot público excedeu o orçamento de scripts: "+localScripts.length+" > 40");
  }else{
    pass("Boot público dentro do orçamento: "+localScripts.length+"/40 scripts");
  }

  const heavyPngs=[
    ...walk("images/city",file=>file.toLowerCase().endsWith(".png")&&fs.statSync(file).size>1_000_000),
    ...walk("images/districts",file=>file.toLowerCase().endsWith(".png")&&fs.statSync(file).size>1_000_000)
  ];
  if(heavyPngs.length){
    fail("Imagens PNG pesadas voltaram ao acervo: "+heavyPngs.map(rel).join(", "));
  }else{
    pass("Cidade/distritos não possuem PNG > 1 MB");
  }

  const imageFiles=walk("images",file=>/\.(?:png|jpe?g|webp|gif)$/i.test(file));
  const imageBytes=imageFiles.reduce((total,file)=>total+fs.statSync(file).size,0);
  const imageMb=imageBytes/1024/1024;
  if(imageMb>20) warn("Acervo de imagens acima de 20 MB: "+imageMb.toFixed(2)+" MB");
  else pass("Acervo visual otimizado: "+imageMb.toFixed(2)+" MB");

  const qualityWorkflow=read(".github/workflows/quality-gate.yml");
  const devSmoke=read(".github/workflows/dev-smoke.yml");
  const browserWorkflow=read(".github/workflows/browser-visual.yml");
  const playwrightConfig=read("playwright.config.mjs");
  const browserTests=read("tests/browser/visual-smoke.spec.mjs");
  if(!qualityWorkflow.includes("- dev")) fail("Quality Gate não monitora o branch dev.");
  if(!/branches:\s*[\s\S]*- dev/.test(devSmoke)) fail("Dev smoke não monitora o branch dev.");
  if(!exists("docs/IMAGE_OPTIMIZATION.md")) fail("Relatório de otimização de imagens ausente.");
  if(!exists("docs/BROWSER_TESTING.md")) fail("Documentação de testes de navegador ausente.");

  if(!browserWorkflow.includes("pull_request:") || !browserWorkflow.includes("- main")){
    fail("Workflow de navegador não está protegido pelo fluxo PR → main.");
  }
  if(!browserWorkflow.includes("retention-days: 1")){
    fail("Artifacts visuais devem ter retenção de 1 dia.");
  }
  if(!browserWorkflow.includes("if: failure()")){
    fail("Screenshots de navegador só podem ser enviados em caso de falha.");
  }
  if(!playwrightConfig.includes('screenshot:"only-on-failure"')){
    fail("Playwright deve capturar screenshots somente em falhas.");
  }
  if(!playwrightConfig.includes('video:"off"') || !playwrightConfig.includes('trace:"off"')){
    fail("Vídeo/trace do Playwright devem permanecer desligados por padrão.");
  }
  if(!browserTests.includes('[data-node-id="armek"]') ||
     !browserTests.includes("script[data-admin-module]")){
    fail("Browser smoke não cobre mídia independente do grafo e lazy loading administrativo.");
  }
  pass("Playwright configurado sem acervo permanente de screenshots");
}

function checkCanonRegressionGuards(){
  const overrides=read("data/content-overrides.js");
  const editor=read("js/editor.js");

  const stale=[
    ['Aparência 20 (cron. 5)','idade aparente antiga do R10T'],
    ['Prefeita: Reyes.','nome antigo/incompleto da prefeita'],
    ['Rumba Room','nome antigo do Rumba & Samba Room'],
    ['Alden Mitchel','grafia antiga de Alden Mitchell'],
    ['Gardenzio','grafia antiga de George Gandenzio Toombs'],
    ['Smallvile','grafia incorreta de Smallville']
  ];

  for(const [needle,label] of stale){
    if(overrides.includes(needle)) fail("Regressão canônica em content-overrides.js: "+label+" ("+needle+")");
  }

  const html=read("index.html");
  const staticIds=new Set([...html.matchAll(/data-edit-id="([^"]+)"/g)].map(match=>match[1]));
  const runtimeText=walk("data",file=>file.endsWith(".js")).map(file=>fs.readFileSync(file,"utf8")).join("\n");
  const runtimeIds=new Set([...runtimeText.matchAll(/["']id["']\s*:\s*["'](tz-\d{4})["']/g)].map(match=>match[1]));
  const overrideIds=[...overrides.matchAll(/"(tz-\d{4})"\s*:/g)].map(match=>match[1]);
  const orphan=overrideIds.filter(id=>!staticIds.has(id)&&!runtimeIds.has(id));
  if(orphan.length) fail("content-overrides.js possui IDs sem destino ativo: "+orphan.join(", "));
  else pass("Overrides textuais apontam apenas para campos editáveis ativos");

  if(!editor.includes("EDITS_DRAFT_FORMAT") ||
     !editor.includes("writePendingDraft") ||
     !editor.includes("publishedBaseline[id] !== base[id]") ||
     !editor.includes("EDITS_LEGACY_BACKUP_KEY")){
    fail("Editor não possui proteção contra rascunho local obsoleto.");
  }else{
    pass("Editor protege conteúdo publicado contra rascunhos locais obsoletos");
  }
}

function checkCharacterData(data){
  const overrides=data.characterOverrides || {};
  const taxonomy=data.characterTaxonomy || {};
  const meta=taxonomy.characters || {};
  const media=data.characterMedia || {};
  const names=Object.keys(overrides).filter(name=>!overrides[name] || overrides[name].deleted!==true);
  const nameSet=new Set(names);

  if(!names.length){
    fail("Nenhum personagem público encontrado em character-overrides.js");
    return;
  }
  pass(names.length+" personagens públicos carregados");

  const normalized={};
  for(const name of names){
    const key=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"");
    if(normalized[key]) fail("Personagens com identificador equivalente: "+normalized[key]+" / "+name);
    else normalized[key]=name;

    if(!meta[name]) fail("Personagem sem taxonomia: "+name);
    if(!media[name]) fail("Personagem sem registro de mídia: "+name);

    const characterMeta=meta[name] || {};
    const visibility=String(characterMeta.visibility || "public");
    if(!["public","spoiler"].includes(visibility)){
      fail("Personagem Mestre/privado vazou para a taxonomia pública: "+name+" ("+visibility+")");
    }

    const row=overrides[name] || {};
    if(!Array.isArray(row.sections) || !row.sections.length) warn("Ficha sem seções: "+name);
    for(const section of Array.isArray(row.sections)?row.sections:[]){
      const level=String(section&&section.visibility||"public");
      if(level==="master"||level==="private"){
        fail("Seção Mestre vazou para character-overrides.js: "+name+" / "+String(section&&section.title||"sem título"));
      }
      if(!["public","spoiler","rumor","restricted"].includes(level)){
        fail("Visibilidade de seção inválida em "+name+": "+level);
      }
    }
  }

  for(const name of Object.keys(meta)){
    if(!nameSet.has(name)) warn("Taxonomia órfã: "+name);
  }
  for(const name of Object.keys(media)){
    if(!nameSet.has(name)) warn("Mídia órfã: "+name);
  }

  const nuclei=new Set((taxonomy.nuclei || []).map(row=>row&&row.id).filter(Boolean));
  const types=new Set((taxonomy.types || []).map(row=>row&&row.id).filter(Boolean));
  const statuses=new Set((taxonomy.statuses || []).map(row=>row&&row.id).filter(Boolean));

  const duplicateIds=(rows,label)=>{
    const seen=new Set();
    for(const row of rows || []){
      if(!row || !row.id){ fail("Definição sem ID em "+label); continue; }
      if(seen.has(row.id)) fail("ID duplicado em "+label+": "+row.id);
      seen.add(row.id);
    }
  };
  duplicateIds(taxonomy.nuclei,"núcleos");
  duplicateIds(taxonomy.types,"tipos");
  duplicateIds(taxonomy.statuses,"status");

  for(const [name,row] of Object.entries(meta)){
    for(const id of Array.isArray(row.nuclei)?row.nuclei:[]){
      if(!nuclei.has(id)) fail(name+" referencia núcleo inexistente: "+id);
    }
    if(row.type && !types.has(row.type)) fail(name+" referencia tipo inexistente: "+row.type);
    if(row.status && !statuses.has(row.status)) fail(name+" referencia status inexistente: "+row.status);
  }

  for(const [name,row] of Object.entries(media)){
    const src=String(row&&row.src||"");
    if(src && !/^(?:https?:|data:)/i.test(src) && !exists(src)){
      fail("Imagem local inexistente para "+name+": "+src);
    }
    const auto=row&&row.auto;
    if(auto&&auto.provider==="external-url"&&!/^https:\/\//i.test(String(auto.imageUrl||""))){
      fail("URL externa inválida para "+name);
    }
    if(auto&&auto.provider==="dc-fandom"&&!String(auto.wikiTitle||"").trim()){
      fail("Fonte DC sem wikiTitle para "+name);
    }

    const framing=row&&row.framing;
    if(framing!==undefined){
      if(!framing||typeof framing!=="object"||Array.isArray(framing)){
        fail("Enquadramento inválido para "+name);
      }else{
        for(const context of ["card","sheet","graph"]){
          const frame=framing[context];
          if(frame===undefined) continue;
          if(!frame||typeof frame!=="object"||Array.isArray(frame)){
            fail("Enquadramento "+context+" inválido para "+name);
            continue;
          }
          if(!["cover","contain"].includes(String(frame.fit||""))){
            fail("Modo de enquadramento inválido para "+name+" / "+context);
          }
          for(const axis of ["x","y"]){
            const value=Number(frame[axis]);
            if(!Number.isFinite(value)||value<0||value>100){
              fail("Posição "+axis+" inválida para "+name+" / "+context);
            }
          }
          const zoom=Number(frame.zoom);
          if(!Number.isFinite(zoom)||zoom<0.5||zoom>2.5){
            fail("Zoom inválido para "+name+" / "+context);
          }
        }
      }
    }
  }

  pass("Taxonomia e mídia dos personagens passaram pelas validações estruturais");
  return nameSet;
}

function checkSessions(data,characters){
  const sessions=Array.isArray(data.sessions)?data.sessions:[];
  const ids=new Set();
  for(const row of sessions){
    if(!row||typeof row!=="object"){ fail("Entrada inválida em data/sessions.js"); continue; }
    if(!row.id) fail("Sessão sem ID");
    else if(ids.has(row.id)) fail("ID de sessão duplicado: "+row.id);
    else ids.add(row.id);

    if(row.realDate&&!/^\d{4}-\d{2}-\d{2}$/.test(String(row.realDate))) warn("Data de sessão fora de YYYY-MM-DD: "+row.realDate);
    const visibility=String(row.visibility||"public");
    if(visibility==="master") fail("Sessão Mestre vazou para data/sessions.js: "+String(row.id||row.title||"sem ID"));
    if(!["public","spoiler","rumor"].includes(visibility)) fail("Visibilidade pública de sessão inválida: "+visibility);
    for(const name of Array.isArray(row.characters)?row.characters:[]){
      if(characters&&!characters.has(name)) warn("Sessão "+row.id+" referencia personagem não público: "+name);
    }
  }
  pass(sessions.length+" sessões públicas validadas");
}

const PLANNED_TIMELINE_CHARACTERS = new Set(["Misty Kilgore","Roselie Sterling"]);
const TIMELINE_MONTHS = {
  janeiro:1, fevereiro:2, marco:3, "março":3, abril:4, maio:5, junho:6,
  julho:7, agosto:8, setembro:9, outubro:10, novembro:11, dezembro:12,
  jan:1, fev:2, mar:3, abr:4, mai:5, jun:6, jul:7, ago:8, set:9, out:10, nov:11, dez:12
};

function expectedTimelineSortKey(label){
  const value=String(label || "").trim().toLowerCase();
  const iso=value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(iso) return Number(iso[1])*10000+Number(iso[2])*100+Number(iso[3]);

  const full=value.match(/^(\d{1,2})\s+de\s+([a-záàâãéêíóôõúç]+)\s+de\s+(\d{4})$/i);
  if(full && TIMELINE_MONTHS[full[2]]){
    return Number(full[3])*10000+TIMELINE_MONTHS[full[2]]*100+Number(full[1]);
  }

  const monthYear=value.match(/^([a-záàâãéêíóôõúç]+)\s+(?:de\s+)?(\d{4})$/i);
  if(monthYear && TIMELINE_MONTHS[monthYear[1]]){
    return Number(monthYear[2])*10000+TIMELINE_MONTHS[monthYear[1]]*100+1;
  }

  return null;
}

function checkTimeline(data,characters){
  const groups=Array.isArray(data.timeline)?data.timeline:[];
  const ids=new Set();
  const allowedCategories=new Set(["history","pre-campaign","campaign","current","future"]);
  let eventCount=0;

  if(!groups.length){
    fail("Linha do tempo canônica está vazia");
    return;
  }

  for(const group of groups){
    if(!group||!String(group.title||"").trim()) fail("Grupo da linha do tempo sem título");
    if(!Array.isArray(group&&group.items)) fail("Grupo da linha do tempo sem items: "+String(group&&group.title||"sem título"));

    for(const item of Array.isArray(group&&group.items)?group.items:[]){
      eventCount++;
      const id=String(item&&item.id||"");
      if(!id) fail("Evento da linha do tempo sem ID");
      else if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fail("ID de evento inválido: "+id);
      else if(ids.has(id)) fail("ID duplicado na linha do tempo: "+id);
      else ids.add(id);

      const category=String(item&&item.category||"");
      if(!allowedCategories.has(category)) fail("Categoria inválida na linha do tempo: "+id+" / "+category);
      if(!Number.isFinite(Number(item&&item.sortKey))) fail("sortKey inválido na linha do tempo: "+id);
      if(!String(item&&item.year||"").trim()) fail("Evento sem rótulo temporal: "+id);
      const expectedSortKey=expectedTimelineSortKey(item&&item.year);
      if(expectedSortKey!==null && Number(item&&item.sortKey)!==expectedSortKey){
        fail("sortKey não corresponde à data explícita na linha do tempo: "+id+" / esperado "+expectedSortKey);
      }
      if(!String(item&&item.text||"").trim()) fail("Evento sem descrição: "+id);

      if(item.edit){
        if(!item.edit.year||!item.edit.year.id||!item.edit.text||!item.edit.text.id){
          fail("Metadados de edição incompletos no evento: "+id);
        }
      }

      const timelineVisibility=String(item&&item.visibility||"public");
      if(timelineVisibility==="master"||timelineVisibility==="private"){
        fail("Evento Mestre vazou para data/timeline.js: "+id);
      }
      if(!["public","spoiler","rumor"].includes(timelineVisibility)){
        fail("Visibilidade pública inválida na linha do tempo: "+id+" / "+timelineVisibility);
      }

      for(const name of Array.isArray(item&&item.characters)?item.characters:[]){
        if(characters&&!characters.has(name) && !PLANNED_TIMELINE_CHARACTERS.has(name)){
          warn("Linha do tempo "+id+" referencia personagem não público: "+name);
        }
      }
    }
  }

  const html=read("index.html");
  const router=read("js/router.js");
  if(!html.includes('src="js/timeline-manager.js"')) fail("Gerenciador da linha do tempo não está carregado no index.html");
  const adminLoader=read("js/admin-loader.js");
  if(!adminLoader.includes('"js/timeline-editor.js"')) fail("Editor estruturado da linha do tempo não está registrado no lazy loader");
  if(!router.includes("timeline-event")||!router.includes("timelineEventRoute")) fail("Roteador não oferece deep links para eventos da linha do tempo");
  if(!exists("docs/TIMELINE.md")) fail("docs/TIMELINE.md ausente");

  const publishApi=read("api/publish.js");
  const masterApi=read("api/master.js");
  const privateRuntime=read("js/private-content.js");
  if(!publishApi.includes('body.action === "timeline-event-upsert"') ||
     !publishApi.includes('body.action === "timeline-event-delete"')){
    fail("API de publicação não oferece CRUD estruturado de eventos da linha do tempo");
  }
  if(!publishApi.includes('"data/timeline.js"')){
    fail("data/timeline.js precisa fazer parte do conteúdo restaurável");
  }
  if(!masterApi.includes("timelineEvents:normalizeTimelineEvents") ||
     !privateRuntime.includes("timelineEvents:[]")){
    fail("Eventos Mestre da linha do tempo não estão integrados ao cofre privado");
  }

  pass(eventCount+" eventos canônicos da linha do tempo validados");
}


function checkComics(){
  if(!exists("data/comics.json")){
    fail("Catálogo de quadrinhos ausente: data/comics.json");
    return;
  }

  let catalog;
  try{
    catalog=JSON.parse(read("data/comics.json"));
  }catch(error){
    fail("data/comics.json inválido: "+error.message);
    return;
  }

  if(Number(catalog.version||0)<4) fail("Catálogo de quadrinhos precisa usar schema v4 com suporte a capa final.");
  const series=Array.isArray(catalog.series)?catalog.series:[];
  const ids=new Set();
  const allowedStatus=new Set(["published","draft"]);
  let pageCount=0;
  let thumbCount=0;

  for(const edition of series){
    const id=String(edition&&edition.id||"").trim();
    if(!id){fail("Edição de quadrinhos sem ID.");continue;}
    if(ids.has(id)) fail("ID de edição de quadrinhos duplicado: "+id);
    ids.add(id);
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fail("ID de quadrinho inválido: "+id);
    if(!String(edition.title||"").trim()) fail("Edição sem título: "+id);
    if(!String(edition.collection||"").trim()) fail("Edição sem coleção: "+id);
    if(!allowedStatus.has(String(edition.status||"published"))) fail("Status inválido em quadrinho: "+id);
    if(edition.publicationDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(edition.publicationDate))){
      fail("Data editorial inválida em quadrinho: "+id);
    }
    if(edition.subtitle && edition.arc && String(edition.subtitle).trim()===String(edition.arc).trim()){
      warn("Subtítulo repete o arco na edição "+id+"; prefira deixar o subtítulo vazio ou usar informação distinta.");
    }

    if(edition.cover){
      const cover=String(edition.cover);
      if(!/^images\/comics\/[a-z0-9._/-]+\.webp$/i.test(cover)) fail("Capa de quadrinho inválida: "+id+" / "+cover);
      else if(!exists(cover)) fail("Arquivo de capa inexistente: "+cover);
    }

    if(edition.endCover){
      const endCover=String(edition.endCover);
      if(!/^images\/comics\/[a-z0-9._/-]+\.webp$/i.test(endCover)) fail("Capa final de quadrinho inválida: "+id+" / "+endCover);
      else if(!exists(endCover)) fail("Arquivo de capa final inexistente: "+endCover);
      if((edition.pages||[]).some(page=>page&&page.src===endCover)) fail("Capa final não pode permanecer registrada também como página: "+id);
    }

    const pages=Array.isArray(edition.pages)?edition.pages:[];
    const pagePaths=new Set();
    pages.forEach((page,index)=>{
      pageCount++;
      const src=String(page&&page.src||"");
      if(!/^images\/comics\/[a-z0-9._/-]+\.(?:png|jpe?g|webp)$/i.test(src)){
        fail("Página de quadrinho com caminho inválido: "+id+" / "+src);
      }else if(!exists(src)){
        fail("Arquivo de página inexistente: "+src);
      }
      if(pagePaths.has(src)) fail("Página duplicada na edição "+id+": "+src);
      pagePaths.add(src);
      if(Number(page.order)!==index+1) fail("Ordem inconsistente na edição "+id+" na página "+(index+1));

      if(page.thumb){
        thumbCount++;
        const thumb=String(page.thumb);
        if(!/^images\/comics\/[a-z0-9._/-]+-thumb\.webp$/i.test(thumb)){
          fail("Miniatura inválida em "+id+": "+thumb);
        }else if(!exists(thumb)){
          fail("Arquivo de miniatura inexistente: "+thumb);
        }else if(fs.statSync(path.join(root,thumb)).size>600*1024){
          fail("Miniatura de quadrinho acima de 600 KB: "+thumb);
        }
      }
    });
  }

  const reader=read("js/comic-reader.js");
  const manager=read("js/comic-manager.js");
  const api=read("api/media.js");
  if(!manager.includes("comicManagerUploadEndCover") ||
     !manager.includes("comicManagerRemoveEndCover") ||
     !manager.includes("promotePageToCover") ||
     !api.includes("comicEndCoverPath") ||
     !api.includes("comic-end-cover-delete")){
    fail("Editor/API de quadrinhos está sem controles completos de capa inicial/final.");
  }
  const router=read("js/router.js");
  const comicCss=read("css/comic-reader.css");
  const html=read("index.html");

  for(const feature of ["single","spread","continuous"]){
    if(!reader.includes('"'+feature+'"')) fail("Leitor não registra modo de visualização: "+feature);
  }
  if(!reader.includes("terraOmega_comic_progress_v3") ||
     !reader.includes("comic-reading-mode") ||
     !reader.includes("IntersectionObserver") ||
     !reader.includes("touchstart")){
    fail("Leitor de quadrinhos v3 está sem progresso, leitura imersiva, lazy-load ou gestos.");
  }
  if(!reader.includes("comicLibrarySearch") ||
     !reader.includes("trapFocus") ||
     !reader.includes("currentComicRoute") ||
     !reader.includes("root.scrollTo({left:")){
    fail("Etapa 3 do leitor está sem busca da biblioteca, foco acessível, deep-link ou filmstrip horizontal.");
  }
  if(!html.includes("js/navigation.js?v=20261120-reader-v4k") ||
     !read("js/navigation.js").includes("COMIC_ASSET_VERSION=\"20261120-reader-v4k\"") ||
     !html.includes("Leitor 20261120-reader-v4k")){
    fail("Leitor de quadrinhos está sem cache bust explícito ou identificação de build.");
  }
  if(!reader.includes('viewMode==="spread"&&(fitMode==="actual"||fitMode==="custom")') ||
     !reader.includes('button.disabled=viewMode==="spread"')){
    fail("Modo Livro não protege o enquadramento contra 1:1/zoom manual.");
  }
  if(!reader.includes("ready:load") ||
     !router.includes("reader.ready?reader.ready():Promise.resolve()")){
    fail("Deep-link de quadrinhos não aguarda o catálogo do leitor antes de validar a edição.");
  }
  const navigation=read("js/navigation.js");
  const serviceWorker=read("sw.js");
  if(!serviceWorker.includes("comicImageCacheFirst") ||
     serviceWorker.includes("comicImageNetworkFirst") ||
     serviceWorker.includes('cache:"no-store"')){
    fail("PWA de quadrinhos está sem cache-first ou ainda força no-store nas imagens.");
  }
  if(!reader.includes("animateSpreadTurn") ||
     !reader.includes("PAGE_TURN_KEY") ||
     !reader.includes("prefers-reduced-motion") ||
     !reader.includes("preloadedPageImages") ||
     !reader.includes("renderSpreadTurnUnderlay") ||
     !reader.includes("physicalEngineAvailable") ||
     !reader.includes("renderPhysicalBook") ||
     !reader.includes("hydratePhysicalAround") ||
     !reader.includes("PHYSICAL_PIXEL") ||
     reader.includes("assetRevision=Date.now()") ||
     !reader.includes("comicAssetVersion") ||
     !reader.includes("endCover") ||
     !reader.includes("isEndCover") ||
     !reader.includes("coverShiftForReaderIndex") ||
     !reader.includes("physicalIndexForReader") ||
     !reader.includes("readerIndexForPhysical") ||
     !reader.includes("window.OpenPageFlip.createBook") ||
     !reader.includes('flipDuration:620') ||
     !reader.includes('physicalBook.on("flipProgress"') ||
     !reader.includes('data-density="hard"') ||
     !reader.includes("embeddedMarginCache") ||
     !reader.includes("analyzeEmbeddedMargins") ||
     !reader.includes("compactBookMode") ||
     !reader.includes("queuedTurnDirection") ||
     !reader.includes("flushQueuedTurn") ||
     !reader.includes("function keyboardTurn") ||
     !reader.includes("function comicKeyboardContextActive") ||
     !reader.includes('route.indexOf("/capa/quadrinhos")===0') ||
     !reader.includes("physicalBook.update()") ||
     !reader.includes("function dispatchPhysicalCornerClick") ||
     !reader.includes('new PointerEvent("pointerdown"') ||
     !reader.includes('new PointerEvent("pointerup"') ||
     !reader.includes('new PointerEvent("pointerleave"') ||
     !reader.includes('keyboardStage.addEventListener("keydown",handleComicArrowKey,true)') ||
     !reader.includes('keyboardStage.addEventListener("pointerdown"') ||
     !reader.includes("function handleComicArrowKey") ||
     !comicCss.includes('.comic-reader.comic-physical-book:not(.comic-reading-mode):not(:fullscreen)[data-view-mode="spread"] .comic-reader-stage') ||
     !comicCss.includes("overflow:visible") ||
     !reader.includes("function active(){") ||
     !reader.includes("getBoundingClientRect()") ||
     !reader.includes("sectionStyle.display!==\"none\"") ||
     !reader.includes('window.addEventListener("keydown",handleComicArrowKey,true)') ||
     !reader.includes("event.stopImmediatePropagation()") ||
     !reader.includes("targetInsideReader") ||
     !reader.includes("function focusReaderStage") ||
     !reader.includes("stage.focus({preventScroll:true})") ||
     !reader.includes('physicalBook.flipNext("bottom")') ||
     !reader.includes('physicalBook.flipPrev("bottom")') ||
     !reader.includes("if(!event.repeat)keyboardTurn(direction)") ||
     !reader.includes('return viewMode==="spread"&&window.innerWidth<=700') ||
     !comicCss.includes("comic-opf-book") ||
     !comicCss.includes("comic-opf-page") ||
     !comicCss.includes("has-embedded-margin") ||
     !navigation.includes('OPEN_PAGE_FLIP_VERSION="0.7.0"') ||
     !navigation.includes("@openpageflip/core@") ||
     !navigation.includes("motor físico indisponível, usando fallback") ||
     !html.includes('id="comicPageTurnToggleBtn"')){
    fail("Modo Livro está sem motor geométrico, fallback, capa rígida, preloading ou respeito a movimento reduzido.");
  }
  if(!router.includes("kind:'comic'") ||
     !router.includes("function comicRoute") ||
     !router.includes("setComic:setComic")){
    fail("Roteador não registra deep-links de edição/página de quadrinhos.");
  }
  if(!html.includes('id="comicCollectionSelect"') ||
     !html.includes('id="comicEditionSelect"') ||
     !html.includes('id="comicReadingModeBtn"')){
    fail("Interface do leitor v3 está incompleta.");
  }
  if(html.includes('data-comic-view="pair"')){
    fail("Modo redundante “Lado a lado” voltou à interface pública.");
  }
  if(!manager.includes("comicManagerUploadCover") ||
     !manager.includes("thumbnailBase64") ||
     !manager.includes("comicManagerGenerateThumbs") ||
     !manager.includes("comicManagerPublicationDate") ||
     !manager.includes("trapFocus") ||
     !manager.includes("comicManagerQuickAddPages") ||
     !manager.includes("comicManagerRenameStory") ||
     !manager.includes("openPagePicker") ||
     !manager.includes("comicManagerCoverStatus") ||
     !manager.includes("rawRepoPreviewUrl") ||
     !manager.includes("coverPreviewOverride")){
    fail("Editor de Quadrinhos não oferece gestão simples, preview seguro de capas, datas e acessibilidade esperadas.");
  }
  const globalCss=read("terra-omega.css");
  
  if(globalCss.includes("CAPA · QUADRINHOS") || globalCss.includes("QUADRINHOS 2.0")){
    fail("CSS legado de quadrinhos ainda está misturado ao terra-omega.css.");
  }
  if(comicCss.length<12000 || !comicCss.includes("comic-reader")){
    fail("Stylesheet isolado de quadrinhos parece incompleto.");
  }
  for(const action of ["comic-save","comic-page-upload","comic-page-thumbnail","comic-cover-upload","comic-end-cover-upload","comic-page-promote-cover","comic-delete"]){
    if(!api.includes('action === "'+action+'"')) fail("API de quadrinhos sem ação: "+action);
  }

  pass(series.length+" edição(ões), "+pageCount+" páginas e "+thumbCount+" miniaturas de quadrinhos validadas");
}

function checkMediaLibrary(data){
  const library=data.mediaLibrary || {};
  const assets=Array.isArray(library.assets) ? library.assets : [];
  const ids=new Set();
  const categories=new Set(["portrait","graph","map","editorial","team","other"]);

  if(Number(library.version||1)!==1) fail("Versão inválida da Biblioteca de Mídia.");

  for(const asset of assets){
    const id=String(asset&&asset.id||"");
    if(!id){ fail("Ativo da Biblioteca sem ID."); continue; }
    if(ids.has(id)) fail("ID duplicado na Biblioteca de Mídia: "+id);
    ids.add(id);

    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fail("ID inválido na Biblioteca de Mídia: "+id);
    if(!String(asset.label||"").trim()) fail("Ativo sem nome na Biblioteca: "+id);
    if(!categories.has(String(asset.category||"other"))) fail("Categoria inválida no ativo: "+id);

    const source=String(asset.source||"local");
    const src=String(asset.src||"");
    if(source==="external"){
      if(!/^https:\/\//i.test(src)) fail("URL externa inválida no ativo: "+id);
    }else if(source==="local"){
      if(src&&!/^images\/library\/[a-z0-9._-]+\.(png|jpe?g|webp)$/i.test(src)){
        fail("Caminho local inválido no ativo: "+id+" / "+src);
      }
      if(src&&!exists(src)) fail("Arquivo da Biblioteca inexistente: "+src);
    }else if(source==="project"){
      if(!asset.readOnly) fail("Ativo estrutural precisa ser readOnly: "+id);
      if(!/^images\/[a-z0-9_./-]+\.(png|jpe?g|webp)$/i.test(src)){
        fail("Caminho de ativo estrutural inválido: "+id+" / "+src);
      }
      if(src&&!exists(src)) fail("Ativo estrutural inexistente: "+src);
    }else{
      fail("Fonte inválida no ativo da Biblioteca: "+id+" / "+source);
    }

    const frame=asset.framing || {};
    if(frame.fit!==undefined&&!["cover","contain"].includes(String(frame.fit))){
      fail("Modo de enquadramento inválido no ativo: "+id);
    }
    for(const axis of ["x","y"]){
      if(frame[axis]!==undefined){
        const value=Number(frame[axis]);
        if(!Number.isFinite(value)||value<0||value>100) fail("Posição "+axis+" inválida no ativo: "+id);
      }
    }
    if(frame.zoom!==undefined){
      const zoom=Number(frame.zoom);
      if(!Number.isFinite(zoom)||zoom<0.5||zoom>2.5) fail("Zoom inválido no ativo: "+id);
    }
  }

  pass(assets.length+" ativos reutilizáveis da Biblioteca de Mídia validados");
  return ids;
}

function checkGraph(data){
  const graph=data.graphOverride&&Array.isArray(data.graphOverride.nodes)?data.graphOverride:data.defaultGraph;
  if(!graph){ warn("Nenhum grafo encontrado"); return; }

  const nuclei=Array.isArray(graph.nuclei)?graph.nuclei:[];
  const nodes=Array.isArray(graph.nodes)?graph.nodes:[];
  const edges=Array.isArray(graph.edges)?graph.edges:[];
  const nucleusIds=new Set();
  const nucleusLabels=new Set();
  for(const nucleus of nuclei){
    const id=String(nucleus&&nucleus.id||"").trim();
    const label=String(nucleus&&nucleus.label||"").trim();
    if(!id||!label) fail("Núcleo do grafo sem ID ou nome");
    if(nucleusIds.has(id)) fail("ID de núcleo duplicado no grafo: "+id);
    if(nucleusLabels.has(label.toLocaleLowerCase("pt-BR"))) fail("Nome de núcleo duplicado no grafo: "+label);
    nucleusIds.add(id);
    nucleusLabels.add(label.toLocaleLowerCase("pt-BR"));
    if(nucleus&&nucleus.color&&!/^#[0-9a-f]{6}$/i.test(String(nucleus.color))){
      fail("Cor inválida no núcleo do grafo: "+id);
    }
  }
  if(!nuclei.length) fail("Grafo sem núcleos dinâmicos cadastrados");

  // Canonical graph coverage audit: report divergence without blocking a new character's registration.
  const taxonomy=data.characterTaxonomy||{};
  const canonicalNuclei=Array.isArray(taxonomy.nuclei)?taxonomy.nuclei:[];
  const missingNuclei=canonicalNuclei.filter(n=>!nucleusIds.has(n.id));
  if(missingNuclei.length) warn("Núcleos do cadastro ausentes do grafo: "+missingNuclei.length);
  else pass("Grafo contém os "+canonicalNuclei.length+" núcleos da taxonomia canônica");
  const registry=taxonomy.characters||{};
  const publicProfiles=Object.entries(data.characterOverrides||{}).filter(([name,p])=>p&&p.created&&!p.deleted&&(!registry[name]?.visibility||registry[name].visibility==="public"));
  const characterNodes=new Map(nodes.filter(n=>n.kind==="character").map(n=>[n.ref,n]));
  const uncovered=publicProfiles.filter(([name])=>!characterNodes.has(name));
  const divergent=publicProfiles.filter(([name])=>{
    const node=characterNodes.get(name);
    return node&&Array.isArray(registry[name]?.nuclei)&&JSON.stringify([...new Set(node.nuclei||[])].sort())!==JSON.stringify([...new Set(registry[name].nuclei)].sort());
  });
  if(uncovered.length) pass("Fichas sem nó explícito no snapshot (cobertura automática testada separadamente): "+uncovered.length+"/"+publicProfiles.length);
  else pass("Todas as fichas públicas estão representadas no grafo");
  if(divergent.length) warn("Nós de personagens com núcleos divergentes do cadastro: "+divergent.length);
  else pass("Núcleos dos personagens representados conferem com o cadastro");

  const ids=new Set();
  const edgeIds=new Set();
  const allowedKinds=new Set(["character","team","faction","organization","location","event","custom"]);
  const allowedRelations=new Set([
    "family","ally","tension","clone","member","enemy","mentor","romance",
    "business","investigation","origin","command","rivalry","other"
  ]);
  const allowedMediaModes=new Set(["none","character","library","url"]);
  const libraryAssets=new Set(
    (((data.mediaLibrary||{}).assets)||[]).map(asset=>String(asset&&asset.id||"")).filter(Boolean)
  );

  if(Number(graph.version||0)!==3){
    warn("Snapshot público do grafo ainda está em schema legado; runtime fará migração para v3.");
  }

  for(const node of nodes){
    if(!node||!node.id){ fail("Nó do grafo sem ID"); continue; }
    if(ids.has(node.id)) fail("ID de nó duplicado no grafo: "+node.id);
    ids.add(node.id);

    if(!String(node.label||"").trim()) fail("Nó do grafo sem nome: "+node.id);
    if(node.kind && !allowedKinds.has(node.kind)) fail("Tipo de entidade inválido no grafo: "+node.id+" / "+node.kind);
    if(!Number.isFinite(Number(node.x))||!Number.isFinite(Number(node.y))){
      fail("Coordenadas inválidas no grafo: "+node.id);
    }
    if(!Array.isArray(node.nuclei)){
      fail("Entidade sem lista de núcleos no grafo: "+node.id);
    }else{
      for(const nucleusId of node.nuclei){
        if(!nucleusIds.has(String(nucleusId))){
          fail("Entidade aponta para núcleo inexistente: "+node.id+" / "+String(nucleusId));
        }
      }
    }

    const level=String(node&&node.visibility||"public");
    if(level==="master"||level==="private") fail("Nó Mestre vazou para o grafo público: "+String(node&&node.id||"sem ID"));
    if(!["public","spoiler","rumor"].includes(level)) fail("Visibilidade pública inválida no nó: "+node.id+" / "+level);

    if(node.mediaMode!==undefined){
      const mode=String(node.mediaMode||"none");
      if(!allowedMediaModes.has(mode)) fail("Modo de mídia inválido no nó: "+node.id+" / "+mode);
      if(mode==="library"&&!libraryAssets.has(String(node.mediaId||""))){
        fail("Nó referencia ativo inexistente da Biblioteca: "+node.id+" / "+String(node.mediaId||""));
      }
      if(mode==="url"&&!/^https:\/\//i.test(String(node.mediaUrl||""))){
        fail("Nó possui URL de mídia inválida: "+node.id);
      }
      const frame=node.mediaFraming||{};
      if(frame.fit!==undefined&&!["cover","contain"].includes(String(frame.fit))){
        fail("Enquadramento de mídia inválido no nó: "+node.id);
      }
    }
  }

  for(const [index,edge] of edges.entries()){
    const edgeId=String(edge&&edge.id||("edge-"+(index+1)));
    if(edgeIds.has(edgeId)) fail("ID de relação duplicado no grafo: "+edgeId);
    edgeIds.add(edgeId);

    if(!ids.has(edge.from)||!ids.has(edge.to)){
      fail("Relação aponta para nó inexistente: "+String(edge.from)+" -> "+String(edge.to));
    }
    if(edge.from===edge.to) fail("Relação aponta para o próprio nó: "+edgeId);
    if(edge.type && !allowedRelations.has(edge.type)) fail("Tipo de relação inválido: "+edgeId+" / "+edge.type);
    if(edge.strength!==undefined && (!Number.isFinite(Number(edge.strength))||Number(edge.strength)<1||Number(edge.strength)>5)){
      fail("Intensidade inválida na relação: "+edgeId);
    }

    const level=String(edge&&edge.visibility||"public");
    if(level==="master"||level==="private") fail("Relação Mestre vazou para o grafo público: "+String(edge.from)+" -> "+String(edge.to));
    if(!["public","spoiler","rumor"].includes(level)) fail("Visibilidade pública inválida na relação: "+edgeId+" / "+level);
  }

  const graphRuntime=read("js/graph.js");
  const graphApi=read("api/graph.js");
  const graphHealthApi=read("api/health.js");
  const html=read("index.html");
  const css=read("terra-omega.css");
  const mobilePolish=read("js/mobile-polish.js");

  if(!graphRuntime.includes("Relações 2.0") && !graphRuntime.includes("supportsGraphV3")){
    fail("Runtime do Grafo 2.0 não foi identificado.");
  }
  if(!graphApi.includes("const NODE_KINDS") || !graphApi.includes("const EDGE_TYPES")){
    fail("API do grafo não valida entidades e relações do schema v3.");
  }
  if(!graphHealthApi.includes("relations_graph_v3:true") || !graphHealthApi.includes("relations_entity_editor:true")){
    fail("Backend não anuncia capacidades do Grafo 2.0.");
  }
  if(!graphHealthApi.includes("graph_nuclei_v1:true")){
    fail("Backend não anuncia suporte a núcleos dinâmicos do grafo.");
  }
  if(!graphHealthApi.includes("portrait_framing:true")){
    fail("Backend não anuncia suporte a enquadramento de retratos.");
  }
  if(!graphHealthApi.includes("media_library_v1:true") ||
     !graphHealthApi.includes("graph_independent_media:true")){
    fail("Backend não anuncia Biblioteca de Mídia e imagens independentes do grafo.");
  }
  for(const id of [
    "graphEntityFilter","graphRelationFilter","graphNucleusMobileSelect","graphNucleusMobileMode",
    "graphCanvasTitle","graphCanvasHint","graphNucleusBadge","graphInspector","graphEditorList","graphEditorDetail",
    "graphZoomOut","graphZoomRange","graphZoomLabel","graphZoomIn","graphFitBtn","graphFocusBtn",
    "graphViewResetBtn","graphInspectorToggleBtn","graphFullscreenBtn",
    "graphAutoArrangeBtn","graphUndoBtn","graphRestoreBtn",
    "characterEditorMediaFraming","characterEditorFramingContext","characterEditorFramingFit",
    "characterEditorFramingZoom","characterEditorFramingX","characterEditorFramingY",
    "characterEditorFramingPreview","characterEditorFramingSaveBtn",
    "mediaLibraryModal","mediaLibraryGrid","mediaLibraryAdd","mediaLibraryEditor",
    "mediaAssetLabel","mediaAssetSource","mediaAssetSave"
  ]){
    if(!html.includes('id="'+id+'"')) fail("Interface de Relações 2.0 ausente: "+id);
  }

  if(!graphRuntime.includes("nodeMedia") ||
     !graphRuntime.includes("mediaLibraryApi") ||
     !graphRuntime.includes("queueGraphPortrait") ||
     !graphRuntime.includes("inspectorPortrait")){
    fail("Grafo 2.0 não suporta mídia independente e retratos de personagem.");
  }
  if(!graphRuntime.includes("mediaModeOptions") ||
     !graphRuntime.includes("mediaAssetOptions") ||
     !graphRuntime.includes("graph-node-portrait-frame")){
    fail("Editor do grafo não oferece seleção e enquadramento de mídia por entidade.");
  }
  if(!graphRuntime.includes("GRAPH_SCALE_KEY") ||
     !graphRuntime.includes("setGraphScale") ||
     !graphRuntime.includes("graphViewportBox") ||
     !graphRuntime.includes("fitGraphView") ||
     !graphRuntime.includes("nodeVisualBox")){
    fail("Viewport persistente e controles de zoom do grafo não foram encontrados.");
  }
  if(!graphRuntime.includes("toggleGraphFullscreen") ||
     !graphRuntime.includes("graphFocusNodeId") ||
     !graphRuntime.includes("setupGraphPanZoom") ||
     !graphRuntime.includes("graphCanvasBounds")){
    fail("Tela cheia, foco e pan/zoom expansível do grafo estão incompletos.");
  }
  if(!graphRuntime.includes("cross-nucleus") ||
     !graphRuntime.includes("graphQuadrantForNode") ||
     !graphRuntime.includes("cubicPoint")){
    fail("Roteamento visual entre núcleos do grafo não foi identificado.");
  }
  if(!html.includes('class="graph-zoom-primary"') ||
     !html.includes('class="graph-map-actions"') ||
     !css.includes("GRAFO · COMPOSIÇÃO MOBILE COMPACTA") ||
     !graphRuntime.includes("graphCompactViewport") ||
     !mobilePolish.includes("graph-wrap-v2")){
    fail("Composição compacta mobile/PWA do grafo não foi identificada.");
  }
  if(!css.includes("GRAFO · ENQUADRAMENTO ADAPTATIVO POR NÚCLEO") ||
     !css.includes(".graph-nucleus-badge") ||
     !css.includes(".graph-nucleus-active .graph-wrap-v2")){
    fail("Apresentação visual centralizada por núcleo não foi identificada.");
  }
  if(!html.includes('data-ge-tab="layout"') ||
     !html.includes('data-ge-tab="nuclei"') ||
     !graphRuntime.includes("renderLayoutEditor") ||
     !graphRuntime.includes("setGraphNucleus") ||
     !graphRuntime.includes("setGraphNucleusMode") ||
     !graphRuntime.includes("graphViewportAspect") ||
     !graphRuntime.includes('mode==="compact"') || !graphRuntime.includes("compactScope") ||
     !graphRuntime.includes("nucleusChecklist") ||
     !graphRuntime.includes('addEventListener("pointerdown"') ||
     !graphRuntime.includes("smartArrangeGraph")){
    fail("Editor visual arrastável do grafo não está completo.");
  }
  if(!graphRuntime.includes("graphViewPositions") ||
     !graphRuntime.includes("bindGraphViewDrag") ||
     !graphRuntime.includes("resetGraphViewPositions") ||
     !graphRuntime.includes("graph-node-drag-hit")){
    fail("Reorganização local do grafo para visitantes não está completa.");
  }
  if(!html.includes('id="graphConnectBar"') ||
     !html.includes('id="graphQuickRelationModal"') ||
     !graphRuntime.includes("beginQuickPick") ||
     !graphRuntime.includes("saveQuickRelation") ||
     !graphRuntime.includes("existingQuickRelation") ||
     !graphRuntime.includes("graphConnectPreview")){
    fail("Fluxo rápido selecionar → conectar → destino do grafo está incompleto.");
  }
  if(!graphRuntime.includes("updateLayoutPositionStatus") ||
     !graphRuntime.includes("ge-layout-hit")){
    fail("Otimização touch do editor visual do grafo não foi identificada.");
  }
  if(!graphRuntime.includes("storeLayoutBackup") ||
     !graphRuntime.includes('kind:"layout"') ||
     !graphRuntime.includes("positions[node.id]")){
    fail("Backup de layout seguro do grafo não foi identificado.");
  }
  if(!exists("docs/RELATIONS.md")) fail("docs/RELATIONS.md ausente");
  if(!exists("docs/UX_POLISH.md")) fail("docs/UX_POLISH.md ausente");
  if(!exists("docs/PORTRAIT_FRAMING.md")) fail("docs/PORTRAIT_FRAMING.md ausente");

  const mediaApi=read("api/media.js");
  const mediaRuntime=read("js/character-media.js");
  const characterEditor=read("js/character-editor.js");
  if(!mediaApi.includes('requestBody.action === "configure-display"')){
    fail("API de mídia não oferece persistência estruturada do enquadramento.");
  }
  if(!mediaRuntime.includes("getFraming") || !mediaRuntime.includes("framingStyle")){
    fail("Runtime de mídia não oferece enquadramento compartilhado.");
  }
  if(!characterEditor.includes("saveMediaFraming") || !characterEditor.includes("renderFramingPreview")){
    fail("Editor de personagem não oferece prévia/salvamento do enquadramento.");
  }
  if(!html.includes('class="character-editor-jumpnav"') ||
     !characterEditor.includes("adminFoundation.createTabs") ||
     !characterEditor.includes("graph.focusCharacter")){
    fail("Atalhos contextuais do editor de personagem não estão completos.");
  }
  if(html.includes('class="admin-quick-actions"')||html.includes('<details class="admin-module"'))fail("Administração ainda contém atalhos redundantes ou módulos expansíveis");
  if(!html.includes('id="characterBulkEditBtn"')||!html.includes('id="backupImportDraft"')||!html.includes('id="backupResetDraft"')||!html.includes('id="visibilityLegacyMigrations"')||!html.includes('id="adminCheckpointDirect"'))fail("Acessos contextuais administrativos ausentes");

  const searchRuntime=read("js/search.js");
  if(!html.includes('id="dcImportPanel"') ||
     !html.includes('id="modalImportBtn"') ||
     !searchRuntime.includes("openDcImport") ||
     !searchRuntime.includes("runDcImport") ||
     !searchRuntime.includes("fetchDcImportImage")){
    fail("Integração DC Database → Terra Omega não está conectada à busca.");
  }
  if(!characterEditor.includes("importFromDc") ||
     !characterEditor.includes("action:'configure-source'") ||
     !characterEditor.includes("addToGraph")){
    fail("Criação de card a partir da DC Database não preserva retrato/handoff para o grafo.");
  }
  if(!graphRuntime.includes("importDcNode") ||
     !graphRuntime.includes("importCharacter:function") ||
     !graphRuntime.includes("mediaMode:characterName ? \"character\"")){
    fail("Importação da DC Database para o grafo está incompleta.");
  }
  if(!exists("docs/DC_IMPORT.md")) fail("docs/DC_IMPORT.md ausente");

  const mediaLibraryRuntime=read("js/media-library.js");
  if(!mediaApi.includes('requestBody.action === "library-upsert"') ||
     !mediaApi.includes('requestBody.action === "library-upload"') ||
     !mediaApi.includes('requestBody.action === "library-delete"')){
    fail("API de mídia não oferece CRUD completo da Biblioteca.");
  }
  if(!mediaLibraryRuntime.includes("graphUsage") ||
     !mediaLibraryRuntime.includes("openEditor") ||
     !mediaLibraryRuntime.includes("assetUrl")){
    fail("Runtime da Biblioteca de Mídia está incompleto.");
  }
  if(!exists("docs/MEDIA_LIBRARY.md")) fail("docs/MEDIA_LIBRARY.md ausente");

  const adminFoundation=read("js/admin-foundation.js");
  const adminLoaderRuntime=read("js/admin-loader.js");
  if(!adminFoundation.includes("createSelection") ||
     !adminFoundation.includes("filterRows")){
    fail("Infraestrutura compartilhada para etapas 11–13 está incompleta.");
  }
  if(!adminLoaderRuntime.includes('"js/admin-foundation.js"')){
    fail("Infraestrutura administrativa não está registrada no lazy loader.");
  }

  pass(nodes.length+" nós e "+edges.length+" relações do Grafo 2.0 validados");

  const visibilityRuntime=read("js/visibility.js");
  if(!/var\s+mode\s*=\s*['"]safe['"]/.test(visibilityRuntime)){
    fail("Visibilidade deve iniciar em Modo Jogador (safe) por padrão.");
  }
  if(/localStorage\.setItem\([^\n]*spoiler_mode/.test(visibilityRuntime)){
    fail("Preferência de exibir spoilers não deve persistir entre recarregamentos.");
  }
  pass("Modo Jogador é o padrão seguro de inicialização");

  const publishApi=read("api/publish.js");
  const githubLib=read("api/_lib/github.js");
  if(!publishApi.includes('body.action === "restore-content"')){
    fail("API de publicação não oferece restauração segura de conteúdo.");
  }
  if(!publishApi.includes('body.action === "deploy-checkpoint"')){
    fail("API de publicação não oferece checkpoint controlado de deploy.");
  }
  if(!githubLib.includes("restoreContentSnapshot") || !githubLib.includes("createCheckpointCommit")){
    fail("Biblioteca GitHub não contém infraestrutura de histórico/restauração.");
  }

  const restoreScopeMatch=publishApi.match(
    /const RESTORABLE_CONTENT_PATHS = \[([\s\S]*?)\];\s*const RESTORABLE_CONTENT_PREFIXES = \[([\s\S]*?)\];/
  );
  if(!restoreScopeMatch){
    fail("Escopo de restauração não foi encontrado na API de publicação.");
  }else{
    const restoreScope=restoreScopeMatch[1]+"\n"+restoreScopeMatch[2];
    if(/["'](?:api\/|js\/|index\.html|terra-omega\.css)/.test(restoreScope)){
      fail("Escopo de restauração de conteúdo não pode incluir código da aplicação.");
    }
  }
  if(!publishApi.includes('"data/media-library.js"') || !publishApi.includes('"images/library/"')){
    fail("Biblioteca de Mídia não está incluída no histórico/restauração.");
  }
  pass("Histórico/restauração e deploy inteligente usam APIs existentes sem restaurar código");

  const healthApi=read("api/health.js");
  const deployWorkflow=read(".github/workflows/vercel-deploy-hook.yml");
  const vercelConfig=JSON.parse(read("vercel.json"));

  if(!healthApi.includes('deployment_strategy:"github-actions-deploy-hook"') ||
     !healthApi.includes('vercel_connector_required:false')){
    fail("A política operacional deve declarar GitHub Actions/Deploy Hook como caminho oficial e Vercel Connector como opcional.");
  }
  if(!/name:\s*Vercel production checkpoint/.test(deployWorkflow) ||
     !deployWorkflow.includes("VERCEL_DEPLOY_HOOK_URL")){
    fail("Workflow oficial de produção via Deploy Hook não está configurado.");
  }
  if(!healthApi.includes('workflowRunStatus(sha,"Vercel production checkpoint")')){
    fail("api/health.js não acompanha o workflow oficial de produção.");
  }
  const rewrites=Array.isArray(vercelConfig.rewrites) ? vercelConfig.rewrites : [];
  for(const source of ["/api/status","/api/master-template","/api/master-finalize","/api/private-sessions"]){
    if(!rewrites.some(row=>row&&row.source===source)){
      fail("Rewrite de compatibilidade ausente: "+source);
    }
  }
  if(!exists("OPERATIONS.md")){
    fail("OPERATIONS.md ausente; novas conversas precisam de uma política operacional persistente.");
  }
  pass("Fluxo oficial GitHub → Actions → Deploy Hook → Vercel está documentado e testado");
}

function checkModuleRegistry(){
  const html=read("index.html");
  const loader=read("js/admin-loader.js");
  const publicLoader=read("js/navigation.js");
  const normalizeScriptPath=value=>String(value||"").replace(/^\.\//,"").split(/[?#]/)[0];
  const direct=[...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)]
    .map(match=>normalizeScriptPath(match[1]))
    .filter(path=>path.startsWith("js/"));
  // Count registrations, not call sites which legitimately refer to a module.
  const registry=loader.match(/var\s+scripts\s*=\s*\[([\s\S]*?)\];/);
  if(!registry)fail("Registro administrativo de módulos ausente");
  const lazy=[...(registry?.[1]||"").matchAll(/["'](js\/[^"']+\.js(?:\?[^"']*)?)["']/g)]
    .map(match=>normalizeScriptPath(match[1]));
  const publicLazy=[...publicLoader.matchAll(/script\.src\s*=\s*["'](js\/[^"']+\.js(?:\?[^"']*)?)["']/g)]
    .map(match=>normalizeScriptPath(match[1]));
  const registered=direct.concat(lazy,publicLazy);
  const duplicates=registered.filter((path,index)=>registered.indexOf(path)!==index);

  if(duplicates.length){
    fail("Módulos JavaScript registrados mais de uma vez: "+[...new Set(duplicates)].join(", "));
  }

  const files=fs.readdirSync(path.join(root,"js"),{withFileTypes:true})
    .filter(entry=>entry.isFile()&&entry.name.endsWith(".js"))
    .map(entry=>"js/"+entry.name)
    .sort();
  const orphaned=files.filter(file=>!registered.includes(file));

  if(orphaned.length){
    fail("Módulos JavaScript órfãos, não carregados nem pelo boot nem pelo lazy loader: "+orphaned.join(", "));
  }else{
    pass(files.length+" módulos JavaScript possuem caminho de carregamento explícito");
  }
}

function checkAdvancedAdmin(data){
  const taxonomy=data.characterTaxonomy||{};
  const requiredCollections=["nuclei","types","statuses","tags"];

  for(const key of requiredCollections){
    if(!Array.isArray(taxonomy[key])){
      fail("Taxonomia "+key+" ausente ou inválida.");
      continue;
    }
    const ids=new Set();
    const labels=new Set();
    for(const item of taxonomy[key]){
      const id=String(item&&item.id||"");
      const label=String(item&&item.label||"").trim();
      if(!id||!label) fail("Item inválido na taxonomia "+key);
      if(ids.has(id)) fail("ID duplicado em "+key+": "+id);
      if(labels.has(label.toLocaleLowerCase("pt-BR"))) fail("Nome duplicado em "+key+": "+label);
      ids.add(id);labels.add(label.toLocaleLowerCase("pt-BR"));
    }
  }

  if(taxonomy.nuclei.some(item=>item&&["other","citizen"].includes(item.id))) fail("Núcleos legados 'other' e 'citizen' não devem estar ativos.");
  if(!taxonomy.types.some(item=>item&&item.id==="other")) fail("Tipo fallback 'other' ausente.");
  if(!taxonomy.statuses.some(item=>item&&item.id==="unknown")) fail("Status fallback 'unknown' ausente.");

  const allowedNuclei=new Set(taxonomy.nuclei.map(item=>item.id));
  const allowedTypes=new Set(taxonomy.types.map(item=>item.id));
  const allowedStatuses=new Set(taxonomy.statuses.map(item=>item.id));
  const allowedTags=new Set(taxonomy.tags.map(item=>item.id));

  for(const [name,meta] of Object.entries(taxonomy.characters||{})){
    for(const id of Array.isArray(meta.nuclei)?meta.nuclei:[]){
      if(!allowedNuclei.has(id)) fail("Personagem com núcleo inválido: "+name+" / "+id);
    }
    for(const id of Array.isArray(meta.tags)?meta.tags:[]){
      if(!allowedTags.has(id)) fail("Personagem com tag inválida: "+name+" / "+id);
    }
    if(meta.type&&!allowedTypes.has(meta.type)) fail("Personagem com tipo inválido: "+name+" / "+meta.type);
    if(meta.status&&!allowedStatuses.has(meta.status)) fail("Personagem com status inválido: "+name+" / "+meta.status);
  }

  const html=read("index.html");
  const characterApi=read("api/character.js");
  const taxonomyRuntime=read("js/taxonomy-manager.js");
  const bulkRuntime=read("js/bulk-editor.js");
  const masterWorkspace=read("js/master-workspace.js");
  const adminLoader=read("js/admin-loader.js");
  const adminPanel=read("js/admin-panel.js");
  const health=read("api/health.js");

  for(const id of [
    "taxonomyManagerTabs","taxonomyManagerList","taxonomyManagerSave",
    "characterEditorTags","characterTagFilter",
    "bulkEditorPanel","bulkEditorCharacters","bulkEditorApply",
    "masterWorkspacePanel","masterWorkspaceOverview","masterWorkspaceTabs"
  ]){
    if(!html.includes('id="'+id+'"')) fail("Interface de Administração Avançada ausente: "+id);
  }

  if(!taxonomyRuntime.includes('activeKind="nuclei"') ||
     !taxonomyRuntime.includes('types:{label:"Tipos"') ||
     !taxonomyRuntime.includes('tags:{label:"Tags"')){
    fail("Taxonomias v2 não administram núcleos, tipos, status e tags.");
  }
  if(!characterApi.includes('body.action === "update-taxonomy"') ||
     !characterApi.includes('body.action === "bulk-update-meta"')){
    fail("API de personagens não oferece Taxonomias v2 + edição em lote.");
  }
  if(!bulkRuntime.includes("bulk-update-meta") ||
     !bulkRuntime.includes("createSelection")){
    fail("Edição em lote não utiliza a infraestrutura compartilhada esperada.");
  }
  if(!masterWorkspace.includes("getMasterState")||!masterWorkspace.includes("function renderOverview"))fail("Conteúdo Mestre sem resumo integrado");

  for(const module of ['"js/taxonomy-manager.js"','"js/bulk-editor.js"']){
    if(!adminLoader.includes(module)) fail("Módulo administrativo não registrado no lazy loader: "+module);
  }
  if(!adminPanel.includes("action === 'bulk-edit'") ||
     !adminPanel.includes("action === 'master'")){
    fail("Painel administrativo não conecta Etapas 12 e 13.");
  }

  if(!health.includes("taxonomy_manager_v2:true") ||
     !health.includes("bulk_editor_v1:true")){
    fail("Backend não anuncia capacidades das Etapas 11–13.");
  }

  if(!exists("docs/ADVANCED_ADMIN.md")) fail("docs/ADVANCED_ADMIN.md ausente.");

  pass("Etapa 11 · Taxonomias v2 validada");
  pass("Etapa 12 · Edição em Lote validada");
  pass("Conteúdo Mestre unificado validado");
}

function checkPhase14(){
  const html=read("index.html");
  const commandPalette=read("js/command-palette.js");
  const backupExport=read("js/backup-export.js");
  const sessionEditor=read("js/session-editor.js");
  const adminLoader=read("js/admin-loader.js");
  const adminPanel=read("js/admin-panel.js");
  const publishApi=read("api/publish.js");
  const health=read("api/health.js");

  for(const id of [
    "commandPalette","commandPaletteInput","commandPaletteResults","commandPaletteBtn",
    "backupExportPanel","backupExportComplete","backupExportPublicJson","backupExportHtmlPublic","backupExportHtmlMaster"
  ]){
    if(!html.includes('id="'+id+'"')) fail("Fase 14 · elemento de interface ausente: "+id);
  }

  if(!html.includes('src="js/command-palette.js"')){
    fail("Busca Global 2.0 não está no runtime público.");
  }
  if(!commandPalette.includes('event.ctrlKey||event.metaKey') ||
     !commandPalette.includes('getMasterState') ||
     !commandPalette.includes('routeForLocation')){
    fail("Busca Global 2.0 não cobre atalho, conteúdo Mestre e navegação por entidades.");
  }

  for(const module of ['"js/backup-export.js"']){
    if(!adminLoader.includes(module)) fail("Fase 14 · módulo administrativo ausente do lazy loader: "+module);
  }
  if(!adminPanel.includes("action === 'new-session'") ||
     !adminPanel.includes("action === 'backup-export'")){
    fail("Fase 14 não está conectada ao painel administrativo.");
  }

  if(!sessionEditor.includes("open:open")||!sessionEditor.includes("sessionPayload"))fail("Editor independente de sessões ausente");

  if(!publishApi.includes('body.action === "export-backup"') ||
     !publishApi.includes('schema:"terra-omega-backup-v2"') ||
     !publishApi.includes('private_content:"encrypted-aes-256-gcm"')){
    fail("Backup completo criptografado não está implementado em /api/publish.");
  }
  if(!backupExport.includes('path==="data/private-character-data.enc.json"') ||
     !backupExport.includes('path==="data/private-sessions.enc.json"')){
    fail("Snapshot público não remove explicitamente os cofres privados.");
  }
  if(!backupExport.includes('backup_export_v2===true')){
    fail("Backup v2 não está protegido por capability do backend.");
  }

  if(!health.includes("command_palette_v2:true") ||
     !health.includes("backup_export_v2:true")){
    fail("Backend não anuncia capacidades da Fase 14.");
  }
  if(!exists("docs/PHASE_14.md")) fail("docs/PHASE_14.md ausente.");

  pass("Etapa 14A · Busca Global 2.0 validada");
  pass("Etapa 14C · Backup e Exportação validada");
}

function checkPwa(){
  const html=read("index.html");
  const manifestPath="manifest.webmanifest";
  const swPath="sw.js";
  const pwaPath="js/pwa.js";

  for(const file of [manifestPath,swPath,pwaPath,"images/pwa/terra-omega-192.webp","images/pwa/terra-omega-512.svg","images/pwa/terra-omega-maskable.svg","docs/PWA.md"]){
    if(!exists(file)) fail("PWA · arquivo ausente: "+file);
  }

  try{
    const manifest=JSON.parse(read(manifestPath));
    if(manifest.display!=="standalone") fail("PWA · manifest deve usar display standalone.");
    if(manifest.start_url!=="./#/capa" || manifest.scope!=="./"){
      fail("PWA · start_url/scope devem permanecer relativos para Vercel + GitHub Pages.");
    }
    const icons=Array.isArray(manifest.icons)?manifest.icons:[];
    if(!icons.some(icon=>String(icon.sizes||"").includes("192x192"))){
      fail("PWA · ícone 192x192 ausente.");
    }
    if(!icons.some(icon=>String(icon.purpose||"").includes("maskable"))){
      fail("PWA · ícone maskable ausente.");
    }
  }catch(error){
    fail("PWA · manifest inválido: "+error.message);
  }

  if(exists("images/pwa/terra-omega-192.webp")){
    const bytes=fs.statSync(path.join(root,"images/pwa/terra-omega-192.webp")).size;
    if(bytes<4000) fail("PWA · ícone aprovado parece inválido ou pequeno demais.");
  }

  const sw=exists(swPath)?read(swPath):"";
  for(const token of [
    'path.includes("/api/")',
    'request.headers.has("authorization")',
    'path.includes("/data/private-")',
    'path.endsWith(".enc.json")',
    'type==="SKIP_WAITING"',
    'CACHE_PREFIX="terra-omega-pwa-"'
  ]){
    if(!sw.includes(token)) fail("PWA · proteção/atualização ausente no Service Worker: "+token);
  }

  const pwa=exists(pwaPath)?read(pwaPath):"";
  for(const token of [
    'serviceWorker.register("./sw.js"',
    '"beforeinstallprompt"',
    '"controllerchange"',
    'navigator.onLine',
    '"terra-omega:network-changed"'
  ]){
    if(!pwa.includes(token)) fail("PWA · runtime incompleto: "+token);
  }

  if(!html.includes('rel="manifest" href="./manifest.webmanifest"') ||
     !html.includes('src="js/pwa.js"') ||
     !html.includes('id="commandPaletteBtn" title="Central de Comandos')){
    fail("PWA/Central não estão conectados ao index.html.");
  }

  for(const file of ["api/character.js","api/graph.js","api/session.js"]){
    if(!read(file).includes('Cache-Control","no-store, max-age=0')){
      fail("PWA · API autenticada sem no-store: "+file);
    }
  }

  if(!read("api/health.js").includes("pwa_v1:true")) fail("PWA · backend não anuncia pwa_v1.");
  const vercel=read("vercel.json");
  if(!vercel.includes('"/sw.js"') || !vercel.includes('"no-cache, no-store, must-revalidate"')){
    fail("PWA · Vercel não protege atualização do Service Worker.");
  }

  pass("Etapa PWA · instalação, offline público, atualização e privacidade validados");
}

function checkPhase15(){
 const html=read("index.html"),loader=read("js/admin-loader.js"),health=read("api/health.js");
 for(const file of ["js/table-mode.js","api/_lib/table-draft.js","js/session-mode.js","js/presentation.js","js/master-quick.js"])if(exists(file))fail("Módulo retirado ainda presente: "+file);
 for(const token of ["tableModePanel","sessionModePanel","presentationModal","masterQuickPanel"])if(html.includes('id="'+token+'"'))fail("Interface retirada ainda presente: "+token);
 for(const token of ["table-mode.js","session-mode.js","master-quick.js","presentation.js"])if(loader.includes(token))fail("Módulo retirado ainda carregado: "+token);
 if(!html.includes('id="sessionEditorPanel"')||!loader.includes('"js/session-editor.js"')||!html.includes('id="masterWorkspacePanel"'))fail("Editor ou conteúdo privado independente ausente");
 if(/table_mode_v1:true|session_mode_v1:true|master_quick_panel_v1:true/.test(health))fail("Capacidade retirada ainda anunciada");
 pass("Módulos retirados; registro de sessões e conteúdo Mestre preservados");
}

function checkPerformanceBoundaries(){
  const source=read("sw.js");
  const scope="https://example.test/";
  const self={registration:{scope},location:{origin:"https://example.test"},addEventListener(){}};
  const policy=new Function("self","URL",source+"\nreturn {coreCacheKey,privateRequest,cacheable};")(self,URL);
  const request=(path,headers=[],mode="cors")=>({url:new URL(path,scope).href,method:"GET",mode,headers:{has:k=>headers.includes(k)}});
  const version=request("data/comics.json?bust=123");
  const custom=request("data/comics.json?edition=1");
  const privateFile=request("data/private-sessions.enc.json?v=2");
  const authorized=request("data/comics.json?v=3",["authorization"]);
  if(policy.coreCacheKey(version)!==scope+"data/comics.json"||
    policy.coreCacheKey(custom)!==custom||
    policy.coreCacheKey(privateFile)!==privateFile||
    policy.coreCacheKey(authorized)!==authorized||
    !policy.privateRequest(privateFile,new URL(privateFile.url))||
    !policy.privateRequest(authorized,new URL(authorized.url))||
    policy.cacheable({ok:true,headers:{get:()=>"private, no-store"}})||
    !source.includes("data\\/comics\\.json"))fail("PWA: política de cache público ou privacidade incorreta");
  else pass("PWA: cache público sem duplicação por versão, com privacidade preservada");
  const loader=read("js/admin-loader.js");
  if(!loader.includes('await loadScript("js/admin-panel.js")')||!loader.includes("preloadScripts()")||!loader.includes("pendingScripts.delete(src)"))fail("Carregamento administrativo em etapas ausente");
  else pass("Administração: login isolado, preload e carregamento ordenado");
  const registry=loader.match(/var\s+scripts\s*=\s*\[([\s\S]*?)\];/);
  const deferred=loader.match(/var\s+deferred\s*=\s*\{([\s\S]*?)\};/);
  if(!registry||!deferred)fail("Registro de ferramentas sob demanda ausente");
  else {
    const all=[...registry[1].matchAll(/"([^"]+\.js)"/g)].map(x=>x[1]);
    const optional=[...deferred[1].matchAll(/\w+:"([^"]+)"/g)].map(x=>"js/"+x[1]+".js");
    if(optional.length!==10||new Set(optional).size!==optional.length||optional.some(x=>!all.includes(x))||!loader.includes("await loadScript(path)")||!loader.includes("if(authenticated())await loadCore()"))fail("Partição do carregamento administrativo inválida");
    else pass("Administração: "+(all.length-optional.length)+" módulos de núcleo e "+optional.length+" ferramentas sob demanda");
  }
}
checkPerformanceBoundaries();

function checkEncryptedFiles(){
  for(const file of ["data/private-character-data.enc.json","data/private-sessions.enc.json"]){
    if(!exists(file)){ fail("Arquivo criptografado ausente: "+file); continue; }
    try{
      const parsed=JSON.parse(read(file));
      if(parsed.algorithm!=="aes-256-gcm") fail(file+" não usa aes-256-gcm");
      for(const key of ["version","algorithm","iv","tag","ciphertext"]){
        if(parsed[key]===undefined||parsed[key]===null||parsed[key]==="") fail(file+" sem campo "+key);
      }
      const extras=Object.keys(parsed).filter(key=>!["version","algorithm","iv","tag","ciphertext"].includes(key));
      if(extras.length) warn(file+" contém campos adicionais: "+extras.join(", "));
      pass(file+" possui envelope criptografado válido");
    }catch(error){
      fail("JSON criptografado inválido em "+file+": "+error.message);
    }
  }
}

function checkVercel(){
  try{
    const config=JSON.parse(read("vercel.json"));
    const topLevel=fs.readdirSync(path.join(root,"api"),{withFileTypes:true})
      .filter(entry=>entry.isFile()&&entry.name.endsWith(".js")).length;
    if(topLevel>12) fail("Vercel Hobby: "+topLevel+" funções serverless de nível superior; máximo conhecido do projeto é 12");
    else if(topLevel>9) warn("Funções serverless dentro do limite, mas acima da meta otimizada: "+topLevel+"/12");
    else pass("Arquitetura serverless otimizada: "+topLevel+"/12 (meta <= 9)");

    if(config.git&&config.git.deploymentEnabled===false){
      warn("Deploy automático da Vercel está pausado (staging intencional)");
    }

    for(const legacy of ["master-template.js","master-finalize.js","private-sessions.js","status.js"]){
      if(exists("api/"+legacy)) fail("Endpoint legado ainda ocupa função serverless: api/"+legacy);
    }
    const masterApi=read("api/master.js");
    const sessionApi=read("api/session.js");
    const healthApi=read("api/health.js");
    if(!masterApi.includes('action === "template"') || !masterApi.includes('action === "finalize"')){
      fail("api/master.js não consolidou template/finalização.");
    }
    if(!sessionApi.includes('action !== "private"')){
      fail("api/session.js não consolidou leitura de sessões privadas.");
    }
    if(!healthApi.includes('mode || "") === "status"')){
      fail("api/health.js não consolidou acompanhamento de status.");
    }
  }catch(error){
    fail("vercel.json inválido: "+error.message);
  }
}

function checkMediaCollisionRouting(){
  const mediaApi=read("api/media.js");
  if(!mediaApi.includes("resolveCharacterMediaTarget") ||
     !mediaApi.includes('if(hasPublic) return {kind:"public"') ||
     !mediaApi.includes('requestedTarget === "private"') ||
     !mediaApi.includes('requestedTarget === "public"')){
    fail("API de mídia não protege colisões entre ficha pública e privada com o mesmo nome.");
  }else{
    pass("API de mídia prioriza a ficha pública em colisões de mesmo nome e preserva alvo privado explícito");
  }
}

function checkSensitivePublicPatterns(){
  const publicFiles=[
    "data/character-overrides.js",
    "data/character-meta.js",
    "data/character-media.js",
    "data/organizations.js",
    "data/sessions.js"
  ].filter(exists);

  for(const file of publicFiles){
    const content=read(file);
    if(/EDITOR_AUTH_SECRET|GITHUB_TOKEN|PRIVATE_KEY-----|BEGIN PRIVATE KEY/i.test(content)){
      fail("Possível segredo encontrado em arquivo público: "+file);
    }
  }
  pass("Arquivos públicos não contêm padrões óbvios de credenciais");
}

console.log("\nUniverso Oblívio · Terra Omega · Quality Gate\n");
checkSyntax();
checkIndexAssets();
checkPerformanceBudget();

function checkGraphRegistrySync(data){
  const source=read("js/graph.js");
  const start=source.indexOf("function syncCharacterRegistry("),end=source.indexOf("function loadGraph(){",start);
  if(start<0||end<0){fail("Sincronização automática ausente");return;}
  try{
    const normalizeVisibility=v=>["master","private"].includes(v)?"master":["spoiler","rumor","restricted"].includes(v)?"spoiler":"public";
    const slugify=v=>String(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
    const ctx={window:{TerraOmegaData:data},normalizeVisibility,slugify,KIND:{character:{color:"#336699"}},allowed:v=>normalizeVisibility(v)==="public"};
    vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
    const copy=v=>JSON.parse(JSON.stringify(v));
    const original=data.graphOverride||data.defaultGraph;
    const synced=ctx.syncCharacterRegistry(copy(original),data);
    const names=Object.entries(data.characterOverrides||{}).filter(([n,p])=>p?.created&&!p.deleted&&!p.privateRuntime&&normalizeVisibility(data.characterTaxonomy?.characters?.[n]?.visibility)==="public").map(([n])=>n);
    const missing=names.filter(n=>!synced.nodes.some(row=>row.kind==="character"&&row.ref===n));
    if(missing.length)throw Error("Fichas públicas ausentes após sincronização: "+missing.length);
    if(JSON.stringify(synced.edges)!==JSON.stringify(original.edges)||JSON.stringify(synced.nodes.slice(0,original.nodes.length))!==JSON.stringify(original.nodes))throw Error("Conexões ou nós originais alterados");
    if(JSON.stringify(ctx.syncCharacterRegistry(copy(synced),data))!==JSON.stringify(synced))throw Error("Sincronização não idempotente");
    if(new Set(synced.nodes.map(n=>n.id)).size!==synced.nodes.length)throw Error("IDs duplicados");
    const fixture=copy(data);
    fixture.characterOverrides={...fixture.characterOverrides,"Teste Público":{created:true},"Teste Excluído":{created:true,deleted:true},"Teste Mestre":{created:true,privateRuntime:true},"Teste Spoiler":{created:true}};
    fixture.characterTaxonomy.characters={...fixture.characterTaxonomy.characters,"Teste Público":{visibility:"public",nuclei:["queen"]},"Teste Excluído":{visibility:"public"},"Teste Mestre":{visibility:"master"},"Teste Spoiler":{visibility:"spoiler"}};
    const first=ctx.syncCharacterRegistry(copy(original),fixture);
    const second=ctx.syncCharacterRegistry(copy(original),fixture);
    const node=first.nodes.find(n=>n.ref==="Teste Público");
    if(!node||!node.nuclei.includes("queen")||first.nodes.some(n=>["Teste Excluído","Teste Mestre","Teste Spoiler"].includes(n.ref)))throw Error("Visibilidade ou tombstone desrespeitados");
    if(node.id!==second.nodes.find(n=>n.ref==="Teste Público")?.id)throw Error("ID automático instável");
    ctx.window.TerraOmegaData=fixture;
    if(!ctx.registryNodeAllowed(node))throw Error("Nó público não permitido");
    fixture.characterOverrides["Teste Público"].deleted=true;
    if(ctx.registryNodeAllowed(node))throw Error("Tombstone ainda visível");
    delete fixture.characterOverrides["Teste Público"].deleted;
    fixture.characterTaxonomy.characters["Teste Público"].visibility="master";
    if(ctx.registryNodeAllowed(node))throw Error("Perfil restrito visível no modo público");
    fixture.characterTaxonomy.characters["Teste Público"].visibility="public";
    fixture.characterTaxonomy.characters["Teste Público"].nuclei=["gotham"];
    const updated=ctx.syncCharacterRegistry(first,fixture);
    if(!updated.nodes.find(n=>n.id===node.id)?.nuclei.includes("gotham"))throw Error("Mudança de núcleo automático não refletida");
    pass("Grafo: "+names.length+" fichas públicas cobertas, "+synced.nodes.length+" nós e "+synced.edges.length+" relações; IDs estáveis, tombstones, visibilidade e preservação validados");
    const pStart=source.indexOf("function projectGraphLayout("),pEnd=source.indexOf('var graphPerspective="nuclei";',pStart);
    if(pStart<0||pEnd<0)throw Error("Perspectivas do grafo ausentes");
    vm.runInContext(source.slice(pStart,pEnd),ctx);
    const before=JSON.stringify(synced);
    const root=synced.nodes.find(n=>synced.edges.some(e=>e.from===n.id||e.to===n.id));
    for(const mode of ["nuclei","general","individual"]){
      const view=ctx.projectGraphLayout(synced,mode,root?.id,"all");
      const ids=new Set(view.nodes.map(n=>n.id));
      if(view.nodes.some(n=>!Number.isFinite(n.x)||!Number.isFinite(n.y))||new Set(view.nodes.map(n=>n.x+","+n.y)).size!==view.nodes.length)throw Error("Coordenadas inválidas/duplicadas: "+mode);
      if(view.edges.some(e=>!ids.has(e.from)||!ids.has(e.to)))throw Error("Relação sem extremidade: "+mode);
      if(mode!=="individual"&&(view.nodes.length!==synced.nodes.length||JSON.stringify(view.edges)!==JSON.stringify(synced.edges)))throw Error("Perspectiva perdeu entidades ou relações: "+mode);
      if(mode==="individual"&&(!root||view.nodes[0]?.id!==root.id||view.nodes[0]?.x!==0||view.nodes[0]?.y!==0||view.edges.some(e=>e.from!==root.id&&e.to!==root.id)))throw Error("Visão individual não centralizada");
    }
    if(JSON.stringify(synced)!==before)throw Error("Perspectiva modificou grafo autoral");
    pass("Grafo 3.0: perspectivas determinísticas, coordenadas distintas, relações preservadas e layout autoral imutável");
    const demo={nodes:["a","b","c","d","e","hidden"].map(id=>({id,label:id,kind:"custom",r:38,visibility:id==="hidden"?"master":"public"})),edges:[
      {id:"ab",from:"a",to:"b",type:"family",directed:true,visibility:"public"},
      {id:"bc",from:"b",to:"c",type:"mentor",visibility:"public"},
      {id:"cd",from:"c",to:"d",type:"family",visibility:"public"},
      {id:"ah",from:"a",to:"hidden",type:"family",visibility:"master"},
      {id:"hd",from:"hidden",to:"d",type:"family",visibility:"public"},
      {id:"ad",from:"a",to:"d",type:"family",visibility:"spoiler"}
    ],nuclei:[],quadrants:[]};
    const authStart=source.indexOf("function authorizedGraph(){"),authEnd=source.indexOf("function viewGraph(){",authStart);
    ctx.graphData=demo;ctx.window.TerraOmegaData={};
    vm.runInContext(source.slice(authStart,authEnd),ctx);
    const safe=ctx.authorizedGraph(),path=ctx.shortestGraphPath(safe,"a","d","all");
    if(path?.hops!==3||JSON.stringify(path.nodeIds)!==JSON.stringify(["a","b","c","d"])||JSON.stringify(path.edgeIds)!==JSON.stringify(["ab","bc","cd"]))throw Error("Menor caminho incorreto ou vínculo restrito usado");
    if(ctx.shortestGraphPath(safe,"a","e","all")!==null||ctx.shortestGraphPath(safe,"a","hidden","all")!==null||ctx.shortestGraphPath(safe,"a","d","family")!==null)throw Error("Caminho inexistente/restrito não respeitado");
    if(ctx.shortestGraphPath(safe,"d","a","all")?.hops!==3)throw Error("Travessia narrativa bilateral falhou");
    const levels=[1,2,3].map(depth=>ctx.projectGraphLayout(safe,"individual","a","all",depth,"all").nodes.length);
    if(JSON.stringify(levels)!==JSON.stringify([2,3,4]))throw Error("Profundidade do grafo incorreta");
    if(ctx.projectGraphLayout(safe,"individual","a","all",3,"family").nodes.length!==2)throw Error("Profundidade ignorou filtro de relação");
    pass("Grafo 3.0: menor caminho, profundidade 1–3, filtros e exclusão de atalhos restritos validados");
    const large={nodes:Array.from({length:600},(_,i)=>({id:"n"+i,label:"Entidade "+i,r:38,nuclei:["n"+(i%13)]})),edges:Array.from({length:2400},(_,i)=>({id:"e"+i,from:"n"+(i%600),to:"n"+((i%600+1+Math.floor(i/600))%600),type:"ally"})),quadrants:[],nuclei:Array.from({length:13},(_,i)=>({id:"n"+i,label:"Núcleo "+i,color:"#777777"}))};
    const beforeLarge=JSON.stringify(large);
    for(const mode of ["nuclei","general","individual"]){
      const v=ctx.projectGraphLayout(large,mode,"n0","all",3,"all");
      const ids=new Set(v.nodes.map(n=>n.id));
      if(v.nodes.some(n=>!Number.isFinite(n.x)||!Number.isFinite(n.y))||new Set(v.nodes.map(n=>n.x+","+n.y)).size!==v.nodes.length||v.edges.some(e=>!ids.has(e.from)||!ids.has(e.to)))throw Error("Geometria inválida em rede ampliada: "+mode);
      if(mode!=="individual"&&(v.nodes.length!==600||v.edges.length!==2400))throw Error("Perda de entidades em rede ampliada");
    }
    if(JSON.stringify(large)!==beforeLarge)throw Error("Rede ampliada modificada");
    pass("Grafo 3.0: projeções de 600 entidades e 2400 relações sem perdas ou coordenadas duplicadas");
    const selected=synced.nodes.filter(n=>(n.nuclei||[]).includes("queen")),selectedIds=new Set(selected.map(n=>n.id));
    const local={...synced,nodes:selected,edges:synced.edges.filter(e=>selectedIds.has(e.from)&&selectedIds.has(e.to)),quadrants:[]};
    for(const mobile of [false,true]){
      const v=ctx.projectGraphLayout(local,"compact","","queen",1,"all",mobile);
      if(v.nodes.length!==selected.length||JSON.stringify(v.edges)!==JSON.stringify(local.edges))throw Error("Projeção local perdeu informações");
      if(v.nodes.some(n=>Math.abs(n.x)>500||Math.abs(n.y)>800))throw Error("Projeção local continua dispersa");
      if(new Set(v.nodes.map(n=>n.x+","+n.y)).size!==v.nodes.length)throw Error("Nós locais sobrepostos");
    }
    pass("Grafo: núcleo compacto em desktop/mobile, sem deslocamentos de staging");
  }catch(error){fail("Sincronização do grafo: "+error.message);}
}

function checkDynamicGraphNuclei(data){
  const graph=data.graphOverride&&Array.isArray(data.graphOverride.nodes)?data.graphOverride:data.defaultGraph;
  if(!graph){ fail("Grafo ausente na validação de núcleos"); return; }

  const nuclei=Array.isArray(graph.nuclei)?graph.nuclei:[];
  const ids=new Set(nuclei.map(item=>String(item&&item.id||"")).filter(Boolean));
  if(!ids.has("queen")) fail("Núcleo Família Queen ausente");
  if(!ids.has("gotham")) fail("Núcleo Bat Família ausente");
  if(!ids.has("martian")) fail("Núcleo Marcianos ausente");
  if(!ids.has("lobo-cadmus")) fail("Núcleo Projeto Sumdac ausente");
  if(!ids.has("vanguard-bay")) fail("Núcleo Vanguard Bay ausente");

  if(data.vanguardGraphLayer){
    fail("Vanguard Bay ainda está preso à camada especial antiga; deve usar o sistema dinâmico de núcleos.");
  }

  const nodes=Array.isArray(graph.nodes)?graph.nodes:[];
  const vanguardNodes=nodes.filter(node=>Array.isArray(node&&node.nuclei)&&node.nuclei.includes("vanguard-bay"));
  if(!vanguardNodes.length) fail("Núcleo Vanguard Bay não possui entidades");

  pass(nuclei.length+" núcleos dinâmicos validados; Vanguard Bay unificado ao grafo principal");
}


function checkOrganizationEditor(data){
  const html=read("index.html");
  const loader=read("js/admin-loader.js");
  const panel=read("js/admin-panel.js");
  const runtime=read("js/organization-editor.js");
  const api=read("api/organization.js");
  const health=read("api/health.js");
  const publish=read("api/publish.js");
  const teams=read("data/teams.js");
  const organizations=read("data/organizations.js");
  const sw=read("sw.js");

  if(!html.includes('src="data/organizations.js"')){
    fail("data/organizations.js não está carregado no boot público.");
  }
  if(teams.includes("window.TerraOmegaData.organizations")){
    fail("Organizações continuam misturadas em data/teams.js.");
  }
  if(!organizations.includes("window.TerraOmegaData.organizations")){
    fail("Arquivo dedicado de organizações não exporta TerraOmegaData.organizations.");
  }

  for(const id of [
    "organizationEditorModal","organizationEditorList","organizationEditorName",
    "organizationEditorCategory","organizationEditorDescription","organizationEditorVisibility",
    "organizationEditorCharacters","organizationEditorLocations","organizationEditorSpoiler",
    "organizationEditorSave","organizationEditorDelete"
  ]){
    if(!html.includes('id="'+id+'"')) fail("Editor de Organizações sem elemento: "+id);
  }

  if(!loader.includes('"js/organization-editor.js"')){
    fail("Editor de Organizações não está registrado no lazy loader.");
  }
  if(!panel.includes("action === 'organizations'")){
    fail("Painel administrativo não abre o Editor de Organizações.");
  }
  if(!runtime.includes('b.request("/api/organization"') ||
     !runtime.includes("openCreate") ||
     !runtime.includes("refreshPublic")){
    fail("Runtime do Editor de Organizações está incompleto.");
  }
  if(!api.includes('readTextFile("data/organizations.js")') ||
     !api.includes("normalizeOrganization") ||
     !api.includes("organization_in_graph")){
    fail("API de Organizações não oferece CRUD estruturado/proteção do grafo.");
  }
  if(!health.includes("organization_editor_v1:true") ||
     !health.includes("serverless_functions:10") ||
     !health.includes('organizations:["data/organizations.js","organizations"]')){
    fail("Backend não anuncia ou não atualiza organizações em runtime.");
  }
  if(!publish.includes('"data/organizations.js"')){
    fail("Organizações não fazem parte do histórico/restauração de conteúdo.");
  }
  if(!sw.includes('"./data/organizations.js"')){
    fail("PWA não inclui data/organizations.js no cache base.");
  }

  pass("Editor de Organizações validado com CRUD, proteção do grafo e persistência");
}

function checkOrganizations(data){
  const rows=Array.isArray(data.organizations)?data.organizations:[];
  if(!rows.length){
    fail("Nenhuma organização de Vanguard Bay carregada");
    return;
  }

  const allowedCategories=new Set(["criminal","corporate","academic","media","agency"]);
  const allowedVisibility=new Set(["public","spoiler"]);
  const ids=new Set();
  const names=new Set();
  const characters=new Set(Object.keys(data.characterOverrides||{}));

  for(const item of rows){
    if(!item||!String(item.id||"").trim()){
      fail("Organização sem ID");
      continue;
    }
    const id=String(item.id);
    const name=String(item.name||"").trim();
    if(ids.has(id)) fail("ID de organização duplicado: "+id);
    ids.add(id);
    if(!name) fail("Organização sem nome: "+id);
    if(names.has(name)) fail("Nome de organização duplicado: "+name);
    names.add(name);

    if(!allowedCategories.has(String(item.category||""))){
      fail("Categoria inválida em organização: "+name+" / "+String(item.category||""));
    }
    if(!allowedVisibility.has(String(item.visibility||"public"))){
      fail("Visibilidade inválida em organização: "+name+" / "+String(item.visibility||""));
    }
    if(!String(item.description||"").trim()) warn("Organização sem descrição: "+name);

    for(const character of Array.isArray(item.relatedCharacters)?item.relatedCharacters:[]){
      if(!characters.has(character)) warn("Organização referencia personagem não cadastrado: "+name+" / "+character);
    }
  }

  pass(rows.length+" organizações/instituições de Vanguard Bay validadas");
}

function checkJluSheet(){
  const html=read("index.html"),nav=read("js/navigation.js"),sheet=read("js/jlu-sheet.js");
  const parts=Array.from({length:16},(_,i)=>"data/jlu-original/part-"+String(i).padStart(2,"0")+".b64");
  if(parts.some(p=>!exists(p)))fail("PDF original incompleto");
  else {
    const bytes=Buffer.from(parts.map(p=>read(p).trim()).join(""),"base64");
    if(bytes.length!==5729109||bytes.subarray(0,5).toString()!=="%PDF-")fail("PDF original inválido");
  }
  if(!html.includes('id="jluSheetPageHost"')||!nav.match(/JLU_SHEET_VERSION="([^"]+)"/)||!sheet.includes('var VERSION="'+nav.match(/JLU_SHEET_VERSION="([^"]+)"/)[1]+'"'))fail("Ficha original não conectada");
  if(sheet.includes("vectorBackdrop")||!sheet.includes("ENABLE_FORMS")||!sheet.includes("originalPdf")||!sheet.includes("terraOmega_jlu_sheets_v1"))fail("Renderização nativa ou persistência ausente");
  const catalogue=JSON.parse(read("data/jlu-reference-index.json"));const hydro=catalogue.entries.find(e=>e.name==="Hidrocinese");if(catalogue.entries.length!==227||catalogue.entries.filter(e=>e.kind==="Conhecimento").length!==19||catalogue.entries.find(e=>e.name==="Bilionário")?.fixedCost!==12||hydro?.cost!==5||hydro.sections.filter(s=>s.grade<=2).length!==5||!sheet.includes("restoreIndexedState"))fail("Catálogo ou persistência JLU incompletos");
  const counts={Origem:15,"Arquétipo":15,Poder:94,Conhecimento:19,"Traço":36,"Limitação":26,Equipamento:22};
  const seen=new Set();
  for(const e of catalogue.entries){
    const key=e.kind+"|"+e.name.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase();
    if(seen.has(key)||!e.summary||!Array.isArray(e.sections)||!Number.isInteger(e.page)||!Number.isInteger(e.end)||e.end<e.page)fail("Entrada JLU inválida: "+e.name);
    seen.add(key);
    if(e.kind!=="Poder"&&e.sections.some(s=>!s.heading&&!s.summary&&!s.kit?.length))fail("Seção JLU sem descrição integrada: "+e.name);
    if(e.kind==="Arquétipo"&&e.sections.filter(s=>s.ability).length!==4)fail("Arquétipo sem quatro habilidades: "+e.name);
  }
  for(const [k,n] of Object.entries(counts))if(catalogue.entries.filter(e=>e.kind===k).length!==n)fail("Contagem JLU incorreta: "+k);
  if(!exists("api/jlu-sheets.js")||!sheet.includes("publishShared")||!sheet.includes("expectedRevision")||!read("api/jlu-sheets.js").includes("requireEditor(req,res)"))fail("Compartilhamento de fichas JLU incompleto");
  pass("Ficha JLU: PDF original, catálogo estruturado, armazenamento local e publicação compartilhada");
}

function checkCanonicalRendererResilience(){
  const renderer=read("js/data-renderer.js");
  const timeline=read("js/timeline-manager.js");
  const eventSource=timeline.slice(timeline.indexOf("function renderEvent("),timeline.indexOf("function renderPeriod("));
  const helperSource=timeline.slice(timeline.indexOf("function editableHtml("),timeline.indexOf("function staticEvents("));
  try{
    const esc=value=>String(value??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
    const render=new Function("window","liveDrafts","categoryConfig","routeForEvent","escapeHtml","escapeAttr","renderConnections","authenticated",helperSource+eventSource+";return renderEvent;")({TerraOmegaData:{}},{},{history:{icon:"",label:"História"}},()=>"/linha-do-tempo/teste",esc,esc,()=>"",()=>false);
    const html=render({id:"teste",category:"history",source:"lore",visibility:"public",year:"2027",text:"Evento sem metadados"}, {});
    if(!html.includes("Evento sem metadados")||!html.includes("2027")||html.includes("data-edit-id="))throw Error("Evento inválido");
    pass("Linha do Tempo atual tolera eventos sem metadados de edição");
  }catch(error){
    fail("Renderizador da Linha do Tempo não tolera eventos sem metadados de edição: "+error.message);
  }
  if(!renderer.includes("safeRender('Cidades Externas',renderExternalCitiesData)") ||
     !renderer.includes("safeRender('Equipes',renderTeamsData)") ||
     !renderer.includes("safeRender('Organizações',renderOrganizationsData)")){
    fail("Renderização canônica não isola falhas entre seções.");
  }else{
    pass("Renderização canônica isola falhas e preserva Cidades, Equipes e Organizações");
  }
}


// Regression checks run against the actual sheet functions, not copies.
function checkJluAutoCost(){
 const source=read("js/jlu-sheet.js");
 const start=source.indexOf("function powerKit("),end=source.indexOf("function refMatch(",start);
 const fn=new Function("refNorm",source.slice(start,end)+";return {powerKit,powerStandardCost};");
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const {powerKit,powerStandardCost}=fn(norm);
 const cat=JSON.parse(read("data/jlu-reference-index.json")).entries;
 const e=n=>cat.find(x=>norm(x.name)===norm(n));
 const field="Powers Line 1", sheet={fields:{Origin:"Metahumano",[field]:"Hidrocinese Grau 2"}};
 if(!powerKit(e("Humano"),e("Exoesqueleto"))||powerKit(e("Humano"),e("Hidrocinese"))!==false||!powerKit(e("Metahumano"),e("Hidrocinese"))||powerKit(e("Metahumano"),e("Força de Aceleração"))!==false||powerStandardCost(sheet,field,e("Hidrocinese"),e("Metahumano"))!==10||powerStandardCost(sheet,field,e("Hidrocinese"),e("Kryptoniano"))!==20)fail("JLU: cálculo automático de Kit/PAX");
 else pass("JLU: cálculo automático de Kit/PAX");
 sheet.kitCredit={field,origin:"Metahumano",name:e("Hidrocinese").name};
 if(powerStandardCost(sheet,field,e("Hidrocinese"),e("Metahumano"))!==5)fail("JLU: crédito gratuito");else pass("JLU: crédito gratuito");
}
checkJluAutoCost();
function checkJluOriginGrantCosts(){
 const source=read("js/jlu-sheet.js"),start=source.indexOf("function powerKit("),end=source.indexOf("function refMatch(",start);
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const {powerStandardCost,originPowerGrant,powerPurchaseReview}=new Function("refNorm",source.slice(start,end)+";return {powerStandardCost,originPowerGrant,powerPurchaseReview};")(norm);
 const cat=JSON.parse(read("data/jlu-reference-index.json")).entries,e=n=>cat.find(x=>norm(x.name)===norm(n)),field="Powers Line 1";
 let ok=true;
 for(const [o,n,key,price] of [["Thanagariano","Voo","Voo",4],["Thanagariano","Armas Brancas","Armas Brancas",6],["Velocista","Força de Aceleração","Força De Aceleração",12],["Novo Deus","Autossustento","Autossustento",2],["Meta-Animal","Presas/Garras","Presas/Garras|Sentidos Aprimorados",4],["Amazona","Armas Brancas","Armas Brancas|Atirador",6]]){
  const origin=e(o),entry=e(n),s={fields:{Origin:o,Tier:"C",[field]:entry.name+" Grau 1"},originGrants:{[o+":Poder:"+key]:entry.name}};
  if(!originPowerGrant(s,field,entry,origin)||powerStandardCost(s,field,entry,origin)!==0)ok=false;
  s.fields[field]=entry.name+" Grau 3";if(powerStandardCost(s,field,entry,origin)!==2*price)ok=false;
  s.fields["Powers Line 2"]=entry.name+" Grau 1";if(originPowerGrant(s,field,entry,origin))ok=false;
  delete s.fields["Powers Line 2"];s.kitCredit={field,origin:o,name:entry.name};if(powerStandardCost(s,field,entry,origin)!==null)ok=false;
  delete s.kitCredit;s.originGrants={};if(powerStandardCost(s,field,entry,origin)!==3*price)ok=false;
 }
 const brace=e("Braceletes da Submissão"),amazon=e("Amazona"),s={fields:{Origin:"Amazona",[field]:brace.name+" Grau 1"},originGrants:{"Amazona:Poder:Braceletes Da Submissão":brace.name}};
 if(powerStandardCost(s,field,brace,amazon)!==0||!powerPurchaseReview(s,brace,e("Humano")))ok=false;
 s.fields[field]=brace.name+" Grau 2";if(powerStandardCost(s,field,brace,amazon)!==null)ok=false;
 if(!ok)fail("JLU: benefícios gratuitos de Origem e evolução");else pass("JLU: 6 benefícios de Origem, evolução, duplicidade, crédito separado e Braceletes");
}
checkJluOriginGrantCosts();
function checkJluOriginChoices(){
 const source=read("js/jlu-sheet.js"),start=source.indexOf("function powerKit("),end=source.indexOf("function refMatch(",start);
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const {powerStandardCost,sheetPowerKit,originChoice}=new Function("refNorm",source.slice(start,end)+";return {powerStandardCost,sheetPowerKit,originChoice};")(norm);
 const cat=JSON.parse(read("data/jlu-reference-index.json")).entries,e=n=>cat.find(x=>norm(x.name)===norm(n)),field="Powers Line 1";
 const s={fields:{Origin:"Homo Magi",Tier:"B",[field]:"Feitiçaria Grau 3","Origin Line 1":"Tradição Mágica: Feitiçaria"}};
 let ok=powerStandardCost(s,field,e("Feitiçaria"),e("Homo Magi"))===15;
 s.fields[field]="Artes Ocultas Grau 3";ok=ok&&powerStandardCost(s,field,e("Artes Ocultas"),e("Homo Magi"))===null;
 s.fields["KNOWLEDGE 1"]="Ocultismo";ok=ok&&powerStandardCost(s,field,e("Artes Ocultas"),e("Homo Magi"))===18;
 s.fields["Origin Line 2"]="Tradição Mágica: Artes Ocultas";ok=ok&&powerStandardCost(s,field,e("Artes Ocultas"),e("Homo Magi"))===null;
 const c={fields:{Origin:"Construto",Tier:"B",[field]:"Hidrocinese Grau 2","Origin Line 1":"Manipulação Elemental: Hidrocinese"}};
 ok=ok&&sheetPowerKit(c,e("Construto"),e("Hidrocinese"))===true&&sheetPowerKit(c,e("Construto"),e("Pirocinese"))===false&&powerStandardCost(c,field,e("Hidrocinese"),e("Construto"))===10;
 delete c.fields["Origin Line 1"];ok=ok&&powerStandardCost(c,field,e("Hidrocinese"),e("Construto"))===null;
 const d={fields:{Origin:"Novo Deus",Tier:"A",[field]:"Pirocinese Grau 2","Origin Line 1":"Ascensão Divina: Pirocinese"}};
 ok=ok&&powerStandardCost(d,field,e("Pirocinese"),e("Novo Deus"))===10;
 d.fields.Tier="B";ok=ok&&powerStandardCost(d,field,e("Pirocinese"),e("Novo Deus"))===20;
 d.fields.Tier="A";d.fields["Powers Line 2"]="Pirocinese Grau 1";ok=ok&&powerStandardCost(d,field,e("Pirocinese"),e("Novo Deus"))===null;
 if(!ok)fail("JLU: escolhas explícitas de Origem");else pass("JLU: tradição mágica, elemento de Construto e Ascensão Divina; ausência e duplicidade");
}
checkJluOriginChoices();
function checkJluMartialReview(){
 const source=read("js/jlu-sheet.js"),start=source.indexOf("function martialTraining("),end=source.indexOf("function powerSections(",start);
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const {martialTraining,martialTechniqueInfo,martialChoiceCount}=new Function("refNorm",source.slice(start,end)+";return {martialTraining,martialTechniqueInfo,martialChoiceCount};")(norm);
 const cat=JSON.parse(read("data/jlu-reference-index.json")).entries,entries=cat.filter(martialTraining);
 let ok=entries.length===3,count=0,passives=0;
 for(const e of entries){
  if(e.cost!==6)ok=false;
  for(const s of e.sections){
   const m=martialTechniqueInfo(s);
   if(/^GRAU\s+\d+$/i.test(s.name)){if(m!==null)ok=false;continue;}
   count++;if(!m){ok=false;continue;}
   if(m.passive){passives++;if(m.resolve!==null)ok=false;}
   else if(m.resolve!==[0,1,2,4,6,8][s.grade])ok=false;
  }
 }
 for(let g=1;g<=5;g++)if(martialChoiceCount(g)!==g+1)ok=false;
 const extra=cat.find(e=>norm(e.name)==="treinamento adicional");
 if(extra?.fixedCost!==3||martialTraining(extra)||martialChoiceCount(0)!==null||count!==50||!source.includes('additional?null:schema.fields.find')||!source.includes('martial||s.optionList?"eligible":"current"')||!source.includes('martial?"Grau "+s.grade+" · Elegível para escolha"'))ok=false;
 if(!ok)fail("JLU: revisão de Treinamento Marcial ("+count+" técnicas)");else pass("JLU: 50 técnicas marciais, "+passives+" passivas, custos de ativação por Grau e compra repetível");
}
checkJluMartialReview();
function checkJluSuperpowersOne(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
  ["Absorção De Energia",5,["Reação|1","1 Ação|1","Passiva|null","Livre|0","Ação Livre|null","1 Ação|null","3 Ações|8"]],
  ["Absorção De Poderes",7,["1 Ação|1","1 Ação|1","2 Ações|2","1 Ação|2","Livre|4","Passiva|null","1 Ação|6","Passiva|null","Passiva|null","Reação|8"]],
  ["Aerocinese",5,["Passiva|null","Reação|1","1 Ação|1","2 Ações|2","Reação|2","Passiva|null","2 Ações|4","1 Ação|4","2 Ações|6","3 Ações|8","2 Ações|8"]],
  ["Ataque Supersônico",3,["2 Ações|1","Reação|2","Ação Livre|2","1 Ação|4","1 Ação|6","1 Ação|8"]],
  ["Autossustento",2,Array(5).fill("Passiva|null")],
  ["Aquamancia",4,["2 Ações|1","1 Ação|1","1 Ação|2","2 Ações|2","2 Ações|4","Passiva|null","1 Ação|6","1 Ação|6","3 Ações|8","3 Ações|8"]]
 ];
 let count=0,ok=true;
 for(const [name,price,meta] of specs){
  const e=cat.entries.find(e=>e.name===name&&e.kind==="Poder");
  if(!e||e.cost!==price||!e.reviewedActivation||e.sections.length!==meta.length){ok=false;continue;}
  for(let i=0;i<meta.length;i++){const s=e.sections[i],v=e.builtInEffects[s.name];count++;if(s.activation+"|"+s.resolve!==meta[i]||!v?.text||!v.ranges?.length)ok=false;}
 }
 const e=n=>cat.entries.find(x=>x.name===n),s=(n,k)=>e(n).sections.find(x=>x.name===k);
 if(s("Ataque Supersônico","Impacto Sônico")?.grade!==1||e("Ataque Supersônico").builtInEffects["GRAU 1"]||e("Ataque Supersônico").builtInEffects["Impacto Sônico"]?.heading!==false)ok=false;
 for(const [n,k,label] of [["Absorção De Energia","Aumento Físico","4 de Carga"],["Absorção De Energia","Forma de Energia","6 de Carga"],["Absorção De Energia","Rajada Energética","1 Determinação + Carga (variável)"],["Absorção De Energia","Detonação Total","8 Determinação + Carga (variável)"],["Aquamancia","Respiração Aquática","1 Determinação por alvo"],["Aquamancia","Construtos Aquáticos","2 Determinação + 1 por Rodada adicional de cada função"]])if(s(n,k)?.costLabel!==label)ok=false;
 if(count!==49||!source.includes("e.reviewedActivation")||!source.includes("s.costLabel")||!source.includes("Correntes Ascendentes concede Voo G2"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 80–86");else pass("JLU: 6 Superpoderes, 49 habilidades, ativação e custos específicos (pp. 80–86)");
}
checkJluSuperpowersOne();
function checkJluSuperpowersTwo(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["Campo De Força",3,["1 Ação ou Reação|1","Reação|1","1 Ação|1","1 Ação|2","1 Ação|2","Reação|2","1 Ação|4","1 Ação ou Reação|6","1 Ação|6","2 Ações|8","3 Ações|8"]],
 ["Consciência Cósmica",5,["Passiva|null","1 Ação|1","1 Ação|2","Reação|2","1 Ação|4","Passiva|null","Reação|6","3 Ações|8"]],
 ["Controle Do Equilíbrio",4,["1 Ação|1","Reação|1","1 Ação|2","1 Ação|2","Passiva|null","2 Ações|4","1 Ação|6","2 Ações|6","3 Ações|8"]],
 ["Controle De Feromônios",4,["Passiva|null","2 Ações|1","1 Ação|2","2 Ações|2","2 Ações|2","2 Ações|4","2 Ações|4","2 Ações|6","2 Ações|6","3 Ações|8"]],
 ["Criação Tecnológica",5,["1 Ação|1","1 Ação|1","2 Ações|2","2 Ações|2","2 Ações|2","2 Ações|4","1 Ação|4","2 Ações|6","2 Ações|6","3 Ações|8","3 Ações|8"]],
 ["Criocinese",5,["1 Ação|1","1 Ação|1","Passiva|null","1 Ação|2","1 Ação|2","1 Ação|4","2 Ações|4","2 Ações|6","2 Ações|6","3 Ações|8","2 Ações|8"]]
 ];
 let count=0,options=0,ok=true;
 for(const [name,price,meta] of specs){
 const e=cat.entries.find(x=>x.name===name&&x.kind==="Poder");
 if(!e||e.cost!==price||!e.reviewedActivation){ok=false;continue;}
 const actual=e.sections.filter(s=>!s.optionList);
 if(actual.length!==meta.length)ok=false;
 for(let i=0;i<actual.length;i++){const s=actual[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!e.builtInEffects[s.name]?.text||!e.builtInEffects[s.name]?.ranges?.length)ok=false;}
 for(const s of e.sections.filter(s=>s.optionList)){options++;if(name!=="Criação Tecnológica"||s.name!=="Lista de Aprimoramentos"||s.activation!==null||s.resolve!==null||!e.builtInEffects[s.name]?.text)ok=false;}
 }
 const campo=cat.entries.find(x=>x.name==="Campo De Força");
 for(const n of ["Campo Supremo","Protetor da Cidade"])if(campo.sections.find(x=>x.name===n)?.costLabel!=="8 Determinação; manutenção: 8 por Rodada")ok=false;
 if(count!==60||options!==1||!source.includes('s.optionList?(s.grade?"Grau "+s.grade+" · ":"")+"Opção selecionável, não habilidade independente"')||!source.includes("Campo Reforçado usa Espírito")||!source.includes("Deslizamento Magnético concede Voo G2"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 86–95");else pass("JLU: 6 Superpoderes, 60 habilidades e 1 lista de opções; ativação, custos e manutenção (pp. 86–95)");
}
checkJluSuperpowersTwo();
function checkJluSuperpowersThree(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["Disparo Energético",4,["1 Ação|1","1 Ação|2","2 Ações|4","1 Ação|4","Passiva|null","3 Ações|8"]],
 ["Duplicação",5,["1 Ação|1","Passiva|null","2 Ações|2","Reação|2","Reação|4","2 Ações|4","Ação Livre|0","3 Ações|8"]],
 ["Empatia Animal",3,["Passiva|null","1 Ação|1","1 Ação|2","1 Ação|2","1 Ação|4","1 Ação|6","Passiva|null","1 Ação|8"]],
 ["Elasticidade",5,["Passiva|null","1 Ação|1","1 Ação|1","Reação|0","1 Ação|2","1 Ação|2","1 Ação|4","Livre|4","1 Ação|6","Passiva|null","1 Ação|8","2 Ações|8"]],
 ["Empatia Sombria",3,["Passiva|null","1 Ação|1","1 Ação|null","Passiva|null","2 Ações|4","Reação|6","3 Ações|8"]],
 ["Eletrocinese",5,["1 Ação|1","1 Ação|1","Passiva|null","1 Ação|2","1 Ação|2","2 Ações|4","1 Ação|4","2 Ações|6","2 Ações|6","3 Ações|8","2 Ações|8"]],
 ["Explosão",5,["1 Ação|1","1 Ação|1","1 Ação|2","1 Ação|4","1 Ação|6","3 Ações|8"]]
 ];
 let count=0,ok=true;
 for(const [name,price,meta] of specs){
 const e=cat.entries.find(x=>x.name===name&&x.kind==="Poder");
 if(!e||e.cost!==price||!e.reviewedActivation){ok=false;continue;}
 const actual=e.sections.filter(s=>!/^GRAU\s+\d+$/i.test(s.name));if(actual.length!==meta.length)ok=false;
 for(let i=0;i<actual.length;i++){const s=actual[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!e.builtInEffects[s.name]?.text||!e.builtInEffects[s.name]?.ranges?.length)ok=false;}
 }
 const dup=cat.entries.find(x=>x.name==="Duplicação"),sub=dup.builtInEffects["Substituição Tática"],sur=dup.builtInEffects["Sobrevivência da Consciência"];
 if(sub.text.includes("Sobrevivência da Consciência")||!sur?.text.includes("10 de Determinação")||sur.page!==96||dup.sections.find(x=>x.name==="Sobrevivência da Consciência")?.grade!==3)ok=false;
 const s=(n,k)=>cat.entries.find(x=>x.name===n).sections.find(x=>x.name===k);
 if(s("Elasticidade","Alcance Esticado")?.costLabel!=="1 Determinação + 1 por Rodada de manutenção"||s("Empatia Sombria","Absorver a Dor")?.resolve!==null||!s("Empatia Sombria","Absorver a Dor")?.costLabel?.includes("Especial")||s("Duplicação","Absorção de Memória")?.resolve!==0)ok=false;
 if(count!==58||!source.includes("exclusivamente contra Dano Físico")||!source.includes("substituem outras penalidades de ataques múltiplos"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 95–103");else pass("JLU: 7 Superpoderes, 58 habilidades, recuperação de habilidade omitida, custos especiais (pp. 95–103)");
}
checkJluSuperpowersThree();
function checkJluSuperpowersFour(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["Força De Aceleração",12,["Passiva|null","1 Ação|6","1 Ação|1","1 Ação|1","Passiva|null","1 Ação|2","1 Ação|2","1 Ação de Movimento|4","1 Ação|4","Reação|4","1 Ação|6","Reação|8","3 Ações|8","2 Ações|8"]],
 ["Forma Gigante",5,["1 Ação|2","Passiva|null","1 Ação|4","1 Ação|6","Passiva|null"]],
 ["Forma Minúscula",4,["Ação Livre (durante seu Turno)|1","Passiva|null","Passiva|null","1 Ação|2","1 Ação|4","3 Ações|6","3 Ações|8"]],
 ["Presas/Garras",4,["Passiva|null","1 Ação|1","1 Ação|2","Passiva|null","1 Ação|6","Passiva|null","3 Ações|8"]],
 ["Geocinese",5,["1 Ação|1","Reação|1","Passiva|null","1 Ação|2","2 Ações|2","1 Ação|2","1 Ação|4","2 Ações|4","1 Ação|6","2 Ações|6","3 Ações|8"]]
 ];
 let count=0,ok=true;const e=n=>cat.entries.find(x=>x.name===n&&x.kind==="Poder"),s=(n,k)=>e(n).sections.find(x=>x.name===k);
 for(const [name,price,meta] of specs){
 const entry=e(name);if(!entry||entry.cost!==price||!entry.reviewedActivation){ok=false;continue;}
 const actual=entry.sections.filter(s=>!s.optionList);if(actual.length!==meta.length)ok=false;
 for(let i=0;i<actual.length;i++){const s=actual[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!entry.builtInEffects[s.name]?.text||!entry.builtInEffects[s.name]?.ranges?.length)ok=false;}
 }
 if(!s("Força De Aceleração","Usando a Força de Aceleração")?.ruleNote||s("Forma Gigante","Gigantificação")?.costLabel!=="2 Determinação + 1 ao final de cada Turno (3 na primeira Rodada)"||s("Geocinese","Sentido Sísmico")?.costLabel!=="Passiva; alternativa: 2 Ações + 4 Determinação"||s("Duplicação","Absorção de Memória")?.costLabel!=="Sem custo de Determinação (p. 71)")ok=false;
 if(count!==44||!source.includes("Regra geral do Poder — não é habilidade independente")||!source.includes("Gigantificação ativa"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 103–110");else pass("JLU: 5 Superpoderes, 44 habilidades, regra geral, custos e Força de Aceleração");
}
checkJluSuperpowersFour();
function checkJluSuperpowersFive(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["Hidrocinese",5,["1 Ação|1","1 Ação|1","Passiva|null","Reação|2","1 Ação|2","2 Ações|4","1 Ação|4","2 Ações|6","2 Ações|6","2 Ações|8"]],
 ["Ilusionismo",4,["1 Ação|1","1 Ação|1","1 Ação|2","1 Ação|2","2 Ações|4","Passiva|null","Reação|4","Passiva|null","3 Ações|6","3 Ações|8"]],
 ["Intangibilidade",6,["1 Ação|1","1 Ação|2","1 Ação|4","Passiva|null","1 Ação|8"]],
 ["Invisibilidade",5,["1 Ação|1","1 Ação|2","1 Ação|3","Passiva|null","Passiva|null","Passiva|null","1 Ação|8"]],
 ["Invulnerabilidade",12,["Passiva|null","Reação|1","Reação|2","Passiva|null","2 Ações convertidas em 1 Reação|6","Passiva|null"]],
 ["Fotocinese",5,["1 Ação|1","1 Ação|1","Passiva|null","1 Ação|2","Reação|2","2 Ações|4","1 Ação|4","1 Ação|6","2 Ações|6","1 Ação|8","3 Ações|8"]],
 ["Manipulação De Densidade",6,["1 Ação|1","Passiva|null","1 Ação|2","1 Ação|2","1 Ação|4","1 Ação|4","1 Ação|6","Reação|4","2 Ações|8","2 Ações|8"]],
 ["Manipulação De Gravidade",6,["1 Ação|1","Reação|2","2 Ações|2","1 Ação|4","2 Ações|4","1 Ação|6","1 Ação|6","2 Ações|8","Reação|8"]]
 ];
 let count=0,ok=true;const e=n=>cat.entries.find(x=>x.name===n&&x.kind==="Poder"),s=(n,k)=>e(n).sections.find(x=>x.name===k);
 for(const [name,price,meta] of specs){
 const entry=e(name);if(!entry||entry.cost!==price||!entry.reviewedActivation){ok=false;continue;}
 if(entry.sections.length!==meta.length)ok=false;
 for(let i=0;i<entry.sections.length;i++){const s=entry.sections[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!entry.builtInEffects[s.name]?.text||!entry.builtInEffects[s.name]?.ranges?.length)ok=false;}
 }
 const d=e("Manipulação De Densidade"),c=d.builtInEffects["Compartilhamento de Massa"],a=d.builtInEffects["Âncora de Deslocamento"];
 if(c.text.includes("Âncora de Deslocamento")||!a?.text.startsWith("Ativação: Reação Custo: 4 de Determinação")||a.page!==117||s(d.name,"Âncora de Deslocamento")?.grade!==4||a.ranges[0].y1!==350)ok=false;
 const phase=e("Intangibilidade");if(phase.builtInEffects["GRAU 1"]||phase.builtInEffects["Fase Vibracional"]?.heading!==false||s(phase.name,"Fase Vibracional")?.grade!==1)ok=false;
 for(const [n,k,label] of [["Ilusionismo","Criar Ilusão","1 Determinação de ativação; 1 por Rodada enquanto ativa"],["Ilusionismo","Cenário Imersivo","4 Determinação; manutenção 1 por Rodada"],["Ilusionismo","Exército de Reflexos","6 Determinação; manutenção 3 por Rodada"],["Intangibilidade","Intangibilidade Sustentada","2 Determinação apenas na ativação"]])if(s(n,k)?.costLabel!==label)ok=false;
 if(count!==68||!source.includes("Corpo de Aço: bônus permanente")||!source.includes("não uma aquisição permanente"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 110–119");else pass("JLU: 8 Superpoderes, 68 habilidades, manutenção, Fase Vibracional e Âncora de Deslocamento (pp. 110–119)");
}
checkJluSuperpowersFive();
function checkJluSuperpowersSix(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["A Matriz Nuclear",15,["1 Ação|1","1 Ação|1","1 Ação|2","1 Ação|1","1 Ação|4","1 Ação|4","Reação|6","Passiva|null","3 Ações|8"]],
 ["O Verde",5,["Passiva|null","1 Ação|1","1 Ação|1","1 Ação|2","3 Ações|4","1 Ação|4","Passiva|null","3 Ações|8","3 Ações|8"]],
 ["Manipulação De Sombras",4,["Ação de Movimento|1","1 Ação|1","1 Ação|2","Reação|2","1 Ação|3","2 Ações|4","2 Ações|6","2 Ações|8"]],
 ["Magnetismo",5,["1 Ação|1","Reação|1","1 Ação|2","1 Ação|2","1 Ação|4","2 Ações|4","2 Ações|6","3 Ações|8"]],
 ["Manipulação Climática",6,["1 Ação|1","Reação|1","1 Ação|2","1 Ação|2","Passiva|null","2 Ações|4","3 Ações|6","3 Ações|6","3 Ações|8"]],
 ["Manipulação Cronal",12,["Passiva|null","2 Ações|2","1 Ação|2","Reação|2","1 Ação|4","2 Ações|4","2 Ações|6","2 Ações|6","1 Ação|4","2 Ações|6","3 Ações|8","2 Ações|8"]]
 ];
 let count=0,ok=true;const e=n=>cat.entries.find(x=>x.name===n&&x.kind==="Poder"),s=(n,k)=>e(n).sections.find(x=>x.name===k);
 for(const [name,price,meta] of specs){
 const entry=e(name);if(!entry||entry.cost!==price||!entry.reviewedActivation){ok=false;continue;}
 const actual=entry.sections.filter(s=>!s.ruleNote);if(actual.length!==meta.length)ok=false;
 for(let i=0;i<actual.length;i++){const s=actual[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!entry.builtInEffects[s.name]?.text||!entry.builtInEffects[s.name]?.ranges?.length)ok=false;}
 }
 if(!s("A Matriz Nuclear","BENEFÍCIOS DA MATRIZ")?.ruleNote||s("Magnetismo","Domo Magnético")?.costLabel!=="6 Determinação; manutenção: 6 por Rodada"||!s("Manipulação De Sombras","Passo Umbral")?.costLabel?.includes("Condição")||!s("Manipulação Cronal","Salto no Fluxo")?.costLabel?.includes("Condição"))ok=false;
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const grade=x=>Number(norm(x).match(/\b(?:grau|g)\s*([1-5])\b/)?.[1])||null;
 const passive=new Function("refNorm","refGrade",source.slice(source.indexOf("function permanentBonuses("),source.indexOf("function recalc("))+";return permanentBonuses;")(norm,grade);
 for(let g=1;g<=5;g++){
 const f={"Powers Line 1":"Manipulação Cronal Grau "+g,"Powers Line 2":"Manipulação Cronal Grau "+g,"Attribute Total 3":"6","Attribute Total 5":"3",Archetype:"O Gênio"};
 if(passive(f).cronalInitiative!==g)ok=false;
 }
 if(!source.includes("(bonus.speedConflict?0:bonus.initiative)+bonus.cronalInitiative"))ok=false;
 if(count!==55||!source.includes("Restrição Orgânica: transmutação direta")||!source.includes("Conexão Natural: em contato com natureza"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 119–127");else pass("JLU: 6 Superpoderes, 55 habilidades, benefícios condicionais e Iniciativa Cronal nos 5 Graus");
}
checkJluSuperpowersSix();
function checkJluSuperpowersSeven(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["Metamorfose Corporal",4,["Passiva|null","1 Ação|1","Livre|2","1 Ação|2","1 Ação|4","Reação|4","Reação|6","3 Ações|6","2 Ações|8"]],
 ["Superforça",3,["Passiva|null","1 Ação|1","1 Ação|2","1 Ação|4","1 Ação|2","1 Ação|6","1 Ação|8"]],
 ["Resistência Aprimorada",3,["Passiva|null","2 Ações|1","Passiva|null","Reação|4","Passiva|null","Reação|0"]],
 ["Precognição",5,["Passiva|null","Passiva|null","Livre|2","Passiva|null","Reação|4","Reação|6","Reação|8"]],
 ["Velocidade Sobre-Humana",3,["Passiva|null","Passiva|null","Reação|2","1 Ação|2","Passiva|null","1 Ação|4","2 Ações|6","Reação|6","3 Ações|8"]],
 ["Voo",4,["1 Ação|1","Passiva|null","Passiva|null","Reação|1","2 Ações|4","2 Ações|6","1 Ação|4","3 Ações|6","2 Ações|8","Passiva|null"]],
 ["Portais",5,["1 Ação|1","Passiva|null","1 Ação|2","1 Ação|4","2 Ações|4","3 Ações + 1 Rodada|6","3 Ações|8"]]
 ];
 let count=0,ok=true;const e=n=>cat.entries.find(x=>x.name===n&&x.kind==="Poder"),s=(n,k)=>e(n).sections.find(x=>x.name===k);
 for(const [name,price,meta] of specs){
 const entry=e(name);if(!entry||entry.cost!==price||!entry.reviewedActivation){ok=false;continue;}
 const actual=entry.sections.filter(s=>!/^GRAU\s+\d+$/i.test(s.name));if(actual.length!==meta.length)ok=false;
 for(let i=0;i<actual.length;i++){const s=actual[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!entry.builtInEffects[s.name]?.text||!entry.builtInEffects[s.name]?.ranges?.length)ok=false;}
 }
 if(s("Metamorfose Corporal","Dispersão Gasosa")?.costLabel!=="6 Determinação; manutenção 1 por Rodada"||s("Resistência Aprimorada","Titã Indomável")?.resolve!==0||!s("Precognição","Futuro Possível")?.costLabel?.includes("Condição"))ok=false;
 if(count!==55||!source.includes("redação ambígua sobre +2 fixo ou +2 por Grau")||!source.includes("interpretação atual em revisão"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 127–134");else pass("JLU: 7 Superpoderes, 55 habilidades, custos especiais, movimento e iniciativa situacional");
}
checkJluSuperpowersSeven();
function checkJluSuperpowersEight(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["Supersalto",2,["1 Ação|1","1 Ação|2","Passiva|null","Ação Livre|4","3 Ações|8"]],
 ["Oniromancia",5,["1 Ação|1","1 Ação|1","1 Ação|2","2 Ações|2","2 Ações|4","1 Ação|4","3 Ações|6","1 Ação|6","3 Ações|8"]],
 ["Simbiose Urbana",4,["Passiva|null","1 Ação|1","1 Ação|2","3 Ações|4","1 Ação|4","2 Ações|4","2 Ações|6","2 Ações|8"]],
 ["Tecnopatia",5,["Passiva|null","1 Ação|1","1 Ação|2","1 Ação|2","Passiva|null","2 Ações|4","2 Ações|6","Passiva|null","3 Ações|8"]]
 ];
 let count=0,ok=true;const e=n=>cat.entries.find(x=>x.name===n&&x.kind==="Poder"),s=(n,k)=>e(n).sections.find(x=>x.name===k);
 for(const [name,price,meta] of specs){
 const entry=e(name);if(!entry||entry.cost!==price||!entry.reviewedActivation){ok=false;continue;}
 if(entry.sections.length!==meta.length)ok=false;
 for(let i=0;i<entry.sections.length;i++){const s=entry.sections[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!entry.builtInEffects[s.name]?.text||!entry.builtInEffects[s.name]?.ranges?.length)ok=false;}
 }
 const sense=e("Sentidos Aprimorados");
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const start=source.indexOf("function powerKit("),end=source.indexOf("function refMatch(",start);
 const {senseChoice,powerStandardCost,SENSE_CHOICES}=new Function("refNorm",source.slice(start,end)+";return {senseChoice,powerStandardCost,SENSE_CHOICES};")(norm);
 const origin=n=>cat.entries.find(x=>x.name===n&&x.kind==="Origem");
 const field="Powers Line 1",meta=origin("Metahumano"),human=origin("Humano"),animal=origin("Meta-Animal");if(!meta||!human||!animal)ok=false;
 const options=SENSE_CHOICES.flatMap(v=>v.choices.map(name=>({name,group:v.name,price:v.price})));
 for(const v of options){
 for(let g=1;g<=5;g++){
 const f={fields:{Origin:"Metahumano",Tier:"A",[field]:"Sentidos Aprimorados · "+v.group+": "+v.name+" · Grau "+g}};
 if(senseChoice(f.fields[field])?.price!==v.price||powerStandardCost(f,field,sense,meta)!==v.price*g)ok=false;
 f.kitCredit={field,origin:"Metahumano",name:sense.name};if(powerStandardCost(f,field,sense,meta)!==v.price*(g-1))ok=false;
 delete f.kitCredit;if(powerStandardCost(f,field,sense,human)!==null)ok=false;
 }
 }
 if(sense.cost!==null||options.length!==12||sense.sections.length!==3||sense.sections.some(x=>!x.ruleNote||!x.costLabel||!sense.builtInEffects[x.name]?.text)||senseChoice("Sentidos Aprimorados Grau 2")!==null||senseChoice("Sentidos Aprimorados Visão Especial Sonar Grau 2")!==null)ok=false;
 const f={fields:{Origin:"Meta-Animal",Tier:"B",[field]:"Sentidos Aprimorados · AUDIÇÃO ESPECIAL: Sonar · Grau 2"},originGrants:{"Meta-Animal:Poder:Presas/Garras|Sentidos Aprimorados":"Sentidos Aprimorados"}};
 if(powerStandardCost(f,field,sense,animal)!==2)ok=false;
 if(s("Supersalto","Cratera de Impacto")?.resolve!==4||!s("Simbiose Urbana","Restauração Urbana")?.costLabel?.includes("Condição")||!s("Oniromancia","A Realidade é um Sonho")?.costLabel?.includes("Espírito"))ok=false;
 if(count!==31||!source.includes("senseSelect.onchange=showSections")||!source.includes("custo manual existente preservado"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 134–140");else pass("JLU: 5 Superpoderes, 31 habilidades, 12 modalidades sensoriais, 60 combinações de Grau, custos e crédito");
}
checkJluSuperpowersEight();
function checkJluSuperpowersNine(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["Teletransporte",5,["Passiva|null","1 Ação de Movimento|1","1 Ação|1","1 Ação|2","Reação|2","3 Ações|4","1 Ação|4","2 Ações|6","2 Ações|6","3 Ações|8"]],
 ["Telepatia",4,["1 Ação|1","Ação Livre|1","1 Ação|2","1 Ação|2","1 Ação|4","1 Cena|4","1 Ação|4","2 Ações|6","Reação|6","3 Ações|8"]],
 ["Telecinese",4,["Ação Livre|1","1 Ação|1","1 Ação|2","1 Ação|2","Reação|4","3 Ações|4","1 Ação|6","2 Ações|8"]],
 ["Pirocinese",5,["1 Ação|2","2 Ações|2","Reação|2","2 Ações|4","2 Ações|4","1 Ação|2","Ação Livre|null","1 Ação|3","1 Ação|4","2 Ações|4","3 Ações|8"]],
 ["Radiocinese",5,["1 Ação|1","1 Ação|3","2 Ações|3","2 Ações|2","Reação|3","1 Ação|2","Passiva|null","2 Ações|4","1 Ação|6","1 Ação|6","3 Ações|8"]]
 ];
 let count=0,ok=true;const e=n=>cat.entries.find(x=>x.name===n&&x.kind==="Poder"),s=(n,k)=>e(n).sections.find(x=>x.name===k);
 for(const [name,price,meta] of specs){
 const entry=e(name);if(!entry||entry.cost!==price||!entry.reviewedActivation){ok=false;continue;}
 if(entry.sections.length!==meta.length)ok=false;
 for(let i=0;i<entry.sections.length;i++){const s=entry.sections[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!entry.builtInEffects[s.name]?.text||!entry.builtInEffects[s.name]?.ranges?.length)ok=false;}
 }
 const m=e("Mimetismo Animal");
 const expected=[["Garras da Fera (Adaptação)",1],["Couro Reforçado (Adaptação)",1],["Força do Urso (Adaptação)",1],["Agilidade Felina (Adaptação)",1],["Asas da Águia (Adaptação)",2],["Sentidos de Predador (Adaptação)",2],["Forma Aquática (Adaptação)",3],["Forma de Enxame (Adaptação)",3],["Tamanho Colossal",4],["Biologia Alienígena",5]];
 if(m.cost!==3||m.sections.length!==10||!m.reviewedActivation)ok=false;
 for(const [i,[name,g]] of expected.entries()){const a=m.sections[i],v=m.builtInEffects[name];if(a?.name!==name||a.grade!==g||!a.optionList||!a.adaptation||a.resolve!==null||a.activation!==null||a.costLabel!=="1 Determinação por adaptação; duração: Cena"||!v?.text||!v.ranges?.length)ok=false;}
 for(const [a,b] of [["Garras da Fera (Adaptação)","Couro Reforçado (Adaptação)"],["Força do Urso (Adaptação)","Agilidade Felina (Adaptação)"],["Forma Aquática (Adaptação)","Forma de Enxame (Adaptação)"]])if(m.builtInEffects[a].text.includes(b)||m.builtInEffects[b].page!==143||m.builtInEffects[b].end!==143)ok=false;
 if(!s("Pirocinese","Esquentar as Coisas")?.costLabel.includes("Marcar 1 Condição")||!s("Teletransporte","Teletransporte de Resgate")?.costLabel.includes("Condição")||count!==50||!source.includes("Adaptação selecionável (não é bônus permanente)")||!source.includes("O texto não especifica duração"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 140–147");else pass("JLU: 6 Superpoderes, 50 habilidades, 10 adaptações, 3 entradas recuperadas e custos especiais");
}
checkJluSuperpowersNine();
function checkJluSuperpowersTen(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")),source=read("js/jlu-sheet.js");
 const specs=[
 ["Projeção Espiritual",5,["Passiva|null","1 Ação|1","1 Ação|2","Passiva|null","2 Ações|4","Passiva (enquanto Usurpar estiver ativo)|null","2 Ações|6","1 Ação|6","3 Ações|8","Ação Livre|0"]],
 ["Regeneração",6,["Passiva|null","Passiva|null","1 Ação|3","Passiva|null","Passiva|null"]],
 ["Restauração",5,["1 Ação|1","1 Ação|2","2 Ações|4","2 Ações|6","3 Ações|8"]],
 ["Hiperosmia",3,["Passiva|null","1 Ação|1","Passiva|null","1 Ação|2","2 Ações|3","Reação|4","Passiva|null","1 Ação|6","3 Ações|8"]],
 ["Supersopro",4,["1 Ação|1","1 Ação; Reação para salvar alvo em queda|2","1 Ação|4","1 Ação|4","3 Ações|8"]],
 ["Toxinas",4,["1 Ação|1","Passiva|null","2 Ações|2","1 Ação|4","1 Ação|6","3 Ações|8"]]
 ];
 let count=0,ok=true;const e=n=>cat.entries.find(x=>x.name===n&&x.kind==="Poder"),s=(n,k)=>e(n).sections.find(x=>x.name===k);
 for(const [name,price,meta] of specs){
 const entry=e(name);if(!entry||entry.cost!==price||!entry.reviewedActivation){ok=false;continue;}
 if(entry.sections.length!==meta.length)ok=false;
 for(let i=0;i<entry.sections.length;i++){const s=entry.sections[i];count++;if(s.activation+"|"+s.resolve!==meta[i]||!entry.builtInEffects[s.name]?.text||!entry.builtInEffects[s.name]?.ranges?.length)ok=false;}
 }
 const proj=e("Projeção Espiritual");
 if(s(proj.name,"Espírito Errante")?.resolve!==0||!s(proj.name,"Domínio Absoluto")?.costLabel?.includes("em caso de falha")||!s(proj.name,"Usurpar")?.costLabel?.includes("Elo Espiritual ativo")||e("Toxinas").end!==153||count!==40||!source.includes("não a cada Turno"))ok=false;
 if(!ok)fail("JLU: Superpoderes pp. 147–153");else pass("JLU: 6 Superpoderes, 40 habilidades, requisitos de possessão e recuperação por Rodada nos 5 Graus");
}
checkJluSuperpowersTen();

function checkJluMagicTechnologyReview(){
 const entries=JSON.parse(read("data/jlu-reference-index.json")).entries;
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const entry=n=>entries.find(e=>norm(e.name)===norm(n));
 const source=read("js/jlu-sheet.js"),start=source.indexOf("function powerKit("),end=source.indexOf("function refMatch(",start);
 const {powerPurchaseReview}=new Function("refNorm",source.slice(start,end)+";return {powerPurchaseReview};")(norm);
 const assert=(condition,message)=>{if(!condition)throw Error(message);};
 try{
  const occult=entry("Artes Ocultas");
  for(const [fields,allowed] of [[{},false],[{"KNOWLEDGE 1":"Ocultismo"},true],[{"Knowledge 9":"OCULTISMO"},true],[{"KNOWLEDGE 1":"Tecnologia"},false],[{"Powers Line 1":"Ocultismo"},false],[{"KNOWLEDGE COST 1":"Ocultismo"},false],[{"KNOWLEDGE 1":"Sem Ocultismo"},false]]){
   assert(!powerPurchaseReview({fields},occult,null)===allowed,"Requisito Ocultismo");
  }
  for(const [name,count] of [["Feitiçaria",26],["Pacto das Trevas",15]]){
   const e=entry(name),abilities=e.sections.filter(s=>!/^GRAU /.test(s.name));
   assert(e.cost===6&&e.reviewedActivation&&abilities.length===count,name);
   for(const s of abilities)assert(s.resolve===[0,1,2,4,6,8][s.grade]&&!!s.activation&&!!e.builtInEffects[s.name]?.text,s.name);
  }
  assert(occult.sections.filter(s=>s.optionList).length===16,"Rituais selecionáveis");
  for(const s of occult.sections.filter(s=>!/^GRAU /.test(s.name)))assert(!!occult.builtInEffects[s.name]?.text,s.name);
  for(const [name,cost] of [["Aliado Robótico",4],["Arma de Energia",4],["Exoesqueleto",8],["Esferas Tecnológicas",4],["Mochila a Jato",4],["Mecha Gigante",10]]){
   const e=entry(name);
   assert(e.cost===cost&&e.reviewedActivation,name);
   for(const s of e.sections)assert(!!e.builtInEffects[s.name]?.text,s.name);
  }
  const section=(n,s)=>entry(n).sections.find(x=>x.name===s);
  assert(section("Esferas Tecnológicas","Modo Defesa").activation==="Ação Livre","Modo Defesa");
  assert(section("Mecha Gigante","Protocolo de Ancoragem").resolve===8&&section("Mecha Gigante","Protocolo de Ancoragem").costLabel.includes("5 por Rodada"),"Ancoragem");
  pass("JLU: requisito Ocultismo, 62 habilidades/rituais de Magia e seis Tecnologias");
 }catch(e){fail("JLU Magia/Tecnologia: "+e.message);}
}
checkJluMagicTechnologyReview();

function checkJluFinalArtifacts(){
 const entries=JSON.parse(read("data/jlu-reference-index.json")).entries;
 const e=n=>entries.find(x=>x.name===n&&x.kind==="Poder");
 const sec=(n,k)=>e(n).sections.find(x=>x.name===k);
 let ok=true,count=0;
 for(const [n,c] of [["Tridente De Poseidon",10],["Orbe De Rá",12],["Pedra Filosofal",15],["Totem Tantu",12],["O Escaravelho",15],["Equipamento Único",null]]){
  const v=e(n);if(!v||v.cost!==c||!v.reviewedActivation){ok=false;continue;}
  for(const s of v.sections){count++;if(!v.builtInEffects[s.name]?.text)ok=false;}
 }
 if(count!==18||sec("Tridente De Poseidon","Explosão das Águas")?.resolve!==2||sec("Orbe De Rá","Escudo Metamórfico")?.activation!=="Reação"||sec("Orbe De Rá","Escudo Metamórfico")?.resolve!==2||sec("Pedra Filosofal","Transmutação Irrestrita")?.resolve!==4||sec("Pedra Filosofal","Transmutação Irrestrita")?.activation!=="2 Ações"||sec("O Escaravelho","Ativando o Escaravelho")?.activation!=="3 Ações"||!sec("O Escaravelho","Ativando o Escaravelho")?.costLabel.includes("1 Determinação por Rodada"))ok=false;
 if(ok)pass("JLU: seis Artefatos finais, 18 registros, custos e exceções (pp. 180–182)");else fail("JLU: Artefatos finais pp. 180–182");
}
checkJluFinalArtifacts();

function checkJluKnowledgeReview(){
 const entries=JSON.parse(read("data/jlu-reference-index.json")).entries.filter(e=>e.kind==="Conhecimento");
 const expected={
 "Acadêmico":["Conhecimento Acadêmico","Contato na Área","Respeito dos Pares"],
 "Acrobacia":["Escalada","Salto Acrobático","Corrida Livre"],
 "Artes":["Performance Inspiradora","Arte Incomparável","Performance Curativa"],
 "Ciências Biológicas":["Análise Forense","Síntese Rápida","Gene Metahumano"],
 "Mundo Corporativo":["Recursos Ilimitados","Guerra Burocrática","Advogados de Plantão"],
 "Diplomacia":["Etiqueta Universal","Negociador","Imunidade Diplomática"],
 "Engenharia":["Engenheiro de Campo","Planta do Lugar","Equipamento Improvisado"],
 "Espionagem":["Mestre do Disfarce","Documentos Falsos","Memória Eidética"],
 "Estratégia":["Plano B","Manobra Número 52!","Análise Tática"],
 "Investigação":["Lupa na Mão","Você Não Aguenta a Verdade!","Tenho um Palpite"],
 "Liderança":["Em Formação!","Comigo!","Controlem a Situação!"],
 "Medicina":["Primeiros Socorros","Médico de Campo","Eu Sou o Cirurgião"],
 "Mundo do Crime":["Eu Conheço um Cara","Linguagem das Ruas","Rota de Fuga"],
 "Ocultismo":["Mente Arcana","Faro Mágico","Amuleto Mágico"],
 "Pilotagem":["Piloto de Fuga","Manobra Arriscada","Cavalo de Pau Heroico"],
 "Psicologia":["Leitura Comportamental","Gatilho Emocional","Sessão Terapêutica"],
 "Subterfúgio":["Passar Batido","Escapista","Golpe Desprevenido"],
 "Sobrevivência":["Faro de Caçador","Encontrar Abrigo","Camuflagem Natural"],
 "Tecnologia":["Hacker","Rato de Tecnologia","Apetrecho Tecnológico"]
 };
 let ok=entries.length===19;
 for(const [name,names] of Object.entries(expected)){
  const e=entries.find(x=>x.name===name);
  if(!e||e.fixedCost!==4||e.page<183||e.page>188||e.sections.length!==3||e.sections.some((s,i)=>s.name!==names[i]||s.grade!=null||!s.summary))ok=false;
 }
 if(ok)pass("JLU: 19 Conhecimentos, 57 habilidades, 4 PAX por Conhecimento e ausência de Graus (pp. 182–188)");else fail("JLU: catálogo de Conhecimentos pp. 182–188");
}
checkJluKnowledgeReview();

function checkJluTraitLimitationReview(){
 const cat=JSON.parse(read("data/jlu-reference-index.json")).entries;
 const traits=cat.filter(e=>e.kind==="Traço"),limits=cat.filter(e=>e.kind==="Limitação");
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const source=read("js/jlu-sheet.js"),start=source.indexOf("function traitPurchaseReview("),end=source.indexOf("function powerPurchaseReview(",start);
 const review=new Function("refNorm",source.slice(start,end)+";return traitPurchaseReview;")(norm);
 let ok=traits.length===36&&limits.length===26&&traits.filter(e=>e.fixedCost===4).length===13&&traits.filter(e=>e.fixedCost===6).length===14&&traits.filter(e=>e.fixedCost===12).length===9;
 for(const e of [...traits,...limits])if(!e.summary||e.page<189||e.page>197)ok=false;
 if(limits.some(e=>e.fixedCost!=null||e.cost!=null))ok=false;
 for(const [name,fields,origin,allowed] of [
 ["Atirador Nato",{},null,false],["Atirador Nato",{"Powers Line 1":"Atirador Grau 1"},null,true],
 ["Magia Falada",{},null,false],["Magia Falada",{"Powers Line 1":"Feitiçaria Grau 1"},null,true],
 ["Motorista Fantástico",{},null,false],["Motorista Fantástico",{"Knowledge 9":"Pilotagem"},null,true],
 ["Fama",{Tier:"D"},null,false],["Fama",{Tier:"C"},null,true],
 ["Metalutador",{},"Humano",false],["Metalutador",{},"Metahumano",true],
 ["Força Interior",{},"Metahumano",false],["Força Interior",{},"Humano",true],
 ["Intelecto Brilhante",{"Attribute Base 5":"6"},null,false],["Intelecto Brilhante",{"Attribute Base 5":"9"},null,true]
 ])if(!review({fields},{name},origin?{name:origin}:null)!==allowed)ok=false;
 if(ok)pass("JLU: 36 Traços, 26 entradas de Limitação e 14 cenários de pré-requisitos");else fail("JLU: Traços e Limitações pp. 188–197");
}
checkJluTraitLimitationReview();

function checkJluEquipmentReview(){
 const entries=JSON.parse(read("data/jlu-reference-index.json")).entries.filter(e=>e.kind==="Equipamento");
 const expected={"Armas Marciais":1,"Armas à Distância":1,"Ampliação de alcance":5,"Kryptonita":10,"Metal Enésimo":5,"Promécio":7,"Armadura Amazona":4,"Armadura de Batalha de Apokolips":5,"Traje Reforçado com Kevlar":2,"Armadura de Promécio":4,"Armadura de Metal Enésimo":6,"Arpéu":1,"Bomba Adesiva":1,"Bombas de Fumaça":1,"Gás do Sono":1,"Holograma Pessoal":1,"Kit Médico":1,"Máscara Alteradora":1,"P.E.M. (Pulso Eletromagnético)":1,"Rastreador":1,"Respirador":1,"Sequenciador Criptográfico":1};
 let ok=entries.length===22&&entries.filter(e=>e.category==="Apetrecho").length===11&&entries.filter(e=>e.category==="Armadura").length===5;
 for(const [n,c] of Object.entries(expected)){const e=entries.find(e=>e.name===n);if(!e||e.fixedCost!==c||e.cost!=null||e.page<69||e.end>71||!e.summary||e.sections.length!==0)ok=false;}
 const source=read("js/jlu-sheet.js");
 if(!source.includes("<option>Equipamento</option>")||!source.includes("Uma armadura por vez; incompatível com Exoesqueleto")||!source.includes("3 usos, recarregados no começo de cada Edição")||!source.includes("resultado 1 esgota a munição"))ok=false;
 if(ok)pass("JLU: 22 Equipamentos, custos, categorias e restrições consultivas (pp. 69–71)");else fail("JLU: catálogo de Equipamentos pp. 69–71");
}
checkJluEquipmentReview();






function checkJluModifiers(){
 const source=read("js/jlu-sheet.js");
 const start=source.indexOf("function permanentBonuses("),end=source.indexOf("function recalc(",start);
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const grade=x=>Number(norm(x).match(/\b(?:grau|g)\s*([1-5])\b/)?.[1])||null;
 const calc=new Function("refNorm","refGrade",source.slice(start,end)+";return permanentBonuses;")(norm,grade);
 const b=calc({"Powers Line 1":"Superforça Grau 2","Powers Line 2":"Resistência Aprimorada G3","Powers Line 3.0":"Velocidade Sobre-Humana G2","Powers Line 3.1":"Superforça G1"});
 if(b.power!==4||b.resistance!==6||b.defense!==3||b.rd!==3||b.initiative!==5)fail("JLU: bônus passivos");else pass("JLU: bônus passivos sem duplicidade");
}
checkJluModifiers();

function checkJluLiveTotals(){
 const source=read("js/jlu-sheet.js");
 const start=source.indexOf("function recalc()"),end=source.indexOf("function validateSheet(",start);
 const f={Tier:"D","Resolve Base":"12","Resolve Mod":"0","Damage Dice":"D6","Damage Stat":"1","PAX TOTAL":"40","Attribute Modifier 1":"4","Attribute Base 2":"3","Attribute Base 4":"3","Attribute Modifier 4":"2","Attribute Base 6":"3"};
 const sheet={fields:f};
 const run=new Function("activeSheet","trim","num","TIER_RULES","permanentBonuses","schema","validateSheet","exoForceReview",source.slice(start,end)+";recalc();");
 run(()=>sheet,x=>String(x??"").trim(),x=>Number(x)||0,{D:{attack:1,defense:15,die:"D6",resolve:12}},()=>({power:0,resistance:0,defense:0}),{fields:[]},()=>[],()=>({exempt:false,warning:""}));
 const expected={"Attribute Total 1":"4","Attribute Total 2":"3","Attribute Total 3":"0","Attribute Total 4":"5","Attribute Total 5":"0","Attribute Total 6":"3","Resolve Spirit":"8","Resolve Total":"20","Attack Total":"4","Defense Total":"15","Block Total":"20","Dodge Total":"15","Damage Total":"1d6 + 4"};
 for(const [k,v] of Object.entries(expected))if(f[k]!==v)fail("JLU: "+k+" esperado "+v+" recebido "+f[k]);
 if(!source.includes("syncCalculatedOverlay(name,w,value)")||!read("css/jlu-sheet.css").includes(".jlu-calculated-live"))fail("JLU: camada de totais ausente");
 else pass("JLU: somas reproduzidas dos prints e camada visual integrada");
}
checkJluLiveTotals();

function checkJluTierSHistory(){
 const src=read("js/jlu-sheet.js"),api=read("api/jlu-sheets.js");
 const start=src.indexOf("function validTierSHistory("),end=src.indexOf("function validateSheet(",start);
 const {validTierSHistory,attributePurchaseCost}=new Function(src.slice(start,end)+";return {validTierSHistory,attributePurchaseCost};")();
 let ok=true;
 for(const [base,tier,prior,want] of [[3,"D",null,5],[18,"A",null,30],[3,"S",0,10],[21,"S",0,70],[24,"S",0,80],[24,"S",6,50],[21,"S",6,40],[12,"S",4,20],[24,"S",null,45],[21,"S",null,35],[0,"S",0,0]])if(attributePurchaseCost(base,tier,prior)!==want)ok=false;
 for(const [value,want] of [[[0,1,2,3,4,6],true],[[0,0,0,0,0,7],false],[[0,0,0,0,0,"1"],false],[[0,0,0,0,0,-1],false],[null,false],[[0],false]])if(validTierSHistory(value)!==want)ok=false;
 const i=src.indexOf("function restoreAutomationMetadata("),j=src.indexOf("function importSheet(",i);
 const restore=new Function(src.slice(i,j)+";return restoreAutomationMetadata;")();
 const source={tierSPreSteps:[0,1,2,3,4,6]};
 const target=restore({fields:{}},JSON.parse(JSON.stringify(source)));
 if(JSON.stringify(target.tierSPreSteps)!==JSON.stringify(source.tierSPreSteps)||restore({fields:{}},{tierSPreSteps:[99]}).tierSPreSteps)ok=false;
 const u=api.indexOf("function clean("),v=api.indexOf("export default",u);
 const clean=new Function("validId","problem","Buffer",api.slice(u,v)+";return clean;")(()=>true,(status,msg)=>{throw Error(msg);},{byteLength:x=>x.length});
 if(JSON.stringify(clean({id:"jlu-test",fields:{},...source}).tierSPreSteps)!==JSON.stringify(source.tierSPreSteps)||clean({id:"jlu-test",fields:{},tierSPreSteps:[99]}).tierSPreSteps)ok=false;
 if(!ok)fail("JLU: histórico de compras de Atributos Tier S");else pass("JLU: Tier S, custos de 5/10 PAX, histórico explícito, importação e publicação");
}
checkJluTierSHistory();

function checkJluTraitDiscounts(){
 const src=read("js/jlu-sheet.js"),cat=JSON.parse(read("data/jlu-reference-index.json")).entries;
 const norm=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const start=src.indexOf("function powerKit("),end=src.indexOf("function refMatch(",start);
 const cost=new Function("refNorm",src.slice(start,end)+";return nonPowerPurchaseCost;")(norm);
 const entry=n=>cat.find(e=>e.name===n);
 let ok=true;
 for(const [n,normal,discount] of [["Recursos Financeiros",6,0],["Base de Operações",6,3],["Fortaleza Oculta",12,9],["Veículo Especial",6,3],["Veículo Lendário",12,9],["Mordomo",12,9],["Mentor",6,6]]){
  const f={"TRAIT 1":n};
  if(cost({fields:f},"TRAIT 1",entry(n),null)!==normal)ok=false;
  f["Trait 9"]="Bilionário";
  if(cost({fields:f},"TRAIT 1",entry(n),null)!==discount)ok=false;
 }
 const s={fields:{"KNOWLEDGE 1":"Ocultismo","TRAIT 1":"Intelecto Brilhante",Origin:"Homo Magi"},originGrants:{"Homo Magi:Conhecimento:Ocultismo":"Ocultismo"}};
 if(cost(s,"KNOWLEDGE 1",entry("Ocultismo"),null)!==2||cost(s,"KNOWLEDGE 1",entry("Ocultismo"),entry("Homo Magi"))!==0)ok=false;
 s.fields["Knowledge 9"]="Ocultismo";
 if(cost(s,"KNOWLEDGE 1",entry("Ocultismo"),entry("Homo Magi"))!==null)ok=false;
 if(!src.includes("standard!=null&&(!cost||auto)")||!entry("Mordomo").summary.includes("Adaptação aprovada de Terra Ômega"))ok=false;
 if(ok)pass("JLU: descontos de Bilionário (incluindo Mordomo), Intelecto Brilhante e prioridade de Origem");else fail("JLU: descontos especiais de Traços");
}
checkJluTraitDiscounts();



// Teste da implementação real, com fichas sintéticas e sem persistência.
function checkJluCreationReview(){
 const source=read("js/jlu-sheet.js"),start=source.indexOf("function exoForceReview("),end=source.indexOf("function recalc()",start);
 const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const grade=x=>Number(norm(x).match(/\b(?:grau|g)\s*([1-5])\b/)?.[1])||null;
 const trim=x=>String(x??"").trim(),num=x=>Number(x)||0;
 const {exoForceReview,creationReview}=new Function("refNorm","refGrade","num","trim",source.slice(start,end)+";return {exoForceReview,creationReview};")(norm,grade,num,trim);
 let ok=true;
 for(let g=1;g<=5;g++){
  const base=10+3*(g-1),fields={"Powers Line 1":"Exoesqueleto · Grau "+g,"Attribute Base 1":String(base)};
  if(!exoForceReview({fields,exoForce:true}).exempt||exoForceReview({fields,exoForce:false}).exempt||exoForceReview({fields}).exempt)ok=false;
  if(exoForceReview({fields:{...fields,"Attribute Base 1":String(base===22?19:base+3)},exoForce:true}).exempt)ok=false;
  if(exoForceReview({fields:{...fields,"Powers Line 2":"Exoesqueleto G1"},exoForce:true}).exempt)ok=false;
 }
 for(const value of ["Exoesqueleto","Outro Poder G2",""]){if(exoForceReview({fields:{"Powers Line 1":value,"Attribute Base 1":"13"},exoForce:true}).exempt)ok=false;}
 for(const [tier,count] of Object.entries({D:2,C:2,B:3,A:3,S:4})){
  const f={Archetype:"Teste","Limitation 9":"Limitação fictícia"};
  for(let i=0;i<count;i++)f["Archetype Line "+(i+2)]="Habilidade "+i;
  if(creationReview(f,tier).length)ok=false;
  delete f["Limitation 9"];if(!creationReview(f,tier).some(x=>x.includes("Limitação")))ok=false;
  f["Archetype Line 3"]=f["Archetype Line 2"];if(!creationReview(f,tier).some(x=>x.includes("repetidas")))ok=false;
  delete f["Archetype Line 3"];if(!creationReview(f,tier).some(x=>x.includes("habilidades registradas")))ok=false;
 }
 if(creationReview({}, "E").length)ok=false;
 if(!ok)fail("JLU: revisão de criação, exoesqueleto ou arquétipo");else pass("JLU: 5 Graus de Exoesqueleto, confirmação, divergências, Limitação e escolhas de Arquétipo D–S");
}
checkJluCreationReview();

function checkJluCoverValues(){
 const source=read("js/jlu-sheet.js"),start=source.indexOf("function nativeCoverValues()"),end=source.indexOf("function styleNativeWidget(",start);
 const f={"Attribute Total 1":"4","Attribute Total 2":"3","Attribute Total 4":"5","Attribute Total 6":"3","Attack Total":"4","Resolve Total":"20","Defense Total":"15","Damage Reduction":"1",Origin:"Metahumano",Archetype:"O Novato","PAX TOTAL":"40"};
 const calc=new Function("activeSheet","signed","collectLines","collectPowers",source.slice(start,end)+";return nativeCoverValues();");
 const r=calc(()=>({fields:f}),v=>Number(v||0)>0?"+"+v:String(v||0),x=>x==="TRAIT"?"Perene":"Teste",()=>"Superforça G2");
 const expected={"Potency Cover":"+4","Accuracy Cover":"+3","Resistance Cover":"+5","Spirit Cover":"+3","Attack Cover":"+4","Resolve Cover":"20","Defense Cover":"15","DMG Reduction Cover":"1","Origin Cover":"Metahumano","Archetype Cover":"O Novato","Powers Cover":"Superforça G2","Traits Cover":"Perene"};
 for(const [k,v] of Object.entries(expected))if(r[k]!==v)fail("JLU capa: "+k);
 if(!source.includes("syncLiveCover(values);")||!read("css/jlu-sheet.css").includes(".jlu-cover-live-layer"))fail("JLU: atualização visual da capa ausente");else pass("JLU: valores calculados e resumos sincronizados na capa");
}
checkJluCoverValues();

function checkJluCoverFinish(){
 const s=read("js/jlu-sheet.js"),css=read("css/jlu-sheet.css");
 const start=s.indexOf("const COVER_NUMERIC_FIELDS="),end=s.indexOf("function syncLiveCover",start);
 const fields=new Function(s.slice(start,end)+";return COVER_NUMERIC_FIELDS;")();
 if(fields.size!==11||!fields.has("PAX Cover Total")||!s.includes("widget.setNormalAppearance(blank)")||!s.includes('section.classList.add("jlu-cover-native-number-hidden")')||!css.includes(".jlu-cover-native-number-hidden"))fail("JLU: remoção de aparência numérica duplicada");
 else pass("JLU: uma única camada numérica na capa");
}
checkJluCoverFinish();

function checkJluPersistenceMetadata(){
 const src=read("js/jlu-sheet.js"),api=read("api/jlu-sheets.js");
 const i=src.indexOf("function restoreAutomationMetadata("),j=src.indexOf("function importSheet(",i);
 const restore=new Function(src.slice(i,j)+";return restoreAutomationMetadata;")();
 const source={permanentAuto:true,originGrantReview:false,autoCosts:{"Powers PAX 1":"6","TRAIT COST 1":"4","untrusted":"123"}};
 const target=restore({fields:{"Powers PAX 1":"6","TRAIT COST 1":"8"}},JSON.parse(JSON.stringify(source)));
 if(target.permanentAuto!==true||target.originGrantReview!==false||target.autoCosts["Powers PAX 1"]!=="6"||Object.keys(target.autoCosts).length!==1)fail("JLU: importação perde configurações ou sobrescreve custos manuais");
 const start=api.indexOf("function clean("),end=api.indexOf("export default",start);
 const clean=new Function("validId","problem","Buffer",api.slice(start,end)+";return clean;")(()=>true,(status,msg)=>{throw Error(msg);},{byteLength:x=>x.length});
 const sheet=clean({id:"jlu-test-123",fields:{"HERO NAME":"Teste"},permanentAuto:true,autoCosts:source.autoCosts,originGrantReview:false});
 if(sheet.permanentAuto!==true||sheet.originGrantReview!==false||sheet.autoCosts["Powers PAX 1"]!=="6")fail("JLU: publicação perde automatizações");
 else pass("JLU: configurações preservadas no backup e publicação");
 if(!src.includes('left:widget.left+"%"')||!src.includes('delete n.sharedRevision;n.title='))fail("JLU: geometria ou recuperação de cópia incorreta");
 else pass("JLU: geometria percentual e identidade de cópias recuperadas");
}
checkJluPersistenceMetadata();

function checkConsolidatedHardening(){
 const p=read("js/private-content.js"),b=read("js/backend-client.js"),s=read("js/search.js"),sw=read("sw.js");
 if(!p.includes("epoch!==loadEpoch||!b.isAuthenticated()")||!p.includes("loadEpoch++;privateLoad=null;cache=null;")||!b.includes("epoch!==authEpoch||!getToken()")||!b.includes("tokenExpiry(token)<=Date.now()"))fail("Proteção de sessão expirada e requisições privadas");
 else pass("Proteção contra respostas privadas após logout");
 if(!s.includes("entry.builtInEffects?.[a.name]?.text")||!s.includes('["Todas",""]'))fail("Biblioteca JLU independente incompleta");
 else pass("Biblioteca JLU: catálogo navegável e descrições integradas");
 const core=sw.slice(sw.indexOf("const CORE_ASSETS"),sw.indexOf("function scoped"));
 if(core.includes("jlu-original/part-")||!sw.includes("Preserve already downloaded optional PDF parts"))fail("PWA: PDF ainda obrigatório ou migração de cache ausente");
 else pass("PWA: PDF sob demanda e migração de cache");
}
checkConsolidatedHardening();



function checkJluPublicLibrary(){
 const s=read("js/jlu-sheet.js"),c=read("js/characters.js"),a=read("api/jlu-sheets.js");
 if(!s.includes("function publicGallery()")||!s.includes("await openShared(requested)")||!c.includes("r.dossier===characterName")||!c.includes('visibility!=="public"')||!a.includes('dossier:s.publicDossier||""'))fail("JLU: vínculo explícito ou galeria ausente");
 else pass("JLU: galeria e acesso por dossiê público explícito");
}
checkJluPublicLibrary();


function checkCampaignHub(){
 const src=read("js/sessions.js"),g=read("js/graph.js");
 const start=src.indexOf("function publicCampaignRows("),end=src.indexOf("function renderCampaignHub(",start);
 const rows=new Function(src.slice(start,end)+";return publicCampaignRows;")();
 const visible=rows([{id:"a",realDate:"2026-01-01",visibility:"public"},{id:"b",realDate:"2026-02-01",visibility:"master"},{id:"c",realDate:"2026-03-01",visibility:"spoiler"},{id:"d",realDate:"2026-04-01"},{id:"e",realDate:"2026-05-01",visibility:"public"}]);
 if(visible.map(x=>x.id).join("")!=="ea"||!src.includes("publicCampaignRows(publicSessions)")||!src.includes("epoch!==privateSessionEpoch"))fail("Central da campanha: privacidade/ordenação");
 else pass("Central da campanha: somente sessões explicitamente públicas");
 if(!g.includes("displayNodes.get(edge.from)")||!g.includes("visibleEdges(nodeIds,displayNodes,view)")||!g.includes("curveForEdge(a,b,index,view,bounds,zonesById)"))fail("Grafo: índice de nós não aplicado");
 else pass("Grafo: acesso indexado a nós durante renderização");
}
checkCampaignHub();

function checkStaticVaultAndLogin(){
 const vault=read("api/_lib/static-vault.js"),master=read("api/master.js"),p=read("api/publish.js"),l=read("api/login.js");
 const start=vault.indexOf("export const STATIC_IDS");
 const ids=vault.slice(start,vault.indexOf("function key()",start)).replace("export const","const");
 const extract=vault.slice(vault.indexOf("export function extractRestricted"),vault.indexOf("export async function migrateStaticBlocks")).replace("export function","function");
 const fn=new Function(ids+extract+";return extractRestricted;")();
 const html=read("index.html"),raw=read("data/content-overrides.js");
 if(html.includes('data-visibility="restricted"')){
  const w={};new Function("window",raw)(w);
  const o=w.TerraOmegaData.contentOverrides;
  const r=fn(html,o);
  let reconstructed=r.html;for(const b of r.blocks)reconstructed=reconstructed.replace('<template data-private-slot="'+b.slot+'"></template>',()=>b.html);
  const restored={...r.publicOverrides,...Object.assign({},...r.blocks.map(b=>b.overrides))};
  if(r.blocks.length!==6||reconstructed!==html||Object.keys(o).some(k=>o[k]!==restored[k])||r.html.includes('data-visibility="restricted"'))fail("Migração de blocos: preservação/inventário");
 }
 if(master.indexOf('if(!requireEditor(req,res))')>master.indexOf('if(action==="migrate-static-blocks")')||!p.includes("private_static_field")||!vault.includes("aes-256-gcm"))fail("Cofre de blocos: autorização ou proteção");
 else pass("Cofre de blocos: migração autenticada, preservação integral e proteção de overrides");
 const a=l.indexOf("const WINDOW_MS="),b=l.indexOf("export default",a);
 const t=new Function(l.slice(a,b)+";return {checkAttempt,failAttempt};")();
 for(let i=0;i<5;i++)t.failAttempt("test",1000);
 if(t.checkAttempt("test",1000)!==300||t.checkAttempt("test",301001)!==0||t.checkAttempt("other",1000)!==0)fail("Limite local de tentativas");
 else pass("Login: limitação por instância e expiração");
}
checkStaticVaultAndLogin();

function checkJluPassiveReviewAndThumbs(){
 const s=read("js/jlu-sheet.js"),m=read("js/character-media.js"),a=read("api/media.js");
 const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const grade=x=>Number(norm(x).match(/\b(?:grau|g)\s*([1-5])\b/)?.[1])||null;
 const f={"Powers Line 1":"Força de Aceleração G2","Powers Line 3.0":"Velocidade Sobre-Humana G1","Attribute Total 3":"6","Attribute Total 5":"3",Archetype:"O Gênio"};
 const passive=new Function("refNorm","refGrade",s.slice(s.indexOf("function permanentBonuses("),s.indexOf("function recalc("))+";return permanentBonuses;")(norm,grade);
 const b=passive(f);
 if(b.agilityAdvisory!==6||!b.speedConflict)fail("JLU: poderes de velocidade");
 if(!m.includes('u.searchParams.set("thumb","1")')||!a.includes('const thumbPath="images/thumbnails/"+original.sha+".webp"')||!a.includes("readBinaryFile(thumbPath,head)")||!a.includes("return res.status(200).send(file.buffer)")||!read("scripts/build-portrait-thumbnails.py").includes("git"))fail("Miniaturas: derivação ou fallback ausente");
 else pass("Miniaturas por SHA da imagem original, com fallback");
}
checkJluPassiveReviewAndThumbs();

function checkJluTensionAndRestrictions(){
 const s=read("js/jlu-sheet.js"),cat=JSON.parse(read("data/jlu-reference-index.json")).entries;
 const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const e=n=>cat.find(x=>norm(x.name)===norm(n));
 const start=s.indexOf("function powerKit("),end=s.indexOf("function refMatch(",start);
 const cost=new Function("refNorm",s.slice(start,end)+";return powerStandardCost;")(norm);
 const f={fields:{Origin:"Metahumano","Powers Line 1":"Força de Aceleração Grau 2"}};
 if(cost(f,"Powers Line 1",e("Força de Aceleração"),e("Metahumano"))!==null||!s.includes("somente Velocistas podem adquirir"))fail("JLU: Força de Aceleração restrita a Velocistas");
 else pass("JLU: restrição específica p. 103 prevalece sobre custo fora do Kit p. 53");
 const speed={fields:{Tier:"B",Origin:"Velocista","Powers Line 1":"Pirocinese Grau 2"}};
 const god={fields:{Tier:"A",Origin:"Novo Deus","Powers Line 1":"Pirocinese Grau 2"}};
 const speedKit={fields:{Tier:"B",Origin:"Velocista","Powers Line 1":"Eletrocinese Grau 2"}};
 if(cost(speed,"Powers Line 1",e("Pirocinese"),e("Velocista"))!==null||
    cost(speedKit,"Powers Line 1",e("Eletrocinese"),e("Velocista"))!==10||
    cost(god,"Powers Line 1",e("Pirocinese"),e("Novo Deus"))!==null||
    cost({...god,fields:{...god.fields,Tier:"B"}},"Powers Line 1",e("Pirocinese"),e("Novo Deus"))!==20||
    !s.includes('&&auto&&!powerPurchaseReview(s,entry'))fail("JLU: restrição de Velocista ou exceção de Novo Deus");
 else pass("JLU: Kit Velocista, Ascensão Divina e preservação dos custos em revisão (pp. 58–59)");
}
checkJluTensionAndRestrictions();
const authTest=spawnSync(process.execPath,["scripts/test-editor-auth.mjs"],{encoding:"utf8"});
if(authTest.status!==0)fail("Autenticação isolada: "+String(authTest.stderr||authTest.stdout).trim());else pass(authTest.stdout.trim());
const graphSecurityTest=spawnSync(process.execPath,["scripts/test-graph-security.mjs"],{encoding:"utf8"});
if(graphSecurityTest.status!==0)fail("Segurança do grafo: "+String(graphSecurityTest.stderr||graphSecurityTest.stdout).trim());else pass(graphSecurityTest.stdout.trim());
const privacyTest=spawnSync(process.execPath,["scripts/test-privacy-boundaries.mjs"],{encoding:"utf8"});
if(privacyTest.status!==0)fail("Privacidade isolada: "+String(privacyTest.stderr||privacyTest.stdout).trim());else pass(privacyTest.stdout.trim());
const recoveryTest=spawnSync(process.execPath,["scripts/test-recovery.mjs"],{encoding:"utf8"});
if(recoveryTest.status!==0)fail("Recuperação isolada: "+String(recoveryTest.stderr||recoveryTest.stdout).trim());else pass(recoveryTest.stdout.trim());















checkCanonicalRendererResilience();
const data=loadTerraData();
checkCanonRegressionGuards();
const characters=checkCharacterData(data);
checkMediaLibrary(data);
checkComics();
checkJluSheet();
checkSessions(data,characters);
checkTimeline(data,characters);
checkGraph(data);
checkDynamicGraphNuclei(data);
checkGraphRegistrySync(data);
checkOrganizations(data);
checkOrganizationEditor(data);
checkModuleRegistry();
checkAdvancedAdmin(data);
checkPhase14();
checkPwa();
checkPhase15();
checkEncryptedFiles();
checkVercel();
checkMediaCollisionRouting();
checkSensitivePublicPatterns();

function checkFourAreaNavigation(){
  const nav=read("js/navigation.js"),html=read("index.html");
  const begin=nav.indexOf("var globalStructure = ["),end=nav.indexOf("function buildGlobalSidebar",begin);
  if(begin<0||end<0){fail("Índice: estrutura de apresentação ausente");return;}
  const calls=[];
  let active=false;
  const subBtn={click(){calls.push("sub");}};
  const tabBtn={classList:{contains(){return active;}},click(){calls.push("tab");active=true;}};
  const tabContent={querySelector(selector){return selector.includes("sub-tz-sessoes")?subBtn:null;}};
  const document={querySelector(){return tabBtn;},getElementById(){return tabContent;}};
  const api=new Function("document",nav.slice(begin,end)+";return {groups:globalStructure,find:findNavigationGroup,open:openIndexDestination};")(document);
  const pairs=api.groups.flatMap(g=>g.subs.map(s=>s.id));
  const actual=[...html.matchAll(/class="sidebar-item(?: active)?" data-sub="([^"]+)"/g)].map(m=>m[1]);
  const expected=["campanha","cidade","atlas","universo"];
  if(JSON.stringify(api.groups.map(g=>g.id))!==JSON.stringify(expected)||
     pairs.length!==actual.length||new Set(pairs).size!==actual.length||actual.some(id=>!pairs.includes(id))||
     api.groups[0].subs.length!==4||
     api.find("tab-home","sub-capa-visao")?.id!=="campanha"||
     api.find("tab-home","sub-capa-quadrinhos")?.id!=="campanha"||
     api.find("tab-home","sub-capa-ficha")?.id!=="campanha"||
     api.find("tab-terraz","sub-tz-sessoes")?.id!=="campanha"||
     api.find("tab-transport","sub-dist-internas")?.id!=="atlas"||
     api.find("tab-terraz","sub-tz-relacoes")?.id!=="universo"){
    fail("Índice: grupos, cobertura ou resolução de rotas");return;
  }
  api.open("tab-terraz","sub-tz-sessoes");
  api.open("tab-terraz","sub-tz-sessoes");
  api.open("tab-terraz","sub-inexistente");
  if(calls.join(",")!=="tab,sub,sub"){fail("Índice: delegação ou destino inválido");return;}
  const routeText=read("js/router.js");
  const routes=[...routeText.matchAll(/\{route:'([^']+)',tab:'([^']+)',sub:'([^']+)',title:'([^']+)'\}/g)];
  const validTitles=routes.length===22&&routes.every(([,route,tab,sub,title])=>{
    const group=api.find(tab,sub),item=group?.subs.find(s=>s.tab===tab&&s.id===sub);
    return item&&title===group.label+" · "+item.label;
  });
  const shortcuts=JSON.parse(read("manifest.webmanifest")).shortcuts;
  if(!validTitles||!shortcuts.every(s=>routes.some(r=>"./#"+r[1]===s.url))||
     !shortcuts.some(s=>s.short_name==="Atlas")||!shortcuts.some(s=>s.short_name==="Ficha JLU")||
     !nav.includes("syncAreaContext(group,activeTab,activeSub)")||
     !read("js/command-palette.js").includes("a.navigation.getPublicAreas()")){
    fail("Consolidação: divergência de rotas, títulos, atalhos ou Central de Comandos");return;
  }
  pass("Consolidação: títulos das 22 rotas, atalhos PWA e índice público");
  pass("Índice: quatro áreas, 22 destinos únicos e delegação para os controles existentes");
}
checkFourAreaNavigation();

function checkEquipmentContext(){
 const src=read("js/jlu-sheet.js"),catalog=JSON.parse(read("data/jlu-reference-index.json"));
 const a=src.indexOf("function refMatch("),b=src.indexOf("async function loadReference()",a);
 const lookup=new Function("referenceData","refNorm",src.slice(a,b)+";return {contextualReference,refMatch};")(catalog,s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim());
 const equipment=catalog.entries.filter(e=>e.kind==="Equipamento");
 const exact=equipment.every(e=>lookup.contextualReference(e.name,"Poder")===e);
 const named=lookup.contextualReference("Armas Marciais — Katana (Cortante)","Poder")?.name==="Armas Marciais"&&lookup.contextualReference("Metal Enésimo — Espada","Poder")?.name==="Metal Enésimo";
 const powers=lookup.contextualReference("Hidrocinese grau 2","Poder")?.name==="Hidrocinese"&&lookup.contextualReference("Equipamento Único grau 1","Poder")?.kind==="Poder";
 const unchanged=lookup.refMatch("Traje Reforçado com Kevlar","Poder")===null;
 if(!exact||!named||!powers||!unchanged){fail("JLU: reconhecimento contextual de equipamentos");return;}
 pass("JLU: 22 equipamentos consultáveis, nomes qualificados, poderes e cálculo separado");
}
checkEquipmentContext();


function checkRetiredConsultationSections(){
  const html=read("index.html"),nav=read("js/navigation.js"),sw=read("sw.js"),router=read("js/router.js");
  const a=router.indexOf("function normalizeRoute("),b=router.indexOf("function sectionEntry(",a);
  const normalize=new Function(router.slice(a,b)+";return normalizeRoute;")();
  if(normalize("/cidade/noticiario")!=="/cidade/eventos"||
     normalize("/atlas/pontos-de-interesse")!=="/cidade/distritos"||
     normalize("/sub-noticiario")!=="/cidade/eventos"||
     normalize("/sub-atlas-locais")!=="/cidade/distritos"||
     /sub-noticiario|sub-atlas-locais|data\/news\.js/.test(html)||
     /sub-noticiario|sub-atlas-locais|ensureEditorialSection/.test(nav)||
     /data\/news\.js|js\/news\.js|js\/atlas-places\.js/.test(sw)||
     !html.includes('id="sub-eventos"')||!html.includes('id="sub-distritos"')||
     !html.includes('src="data/locations.js"')||!html.includes('src="data/events.js"')){
    fail("Consulta: seções retiradas, aliases ou fontes canônicas");return;
  }
  pass("Consulta: duas seções redundantes retiradas; links antigos e dados canônicos preservados");
}
checkRetiredConsultationSections();

async function checkRuntimeRevisionCache(){
  const source=read("api/health.js");
  const start=source.indexOf("const RUNTIME_FILES ="),end=source.indexOf("export default async function handler");
  let head="a".repeat(40),headCalls=0,reads=0,failRead=false;
  const runtime=new Function("getHead","readTextFile","parseDataAssignment",source.slice(start,end)+";return runtimePayload;")(
    async()=>{headCalls++;return head;},
    async(path,revision)=>{reads++;if(failRead)throw Error("synthetic GitHub failure");return {content:revision+":"+path};},
    (content,property)=>({content,property})
  );
  const [a,b]=await Promise.all([runtime(),runtime()]);
  if(a!==b||reads!==9||headCalls!==2||Object.keys(a.data).length!==9||a.sha!==head){fail("Runtime: compartilhamento de revisão pública");return;}
  const again=await runtime();
  if(again!==a||reads!==9||headCalls!==3){fail("Runtime: releitura desnecessária");return;}
  head="b".repeat(40);
  const changed=await runtime();
  if(changed.sha!==head||changed===a||reads!==18||headCalls!==4){fail("Runtime: atualização por nova revisão");return;}
  head="c".repeat(40);failRead=true;
  let rejected=false;try{await runtime();}catch{rejected=true;}
  failRead=false;const recovered=await runtime();
  if(!rejected||recovered.sha!==head||reads!==36||headCalls!==6){fail("Runtime: recuperação de falha ou invalidação");return;}
  const unchanged=await runtime(head);
  if(!unchanged.unchanged||unchanged.sha!==head||"data" in unchanged||reads!==36||headCalls!==7){fail("Runtime: revalidação sem payload");return;}
  const stale=await runtime("a".repeat(40));
  const invalid=await runtime(["c".repeat(40)]);
  if(stale!==recovered||invalid!==recovered||reads!==36||headCalls!==9){fail("Runtime: revisão antiga ou inválida não seleciona snapshot histórico");return;}
  if(!source.includes('res.setHeader("Cache-Control","no-store, max-age=0")')){fail("Runtime: política no-store");return;}
  pass("Runtime: revisão imutável, nove arquivos públicos, deduplicação, atualização e recuperação");
}
await checkRuntimeRevisionCache();

function checkSmartPublishDashboard(){
  const api=read("api/publish.js"),html=read("index.html"),panel=read("js/admin-panel.js");
  const source=api.slice(api.indexOf("function publicationScope("),api.indexOf("function escapeAttribute("));
  const scope=new Function(source+"return publicationScope;")();
  const head="a".repeat(40),prod="b".repeat(40);
  const m=filename=>({status:"modified",filename});
  const diff=files=>({status:"ahead",total_commits:1,files});
  const cases=[
    [scope(null,head,head),"synced"],
    [scope(diff([m("data/organizations.js")]),head,prod),"dynamic"],
    [scope(diff([{status:"added",filename:"data/jlu-shared/jlu-test.enc.json"}]),head,prod),"dynamic"],
    [scope(diff([m("data/organizations.js"),m("js/graph.js")]),head,prod),"checkpoint"],
    [scope(diff([m("data/private-character-data.enc.json")]),head,prod),"checkpoint"],
    [scope(diff([{status:"removed",filename:"data/organizations.js"}]),head,prod),"checkpoint"],
    [scope(diff([]),head,prod),"unknown"],
    [scope(null,head,prod),"unknown"],
    [scope({status:"diverged",files:[m("data/organizations.js")]},head,prod),"unknown"],
    [scope(diff(Array.from({length:300},()=>m("data/organizations.js"))),head,prod),"unknown"]
  ];
  if(cases.some(([actual,expected])=>actual!==expected)||
    !html.includes('id="adminEditorialCard"')||!html.includes('id="adminSmartScopeCard"')||
    !panel.includes("runtimeData?.getSha?.()")||
    !panel.includes("state==='development' && !pending")||
    !api.includes("publication_scope:publicationScope(comparison,head,productionSha)")){
    fail("Smart Publish: classificação informativa ou separação de revisões");return;
  }
  pass("Smart Publish: revisão do leitor, versão estrutural, classificação conservadora e checkpoint preservado");
}
checkSmartPublishDashboard();


function checkRetiredGraphControls(){
  const html=read("index.html"),graph=read("js/graph.js"),css=read("terra-omega.css"),jlu=read("js/jlu-sheet.js");
  const obsolete=/graphNucleus(?:Picker|MenuBtn|MenuOpen|Menu|Options)|renderNucleusOptions|toggleNucleusMenu|useNativeMobileNucleusControls|syncNucleusControlSurface|graph-nucleus-(?:picker|menu|option|dot|mode)(?![\w-])/;
  if(obsolete.test(html)||obsolete.test(graph)||obsolete.test(css)||
     !html.includes('id="graphNucleusMobileSelect"')||!html.includes('id="graphNucleusMobileMode"')||
     !graph.includes('setGraphNucleus(mobileNucleus.value||"all"')||!graph.includes('setGraphNucleusMode(mobileNucleusMode.value')||
     /function (?:normalizeLetters|highlightPanelField|rollJlu|readGraphScale)\(/.test(jlu+graph)){
    fail("Limpeza: controles obsoletos ou seletor nativo");return;
  }
  pass("Limpeza: seletor nativo único do grafo e helpers privados sem consumidores retirados");
}
checkRetiredGraphControls();

function checkDeferredTimeline(){
  const timeline=read("js/timeline-manager.js"),renderer=read("js/data-renderer.js"),navigation=read("js/navigation.js"),search=read("js/search.js");
  if(renderer.includes("function renderTimelineData(")||
     !timeline.includes("eventsCache=allEvents();\nif(authenticated())render();")||
     !timeline.includes("if(!timelineRendered) render();")||
     !timeline.includes("if(authenticated()&&!timelineRendered)render();")||
     !timeline.includes("function focus(id){\n  ensureRendered();")||
     !navigation.includes("t === 'sub-tz-timeline'")||
     !navigation.includes("timeline?.ensureRendered()")||
     !search.includes("timeline?.ensureRendered()")){
    fail("Boot: materialização tardia da cronologia e caminhos de consulta/edição");return;
  }
  const editor=read("js/editor.js");
  if(!editor.includes("window.TerraOmegaApp.timeline?.ensureRendered();\ninitEditables();\napplyPublishedOverrides();\nloadEdits();")){
    fail("Boot: cronologia precisa preceder baseline e restauração de rascunhos do editor");return;
  }
  pass("Boot: cronologia indexada, DOM sob demanda, busca local, deep links e editor preservados");
}
checkDeferredTimeline();

async function checkPortraitMetadataCache(){
  const source=read("api/media.js");
  const code=source.slice(source.indexOf("let portraitMetadata=null;"),source.indexOf("export default async function handler"));
  const originalPath="images/characters/teste.jpg",a="a".repeat(40),b="b".repeat(40),c="c".repeat(40),d="d".repeat(40);
  let head=a,lists=0,headCalls=0,failList=false,missing=false,reads=[];
  const thumbnail=new Function("getHead","listSnapshotEntries","readBinaryFile","console",code+";return readPublicPortraitThumbnail;")(
    async()=>{headCalls++;return head;},
    async revision=>{
      lists++;if(failList)throw Error("mock");
      const sha=revision===a?b:c;
      return [{path:originalPath,sha,size:1000},{path:"images/thumbnails/"+sha+".webp",sha:d,size:100},{path:"data/private-x.enc.json",sha:d,size:200}].filter(row=>!missing||!row.path.includes("thumbnails"));
    },
    async(path,revision)=>{reads.push([path,revision]);return {sha:d,buffer:{length:100}};},
    {warn:()=>{}}
  );
  const [one,two]=await Promise.all([thumbnail(originalPath),thumbnail(originalPath)]);
  if(!one||!two||lists!==1||headCalls!==2||reads.length!==2||reads.some(([p,r])=>p!=="images/thumbnails/"+b+".webp"||r!==a)){fail("Miniaturas: leitura direta e deduplicação de metadados");return;}
  head=b;await thumbnail(originalPath);
  if(lists!==2||reads.at(-1)[0]!=="images/thumbnails/"+c+".webp"||reads.at(-1)[1]!==b){fail("Miniaturas: invalidação por revisão");return;}
  head=c;missing=true;
  if(await thumbnail(originalPath)!==null||reads.length!==3){fail("Miniaturas: ausência deve usar fallback");return;}
  head=d;failList=true;
  if(await thumbnail(originalPath)!==null){fail("Miniaturas: falha deve usar fallback");return;}
  missing=false;failList=false;
  if(!await thumbnail(originalPath)||lists!==5){fail("Miniaturas: recuperação após falha");return;}
  if(await thumbnail("data/private-x.enc.json")!==null){fail("Miniaturas: índice público não pode conter dados privados");return;}
  const handler=source.slice(source.indexOf("export default async function handler"),source.indexOf('if(req.method !== "POST"'));
  if(!handler.includes("readPublicPortraitThumbnail(path)")||handler.indexOf("readPublicPortraitThumbnail(path)")>handler.indexOf("readBinaryFile(path)")){fail("Miniaturas: original não pode ser lido primeiro");return;}
  pass("Miniaturas: consulta de metadados por revisão, original sob demanda e fallback testados");
}
await checkPortraitMetadataCache();

async function checkImmutablePdfAndPublicHealth(){
  const sw=read("sw.js"),scope="https://example.test/project/";
  const self={registration:{scope},location:{origin:"https://example.test"},addEventListener(){}};
  let stored=null,fetches=0;
  const response={ok:true,headers:{get:()=>""},clone(){return this;}};
  const cache={match:async()=>stored,put:async(key,value)=>{stored=value;}};
  const policy=new Function("self","URL","caches","fetch",sw+"\nreturn {originalPdfPart,originalPdfCache,privateRequest};")(self,URL,{open:async()=>cache},async()=>{fetches++;return response;});
  const req={url:scope+"data/jlu-original/part-00.b64",cache:"force-cache",method:"GET",headers:{has:()=>false}};
  if(!policy.originalPdfPart(new URL(req.url))||policy.originalPdfPart(new URL(scope+"data/jlu-original/part-16.b64"))||policy.originalPdfPart(new URL(req.url+"?v=1"))||policy.originalPdfPart(new URL("https://other.test/data/jlu-original/part-00.b64"))){fail("PWA: limite das partes oficiais");return;}
  await policy.originalPdfCache(req);await policy.originalPdfCache(req);
  if(fetches!==1){fail("PWA: PDF oficial foi baixado novamente");return;}
  await policy.originalPdfCache({...req,cache:"reload"});
  if(fetches!==2||!policy.privateRequest({...req,headers:{has:()=>true}},new URL(req.url))){fail("PWA: recuperação de cache e isolamento");return;}
  const sheet=read("js/jlu-sheet.js");
  if(!sheet.includes('readVerifiedPdf("reload")')||!sheet.includes('hash==="9a85731b155c541119bee1ac30c0c3552311044f62ee171b31a77301bfa5b911"')){fail("PWA: integridade e recuperação do PDF");return;}
  const backend=read("js/backend-client.js");
  let calls=0,broken=false;
  const health=new Function("request",backend.slice(backend.indexOf("var healthPending=null;"),backend.indexOf("async function publicJson("))+";return health;")(async(path,options,auth)=>{calls++;if(path!=="/api/health"||auth!==false||broken)throw Error("mock");return {ok:true};});
  await Promise.all([health(),health(),health()]);
  if(calls!==1){fail("Backend: health concorrente não deduplicado");return;}
  broken=true;try{await health();}catch{}
  broken=false;await health();
  if(calls!==3){fail("Backend: health não recupera após falha");return;}
  pass("PWA: PDF oficial cache-first, reload de recuperação, integridade e health concorrente");
}
await checkImmutablePdfAndPublicHealth();

function checkEditorialFoundation(){
  const html=read("index.html"),loader=read("js/admin-loader.js"),foundation=read("js/admin-foundation.js"),css=read("css/editorial-workspace.css");
  const modules=["characters","organizations","sessions","timeline","relations","taxonomies"];
  const actual=[...html.matchAll(/data-editorial-module="([^"]+)"/g)].map(m=>m[1]);
  if(actual.length!==6||modules.some(key=>!actual.includes(key))||html.includes("css/editorial-workspace.css")||
     !loader.includes('link.href="css/editorial-workspace.css"')||!loader.includes("await style;")||
     !css.includes('[data-editorial-module] [data-ew-panel][hidden]')){
    fail("Editorial: escopo dos seis módulos ou carregamento sob demanda");return;
  }
  const win={};const doc={dispatchEvent(){}};
  new Function("window","document","CustomEvent",foundation)(win,doc,function(){});
  const api=win.TerraOmegaApp.adminFoundation;
  let model={title:"Original"},states=[];
  const tracker=api.createDraftTracker(()=>model,state=>states.push(state));
  if(tracker.isDirty()||tracker.reset()||tracker.isDirty()){fail("Editorial: baseline inicial");return;}
  model={title:"Alterado"};
  if(!tracker.refresh()||!tracker.isDirty()){fail("Editorial: alteração não detectada");return;}
  model={title:"Original"};
  if(tracker.refresh()){fail("Editorial: reversão não detectada");return;}
  model={title:"Salvo"};tracker.reset();
  if(tracker.isDirty()||states.join(",")!=="false,true,false,false"){fail("Editorial: reset de baseline");return;}
  const node={dataset:{},setAttribute(){},textContent:""};
  if(!api.setEditorialStatus(node,"saving","Salvando")||node.textContent!=="Salvando"||api.setEditorialStatus(node,"unknown","inválido")||node.dataset.state!=="saving"){
    fail("Editorial: estado de salvamento");return;
  }
  pass("Editorial: seis módulos, CSS administrativo sob demanda e baseline reutilizável");
}
checkEditorialFoundation();

function checkEditorialCentral(){
  const html=read("index.html"),js=read("js/admin-panel.js");
  const panel=html.slice(html.indexOf('id="adminPanel"'),html.indexOf('id="historyManagerPanel"'));
  const modules=[...panel.matchAll(/data-admin-module="([^"]+)"/g)].map(m=>m[1]);
  const main=panel.slice(panel.indexOf('class="admin-section admin-module-section ew-central"'),panel.indexOf('Conteúdo e mídia'));
  const required=["characters","organizations","graph","taxonomy","sessions","timeline-list","new-character","bulk-edit","new-session","timeline"];
  if(modules.length!==14||new Set(modules).size!==14||required.some(action=>!main.includes('data-admin-action="'+action+'"'))||
    panel.indexOf("ewCentralTitle")>panel.indexOf("adminDashboardTitle")||
    ["publish","checkpoint","master","visibility","media-library","comic-manager","integrity","history","backup-export","edit"].some(action=>!panel.includes('data-admin-action="'+action+'"'))||
    !js.includes("action==='sessions'?'/universo/sessoes':'/universo/linha-do-tempo'")||
    !js.includes("requireEditorAction(action,function(){")){
    fail("Editorial: central, rotas de consulta ou ações essenciais ausentes");return;
  }
  pass("Editorial: seis gerenciadores, criação contextual e 14 módulos preservados");
}
checkEditorialCentral();

function checkCharacterEditorial(){
 const html=read("index.html"),js=read("js/character-editor.js");
 const panel=html.slice(html.indexOf('id="characterEditorPanel"'),html.indexOf('id="fichaModal"'));
 const tabs=[...panel.matchAll(/data-ew-tab="([^"]+)"/g)].map(m=>m[1]);
 const panels=[...panel.matchAll(/data-ew-panel="([^"]+)"/g)].map(m=>m[1]);
 if(tabs.length!==6||new Set(tabs).size!==6||panels.length!==6||tabs.some(key=>!panels.includes(key))||
 !js.includes("draftTrackers.secrets.reset()")||!js.includes("epoch!==editorEpoch")||
 !js.includes("confirmLeave(openGraphInternal)")||!js.includes("if(mediaDirty())")||
 !js.includes("if(!draftTrackers||!draftTrackers.source.isDirty())")||
 !js.includes("if(privateLoaded){\n      payload.secrets")){
   fail("Editorial: abas, rascunhos separados, proteção de saída ou dados Mestre");return;
 }
 pass("Editorial: editor de personagens com seis abas, prévia e rascunhos independentes");
}
checkCharacterEditorial();

function checkOrganizationEditorial(){
 const html=read("index.html"),js=read("js/organization-editor.js"),api=read("api/organization.js");
 const panel=html.slice(html.indexOf('id="organizationEditorModal"'),html.indexOf('id="characterEditorPanel"'));
 const tabs=[...panel.matchAll(/data-ew-tab="([^"]+)"/g)].map(m=>m[1]),panels=[...panel.matchAll(/data-ew-panel="([^"]+)"/g)].map(m=>m[1]);
 if(tabs.length!==5||new Set(tabs).size!==5||panels.length!==5||tabs.some(key=>!panels.includes(key))||
 !js.includes("foundation.filterRows")||!js.includes("foundation.createDraftTracker(readForm)")||
 !js.includes("confirmLeave(function(){")||!js.includes("token!==epoch")||
 !api.includes('new Set(["public","spoiler"])')||!panel.includes("não é armazenamento privado criptografado")){
 fail("Editorial: organizações, abas, busca, baseline ou limites de privacidade");return;
 }
 pass("Editorial: organizações com cinco abas, acervo pesquisável, prévia e proteção de rascunho");
}
checkOrganizationEditorial();

function checkSessionEditorial(){
 const html=read("index.html"),js=read("js/session-editor.js"),api=read("api/session.js");
 const panel=html.slice(html.indexOf('id="sessionEditorPanel"'),html.indexOf('id="timelineEditorPanel"'));
 const tabs=[...panel.matchAll(/data-ew-tab="([^"]+)"/g)].map(m=>m[1]),panels=[...panel.matchAll(/data-ew-panel="([^"]+)"/g)].map(m=>m[1]);
 if(tabs.length!==4||new Set(tabs).size!==4||panels.length!==4||tabs.some(key=>!panels.includes(key))||
 !js.includes("foundation.createDraftTracker(readForm)")||!js.includes("confirmLeave(close)")||
 !js.includes("originalVisibility==='master'")||!js.includes("if(token!==epoch||!canEdit())return;")||
 !js.includes("if(!canEdit())close();")||!js.includes("router.go('/universo/sessoes')")||
 !api.includes('new Set(["public","spoiler","master"])')){
 fail("Editorial: sessões, abas, rascunho, visibilidade ou proteção após logout");return;
 }
 pass("Editorial: sessões com quatro abas, prévia, Diário canônico e proteção de rascunhos privados");
}
checkSessionEditorial();

function checkTimelineEditorial(){
 const html=read("index.html"),js=read("js/timeline-editor.js");
 const panel=html.slice(html.indexOf('id="timelineEditorPanel"'),html.indexOf('id="organizationEditorModal"'));
 const tabs=[...panel.matchAll(/data-ew-tab="([^"]+)"/g)].map(m=>m[1]),panels=[...panel.matchAll(/data-ew-panel="([^"]+)"/g)].map(m=>m[1]);
 if(tabs.length!==5||new Set(tabs).size!==5||panels.length!==5||tabs.some(key=>!panels.includes(key))||
 !js.includes("foundation.createDraftTracker(readForm)")||!js.includes('originalVisibility==="master"')||
 !js.includes('event.source==="session"')||!js.includes("sessionEditor.open(event.sessionId)")||
 !js.includes('action:"timeline-event-upsert",id:payload.id')||
 !js.includes("clearLocalDrafts(previous)")||!js.includes("if(token!==epoch||!canEdit())return;")||
 !js.includes("openTimelineEvent(result.event.id")||!panel.includes("timelinePreviewSort")){
 fail("Editorial: cronologia, abas, IDs, eventos de sessão ou proteção privada");return;
 }
 pass("Editorial: Linha do Tempo com cinco abas, prévia de ordem e IDs preservados");
}
checkTimelineEditorial();

function checkGraphEditorial(){
 const html=read("index.html"),js=read("js/graph.js");
 if(!html.includes('id="graphEditorDraftStatus"')||!html.includes('id="graphEditorRelationFilter"')||
 !js.includes("createDraftTracker(graphDraftSnapshot)")||!js.includes("graphPrivateTransitions()")||
 !js.includes("if(graphEditorOpen()&&editorDraft)")||!js.includes('setGraphEditorMode("edges","",item.id)')||
 !js.includes('revision:editorGraphRevision,removedPrivateIds:removedPrivateIds')||
 !js.includes("editorRemovedPrivate=new Set(snapshot.removed)")||!js.includes('graphEditorClose:requestGraphClose')){
 fail("Editorial: grafo, rascunho, filtro contextual ou segurança de revisão");return;
 }
 pass("Editorial: grafo com rascunho compartilhado, filtro contextual e proteção de revisão");
}
checkGraphEditorial();

function checkTaxonomyEditorial(){
 const html=read("index.html"),js=read("js/taxonomy-manager.js"),api=read("api/character.js");
 if(!html.includes('id="taxonomyManagerSearch"')||!html.includes('id="taxonomyManagerDraftStatus"')||
 !js.includes("createDraftTracker(()=>draft)")||!js.includes("sourceSnapshot()!==sourceBaseline")||
 !js.includes("if(isDirty())sourceConflict=true")||!js.includes("if(token!==epoch||!canEdit())return;")||
 !js.includes('action:"update-taxonomy"')||!js.includes("LIMITS={nuclei:40,types:30,statuses:30,tags:80}")||
 !api.includes('nuclei:{max:40')||!api.includes('types:{max:30,required:"other"')||
 !api.includes('statuses:{max:30,required:"unknown"')||!api.includes('tags:{max:80')){
 fail("Editorial: taxonomias, proteção de rascunho ou limites divergentes");return;
 }
 pass("Editorial: taxonomias com pesquisa, baseline, limites e categorias protegidas");
}
checkTaxonomyEditorial();

function checkEditorialNavigation(){
 const html=read("index.html"),foundation=read("js/admin-foundation.js");
 const modules=[...html.matchAll(/data-ew-central="([^"]+)"/g)].map(m=>m[1]);
 if(modules.length!==6||new Set(modules).size!==6||!foundation.includes("function confirmDiscard")||!foundation.includes("function returnToCentral")){
   fail("Editorial: retornos e confirmação compartilhada");return;
 }
 pass("Editorial: seis retornos à Central e guard de descarte compartilhado");
}
checkEditorialNavigation();

function checkEditorialIntegration(){
 const foundation=read("js/admin-foundation.js"),character=read("js/character-editor.js"),graph=read("js/graph.js");
 if(!character.includes("publicSheetProjection(visibility,sections)")||
 !character.includes("resetPublicSheetPreview()")||!character.includes("graph.openCharacterRelations(name)")||
 !graph.includes("confirmGraphLeave(function(){if(!canEdit())return;closeGraphEditor();")||
 !graph.includes('n.kind==="character"&&n.ref===name')){
 fail("Editorial: navegação contextual ou prévia pública");return;
 }
 const win={};new Function("window","document","CustomEvent",foundation)(win,{dispatchEvent(){}},function(){});
 const projection=win.TerraOmegaApp.adminFoundation.publicSheetProjection;
 const sections=[{title:"Visível",text:"Público",visibility:"public"},{title:"Restrito",text:"Spoiler",visibility:"spoiler"},{title:"Privado",text:"Mestre",visibility:"master"}];
 if(projection("public",sections).length!==1||projection("master",sections).length||projection("spoiler",sections).length||
 JSON.stringify(projection("public",sections)).includes("Privado")){
 fail("Editorial: prévia não respeita visibilidade");return;
 }
 pass("Editorial: navegação contextual e projeção pública filtrada");
}
checkEditorialIntegration();

console.log("\nResumo");
console.log("  OK:",passes.length);
console.log("  Avisos:",warnings.length);
console.log("  Falhas:",failures.length);

if(warnings.length){
  console.log("\nAvisos não bloqueantes:");
  for(const message of warnings) console.log("  -",message);
}

if(failures.length){
  console.error("\nQuality gate REPROVADO.");
  process.exit(1);
}

console.log("\nQuality gate APROVADO.");
