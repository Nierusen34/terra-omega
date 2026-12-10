(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp||{};
var core=window.TerraOmegaCore;
if(!core) throw new Error("Terra Omega: núcleo não carregado antes de js/taxonomy-manager.js");

var showToast=core.showToast;
var showConfirm=core.showConfirm;
var escapeHtml=core.escapeHtml;
var escapeAttr=core.escapeAttr;
var foundation=window.TerraOmegaApp.adminFoundation||{};

var activeKind="nuclei";
var draft={nuclei:[],types:[],statuses:[],tags:[]};
var capability=null;
var tracker=null,busy=false,epoch=0,openRequest=0,sourceBaseline="",sourceConflict=false;
var pendingLabels={};
var LIMITS={nuclei:40,types:30,statuses:30,tags:80};

var DEFINITIONS={
  nuclei:{label:"Núcleos",singular:"núcleo",icon:"🧭",required:"",help:"Agrupamentos usados nos filtros de personagens. São independentes dos núcleos do Grafo de Relações."},
  types:{label:"Tipos",singular:"tipo",icon:"🎭",required:"other",help:"Classificação geral do personagem, como herói, vilão, NPC ou protagonista."},
  statuses:{label:"Status",singular:"status",icon:"📌",required:"unknown",help:"Estado atual do personagem na campanha."},
  tags:{label:"Tags",singular:"tag",icon:"🏷️",required:"",help:"Etiquetas livres para organização, busca e edição em lote."}
};

function el(id){return document.getElementById(id);}
function backend(){return window.TerraOmegaApp&&window.TerraOmegaApp.backend;}
function taxonomy(){
  var value=window.TerraOmegaData&&window.TerraOmegaData.characterTaxonomy;
  return value&&typeof value==="object"?value:{nuclei:[],types:[],statuses:[],tags:[],characters:{}};
}
function canEdit(){
  var b=backend();
  return !!(b&&b.isConfigured&&b.isConfigured()&&b.isAuthenticated&&b.isAuthenticated());
}

async function supported(force){
  if(force) capability=null;
  if(capability!==null) return capability;
  var b=backend();
  if(!b||!b.health) return false;
  try{
    var health=await b.health();
    capability=!!(health&&health.taxonomy_manager_v2===true);
  }catch(error){
    capability=false;
  }
  return capability;
}
function slugify(value){
  // Match the server identifier normalization exactly, including its 60-character limit.
  return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60);
}
function cloneRows(kind){
  return (Array.isArray(taxonomy()[kind])?taxonomy()[kind]:[]).map(function(item){
    return {id:String(item&&item.id||""),label:String(item&&item.label||"")};
  }).filter(function(item){return item.id&&item.label;});
}
function resetDraft(){
  Object.keys(DEFINITIONS).forEach(function(kind){draft[kind]=cloneRows(kind);});
}
function current(){return draft[activeKind]||[];}
function definition(){return DEFINITIONS[activeKind]||DEFINITIONS.nuclei;}
function metaUses(meta,kind,id){
  meta=meta||{};
  if(kind==="nuclei") return Array.isArray(meta.nuclei)&&meta.nuclei.indexOf(id)!==-1;
  if(kind==="tags") return Array.isArray(meta.tags)&&meta.tags.indexOf(id)!==-1;
  if(kind==="types") return meta.type===id;
  if(kind==="statuses") return meta.status===id;
  return false;
}
function countUse(kind,id){
  var all=taxonomy().characters||{};
  var names=new Set();
  Object.keys(all).forEach(function(name){
    if(metaUses(all[name],kind,id)) names.add(name);
  });

  var p=window.TerraOmegaApp&&window.TerraOmegaApp.privateContent;
  if(p&&p.getPrivateCharacterNames&&p.getCharacterProfile){
    p.getPrivateCharacterNames().forEach(function(name){
      var profile=p.getCharacterProfile(name);
      if(profile&&metaUses(profile.meta,kind,id)) names.add(name);
    });
  }
  return names.size;
}
function uniqueId(label){
  var base=slugify(label)||activeKind.slice(0,-1)||"categoria";
  if(activeKind==="nuclei"&&(base==="all"||base==="featured")) base="grupo-"+base;
  var used=new Set(current().map(function(item){return item.id;}));
  var id=base,suffix=2;
  while(used.has(id)){var tail="-"+suffix;id=base.slice(0,60-tail.length)+tail;suffix++;}
  return id;
}
function setStatus(message,state){
  var node=el("taxonomyManagerStatus");
  if(!node)return;
  node.textContent=message||"";
  node.setAttribute("data-state",state||"idle");
}

