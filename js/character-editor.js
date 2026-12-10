(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};
var core = window.TerraOmegaCore;
if(!core) throw new Error('Terra Omega: núcleo não carregado antes de js/character-editor.js');

var showToast = core.showToast;
var showConfirm = core.showConfirm;
var escapeAttr = core.escapeAttr;

var currentName = '';
var createMode = false;
var privateLoaded = false;
var createImportContext = null;
var taxonomy = (window.TerraOmegaData && window.TerraOmegaData.characterTaxonomy) || {nuclei:[],types:[],statuses:[],tags:[],characters:{}};

function el(id){ return document.getElementById(id); }
function backend(){ return window.TerraOmegaApp && window.TerraOmegaApp.backend; }

var visibilityCapability=null;
var portraitFramingCapability=null;
var framingDraft=null;
var editorTabs=null, draftTrackers=null, editorEpoch=0, editorBusy=false;

async function supportsPortraitFraming(){
  if(portraitFramingCapability !== null) return portraitFramingCapability;
  var b=backend();
  if(!b || !b.health) return false;

  try{
    var health=await b.health();
    portraitFramingCapability=!!(health && health.portrait_framing === true);
  }catch(error){
    portraitFramingCapability=false;
  }

  return portraitFramingCapability;
}

async function supportsVisibilitySystem(){
  if(visibilityCapability !== null) return visibilityCapability;
  var b=backend();
  if(!b || !b.health) return false;

  try{
    var health=await b.health();
    visibilityCapability=!!(
      health &&
      health.visibility_system === 'public-spoiler-master' &&
      health.secure_master_sections === true
    );
  }catch(error){
    visibilityCapability=false;
  }

  return visibilityCapability;
}

function usesAdvancedVisibility(meta,sections){
  if(meta && meta.visibility && meta.visibility !== 'public') return true;
  return (sections || []).some(function(section){
    return section && section.visibility && section.visibility !== 'public';
  });
}

function definitions(kind){
  return Array.isArray(taxonomy[kind]) ? taxonomy[kind] : [];
}

function metaFor(name){
  var all = taxonomy.characters && typeof taxonomy.characters === 'object' ? taxonomy.characters : {};
  var meta = all[name] || {};
  return {
    featured:meta.featured === true,
    narrativeOrder:Number.isFinite(Number(meta.narrativeOrder)) ? Number(meta.narrativeOrder) : null,
    nuclei:Array.isArray(meta.nuclei) ? meta.nuclei.slice() : [],
    type:meta.type || 'other',
    status:meta.status || 'unknown',
    tags:Array.isArray(meta.tags) ? meta.tags.slice() : [],
    visibility:(meta.visibility === 'master' || meta.visibility === 'private')
      ? 'master'
      : (meta.visibility === 'spoiler' ? 'spoiler' : 'public')
  };
}

function fillSelect(id,defs,value){
  var select = el(id);
  if(!select) return;
  select.innerHTML = '';
  defs.forEach(function(item){
    var option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.label;
    select.appendChild(option);
  });
  if(defs.some(function(item){ return item.id === value; })) select.value = value;
  else if(defs[0]) select.value = defs[0].id;
}

function renderEditorNuclei(selected){
  var root = el('characterEditorNuclei');
  if(!root) return;
  var chosen = new Set(Array.isArray(selected) ? selected : []);
  root.innerHTML = '';

  definitions('nuclei').forEach(function(item){
    var label = document.createElement('label');
    label.className = 'character-editor-nucleus-option';

    var input = document.createElement('input');
    input.type = 'checkbox';
    input.value = item.id;
    input.checked = chosen.has(item.id);

    var span = document.createElement('span');
    span.textContent = item.label;

    label.appendChild(input);
    label.appendChild(span);
    root.appendChild(label);
  });
}

function renderEditorTags(selected){
  var root=el('characterEditorTags');
  if(!root) return;
  var chosen=new Set(Array.isArray(selected)?selected:[]);
  var defs=definitions('tags');
  if(!defs.length){
    root.innerHTML='<span class="character-editor-empty-taxonomy">Nenhuma tag cadastrada. Crie tags em Administração → Taxonomias.</span>';
    return;
  }
  root.innerHTML='';
  defs.forEach(function(item){
    var label=document.createElement('label');
    label.className='character-editor-nucleus-option';
    var input=document.createElement('input');
    input.type='checkbox';input.value=item.id;input.checked=chosen.has(item.id);
    var span=document.createElement('span');span.textContent=item.label;
    label.appendChild(input);label.appendChild(span);root.appendChild(label);
  });
}

function fillOrganization(meta){
  meta = meta || {};
  fillSelect('characterEditorType',definitions('types'),meta.type || 'other');
  fillSelect('characterEditorStatusMeta',definitions('statuses'),meta.status || 'unknown');

  var featured = el('characterEditorFeatured');
  if(featured) featured.checked = meta.featured === true;

  var narrativeOrder = el('characterEditorNarrativeOrder');
  if(narrativeOrder) narrativeOrder.value = Number.isFinite(meta.narrativeOrder) ? String(meta.narrativeOrder) : '';

  var visibilitySelect=el('characterEditorVisibility');
  if(visibilitySelect){
    var value=meta.visibility === 'private' ? 'master' : (meta.visibility || 'public');
    visibilitySelect.value=(value === 'master' || value === 'spoiler') ? value : 'public';
  }

  renderEditorNuclei(meta.nuclei || []);
  renderEditorTags(meta.tags || []);
}

function collectOrganization(){
  var nucleiRoot = el('characterEditorNuclei');
  var tagsRoot=el('characterEditorTags');
  var narrativeInput=el('characterEditorNarrativeOrder');
  var narrativeRaw=narrativeInput ? String(narrativeInput.value || '').trim() : '';
  var narrativeOrder=narrativeRaw ? Number.parseInt(narrativeRaw,10) : null;
  if(!Number.isFinite(narrativeOrder) || narrativeOrder < 1) narrativeOrder=null;
  if(narrativeOrder !== null) narrativeOrder=Math.min(9999,narrativeOrder);
  var nuclei = nucleiRoot
    ? Array.from(nucleiRoot.querySelectorAll('input[type="checkbox"]:checked')).map(function(input){ return input.value; })
    : [];

  var tags=tagsRoot
    ? Array.from(tagsRoot.querySelectorAll('input[type="checkbox"]:checked')).map(function(input){ return input.value; })
    : [];

  return {
    featured:!!(el('characterEditorFeatured') && el('characterEditorFeatured').checked),
    narrativeOrder:narrativeOrder,
    nuclei:nuclei,
    tags:tags,
    type:el('characterEditorType') ? el('characterEditorType').value : 'other',
    status:el('characterEditorStatusMeta') ? el('characterEditorStatusMeta').value : 'unknown',
    visibility:el('characterEditorVisibility') ? el('characterEditorVisibility').value : 'public'
  };
}


