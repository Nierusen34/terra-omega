(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};
var core = window.TerraOmegaCore;
if(!core) throw new Error('Terra Omega: núcleo não carregado antes de js/admin-panel.js');

var showToast = core.showToast;
var showConfirm = core.showConfirm;
var escapeHtml = core.escapeHtml;

function el(id){ return document.getElementById(id); }
function backend(){ return window.TerraOmegaApp && window.TerraOmegaApp.backend; }

function isAuthenticated(){
  var b = backend();
  return !!(b && b.isConfigured && b.isConfigured() && b.isAuthenticated && b.isAuthenticated());
}

function setLoginStatus(message,state){
  var node = el('adminLoginStatus');
  if(!node) return;
  node.textContent = message || '';
  node.setAttribute('data-state',state || 'idle');
}

function pendingCount(){
  var editor = window.TerraOmegaApp && window.TerraOmegaApp.editor;
  if(!editor || !editor.getPendingChanges) return 0;
  return Object.keys(editor.getPendingChanges() || {}).length;
}

function characterCount(){
  var characters = window.TerraOmegaApp && window.TerraOmegaApp.characters;
  return characters && characters.names ? characters.names().length : 0;
}

function sessionCount(){
  var sessions = window.TerraOmegaApp && window.TerraOmegaApp.sessions;
  return sessions && sessions.count ? sessions.count() : 0;
}

function privateCount(){
  var privateContent = window.TerraOmegaApp && window.TerraOmegaApp.privateContent;
  if(!privateContent || !privateContent.isLoaded || !privateContent.isLoaded()) return null;
  if(!privateContent.getPrivateCharacterNames) return null;
  return privateContent.getPrivateCharacterNames().length;
}

var dashboardHealth = null;
var dashboardOverview = null;
var dashboardBusy = false;

function shortSha(value){
  return String(value || '').slice(0,7) || '—';
}

function formatDashboardDate(value){
  if(!value) return 'data indisponível';
  try {
    return new Intl.DateTimeFormat('pt-BR',{
      dateStyle:'short',
      timeStyle:'short'
    }).format(new Date(value));
  } catch(error){
    return String(value);
  }
}

function setDashboardCard(id,state,title,note){
  var card = el(id);
  if(card) card.setAttribute('data-state',state || 'unknown');
  var stateNode = card && card.querySelector('strong');
  var noteNode = card && card.querySelector('small');
  if(stateNode) stateNode.textContent = title || '—';
  if(noteNode) noteNode.textContent = note || '';
}

