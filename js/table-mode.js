(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp||{};
var core=window.TerraOmegaCore;
if(!core) throw new Error("Terra Omega: núcleo não carregado antes de js/table-mode.js");

var escapeHtml=core.escapeHtml;
var escapeAttr=core.escapeAttr;
var showToast=core.showToast;
var showConfirm=core.showConfirm;
var KEY="terraOmega_session_mode_v1";
var state=null;
var activeTab="session";
var mapKey="city";
var timer=null;
var storageFailed=false;
var vault={record:null,checked:false,busy:false,saved:null,message:"",generation:0};
var combatUndo=null;
var narrativeFilters=Object.create(null);
var TABLE_TABS=["session","combat","scenes","goals","clues","characters","npcs","maps"];
function areaFor(tab){return ["goals","clues"].includes(tab)?"scenes":tab==="npcs"?"characters":tab;}

function el(id){return document.getElementById(id);}
function app(){return window.TerraOmegaApp||{};}
function backend(){return app().backend;}
function privateApi(){return app().privateContent;}
function authenticated(){
  var b=backend();
  return !!(b&&b.isAuthenticated&&b.isAuthenticated());
}
function freshState(){
  return {
    version:1,title:"",worldDate:"",location:"",visibility:"master",
    characters:[],npcs:[],goals:[],clues:[],log:[],
    startedAt:new Date().toISOString(),
    table:{tab:"session",map:"city",clues:{},goals:{}}
  };
}
function ensure(value){
  var s=value&&value.version===1?value:freshState();
  if(!Array.isArray(s.characters))s.characters=[];
  if(!Array.isArray(s.npcs))s.npcs=[];
  if(!Array.isArray(s.goals))s.goals=[];
  if(!Array.isArray(s.clues))s.clues=[];
  if(!Array.isArray(s.log))s.log=[];
  if(!s.startedAt)s.startedAt=new Date().toISOString();
  if(!s.table||typeof s.table!=="object"||Array.isArray(s.table))s.table={};
  if(!s.table.clues||typeof s.table.clues!=="object")s.table.clues={};
  if(!s.table.goals||typeof s.table.goals!=="object")s.table.goals={};
  if(!TABLE_TABS.includes(s.table.tab))s.table.tab="session";
  if(!s.table.map)s.table.map="city";
  return s;
}
function load(){
  try{return ensure(JSON.parse(sessionStorage.getItem(KEY)||"null"));}
  catch(error){return freshState();}
}
function save(){
  state=ensure(state);
  state.table.tab=activeTab;
  state.table.map=mapKey;
  try{sessionStorage.setItem(KEY,JSON.stringify(state));storageFailed=false;}catch(error){storageFailed=true;console.warn("Terra Omega table mode:",error);}
  updateHeader();
  return !storageFailed;
}
function master(){
  var p=privateApi();
  return p&&p.getMasterState?p.getMasterState():{goals:[],clues:[],npcStates:[]};
}
function setList(list,key,on){
  var index=list.indexOf(key);
  if(on&&index<0)list.push(key);
  if(!on&&index>=0)list.splice(index,1);
}
function fmtTime(value){
  try{return new Date(value).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});}catch(error){return "";}
}
function elapsed(){
  var started=new Date(state&&state.startedAt||Date.now()).getTime();
  if(!Number.isFinite(started))started=Date.now();
  var mins=Math.max(0,Math.floor((Date.now()-started)/60000));
  var h=Math.floor(mins/60),m=mins%60;
  return h?String(h)+"h "+String(m).padStart(2,"0")+"m":String(m)+" min";
}
function strip(value){
  var node=document.createElement("div");
  node.innerHTML=String(value||"");
  return String(node.textContent||"").replace(/\s+/g," ").trim();
}
function normalize(value){
  return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}