// Each saved resource has its own baseline. No draft is persisted outside the dialog.
function fieldValue(id){return el(id)?el(id).value:'';}
function characterSnapshot(){
  return {name:fieldValue('characterEditorName'),eyebrow:fieldValue('characterEditorEyebrow'),
    card:['Icon','CardCodename','CardAge','CardOrigin','CardStatus'].map(key=>fieldValue('characterEditor'+key)),
    organization:collectOrganization(),sections:collectSections()};
}
function sourceSnapshot(){
  var provider=fieldValue('characterEditorMediaProvider');
  return [provider,...(provider==='dc-fandom'?[fieldValue('characterEditorWikiTitle')]:provider==='external-url'?['ExternalUrl','ExternalPage','ExternalLabel'].map(key=>fieldValue('characterEditor'+key)):[])];
}
function setupDrafts(){
  var foundation=window.TerraOmegaApp.adminFoundation;
  draftTrackers={main:foundation.createDraftTracker(characterSnapshot),
    secrets:foundation.createDraftTracker(()=>fieldValue('characterEditorSecrets')),
    source:foundation.createDraftTracker(sourceSnapshot),
    framing:foundation.createDraftTracker(()=>framingDraft)};
  Object.values(draftTrackers).forEach(tracker=>tracker.reset());
  refreshDraftIndicator();
}
function mediaDirty(){return !!(draftTrackers&&(draftTrackers.source.isDirty()||draftTrackers.framing.isDirty()));}
function anyDirty(){return !!(draftTrackers&&Object.values(draftTrackers).some(tracker=>tracker.isDirty()));}
function refreshDraftIndicator(){
  if(!draftTrackers)return;
  var foundation=window.TerraOmegaApp.adminFoundation;
  var main=draftTrackers.main.isDirty()||draftTrackers.secrets.isDirty();
  var media=mediaDirty();
  foundation.setEditorialStatus(el('characterEditorDraftStatus'),editorBusy?'saving':main||media?'dirty':'idle',
    editorBusy?'Operação em andamento…':main&&media?'Ficha e ajustes de retrato não salvos':main?'Alterações da ficha não salvas':media?'Ajustes de retrato não salvos':'Sem alterações pendentes');
  el('characterEditorMediaDiscardBtn').disabled=!media||editorBusy;
}
function renderPublicSheetPreview(){
  var root=el('characterEditorPublicPreview');if(root.hidden)return;
  root.replaceChildren();
  var visibility=collectOrganization().visibility;
  var sections=Array.from(el('characterEditorSections').querySelectorAll('[data-character-section]')).map(row=>{
    var level=row.querySelector('.character-section-visibility').value;
    if(level!=='public')return {visibility:level};
    var content=row.querySelector('.character-section-content').cloneNode(true);
    // Collapse is an editor preference, not a visibility level. Remove nested restricted nodes.
    content.querySelectorAll('script,style,template,[hidden],[data-visibility]:not([data-visibility="public"])').forEach(node=>node.remove());
    return {visibility:level,title:row.querySelector('.character-section-title').value,text:content.textContent};
  });
  var rows=window.TerraOmegaApp.adminFoundation.publicSheetProjection(visibility,sections);
  var note=document.createElement('p');
  note.textContent=visibility!=='public'?'Esta ficha não está disponível no Modo Jogador.':'Prévia textual do rascunho público. Não inclui formatação final, segredos ou seções restritas.';
  root.appendChild(note);
  rows.forEach(section=>{
    var block=document.createElement('section'),title=document.createElement('h4'),text=document.createElement('p');
    title.textContent=section.title;text.textContent=section.text;block.append(title,text);root.appendChild(block);
  });
}
function resetPublicSheetPreview(){
  var root=el('characterEditorPublicPreview');root.hidden=true;root.replaceChildren();
  el('characterEditorPublicPreviewBtn').setAttribute('aria-expanded','false');
}
function refreshCardPreview(){
  var name=fieldValue('characterEditorName')||'Novo personagem';
  el('characterEditorIdentityLabel').textContent=name;
  el('characterEditorPreviewName').textContent=(fieldValue('characterEditorIcon')||'👤')+' '+name;
  el('characterEditorPreviewEyebrow').textContent=fieldValue('characterEditorEyebrow');
  ['Codename','Age','Origin','Status'].forEach(key=>{el('characterEditorPreview'+key).textContent=fieldValue('characterEditorCard'+key)||'—';});
}
function refreshCardPortrait(){
  var root=el('characterEditorPreviewPortrait'),api=characterMediaApi();
  root.replaceChildren();
  if(currentName&&api&&api.renderPortraitHtml){
    root.innerHTML=api.renderPortraitHtml(currentName,'small','card');
    if(api.hydrate)api.hydrate(root);
  }else root.textContent='👤';
}
function confirmLeave(next){
  if(editorBusy){showToast('Aguarde a operação em andamento.','warning');return;}
  var epoch=editorEpoch;
  window.TerraOmegaApp.adminFoundation.confirmDiscard({dirty:anyDirty(),busy:editorBusy,
    valid:()=>epoch===editorEpoch&&!editorBusy&&backend()?.isAuthenticated(),next:next,
    message:'As alterações pendentes da ficha ou do retrato serão perdidas. O que já foi salvo continuará preservado.'});
}
function requestClose(){confirmLeave(close);}
function refreshMediaDrafts(){
  if(!draftTrackers||!draftTrackers.source.isDirty()){fillMediaSource(currentName);if(draftTrackers)draftTrackers.source.reset();}
  if(!draftTrackers||!draftTrackers.framing.isDirty()){fillMediaFraming(currentName);if(draftTrackers)draftTrackers.framing.reset();}
  refreshCardPortrait();refreshDraftIndicator();
}
function discardMediaDrafts(){
  if(editorBusy||!currentName)return;
  fillMediaSource(currentName);fillMediaFraming(currentName);
  if(draftTrackers){draftTrackers.source.reset();draftTrackers.framing.reset();}
  refreshDraftIndicator();
}
async function runEditorOperation(operation){
  if(editorBusy)return;
  editorBusy=true;refreshDraftIndicator();
  try{return await operation();}finally{editorBusy=false;refreshDraftIndicator();}
}

function setStatus(message,state){
  var node = el('characterEditorStatus');
  if(!node) return;
  node.textContent = message || '';
  node.setAttribute('data-state',state || 'idle');
}

function sectionHtml(section,index){
  section=section || {};
  var visibility=section.visibility === 'master' ? 'master' : (section.visibility === 'spoiler' ? 'spoiler' : 'public');
  return '<div class="character-editor-section" data-character-section="' + index + '">' +
    '<div class="character-editor-section-head">' +
      '<input class="character-section-title" type="text" maxlength="160" value="' + escapeAttr(section.title || '') + '" placeholder="Título da seção">' +
      '<select class="character-section-visibility" title="Visibilidade desta seção">' +
        '<option value="public"' + (visibility === 'public' ? ' selected' : '') + '>🌐 Público</option>' +
        '<option value="spoiler"' + (visibility === 'spoiler' ? ' selected' : '') + '>⚠️ Spoiler</option>' +
        '<option value="master"' + (visibility === 'master' ? ' selected' : '') + '>🔒 Mestre</option>' +
      '</select>' +
      '<button type="button" data-ew-section-action="toggle" aria-expanded="true" aria-label="Recolher seção" title="Recolher seção">▾</button>' +
    '<button type="button" data-ew-section-action="up" aria-label="Mover seção para cima" title="Mover para cima">↑</button>' +
    '<button type="button" data-ew-section-action="down" aria-label="Mover seção para baixo" title="Mover para baixo">↓</button>' +
    '<button type="button" data-ew-section-action="duplicate" aria-label="Duplicar seção" title="Duplicar seção">＋</button>' +
    '<button type="button" class="character-section-remove" title="Remover seção" aria-label="Remover seção">🗑</button>' +
    '</div>' +
    '<div class="character-section-content" contenteditable="true" spellcheck="true">' + (section.content || '') + '</div>' +
  '</div>';
}

