(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};
var core=window.TerraOmegaCore;
if(!core) throw new Error('Terra Omega: núcleo não carregado antes de js/timeline-editor.js');

var showToast=core.showToast;
var showConfirm=core.showConfirm;
var currentId="";
var capability=null;
var foundation=window.TerraOmegaApp.adminFoundation,tabs=null,draft=null,busy=false,epoch=0,openRequest=0,originalVisibility="public";

function el(id){ return document.getElementById(id); }
function backend(){ return window.TerraOmegaApp && window.TerraOmegaApp.backend; }
function timeline(){ return window.TerraOmegaApp && window.TerraOmegaApp.timeline; }

function splitComma(value){
  return String(value || "").split(",").map(function(item){ return item.trim(); }).filter(Boolean);
}

function sortKeyFromInput(value,year){
  var raw=String(value || "").trim();
  if(/^\d{8}$/.test(raw)) return Number(raw);
  var iso=raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(iso) return Number(iso[1]+iso[2]+iso[3]);
  if(/^\d+$/.test(raw)) return Number(raw);

  var manager=timeline();
  var parsed=manager && manager.parseWorldDate ? manager.parseWorldDate(raw || year) : 0;
  return Number(parsed || 0);
}

function formatSortKey(value){
  var raw=String(value == null ? "" : value);
  if(/^\d{8}$/.test(raw) && Number(raw)>=10000101){
    return raw.slice(0,4)+"-"+raw.slice(4,6)+"-"+raw.slice(6,8);
  }
  return raw;
}

async function supportsEditor(force){
  if(force) capability=null;
  if(capability!==null) return capability;

  var b=backend();
  if(!b || !b.isConfigured || !b.isConfigured()) return false;
  try{
    var health=await b.health();
    capability=!!(health && health.timeline_event_editor===true && health.secure_master_timeline===true);
  }catch(error){
    capability=false;
  }
  return capability;
}


function canEdit(){var b=backend();return !!(b&&b.isAuthenticated&&b.isAuthenticated());}
function isOpen(){return el("timelineEditorPanel").classList.contains("show");}
function readForm(){
  return {id:currentId,title:el("timelineEditorTitleText").value.trim(),year:el("timelineEditorYear").value.trim(),
    sortInput:el("timelineEditorSortKey").value.trim(),category:el("timelineEditorCategory").value,
    visibility:el("timelineEditorVisibility").value,text:el("timelineEditorText").value.trim(),
    characters:splitComma(el("timelineEditorCharacters").value),locations:splitComma(el("timelineEditorLocations").value),teams:splitComma(el("timelineEditorTeams").value)};
}
function updatePreview(){
  var item=readForm(),sort=sortKeyFromInput(item.sortInput,item.year);
  el("timelinePreviewTitle").textContent=item.title||"Evento sem título";
  el("timelinePreviewDate").textContent=item.year||"Data não informada";
  var category=el("timelineEditorCategory");
  el("timelinePreviewCategory").textContent=category.options[category.selectedIndex]?.textContent||"";
  el("timelinePreviewAccess").textContent=({public:"Público",spoiler:"Spoiler",master:"Mestre · registro privado"})[item.visibility]||"";
  var valid=Number.isFinite(sort)&&sort>0;
  el("timelinePreviewSort").textContent=valid?String(sort):"Ordem não definida";
  el("timelinePreviewSortNote").textContent=valid?(item.sortInput?"Calculada a partir do campo de ordem.":"Calculada a partir da data exibida."):"Informe uma chave positiva ou uma data reconhecível.";
}
function updateDraft(){
  if(!draft)return;
  var changed=draft.isDirty();
  foundation.setEditorialStatus(el("timelineEditorDraftStatus"),busy?"saving":changed?"dirty":"idle",busy?"Operação em andamento…":changed?"Alterações não salvas":"Sem alterações pendentes");
}
function selectTab(key){tabs.select(key,false);el("timelineEditorPanel").querySelector(".ew-session-body").scrollTop=0;}
function setBusy(value){
  busy=value;
  el("timelineEditorPanel").querySelector(".ew-session-body").inert=value;
  ["Save","Delete","Cancel","Close","Back"].forEach(key=>el("timelineEditor"+key).disabled=value);
  updateDraft();
}
function confirmLeave(next){
  if(busy)return;
  if(!isOpen()||!draft||!draft.isDirty()){next();return;}
  var token=epoch;
  showConfirm("Descartar alterações não salvas?","O rascunho deste evento será descartado. Os registros já salvos permanecem intactos.",function(){
    if(token===epoch&&isOpen()&&!busy&&canEdit())next();
  },"Descartar e continuar");
}
function requestClose(){confirmLeave(close);}
function returnTimeline(){confirmLeave(function(){close();var r=window.TerraOmegaApp.router;if(r&&r.go)r.go("/universo/linha-do-tempo");});}
function present(event){
  epoch++;draft=null;setBusy(false);
  fill(event||{});originalVisibility=readForm().visibility;
  draft=foundation.createDraftTracker(readForm);draft.reset();
  el("timelineEditorPanel").classList.add("show");document.body.style.overflow="hidden";
  selectTab("identity");updatePreview();updateDraft();
}
async function refresh(){
  var button=el("timelineAddEventBtn");
  if(!button) return;

  var b=backend();
  var authed=!!(b && b.isAuthenticated && b.isAuthenticated());
  var supported=authed ? await supportsEditor(false) : false;
  authed=canEdit();
  button.disabled=!(authed && supported);

  if(!authed) button.title="Entre como editor para administrar eventos da linha do tempo";
  else if(!supported) button.title="O editor de eventos será habilitado após publicar este checkpoint na Vercel";
  else button.title="Criar novo evento de lore";
}