function online(){
  return navigator.onLine!==false;
}
function updateHeader(){
  var title=el("tableModeSessionTitle");
  if(title)title.textContent=state&&state.title?state.title:"Sessão em andamento";
  var meta=el("tableModeSessionMeta");
  if(meta){
    var bits=[];
    if(state&&state.worldDate)bits.push(state.worldDate);
    if(state&&state.location)bits.push(state.location);
    bits.push(elapsed());
    meta.textContent=bits.join(" · ");
  }
  var net=el("tableModeNetwork");
  if(net){
    net.textContent=online()?"● Online":"● Offline";
    net.dataset.state=online()?"online":"offline";
  }
  updateDraftStatus();
}
function setTab(tab){
  if(!authenticated()||!state)return;
  var previous=activeTab;
  activeTab=TABLE_TABS.includes(tab)?tab:"session";
  var area=areaFor(activeTab);
  document.querySelectorAll("#tableModePanel [data-table-tab],#tableModePanel [data-table-subtab]").forEach(function(btn){
    var selected=btn.hasAttribute("data-table-area")?btn.dataset.tableArea===area:(btn.dataset.tableTab||btn.dataset.tableSubtab)===activeTab;
    btn.classList.toggle("active",selected);
    if(selected)btn.setAttribute("aria-current","page");else btn.removeAttribute("aria-current");
  });
  document.querySelectorAll("#tableModePanel [data-table-subarea]").forEach(function(nav){nav.hidden=nav.dataset.tableSubarea!==area;});
  if(previous!==activeTab){var body=document.querySelector("#tableModePanel .table-mode-body");if(body)body.scrollTop=0;}
  document.querySelectorAll("[data-table-view]").forEach(function(view){
    view.classList.toggle("active",view.getAttribute("data-table-view")===activeTab);
  });
  save();
  if(activeTab==="session"){renderSession();const host=el("tableModeSessionView");if(host&&authenticated())renderDraftVault(host);}
  if(activeTab==="npcs")renderNpcs();
  if(activeTab==="clues")renderClues();
  if(activeTab==="goals")renderGoals();
  if(activeTab==="characters")renderCharacters();
  if(activeTab==="maps")renderMaps();
  if(activeTab==="combat")renderCombat();
  if(activeTab==="scenes")renderScenes();
}
function logItem(row){
  return '<article class="table-mode-log-item"><div><strong>'+escapeHtml(row.type||"Nota")+'</strong><span>'+escapeHtml(fmtTime(row.at))+'</span></div><p>'+escapeHtml(row.text||"")+'</p></article>';
}
function sessionOverview(){
  var scene=state.table.scene||{}, combat=state.table.combat||{};
  var people=Array.isArray(combat.people)?combat.people:[], current=people.find(function(p){return p.id===combat.active;});
  var clocks=Array.isArray(scene.clocks)?scene.clocks:[];
  var completed=(master().goals||[]).filter(function(g){return goalState(g)==="completed";}).length;
  var sceneLabel=scene.title||scene.kind||"Nenhuma cena definida";
  var tension=scene.tension===undefined||scene.tension===""?"Não definida":String(scene.tension);
  return '<div class="table-mode-overview">'+
    '<button type="button" data-table-jump="scenes"><small>Cena atual · Tensão</small><strong>'+escapeHtml(sceneLabel)+'</strong><span>'+escapeHtml(tension)+' · '+clocks.length+' relógio(s)</span></button>'+
    '<button type="button" data-table-jump="combat"><small>Combate</small><strong>'+escapeHtml(current?current.name:people.length?"Participantes preparados":"Sem participantes")+'</strong><span>'+escapeHtml(people.length?"Rodada "+(combat.round||1)+" · "+people.length+" participante(s)":"Abrir iniciativa")+'</span></button>'+
    '<button type="button" data-table-jump="characters"><small>Elenco</small><strong>'+state.characters.length+' personagem(ns)</strong><span>'+state.npcs.length+' NPC(s) em cena</span></button>'+
    '<button type="button" data-table-jump="goals"><small>Objetivos</small><strong>'+completed+' concluído(s)</strong><span>Consultar objetivos e pistas</span></button>'+
  '</div>';
}
function sceneClockOverview(){
 const clocks=state.table.scene?.clocks;
 if(!Array.isArray(clocks)||!clocks.length)return "";
 return '<div class="table-narrative-clock-strip">'+clocks.slice(0,3).map(function(clock){
   var total=whole(clock.size,1,8,4),filled=whole(clock.filled,0,total);
   return '<button type="button" data-table-jump="scenes"><strong>'+escapeHtml(clock.name||"Relógio")+'</strong><span>'+filled+'/'+total+(filled===total?' · Completo':'')+'</span></button>';
 }).join("")+(clocks.length>3?'<button type="button" data-table-jump="scenes">Ver todos os relógios</button>':'')+'</div>';
}
function renderSession(){
  var root=el("tableModeSessionView");if(!root)return;
  var recent=state.log.slice().reverse().slice(0,12);
  root.innerHTML=sessionOverview()+sceneClockOverview()+
    '<div class="table-mode-session-grid">'+
      '<section class="table-mode-live-card table-mode-live-primary">'+
        '<div class="table-mode-section-title"><strong>⚡ Registro ao vivo</strong><span>'+state.log.length+' notas</span></div>'+
        '<div class="table-mode-log-form">'+
          '<select id="tableModeLogType"><option>Narrativa</option><option>Decisão</option><option>Consequência</option><option>Pista</option><option>Combate</option><option>NPC</option><option>Nota</option></select>'+
          '<textarea id="tableModeLogInput" rows="3" placeholder="O que acabou de acontecer?"></textarea>'+
          '<button id="tableModeAddLog" type="button">＋ Registrar</button>'+
        '</div>'+
      '</section>'+
      '<section class="table-mode-live-card">'+
        '<div class="table-mode-section-title"><strong>🎯 Estado da mesa</strong><span>rascunho</span></div>'+
        '<div class="table-mode-summary-stats">'+
          '<div><strong>'+state.characters.length+'</strong><span>Personagens</span></div>'+
          '<div><strong>'+state.npcs.length+'</strong><span>NPCs em cena</span></div>'+
          '<div><strong>'+state.goals.length+'</strong><span>Objetivos</span></div>'+
          '<div><strong>'+state.clues.length+'</strong><span>Pistas usadas</span></div>'+
        '</div>'+
        '<label class="table-mode-location">Local atual<input id="tableModeLocationInput" maxlength="180" value="'+escapeAttr(state.location||"")+'" placeholder="Ex.: Downtown"></label>'+
      '</section>'+
    '</div>'+
    '<section class="table-mode-live-card table-mode-log-card">'+
      '<div class="table-mode-section-title"><strong>📝 Últimos acontecimentos</strong><span>mais recente primeiro</span></div>'+
      '<div class="table-mode-log-list">'+(recent.length?recent.map(logItem).join(""):'<div class="table-mode-empty">Nenhum acontecimento registrado ainda.</div>')+'</div>'+
    '</section>';

  var add=el("tableModeAddLog"),input=el("tableModeLogInput");
  var type=el("tableModeLogType");
  var draft=state.table.noteDraft||{};
  if(input){input.value=typeof draft.text==="string"?draft.text:"";input.addEventListener("input",rememberNote);}
  if(type){if(draft.type&&Array.from(type.options).some(function(o){return o.value===draft.type;}))type.value=draft.type;type.addEventListener("change",rememberNote);}
  root.querySelectorAll("[data-table-jump]").forEach(function(btn){btn.addEventListener("click",function(){setTab(btn.dataset.tableJump);});});
  if(add)add.addEventListener("click",addLog);
  if(input)input.addEventListener("keydown",function(event){
    if((event.ctrlKey||event.metaKey)&&event.key==="Enter"){event.preventDefault();addLog();}
  });
  var location=el("tableModeLocationInput");
  if(location)location.addEventListener("input",function(){state.location=location.value;save();});
}
function rememberNote(){
  if(!state||!authenticated())return;
  var input=el("tableModeLogInput"),type=el("tableModeLogType");
  if(input)state.table.noteDraft={text:input.value,type:type?type.value:"Nota"};
  save();
}
function addLog(){
  var input=el("tableModeLogInput"),type=el("tableModeLogType");
  var value=input?input.value.trim():"";
  if(!value)return;
  state.log.push({
    id:"log-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7),
    type:type?type.value:"Nota",
    text:value,
    at:new Date().toISOString()
  });
  state.table.noteDraft={text:"",type:type?type.value:"Nota"};
  save();
  if(input){input.value="";input.focus();}
  var root=el("tableModeSessionView");
  var count=root?.querySelector(".table-mode-live-primary .table-mode-section-title span");
  if(count)count.textContent=state.log.length+" notas";
  var list=root?.querySelector(".table-mode-log-list");
  if(list)list.innerHTML=state.log.slice().reverse().slice(0,12).map(logItem).join("");
}
function npcRelations(name){
  var p=privateApi();
  var graph=p&&p.getPrivateGraph?p.getPrivateGraph():{nodes:[],edges:[]};
  var nodes=Array.isArray(graph.nodes)?graph.nodes:[];
  var edges=Array.isArray(graph.edges)?graph.edges:[];
  var target=nodes.find(function(node){
    return normalize(node.label||node.name||node.id)===normalize(name);
  });
  if(!target)return [];
  var byId=new Map(nodes.map(function(node){return [String(node.id||""),node];}));
  return edges.filter(function(edge){
    return String(edge.from||edge.source||"")===String(target.id) || String(edge.to||edge.target||"")===String(target.id);
  }).slice(0,5).map(function(edge){
    var from=String(edge.from||edge.source||""),to=String(edge.to||edge.target||"");
    var other=from===String(target.id)?byId.get(to):byId.get(from);
    return {
      name:other&&(other.label||other.name||other.id)||"Relação",
      type:edge.type||edge.label||""
    };
  });
}
function narrativeFilter(root,key,placeholder,states){
 var f=narrativeFilters[key]||(narrativeFilters[key]={query:"",status:"all"});
 var bar=element("div");bar.className="table-narrative-filter";
 var search=element("input");search.type="search";search.placeholder=placeholder;search.setAttribute("aria-label",placeholder);search.value=f.query;
 var filter=element("select");filter.setAttribute("aria-label","Filtrar "+key);
 for(const [value,label] of states)filter.add(new Option(label,value));
 filter.value=f.status;bar.append(search,filter);
 var count=element("span");count.setAttribute("role","status");bar.append(count);root.prepend(bar);
 function update(){
  f.query=search.value;f.status=filter.value;
  var cards=[...root.querySelectorAll(".table-mode-entity")],shown=0,q=normalize(f.query);
  cards.forEach(card=>{var status=card.dataset.clueState||card.dataset.goalState||(card.classList.contains("active")?"selected":"unselected");var visible=(!q||normalize(card.textContent).includes(q))&&(f.status==="all"||f.status===status);card.hidden=!visible;if(visible)shown++;});
  count.textContent=shown+" de "+cards.length;
 }
 search.addEventListener("input",update);filter.addEventListener("change",update);update();
}
function renderNpcs(){
  var root=el("tableModeNpcsView");if(!root)return;
  var list=(master().npcStates||[]).filter(function(x){
    return !x.status||["active","unknown","missing","captured"].includes(x.status);
  });
  root.innerHTML='<div class="table-mode-card-grid">'+(list.length?list.map(function(item){
    var key=String(item.id||item.name||"");
    var selected=state.npcs.includes(key);
    var rels=npcRelations(item.name||key);
    return '<article class="table-mode-entity'+(selected?" active":"")+'">'+
      '<div class="table-mode-entity-head"><div><strong>👤 '+escapeHtml(item.name||"NPC")+'</strong><small>'+escapeHtml([item.status,item.location].filter(Boolean).join(" · "))+'</small></div>'+
      '<button type="button" data-table-npc="'+escapeAttr(key)+'">'+(selected?"✓ Em cena":"＋ Em cena")+'</button></div>'+
      (item.state||item.intention?'<p>'+escapeHtml(item.state||item.intention)+'</p>':"")+
      (item.intention&&item.state?'<div class="table-mode-detail"><b>Intenção:</b> '+escapeHtml(item.intention)+'</div>':"")+
      (rels.length?'<div class="table-mode-relations">'+rels.map(function(rel){return '<span>'+escapeHtml(rel.name)+(rel.type?" · "+escapeHtml(rel.type):"")+'</span>';}).join("")+'</div>':"")+
    '</article>';
  }).join(""):'<div class="table-mode-empty">Nenhum NPC Mestre disponível.</div>')+'</div>';
  narrativeFilter(root,"NPCs","Buscar NPC",[["all","Todos"],["selected","Em cena"],["unselected","Fora de cena"]]);
  root.querySelectorAll("[data-table-npc]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var key=btn.getAttribute("data-table-npc");
      setList(state.npcs,key,!state.npcs.includes(key));
      save();renderNpcs();
    });
  });
}
function clueState(item){
  var key=String(item.id||item.title||"");
  if(state.table.clues[key])return state.table.clues[key];
  if(item.status==="discovered")return "revealed";
  if(item.status==="resolved")return "resolved";
  return "hidden";
}
function setClue(item,status){
  var key=String(item.id||item.title||"");
  state.table.clues[key]=status;
  setList(state.clues,key,status!=="hidden");
  save();renderClues();
}
function renderClues(){
  var root=el("tableModeCluesView");if(!root)return;
  var list=master().clues||[];
  root.innerHTML='<div class="table-mode-card-grid">'+(list.length?list.map(function(item){
    var key=String(item.id||item.title||"");
    var status=clueState(item);
    return '<article class="table-mode-entity" data-clue-state="'+status+'">'+
      '<div class="table-mode-entity-head"><div><strong>🧩 '+escapeHtml(item.title||"Pista")+'</strong><small>Estado nesta mesa · '+escapeHtml(status==="hidden"?"não revelada":status==="revealed"?"revelada":"resolvida")+'</small></div></div>'+
      (item.body?'<p>'+escapeHtml(item.body)+'</p>':"")+
      (item.truth?'<div class="table-mode-detail master"><b>Verdade:</b> '+escapeHtml(item.truth)+'</div>':"")+
      '<div class="table-mode-state-buttons">'+
        '<button type="button" data-clue-id="'+escapeAttr(key)+'" data-clue-status="hidden"'+(status==="hidden"?' class="active"':"")+'>Oculta</button>'+
        '<button type="button" data-clue-id="'+escapeAttr(key)+'" data-clue-status="revealed"'+(status==="revealed"?' class="active"':"")+'>Revelada</button>'+
        '<button type="button" data-clue-id="'+escapeAttr(key)+'" data-clue-status="resolved"'+(status==="resolved"?' class="active"':"")+'>Resolvida</button>'+
      '</div>'+
    '</article>';
  }).join(""):'<div class="table-mode-empty">Nenhuma pista Mestre disponível.</div>')+'</div>';
  narrativeFilter(root,"pistas","Buscar pista",[["all","Todas"],["hidden","Ocultas"],["revealed","Reveladas"],["resolved","Resolvidas"]]);
  root.querySelectorAll("[data-clue-id]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var key=btn.getAttribute("data-clue-id");
      var item=list.find(function(x){return String(x.id||x.title||"")===key;});
      if(item)setClue(item,btn.getAttribute("data-clue-status"));
    });
  });
}
function goalState(item){
  var key=String(item.id||item.title||"");
  if(state.table.goals[key])return state.table.goals[key];
  return state.goals.includes(key)?"worked":"pending";
}
function setGoal(item,status){
  var key=String(item.id||item.title||"");
  state.table.goals[key]=status;
  setList(state.goals,key,status!=="pending");
  save();renderGoals();
}
function renderGoals(){
  var root=el("tableModeGoalsView");if(!root)return;
  var list=(master().goals||[]).filter(function(x){return x.status==="active"||!x.status;});
  root.innerHTML='<div class="table-mode-card-grid">'+(list.length?list.map(function(item){
    var key=String(item.id||item.title||"");
    var status=goalState(item);
    return '<article class="table-mode-entity" data-goal-state="'+status+'">'+
      '<div class="table-mode-entity-head"><div><strong>🎯 '+escapeHtml(item.title||"Objetivo")+'</strong><small>'+escapeHtml(item.owner||"Mestre")+'</small></div></div>'+
      (item.body?'<p>'+escapeHtml(item.body)+'</p>':"")+
      '<div class="table-mode-state-buttons">'+
        '<button type="button" data-goal-id="'+escapeAttr(key)+'" data-goal-status="pending"'+(status==="pending"?' class="active"':"")+'>Pendente</button>'+
        '<button type="button" data-goal-id="'+escapeAttr(key)+'" data-goal-status="worked"'+(status==="worked"?' class="active"':"")+'>Trabalhado</button>'+
        '<button type="button" data-goal-id="'+escapeAttr(key)+'" data-goal-status="completed"'+(status==="completed"?' class="active"':"")+'>Concluído</button>'+
      '</div>'+
    '</article>';
  }).join(""):'<div class="table-mode-empty">Nenhum objetivo ativo.</div>')+'</div>';
  narrativeFilter(root,"objetivos","Buscar objetivo",[["all","Todos"],["pending","Pendentes"],["worked","Trabalhados"],["completed","Concluídos"]]);
  root.querySelectorAll("[data-goal-id]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var key=btn.getAttribute("data-goal-id");
      var item=list.find(function(x){return String(x.id||x.title||"")===key;});
      if(item)setGoal(item,btn.getAttribute("data-goal-status"));
    });
  });
}
function characterNames(){
  var c=app().characters;
  return c&&c.names?c.names():[];
}
function characterInfo(name){
  var overrides=window.TerraOmegaData&&window.TerraOmegaData.characterOverrides||{};
  var taxonomy=window.TerraOmegaData&&window.TerraOmegaData.characterTaxonomy||{};
  var meta=taxonomy.characters&&taxonomy.characters[name]||{};
  var ficha=overrides[name]||{};
  var secrets=privateApi()&&privateApi().getCharacterSecrets?privateApi().getCharacterSecrets(name):[];
  var preview="";
  var sections=Array.isArray(ficha.sections)?ficha.sections:[];
  if(sections.length)preview=strip(sections[0].content||"").slice(0,210);
  return {eyebrow:ficha.eyebrow||"",meta:meta,preview:preview,secrets:Array.isArray(secrets)?secrets:[]};
}
function renderCharacters(){
  var root=el("tableModeCharactersView");if(!root)return;
  var names=characterNames().slice().sort(function(a,b){
    var as=state.characters.includes(a)?0:1,bs=state.characters.includes(b)?0:1;
    return as-bs||a.localeCompare(b,"pt-BR");
  });
  root.innerHTML='<div class="table-mode-card-grid">'+(names.length?names.map(function(name){
    var selected=state.characters.includes(name),info=characterInfo(name);
    var chips=[];
    if(info.meta.type)chips.push(info.meta.type);
    if(info.meta.status)chips.push(info.meta.status);
    if(Array.isArray(info.meta.nuclei))chips=chips.concat(info.meta.nuclei.slice(0,2));
    return '<article class="table-mode-entity'+(selected?" active":"")+'">'+
      '<div class="table-mode-entity-head"><div><strong>🦸 '+escapeHtml(name)+'</strong><small>'+escapeHtml(info.eyebrow||chips.join(" · "))+'</small></div>'+
      '<button type="button" data-table-character="'+escapeAttr(name)+'">'+(selected?"✓ Em cena":"＋ Em cena")+'</button></div>'+
      (info.preview?'<p>'+escapeHtml(info.preview)+'</p>':"")+
      (chips.length?'<div class="table-mode-relations">'+chips.map(function(x){return '<span>'+escapeHtml(x)+'</span>';}).join("")+'</div>':"")+
      (info.secrets.length?'<details class="table-mode-secrets"><summary>🔒 Segredos ('+info.secrets.length+')</summary><ul>'+info.secrets.map(function(s){return '<li>'+escapeHtml(s)+'</li>';}).join("")+'</ul></details>':"")+
    '</article>';
  }).join(""):'<div class="table-mode-empty">Nenhum personagem disponível.</div>')+'</div>';
  narrativeFilter(root,"personagens","Buscar personagem",[["all","Todos"],["selected","Em cena"],["unselected","Fora de cena"]]);
  root.querySelectorAll("[data-table-character]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var name=btn.getAttribute("data-table-character");
      setList(state.characters,name,!state.characters.includes(name));
      save();renderCharacters();
    });
  });
}
var maps={
  city:{label:"Vanguard Bay",src:"images/maps/vanguard-bay-visao-geral.webp",alt:"Mapa geral de Vanguard Bay"},
  transport:{label:"Transporte",src:"images/maps/vanguard-bay-transporte.webp",alt:"Mapa de transporte de Vanguard Bay"},
  national:{label:"Mapa Nacional",src:"images/maps/estados-unidos-cidades-externas.svg",alt:"Mapa nacional do Universo Oblívio — Terra Omega"},
  crime:{label:"Criminalidade",src:"images/editorial/vanguard-bay-criminalidade.webp",alt:"Mapa e dossiê de criminalidade de Vanguard Bay"}
};
function renderMaps(){
  var root=el("tableModeMapsView");if(!root)return;
  var current=maps[mapKey]||maps.city;
  root.innerHTML=
    '<div class="table-mode-map-tabs">'+Object.keys(maps).map(function(key){
      return '<button type="button" data-table-map="'+key+'"'+(key===mapKey?' class="active"':"")+'>'+escapeHtml(maps[key].label)+'</button>';
    }).join("")+'</div>'+
    '<figure class="table-mode-map-stage"><img src="'+escapeAttr(current.src)+'" alt="'+escapeAttr(current.alt)+'"><figcaption>'+escapeHtml(current.label)+' · toque na imagem para ampliar</figcaption></figure>';
  root.querySelectorAll("[data-table-map]").forEach(function(btn){
    btn.addEventListener("click",function(){mapKey=btn.getAttribute("data-table-map");save();renderMaps();});
  });
  var img=root.querySelector(".table-mode-map-stage img");
  if(img)img.addEventListener("click",function(){
    var viewer=el("tableModeMapViewer"),full=el("tableModeMapFull");
    if(full){full.src=img.src;full.alt=img.alt;}
    if(viewer)viewer.classList.add("show");
  });
}