function defaultSections(){
  return [
    {title:'📋 Ficha Básica',content:'<p><strong>Nome:</strong> <br><strong>Codinome:</strong> <br><strong>Idade:</strong> <br><strong>Origem:</strong> <br><strong>Status:</strong> <br><strong>Local:</strong> </p>'},
    {title:'📖 História',content:'<p>Escreva aqui a história do personagem.</p>'},
    {title:'🎯 Personalidade',content:'<p>Descreva a personalidade do personagem.</p>'},
    {title:'⚔️ Habilidades',content:'<ul><li>Adicione uma habilidade.</li></ul>'},
    {title:'🔗 Relações',content:'<ul><li>Adicione uma relação importante.</li></ul>'}
  ];
}

function renderSections(sections){
  var root = el('characterEditorSections');
  if(!root) return;
  root.innerHTML = (sections || []).map(sectionHtml).join('');
}

function addSection(){
  var root = el('characterEditorSections');
  if(!root) return;
  var index = root.querySelectorAll('[data-character-section]').length;
  root.insertAdjacentHTML('beforeend',sectionHtml({title:'Nova seção',visibility:'public',content:'<p>Conteúdo da seção.</p>'},index));
  var items = root.querySelectorAll('[data-character-section]');
  var latest = items[items.length-1];
  if(latest){
    var input = latest.querySelector('.character-section-title');
    if(input){ input.focus(); input.select(); }
  }
  refreshDraftIndicator();renderPublicSheetPreview();
}

function collectSections(){
  var root = el('characterEditorSections');
  if(!root) return [];
  return Array.from(root.querySelectorAll('[data-character-section]')).map(function(row){
    var title=row.querySelector('.character-section-title');
    var content=row.querySelector('.character-section-content');
    var visibility=row.querySelector('.character-section-visibility');
    return {
      title:title ? title.value.trim() : '',
      content:content ? content.innerHTML.trim() : '',
      visibility:visibility ? visibility.value : 'public'
    };
  }).filter(function(section){ return section.title || section.content; });
}

function splitSecrets(value){
  return String(value || '').split(/\r?\n/).map(function(v){ return v.trim(); }).filter(Boolean);
}

function refreshCreateButton(){
  var btn = el('addCharacterBtn');
  if(!btn) return;
  var b = backend();
  var ready = !!(b && b.isConfigured && b.isConfigured() && b.isAuthenticated && b.isAuthenticated());
  btn.disabled = !ready;
  btn.title = ready ? 'Criar novo personagem ou NPC' : 'Entre como editor em Publicar para criar personagens';
}

function setCreateFieldsVisible(visible){
  var fields = el('characterEditorCardFields');
  if(fields) fields.hidden = !visible;
}

function mediaFor(name){
  var all = (window.TerraOmegaData && window.TerraOmegaData.characterMedia) || {};
  return all[name] || {};
}

function characterMediaApi(){
  return window.TerraOmegaApp && window.TerraOmegaApp.characterMedia;
}

function cloneFrame(frame){
  return {
    fit:frame && frame.fit === 'contain' ? 'contain' : 'cover',
    x:Number(frame && frame.x),
    y:Number(frame && frame.y),
    zoom:Number(frame && frame.zoom)
  };
}

function buildFramingDraft(name){
  var api=characterMediaApi();
  var meta=api && api.get ? api.get(name) : {};
  var automatic=!!(meta && meta.automatic);
  var contexts=['card','sheet','graph'];
  var draft={};

  contexts.forEach(function(context){
    var frame=api && api.getFraming
      ? api.getFraming(name,context)
      : (context === 'sheet' && automatic
        ? {fit:'contain',x:50,y:8,zoom:1}
        : {fit:'cover',x:50,y:context === 'sheet' ? 50 : 24,zoom:1});
    draft[context]=cloneFrame(frame);
  });

  return draft;
}

function currentFramingContext(){
  var select=el('characterEditorFramingContext');
  var value=select ? select.value : 'card';
  return value === 'sheet' || value === 'graph' ? value : 'card';
}

function framingCurrent(){
  if(!framingDraft) framingDraft=buildFramingDraft(currentName);
  var context=currentFramingContext();
  if(!framingDraft[context]) framingDraft[context]=buildFramingDraft(currentName)[context];
  return framingDraft[context];
}

function refreshFramingLabels(){
  var frame=framingCurrent();
  if(el('characterEditorFramingZoomValue')) el('characterEditorFramingZoomValue').textContent=Math.round(frame.zoom*100)+'%';
  if(el('characterEditorFramingXValue')) el('characterEditorFramingXValue').textContent=Math.round(frame.x)+'%';
  if(el('characterEditorFramingYValue')) el('characterEditorFramingYValue').textContent=Math.round(frame.y)+'%';
}

function renderFramingPreview(){
  var preview=el('characterEditorFramingPreview');
  if(!preview || !currentName) return;

  var api=characterMediaApi();
  var context=currentFramingContext();
  var frame=framingCurrent();
  preview.setAttribute('data-context',context);

  if(api && api.renderPortraitHtml){
    preview.innerHTML=api.renderPortraitHtml(
      currentName,
      context === 'card' ? 'small' : 'large',
      context,
      frame
    );
    if(api.hydrate) api.hydrate(preview);

    var meta=api.get ? api.get(currentName) : {};
    if(meta && meta.automatic && !meta.src && api.resolveAutomatic){
      var previewName=currentName,previewEpoch=editorEpoch;
      api.resolveAutomatic(currentName).then(function(result){
        if(result && result.found && currentName===previewName && editorEpoch===previewEpoch && currentFramingContext()===context && preview.isConnected){
          preview.innerHTML=api.renderPortraitHtml(
            currentName,
            context === 'card' ? 'small' : 'large',
            context,
            framingCurrent()
          );
          if(api.hydrate) api.hydrate(preview);
        }
      });
    }
  }else{
    preview.innerHTML='<div class="character-framing-no-preview">Prévia indisponível.</div>';
  }
}

function syncFramingControls(){
  if(!framingDraft || !currentName) return;
  var frame=framingCurrent();

  if(el('characterEditorFramingFit')) el('characterEditorFramingFit').value=frame.fit;
  if(el('characterEditorFramingZoom')) el('characterEditorFramingZoom').value=String(Math.round(frame.zoom*100));
  if(el('characterEditorFramingX')) el('characterEditorFramingX').value=String(Math.round(frame.x));
  if(el('characterEditorFramingY')) el('characterEditorFramingY').value=String(Math.round(frame.y));

  refreshFramingLabels();
  renderFramingPreview();
}

function updateFramingDraftFromControls(){
  if(!framingDraft || !currentName) return;
  var frame=framingCurrent();

  frame.fit=el('characterEditorFramingFit') && el('characterEditorFramingFit').value === 'contain' ? 'contain' : 'cover';
  frame.zoom=Math.max(.5,Math.min(2.5,Number(el('characterEditorFramingZoom') ? el('characterEditorFramingZoom').value : 100)/100));
  frame.x=Math.max(0,Math.min(100,Number(el('characterEditorFramingX') ? el('characterEditorFramingX').value : 50)));
  frame.y=Math.max(0,Math.min(100,Number(el('characterEditorFramingY') ? el('characterEditorFramingY').value : 50)));

  refreshFramingLabels();
  renderFramingPreview();
}

async function refreshFramingAccess(){
  var button=el('characterEditorFramingSaveBtn');
  if(!button) return;

  var b=backend();
  var authenticated=!!(b && b.isAuthenticated && b.isAuthenticated());
  var supported=authenticated ? await supportsPortraitFraming() : false;
  button.disabled=!(authenticated && supported);

  if(!authenticated) button.title='Entre como editor para salvar o enquadramento';
  else if(!supported) button.title='Publique o checkpoint atual para ativar o ajuste de enquadramento na Vercel';
  else button.title='Salvar enquadramento para cards, ficha e grafo';
}