function renderSmartPublish(){
  var overview=dashboardOverview;
  var state=el('adminSmartPublishState');
  var scope=overview?.publication_scope;
  var head=overview?.head_sha;
  var runtimeSha=window.TerraOmegaApp?.runtimeData?.getSha?.();
  var validSha=value=>/^[a-f0-9]{40}$/i.test(value||'');
  var supported=dashboardHealth?.deployment_strategy==='github-actions-deploy-hook' &&
    ['synced','dynamic','checkpoint','unknown'].includes(scope);
  if(state){
    state.textContent=dashboardBusy?'Verificando…':supported?'Ativo':'Não confirmado';
    state.setAttribute('data-state',!dashboardBusy&&supported?'ok':'unknown');
  }
  var loaded=validSha(runtimeSha)&&validSha(head);
  var equal=loaded&&runtimeSha===head;
  setDashboardCard('adminEditorialCard',equal?'ok':loaded?'warning':'unknown',
    equal?'Revisão carregada':loaded?'Revalidação pendente':'Não confirmada',
    (validSha(runtimeSha)?'Leitor '+shortSha(runtimeSha)+' · ':'')+
    (validSha(head)?'GitHub '+shortSha(head)+'. ':'')+
    (equal?'Dados públicos dinâmicos na revisão atual.':loaded?'Atualize a Central para revalidar.':'Aguardando confirmação dos dados públicos.'));
  var scopeCopy={
    synced:['ok','Sem alterações pendentes','GitHub e checkpoint estrutural coincidem.'],
    dynamic:['neutral','Dados dinâmicos salvos','Dados compatíveis são lidos pela API. Confira a versão pública; a atualização do site também sincroniza a versão offline.'],
    checkpoint:['warning','Checkpoint recomendado','Há arquivos fora do conjunto de dados dinâmicos; publique para atualizar a versão estrutural.'],
    unknown:['warning','Revisão necessária','Não foi possível classificar a diferença com segurança. Consulte Histórico e Produção.']
  };
  var copy=scopeCopy[scope]||['unknown','Não confirmada','Atualize a Central para classificar as alterações.'];
  setDashboardCard('adminSmartScopeCard',copy[0],copy[1],copy[2]);
}
function renderCheckpointAction(){
  var history=window.TerraOmegaApp && window.TerraOmegaApp.historyManager;
  var pending=history && history.isCheckpointPending && history.isCheckpointPending();
  var canResume=history?.canResumeCheckpoint?.();
  var operation=history?.getCheckpointStatus?.();
  var state=dashboardOverview && dashboardOverview.sync && dashboardOverview.sync.state;
  var loader=window.TerraOmegaApp?.adminLoader;
  var ready=isAuthenticated() && (!loader||loader.isCoreLoaded()) && !dashboardBusy && state==='development' && !pending;
  document.querySelectorAll('#adminPanel [data-admin-action="checkpoint"]').forEach(function(button){
    button.disabled=!(ready || canResume);
    button.textContent=pending?(canResume?'Retomar acompanhamento':'Publicando…'):state==='synced'?'✓ Site atualizado':'Atualizar site publicado';
  });
  var status=el('adminCheckpointStatus');
  if(status){
    var scope=dashboardOverview?.publication_scope;
    var detail=pending?(operation?.text||'Publicação em andamento.'):dashboardBusy?'Verificando versão do site…':state==='synced'?'Site atualizado.':state==='development'?(scope==='dynamic'?'Dados salvos: conteúdo dinâmico pode aparecer sem nova publicação. Atualize o site se precisar sincronizar a versão offline.':'Há alterações salvas que precisam de atualização do site.'):state==='diverged'?'Versões divergentes. Consulte o histórico.':'Não foi possível verificar a versão. Atualize a Central.';
    if(!pending && !dashboardBusy && ['error','warning'].includes(operation?.state))detail=operation.text;
    status.textContent=detail;
    status.setAttribute('data-state',pending?(operation?.state||'working'):dashboardBusy?'working':!dashboardBusy&&['error','warning'].includes(operation?.state)?operation.state:state==='synced'?'success':state==='development'?'warning':'idle');
  }
}
function migrationState(){
  const pc=window.TerraOmegaApp?.privateContent;
  const data=window.TerraOmegaData||{};
  const names=new Set(pc?.getPrivateCharacterNames?.()||[]);
  const profiles=Object.entries(data.characterTaxonomy?.characters||{}).filter(([name,meta])=>
    ["master","private"].includes(meta?.visibility)&&!names.has(name)&&data.characterOverrides?.[name]&&!data.characterOverrides[name].deleted).length;
  const staticBlocks=document.querySelectorAll('[data-visibility="restricted"]:not([data-private-rendered])').length;
  return {staticBlocks,profiles,profilesChecked:!!pc?.isLoaded?.()};
}
function renderMigrationActions(){
  const section=el("visibilityLegacyMigrations"),stat=el("visibilityMigrateStatic"),profiles=el("visibilityMigrateProfiles"),note=el("visibilityMigrationNote");
  const m=migrationState(),auth=isAuthenticated();
  const showStatic=auth&&m.staticBlocks>0,showProfiles=auth&&m.profilesChecked&&m.profiles>0;
  if(section)section.hidden=!showStatic&&!showProfiles;
  if(stat){stat.hidden=!showStatic;stat.disabled=!showStatic;}
  if(profiles){profiles.hidden=!showProfiles;profiles.disabled=!showProfiles;}
  if(note)note.textContent=[showStatic?m.staticBlocks+" bloco(s) restrito(s) ainda no conteúdo público.":"",showProfiles?m.profiles+" ficha(s) aguardando migração.":""].filter(Boolean).join(" ");
}
function renderDashboard(){
  renderCheckpointAction();
  renderSmartPublish();
  var status = el('adminDashboardStatus');
  if(!status) return;

  var health = dashboardHealth;
  var overview = dashboardOverview;
  var alerts = [];
  var pending = pendingCount();
  var migration=migrationState();

  if(!health && !overview){
    status.textContent = dashboardBusy ? 'Verificando continuidade do projeto…' : 'Dados de continuidade ainda não carregados.';
    status.setAttribute('data-state',dashboardBusy ? 'working' : 'idle');
    return;
  }

  if(health){
    var systemOk = health.ok === true && health.editor_auth === true && health.github_write === true;
    setDashboardCard(
      'adminContinuityCard',
      systemOk ? 'ok' : 'warning',
      systemOk ? 'Operacional' : 'Revisar',
      systemOk
        ? 'Backend autenticado e escrita no GitHub disponíveis.'
        : 'Uma ou mais capacidades essenciais do backend precisam de atenção.'
    );

    var privacyOk = health.master_content === 'ready' &&
      health.private_character_encryption === 'aes-256-gcm' &&
      health.secure_master_sections === true &&
      health.secure_master_relations === true;

    setDashboardCard(
      'adminPrivacyCard',
      privacyOk && !migration.staticBlocks && !migration.profiles && migration.profilesChecked ? 'ok' : 'warning',
      !privacyOk ? 'Revisar' : migration.staticBlocks || migration.profiles ? 'Migração pendente' : !migration.profilesChecked ? 'Verificando' : 'Protegido',
      privacyOk
        ? 'Cofre AES-256-GCM disponível. Migrações legadas verificadas separadamente.'
        : 'O armazenamento Mestre ou a criptografia não estão completamente prontos.'
    );

    if(migration.staticBlocks)alerts.push({level:"warning",text:migration.staticBlocks+" blocos restritos ainda no conteúdo público. Revise Visibilidade e acesso para protegê-los."});
    if(migration.profilesChecked&&migration.profiles)alerts.push({level:"warning",text:migration.profiles+" fichas privadas aguardando migração. Consulte Visibilidade e acesso."});
    if(health.editor_auth !== true) alerts.push({level:'critical',text:'Autenticação do editor não está pronta no backend.'});
    if(health.github_write !== true) alerts.push({level:'critical',text:'Backend sem permissão de escrita no GitHub.'});
    if(health.master_content !== 'ready') alerts.push({level:'critical',text:'Conteúdo Mestre não está marcado como pronto.'});
    if(health.private_character_encryption !== 'aes-256-gcm') alerts.push({level:'critical',text:'Criptografia privada não está em AES-256-GCM.'});
    if(health.production_update_from_site !== true) alerts.push({level:'warning',text:'Publicação de produção pelo editor do Universo Oblívio não foi confirmada.'});
  }else{
    setDashboardCard('adminContinuityCard','warning','Indisponível','Não foi possível consultar /api/health.');
    setDashboardCard('adminPrivacyCard','warning','Indeterminado','Privacidade não pôde ser validada agora.');
    alerts.push({level:'warning',text:'A verificação de saúde do backend falhou.'});
  }

  if(overview){
    var sync = overview.sync || {};
    var syncState = String(sync.state || 'unknown');
    var ahead = Number(sync.ahead_by || 0);

    if(syncState === 'synced'){
      setDashboardCard('adminProductionCard','ok','Sincronizada','Produção '+shortSha(overview.production_sha)+' · main no mesmo checkpoint.');
    }else if(syncState === 'development'){
      setDashboardCard(
        'adminProductionCard',
        'warning',
        ahead + ' commit' + (ahead === 1 ? '' : 's') + ' à frente',
        'Produção '+shortSha(overview.production_sha)+' · main '+shortSha(overview.head_sha)+'.'
      );
      alerts.push({
        level:'info',
        text:overview.publication_scope==='dynamic'?'Alterações em dados dinâmicos desde o checkpoint. A versão estática ainda não foi sincronizada.':ahead + ' commit' + (ahead === 1 ? '' : 's') + ' no main desde o checkpoint de produção.'
      });
    }else if(syncState === 'diverged'){
      setDashboardCard('adminProductionCard','critical','Divergente','Main e produção não estão na mesma linha direta de histórico.');
      alerts.push({level:'critical',text:'GitHub main e produção estão divergentes.'});
    }else{
      setDashboardCard('adminProductionCard','warning','Indeterminada','O SHA de produção não pôde ser comparado com o main.');
      alerts.push({level:'warning',text:'Estado de sincronização da produção está indeterminado.'});
    }

    if(overview.auto_deploy_paused === false){
      alerts.push({level:'warning',text:'Deploy automático do Git está habilitado; o fluxo seguro prevê publicação por checkpoint.'});
    }

    var history = Array.isArray(overview.history) ? overview.history : [];
    var checkpoint = history.find(function(row){ return row && row.is_checkpoint; });
    if(checkpoint){
      setDashboardCard(
        'adminCheckpointCard',
        checkpoint.is_production ? 'ok' : 'neutral',
        shortSha(checkpoint.sha),
        (checkpoint.is_production ? 'Em produção · ' : '') + formatDashboardDate(checkpoint.date)
      );
    }else{
      setDashboardCard('adminCheckpointCard','neutral','Nenhum','Nenhum checkpoint recente apareceu no histórico carregado.');
    }

    var recent = el('adminRecentChanges');
    if(recent){
      if(!history.length){
        recent.innerHTML = '<div class="admin-recent-empty">Nenhum commit recente carregado.</div>';
      }else{
        recent.innerHTML = history.slice(0,3).map(function(row){
          var badges = '';
          if(row.is_head) badges += '<span>MAIN</span>';
          if(row.is_production) badges += '<span>PRODUÇÃO</span>';
          if(row.is_checkpoint) badges += '<span>CHECKPOINT</span>';
          return '<article class="admin-recent-row">' +
            '<div class="admin-recent-top"><code>' + escapeHtml(shortSha(row.sha)) + '</code><div>' + badges + '</div></div>' +
            '<strong>' + escapeHtml(row.message || 'Commit sem mensagem') + '</strong>' +
            '<small>' + escapeHtml(formatDashboardDate(row.date)) + (row.author ? ' · ' + escapeHtml(row.author) : '') + '</small>' +
          '</article>';
        }).join('');
      }
    }
  }else{
    setDashboardCard('adminProductionCard','warning','Indisponível','Não foi possível carregar o estado de produção.');
    setDashboardCard('adminCheckpointCard','neutral','—','Histórico de checkpoints indisponível.');
    alerts.push({level:'warning',text:'Histórico Git e estado de produção não puderam ser carregados.'});
  }

  if(pending > 0){
    alerts.unshift({
      level:'warning',
      text:pending + (pending === 1 ? ' alteração local pendente de publicação.' : ' alterações locais pendentes de publicação.')
    });
  }

  var alertsRoot = el('adminDashboardAlerts');
  var alertsBlock=el('adminAlertsBlock');
  if(alertsBlock)alertsBlock.hidden=!alerts.length;
  if(alertsRoot){
    if(!alerts.length){
      alertsRoot.replaceChildren();
    }else{
      alertsRoot.innerHTML = alerts.map(function(item){
        return '<li class="' + escapeHtml(item.level || 'neutral') + '">' + escapeHtml(item.text || '') + '</li>';
      }).join('');
    }
  }

  status.textContent = 'Continuidade verificada · ' + new Intl.DateTimeFormat('pt-BR',{
    hour:'2-digit',
    minute:'2-digit'
  }).format(new Date());
  status.setAttribute('data-state','success');
}