function whole(v,min,max,fallback=0){const n=Number(v);return Number.isFinite(n)?Math.max(min,Math.min(max,Math.trunc(n))):fallback;}
function combatState(s){
 const t=s.table;
 if(!t.combat||typeof t.combat!=="object")t.combat={round:1,active:"",people:[]};
 const c=t.combat;
 if(!Array.isArray(c.people))c.people=[];
 c.round=whole(c.round,1,9999,1);
 if(typeof c.active!=="string")c.active="";
 return c;
}
function orderedPeople(c){return c.people.slice().sort((a,b)=>b.initiative-a.initiative||(b.tie||0)-(a.tie||0));}
function advanceCombat(c){
 const order=orderedPeople(c);
 if(!order.length){c.active="";return;}
 const i=order.findIndex(p=>p.id===c.active);
 if(i===order.length-1){c.round++;c.active=order[0].id;}
 else c.active=order[i+1].id;
}
function clockDelta(result){return result==="Corte Editorial"?2:result==="Fracasso"?1:0;}
function element(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
function action(label,fn){const b=element("button",label);b.type="button";b.onclick=fn;return b;}
function labeled(host,label,input){const l=element("label");l.append(element("span",label),input);host.append(l);return input;}
function input(host,label,type="text",v=""){const i=element("input");i.type=type;i.value=v;i.setAttribute("aria-label",label);return labeled(host,label,i);}
function select(host,label,opts){const i=element("select");for(const v of opts){const o=element("option",v);o.value=v;i.append(o);}i.setAttribute("aria-label",label);return labeled(host,label,i);}
function id(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);}
function toolCard(host,title){const s=element("section");s.className="table-mode-live-card table-jlu-card";s.append(element("h3",title));host.append(s);return s;}
function sheetInitiative(f){
 const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const n=k=>whole(f[k],-999,99999);
 const names=Object.entries(f).filter(([k])=>/^Powers Line (?:1|2|3\.\d+)$/.test(k)).map(([,v])=>norm(v));
 const speed=names.some(x=>/^velocidade sobre humana(?: |$)/.test(x)),force=names.some(x=>/^forca de aceleracao(?: |$)/.test(x));
 const genius=/^(?:o )?genio$/.test(norm(f.Archetype)),bonus=speed&&!force?5:0,penalty=genius?n("Attribute Total 5"):0;
 const forceGrades=names.filter(x=>/^forca de aceleracao(?: |$)/.test(x)).map(x=>{const m=x.match(/\b(?:grau|g)\s*([1-5]|iii|iv|ii|i|v)\b/);return m?({i:1,ii:2,iii:3,iv:4,v:5}[m[1]]||Number(m[1])):0;});
 const g=forceGrades.length===1?forceGrades[0]:0;
 const cronalGrades=names.filter(x=>/^manipulacao cronal(?: |$)/.test(x)).map(x=>{const m=x.match(/\b(?:grau|g)\s*([1-5]|iii|iv|ii|i|v)\b/);return m?({i:1,ii:2,iii:3,iv:4,v:5}[m[1]]||Number(m[1])):0;});
 const cronal=Math.max(0,...cronalGrades);
 const cronalNote=cronal?" + "+cronal+" (Percepção Acelerada, p. 126)":cronalGrades.length?"; Manipulação Cronal: confirme Grau para Iniciativa":"";

 const movement={1:"Movimento Acelerado mediante ativação",2:"Movimento gratuito 1/Turno antes ou depois do Ataque",3:"2 Zonas/Ação de Movimento",4:"3 Zonas/Ação de Movimento; movimento gratuito antes ou depois de cada Ataque",5:"ignora Zonas"};
 const forceNote=force?(g?"; Força de Aceleração G"+g+": confira +"+(3*g)+" Agilidade já incorporada ao total; "+movement[g]+" (pp. 103–105). Não somado novamente":"; Força de Aceleração: confirme Grau e Agilidade final (p. 103)"):"";
 const gradeOf=prefix=>Math.max(0,...names.filter(x=>x===prefix||x.startsWith(prefix+" ")).map(x=>{const m=x.match(/\b(?:grau|g)\s*([1-5]|iii|iv|ii|i|v)\b/);return m?({i:1,ii:2,iii:3,iv:4,v:5}[m[1]]||Number(m[1])):0;}));
 const sg=gradeOf("velocidade sobre humana"),vg=gradeOf("voo"),pg=gradeOf("portais");
 const speedMovement={1:"Disparada passiva: movimento como Reação",2:"1 movimento gratuito/Turno antes ou depois do Ataque",3:"2 Zonas/Ação de Movimento",4:"3 Zonas/Ação de Movimento e movimento gratuito antes/depois de cada Ataque",5:"ignora Zonas"};
 const movementNote=speed&&!force&&sg?"; Velocidade Sobre-Humana G"+sg+": "+speedMovement[sg]+" (pp. 130–131)":"";
 const situationalNote=(vg?"; Pouso de Super-Herói +"+vg+" somente ao entrar aterrissando (p. 132)":"")+(pg?"; Chegar com Estilo +"+pg+" para Herói e equipe, 1/Edição ao chegar por portais (p. 133)":"");
 return {value:10+n("Attribute Total 3")+bonus+cronal-penalty,notes:"Iniciativa: 10 + Agilidade"+(bonus?" + 5 (Velocidade Sobre-Humana, p. 130)":"")+cronalNote+(genius?" - Mente (O Gênio, p. 65)":"")+(speed&&force?"; poderes incompatíveis, revise antes de combater (p. 130)":"")+forceNote+movementNote+situationalNote+"; ajuste os efeitos situacionais manualmente."};
}
// Livro p. 149: recuperação por Rodada, não por Turno. Não alterar recursos automaticamente.
function regenerationNote(f){
 const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const matches=Object.entries(f).filter(([k,v])=>/^Powers Line (?:1|2|3\.\d+)$/.test(k)&&/^regeneracao(?: |$)/.test(norm(v)));
 if(!matches.length)return "";
 if(matches.length!==1)return "Regeneração: linhas duplicadas; confira Grau e recuperação antes de aplicar (p. 149).";
 const m=norm(matches[0][1]).match(/\b(?:grau|g)\s*([1-5]|iii|iv|ii|i|v)\b/),g=m?({i:1,ii:2,iii:3,iv:4,v:5}[m[1]]||Number(m[1])):0;
 if(!g)return "Regeneração: confirme Grau para calcular recuperação no início da Rodada (p. 149).";
 return "Regeneração G"+g+": recupere "+(g+1)+" DET no início de cada Rodada, até o máximo (p. 149); aplique manualmente."+(g>=4?" Status negativos terminam ao fim do próximo Turno.":"");
}
function sheetReference(f){
 const take=k=>String(f[k]??"").slice(0,300);
 const lines=re=>Object.keys(f).filter(k=>re.test(k)).sort((a,b)=>a.localeCompare(b,"en",{numeric:true})).map(take).filter(x=>x.trim()).slice(0,32);
 return {origin:take("Origin"),archetype:take("Archetype"),attributes:["Potência","Precisão","Agilidade","Resistência","Mente","Espírito"].map((name,i)=>({name,value:take("Attribute Total "+(i+1))})),block:take("Block Total"),dodge:take("Dodge Total"),powers:lines(/^Powers Line (?:1|2|3\.\d+)$/),traits:lines(/^(?:TRAIT [1-8]|Trait 9)$/),knowledge:lines(/^(?:KNOWLEDGE [1-8]|Knowledge 9)$/),limitations:lines(/^(?:LIMITATION [1-8]|Limitation 9)$/)};
}
function sheetParticipant(sheet,continueSession=false){
 const f=sheet.fields||{},n=k=>whole(f[k],-999,99999),initiative=sheetInitiative(f),max=Math.max(0,n("Resolve Total"));
 const raw=String(f["Resolve Pool"]??"").trim(),validPool=/^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw));
 const resolve=continueSession&&validPool?whole(raw,0,max):max;
 const condition=continueSession?[["Tired","Cansado"],["Wounded","Ferido"],["Defeated","Derrotado"]].filter(([k])=>f[k]==="Yes").map(([,label])=>label).join(", "):"";
 const note=continueSession?(validPool?"Continuação: DET atual e condições da ficha pública importadas; alterações na mesa não sincronizam a ficha.":"Continuação: DET atual ausente ou inválida; usado o máximo. Confira com o jogador."):"Nova sessão: DET máxima e condições limpas apenas na cópia da mesa.";
 return {id:id(),name:String(f["HERO NAME"]||sheet.title||"Herói"),kind:"Herói",tier:String(f.Tier||""),initiative:initiative.value,tie:0,resolve,max,defense:n("Defense Total"),rd:Math.max(0,n("Damage Reduction")),attack:n("Attack Total"),damage:String(f["Damage Total"]||""),condition,notes:[initiative.notes,regenerationNote(f),note].filter(Boolean).join(" "),sheetRef:sheetReference(f)};
}

