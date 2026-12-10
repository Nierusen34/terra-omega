(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};
var core = window.TerraOmegaCore;
if(!core) throw new Error('Terra Omega: núcleo não carregado antes de js/session-editor.js');

var showToast = core.showToast;
var showConfirm = core.showConfirm;
var currentId = '';
var foundation=window.TerraOmegaApp.adminFoundation,tabs=null,draft=null,busy=false,epoch=0,originalVisibility='public';

function el(id){ return document.getElementById(id); }
function backend(){ return window.TerraOmegaApp && window.TerraOmegaApp.backend; }

var visibilityCapability=null;

async function supportsVisibilitySystem(){
  if(visibilityCapability !== null) return visibilityCapability;
  var b=backend();
  if(!b || !b.health) return false;
  try{
    var health=await b.health();
    visibilityCapability=!!(health && health.visibility_system === 'public-spoiler-master');
  }catch(error){
    visibilityCapability=false;
  }
  return visibilityCapability;
}

function splitComma(value){
  return String(value || '').split(',').map(function(v){ return v.trim(); }).filter(Boolean);
}

function splitLines(value){
  return String(value || '').split(/\r?\n/).map(function(v){ return v.trim(); }).filter(Boolean);
}


function canEdit(){var b=backend();return !!(b&&b.isConfigured()&&b.isAuthenticated());}
function isOpen(){return el('sessionEditorPanel').classList.contains('show');}
function readForm(){
  return {id:currentId,title:el('sessionTitle').value.trim(),realDate:el('sessionRealDate').value,
    inWorldDate:el('sessionWorldDate').value.trim(),summary:el('sessionSummary').value.trim(),
    characters:splitComma(el('sessionCharacters').value),locations:splitComma(el('sessionLocations').value),
    consequences:splitLines(el('sessionConsequences').value),visibility:el('sessionVisibility').value};
}
function updatePreview(){
  var item=readForm();
  el('sessionPreviewTitle').textContent=item.title||'Sessão sem título';
  el('sessionPreviewDates').textContent=[item.realDate,item.inWorldDate].filter(Boolean).join(' · ')||'Sem datas informadas';
  el('sessionPreviewAccess').textContent=({public:'Público',spoiler:'Spoiler',master:'Mestre · registro privado'})[item.visibility]||'Público';
  el('sessionPreviewCounts').textContent=item.characters.length+' personagens · '+item.locations.length+' locais · '+item.consequences.length+' consequências';
}
function updateDraft(){
  if(!draft)return;
  var changed=draft.isDirty();
  foundation.setEditorialStatus(el('sessionDraftStatus'),busy?'saving':changed?'dirty':'idle',busy?'Operação em andamento…':changed?'Alterações não salvas':'Sem alterações pendentes');
}
function operationStatus(state,message){foundation.setEditorialStatus(el('sessionOperationStatus'),state,message);}
function selectTab(key){
  tabs.select(key,false);el('sessionEditorPanel').querySelector('.ew-session-body').scrollTop=0;
}
function setBusy(value){
  busy=value;
  var panel=el('sessionEditorPanel');
  panel.querySelector('.ew-session-body').inert=value;
  ['sessionSaveBtn','sessionDeleteBtn','sessionCancelBtn','sessionEditorClose','sessionDiaryBtn'].forEach(id=>el(id).disabled=value);
  updateDraft();
}
function confirmLeave(next){
  if(busy)return;
  if(!isOpen()||!draft||!draft.isDirty()){next();return;}
  var token=epoch;
  showConfirm('Descartar alterações não salvas?','O rascunho desta sessão será descartado. Os registros já salvos permanecem intactos.',function(){
    if(token===epoch&&isOpen()&&!busy&&canEdit())next();
  },'Descartar e continuar');
}
function requestClose(){confirmLeave(close);}
function returnDiary(){
  confirmLeave(function(){close();var router=window.TerraOmegaApp.router;if(router&&router.go)router.go('/universo/sessoes');});
}
function present(session,imported){
  epoch++;draft=null;setBusy(false);
  if(imported){
    // An imported draft is unsaved even before the first manual keystroke.
    fill({});draft=foundation.createDraftTracker(readForm);draft.reset();
    fill(Object.assign({},session,{id:''}));
  }else{fill(session||{});draft=foundation.createDraftTracker(readForm);draft.reset();}
  originalVisibility=readForm().visibility;
  el('sessionEditorPanel').classList.add('show');
  document.body.style.overflow='hidden';
  selectTab('identity');updatePreview();updateDraft();operationStatus('idle','');
}
function refresh(){
  var b = backend();
  var btn = el('addSessionBtn');
  if(!btn) return;
  var ready = !!(b && b.isConfigured() && b.isAuthenticated());
  btn.disabled = !ready;
  btn.title = ready ? 'Registrar nova sessão' : 'Entre como editor em Publicar para registrar sessões';
}