async function loadDashboard(){
  if(dashboardBusy || !isAuthenticated()) return;

  var b = backend();
  if(!b || !b.isConfigured || !b.isConfigured()) return;

  dashboardBusy = true;
  var refreshButton = el('adminDashboardRefresh');
  if(refreshButton) refreshButton.disabled = true;
  renderDashboard();

  try {
    var results = await Promise.all([
      b.health().then(function(value){ return {value:value}; }).catch(function(error){ return {error:error}; }),
      b.request('/api/publish?limit=8',{method:'GET'}).then(function(value){ return {value:value}; }).catch(function(error){ return {error:error}; })
    ]);

    dashboardHealth = results[0].value || null;
    dashboardOverview = results[1].value || null;

    if(results[0].error) console.warn('Terra Omega dashboard health:',results[0].error);
    if(results[1].error) console.warn('Terra Omega dashboard history:',results[1].error);
  } finally {
    dashboardBusy = false;
    if(refreshButton) refreshButton.disabled = false;
    renderDashboard();
  }
}

function refresh(){
  var authenticated = isAuthenticated();
  var loggedOut = el('adminLoggedOut');
  var loggedIn = el('adminLoggedIn');

  if(loggedOut) loggedOut.hidden = authenticated;
  if(loggedIn) loggedIn.hidden = !authenticated;

  var backendStatus = el('adminBackendStatus');
  if(backendStatus){
    var b = backend();
    backendStatus.textContent = b && b.isConfigured && b.isConfigured()
      ? (authenticated ? 'Conectado' : 'Pronto')
      : 'Indisponível';
  }

  var pending = pendingCount();
  var pendingNode = el('adminPendingCount');
  if(pendingNode) pendingNode.textContent = String(pending);

  var charactersNode = el('adminCharacterCount');
  if(charactersNode) charactersNode.textContent = String(characterCount());

  var sessionsNode = el('adminSessionCount');
  if(sessionsNode) sessionsNode.textContent = String(sessionCount());

  var privateNode = el('adminPrivateCount');
  if(privateNode){
    var privateTotal = privateCount();
    privateNode.textContent = privateTotal === null ? '—' : String(privateTotal);
  }

  var hint = el('adminPublishHint');
  if(hint){
    hint.textContent = pending
      ? pending + (pending === 1 ? ' alteração pendente para publicar.' : ' alterações pendentes para publicar.')
      : 'Nenhuma alteração de texto pendente.';
    var textAction=el('adminTextPending');
    if(textAction) textAction.hidden=!authenticated||!pending;
  }

  var editAction = document.querySelector('[data-admin-action="edit"] strong');
  var editor = window.TerraOmegaApp && window.TerraOmegaApp.editor;
  if(editAction && editor && editor.isEditing){
    editAction.textContent = editor.isEditing() ? 'Encerrar edição' : 'Editar textos do dossiê';
  }

  var bulk=el('characterBulkEditBtn');
  if(bulk)bulk.hidden=!authenticated;
  renderMigrationActions();
  renderDashboard();
}