function fillMediaFraming(name){
  var panel=el('characterEditorMediaFraming');
  if(panel) panel.hidden=!name || createMode;
  framingDraft=name && !createMode ? buildFramingDraft(name) : null;

  if(!name || createMode) return;

  if(el('characterEditorFramingContext')) el('characterEditorFramingContext').value='card';
  syncFramingControls();
  refreshFramingAccess();
}

function resetCurrentFraming(){
  if(!currentName || !framingDraft) return;
  var context=currentFramingContext();
  var api=characterMediaApi();
  var meta=api && api.get ? api.get(currentName) : {};
  var automatic=!!(meta && meta.automatic);
  var fallback=api && api.defaultFraming
    ? api.defaultFraming(context,automatic)
    : (context === 'sheet' && automatic
      ? {fit:'contain',x:50,y:8,zoom:1}
      : {fit:'cover',x:50,y:context === 'sheet' ? 50 : 24,zoom:1});

  framingDraft[context]=cloneFrame(fallback);
  syncFramingControls();refreshDraftIndicator();
}

async function saveMediaFraming(){return runEditorOperation(saveMediaFramingInternal);}
async function saveMediaFramingInternal(){
  if(createMode || !currentName || !framingDraft) return;

  var b=backend();
  if(!b || !b.isAuthenticated || !b.isAuthenticated()){
    showToast('Entre como editor para ajustar o enquadramento.','warning',5000);
    return;
  }

  if(!(await supportsPortraitFraming())){
    showToast('Publique primeiro o checkpoint atual para ativar o enquadramento de retratos na Vercel.','warning',6500);
    return;
  }

  updateFramingDraftFromControls();

  var button=el('characterEditorFramingSaveBtn');
  if(button){ button.disabled=true; button.textContent='Salvando…'; }

  try{
    var result=await b.request('/api/media',{
      method:'POST',
      body:{
        action:'configure-display',
        character:currentName,
        framing:framingDraft
      }
    });

    window.TerraOmegaData=window.TerraOmegaData || {};
    window.TerraOmegaData.characterMedia=window.TerraOmegaData.characterMedia || {};
    window.TerraOmegaData.characterMedia[currentName]=result.media || window.TerraOmegaData.characterMedia[currentName] || {};

    var api=characterMediaApi();
    if(api && api.refresh) api.refresh(document);

    framingDraft=buildFramingDraft(currentName);
    syncFramingControls();
    if(draftTrackers)draftTrackers.framing.reset();

    document.dispatchEvent(new CustomEvent('terra-omega:character-media-changed',{
      detail:{character:currentName,framingChanged:true}
    }));

    showToast('Enquadramento atualizado em cards, ficha e grafo.','success',4500);

    var runtime=window.TerraOmegaApp && window.TerraOmegaApp.runtimeData;
    if(runtime && runtime.refresh) await runtime.refresh({force:true,bust:result.sha,silent:true});

    if(result.private){
      var privateApi=window.TerraOmegaApp && window.TerraOmegaApp.privateContent;
      if(privateApi && privateApi.reload) await privateApi.reload();
    }

    var publishing=window.TerraOmegaApp && window.TerraOmegaApp.publishing;
    if(publishing && publishing.trackDeployment && result.status_url){
      publishing.trackDeployment(result.status_url);
    }
  }catch(error){
    console.error('Terra Omega portrait framing:',error);
    showToast(error.message || 'Falha ao salvar o enquadramento.','error',6000);
  }finally{
    if(button){
      button.disabled=false;
      button.textContent='💾 Salvar enquadramento';
    }
  }
}

function syncMediaSourceFields(){
  var provider = el('characterEditorMediaProvider');
  var value = provider ? provider.value : 'none';
  var fandom = value === 'dc-fandom';
  var external = value === 'external-url';

  if(el('characterEditorWikiTitleWrap')) el('characterEditorWikiTitleWrap').hidden = !fandom;
  if(el('characterEditorExternalUrlWrap')) el('characterEditorExternalUrlWrap').hidden = !external;
  if(el('characterEditorExternalPageWrap')) el('characterEditorExternalPageWrap').hidden = !external;
  if(el('characterEditorExternalLabelWrap')) el('characterEditorExternalLabelWrap').hidden = !external;
}

function fillMediaSource(name){
  var panel = el('characterEditorMediaSource');
  if(panel) panel.hidden = !name || createMode;

  var item = name ? mediaFor(name) : {};
  var auto = item.auto || {};
  var provider = auto.provider === 'dc-fandom' || auto.provider === 'external-url'
    ? auto.provider
    : 'none';

  if(el('characterEditorMediaProvider')) el('characterEditorMediaProvider').value = provider;
  if(el('characterEditorWikiTitle')) el('characterEditorWikiTitle').value = auto.wikiTitle || '';
  if(el('characterEditorExternalUrl')) el('characterEditorExternalUrl').value = auto.imageUrl || '';
  if(el('characterEditorExternalPage')) el('characterEditorExternalPage').value = auto.pageUrl || '';
  if(el('characterEditorExternalLabel')) el('characterEditorExternalLabel').value = auto.sourceLabel || '';
  syncMediaSourceFields();
}

async function saveMediaSource(){return runEditorOperation(saveMediaSourceInternal);}
async function saveMediaSourceInternal(){
  if(createMode || !currentName) return;

  var b = backend();
  if(!b || !b.isAuthenticated()){
    showToast('Entre como editor para alterar a fonte do retrato.','warning',5000);
    return;
  }

  var button = el('characterEditorMediaSaveBtn');
  var provider = el('characterEditorMediaProvider') ? el('characterEditorMediaProvider').value : 'none';
  var body = {
    action:'configure-source',
    character:currentName,
    provider:provider
  };

  if(provider === 'dc-fandom'){
    body.wikiTitle = el('characterEditorWikiTitle') ? el('characterEditorWikiTitle').value.trim() : '';
    if(!body.wikiTitle){
      showToast('Informe a página/versão da DC Database.','warning',4500);
      return;
    }
  } else if(provider === 'external-url'){
    body.imageUrl = el('characterEditorExternalUrl') ? el('characterEditorExternalUrl').value.trim() : '';
    body.pageUrl = el('characterEditorExternalPage') ? el('characterEditorExternalPage').value.trim() : '';
    body.sourceLabel = el('characterEditorExternalLabel') ? el('characterEditorExternalLabel').value.trim() : '';
    if(!body.imageUrl){
      showToast('Informe a URL HTTPS da imagem externa.','warning',4500);
      return;
    }
  }

  if(button){
    button.disabled = true;
    button.textContent = 'Salvando…';
  }

  try{
    var result = await b.request('/api/media',{method:'POST',body:body});

    window.TerraOmegaData = window.TerraOmegaData || {};
    window.TerraOmegaData.characterMedia = window.TerraOmegaData.characterMedia || {};
    window.TerraOmegaData.characterMedia[currentName] = result.media || window.TerraOmegaData.characterMedia[currentName] || {};

    var characterMedia = window.TerraOmegaApp && window.TerraOmegaApp.characterMedia;
    if(characterMedia && characterMedia.clearAutomaticCache) characterMedia.clearAutomaticCache(currentName);
    if(characterMedia && characterMedia.refresh) characterMedia.refresh(document);

    fillMediaSource(currentName);
    if(draftTrackers)draftTrackers.source.reset();
    refreshPortraitRemoval(currentName);

    document.dispatchEvent(new CustomEvent('terra-omega:character-media-changed',{
      detail:{character:currentName,sourceChanged:true}
    }));

    showToast('Fonte do retrato atualizada sem alterar a ficha.','success',4500);

    var runtime = window.TerraOmegaApp && window.TerraOmegaApp.runtimeData;
    if(runtime && runtime.refresh) runtime.refresh({force:true,bust:result.sha,silent:true});

    var publishing = window.TerraOmegaApp && window.TerraOmegaApp.publishing;
    if(publishing && publishing.trackDeployment && result.status_url){
      publishing.trackDeployment(result.status_url);
    }
  }catch(error){
    console.error('Terra Omega media source:',error);
    showToast(error.message || 'Falha ao salvar a fonte do retrato.','error',6000);
  }finally{
    if(button){
      button.disabled = false;
      button.textContent = '💾 Salvar fonte do retrato';
    }
  }
}