function fill(session){
  session = session || {};
  currentId = session.id || '';
  el('sessionTitle').value = session.title || '';
  el('sessionRealDate').value = session.realDate || '';
  el('sessionWorldDate').value = session.inWorldDate || '';
  el('sessionSummary').value = session.summary || '';
  el('sessionCharacters').value = Array.isArray(session.characters) ? session.characters.join(', ') : '';
  el('sessionLocations').value = Array.isArray(session.locations) ? session.locations.join(', ') : '';
  el('sessionConsequences').value = Array.isArray(session.consequences) ? session.consequences.join('\n') : '';
  var visibility=session.visibility === 'rumor' ? 'spoiler' : (session.visibility || 'public');
  el('sessionVisibility').value = visibility;
  var title = el('sessionEditorTitle');
  if(title) title.textContent = currentId ? '📓 Editar sessão' : '📓 Registrar sessão';
  var saveBtn = el('sessionSaveBtn');
  if(saveBtn) saveBtn.textContent = currentId ? '💾 Atualizar sessão' : '💾 Registrar sessão';

  var deleteBtn = el('sessionDeleteBtn');
  if(deleteBtn){deleteBtn.hidden=!currentId;deleteBtn.textContent='🗑️ Apagar sessão';}
}

function open(id){
  if(!canEdit()){
    showToast('Entre como editor para registrar sessões.','warning',5000);
    if(window.TerraOmegaApp.publishing)window.TerraOmegaApp.publishing.open();
    return;
  }
  var manager=window.TerraOmegaApp.sessions;
  var all=manager&&manager.getAll?manager.getAll():((window.TerraOmegaData&&window.TerraOmegaData.sessions)||[]);
  var session=id?all.find(item=>item&&item.id===id):null;
  if(id&&!session){showToast('Sessão não encontrada. Atualize o Diário.','warning');return;}
  if(id&&isOpen()&&currentId===id)return;
  confirmLeave(function(){if(canEdit())present(session,false);});
}
function openDraft(value){
  if(!canEdit()){showToast('Entre como editor para preparar o registro da sessão.','warning',5000);return;}
  confirmLeave(function(){if(canEdit())present(value||{},true);});
}
function close(){
  var panel=el('sessionEditorPanel');
  if(!panel||!isOpen())return;
  epoch++;draft=null;setBusy(false);
  // Clear every field and preview, including confidential text, on forced close/logout.
  fill({});originalVisibility='public';updatePreview();
  ['sessionDraftStatus','sessionOperationStatus','sessionPreviewTitle','sessionPreviewDates','sessionPreviewAccess','sessionPreviewCounts'].forEach(id=>el(id).textContent='');
  panel.classList.remove('show');document.body.style.overflow='';
}