function open(){
  var panel = el('adminPanel');
  if(panel) panel.classList.add('show');
  document.body.style.overflow = 'hidden';
  setLoginStatus('','idle');
  var card=panel && panel.querySelector('.admin-card');
  if(card)card.scrollTop=0;
  refresh();

  if(isAuthenticated()){loadDashboard();window.TerraOmegaApp?.historyManager?.resumeCheckpoint?.();}

  if(!isAuthenticated()){
    setTimeout(function(){
      var input = el('adminPassword');
      if(input) input.focus();
    },50);
  }
}

function close(){
  var panel = el('adminPanel');
  if(panel) panel.classList.remove('show');
  document.body.style.overflow = '';
}

async function login(){
  var b = backend();
  var input = el('adminPassword');
  var button = el('adminLoginBtn');

  if(!b || !b.isConfigured()){
    setLoginStatus('Backend de administração indisponível.','error');
    return;
  }

  var password = input ? input.value : '';
  if(!password){
    setLoginStatus('Informe a senha do editor.','warning');
    if(input) input.focus();
    return;
  }

  if(button) button.disabled = true;
  setLoginStatus('Entrando…','working');

  try {
    await b.login(password);
    if(input) input.value = '';
    var loader=window.TerraOmegaApp?.adminLoader;
    if(loader){setLoginStatus('Carregando ferramentas…','working');await loader.loadCore();}
    if(!isAuthenticated())return;
    setLoginStatus('','idle');
    refresh();
    loadDashboard();
    showToast('Editor autenticado.','success',3500);
  } catch(error){
    console.error('Terra Omega admin login:',error);
    setLoginStatus(error.message || 'Falha ao entrar.','error');
  } finally {
    if(button) button.disabled = false;
  }
}