const THREAT_TIERS={E:[5,12,0,"1d6"],D:[12,15,1,"1d6"],C:[15,18,2,"1d6"],B:[20,21,3,"1d8"],A:[30,25,4,"1d8"],S:[50,30,5,"1d12"]};
const GROUP_MULTIPLIER={"Próxima":3,"Afastada":4,"Distante":5,"Zona inteira":10};
function threatBaseline(tier,archetypes,heroes,area){
 const row=THREAT_TIERS[tier];if(!row)return null;
 const group=archetypes.includes("Grupo"),minion=archetypes.includes("Capanga"),villain=archetypes.includes("Vilão");
 return {resolve:row[0]*(group?(GROUP_MULTIPLIER[area]||3):1),defense:row[1],attack:row[2],die:row[3],conditions:minion?0:villain?Math.min(10,2+whole(heroes,0,100)):3};
}

function draftFingerprint(value){
 if(!value)return "";
 const copy=JSON.parse(JSON.stringify(value));
 if(copy.table){delete copy.table.tab;delete copy.table.map;}
 return JSON.stringify(copy);
}
function hasProgress(d){
 return !!(d&&(d.title||d.worldDate||d.location||d.log?.length||d.characters?.length||d.npcs?.length||d.goals?.length||d.clues?.length||d.table?.noteDraft?.text||d.table?.sceneEditDraft?.title||d.table?.sceneEditDraft?.tension||d.table?.scene?.title||d.table?.scene?.tension||d.table?.scene?.clocks?.length||d.table?.sceneHistory?.length||d.table?.combat?.people?.length));
}
function protectedCurrent(){return !!(state&&vault.saved&&vault.saved===draftFingerprint(state));}
function updateDraftStatus(){
 const status=el("tableModeDraftStatus"),button=el("tableModeSaveProtected");
 if(status){status.textContent=storageFailed?"⚠ Falha no salvamento local":protectedCurrent()?"✓ Cópia protegida atualizada":hasProgress(state)?"Local · sem backup atualizado":"Rascunho desta aba";status.dataset.state=storageFailed||hasProgress(state)&&!protectedCurrent()?"offline":"online";}
 if(button){button.disabled=vault.busy||!online()||!state||protectedCurrent();button.textContent=vault.busy?"Salvando…":"💾 Salvar mesa";}
 const box=el("tableModeDraftVault");if(!box)return;
 const message=box.querySelector("[data-vault-message]");
 if(message)message.textContent=vault.message||(protectedCurrent()?"Cópia protegida atualizada.":online()?"Salve uma cópia protegida antes de fechar a aba.":"Offline: rascunho nesta aba. Salve a cópia protegida ao reconectar.");
 box.querySelectorAll("[data-vault-action]").forEach(b=>{b.disabled=vault.busy||!online()||(b.dataset.vaultAction==="restore"&&(!vault.checked||!vault.record))||(b.dataset.vaultAction==="store"&&protectedCurrent());});
}
function resetVault(){
 vault={record:null,checked:false,busy:false,saved:null,message:"",generation:vault.generation+1};
}
async function vaultQuery(){
 if(vault.busy||!authenticated()||!online())return;
 const generation=vault.generation;vault.busy=true;updateDraftStatus();
 try{
  const data=await backend().request("/api/master?action=table-draft",{method:"GET",cache:"no-store"});
  if(generation!==vault.generation||!authenticated())return;
  vault.record=data.record||null;vault.checked=true;vault.saved=vault.record?draftFingerprint(vault.record.draft):null;
  vault.message=vault.record?"Cópia remota: "+new Date(vault.record.savedAt).toLocaleString("pt-BR")+" · "+String(vault.record.draft.title||"Mesa sem título"):"Ainda não existe cópia protegida.";
 }catch(e){if(generation===vault.generation){vault.checked=false;vault.message="Não foi possível consultar o cofre: "+e.message;}}
 finally{if(generation===vault.generation){vault.busy=false;updateDraftStatus();}}
}
async function vaultStore(){
 if(vault.busy||!authenticated()||!online()||!state||protectedCurrent())return;
 const generation=vault.generation,snapshot=JSON.parse(JSON.stringify(state)),known=vault.checked,revision=vault.record?.revision||null;
 vault.busy=true;updateDraftStatus();
 try{
  const data=await backend().request("/api/master?action=table-draft",{method:"GET",cache:"no-store"});
  if(generation!==vault.generation||!authenticated())return;
  const remote=data.record||null;
  if(known&&(remote?.revision||null)!==revision){
   vault.record=remote;vault.checked=false;vault.saved=remote?draftFingerprint(remote.draft):null;
   vault.message="A cópia protegida mudou em outro dispositivo. Consulte ou restaure antes de decidir substituir.";
   showToast(vault.message,"warning",6500);return;
  }
  if(remote&&draftFingerprint(remote.draft)===draftFingerprint(snapshot)){
   vault.record=remote;vault.checked=true;vault.saved=draftFingerprint(snapshot);vault.message="Cópia protegida atualizada.";return;
  }
  if(remote&&!confirm("Substituir a cópia protegida de "+new Date(remote.savedAt).toLocaleString("pt-BR")+" ("+String(remote.draft.title||"Mesa sem título")+") pelo rascunho atual?")){vault.record=remote;vault.checked=true;vault.saved=draftFingerprint(remote.draft);vault.message="Salvamento cancelado. Nenhuma cópia foi substituída.";return;}
  const result=await backend().request("/api/master?action=table-draft",{method:"POST",body:{draft:snapshot,expectedRevision:remote?.revision||null}});
  if(generation!==vault.generation||!authenticated())return;
  vault.record={revision:result.revision,savedAt:result.savedAt,draft:snapshot};vault.checked=true;vault.saved=draftFingerprint(snapshot);
  vault.message="Cópia protegida salva: "+new Date(result.savedAt).toLocaleString("pt-BR");
  showToast(vault.message,"success",3500);
 }catch(e){if(generation===vault.generation){vault.checked=false;vault.saved=null;vault.message="Falha ao salvar. Rascunho local preservado. "+e.message;showToast(vault.message,"warning",6000);}}
 finally{if(generation===vault.generation){vault.busy=false;updateDraftStatus();}}
}
function vaultRestore(){
 if(!authenticated()||vault.busy||!vault.checked||!vault.record)return;
 if(!confirm("Restaurar a cópia protegida de "+new Date(vault.record.savedAt).toLocaleString("pt-BR")+"? O rascunho desta aba será substituído."))return;
 state=ensure(JSON.parse(JSON.stringify(vault.record.draft)));combatUndo=null;activeTab=state.table.tab||"session";mapKey=state.table.map||"city";vault.saved=draftFingerprint(state);vault.message="Cópia protegida restaurada.";
 save();render();showToast("Cópia protegida restaurada.","success",3500);
}
function renderDraftVault(host){
 const box=toolCard(host,"Cofre de rascunho do Mestre");box.id="tableModeDraftVault";
 box.append(element("p","Salvar mesa cria uma cópia criptografada no servidor, sem publicar no Diário nem exigir deploy. O rascunho desta aba não é um backup permanente."));
 const status=element("p");status.dataset.vaultMessage="true";status.setAttribute("role","status");
 const query=action("Consultar cópia protegida",vaultQuery);query.dataset.vaultAction="query";
 const store=action("Salvar cópia protegida",vaultStore);store.dataset.vaultAction="store";
 const restore=action("Restaurar cópia protegida",vaultRestore);restore.dataset.vaultAction="restore";
 box.append(query,store,restore,status);updateDraftStatus();
}