function refreshAutomaticPortrait(){
  if(createMode || !currentName) return;
  var characterMedia = window.TerraOmegaApp && window.TerraOmegaApp.characterMedia;
  if(!characterMedia) return;

  if(characterMedia.clearAutomaticCache) characterMedia.clearAutomaticCache(currentName);
  if(characterMedia.refresh) characterMedia.refresh(document);

  if(characterMedia.resolveAutomatic){
    characterMedia.resolveAutomatic(currentName).then(function(result){
      if(result && result.found){
        if(characterMedia.refresh) characterMedia.refresh(document);
        showToast('Retrato automático atualizado.','success',3500);
      } else {
        showToast('A fonte configurada ainda não retornou uma imagem para este personagem.','warning',5000);
      }
    });
  }
}

function refreshPortraitRemoval(name){
  var button = el('characterEditorRemovePortraitBtn');
  var portrait = el('characterEditorPortraitBtn');

  if(createMode || !name){
    if(button) button.hidden = true;
    if(portrait) portrait.textContent = '🖼️ Trocar retrato';
    return;
  }

  var media = (window.TerraOmegaData && window.TerraOmegaData.characterMedia) || {};
  var item = media[name] || {};
  var hasLocal = !!item.src;
  var hasAutomatic = !!(item.auto && (
    (item.auto.provider === 'dc-fandom' && item.auto.wikiTitle) ||
    (item.auto.provider === 'external-url' && item.auto.imageUrl)
  ));

  if(button){
    button.hidden = !hasLocal;
    if(hasLocal && hasAutomatic) button.title = 'Remover a imagem própria e voltar ao retrato automático da DC Database';
  }

  if(portrait){
    portrait.textContent = hasLocal
      ? '🖼️ Trocar retrato'
      : (hasAutomatic ? '🖼️ Usar imagem própria' : '🖼️ Adicionar retrato');

    portrait.title = hasLocal
      ? 'Trocar retrato'
      : (hasAutomatic
        ? 'Substituir o retrato automático da DC Database por uma imagem própria'
        : 'Adicionar retrato');
  }
}

function setCreateDependentButtons(disabled){
  var portrait = el('characterEditorPortraitBtn');
  var graph = el('characterEditorGraphBtn');
  el('characterEditorManageRelations').disabled=disabled;

  if(portrait){
    portrait.disabled = disabled;
    portrait.title = disabled ? 'Salve o personagem primeiro para adicionar retrato' : 'Trocar retrato';
  }
  if(graph){
    graph.disabled = disabled;
    graph.title = disabled ? 'Salve o personagem primeiro para adicionar relações no grafo' : 'Ver / conectar no grafo';
  }

  var portraitJump=document.querySelector('[data-character-editor-jump="characterEditorPortraitSection"]');
  if(portraitJump){
    portraitJump.disabled=disabled;
    portraitJump.title=disabled
      ? 'Salve o personagem primeiro para configurar fonte e enquadramento do retrato'
      : 'Ir para as opções de retrato';
  }
}

function preparePanel(){
  var panel = el('characterEditorPanel');
  if(panel) panel.classList.add('show');
  var card=panel && panel.querySelector('.character-editor-card');
  if(card) card.scrollTop=0;
  if(editorTabs)editorTabs.select('basic',false);
  var body=panel && panel.querySelector('.ew-character-body');if(body)body.scrollTop=0;
  resetPublicSheetPreview();refreshCardPreview();refreshCardPortrait();setupDrafts();
  document.body.style.overflow = 'hidden';
}

async function loadExistingSecrets(name){
  var epoch=editorEpoch;
  privateLoaded = false;
  var secretsField = el('characterEditorSecrets');
  secretsField.value = '';
  secretsField.disabled = true;
  secretsField.placeholder = 'Carregando conteúdo privado…';
  setStatus('Carregando conteúdo privado…','working');

  try {
    var privateApi = window.TerraOmegaApp.privateContent;
    var privateData = privateApi && privateApi.load ? await privateApi.load() : null;
    if(epoch!==editorEpoch||currentName!==name||!backend()?.isAuthenticated())return;
    if(privateData){
      var secrets = privateApi.getCharacterSecrets ? privateApi.getCharacterSecrets(name) : null;
      secretsField.value = Array.isArray(secrets) ? secrets.join('\n') : '';
      secretsField.disabled = false;
      secretsField.placeholder = 'Um segredo por linha';
      privateLoaded = true;
      if(draftTrackers)draftTrackers.secrets.reset();refreshDraftIndicator();
      setStatus('Ficha pública e conteúdo Mestre carregados.','ready');
    } else {
      secretsField.disabled = true;
      secretsField.placeholder = 'Conteúdo privado indisponível; os segredos atuais serão preservados.';
      setStatus('Conteúdo Mestre indisponível. Você ainda pode editar os dados públicos; os segredos serão preservados.','warning');
    }
  } catch(error){
    if(epoch!==editorEpoch)return;
    console.error(error);
    setStatus('Não foi possível carregar os segredos. Os dados públicos ainda podem ser editados.','warning');
  }
}

async function open(name){
  if(el('characterEditorPanel').classList.contains('show')){
    if(!createMode&&currentName===name)return;
    confirmLeave(()=>{close();open(name);});return;
  }
  var b = backend();
  if(!b || !b.isConfigured() || !b.isAuthenticated()){
    showToast('Entre como editor para editar personagens.','warning',5000);
    if(window.TerraOmegaApp.publishing) window.TerraOmegaApp.publishing.open();
    return;
  }

  var manager = window.TerraOmegaApp.characters;
  var ficha = manager && manager.get ? manager.get(name) : null;
  if(!ficha){
    showToast('Ficha não encontrada para: ' + name,'error');
    return;
  }

  editorEpoch++;draftTrackers=null;
  createMode = false;
  currentName = name;
  privateLoaded=false;
  el('characterEditorSecrets').value='';el('characterEditorSecrets').disabled=true;

  var nameField = el('characterEditorName');
  nameField.readOnly = true;
  nameField.value = name;

  el('characterEditorEyebrow').value = ficha.eyebrow || '';
  renderSections(Array.isArray(ficha.sections) ? ficha.sections : []);

  setCreateFieldsVisible(true);
  var card = manager && manager.cardData ? manager.cardData(name) : {};
  el('characterEditorIcon').value = card.icon || '👤';
  el('characterEditorCardCodename').value = card.codename === '—' ? '' : (card.codename || '');
  el('characterEditorCardAge').value = card.age === '—' ? '' : (card.age || '');
  el('characterEditorCardOrigin').value = card.origin === '—' ? '' : (card.origin || '');
  el('characterEditorCardStatus').value = card.status === '—' ? '' : (card.status || '');

  setCreateDependentButtons(false);
  refreshPortraitRemoval(name);
  fillMediaSource(name);
  fillMediaFraming(name);
  fillOrganization(metaFor(name));

  var title = el('characterEditorTitle');
  if(title) title.textContent = '✏️ Editar personagem';
  var saveBtn = el('characterEditorSave');
  if(saveBtn) saveBtn.textContent = '💾 Salvar personagem';

  var deleteBtn = el('characterEditorDelete');
  if(deleteBtn) deleteBtn.hidden = false;

  preparePanel();
  await loadExistingSecrets(name);
}