function logout(){
  var b = backend();
  if(b && b.logout) b.logout();
  dashboardHealth = null;
  dashboardOverview = null;
  refresh();
  showToast('Sessão de editor encerrada.','info',3200);
}

async function requireEditorAction(action,fn){
  if(!isAuthenticated()){
    showToast('Entre como editor para usar esta ferramenta.','warning',4500);refresh();return;
  }
  try{
    var loader=window.TerraOmegaApp?.adminLoader;
    if(loader){
      await loader.loadCore();
      const tools={master:'masterWorkspace',visibility:'visibilityManager','media-library':'mediaLibrary','comic-manager':'comicManager',organizations:'organizationEditor',taxonomy:'taxonomyManager','bulk-edit':'bulkEditor','backup-export':'backupExport',integrity:'integrityChecker'};
      if(Object.hasOwn(tools,action))await loader.loadTool(tools[action]);
    }
    if(!isAuthenticated())return;
    await fn();
  }catch(error){showToast(error.message||'Não foi possível abrir a ferramenta.','error',5000);}
}

function openCharacters(){
  close();

  var tab = document.querySelector('.tab-btn[data-tab="tab-terraz"]');
  if(tab) tab.click();

  setTimeout(function(){
    var sub = document.querySelector('#tab-terraz .sidebar-item[data-sub="sub-tz-personagens"]');
    if(sub) sub.click();
    var target = document.getElementById('sub-tz-personagens');
    if(target) target.scrollIntoView({behavior:'smooth',block:'start'});
  },80);
}