function renderThreatBuilder(root,c){
 const box=toolCard(root,"Criador de ameaças · p. 299–304");
 box.append(element("p","Modelo oficial de ameaça, não uma ficha de herói: escolha conceito, Tier, atributos, valores de combate, 2–4 poderes sugeridos e arquétipos. Todos os valores finais são revisáveis pelo Editor."));
 const g=element("div");g.className="table-jlu-grid";box.append(g);
 const name=input(g,"Nome da ameaça"),tier=select(g,"Tier da ameaça",Object.keys(THREAT_TIERS));tier.value="D";
 const heroCount=input(g,"Heróis enfrentados","number",String(c.people.filter(p=>p.kind==="Herói").length||1));
 const area=select(g,"Área do Grupo",Object.keys(GROUP_MULTIPLIER));
 const arch=element("div");arch.className="table-jlu-grid";box.append(element("h4","Arquétipos de ameaça"),arch);
 const choices=["Brutamonte","Capanga","Chefão","Furtivo","General","Gênio","Gigante","Grupo","Monstro Imortal","Predador","Vilão"].map(n=>{const e=element("input");e.type="checkbox";e.setAttribute("aria-label",n);const l=element("label");l.append(e,element("span",n));arch.append(l);return [n,e];});
 const chosen=()=>choices.filter(x=>x[1].checked).map(x=>x[0]);
 const stats=element("div");stats.className="table-jlu-grid";box.append(stats);
 const attrs=Object.fromEntries(["Potência","Precisão","Agilidade","Resistência","Mente","Espírito"].map(n=>[n,input(stats,n+" da ameaça","number","0")]));
 const det=input(stats,"Determinação final da ameaça","number"),def=input(stats,"Defesa final da ameaça","number"),atk=input(stats,"Ataque final da ameaça","number"),ini=input(stats,"Iniciativa da ameaça","number","10"),rd=input(stats,"RD da ameaça","number","0"),dmg=input(stats,"Dano final da ameaça");
 const condition=input(stats,"Caixas de condição","number"),power=input(stats,"Poderes e Graus"),protocol=input(stats,"Protocolo"),contingency=input(stats,"Plano de contingência"),abilities=input(stats,"Habilidades especiais e táticas");
 const hint=element("p");box.append(hint);
 function apply(){const a=chosen(),b=threatBaseline(tier.value,a,heroCount.value,area.value);det.value=b.resolve;def.value=b.defense;atk.value=b.attack;dmg.value=b.die;condition.value=b.conditions;ini.value=10+whole(attrs.Agilidade.value,-999,999);hint.textContent="Bônus de ataque e dado são valores-base da tabela, ajuste para cada ataque. "+(a.includes("Capanga")?"Capanga: uma ação por turno; nocaute ao sofrer dano, sem condições. ":"")+(a.includes("Vilão")?"Vilão: ação extra no fim do turno de cada herói; Duro na Queda. ":"")+(a.includes("Chefão")?"Chefão: ação no fim do turno de cada herói. ":"")+(a.includes("Grupo")?"Grupo: determinação compartilhada; ajuste dano, área e baixas durante a cena. ":"");}
 box.append(action("Aplicar valores oficiais do Tier",apply));apply();
 box.append(action("Adicionar ameaça à mesa",()=>{
  if(!name.value.trim())return;
  const a=chosen(),max=whole(det.value,0,99999);
  if(a.includes("Capanga")&&a.includes("Vilão")){hint.textContent="Capanga e Vilão têm regras incompatíveis de condições. Revise os arquétipos.";return;}
  const attributes=Object.fromEntries(Object.entries(attrs).map(([k,v])=>[k,whole(v.value,-999,999)]));
  const details={archetypes:a,attributes,conditions:whole(condition.value,0,10),area:a.includes("Grupo")?area.value:"",powers:power.value.slice(0,2000),protocol:protocol.value.slice(0,2000),contingency:contingency.value.slice(0,2000),abilities:abilities.value.slice(0,2000)};
  combatRemember(c);c.people.push({id:id(),name:name.value.trim().slice(0,120),kind:"Ameaça",tier:tier.value,initiative:whole(ini.value,-999,999),tie:0,resolve:max,max,defense:whole(def.value,0,999),rd:whole(rd.value,0,999),attack:whole(atk.value,-999,999),damage:dmg.value.slice(0,120),condition:"",notes:[a.join(", "), "Caixas de condição: "+details.conditions, "Poderes: "+details.powers, "Protocolo: "+details.protocol,"Contingência: "+details.contingency,"Habilidades: "+details.abilities].join(" · "),threat:details});save();renderCombat();
 }));
}