function openCreate(prefill){
  if(el('characterEditorPanel').classList.contains('show')){confirmLeave(()=>{close();openCreate(prefill);});return;}
  var b = backend();
  if(!b || !b.isConfigured() || !b.isAuthenticated()){
    showToast('Entre como editor para criar personagens.','warning',5000);
    if(window.TerraOmegaApp.publishing) window.TerraOmegaApp.publishing.open();
    return;
  }

  prefill=prefill && typeof prefill === 'object' ? prefill : {};
  createImportContext=prefill.importSource === 'dc-fandom'
    ? {
        provider:'dc-fandom',
        wikiTitle:String(prefill.wikiTitle || '').trim(),
        addToGraph:prefill.addToGraph === true
      }
    : null;

  editorEpoch++;draftTrackers=null;
  createMode = true;
  currentName = '';
  privateLoaded = true;

  var nameField = el('characterEditorName');
  nameField.readOnly = false;
  nameField.value = String(prefill.name || '').trim();
  nameField.placeholder = 'Nome completo ou codinome';

  el('characterEditorEyebrow').value = String(prefill.eyebrow || '').trim();
  el('characterEditorIcon').value = String(prefill.icon || '👤').trim() || '👤';
  el('characterEditorCardCodename').value = String(prefill.codename || '').trim();
  el('characterEditorCardAge').value = '';
  el('characterEditorCardOrigin').value = '';
  el('characterEditorCardStatus').value = '';
  el('characterEditorSecrets').value = '';
  el('characterEditorSecrets').disabled = false;
  el('characterEditorSecrets').placeholder = 'Um segredo por linha';

  var sections=defaultSections();
  if(nameField.value){
    sections[0].content='<p><strong>Nome:</strong> '+escapeAttr(nameField.value)+'<br><strong>Codinome:</strong> <br><strong>Idade:</strong> <br><strong>Origem:</strong> <br><strong>Status:</strong> <br><strong>Local:</strong> </p>';
  }
  renderSections(sections);
  setCreateFieldsVisible(true);
  setCreateDependentButtons(true);
  refreshPortraitRemoval('');
  fillMediaSource('');
  fillMediaFraming('');
  fillOrganization({featured:false,nuclei:[],type:'npc',status:'active',visibility:'public'});

  var title = el('characterEditorTitle');
  if(title) title.textContent = createImportContext ? '＋ Importar personagem da DC' : '＋ Novo personagem';
  var saveBtn = el('characterEditorSave');
  if(saveBtn) saveBtn.textContent = createImportContext && createImportContext.addToGraph
    ? '＋ Criar card e preparar grafo'
    : '＋ Criar personagem';

  var deleteBtn = el('characterEditorDelete');
  if(deleteBtn) deleteBtn.hidden = true;

  setStatus(
    createImportContext
      ? 'Importado da DC Database apenas como ponto de partida. Revise nome, card e ficha; o conteúdo da wiki não será copiado automaticamente.'
      : 'Preencha a ficha. O retrato e o grafo poderão ser adicionados após o primeiro salvamento.',
    'ready'
  );
  preparePanel();

  setTimeout(function(){ if(nameField.value) nameField.select(); else nameField.focus(); },50);
}

function close(){
  editorEpoch++;draftTrackers=null;
  el('characterEditorSecrets').value='';el('characterEditorSecrets').disabled=true;
  resetPublicSheetPreview();
  el('characterEditorSections').replaceChildren();
  el('characterEditorPreviewPortrait').replaceChildren();
  el('characterEditorDraftStatus').textContent='';
  currentName = '';
  createMode = false;
  privateLoaded = false;
  createImportContext = null;

  var nameField = el('characterEditorName');
  if(nameField){
    nameField.readOnly = true;
    nameField.placeholder = '';
  }

  setCreateFieldsVisible(false);
  setCreateDependentButtons(false);
  refreshPortraitRemoval('');
  fillMediaSource('');
  fillMediaFraming('');

  var deleteBtn = el('characterEditorDelete');
  if(deleteBtn) deleteBtn.hidden = true;

  var panel = el('characterEditorPanel');
  if(panel) panel.classList.remove('show');
  document.body.style.overflow = '';
}

async function save(){
  if(mediaDirty()){editorTabs.select('portrait',false);setStatus('Salve ou descarte os ajustes de retrato antes de salvar a ficha.','warning');return;}
  return runEditorOperation(saveCharacter);
}

