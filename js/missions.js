(function(){
"use strict";
var types={main:"Principal",side:"Secundária",individual:"Individual"};
var states={available:"Disponível",active:"Em andamento",paused:"Pausada",completed:"Concluída",failed:"Não concluída"};
function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function text(v){return typeof v==="string"?v.trim():"";}
function strings(v){return Array.isArray(v)?[...new Set(v.map(text).filter(Boolean))]:[];}
function norm(v){return text(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();}
function publicMissions(input){
  var seen=new Set();
  return (Array.isArray(input)?input:[]).filter(function(r){
    if(!r||r.visibility!=="public"||r.publication!=="published"||!text(r.id)||seen.has(r.id)||!text(r.title)||!text(r.summary)||!own(types,r.type)||!own(states,r.status))return false;
    seen.add(r.id);return true;
  }).map(function(r){
    var objectives=(Array.isArray(r.objectives)?r.objectives:[]).filter(function(o){return o&&o.visibility==="public"&&text(o.title)&&typeof o.completed==="boolean";}).map(function(o){return {title:text(o.title),completed:o.completed};});
    var history=(Array.isArray(r.history)?r.history:[]).filter(function(h){return h&&h.visibility==="public"&&text(h.text);}).map(function(h){return {date:text(h.date),text:text(h.text)};});
    return {id:r.id,title:text(r.title),summary:text(r.summary),type:r.type,status:r.status,objectives:objectives,history:history,characters:strings(r.characters),locations:strings(r.locations),sessionIds:strings(r.sessionIds),reward:text(r.reward)};
  });
}
function filterMissions(rows,q,type,status){
  q=norm(q);
  return rows.filter(function(r){return (!type||r.type===type)&&(!status||r.status===status)&&(!q||norm([r.title,r.summary,r.objectives.map(o=>o.title).join(" ")].join(" ")).includes(q));});
}
function publicSessions(rows){return (Array.isArray(rows)?rows:[]).filter(function(s){return s&&s.visibility==="public"&&text(s.id)&&text(s.title);});}
function node(tag,cls,value){var n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
function link(label,route){var a=node("a","",label);a.href="#"+route;return a;}
function section(card,title,items){
  if(!items.length)return;card.appendChild(node("h4","",title));var ul=node("ul");items.forEach(function(item){var li=node("li");li.appendChild(typeof item==="string"?document.createTextNode(item):item);ul.appendChild(li);});card.appendChild(ul);
}
var rows=[],loaded=false;
function render(){
  if(!loaded)return;
  var root=document.getElementById("missionResults"),status=document.getElementById("missionStatus"),overview=document.getElementById("missionOverview");
  if(!root||!status||!overview)return;
  var items=filterMissions(rows,document.getElementById("missionSearch").value,document.getElementById("missionType").value,document.getElementById("missionState").value);
  overview.replaceChildren();[["Disponíveis","available"],["Em andamento","active"],["Concluídas","completed"]].forEach(function(pair){var box=node("div","mission-metric");box.append(node("strong","",String(rows.filter(r=>r.status===pair[1]).length)),node("span","",pair[0]));overview.appendChild(box);});
  root.replaceChildren();status.textContent=items.length+" de "+rows.length+" missões públicas";
  if(!items.length){root.appendChild(node("p","newsroom-empty",rows.length?"Nenhuma missão corresponde aos filtros.":"Nenhuma missão pública foi registrada. Consulte o Diário de Sessões para acompanhar a campanha."));return;}
  var app=window.TerraOmegaApp||{},data=window.TerraOmegaData||{};
  var sessions=new Map(publicSessions(app.sessions&&app.sessions.getAll?app.sessions.getAll():data.sessions).map(s=>[s.id,s]));
  items.forEach(function(r){
    var card=node("article","mission-card");card.dataset.missionId=r.id;
    card.append(node("div","newsroom-meta",types[r.type]+" · "+states[r.status]),node("h3","",r.title),node("p","",r.summary));
    if(r.objectives.length){var done=r.objectives.filter(o=>o.completed).length;var progress=node("progress","");progress.max=r.objectives.length;progress.value=done;progress.setAttribute("aria-label",done+" de "+r.objectives.length+" objetivos concluídos");card.append(node("p","mission-progress-text",done+" de "+r.objectives.length+" objetivos registrados concluídos"),progress);section(card,"Objetivos",r.objectives.map(o=>(o.completed?"Concluído: ":"Pendente: ")+o.title));}
    var tax=data.characterTaxonomy&&data.characterTaxonomy.characters||{};
    section(card,"Personagens",r.characters.filter(name=>tax[name]&&tax[name].visibility==="public").map(name=>app.router&&app.router.slugify?link(name,"/personagens/"+app.router.slugify(name)):name));
    section(card,"Locais",r.locations);
    section(card,"Sessões relacionadas",r.sessionIds.filter(id=>sessions.has(id)).map(id=>link(sessions.get(id).title,"/sessoes/"+encodeURIComponent(id))));
    if(r.reward){card.append(node("h4","","Recompensa narrativa divulgada"),node("p","",r.reward));}
    section(card,"Histórico público",r.history.map(h=>[h.date,h.text].filter(Boolean).join(" — ")));
    root.appendChild(card);
  });
}
function updateAccess(){
  var app=window.TerraOmegaApp||{},b=app.backend,button=document.getElementById("missionMasterBtn");
  if(button)button.hidden=!(b&&b.isConfigured&&b.isConfigured()&&b.isAuthenticated&&b.isAuthenticated());
}
function load(){
  fetch("./data/missions.json").then(function(r){if(!r.ok)throw Error("Arquivo indisponível");return r.json();}).then(function(d){
    if(!d||d.schemaVersion!==1||!Array.isArray(d.records))throw Error("Arquivo inválido");
    rows=publicMissions(d.records);loaded=true;render();
  }).catch(function(){var status=document.getElementById("missionStatus"),root=document.getElementById("missionResults");if(status)status.textContent="Não foi possível carregar as missões.";if(root){root.replaceChildren();var retry=node("button","newsroom-link","Tentar novamente");retry.type="button";retry.addEventListener("click",function(){retry.disabled=true;load();});root.appendChild(retry);}});
}
function init(){
  var input=document.getElementById("missionSearch");if(!input)return;
  input.addEventListener("input",render);["missionType","missionState"].forEach(id=>document.getElementById(id).addEventListener("change",render));
  var button=document.getElementById("missionMasterBtn");
  button.addEventListener("click",function(){updateAccess();if(!button.hidden)window.TerraOmegaApp.adminLoader.runTool("masterWorkspace","open","goals");});
  document.addEventListener("terra-omega:auth-changed",function(){updateAccess();render();});
  document.addEventListener("terra-omega:runtime-data-loaded",render);
  document.addEventListener("terra-omega:sessions-rendered",render);
  updateAccess();load();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