function handleAction(action){
  var app = window.TerraOmegaApp || {};

  if(action === 'edit'){
    requireEditorAction(action,function(){
      if(app.editor && app.editor.toggle){
        app.editor.toggle();
        refresh();
        close();
      }
    });
    return;
  }

  if(action === 'draft'){
    requireEditorAction(action,function(){
      if(app.editor && app.editor.save) app.editor.save();
      refresh();
    });
    return;
  }

  if(action === 'checkpoint'){
    requireEditorAction(action,async function(){
      if(app.historyManager && app.historyManager.requestDirectCheckpoint){
        await app.historyManager.requestDirectCheckpoint(dashboardOverview);
      }
    });
    return;
  }

  if(action === 'publish'){
    requireEditorAction(action,function(){
      close();
      if(app.publishing && app.publishing.open) app.publishing.open();
    });
    return;
  }

  if(action === 'master'){
    requireEditorAction(action,function(){
      close();
      if(app.masterWorkspace && app.masterWorkspace.open) app.masterWorkspace.open();
    });
    return;
  }

  if(action === 'visibility'){
    requireEditorAction(action,async function(){
      close();
      if(app.privateContent && app.privateContent.load) await app.privateContent.load();
      if(app.sessions && app.sessions.reloadPrivate) await app.sessions.reloadPrivate();
      if(app.visibilityManager && app.visibilityManager.open) app.visibilityManager.open();
    });
    return;
  }

  if(action === 'media-library'){
    requireEditorAction(action,function(){
      close();
      if(app.mediaLibrary && app.mediaLibrary.open) app.mediaLibrary.open();
    });
    return;
  }

  if(action === 'comic-manager'){
    requireEditorAction(action,function(){
      close();
      if(app.comicManager && app.comicManager.open) app.comicManager.open();
    });
    return;
  }

  if(action === 'new-character'){
    requireEditorAction(action,function(){
      close();
      if(app.characterEditor && app.characterEditor.openCreate) app.characterEditor.openCreate();
    });
    return;
  }

  // Reuse canonical routes as collection managers until their dedicated editors are migrated.
  if(action === 'sessions' || action === 'timeline-list'){
    requireEditorAction(action,function(){
      if(!app.router || typeof app.router.go!=='function')throw Error('Navegação indisponível.');
      close();
      return app.router.go(action==='sessions'?'/universo/sessoes':'/universo/linha-do-tempo');
    });
    return;
  }

  if(action === 'new-session'){
    requireEditorAction(action,function(){
      close();
      if(app.sessionEditor && app.sessionEditor.open) app.sessionEditor.open('');
    });
    return;
  }

  if(action === 'organizations'){
    requireEditorAction(action,function(){
      close();
      if(app.organizationEditor && app.organizationEditor.openManager) app.organizationEditor.openManager();
    });
    return;
  }

  if(action === 'graph'){
    requireEditorAction(action,function(){
      close();
      if(app.graph && app.graph.openEditor) app.graph.openEditor();
    });
    return;
  }

  if(action === 'characters'){
    requireEditorAction(action,openCharacters);
    return;
  }

  if(action === 'taxonomy'){
    requireEditorAction(action,function(){
      close();
      if(app.taxonomyManager && app.taxonomyManager.open) app.taxonomyManager.open();
    });
    return;
  }

  if(action === 'bulk-edit'){
    requireEditorAction(action,async function(){
      close();
      if(app.privateContent && app.privateContent.load) await app.privateContent.load();
      if(app.bulkEditor && app.bulkEditor.open) app.bulkEditor.open();
    });
    return;
  }




  if(action === 'timeline'){
    requireEditorAction(action,function(){
      close();
      if(app.timelineEditor && app.timelineEditor.open) app.timelineEditor.open("");
    });
    return;
  }

  if(action === 'backup-export'){
    requireEditorAction(action,function(){
      close();
      if(app.backupExport && app.backupExport.open) app.backupExport.open();
    });
    return;
  }

  if(action === 'integrity'){
    requireEditorAction(action,function(){
      close();
      if(app.integrityChecker && app.integrityChecker.open) app.integrityChecker.open();
    });
    return;
  }

  if(action === 'history'){
    requireEditorAction(action,function(){
      close();
      if(app.historyManager && app.historyManager.open) app.historyManager.open();
    });
    return;
  }

  if(action === 'static-vault-migrate'){
    requireEditorAction(action,function(){
      if(!migrationState().staticBlocks)return;
      showConfirm("Migrar seis blocos restritos","Os blocos deixam de ser spoilers acessíveis aos jogadores e passam a exigir login e visão completa do Mestre. Texto e alterações publicados serão preservados no cofre. O histórico público antigo do GitHub não é apagado. Depois da publicação, recarregue o site.",async function(){
        try{const result=await backend().request("/api/master?action=migrate-static-blocks",{method:"POST",body:{confirm:true}});
          showToast(result.count+" blocos migrados. Confira a publicação do commit "+String(result.sha).slice(0,7)+".","success",7000);
        }catch(e){showToast(e.message||"Migração não realizada.","error",6500);}
      },"Migrar e publicar");
    });return;
  }
  if(action === 'privacy-migrate'){
    requireEditorAction(action,async function(){
      if(!migrationState().profilesChecked||!migrationState().profiles)return;
      var b = backend();

      try{
        var health = await b.health();
        if(!health || health.private_character_profiles !== true){
          showToast('A migração criptografada será ativada no próximo deploy consolidado do backend.','info',6000);
          return;
        }

        showConfirm(
          'Migrar personagens privados',
          'Mover agora todas as fichas marcadas “Somente editor” para o armazenamento criptografado? Elas deixarão de existir nos arquivos públicos e continuarão disponíveis após o login.',
          async function(){
            try{
              var result = await b.request('/api/character',{
                method:'POST',
                body:{action:'migrate-private-characters'}
              });

              var count = Array.isArray(result.migrated) ? result.migrated.length : 0;

              if(app.runtimeData && app.runtimeData.refresh){
                await app.runtimeData.refresh({force:true,bust:result.sha || Date.now(),silent:true});
              }
              if(app.privateContent && app.privateContent.reload){
                await app.privateContent.reload();
              }

              showToast(
                count
                  ? count + (count === 1 ? ' personagem migrado para o cofre criptografado.' : ' personagens migrados para o cofre criptografado.')
                  : 'Nenhum personagem aguardava migração.',
                'success',
                6000
              );
              refresh();
            }catch(error){
              console.error('Terra Omega privacy migration:',error);
              showToast(error.message || 'Não foi possível migrar as fichas privadas.','error',6500);
            }
          },
          'Migrar agora'
        );
      }catch(error){
        console.error('Terra Omega privacy capability:',error);
        showToast('Não foi possível verificar a capacidade de privacidade do backend.','warning',5500);
      }
    });
    return;
  }

  if(action === 'backup'){
    requireEditorAction(action,function(){
      if(app.editor && app.editor.exportEdits) app.editor.exportEdits();
    });
    return;
  }

  if(action === 'import'){
    requireEditorAction(action,function(){
      if(app.editor && app.editor.importEdits) app.editor.importEdits();
    });
    return;
  }

  if(action === 'reset'){
    requireEditorAction(action,function(){
      if(app.editor && app.editor.reset) app.editor.reset();
    });
  }
}