function combatRemember(c){combatUndo={snapshot:JSON.parse(JSON.stringify(c)),state:state};}
function combatChange(c,fn){combatRemember(c);fn();save();renderCombat();}
function combatUndoLast(){
 if(!combatUndo||combatUndo.state!==state)return;
 state.table.combat=combatUndo.snapshot;combatUndo=null;save();renderCombat();
}
function combatGroup(host,title,key){
 const box=element("details");box.className="table-jlu-disclosure table-mode-live-card";box.dataset.combatGroup=key;
 box.append(element("summary",title));const body=element("div");box.append(body);host.append(box);return body;
}
function combatRoller(host,c){
 const box=combatGroup(host,"🎲 Rolagem rápida","roll");
 const grid=element("div");grid.className="table-jlu-grid table-jlu-card";box.append(grid);
 const who=select(grid,"Participante",[""]);who.replaceChildren(new Option("Sem participante",""));for(const p of orderedPeople(c))who.add(new Option(p.name,p.id));
 const mode=select(grid,"Tipo de rolagem",["Teste d20","Ataque d20","d6","d8","d12"]);
 const mod=input(grid,"Modificador total","number","0");
 const options=select(grid,"Modo do d20",["Normal","Vantagem","Desvantagem"]);
 const attr=select(grid,"Atributo da ficha",["Manual","Potência","Precisão","Agilidade","Resistência","Mente","Espírito"]);
 const result=element("p",c.lastRoll?.text||"Resultado de referência; o Editor interpreta o teste.");box.append(result);
 function suggested(){const participant=c.people.find(p=>p.id===who.value),isTest=mode.value==="Teste d20";attr.disabled=!isTest;options.disabled=!mode.value.includes("d20");if(mode.value==="Ataque d20"&&participant){mod.value=String(participant.attack||0);return;}const a=isTest&&attr.value!=="Manual"?participant?.sheetRef?.attributes?.find(a=>a.name===attr.value):null;mod.value=a&&a.value!==""&&Number.isFinite(Number(a.value))?a.value:"0";}
 const active=c.people.find(p=>p.id===c.active);if(active)who.value=active.id;
 [who,mode,attr].forEach(x=>x.addEventListener("change",suggested));suggested();
 box.append(action("Rolar",()=>{const sides=mode.value==="d6"?6:mode.value==="d8"?8:mode.value==="d12"?12:20;
 const die=()=>Math.floor(Math.random()*sides)+1,first=die(),second=sides===20&&options.value!=="Normal"?die():null;
 const chosen=second===null?first:options.value==="Vantagem"?Math.max(first,second):Math.min(first,second);
 const bonus=whole(mod.value,-99999,99999),label=who.value?(c.people.find(p=>p.id===who.value)?.name||"")+" · ":"";
 const text=label+mode.value+": "+first+(second===null?"":" / "+second+" ("+options.value+")")+" → "+chosen+(bonus>=0?" + ":" − ")+Math.abs(bonus)+" = "+(chosen+bonus);
 c.lastRoll={text,at:new Date().toISOString()};save();result.textContent=text;}));
 box.append(element("p","Confira modificadores, fontes adicionais de vantagem/desvantagem e efeitos situacionais. Nenhum resultado aplica dano ou altera recursos."));
}
function renderSheetReference(card,p){
 if(!p.sheetRef)return;
 const d=element("details");d.className="table-jlu-reference";d.append(element("summary","Consultar ficha importada"));
 const r=p.sheetRef;
 if(r.origin||r.archetype)d.append(element("p",[r.origin,r.archetype].filter(Boolean).join(" · ")));
 if(Array.isArray(r.attributes))d.append(element("p",r.attributes.map(x=>x.name+" "+(x.value||"—")).join(" · ")));
 if(r.block||r.dodge)d.append(element("p","Bloqueio "+(r.block||"—")+" · Esquiva "+(r.dodge||"—")));
 for(const [label,key] of [["Poderes","powers"],["Traços","traits"],["Conhecimentos","knowledge"],["Limitações","limitations"]]){
  if(!Array.isArray(r[key])||!r[key].length)continue;
  d.append(element("h4",label));const ul=element("ul");r[key].forEach(x=>ul.append(element("li",x)));d.append(ul);
 }
 d.append(element("p","Cópia de consulta da ficha no momento da importação. Não altera a ficha original."));card.append(d);
}
function renderCombat(){
 const root=el("tableModeCombatView");if(!root||!authenticated())return;
 root.replaceChildren();const c=combatState(state);
 const top=toolCard(root,"Combate · Rodada "+c.round);
 top.classList.add("table-jlu-combat-top");
 const active=c.people.find(p=>p.id===c.active);
 const order=orderedPeople(c),position=order.findIndex(p=>p.id===c.active),next=order.length?order[(position+1)%order.length]:null;
 const focus=element("div");focus.className="table-jlu-turn";
 focus.append(element("small","TURNO ATUAL"),element("strong",active?active.name:"Ainda não iniciado"),element("span",next?"Próximo: "+next.name:"Adicione participantes para começar"));top.append(focus);
 const rule=element("details");rule.className="table-jlu-reference";rule.append(element("summary","Regras de iniciativa e turno"),element("p","Iniciativa: 10 + Agilidade; maior primeiro. Empates: Teste de Agilidade, com resultado registrado pelo Editor. Livro p. 213. Ações especiais e condições não são aplicadas automaticamente."));top.append(rule);
 const controls=element("div");controls.className="table-jlu-quick";
 const advance=action("Avançar turno",()=>combatChange(c,()=>advanceCombat(c)));advance.disabled=!c.people.length;advance.className="table-jlu-main-action";
 const undo=action("Desfazer",combatUndoLast);undo.disabled=!combatUndo||combatUndo.state!==state;
 controls.append(advance,undo);top.append(controls);
 const list=toolCard(root,"Ordem de iniciativa");
 const manualHost=combatGroup(root,"＋ Adicionar participante","manual");
 const manual=toolCard(manualHost,"Adicionar herói, NPC ou ameaça");
 const grid=element("div");grid.className="table-jlu-grid";manual.append(grid);
 const name=input(grid,"Nome"),kind=select(grid,"Tipo",["Herói","Ameaça","Capanga","Vilão","Chefão","Grupo","NPC"]),tier=select(grid,"Tier",["E","D","C","B","A","S","S+","Especial"]),init=input(grid,"Iniciativa final","number","10"),resolve=input(grid,"Determinação máxima","number","0"),defense=input(grid,"Defesa","number","0"),rd=input(grid,"RD","number","0"),attack=input(grid,"Bônus de ataque","number","0"),damage=input(grid,"Dano"),notes=input(grid,"Protocolo / contingência / habilidades");
 manual.append(element("p","Ameaças: valores preenchidos pelo Editor conforme o capítulo 10. Capangas e Vilões têm regras especiais; nenhuma estatística de ameaça é inferida do Tier."));
 manual.append(action("Adicionar participante",()=>{if(!name.value.trim())return;const max=whole(resolve.value,0,99999);combatRemember(c);c.people.push({id:id(),name:name.value.trim().slice(0,120),kind:kind.value,tier:tier.value,initiative:whole(init.value,-999,999),tie:0,resolve:max,max,defense:whole(defense.value,0,999),rd:whole(rd.value,0,999),attack:whole(attack.value,-999,999),damage:damage.value.slice(0,120),condition:"",notes:notes.value.slice(0,1000)});save();renderCombat();}));
 renderThreatBuilder(combatGroup(root,"＋ Criar ameaça","threat"),c);
 const shared=toolCard(combatGroup(root,"＋ Importar ficha JLU","sheet"),"Importar ficha pública");
 const picker=select(shared,"Ficha compartilhada",[""]);const importMode=select(shared,"Modalidade de importação",["Nova sessão","Continuar sessão"]);const status=element("p","Carregue a lista quando estiver online. A importação cria uma cópia de combate; não altera a ficha publicada.");shared.append(status);
 shared.append(action("Carregar fichas",async()=>{try{const data=await backend().request("/api/jlu-sheets",{method:"GET",cache:"no-store"},false);if(!authenticated()||!root.contains(picker))return;picker.replaceChildren(new Option("Escolha a ficha",""));for(const r of data.items||[])picker.add(new Option(r.hero||r.title,r.id));status.textContent=(data.items||[]).length+" ficha(s) disponível(is).";}catch(e){status.textContent="Não foi possível carregar a biblioteca."}}));
 shared.append(action("Adicionar à mesa",async()=>{if(!picker.value)return;const selectedId=picker.value,continuing=importMode.value==="Continuar sessão";try{const data=await backend().request("/api/jlu-sheets?id="+encodeURIComponent(selectedId),{method:"GET",cache:"no-store"},false);if(!authenticated()||!root.contains(picker)||!data.sheet?.fields)return;combatRemember(c);c.people.push(sheetParticipant(data.sheet,continuing));save();renderCombat();}catch(e){status.textContent="Não foi possível importar a ficha."}}));
 combatRoller(root,c);
 const settings=combatGroup(root,"Opções de combate","settings");
 settings.append(action("Reiniciar rodada e ordem",()=>{if(!confirm("Reiniciar a contagem de rodadas sem apagar participantes?"))return;combatChange(c,()=>{c.round=1;c.active="";});}));
 for(const p of orderedPeople(c)){
  const card=element("article");card.className="table-jlu-participant";card.dataset.combatId=p.id;
  if(c.active===p.id)card.classList.add("active");
  card.append(element("h4",(c.active===p.id?"▶ ":"")+p.name+" · "+p.kind+" · "+p.tier));
  card.append(element("p","Iniciativa "+p.initiative+" · Determinação "+p.resolve+"/"+p.max+" · Defesa "+p.defense+" · RD "+p.rd+" · Ataque "+p.attack+" · Dano "+(p.damage||"—")));
  const bar=element("div");bar.className="table-jlu-resolve";bar.setAttribute("role","progressbar");bar.setAttribute("aria-label","Determinação de "+p.name);bar.setAttribute("aria-valuemin","0");bar.setAttribute("aria-valuemax",String(p.max||0));bar.setAttribute("aria-valuenow",String(p.resolve||0));const fill=element("span");fill.style.width=(p.max?Math.max(0,Math.min(100,p.resolve/p.max*100)):0)+"%";bar.append(fill);card.append(bar);
  const quick=element("div");quick.className="table-jlu-quick";
  for(const delta of [-5,-1,1,5]){const btn=action((delta>0?"+":"")+delta+" DET",()=>combatChange(c,()=>{p.resolve=whole(p.resolve+delta,0,p.max);}));btn.disabled=delta<0?p.resolve<=0:p.resolve>=p.max;quick.append(btn);}
  card.append(quick);
  if(p.condition)card.append(element("p","Condições / status: "+p.condition));
  if(p.kind==="Herói"&&p.resolve===0)card.append(element("p","DET esgotada: marque uma Condição e o status Vulnerável conforme p. 213. Controle manual pelo Editor."));
  const edit=element("details");edit.className="table-jlu-reference";edit.append(element("summary","Ajustar iniciativa, condições e valores"));card.append(edit);
  const g=element("div");g.className="table-jlu-grid";edit.append(g);
  const ini=input(g,"Iniciativa de "+p.name,"number",p.initiative),tie=input(g,"Desempate de "+p.name,"number",p.tie||0),current=input(g,"Determinação de "+p.name,"number",p.resolve),condition=input(g,"Condições / status de "+p.name,"text",p.condition||"");
  edit.append(action("Atualizar",()=>combatChange(c,()=>{p.initiative=whole(ini.value,-999,999);p.tie=whole(tie.value,-999,999);p.resolve=whole(current.value,0,p.max);p.condition=condition.value.slice(0,250);})),action("Iniciar turno",()=>combatChange(c,()=>{c.active=p.id;})),action("Remover",()=>{if(!confirm("Remover "+p.name+" da mesa?"))return;combatChange(c,()=>{c.people=c.people.filter(x=>x.id!==p.id);if(c.active===p.id)c.active="";});}));
  renderSheetReference(card,p);
  if(p.threat?.attributes)card.append(element("p",Object.entries(p.threat.attributes).map(([k,v])=>k+" "+v).join(" · ")));
  if(p.notes){const details=element("details");details.className="table-jlu-reference";details.append(element("summary","Notas e regras especiais"),element("p",p.notes));card.append(details);}list.append(card);
 }
 if(!c.people.length)list.append(element("p","Nenhum participante."));
}