function setStatus(message,state){
  var node=el("timelineEditorStatus");
  if(!node) return;
  node.textContent=message || "";
  node.setAttribute("data-state",state || "idle");
}

function fill(event){
  event=event || {};
  currentId=event.id || "";

  el("timelineEditorTitleText").value=event.title || "";
  el("timelineEditorYear").value=event.year || "";
  el("timelineEditorSortKey").value=event.sortKey!==undefined ? formatSortKey(event.sortKey) : "";
  el("timelineEditorCategory").value=event.category || "current";
  el("timelineEditorVisibility").value=event.visibility || "public";
  el("timelineEditorText").value=event.text || "";
  el("timelineEditorCharacters").value=Array.isArray(event.characters) ? event.characters.join(", ") : "";
  el("timelineEditorLocations").value=Array.isArray(event.locations) ? event.locations.join(", ") : "";
  el("timelineEditorTeams").value=Array.isArray(event.teams) ? event.teams.join(", ") : "";

  var heading=el("timelineEditorHeading");
  if(heading) heading.textContent=currentId ? "✏️ Editar evento" : "＋ Novo evento";

  var save=el("timelineEditorSave");
  if(save) save.textContent=currentId ? "💾 Atualizar evento" : "💾 Criar evento";

  var del=el("timelineEditorDelete");
  if(del) del.hidden=!currentId;

  var permalink=el("timelineEditorPermalink");
  if(permalink){
    permalink.textContent=currentId
      ? "ID permanente: "+currentId
      : "O ID permanente e o link serão criados automaticamente.";
  }

  setStatus(
    event.visibility==="master"
      ? "🔒 Este evento está no cofre privado do Mestre."
      : "Eventos Público/Spoiler são versionados em data/timeline.js.",
    event.visibility==="master" ? "secure" : "idle"
  );
}