function setup(){
  var openBtn = el('adminPanelBtn');
  var closeBtn = el('adminCloseBtn');
  var panel = el('adminPanel');
  var loginBtn = el('adminLoginBtn');
  var logoutBtn = el('adminLogoutBtn');
  var dashboardRefresh = el('adminDashboardRefresh');
  var password = el('adminPassword');

  if(openBtn) openBtn.addEventListener('click',open);
  if(closeBtn) closeBtn.addEventListener('click',close);
  if(loginBtn) loginBtn.addEventListener('click',login);
  if(logoutBtn) logoutBtn.addEventListener('click',logout);
  if(dashboardRefresh) dashboardRefresh.addEventListener('click',function(){
    if(!isAuthenticated())return;
    window.TerraOmegaApp?.runtimeData?.refresh?.({silent:true});
    loadDashboard();
  });
  el('characterBulkEditBtn')?.addEventListener('click',function(){handleAction('bulk-edit');});
  el('visibilityMigrateStatic')?.addEventListener('click',function(){handleAction('static-vault-migrate');});
  el('visibilityMigrateProfiles')?.addEventListener('click',function(){handleAction('privacy-migrate');});

  if(password){
    password.addEventListener('keydown',function(event){
      if(event.key === 'Enter') login();
    });
  }

  if(panel){
    panel.addEventListener('click',function(event){
      if(event.target === panel){
        close();
        return;
      }

      var action = event.target.closest('[data-admin-action]');
      if(action){
        handleAction(action.getAttribute('data-admin-action'));
      }
    });
  }

  document.addEventListener('keydown',function(event){
    if(event.key === 'Escape' && panel && panel.classList.contains('show')){
      close();
    }
  });

  [
    'terra-omega:auth-changed',
    'terra-omega:admin-modules-loaded',
    'terra-omega:edits-changed',
    'terra-omega:runtime-data-loaded',
    'terra-omega:characters-rendered',
    'terra-omega:private-content-loaded',
    'terra-omega:private-content-cleared'
  ].forEach(function(name){
    document.addEventListener(name,refresh);
  });

  document.addEventListener('terra-omega:checkpoint-changed',renderCheckpointAction);
  document.addEventListener('terra-omega:checkpoint-finished',function(){if(isAuthenticated())loadDashboard();});
  document.addEventListener('DOMContentLoaded',refresh);
  refresh();
}

setup();

window.TerraOmegaApp.adminPanel = {
  open:open,
  close:close,
  refresh:refresh,
  loadDashboard:loadDashboard
};

})();