function save(){
  if(busy||!isOpen()||!canEdit())return;
  var sessionPayload=readForm();
  if(!sessionPayload.title){
    selectTab('identity');operationStatus('error','Informe um título para a sessão.');el('sessionTitle').focus();return;
  }
  if(currentId&&originalVisibility==='master'&&sessionPayload.visibility!=='master'){
    var token=epoch;
    showConfirm('Retirar sessão do arquivo privado?','O conteúdo integral deste registro passará ao arquivo público, inclusive se marcado como Spoiler. Confirme somente se não houver segredos do Mestre.',function(){
      if(token===epoch&&!busy&&canEdit()&&JSON.stringify(sessionPayload)===JSON.stringify(readForm()))savePayload(sessionPayload);
    },'Confirmar mudança de visibilidade');return;
  }
  return savePayload(sessionPayload);
}
async function savePayload(sessionPayload){
  if(busy||!isOpen()||!canEdit())return;
  var b=backend(),token=epoch,button=el('sessionSaveBtn');
  setBusy(true);button.textContent='Salvando…';operationStatus('saving','Salvando sessão…');
  try{
    if(sessionPayload.visibility==='spoiler'&&!(await supportsVisibilitySystem())){
      if(token===epoch)operationStatus('error','O nível Spoiler ainda não está habilitado para salvamento nesta versão do backend.');
      return;
    }
    if(token!==epoch||!canEdit())return;
    var result=await b.request('/api/session',{method:'POST',body:{session:sessionPayload}});
    // Never reinsert a private result into runtime after logout or a stale editor operation.
    if(token!==epoch||!canEdit())return;
    var manager=window.TerraOmegaApp.sessions;
    if(manager&&manager.upsert&&result.session)manager.upsert(result.session);
    close();showToast(sessionPayload.id?'Sessão atualizada com sucesso.':'Sessão registrada com sucesso.','success',4500);
    refreshAfterWrite(result);
  }catch(err){
    console.error('Terra Omega session save:',err);
    if(token===epoch)operationStatus('error',err.message||'Falha ao registrar sessão.');
  }finally{
    if(token===epoch){setBusy(false);button.textContent=currentId?'💾 Atualizar sessão':'💾 Registrar sessão';}
  }
}
function refreshAfterWrite(result){
  var runtime=window.TerraOmegaApp.runtimeData;
  if(runtime&&runtime.refresh)runtime.refresh({force:true,bust:result.sha,silent:true});
  var publishing=window.TerraOmegaApp.publishing;
  if(publishing&&publishing.trackDeployment&&result.status_url)publishing.trackDeployment(result.status_url);
}
function requestDelete(){
  if(busy||!currentId||!isOpen()||!canEdit())return;
  var id=currentId,token=epoch,manager=window.TerraOmegaApp.sessions;
  var session=(manager&&manager.getAll?manager.getAll():[]).find(item=>item&&item.id===id);
  var title=session&&session.title?session.title:'esta sessão';
  showConfirm('Apagar sessão','Apagar "'+title+'" do Diário da Campanha? Esta ação remove o registro, mas não apaga personagens, locais ou outros conteúdos citados. Alterações não salvas também serão descartadas.',function(){
    if(token===epoch&&currentId===id&&!busy&&canEdit())performDelete(id);
  },'Apagar sessão');
}
async function performDelete(id){
  if(busy||!canEdit())return;
  var b=backend(),token=epoch,button=el('sessionDeleteBtn');
  setBusy(true);button.textContent='Apagando…';operationStatus('saving','Apagando sessão…');
  try{
    var result=await b.request('/api/session',{method:'DELETE',body:{session:{id:id}}});
    if(token!==epoch||!canEdit())return;
    var manager=window.TerraOmegaApp.sessions;
    if(manager&&manager.remove)manager.remove(result.deleted||id);
    close();showToast('Sessão apagada com sucesso.','success',4500);refreshAfterWrite(result);
  }catch(error){
    console.error('Terra Omega session delete:',error);
    if(token===epoch)operationStatus('error',error.message||'Não foi possível apagar a sessão.');
  }finally{
    if(token===epoch){setBusy(false);button.textContent='🗑️ Apagar sessão';}
  }
}

function setup(){
  var openBtn = el('addSessionBtn');
  var closeBtn = el('sessionEditorClose');
  var cancelBtn = el('sessionCancelBtn');
  var saveBtn = el('sessionSaveBtn');
  var deleteBtn = el('sessionDeleteBtn');
  var panel = el('sessionEditorPanel');

  if(openBtn) openBtn.addEventListener('click',function(){ open(''); });
  if(closeBtn) closeBtn.addEventListener('click',requestClose);
  if(cancelBtn) cancelBtn.addEventListener('click',requestClose);
  if(saveBtn) saveBtn.addEventListener('click',save);
  if(deleteBtn) deleteBtn.addEventListener('click',requestDelete);
  tabs=foundation.createTabs(panel,'identity');
  var tablist=panel.querySelector('[data-ew-tablist]');
  function resetScroll(){panel.querySelector('.ew-session-body').scrollTop=0;}
  tablist.addEventListener('click',resetScroll);
  tablist.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))resetScroll();});
  el('sessionDiaryBtn').addEventListener('click',returnDiary);
  panel.addEventListener('input',()=>{updatePreview();updateDraft();});
  panel.addEventListener('change',()=>{updatePreview();updateDraft();});
  panel.addEventListener('click',function(e){if(e.target===panel)requestClose();});
  panel.addEventListener('keydown',function(e){if(e.key==='Escape'&&panel.contains(document.activeElement))requestClose();});

  document.addEventListener('terra-omega:auth-changed',function(){
    visibilityCapability=null;
    if(!canEdit())close();
    refresh();
  });
  refresh();
}

setup();

window.TerraOmegaApp.sessionEditor = {
  open:open,
  openDraft:openDraft,
  close:close,
  refresh:refresh,
  deleteSession:requestDelete
};

})();