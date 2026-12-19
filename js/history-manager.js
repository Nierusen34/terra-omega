(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp || {};
var core=window.TerraOmegaCore;
if(!core) throw new Error('Terra Omega: núcleo não carregado antes de js/history-manager.js');

var escapeHtml=core.escapeHtml;
var escapeAttr=core.escapeAttr;
var showToast=core.showToast;
var showConfirm=core.showConfirm;

var overview=null;
var kindFilter='all';
var busy=false;
var TRACK_KEY='terraOmega_pending_checkpoint_v1';
var pendingCheckpoint=null,tracking=null;
function readPending(){
  try{
    var value=JSON.parse(sessionStorage.getItem(TRACK_KEY)||'null');
    return value && /^[a-f0-9]{40}$/i.test(value.sha) ? {sha:value.sha,startedAt:Number(value.startedAt)||Date.now()} : null;
  }catch(error){return null;}
}
function savePending(value){
  pendingCheckpoint=value;
  document.dispatchEvent(new CustomEvent('terra-omega:checkpoint-changed'));
  try{if(value)sessionStorage.setItem(TRACK_KEY,JSON.stringify(value));else sessionStorage.removeItem(TRACK_KEY);}catch(error){}
}
pendingCheckpoint=readPending();
function trackingCopy(){
  return pendingCheckpoint ? 'Checkpoint '+shortSha(pendingCheckpoint.sha)+' em acompanhamento. Você pode fechar este painel.' : '';
}
// Keep active monitoring responsive, back off during network failures or
// background tabs. No extra deployment POST is issued by this tracker.
function checkpointDelay(attempt,published,failures,hidden){
  if(failures>0) return Math.min(30000,5000*Math.pow(2,Math.min(failures-1,3)));
  if(hidden) return 15000;
  return published?3000:attempt<=6?3000:attempt<=18?5000:10000;
}
function pause(ms){return new Promise(function(resolve){setTimeout(resolve,ms);});}
async function checkpointRead(path){
  var controller=new AbortController();
  var timer=setTimeout(function(){controller.abort();},12000);
  try{return await backend().publicJson(path,{signal:controller.signal,cache:'no-store'});}
  finally{clearTimeout(timer);}
}

function el(id){ return document.getElementById(id); }
function app(){ return window.TerraOmegaApp || {}; }
function backend(){ return app().backend; }
function shortSha(value){ return String(value || '').slice(0,7) || '—'; }

function formatDate(value){
  if(!value) return 'Data indisponível';
  try{
    return new Intl.DateTimeFormat('pt-BR',{
      dateStyle:'short',
      timeStyle:'short'
    }).format(new Date(value));
  }catch(error){
    return String(value);
  }
}

function kindMeta(kind){
  var map={
    character:['👤','Personagem'],
    session:['📓','Sessão'],
    graph:['🔗','Relações'],
    content:['✎','Conteúdo'],
    security:['🔐','Segurança'],
    media:['🖼️','Mídia'],
    deploy:['🚀','Deploy'],
    restore:['↩️','Restauração'],
    quality:['🧪','Qualidade'],
    feature:['✨','Sistema'],
    fix:['🛠️','Correção'],
    system:['⚙️','Sistema']
  };
  return map[kind] || map.system;
}

function setOperation(text,state){
  var node=el('historyOperationStatus');
  if(!node) return;
  node.textContent=text || '';
  node.setAttribute('data-state',state || 'idle');
}

function setBusy(value){
  busy=!!value;
  document.dispatchEvent(new CustomEvent('terra-omega:checkpoint-changed'));
  var deploy=el('historyDeployBtn');
  var refresh=el('historyRefreshBtn');
  if(refresh) refresh.disabled=busy;
  if(deploy){
    deploy.disabled=busy || !!pendingCheckpoint || !overview || !overview.sync || overview.sync.state === 'synced';
  }
}

function syncCopy(state,ahead){
  if(state === 'synced') return {
    title:'✓ Sincronizado',
    note:'GitHub main e Vercel executam o mesmo checkpoint.'
  };
  if(state === 'development') return {
    title:'Em desenvolvimento',
    note:(ahead || 0)+' commit'+((ahead || 0) === 1 ? '' : 's')+' desde a produção.'
  };
  if(state === 'diverged') return {
    title:'Atenção',
    note:'Produção e main não estão na mesma linha direta de histórico.'
  };
  return {
    title:'Indeterminado',
    note:'Não foi possível comparar o SHA de produção com o main.'
  };
}

function renderOverview(){
  if(!overview) return;

  var head=el('historyHeadSha');
  var prod=el('historyProductionSha');
  if(head) head.textContent=shortSha(overview.head_sha);
  if(prod) prod.textContent=shortSha(overview.production_sha);

  if(el('historyHeadNote')) el('historyHeadNote').textContent='Estado mais recente do repositório';
  if(el('historyProductionNote')){
    el('historyProductionNote').textContent=overview.production_sha
      ? 'SHA atualmente servido em produção'
      : 'SHA de produção indisponível';
  }

  var sync=overview.sync || {};
  var copy=syncCopy(sync.state,Number(sync.ahead_by || 0));
  if(el('historySyncState')) el('historySyncState').textContent=copy.title;
  if(el('historySyncNote')) el('historySyncNote').textContent=copy.note;

  var card=el('historySyncCard');
  if(card) card.setAttribute('data-state',sync.state || 'unknown');

  var policy=el('historyDeployPolicy');
  if(policy){
    if(overview.auto_deploy_paused === true){
      policy.className='history-deploy-policy paused';
      policy.textContent='🛡️ Deploy automático pausado · publique pelo editor do Universo Oblívio ou pela integração Vercel autorizada. O checkpoint continua validando o SHA de produção.';
    }else if(overview.auto_deploy_paused === false){
      policy.className='history-deploy-policy warning';
      policy.textContent='⚠️ Deploy automático está habilitado no repositório.';
    }else{
      policy.className='history-deploy-policy';
      policy.textContent='Política de deploy não pôde ser confirmada.';
    }
  }

  var deploy=el('historyDeployBtn');
  if(deploy){
    var synced=sync.state === 'synced';
    deploy.disabled=busy || !!pendingCheckpoint || synced;
    deploy.textContent=pendingCheckpoint ? '⏳ Checkpoint em andamento' : synced
      ? '✓ Produção sincronizada'
      : '🚀 Publicar checkpoint';
  }
}

function filteredHistory(){
  var rows=overview && Array.isArray(overview.history) ? overview.history.slice() : [];
  var term=String(el('historySearch') ? el('historySearch').value : '')
    .trim().toLocaleLowerCase('pt-BR');

  return rows.filter(function(row){
    var kind=row.kind || 'system';
    var normalizedKind=['feature','fix','quality'].indexOf(kind) !== -1 ? 'system' : kind;
    if(kindFilter !== 'all' && normalizedKind !== kindFilter) return false;
    if(!term) return true;

    return [
      row.message,row.sha,row.short_sha,row.author,kindMeta(kind)[1]
    ].join(' ').toLocaleLowerCase('pt-BR').indexOf(term) !== -1;
  });
}

function renderHistory(){
  var root=el('historyList');
  if(!root || !overview) return;

  var rows=filteredHistory();
  if(el('historyLoadedCount')){
    var total=Array.isArray(overview.history) ? overview.history.length : 0;
    el('historyLoadedCount').textContent='Exibindo '+rows.length+' de '+total+' commits carregados';
  }

  if(!rows.length){
    root.innerHTML='<div class="history-empty"><strong>Nenhum commit neste filtro.</strong><span>Altere o tipo ou a busca.</span></div>';
    return;
  }

  root.innerHTML=rows.map(function(row){
    var meta=kindMeta(row.kind);
    var badges='';
    if(row.is_head) badges+='<span class="history-badge head">MAIN</span>';
    if(row.is_production) badges+='<span class="history-badge production">PRODUÇÃO</span>';
    if(row.is_checkpoint) badges+='<span class="history-badge checkpoint">CHECKPOINT</span>';

    var restoreBlocked=row.restore_allowed === false;
    var restoreDisabled=(row.is_head || restoreBlocked || !!pendingCheckpoint) ? ' disabled' : '';
    var restoreTitle=row.is_head
      ? 'Este já é o estado atual'
      : (restoreBlocked
        ? 'Checkpoint anterior à migração de privacidade real; restauração bloqueada'
        : 'Criar um novo commit restaurando somente o conteúdo deste ponto');

    if(restoreBlocked){
      badges+='<span class="history-badge unsafe">PRÉ-PRIVACIDADE</span>';
    }

    return '<article class="history-row" data-kind="'+escapeAttr(row.kind || 'system')+'">' +
      '<div class="history-row-icon">'+meta[0]+'</div>' +
      '<div class="history-row-main">' +
        '<div class="history-row-top"><span class="history-kind">'+escapeHtml(meta[1])+'</span>'+badges+'</div>' +
        '<strong>'+escapeHtml(row.message || 'Commit sem mensagem')+'</strong>' +
        '<div class="history-row-meta">' +
          '<code>'+escapeHtml(row.short_sha || shortSha(row.sha))+'</code>' +
          '<span>'+escapeHtml(formatDate(row.date))+'</span>' +
          (row.author ? '<span>'+escapeHtml(row.author)+'</span>' : '') +
        '</div>' +
      '</div>' +
      '<button type="button" class="history-restore-btn" data-history-restore="'+escapeAttr(row.sha || '')+'" title="'+escapeAttr(restoreTitle)+'"'+restoreDisabled+'>↩ Restaurar conteúdo</button>' +
    '</article>';
  }).join('');

  root.querySelectorAll('[data-history-restore]').forEach(function(button){
    button.addEventListener('click',function(){
      if(button.disabled) return;
      requestRestore(button.getAttribute('data-history-restore'));
    });
  });
}

function render(){
  renderOverview();
  renderHistory();
}

async function load(){
  var b=backend();
  if(!b || !b.isAuthenticated()){
    setOperation('Faça login como editor para abrir o histórico.','error');
    return null;
  }

  if(!pendingCheckpoint) setOperation('Carregando histórico e estado de produção…','working');
  try{
    overview=await b.request('/api/publish?limit=60',{method:'GET'});
    if(!pendingCheckpoint) setOperation('Histórico atualizado.','success');
    render();
    if(pendingCheckpoint) resumeCheckpoint();
    return overview;
  }catch(error){
    console.error('Terra Omega history:',error);
    if(error.status === 405 || error.status === 400){
      setOperation('A Central está em staging. O backend de histórico será ativado no próximo checkpoint consolidado da Vercel.','staging');
    }else{
      setOperation(error.message || 'Não foi possível carregar o histórico.','error');
    }
    return null;
  }
}

async function refreshRuntime(sha){
  var runtime=app().runtimeData;
  if(runtime && runtime.refresh){
    await runtime.refresh({force:true,bust:sha || Date.now(),silent:true});
  }

  var privateContent=app().privateContent;
  if(privateContent && privateContent.reload) await privateContent.reload();

  var sessions=app().sessions;
  if(sessions && sessions.reloadPrivate) await sessions.reloadPrivate();

  var comicReader=app().comicReader;
  if(comicReader && comicReader.reload){
    try{ await comicReader.reload(); }catch(error){ console.warn('Terra Omega comics refresh:',error); }
  }
}

function requestRestore(targetSha){
  if(!overview || busy || pendingCheckpoint) return;
  var row=(overview.history || []).find(function(item){ return item.sha === targetSha; });
  var description=row
    ? shortSha(row.sha)+' · '+String(row.message || '')
    : shortSha(targetSha);

  showConfirm(
    'Restaurar conteúdo deste ponto',
    'Restaurar o conteúdo de "'+description+'"? Um novo commit será criado. O código atual e todo o histórico serão preservados.',
    function(){ performRestore(targetSha); },
    'Restaurar conteúdo'
  );
}

async function performRestore(targetSha){
  var b=backend();
  if(!b || !overview || busy || pendingCheckpoint) return;

  setBusy(true);
  setOperation('Criando commit de restauração segura…','working');

  try{
    var result=await b.request('/api/publish',{
      method:'POST',
      body:{
        action:'restore-content',
        confirm:true,
        target_sha:targetSha,
        expected_head:overview.head_sha
      }
    });

    setOperation('Conteúdo restaurado no GitHub. Atualizando dados do leitor…','working');

    var publishing=app().publishing;
    if(publishing && publishing.waitForDeployment && result.status_url){
      try{ await publishing.waitForDeployment(result.status_url); }catch(error){}
    }

    await refreshRuntime(result.sha);
    showToast(
      'Conteúdo restaurado a partir de '+shortSha(result.source_sha)+'. O código atual foi preservado.',
      'success',
      6000
    );
    await load();
  }catch(error){
    console.error('Terra Omega restore:',error);
    var message=error.message || 'Falha ao restaurar conteúdo.';
    if(error.payload && Array.isArray(error.payload.missing_paths)){
      message+=' O checkpoint não possui todos os arquivos seguros exigidos.';
    }
    setOperation(message,'error');
    showToast(message,'error',6500);
  }finally{
    setBusy(false);
    renderOverview();
  }
}

// Decide only from the current production SHA and workflow outcome.
function checkpointOutcome(status,sha){
  var actual=String(status?.production_sha||"");
  if(/^[a-f0-9]{40}$/i.test(actual)&&actual!==sha&&status.production_relation==="superseded")return "superseded";
  if(status?.status==="failed"||status?.status==="skipped")return actual===sha?"failed-live":"failed";
  if(status?.status==="published"&&actual===sha)return "validated";
  return status?.status==="unavailable"?"unavailable":"waiting";
}
function checkpointProgress(status,checkpoint){
  var elapsed=Math.max(0,Math.floor((Date.now()-checkpoint.startedAt)/60000));
  var phase=status?.workflow_status==="not_found"?"Aguardando registro do workflow":status?.workflow_status==="queued"||status?.workflow_status==="pending"?"Na fila de testes":status?.status==="published"?"Testes concluídos; confirmando SHA na Vercel":"Workflow em execução (testes e publicação)";
  return "Checkpoint "+shortSha(checkpoint.sha)+" · "+phase+" · "+elapsed+" min.";
}
// Acompanhamento somente de leitura. Não reenviar POST em caso de falha de rede.
function resumeCheckpoint(){
  if(tracking || !pendingCheckpoint || !backend()?.isAuthenticated()) return tracking;
  var checkpoint=pendingCheckpoint;
  tracking=(async function(){
    var until=Date.now()+20*60*1000,attempt=0,failures=0,workflowPublished=false;
    var statusPath='/api/status?kind=vercel&sha='+encodeURIComponent(checkpoint.sha);
    setOperation(trackingCopy(),'working');
    while(pendingCheckpoint===checkpoint && backend()?.isAuthenticated() && Date.now()<until){
      try{
        var status=await checkpointRead(statusPath);
        if(pendingCheckpoint!==checkpoint || !backend()?.isAuthenticated()) return;
        workflowPublished=status.status==='published';
        // Compatibility with a production backend not yet upgraded.
        if(workflowPublished&&!Object.hasOwn(status,'production_sha')){
          var health=await checkpointRead('/api/health');
          if(pendingCheckpoint!==checkpoint || !backend()?.isAuthenticated()) return;
          status.production_sha=health?.deployment_commit||'';
        }
        var outcome=checkpointOutcome(status,checkpoint.sha);
        if(outcome==='unavailable')throw new Error('Consulta do workflow indisponível');
        if(outcome==='superseded'||outcome==='failed'||outcome==='failed-live'){
          savePending(null);
          var message=outcome==='superseded'
            ? 'Checkpoint substituído pela produção '+shortSha(status.production_sha)+'. Consulte o histórico para confirmar as alterações.'
            : outcome==='failed-live'
              ? 'SHA '+shortSha(checkpoint.sha)+' ativo, mas a validação do workflow falhou. Consulte o relatório antes de publicar novamente.'
              : 'Checkpoint '+shortSha(checkpoint.sha)+' não concluído: workflow '+(status.conclusion||status.status)+'. Consulte o histórico antes de tentar novamente.';
          await load();
          setOperation(message,outcome==='superseded'?'warning':'error');showToast(message,'warning',7500);renderOverview();return;
        }
        if(outcome==='validated'){
          savePending(null);
          if(overview) overview.production_sha=checkpoint.sha;
          setOperation('Produção validada no SHA '+shortSha(checkpoint.sha)+'. Atualizando leitor…','success');
          showToast('Checkpoint publicado e validado na Vercel.','success',6000);
          setBusy(false);
          try{await refreshRuntime(checkpoint.sha);}catch(error){
            console.warn('Terra Omega pós-deploy:',error);
            showToast('Produção validada. Recarregue a página para atualizar os dados locais.','warning',6500);
          }
          await load();
          if(!pendingCheckpoint) setOperation('Produção validada no SHA '+shortSha(checkpoint.sha)+'.','success');
          return;
        }
        setOperation(checkpointProgress(status,checkpoint),'working');
        failures=0;
      }catch(error){
        failures++;
        // Falha de leitura não significa falha de publicação.
        if(!backend()?.isAuthenticated()) return;
        setOperation('Conexão instável. Retomando a consulta do checkpoint '+shortSha(checkpoint.sha)+'…','working');
      }
      attempt++;
      await pause(checkpointDelay(attempt,workflowPublished,failures,document.hidden));
    }
    if(pendingCheckpoint===checkpoint && backend()?.isAuthenticated()){
      savePending(null);
      setOperation('Acompanhamento pausado após 20 minutos. Atualize o histórico; se precisar retomar, o servidor reutiliza o checkpoint ativo antes de criar outro.','warning');
    }
  })().finally(function(){tracking=null;renderOverview();});
  return tracking;
}

async function requestDeploy(){
  if(!overview || busy || pendingCheckpoint) return;
  if(!backend()?.isAuthenticated()) return;
  if(overview.sync && overview.sync.state==='synced'){
    setOperation('Produção já está sincronizada com o GitHub.','success');return;
  }
  // O POST verifica expected_head no servidor; não baixar 60 commits outra vez.
  var expectedHead=overview.head_sha;
  if(!/^[a-f0-9]{40}$/i.test(expectedHead||'')){await load();return;}
  var ahead=Number(overview.sync && overview.sync.ahead_by || 0);
  showConfirm(
    'Publicar checkpoint na Vercel',
    'Publicar '+ahead+' commit'+(ahead===1?'':'s')+' acumulado'+(ahead===1?'':'s')+'? Os testes serão executados antes do deploy. Se o conteúdo mudar, o servidor solicitará nova confirmação.',
    function(){performDeploy(expectedHead);},
    'Publicar checkpoint'
  );
}

async function performDeploy(expectedHead){
  var b=backend();
  if(!b || !overview || busy || pendingCheckpoint) return;
  setBusy(true);
  setOperation('Criando checkpoint de produção…','working');
  try{
    var result=await b.request('/api/publish',{
      method:'POST',
      body:{action:'deploy-checkpoint',expected_head:expectedHead,label:'publicação segura pelo painel'}
    });
    if(!/^[a-f0-9]{40}$/i.test(result.sha||'')) throw new Error('O servidor não retornou um SHA válido.');
    if(result.reuse_reason==='already-live'){
      await load();setOperation('Produção já serve este SHA. Nenhum novo deploy foi criado.','success');return;
    }
    savePending({sha:result.sha,startedAt:Date.now()});
    setOperation(trackingCopy(),'working');
    showToast(result.reused?'Checkpoint existente retomado, sem novo commit.':'Checkpoint criado. Você pode continuar usando o site enquanto os testes e a publicação são executados.','success',6500);
    render();
    resumeCheckpoint();
  }catch(error){
    console.error('Terra Omega deploy checkpoint:',error);
    if(error && (error.status===409 || error.payload?.error==='head_conflict')){
      await load();
      var message='O conteúdo mudou enquanto o checkpoint era confirmado. O estado foi atualizado; confirme novamente.';
      setOperation(message,'error');showToast(message,'warning',7500);
    }else{
      var message=(error.message||'Não foi possível confirmar a criação do checkpoint.')+' Atualize o histórico antes de tentar novamente.';
      setOperation(message,'error');showToast(message,'warning',7000);
    }
  }finally{
    setBusy(false);
    renderOverview();
  }
}

async function requestDirectCheckpoint(){
  if(busy || pendingCheckpoint || !backend()?.isAuthenticated()) return;
  setBusy(true);
  var latest;
  try{latest=await load();}finally{setBusy(false);}
  if(!latest){showToast('Não foi possível verificar a produção. Atualize a Central.','warning',5000);return;}
  if(latest.sync?.state!=='development'){
    showToast(latest.sync?.state==='synced'?'Produção já sincronizada.':'Estado de produção requer revisão em Histórico e Produção.','info',5000);
    return;
  }
  requestDeploy();
}

function setKindFilter(value){
  kindFilter=value || 'all';
  renderHistory();
}

function open(){
  var panel=el('historyManagerPanel');
  if(!panel) return;
  panel.classList.add('show');
  document.body.style.overflow='hidden';
  if(el('historyKindFilter')) el('historyKindFilter').value='all';
  if(el('historySearch')) el('historySearch').value='';
  kindFilter='all';
  setOperation(pendingCheckpoint?trackingCopy():'',pendingCheckpoint?'working':'idle');
  if(pendingCheckpoint) resumeCheckpoint();
  load();
}

function close(){
  var panel=el('historyManagerPanel');
  if(panel) panel.classList.remove('show');
  document.body.style.overflow='';
}

function setup(){
  if(el('historyManagerClose')) el('historyManagerClose').addEventListener('click',close);
  if(el('historyRefreshBtn')) el('historyRefreshBtn').addEventListener('click',load);
  if(el('historyDeployBtn')) el('historyDeployBtn').addEventListener('click',requestDeploy);
  if(el('historyKindFilter')) el('historyKindFilter').addEventListener('change',function(){
    setKindFilter(this.value);
  });
  if(el('historySearch')) el('historySearch').addEventListener('input',renderHistory);

  var panel=el('historyManagerPanel');
  if(panel) panel.addEventListener('click',function(event){ if(event.target === panel) close(); });

  document.addEventListener('keydown',function(event){
    if(event.key === 'Escape' && panel && panel.classList.contains('show')) close();
  });

  document.addEventListener('terra-omega:auth-changed',function(){
    overview=null;
    if(panel && panel.classList.contains('show')) load();
    if(pendingCheckpoint && backend()?.isAuthenticated()) resumeCheckpoint();
  });
}

setup();

window.TerraOmegaApp.historyManager={
  open:open,
  close:close,
  load:load,
  render:render,
  requestDirectCheckpoint:requestDirectCheckpoint,
  isCheckpointPending:function(){return !!pendingCheckpoint || busy;},
  getOverview:function(){ return overview; },
  checkpointDelay:checkpointDelay,
  checkpointOutcome:checkpointOutcome
};

})();