function isOpen(){return el("taxonomyManagerPanel").classList.contains("show");}
function sourceSnapshot(){return JSON.stringify(Object.fromEntries(Object.keys(DEFINITIONS).map(kind=>[kind,cloneRows(kind)])));}
function hasPendingLabel(){return Object.values(pendingLabels).some(value=>String(value||"").trim());}
function isDirty(){return !!(tracker&&tracker.isDirty())||hasPendingLabel();}
function updateDraftStatus(){
  if(!tracker)return;
  var changed=isDirty();
  foundation.setEditorialStatus(el("taxonomyManagerDraftStatus"),busy?"saving":sourceConflict?"error":changed?"dirty":"idle",
    busy?"Operação em andamento…":sourceConflict?"Classificações atualizadas externamente. Descarte o rascunho e reabra antes de salvar.":changed?"Alterações não salvas":"Sem alterações pendentes");
  el("taxonomyManagerSave").disabled=busy||sourceConflict;
  el("taxonomyManagerAdd").disabled=busy||current().length>=LIMITS[activeKind];
}
function resetBaseline(){
  resetDraft();pendingLabels={};sourceBaseline=sourceSnapshot();sourceConflict=false;
  tracker=foundation.createDraftTracker(()=>draft);tracker.reset();
  el("taxonomyManagerNewLabel").value="";updateDraftStatus();
}
function setBusy(value){
  busy=value;el("taxonomyManagerBody").inert=value;el("taxonomyManagerTabs").inert=value;
  ["Close","Cancel","Save","Add"].forEach(key=>el("taxonomyManager"+key).disabled=value);
  el("taxonomyManagerSave").textContent=value?"Salvando…":"💾 Salvar taxonomias";
  updateDraftStatus();
}
function requestClose(){
  if(busy)return;
  if(!isDirty()){close();return;}
  var token=epoch;
  showConfirm("Descartar alterações não salvas?","As alterações nas classificações e os nomes ainda não adicionados serão descartados. Os dados já salvos permanecerão intactos.",function(){
    if(token===epoch&&isOpen()&&!busy&&canEdit())close();
  },"Descartar e continuar");
}
function selectKind(kind,focus){
  if(busy||!DEFINITIONS[kind])return;
  pendingLabels[activeKind]=el("taxonomyManagerNewLabel").value;
  activeKind=kind;el("taxonomyManagerSearch").value="";
  el("taxonomyManagerNewLabel").value=pendingLabels[kind]||"";
  render();el("taxonomyManagerBody").scrollTop=0;
  if(focus)el("taxonomyTab-"+kind)?.focus();
}
function refreshFromSource(){
  if(!isOpen()||busy||!tracker)return;
  if(sourceSnapshot()!==sourceBaseline){
    if(isDirty())sourceConflict=true;
    else resetBaseline();
  }
  // Do not replace a focused editing field on an unrelated runtime refresh.
  if(!isDirty()){render();}else updateDraftStatus();
}
function renderTabs(){
  var root=el("taxonomyManagerTabs");
  if(!root)return;
  root.innerHTML=Object.keys(DEFINITIONS).map(function(kind){
    var def=DEFINITIONS[kind];
    return '<button type="button" id="taxonomyTab-'+kind+'" role="tab" aria-controls="taxonomyManagerBody" aria-selected="'+String(kind===activeKind)+'" tabindex="'+(kind===activeKind?0:-1)+'" class="taxonomy-kind-tab'+(kind===activeKind?" active":"")+'" data-taxonomy-kind="'+kind+'">'+
      '<span>'+def.icon+" "+escapeHtml(def.label)+'</span><strong>'+String((draft[kind]||[]).length)+'</strong></button>';
  }).join("");
  el("taxonomyManagerBody").setAttribute("aria-labelledby","taxonomyTab-"+activeKind);
  root.querySelectorAll("[data-taxonomy-kind]").forEach(function(btn){
    btn.addEventListener("click",function(){
      selectKind(btn.getAttribute("data-taxonomy-kind")||"nuclei",true);
    });
  });
}
function move(index,direction){
  if(busy||el("taxonomyManagerSearch").value.trim())return;
  var list=current(),next=index+direction;
  if(index<0||next<0||index>=list.length||next>=list.length)return;
  var tmp=list[index];list[index]=list[next];list[next]=tmp;
  renderList();setStatus("Ordem alterada no rascunho. Salve para publicar.","warning");
}
function remove(index){
  if(busy)return;
  var list=current(),item=list[index],def=definition(),kind=activeKind,token=epoch;
  if(!item||item.id===def.required)return;
  var count=countUse(activeKind,item.id);
  var replacement=def.required?(" Vínculos inválidos serão convertidos para “"+def.required+"”."):" Vínculos serão removidos.";
  showConfirm(
    "Excluir "+def.singular,
    "Excluir “"+item.label+"”? "+count+" "+(count===1?"personagem usa":"personagens usam")+" esta categoria."+replacement,
    function(){if(token!==epoch||!isOpen()||busy||!canEdit())return;var target=draft[kind].findIndex(row=>row.id===item.id);if(target<0)return;draft[kind].splice(target,1);render();setStatus("Categoria removida do rascunho. Salve para publicar.","warning");},
    "Excluir"
  );
}
function add(){
  if(busy)return;
  var input=el("taxonomyManagerNewLabel");
  var label=input?input.value.trim():"";
  if(!label){showToast("Digite um nome para a nova categoria.","warning",3500);if(input)input.focus();return;}
  if(current().length>=LIMITS[activeKind]){setStatus("Limite de categorias atingido.","error");return;}
  if(current().some(item=>item.label.trim().toLocaleLowerCase("pt-BR")===label.toLocaleLowerCase("pt-BR"))){setStatus("Já existe uma categoria com esse nome.","error");return;}
  current().push({id:uniqueId(label),label:label.slice(0,100)});
  pendingLabels[activeKind]="";if(input)input.value="";el("taxonomyManagerSearch").value="";
  renderList();renderTabs();setStatus("Categoria adicionada ao rascunho. Salve para publicar.","warning");
}
function renderList(){
  var root=el("taxonomyManagerList");
  var help=el("taxonomyManagerHelp");
  var add=el("taxonomyManagerAdd");
  var input=el("taxonomyManagerNewLabel");
  if(help)help.textContent=definition().help;
  if(add)add.textContent="＋ Adicionar "+definition().singular;
  if(input)input.placeholder="Nome do novo "+definition().singular;
  if(!root)return;

  var list=current(),term=el("taxonomyManagerSearch").value,filtered=!!term.trim();
  var rows=foundation.filterRows(list,{search:term,fields:["id","label"]});
  el("taxonomyManagerCount").textContent=rows.length+" de "+list.length+" · limite "+LIMITS[activeKind]+(filtered?" · limpe a busca para reordenar":"");
  updateDraftStatus();
  if(!rows.length){root.innerHTML='<div class="taxonomy-manager-empty">'+(list.length?"Nenhuma categoria encontrada.":"Nenhuma categoria configurada.")+'</div>';return;}

  root.innerHTML=rows.map(function(item){
    var index=list.indexOf(item);
    var count=countUse(activeKind,item.id);
    var locked=item.id===definition().required;
    return '<div class="taxonomy-manager-row" data-taxonomy-index="'+index+'">'+
      '<div class="taxonomy-manager-order">'+
        '<button type="button" aria-label="Mover para cima" data-up="'+index+'"'+(filtered||index===0?" disabled":"")+'>↑</button>'+
        '<button type="button" aria-label="Mover para baixo" data-down="'+index+'"'+(filtered||index===list.length-1?" disabled":"")+'>↓</button>'+
      '</div>'+
      '<div class="taxonomy-manager-main">'+
        '<input class="taxonomy-manager-label" aria-label="Nome da categoria '+escapeAttr(item.id)+'" data-label="'+index+'" type="text" maxlength="100" value="'+escapeAttr(item.label)+'">'+
        '<div class="taxonomy-manager-meta"><code>'+escapeHtml(item.id)+'</code><span>'+count+" "+(count===1?"uso":"usos")+'</span>'+
          (locked?'<span class="taxonomy-protected">fallback protegido</span>':"")+
        '</div>'+
      '</div>'+
      '<button class="taxonomy-manager-delete" aria-label="Excluir '+escapeAttr(item.label)+'" data-delete="'+index+'" type="button"'+(locked?' disabled title="Categoria de fallback do sistema"':"")+'>🗑️</button>'+
    '</div>';
  }).join("");

  root.querySelectorAll("[data-up]").forEach(function(btn){btn.addEventListener("click",function(){move(Number(btn.dataset.up),-1);});});
  root.querySelectorAll("[data-down]").forEach(function(btn){btn.addEventListener("click",function(){move(Number(btn.dataset.down),1);});});
  root.querySelectorAll("[data-delete]").forEach(function(btn){btn.addEventListener("click",function(){remove(Number(btn.dataset.delete));});});
  root.querySelectorAll("[data-label]").forEach(function(input){input.addEventListener("input",function(){
    var item=current()[Number(input.dataset.label)];if(item)item.label=input.value.slice(0,100);
    updateDraftStatus();setStatus("Nome alterado no rascunho. Salve para publicar.","warning");
  });});
}
function render(){renderTabs();renderList();}
function validate(){
  var requirements={types:"other",statuses:"unknown"};
  for(var kind of Object.keys(DEFINITIONS)){
    var list=draft[kind]||[],labels=new Set(),ids=new Set();
    if(list.length>LIMITS[kind])return "Limite excedido em "+DEFINITIONS[kind].label+". Reduza para "+LIMITS[kind]+" categorias.";
    
    if(requirements[kind]&&!list.some(function(item){return item.id===requirements[kind];})) return "A categoria protegida “"+requirements[kind]+"” é obrigatória.";
    for(var item of list){
      item.label=String(item.label||"").trim();
      if(!item.id||!item.label||item.id.length>60)return "Todas as categorias precisam de nome e ID válido (até 60 caracteres).";
      if(kind==="nuclei"&&["all","featured"].includes(item.id))return "Identificador reservado pelo sistema.";
      var labelKey=item.label.toLocaleLowerCase("pt-BR");
      if(labels.has(labelKey)||ids.has(item.id))return "Existem categorias duplicadas em "+DEFINITIONS[kind].label+".";
      labels.add(labelKey);ids.add(item.id);
    }
  }
  return "";
}
async function save(){
  if(busy||!isOpen())return;
  if(!canEdit()){showToast("Sua sessão de editor expirou.","warning",4500);close();return;}
  if(sourceSnapshot()!==sourceBaseline)sourceConflict=true;
  if(sourceConflict){updateDraftStatus();return;}
  if(hasPendingLabel()){setStatus("Adicione ou limpe os nomes de novas categorias antes de salvar.","error");return;}
  var problem=validate();
  if(problem){setStatus(problem,"error");showToast(problem,"warning",4500);return;}
  if(!isDirty()){updateDraftStatus();return;}
  var token=epoch;
  setBusy(true);setStatus("Atualizando taxonomias e reconciliando personagens…","working");
  try{
    if(!(await supported(false))){if(token===epoch)setStatus("O backend de Taxonomias v2 ainda não está disponível.","error");return;}
    if(token!==epoch||!canEdit())return;
    if(sourceSnapshot()!==sourceBaseline){sourceConflict=true;return;}
    var result=await backend().request("/api/character",{method:"POST",body:{
      action:"update-taxonomy",nuclei:draft.nuclei,types:draft.types,statuses:draft.statuses,tags:draft.tags
    }});
    if(token!==epoch||!canEdit())return;
    window.TerraOmegaData=window.TerraOmegaData||{};
    window.TerraOmegaData.characterTaxonomy=result.taxonomy||taxonomy();
    resetBaseline();render();setStatus("Taxonomias atualizadas com sucesso.","success");
    var filters=window.TerraOmegaApp.characterFilters;
    if(filters&&filters.refreshTaxonomy)filters.refreshTaxonomy();
    document.dispatchEvent(new CustomEvent("terra-omega:taxonomy-changed",{detail:{taxonomy:window.TerraOmegaData.characterTaxonomy}}));
    var runtime=window.TerraOmegaApp.runtimeData;
    if(runtime&&runtime.refresh)try{await runtime.refresh({force:true,bust:result.sha,silent:true});}catch(error){console.warn("Taxonomias salvas; atualização do acervo pendente:",error);}
    if(token!==epoch||!canEdit())return;
    var publishing=window.TerraOmegaApp.publishing;
    if(publishing&&publishing.trackDeployment&&result.status_url)publishing.trackDeployment(result.status_url);
    showToast("Organização do universo atualizada.","success",4200);
  }catch(error){
    console.error("Terra Omega taxonomy manager:",error);
    if(token===epoch){setStatus(error.message||"Falha ao salvar taxonomias.","error");showToast(error.message||"Falha ao salvar taxonomias.","error",6000);}
  }finally{if(token===epoch){setBusy(false);refreshFromSource();}}
}
async function open(){
  if(!canEdit()){showToast("Entre como editor para gerenciar taxonomias.","warning",4500);return;}
  if(isOpen())return;
  var request=++openRequest;
  if(!(await supported(false))){
    showToast("Taxonomias v2 aguardam o novo checkpoint da Vercel.","warning",6500);return;
  }
  if(request!==openRequest||!canEdit())return;
  var p=window.TerraOmegaApp.privateContent;
  if(p&&p.load)await p.load();
  if(request!==openRequest||!canEdit())return;
  epoch++;activeKind="nuclei";el("taxonomyManagerSearch").value="";
  resetBaseline();setBusy(false);render();setStatus("","idle");
  el("taxonomyManagerPanel").classList.add("show");document.body.style.overflow="hidden";
}
function close(){
  openRequest++;
  var panel=el("taxonomyManagerPanel");if(!panel||!isOpen())return;
  epoch++;tracker=null;pendingLabels={};sourceBaseline="";sourceConflict=false;
  draft={nuclei:[],types:[],statuses:[],tags:[]};setBusy(false);
  ["taxonomyManagerList","taxonomyManagerTabs","taxonomyManagerCount","taxonomyManagerDraftStatus","taxonomyManagerStatus"].forEach(id=>el(id).replaceChildren());
  el("taxonomyManagerSearch").value="";el("taxonomyManagerNewLabel").value="";
  panel.classList.remove("show");
  var keep=!!document.querySelector("#adminPanel.show,#fichaModal.show,.character-editor-panel.show,#presentationModal.show,#graphEditorModal.show,#bulkEditorPanel.show,#masterQuickPanel.show");
  document.body.style.overflow=keep?"hidden":"";
}
function setup(){
  [["taxonomyManagerClose",requestClose],["taxonomyManagerCancel",requestClose],["taxonomyManagerSave",save],["taxonomyManagerAdd",add]].forEach(function(row){
    var node=el(row[0]);if(node)node.addEventListener("click",row[1]);
  });
  var input=el("taxonomyManagerNewLabel");if(input)input.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();add();}});
  input.addEventListener("input",function(){pendingLabels[activeKind]=input.value;updateDraftStatus();});
  el("taxonomyManagerSearch").addEventListener("input",renderList);
  el("taxonomyManagerTabs").addEventListener("keydown",function(e){var keys=Object.keys(DEFINITIONS),i=keys.indexOf(activeKind),next;if(e.key==="ArrowRight")next=keys[(i+1)%keys.length];else if(e.key==="ArrowLeft")next=keys[(i+keys.length-1)%keys.length];else if(e.key==="Home")next=keys[0];else if(e.key==="End")next=keys[keys.length-1];else return;e.preventDefault();selectKind(next,true);});
  var panel=el("taxonomyManagerPanel");panel.addEventListener("click",function(e){if(e.target===panel)requestClose();});
  panel.addEventListener("keydown",function(e){if(e.key==="Escape"&&panel.contains(document.activeElement))requestClose();});
  document.addEventListener("terra-omega:runtime-data-loaded",refreshFromSource);
  document.addEventListener("terra-omega:auth-changed",function(){
    capability=null;
    if(!canEdit())close();
  });
}
setup();
window.TerraOmegaApp.taxonomyManager={open:open,close:close,refresh:refreshFromSource};
})();