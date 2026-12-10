(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp || {};
var core=window.TerraOmegaCore;
if(!core) throw new Error("Terra Omega: núcleo não carregado antes de js/organization-editor.js");

var showToast=core.showToast;
var showConfirm=core.showConfirm;
var currentId="";
var creating=false;
var tabs=null,draft=null,busy=false,epoch=0,confirmPending=false;
var foundation=window.TerraOmegaApp.adminFoundation;

function el(id){return document.getElementById(id);}
function backend(){return window.TerraOmegaApp && window.TerraOmegaApp.backend;}
function organizations(){
  return Array.isArray(window.TerraOmegaData && window.TerraOmegaData.organizations)
    ? window.TerraOmegaData.organizations
    : [];
}
function byId(id){return organizations().find(function(item){return item&&item.id===id;})||null;}
function lines(value){
  return String(value||"").split(/\r?\n/).map(function(v){return v.trim();}).filter(Boolean);
}
function listText(value){return Array.isArray(value)?value.join("\n"):"";}
function escapeHtml(value){
  return String(value==null?"":value)
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function slugify(value){
  return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/['’]/g,"").replace(/[^a-z0-9]+/g,"-")
    .replace(/^-+|-+$/g,"").slice(0,80);
}
function categoryDefaultLabel(category){
  return ({
    criminal:"Facção Criminosa",
    corporate:"Empresa",
    academic:"Ensino Superior",
    media:"Mídia",
    agency:"Agência"
  })[category]||"Organização";
}
function categoryOptions(value){
  var rows=[
    ["criminal","Facção criminosa"],
    ["corporate","Empresa"],
    ["academic","Instituição acadêmica"],
    ["media","Mídia"],
    ["agency","Agência"]
  ];
  return rows.map(function(row){
    return '<option value="'+row[0]+'"'+(value===row[0]?' selected':'')+'>'+row[1]+'</option>';
  }).join("");
}
function visibilityOptions(value){
  return '<option value="public"'+(value==="public"?' selected':'')+'>Público</option>'+
    '<option value="spoiler"'+(value==="spoiler"?' selected':'')+'>Spoiler</option>';
}
function emptyOrganization(){
  return {
    id:"",
    name:"",
    icon:"◆",
    category:"corporate",
    categoryLabel:"Empresa",
    base:"",
    leader:"",
    description:"",
    activities:[],
    aliases:[],
    rivals:[],
    subunits:[],
    relatedCharacters:[],
    relatedLocations:[],
    spoiler:"",
    visibility:"public"
  };
}
function status(message,state){
  var node=el("organizationEditorStatus");
  if(!node)return;
  node.textContent=message||"";
  node.setAttribute("data-state",state||"idle");
}
function updatePreview(){
  var item=readForm();
  el("organizationEditorPreviewIcon").textContent=item.icon;
  el("organizationEditorPreviewName").textContent=item.name||"Nova organização";
  el("organizationEditorPreviewCategory").textContent=item.categoryLabel;
  el("organizationEditorPreviewBase").textContent=item.base||"—";
  el("organizationEditorPreviewLeader").textContent=item.leader||"—";
}
function refreshDraft(){
  var changed=!!(draft&&draft.isDirty());
  foundation.setEditorialStatus(el("organizationEditorDraftStatus"),busy?"saving":changed?"dirty":"idle",busy?"Operação em andamento…":changed?"Alterações não salvas":"Sem alterações pendentes");
}
function resetDraft(){
  draft=foundation.createDraftTracker(readForm);
  draft.reset();updatePreview();refreshDraft();
}
function setBusy(value){
  busy=value;
  var modal=el("organizationEditorModal");
  modal.querySelector(".organization-editor-scroll").inert=value;
  el("organizationEditorSidebar").inert=value;
  ["Save","Delete","Close","Cancel","ToggleList"].forEach(key=>{el("organizationEditor"+key).disabled=value;});
  refreshDraft();
}
function isOpen(){return el("organizationEditorModal").classList.contains("show");}
function canEdit(){var b=backend();return !!(b&&b.isAuthenticated&&b.isAuthenticated());}
function confirmLeave(next){
  if(busy||confirmPending)return;
  if(!isOpen()||!draft||!draft.isDirty()){next();return;}
  var token=epoch;
  confirmPending=true;
  showConfirm("Descartar alterações não salvas?","As alterações desta organização serão perdidas. Os registros já salvos permanecerão intactos.",function(){
    confirmPending=false;if(token===epoch&&isOpen()&&!busy&&canEdit())next();
  },"Descartar e continuar");
  // The shared confirmation modal owns cancellation. Clear the local lock when it closes.
  confirmPending=false;
}
function selectTab(key){
  tabs.select(key,false);
  el("organizationEditorModal").querySelector(".organization-editor-scroll").scrollTop=0;
}
function setListExpanded(expanded){
  var sidebar=el("organizationEditorSidebar"),toggle=el("organizationEditorToggleList");
  sidebar.hidden=!expanded;toggle.setAttribute("aria-expanded",String(expanded));
  el("organizationEditorModal").classList.toggle("ew-org-list-collapsed",!expanded);
}
function revealEditor(){
  selectTab("identity");
  resetDraft();
  if(window.matchMedia("(max-width:820px)").matches)setListExpanded(false);
}
function fill(item){
  item=item||emptyOrganization();
  var categoryLabelInput=el("organizationEditorCategoryLabel");
  if(categoryLabelInput) delete categoryLabelInput.dataset.userEdited;
  el("organizationEditorId").value=item.id||"";
  el("organizationEditorName").value=item.name||"";
  el("organizationEditorIcon").value=item.icon||"◆";
  el("organizationEditorCategory").innerHTML=categoryOptions(item.category||"corporate");
  el("organizationEditorCategoryLabel").value=item.categoryLabel||categoryDefaultLabel(item.category);
  el("organizationEditorBase").value=item.base||"";
  el("organizationEditorLeader").value=item.leader||"";
  el("organizationEditorDescription").value=item.description||"";
  el("organizationEditorActivities").value=listText(item.activities);
  el("organizationEditorAliases").value=listText(item.aliases);
  el("organizationEditorRivals").value=listText(item.rivals);
  el("organizationEditorSubunits").value=listText(item.subunits);
  el("organizationEditorCharacters").value=listText(item.relatedCharacters);
  el("organizationEditorLocations").value=listText(item.relatedLocations);
  el("organizationEditorSpoiler").value=item.spoiler||"";
  el("organizationEditorVisibility").innerHTML=visibilityOptions(item.visibility||"public");
  el("organizationEditorDelete").hidden=creating;
  el("organizationEditorTitle").textContent=creating?"Nova organização":item.name;
  el("organizationEditorMode").textContent=creating?"CRIAR ORGANIZAÇÃO":"EDITAR ORGANIZAÇÃO";
  status(
    creating
      ? "Crie a organização e depois, se necessário, conecte-a ao grafo."
      : "Alterações são salvas diretamente no GitHub. O ID permanente não muda.",
    "ready"
  );
}
function readForm(){
  var category=el("organizationEditorCategory").value;
  var name=el("organizationEditorName").value.trim();
  return {
    id:creating ? slugify(name) : el("organizationEditorId").value,
    name:name,
    icon:el("organizationEditorIcon").value.trim()||"◆",
    category:category,
    categoryLabel:el("organizationEditorCategoryLabel").value.trim()||categoryDefaultLabel(category),
    base:el("organizationEditorBase").value.trim(),
    leader:el("organizationEditorLeader").value.trim(),
    description:el("organizationEditorDescription").value.trim(),
    activities:lines(el("organizationEditorActivities").value),
    aliases:lines(el("organizationEditorAliases").value),
    rivals:lines(el("organizationEditorRivals").value),
    subunits:lines(el("organizationEditorSubunits").value),
    relatedCharacters:lines(el("organizationEditorCharacters").value),
    relatedLocations:lines(el("organizationEditorLocations").value),
    spoiler:el("organizationEditorSpoiler").value.trim(),
    visibility:el("organizationEditorVisibility").value
  };
}
function renderList(){
  var root=el("organizationEditorList");
  if(!root)return;
  var all=organizations();
  var rows=foundation.filterRows(all,{search:el("organizationEditorSearch").value,fields:["name","categoryLabel","category","aliases","base"]});
  el("organizationEditorCount").textContent=rows.length+" de "+all.length+" organizações";
  root.innerHTML=rows.length?rows.map(function(item){
    return '<button type="button" data-organization-editor-select="'+escapeHtml(item.id)+'"'+(item.id===currentId?' class="active" aria-current="true"':'')+'>'+
      '<span>'+escapeHtml(item.icon||"◆")+'</span><span><strong>'+escapeHtml(item.name)+'</strong><small>'+escapeHtml(item.categoryLabel||categoryDefaultLabel(item.category))+'</small></span>'+
    '</button>';
  }).join(""):'<div class="organization-editor-empty">'+(all.length?"Nenhuma organização encontrada.":"Nenhuma organização cadastrada.")+'</div>';
}
function refreshPublic(){
  var root=el("organizationsData");
  if(root) root.innerHTML="";
  if(window.TerraOmegaApp.dataRenderer && window.TerraOmegaApp.dataRenderer.render) window.TerraOmegaApp.dataRenderer.render();
  if(window.TerraOmegaApp.commandPalette && window.TerraOmegaApp.commandPalette.refresh) window.TerraOmegaApp.commandPalette.refresh();
  document.dispatchEvent(new CustomEvent("terra-omega:organizations-changed"));
}
function open(id){
  var b=backend();
  if(!b||!b.isAuthenticated||!b.isAuthenticated()){
    showToast("Entre como editor para editar organizações.","warning",4500);
    if(window.TerraOmegaApp.adminLoader&&window.TerraOmegaApp.adminLoader.open) window.TerraOmegaApp.adminLoader.open();
    return;
  }
  var target=String(id||""),item=byId(target);
  if(!item){showToast("Organização não encontrada.","warning",4200);return;}
  if(isOpen()&&!creating&&currentId===target)return;
  confirmLeave(function(){
    if(!canEdit())return;
    if(!isOpen()){el("organizationEditorSearch").value="";setListExpanded(true);}
    epoch++;creating=false;currentId=target;
    renderList();fill(item);
    el("organizationEditorModal").classList.add("show");
    document.body.style.overflow="hidden";revealEditor();
  });
}
function openManager(){
  var b=backend();
  if(!b||!b.isAuthenticated||!b.isAuthenticated()){
    showToast("Entre como editor para gerenciar organizações.","warning",4500);
    return;
  }
  var rows=organizations();
  if(rows.length){
    open(rows[0].id);
  }else{
    openCreate();
  }
}

function openCreate(){
  var b=backend();
  if(!b||!b.isAuthenticated||!b.isAuthenticated()){
    showToast("Entre como editor para criar organizações.","warning",4500);
    return;
  }
  confirmLeave(function(){
    if(!canEdit())return;
    if(!isOpen()){el("organizationEditorSearch").value="";setListExpanded(true);}
    epoch++;creating=true;currentId="";
    renderList();fill(emptyOrganization());
    el("organizationEditorModal").classList.add("show");
    document.body.style.overflow="hidden";revealEditor();
    el("organizationEditorName").focus();
  });
}
function close(){
  var modal=el("organizationEditorModal");
  if(!modal||!isOpen())return;
  epoch++;draft=null;currentId="";creating=false;setBusy(false);
  modal.classList.remove("show");
  el("organizationEditorSpoiler").value="";
  el("organizationEditorDraftStatus").textContent="";
  document.body.style.overflow="";
}
function requestClose(){confirmLeave(close);}
async function save(){
  if(busy||!isOpen())return;
  var b=backend();
  if(!b||!b.isAuthenticated||!b.isAuthenticated()){
    showToast("Sua sessão de editor expirou.","warning",4500);
    return;
  }
  var item=readForm();
  if(!item.name){selectTab("identity");status("Informe o nome da organização.","warning");el("organizationEditorName").focus();return;}
  var token=epoch;
  setBusy(true);
  status("Salvando organização…","working");
  try{
    var result=await b.request("/api/organization",{
      method:"POST",
      body:{id:creating?"":currentId,organization:item}
    });
    if(Array.isArray(result.organizations)) window.TerraOmegaData.organizations=result.organizations;
    if(token!==epoch||!isOpen()||!canEdit()){refreshPublic();return;}
    currentId=result.organization&&result.organization.id?result.organization.id:item.id;
    creating=false;
    renderList();
    fill(byId(currentId)||result.organization||item);
    resetDraft();refreshPublic();
    status("Organização salva no GitHub.","success");
    showToast("Organização salva com sucesso.","success",4200);
    if(window.TerraOmegaApp.publishing&&window.TerraOmegaApp.publishing.trackDeployment&&result.status_url){
      window.TerraOmegaApp.publishing.trackDeployment(result.status_url);
    }
  }catch(error){
    console.error(error);
    if(token===epoch)status(error.message||"Falha ao salvar organização.","error");
  }finally{
    if(token===epoch)setBusy(false);
  }
}
function remove(){
  if(busy||creating||!currentId||!canEdit())return;
  var item=byId(currentId);
  if(!item)return;
  var target=currentId,token=epoch;
  showConfirm(
    "Excluir organização",
    'Excluir "'+item.name+'"? Esta ação não apaga personagens ou locais relacionados.',
    async function(){
      if(token!==epoch||target!==currentId||busy||!canEdit())return;
      setBusy(true);status("Excluindo organização…","working");
      try{
        var result=await backend().request("/api/organization",{method:"DELETE",body:{id:target}});
        if(Array.isArray(result.organizations)) window.TerraOmegaData.organizations=result.organizations;
        if(token!==epoch||!isOpen()||!canEdit()){refreshPublic();return;}
        currentId="";
        creating=true;
        renderList();
        fill(emptyOrganization());
        selectTab("identity");resetDraft();refreshPublic();
        showToast("Organização excluída.","success",4200);
        if(window.TerraOmegaApp.publishing&&window.TerraOmegaApp.publishing.trackDeployment&&result.status_url){
          window.TerraOmegaApp.publishing.trackDeployment(result.status_url);
        }
      }catch(error){
        console.error(error);
        if(token===epoch)status(error.message||"Não foi possível excluir a organização.","error");
      }finally{if(token===epoch)setBusy(false);}
    },
    "Excluir"
  );
}
function setup(){
  var modal=el("organizationEditorModal");
  if(!modal)return;
  tabs=foundation.createTabs(modal,"identity");
  var tablist=modal.querySelector("[data-ew-tablist]");
  tablist.addEventListener("click",()=>{modal.querySelector(".organization-editor-scroll").scrollTop=0;});
  tablist.addEventListener("keydown",event=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(event.key))modal.querySelector(".organization-editor-scroll").scrollTop=0;});
  el("organizationEditorSearch").addEventListener("input",renderList);
  el("organizationEditorToggleList").addEventListener("click",()=>setListExpanded(el("organizationEditorSidebar").hidden));
  el("organizationEditorClose").addEventListener("click",requestClose);
  el("organizationEditorCancel").addEventListener("click",requestClose);
  modal.querySelector(".organization-editor-scroll").addEventListener("input",()=>{updatePreview();refreshDraft();});
  modal.querySelector(".organization-editor-scroll").addEventListener("change",()=>{updatePreview();refreshDraft();});
  el("organizationEditorSave").addEventListener("click",save);
  el("organizationEditorDelete").addEventListener("click",remove);
  el("organizationEditorNew").addEventListener("click",openCreate);
  el("organizationEditorCategory").addEventListener("change",function(){
    var label=el("organizationEditorCategoryLabel");
    if(label&&!label.dataset.userEdited) label.value=categoryDefaultLabel(this.value);
  });
  el("organizationEditorCategoryLabel").addEventListener("input",function(){this.dataset.userEdited="true";});
  el("organizationEditorList").addEventListener("click",function(event){
    var button=event.target.closest("[data-organization-editor-select]");
    if(!button)return;
    open(button.getAttribute("data-organization-editor-select")||"");
  });
  modal.addEventListener("click",function(event){if(event.target===modal)requestClose();});
  document.addEventListener("keydown",function(event){
    if(event.key==="Escape"&&isOpen()&&modal.contains(document.activeElement))requestClose();
  });
  document.addEventListener("terra-omega:auth-changed",function(){if(!canEdit())close();});
}
setup();
window.TerraOmegaApp.organizationEditor={open:open,openManager:openManager,openCreate:openCreate,close:close,save:save};
})();