// Livro básico, p. 211. The plus sign for D–A Impossible means a minimum.
const TENSION_DIFFICULTIES=["Rotineiro","Desafiador","Difícil","Heroico","Impossível"];
const TENSION_BY_TIER={D:[12,15,18,21,26],C:[15,18,21,24,28],B:[18,21,24,27,31],A:[21,25,29,33,36],S:[5,8,10,15,20]};
function tensionReference(tier,difficulty,attributeBase){
 const index=TENSION_DIFFICULTIES.indexOf(difficulty),row=TENSION_BY_TIER[tier];
 if(!row||index<0)return null;
 const raw=String(attributeBase??"").trim();
 if(tier==="S"&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))))return null;
 return {value:row[index]+(tier==="S"?Number(raw):0),minimum:index===4&&tier!=="S"};
}
function renderTensionReference(root,target){
 const box=toolCard(root,"Referência de Tensão · p. 211"),grid=element("div");grid.className="table-jlu-grid";box.append(grid);
 const tier=select(grid,"Tier de referência da Tensão",Object.keys(TENSION_BY_TIER));
 const diff=select(grid,"Dificuldade da Tensão",TENSION_DIFFICULTIES);diff.value="Desafiador";
 const attribute=input(grid,"Atributo base relevante (Tier S)","number","");attribute.min="0";attribute.step="1";
 const label=attribute.parentElement,status=element("p");box.append(status);
 const apply=action("Usar referência no campo Tensão",()=>{const r=tensionReference(tier.value,diff.value,attribute.value);if(r){target.value=String(r.value);target.dispatchEvent(new Event("input",{bubbles:true}));target.focus();}});
 box.append(apply,element("p","A referência não determina a dificuldade da Cena. O Editor pode ajustar a Tensão, inclusive por Teste. Em Impossível (D–A), o valor indicado é mínimo. Para Tier S, use o Atributo Base escolhido pelo Editor, não o total com bônus."));
 function update(){label.hidden=tier.value!=="S";const r=tensionReference(tier.value,diff.value,attribute.value);status.textContent=r?"Referência: "+r.value+(r.minimum?"+ (mínimo)":""):"Informe o Atributo Base relevante.";apply.disabled=!r;}
 tier.onchange=diff.onchange=attribute.oninput=update;update();
}