async function open(id){
  if(!canEdit()){
    showToast("Entre como editor para administrar a Linha do Tempo.","warning",5000);
    if(window.TerraOmegaApp.publishing)window.TerraOmegaApp.publishing.open();
    return;
  }
  if(busy)return;
  var request=++openRequest;
  var supported=await supportsEditor(false);
  if(request!==openRequest||!canEdit()||busy)return;
  if(!supported){showToast("Publique primeiro o checkpoint atual para ativar o backend do Editor de Eventos.","warning",6500);return;}
  var manager=timeline(),event=id&&manager&&manager.getEvent?manager.getEvent(id):null;
  if(id&&!event){showToast("Evento não encontrado. Atualize a cronologia.","warning");return;}
  if(id&&isOpen()&&currentId===id)return;
  confirmLeave(function(){
    if(request!==openRequest||!canEdit())return;
    if(event&&event.source==="session"){
      close();
      if(window.TerraOmegaApp.sessionEditor)window.TerraOmegaApp.sessionEditor.open(event.sessionId);
      return;
    }
    present(event);
  });
}
function close(){
  openRequest++;
  var panel=el("timelineEditorPanel");
  if(!panel||!isOpen())return;
  epoch++;draft=null;setBusy(false);
  fill({});originalVisibility="public";
  ["timelinePreviewTitle","timelinePreviewDate","timelinePreviewCategory","timelinePreviewAccess","timelinePreviewSort","timelinePreviewSortNote","timelineEditorDraftStatus","timelineEditorStatus"].forEach(id=>el(id).textContent="");
  panel.classList.remove("show");document.body.style.overflow="";
}

function clearLocalDrafts(event){
  if(!event || !event.edit) return;
  var ids=[
    event.edit.year && event.edit.year.id,
    event.edit.text && event.edit.text.id
  ].filter(Boolean);
  if(!ids.length) return;

  try{
    var raw=localStorage.getItem("terraOmega_v1_edits");
    if(!raw) return;
    var data=JSON.parse(raw);
    var changed=false;
    ids.forEach(function(id){
      if(Object.prototype.hasOwnProperty.call(data,id)){
        delete data[id];
        changed=true;
      }
    });
    if(changed) localStorage.setItem("terraOmega_v1_edits",JSON.stringify(data));
  }catch(error){}
}

function save(){
  if(busy||!isOpen()||!canEdit())return;
  var input=readForm(),sortKey=sortKeyFromInput(input.sortInput,input.year);
  if(!input.year){selectTab("chronology");setStatus("Informe a data ou rótulo temporal do evento.","error");el("timelineEditorYear").focus();return;}
  if(!input.title&&!input.text){selectTab("identity");setStatus("Informe um título ou descrição para o evento.","error");el("timelineEditorTitleText").focus();return;}
  if(!Number.isFinite(sortKey)||sortKey<=0){selectTab("chronology");setStatus("Informe uma ordem cronológica válida.","error");el("timelineEditorSortKey").focus();return;}
  var payload={...input,sortKey};delete payload.sortInput;
  if(currentId&&originalVisibility==="master"&&payload.visibility!=="master"){
    var token=epoch;
    showConfirm("Retirar evento do cofre privado?","O evento integral será armazenado no arquivo público, mesmo se marcado como Spoiler. Confirme somente se não houver segredos do Mestre.",function(){
      if(token===epoch&&!busy&&canEdit()&&JSON.stringify(input)===JSON.stringify(readForm()))savePayload(payload);
    },"Confirmar mudança de visibilidade");
    return;
  }
  return savePayload(payload);
}
async function savePayload(payload){
  if(busy||!isOpen()||!canEdit())return;
  var b=backend(),manager=timeline(),token=epoch,button=el("timelineEditorSave");
  var previous=payload.id&&manager&&manager.getEvent?manager.getEvent(payload.id):null;
  setBusy(true);button.textContent="Salvando…";setStatus("Salvando no GitHub…","working");
  try{
    var result=await b.request("/api/publish",{method:"POST",body:{action:"timeline-event-upsert",id:payload.id,event:payload}});
    if(token!==epoch||!canEdit())return;
    clearLocalDrafts(previous);clearLocalDrafts(result.event);
    if(manager&&manager.upsertLore&&result.event)manager.upsertLore(result.event);
    close();showToast(payload.id?"Evento atualizado com sucesso.":"Evento criado com sucesso.","success",4500);
    var runtime=window.TerraOmegaApp.runtimeData;
    if(runtime&&runtime.refresh&&result.event&&result.event.visibility!=="master")runtime.refresh({force:true,bust:result.sha,silent:true});
    trackDeployment(result);
    var r=window.TerraOmegaApp.router;
    if(r&&r.openTimelineEvent&&result.event)r.openTimelineEvent(result.event.id,{replace:true});
  }catch(error){
    console.error("Terra Omega timeline save:",error);
    if(token===epoch)setStatus(error.message||"Falha ao salvar o evento.","error");
  }finally{
    if(token===epoch){setBusy(false);button.textContent=currentId?"💾 Atualizar evento":"💾 Criar evento";}
  }
}
function trackDeployment(result){
  var publishing=window.TerraOmegaApp.publishing;
  if(publishing&&publishing.trackDeployment&&result.status_url)publishing.trackDeployment(result.status_url);
}
function deleteEvent(id){
  if(busy||!canEdit())return;
  var manager=timeline(),event=manager&&manager.getEvent?manager.getEvent(id):null;
  if(!event||event.source==="session")return;
  var token=epoch,opened=isOpen();
  if(opened&&currentId!==event.id)return;
  showConfirm("Excluir evento","Excluir \""+(event.title||event.year||event.id)+"\" da Linha do Tempo? Apenas este evento será removido. Alterações não salvas também serão descartadas.",function(){
    if(token===epoch&&opened===isOpen()&&!busy&&canEdit())performDelete(event);
  },"Excluir evento");
}
async function performDelete(event){
  if(busy||!canEdit())return;
  var b=backend(),token=epoch,opened=isOpen();
  setBusy(true);setStatus("Excluindo evento…","working");
  try{
    var result=await b.request("/api/publish",{method:"POST",body:{action:"timeline-event-delete",id:event.id}});
    if(token!==epoch||!canEdit())return;
    clearLocalDrafts(event);
    var manager=timeline();if(manager&&manager.removeLore)manager.removeLore(event.id);
    if(opened)close();
    showToast("Evento excluído com sucesso.","success",4500);
    var runtime=window.TerraOmegaApp.runtimeData;if(runtime&&runtime.refresh)runtime.refresh({force:true,bust:result.sha,silent:true});
    trackDeployment(result);
    var r=window.TerraOmegaApp.router;if(r&&r.go)r.go("/universo/linha-do-tempo",{replace:true});
  }catch(error){
    console.error("Terra Omega timeline delete:",error);
    if(token===epoch){if(opened)setStatus(error.message||"Falha ao excluir o evento.","error");else showToast(error.message||"Falha ao excluir o evento.","error",6500);}
  }finally{if(token===epoch)setBusy(false);}
}