async function saveCharacter(){
  var b = backend();
  if(!b || !b.isAuthenticated()){
    close();
    showToast('Sua sessão de editor expirou.','warning');
    return;
  }

  var name = createMode ? el('characterEditorName').value.trim() : currentName;
  if(!name){
    setStatus('Informe o nome do personagem.','error');
    if(editorTabs)editorTabs.select('basic',false);
    el('characterEditorName').focus();
    return;
  }

  var sections = collectSections();
  if(!sections.length){
    if(editorTabs)editorTabs.select('sheet',false);
    setStatus('A ficha precisa ter ao menos uma seção.','error');
    return;
  }

  var organization=collectOrganization();
  if(usesAdvancedVisibility(organization,sections) && !(await supportsVisibilitySystem())){
    setStatus('Os novos níveis Público / Spoiler / Mestre estão em staging. O backend consolidado ainda não foi publicado na Vercel, então esta alteração foi bloqueada para evitar exposição acidental.','warning');
    showToast('Visibilidade avançada em staging: aguarde o próximo deploy consolidado antes de salvar este nível.','warning',6500);
    return;
  }

  var button = el('characterEditorSave');
  var wasCreating = createMode;
  var importContext = wasCreating && createImportContext ? {...createImportContext} : null;
  button.disabled = true;
  button.textContent = wasCreating ? 'Criando…' : 'Salvando…';
  setStatus(wasCreating ? 'Criando personagem no Terra Omega…' : 'Salvando personagem…','working');

  try {
    var payload = {
      name:name,
      create:wasCreating,
      eyebrow:el('characterEditorEyebrow').value.trim(),
      sections:sections,
      meta:organization
    };

    payload.card = {
      icon:el('characterEditorIcon').value.trim() || '👤',
      codename:el('characterEditorCardCodename').value.trim(),
      age:el('characterEditorCardAge').value.trim(),
      origin:el('characterEditorCardOrigin').value.trim(),
      status:el('characterEditorCardStatus').value.trim()
    };

    if(privateLoaded){
      payload.secrets = splitSecrets(el('characterEditorSecrets').value);
    }

    var result = await b.request('/api/character',{
      method:'POST',
      body:{character:payload}
    });

    var latestSha=result.sha;
    var portraitConfigured=false;

    if(wasCreating && importContext && importContext.wikiTitle){
      try{
        var mediaResult=await b.request('/api/media',{
          method:'POST',
          body:{
            action:'configure-source',
            character:name,
            provider:'dc-fandom',
            wikiTitle:importContext.wikiTitle
          }
        });
        latestSha=mediaResult.sha || latestSha;
        portraitConfigured=true;
      }catch(mediaError){
        console.warn('Terra Omega DC import portrait:',mediaError);
        showToast('O card foi criado, mas a fonte automática do retrato não pôde ser vinculada. Você pode escolhê-la depois no editor.','warning',6500);
      }
    }

    // A API separa dados públicos e Mestre no armazenamento. Para evitar que
    // uma resposta combinada seja aplicada sobre um overlay privado já ativo,
    // recarregamos primeiro a base pública canônica e depois o cofre.
    var runtime = window.TerraOmegaApp && window.TerraOmegaApp.runtimeData;
    var runtimeResult = null;

    if(runtime && runtime.refresh){
      runtimeResult = await runtime.refresh({
        force:true,
        bust:latestSha,
        silent:true
      });
    }

    var privateApi = window.TerraOmegaApp && window.TerraOmegaApp.privateContent;
    if(privateLoaded && privateApi && privateApi.reload){
      await privateApi.reload();
    }

    if(!runtimeResult){
      // O commit já foi salvo com segurança no backend. Evitamos reconstruir
      // localmente uma ficha parcialmente pública/privada porque isso poderia
      // duplicar overlays. A próxima atualização/reload buscará a versão canônica.
      showToast(
        'Ficha salva. A sincronização visual não terminou; recarregue a página para ver o estado mais recente.',
        'warning',
        6500
      );
    }

    taxonomy = (window.TerraOmegaData && window.TerraOmegaData.characterTaxonomy) || taxonomy;

    var filters = window.TerraOmegaApp && window.TerraOmegaApp.characterFilters;
    if(filters && filters.refreshTaxonomy) filters.refreshTaxonomy();

    var characters = window.TerraOmegaApp && window.TerraOmegaApp.characters;
    if(characters && characters.refresh) characters.refresh();

    close();

    if(wasCreating && importContext && importContext.addToGraph && window.TerraOmegaApp.graph && window.TerraOmegaApp.graph.importCharacter){
      await window.TerraOmegaApp.graph.importCharacter(name,{
        wikiTitle:importContext.wikiTitle,
        portraitConfigured:portraitConfigured
      });
    }else if(characters && characters.open){
      characters.open(name);
    }

    showToast(
      wasCreating
        ? (name + (importContext && importContext.addToGraph ? ' foi criado; revise a nova bolinha e salve o grafo.' : ' foi adicionado ao Terra Omega.'))
        : ('Ficha de ' + name + ' atualizada.'),
      'success',
      5200
    );

    var publishing = window.TerraOmegaApp && window.TerraOmegaApp.publishing;
    if(publishing && publishing.trackDeployment && result.status_url){
      publishing.trackDeployment(result.status_url);
    }
  } catch(error){
    console.error('Terra Omega character editor:',error);
    setStatus(error.message || (wasCreating ? 'Falha ao criar personagem.' : 'Falha ao atualizar personagem.'),'error');
    showToast(error.message || 'Falha ao salvar personagem.','error',6000);
  } finally {
    button.disabled = false;
    button.textContent = createMode ? '＋ Criar personagem' : '💾 Salvar personagem';
  }
}

function requestDelete(){
  if(editorBusy)return;
  if(createMode || !currentName) return;

  var name = currentName;
  showConfirm(
    'Apagar personagem',
    'Apagar "' + name + '"? A ficha, o card, os metadados, a associação de retrato e os segredos privados serão removidos. Referências históricas em sessões, textos e relações não serão reescritas automaticamente.',
    function(){ if(currentName===name)runEditorOperation(()=>performDelete(name)); },
    'Apagar personagem'
  );
}

async function performDelete(name){
  var b = backend();
  if(!b || !b.isAuthenticated()){
    close();
    showToast('Sua sessão de editor expirou.','warning');
    return;
  }

  var deleteBtn = el('characterEditorDelete');
  var saveBtn = el('characterEditorSave');

  if(deleteBtn){
    deleteBtn.disabled = true;
    deleteBtn.textContent = 'Apagando…';
  }
  if(saveBtn) saveBtn.disabled = true;

  document.body.style.overflow = 'hidden';
  setStatus('Apagando personagem do Terra Omega…','working');

  try {
    var result = await b.request('/api/character',{
      method:'DELETE',
      body:{character:{name:name}}
    });

    var deletedName = result.deleted || name;

    window.TerraOmegaData = window.TerraOmegaData || {};
    window.TerraOmegaData.characterOverrides = window.TerraOmegaData.characterOverrides || {};
    window.TerraOmegaData.characterTaxonomy = window.TerraOmegaData.characterTaxonomy || {characters:{}};
    window.TerraOmegaData.characterTaxonomy.characters = window.TerraOmegaData.characterTaxonomy.characters || {};
    window.TerraOmegaData.characterMedia = window.TerraOmegaData.characterMedia || {};

    if(result.mode === 'tombstone'){
      window.TerraOmegaData.characterOverrides[deletedName] = {deleted:true};
    } else {
      delete window.TerraOmegaData.characterOverrides[deletedName];
    }

    delete window.TerraOmegaData.characterTaxonomy.characters[deletedName];
    delete window.TerraOmegaData.characterMedia[deletedName];
    taxonomy = window.TerraOmegaData.characterTaxonomy;

    var privateApi = window.TerraOmegaApp && window.TerraOmegaApp.privateContent;
    if(privateApi && privateApi.removeCharacter) privateApi.removeCharacter(deletedName);

    var favorites = window.TerraOmegaApp && window.TerraOmegaApp.favorites;
    if(favorites && favorites.remove) favorites.remove(deletedName);

    var characters = window.TerraOmegaApp && window.TerraOmegaApp.characters;
    close();
    if(characters && characters.close) characters.close();

    var filters = window.TerraOmegaApp && window.TerraOmegaApp.characterFilters;
    if(filters && filters.refreshTaxonomy) filters.refreshTaxonomy();
    if(characters && characters.refresh) characters.refresh();

    showToast(deletedName + ' foi apagado do Terra Omega.','success',5000);

    var runtime = window.TerraOmegaApp && window.TerraOmegaApp.runtimeData;
    if(runtime && runtime.refresh) runtime.refresh({force:true,bust:result.sha,silent:true});

    var publishing = window.TerraOmegaApp && window.TerraOmegaApp.publishing;
    if(publishing && publishing.trackDeployment && result.status_url){
      publishing.trackDeployment(result.status_url);
    }
  } catch(error){
    console.error('Terra Omega character delete:',error);
    setStatus(error.message || 'Falha ao apagar personagem.','error');
    showToast(error.message || 'Falha ao apagar personagem.','error',6000);
    document.body.style.overflow = 'hidden';
  } finally {
    if(deleteBtn){
      deleteBtn.disabled = false;
      deleteBtn.textContent = '🗑️ Apagar personagem';
    }
    if(saveBtn) saveBtn.disabled = false;
  }
}

function openPortrait(){
  if(createMode){
    showToast('Salve o personagem antes de adicionar o retrato.','info',4000);
    return;
  }
  if(currentName && window.TerraOmegaApp.mediaManager){
    window.TerraOmegaApp.mediaManager.choose(currentName);
  }
}

function removePortrait(){
  if(createMode || !currentName) return;
  if(window.TerraOmegaApp.mediaManager && window.TerraOmegaApp.mediaManager.requestRemove){
    window.TerraOmegaApp.mediaManager.requestRemove(currentName);
  }
}