function sceneHistory(t){
 if(!Array.isArray(t.sceneHistory))t.sceneHistory=[];
 return t.sceneHistory;
}
function renderScenes(){
 const root=el("tableModeScenesView");if(!root||!authenticated())return;root.replaceChildren();
 const t=state.table;if(!t.scene||typeof t.scene!=="object")t.scene={kind:"Combate",title:"",tension:"",clocks:[]};
 const scene=t.scene;if(!Array.isArray(scene.clocks))scene.clocks=[];const history=sceneHistory(t);
 const top=toolCard(root,"Cena atual"),grid=element("div");grid.className="table-jlu-grid";top.append(grid);
 const draft=t.sceneEditDraft||scene;
 const kind=select(grid,"Tipo de cena",["Combate","Resgate","Interlúdio"]),title=input(grid,"Nome da cena","text",draft.title||""),tension=input(grid,"Tensão definida pelo Editor","number",draft.tension??"");kind.value=draft.kind||scene.kind;
 title.maxLength=150;tension.min="0";tension.max="999";tension.step="1";
 function capture(){return {kind:kind.value,title:title.value.slice(0,150),tension:tension.value===""?"":whole(tension.value,0,999)};}
 function rememberScene(){t.sceneEditDraft=capture();save();}
 [kind,title,tension].forEach(x=>{x.addEventListener("input",rememberScene);x.addEventListener("change",rememberScene);});
 function commitScene(){Object.assign(scene,capture());delete t.sceneEditDraft;}
 const controls=element("div");controls.className="table-jlu-quick";top.append(controls);
 controls.append(action("Salvar cena",()=>{commitScene();save();renderScenes();}));
 const next=element("details");next.className="table-jlu-reference";next.append(element("summary","Encerrar cena e iniciar outra"));
 const carry=element("input");carry.type="checkbox";carry.checked=true;const carryLabel=element("label");carryLabel.className="table-scene-carry";carryLabel.append(carry,element("span","Manter relógios atuais na próxima cena"));next.append(carryLabel);
 next.append(element("p","A cena atual será arquivada no rascunho privado. O combate, elenco, objetivos e pistas não serão reiniciados."));
 next.append(action("Iniciar nova cena",()=>{const current=capture();if(!current.title&&!scene.clocks.length&&current.tension===""){showToast("Defina a cena atual antes de arquivá-la.","info",3500);return;}if(!confirm("Arquivar a cena atual e iniciar outra?"))return;
 commitScene();history.push({...JSON.parse(JSON.stringify(scene)),endedAt:new Date().toISOString()});
 t.scene={kind:scene.kind,title:"",tension:"",clocks:carry.checked?JSON.parse(JSON.stringify(scene.clocks)):[]};
 delete t.sceneEditDraft;save();renderScenes();}));top.append(next);
 const reference=element("details");reference.className="table-jlu-disclosure table-mode-live-card";reference.append(element("summary","Consultar referência de Tensão"));const refBody=element("div");reference.append(refBody);reference.open=scene.tension==="";
 const clocks=toolCard(root,"Relógios do Juízo Final · p. 222–224");
 clocks.append(element("p","Sucesso ou Página Dupla: 0 · Fracasso: +1 · Corte Editorial: +2. Use o resultado final após Quase!, quando aplicável. O Editor também pode ajustar o relógio."));
 const creation=element("div");creation.className="table-jlu-grid";
 const name=input(creation,"Nome do relógio"),size=select(creation,"Segmentos",["2","4","6","8"]);size.value="4";
 const add=action("Criar relógio",()=>{if(!name.value.trim())return;scene.clocks.push({id:id(),name:name.value.trim().slice(0,100),size:Number(size.value),filled:0});save();renderScenes();});
 for(const clock of scene.clocks){
  const card=element("article");card.className="table-jlu-participant table-scene-clock";card.dataset.complete=String(clock.filled===clock.size);card.append(element("h4",clock.name+" · "+clock.filled+"/"+clock.size));
  const bar=element("div");bar.className="table-jlu-clock";bar.setAttribute("role","img");bar.setAttribute("aria-label",clock.filled+" de "+clock.size+" segmentos");
  for(let i=0;i<clock.size;i++){const part=element("span");if(i<clock.filled)part.className="filled";bar.append(part);}card.append(bar);
  const update=delta=>{clock.filled=whole(clock.filled+delta,0,clock.size);save();renderScenes();};
  const outcomes=element("div");outcomes.className="table-jlu-quick";
  for(const r of ["Sucesso","Fracasso","Corte Editorial"]){const btn=action(r,()=>update(clockDelta(r)));btn.title=r==="Sucesso"?"Também vale para Página Dupla":r==="Fracasso"?"+1 segmento":"+2 segmentos";outcomes.append(btn);}card.append(outcomes);
  const adjust=element("div");adjust.className="table-jlu-quick";adjust.append(action("−1",()=>update(-1)),action("+1",()=>update(1)),action("Excluir",()=>{if(!confirm("Excluir este relógio?"))return;scene.clocks=scene.clocks.filter(x=>x.id!==clock.id);save();renderScenes();}));card.append(adjust);
  if(clock.filled===clock.size)card.append(element("strong","Relógio completo: resolva a consequência da falha na narrativa (p. 224)."));clocks.append(card);
 }
 clocks.append(creation,add);
 renderTensionReference(refBody,tension);root.append(reference);
 if(history.length){
  const archive=element("details");archive.className="table-jlu-disclosure table-mode-live-card";archive.append(element("summary","Cenas anteriores · "+history.length));
  const body=element("div");
  history.slice().reverse().forEach(old=>{const card=element("article");card.className="table-jlu-participant";
   card.append(element("h4",old.title||"Cena sem título"),element("p",String(old.kind||"")+" · Tensão "+(old.tension===""?"não definida":old.tension)+" · Encerrada "+fmtTime(old.endedAt)));
   if(Array.isArray(old.clocks)&&old.clocks.length)card.append(element("p",old.clocks.map(c=>c.name+" "+c.filled+"/"+c.size).join(" · ")));
   body.append(card);});
  archive.append(body);root.append(archive);
 }
}

function render(){
  state=ensure(state||load());
  activeTab=state.table.tab||"session";
  mapKey=state.table.map||"city";
  updateHeader();
  setTab(activeTab);
}
function openSessionMode(){
  if(!authenticated()||!state)return;
  if(!save()){showToast("Não foi possível gravar o rascunho. Salve a cópia protegida antes de trocar de modo.","warning",6000);return;}
  close();
  var mode=app().sessionMode;
  if(mode&&mode.open)mode.open();
}
function finish(){
  if(!authenticated()||!state)return;
  if(!save()){showToast("Não foi possível gravar o rascunho. Salve a cópia protegida antes de encerrar.","warning",6000);return;}
  var mode=app().sessionMode;
  if(!mode||!mode.finish){showToast("Modo Sessão ainda não está disponível.","warning",4000);return;}
  close();
  mode.finish();
}
async function open(){
  if(!authenticated()){showToast("Entre como editor para usar o Modo Mesa.","warning",4500);return;}
  var p=privateApi();
  if(p&&p.load&&(!p.isLoaded||!p.isLoaded())&&online()){
    try{await p.load();}catch(error){}
  }
  if(!authenticated())return;
  if(!storageFailed||!state)state=load();combatUndo=null;narrativeFilters=Object.create(null);
  if(!vault.busy&&vault.record&&vault.saved!==draftFingerprint(state))vault.message="O rascunho local possui alterações.";
  activeTab=state.table.tab||"session";
  mapKey=state.table.map||"city";
  render();
  var panel=el("tableModePanel");if(panel)panel.classList.add("show");
  document.body.classList.add("table-mode-open");
  document.body.style.overflow="hidden";
  if(!online()&&(!p||!p.isLoaded||!p.isLoaded())){
    showToast("Offline: o conteúdo Mestre só estará disponível se já tiver sido carregado nesta abertura do app.","warning",6500);
  }
  clearInterval(timer);
  timer=setInterval(updateHeader,30000);
}
function close(){
  clearInterval(timer);timer=null;
  var panel=el("tableModePanel");if(panel)panel.classList.remove("show");
  document.body.classList.remove("table-mode-open");
  var keep=!!document.querySelector("#adminPanel.show,#masterQuickPanel.show,#masterWorkspacePanel.show,#sessionModePanel.show,#sessionEditorPanel.show");
  document.body.style.overflow=keep?"hidden":"";
}
function setup(){
  var closeBtn=el("tableModeClose");if(closeBtn)closeBtn.addEventListener("click",function(){if(storageFailed&&!protectedCurrent()&&!confirm("O progresso não foi salvo neste navegador nem no cofre. Fechar a mesa mesmo assim?"))return;close();});
  var backup=el("tableModeSaveProtected");if(backup)backup.addEventListener("click",vaultStore);
  window.addEventListener("beforeunload",function(e){if(!authenticated())return;const current=el("tableModePanel")?.classList.contains("show")?state:load();if(hasProgress(current)&&vault.saved!==draftFingerprint(current)){e.preventDefault();e.returnValue="";}});
  var session=el("tableModeOpenSession");if(session)session.addEventListener("click",openSessionMode);
  var finishBtn=el("tableModeFinish");if(finishBtn)finishBtn.addEventListener("click",finish);
  document.querySelectorAll("#tableModePanel [data-table-tab],#tableModePanel [data-table-subtab]").forEach(function(btn){
    btn.addEventListener("click",function(){setTab(btn.dataset.tableTab||btn.dataset.tableSubtab);});
  });
  var viewer=el("tableModeMapViewer");
  if(viewer)viewer.addEventListener("click",function(event){if(event.target===viewer||event.target.closest("[data-table-map-close]"))viewer.classList.remove("show");});
  document.addEventListener("terra-omega:auth-changed",()=>{if(!authenticated()){close();state=null;combatUndo=null;resetVault();narrativeFilters=Object.create(null);for(const id of ["tableModeCombatView","tableModeScenesView","tableModeSessionView","tableModeNpcsView","tableModeCluesView","tableModeGoalsView","tableModeCharactersView"])el(id)?.replaceChildren();el("tableModeSessionTitle").textContent="Sessão em andamento";el("tableModeSessionMeta").textContent="";el("tableModeMapViewer")?.classList.remove("show");}});
  window.addEventListener("online",updateHeader);
  window.addEventListener("offline",updateHeader);
}
setup();

window.TerraOmegaApp.tableMode={
  open:open,
  close:close,
  render:render,
  draft:function(){return authenticated()?JSON.parse(JSON.stringify((storageFailed||el("tableModePanel")?.classList.contains("show"))&&state?state:load())):null;}
};
})();