function setup(){
  var add=el("timelineAddEventBtn");
  var closeBtn=el("timelineEditorClose");
  var cancel=el("timelineEditorCancel");
  var saveBtn=el("timelineEditorSave");
  var deleteBtn=el("timelineEditorDelete");
  var panel=el("timelineEditorPanel");

  if(add) add.addEventListener("click",function(){ open(""); });
  if(closeBtn) closeBtn.addEventListener("click",requestClose);
  if(cancel) cancel.addEventListener("click",requestClose);
  if(saveBtn) saveBtn.addEventListener("click",save);
  if(deleteBtn) deleteBtn.addEventListener("click",function(){ if(currentId) deleteEvent(currentId); });
  tabs=foundation.createTabs(panel,"identity");
  var tablist=panel.querySelector("[data-ew-tablist]");
  function resetScroll(){panel.querySelector(".ew-session-body").scrollTop=0;}
  tablist.addEventListener("click",resetScroll);
  tablist.addEventListener("keydown",e=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key))resetScroll();});
  el("timelineEditorBack").addEventListener("click",returnTimeline);
  panel.addEventListener("input",()=>{updatePreview();updateDraft();});
  panel.addEventListener("change",()=>{updatePreview();updateDraft();});
  panel.addEventListener("click",event=>{if(event.target===panel)requestClose();});
  panel.addEventListener("keydown",event=>{if(event.key==="Escape"&&panel.contains(document.activeElement))requestClose();});

  document.addEventListener("terra-omega:auth-changed",function(){
    capability=null;
    if(!canEdit()){if(isOpen())close();else{openRequest++;epoch++;setBusy(false);}}
    refresh();
  });
  refresh();
}

window.TerraOmegaApp.timelineEditor={
  open:open,
  close:close,
  refresh:refresh,
  deleteEvent:deleteEvent
};

setup();

})();