function manageRelations(){
  if(createMode||!currentName)return;
  var name=currentName;
  confirmLeave(async function(){
    if(!backend()?.isAuthenticated())return;
    close();
    var graph=window.TerraOmegaApp.graph;
    if(graph&&graph.openCharacterRelations)await graph.openCharacterRelations(name);
  });
}
function openGraph(){confirmLeave(openGraphInternal);}
async function openGraphInternal(){
  if(createMode){
    showToast('Salve o personagem antes de adicioná-lo ao grafo.','info',4000);
    return;
  }

  var name=currentName;
  close();
  var graph=window.TerraOmegaApp.graph;
  if(!graph) return;

  if(graph.focusCharacter && graph.focusCharacter(name)){
    showToast('Personagem localizado no grafo. Use “Conectar” no painel lateral para criar um vínculo.','info',4800);
    return;
  }

  if(graph.importCharacter){
    showToast(name+' ainda não estava no grafo. Preparei uma nova bolinha para você posicionar e salvar.','info',5200);
    await graph.importCharacter(name,{});
    return;
  }

  if(graph.openEditor) graph.openEditor('layout','');
}

function setup(){
  var panel = el('characterEditorPanel');
  var sections = el('characterEditorSections');

  if(el('addCharacterBtn')) el('addCharacterBtn').addEventListener('click',openCreate);
  if(el('characterEditorClose')) el('characterEditorClose').addEventListener('click',requestClose);
  if(el('characterEditorCancel')) el('characterEditorCancel').addEventListener('click',requestClose);
  if(el('characterEditorSave')) el('characterEditorSave').addEventListener('click',save);
  if(el('characterEditorDelete')) el('characterEditorDelete').addEventListener('click',requestDelete);
  if(el('characterEditorAddSection')) el('characterEditorAddSection').addEventListener('click',addSection);
  if(el('characterEditorPortraitBtn')) el('characterEditorPortraitBtn').addEventListener('click',openPortrait);
  if(el('characterEditorRemovePortraitBtn')) el('characterEditorRemovePortraitBtn').addEventListener('click',removePortrait);
  if(el('characterEditorGraphBtn')) el('characterEditorGraphBtn').addEventListener('click',openGraph);
  el('characterEditorManageRelations').addEventListener('click',manageRelations);
  editorTabs=window.TerraOmegaApp.adminFoundation.createTabs(panel,'basic');
  window.TerraOmegaApp.adminFoundation.bindTabScroll(panel,'.ew-character-body');
  window.TerraOmegaApp.adminFoundation.bindCentralReturn(panel,confirmLeave,close);
  el('characterEditorMediaDiscardBtn').addEventListener('click',discardMediaDrafts);
  el('characterEditorPublicPreviewBtn').addEventListener('click',function(){var root=el('characterEditorPublicPreview');root.hidden=!root.hidden;this.setAttribute('aria-expanded',String(!root.hidden));if(root.hidden)root.replaceChildren();else renderPublicSheetPreview();});
  panel.addEventListener('input',function(){refreshCardPreview();refreshDraftIndicator();renderPublicSheetPreview();});
  panel.addEventListener('change',function(){refreshCardPreview();refreshDraftIndicator();renderPublicSheetPreview();});
  if(el('characterEditorMediaProvider')) el('characterEditorMediaProvider').addEventListener('change',syncMediaSourceFields);
  if(el('characterEditorMediaBrowseBtn')) el('characterEditorMediaBrowseBtn').addEventListener('click',function(){
    if(currentName) window.TerraOmegaApp.adminLoader?.runTool('portraitBrowser','open',currentName);
  });
  if(el('characterEditorMediaSaveBtn')) el('characterEditorMediaSaveBtn').addEventListener('click',saveMediaSource);
  if(el('characterEditorMediaRefreshBtn')) el('characterEditorMediaRefreshBtn').addEventListener('click',refreshAutomaticPortrait);
  if(el('characterEditorFramingContext')) el('characterEditorFramingContext').addEventListener('change',syncFramingControls);
  if(el('characterEditorFramingFit')) el('characterEditorFramingFit').addEventListener('change',updateFramingDraftFromControls);
  ['characterEditorFramingZoom','characterEditorFramingX','characterEditorFramingY'].forEach(function(id){
    if(el(id)) el(id).addEventListener('input',updateFramingDraftFromControls);
  });
  if(el('characterEditorFramingResetBtn')) el('characterEditorFramingResetBtn').addEventListener('click',resetCurrentFraming);
  if(el('characterEditorFramingSaveBtn')) el('characterEditorFramingSaveBtn').addEventListener('click',saveMediaFraming);

  if(sections){
    sections.addEventListener('click',function(event){
      var btn=event.target.closest('.character-section-remove,[data-ew-section-action]');
      if(!btn||editorBusy)return;
      var row=btn.closest('[data-character-section]');
      if(!row)return;
      var action=btn.dataset.ewSectionAction;
      if(action==='toggle'){
        var content=row.querySelector('.character-section-content');
        content.hidden=!content.hidden;btn.setAttribute('aria-expanded',String(!content.hidden));btn.textContent=content.hidden?'▸':'▾';btn.setAttribute('aria-label',content.hidden?'Expandir seção':'Recolher seção');
      }else if(action==='up'&&row.previousElementSibling){sections.insertBefore(row,row.previousElementSibling);}
      else if(action==='down'&&row.nextElementSibling){sections.insertBefore(row.nextElementSibling,row);}
      else if(action==='duplicate'){
        row.insertAdjacentHTML('afterend',sectionHtml({title:row.querySelector('.character-section-title').value,content:row.querySelector('.character-section-content').innerHTML,visibility:row.querySelector('.character-section-visibility').value},0));
      }else if(btn.classList.contains('character-section-remove'))row.remove();
      Array.from(sections.children).forEach((item,index)=>{item.dataset.characterSection=String(index);});
      refreshDraftIndicator();renderPublicSheetPreview();
    });
  }

  if(panel){
    panel.addEventListener('click',function(event){
      if(event.target === panel) requestClose();
    });
  }

  document.addEventListener('terra-omega:auth-changed',function(){
    visibilityCapability=null;
    portraitFramingCapability=null;
    refreshCreateButton();
    refreshFramingAccess();
    var b = backend();
    if(!b || !b.isAuthenticated()) close();
  });

  document.addEventListener('terra-omega:runtime-data-loaded',function(){
    taxonomy = (window.TerraOmegaData && window.TerraOmegaData.characterTaxonomy) || taxonomy;
    if(currentName){
      refreshPortraitRemoval(currentName);
      refreshMediaDrafts();
    }
  });

  document.addEventListener('terra-omega:character-media-changed',function(event){
    var changed = event.detail && event.detail.character;
    if(currentName && changed === currentName){
      refreshPortraitRemoval(currentName);
      refreshMediaDrafts();
    }
  });

  refreshCreateButton();
}

setup();

window.TerraOmegaApp.characterEditor = {
  open:open,
  openCreate:openCreate,
  close:close,
  save:save,
  deleteCharacter:requestDelete,
  importFromDc:function(options){
    options=options || {};
    openCreate({
      importSource:'dc-fandom',
      wikiTitle:options.wikiTitle || '',
      name:options.name || '',
      codename:options.codename || '',
      eyebrow:options.eyebrow || 'Referência · DC Database',
      icon:'👤',
      addToGraph:options.addToGraph === true
    });
  }
};

})();