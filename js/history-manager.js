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
var checkpointStatus={text:'',state:'idle'};
function readPending(){
  try{
    var raw;
    try{raw=localStorage.getItem(TRACK_KEY);}catch(error){}
    var value=JSON.parse(raw||sessionStorage.getItem(TRACK_KEY)||'null');
    return value && /^[a-f0-9]{40}$/i.test(value.sha) ? {sha:value.sha,startedAt:Number(value.startedAt)||Date.now()} : null;
  }catch(error){return null;}
}
function savePending(value){
  pendingCheckpoint=value;
  try{if(value)localStorage.setItem(TRACK_KEY,JSON.stringify(value));else localStorage.removeItem(TRACK_KEY);}catch(error){}
  try{if(value)sessionStorage.setItem(TRACK_KEY,JSON.stringify(value));else sessionStorage.removeItem(TRACK_KEY);}catch(error){}
  document.dispatchEvent(new CustomEvent('terra-omega:checkpoint-changed'));
}
pendingCheckpoint=readPending();
function trackingCopy(){
  return pendingCheckpoint ? 'Publicação em andamento. Você pode fechar este painel; o processo continua.' : '';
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

function setCheckpointOperation(text,state){
  checkpointStatus={text:text,state:state};
  setOperation(text,state);
  document.dispatchEvent(new CustomEvent('terra-omega:checkpoint-changed'));
}
function checkpointFinished(){
  document.dispatchEvent(new CustomEvent('terra-omega:checkpoint-finished'));
}
function setBusy(value){
  busy=!!value;
  document.dispatchEvent(new CustomEvent('terra-omega:checkpoint-changed'));
  var deploy=el('historyDeployBtn');
  var refresh=el('historyRefreshBtn');
  if(refresh) refresh.disabled=busy;
  if(deploy){
    deploy.disabled=busy || !!tracking || (!pendingCheckpoint && overview?.sync?.state !== 'development');
  }
}

function syncCopy(state,ahead){
  if(state === 'synced') return {
    title:'✓ Site atualizado',
    note:'A versão publicada corresponde à versão salva.'
  };
  if(state === 'development') return {
    title:'Versão do site pendente',
    note:'Há alterações salvas desde a última publicação estrutural.'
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
      policy.textContent='Publicação controlada: os testes e a atualização são executados automaticamente após o clique.';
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
    deploy.disabled=busy || !!tracking || (!pendingCheckpoint && sync.state!=='development');
    deploy.textContent=pendingCheckpoint ? (tracking?'Publicando…':'Retomar acompanhamento') : synced
      ? '✓ Site atualizado'
      : 'Atualizar site publicado';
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
  var phases={queued:"Aguardando início",classify:"Verificando alterações",quality:"Validando integridade do site",browser:"Testando desktop e mobile",deploy:"Atualizando o site na Vercel",verify:"Confirmando a versão publicada"};
  var phase=phases[status?.phase] || (status?.status==="published"?"Confirmando a versão publicada":status?.workflow_status==="not_found"?"Aguardando início":status?.workflow_status==="queued"?"Na fila de testes":"Executando testes e publicação");
  return phase+" · "+elapsed+" min. Você pode continuar editando, mas novas gravações podem exigir outra publicação.";
}
// Acompanhamento somente de leitura. Não reenviar POST em caso de falha de rede.
function resumeCheckpoint(){
  if(tracking || !pendingCheckpoint || !backend()?.isAuthenticated()) return tracking;
  var checkpoint=pendingCheckpoint;
  tracking=(async function(){
    var until=Date.now()+30*60*1000,attempt=0,failures=0,workflowPublished=false;
    var statusPath='/api/status?kind=vercel&sha='+encodeURIComponent(checkpoint.sha);
    setCheckpointOperation(trackingCopy(),'working');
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
              : (status.failure_stage==='candidate'?'Novas alterações foram salvas durante os testes. Atualize o site novamente para publicar a versão mais recente.':status.failure_stage==='browser'?'Publicação bloqueada pelos testes de navegação. Nenhuma atualização foi enviada por esta etapa.':status.failure_stage==='quality'?'Publicação bloqueada pela verificação de integridade. Nenhuma atualização foi enviada por esta etapa.':status.failure_stage==='verify'?'Não foi possível confirmar a nova versão na Vercel. Consulte o histórico antes de tentar novamente.':'Não foi possível concluir a publicação. Consulte o histórico antes de tentar novamente.');
          if(el('historyManagerPanel')?.classList.contains('show')) await load();
          setCheckpointOperation(message,outcome==='superseded'?'warning':'error');showToast(message,'warning',7500);renderOverview();checkpointFinished();return;
        }
        if(outcome==='validated'){
          savePending(null);
          if(overview){overview.production_sha=checkpoint.sha;}
          setCheckpointOperation('Produção validada no SHA '+shortSha(checkpoint.sha)+'. Atualizando leitor…','success');
          showToast('Checkpoint publicado e validado na Vercel.','success',6000);
          setBusy(false);
          try{await refreshRuntime(checkpoint.sha);}catch(error){
            console.warn('Terra Omega pós-deploy:',error);
            showToast('Produção validada. Recarregue a página para atualizar os dados locais.','warning',6500);
          }
          if(el('historyManagerPanel')?.classList.contains('show')) await load();
          if(!pendingCheckpoint) setCheckpointOperation('Site atualizado e validado.','success');
          checkpointFinished();return;
        }
        setCheckpointOperation(checkpointProgress(status,checkpoint),'working');
        failures=0;
      }catch(error){
        failures++;
        // Falha de leitura não significa falha de publicação.
        if(!backend()?.isAuthenticated()) return;
        setCheckpointOperation('Conexão instável. Retomando a consulta do checkpoint '+shortSha(checkpoint.sha)+'…','working');
      }
      attempt++;
      await pause(checkpointDelay(attempt,workflowPublished,failures,document.hidden));
    }
    if(pendingCheckpoint===checkpoint && backend()?.isAuthenticated()){
      setCheckpointOperation('Acompanhamento pausado. Retome a consulta sem iniciar outra publicação.','warning');
    }
  })().finally(function(){tracking=null;renderOverview();document.dispatchEvent(new CustomEvent('terra-omega:checkpoint-changed'));});
  document.dispatchEvent(new CustomEvent('terra-omega:checkpoint-changed'));
  return tracking;
}

async function requestDeploy(){
  if(busy || tracking || !backend()?.isAuthenticated()) return;
  if(pendingCheckpoint){resumeCheckpoint();return;}
  if(!overview || overview.sync?.state!=='development') return;
  var expectedHead=overview.head_sha;
  if(!/^[a-f0-9]{40}$/i.test(expectedHead||'')){
    setCheckpointOperation('Não foi possível identificar a versão salva. Atualize a Central.','warning');return;
  }
  await performDeploy(expectedHead);
}

async function performDeploy(expectedHead){
  var b=backend();
  if(!b || !overview || busy || tracking || pendingCheckpoint) return;
  setBusy(true);
  setCheckpointOperation('Iniciando publicação…','working');
  try{
    var result=await b.request('/api/publish',{
      method:'POST',
      body:{action:'deploy-checkpoint',expected_head:expectedHead,label:'publicação segura pelo painel'}
    });
    if(!/^[a-f0-9]{40}$/i.test(result.sha||'')) throw new Error('O servidor não retornou um SHA válido.');
    if(result.reuse_reason==='already-live'){
      setCheckpointOperation('Site já atualizado. Nenhuma publicação adicional foi criada.','success');return;
    }
    savePending({sha:result.sha,startedAt:Date.now()});
    setCheckpointOperation(trackingCopy(),'working');
    showToast(result.reused?'Acompanhamento retomado.':'Publicação iniciada. Você pode fechar a Central.','success',6500);
    render();
    resumeCheckpoint();
  }catch(error){
    console.error('Terra Omega deploy checkpoint:',error);
    if(error && (error.status===409 || error.payload?.error==='head_conflict')){
      if(el('historyManagerPanel')?.classList.contains('show')) await load();
      var message='Novas alterações foram salvas. Clique novamente em Atualizar site publicado.';
      setCheckpointOperation(message,'error');showToast(message,'warning',7500);
    }else{
      var message='Não foi possível confirmar o início da publicação. Clique novamente para retomar com segurança.';
      setCheckpointOperation(message,'error');showToast(message,'warning',7000);
    }
  }finally{
    setBusy(false);
    renderOverview();
    if(!pendingCheckpoint)checkpointFinished();
  }
}

async function requestDirectCheckpoint(latest){
  if(busy || tracking || !backend()?.isAuthenticated()) return;
  if(pendingCheckpoint){resumeCheckpoint();return;}
  // Reuse the visible dashboard snapshot. The POST verifies expected_head,
  // so there is no redundant history download or second confirmation.
  if(latest) overview=latest;
  await requestDeploy();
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
  resumeCheckpoint:resumeCheckpoint,
  getCheckpointStatus:function(){return checkpointStatus;},
  canResumeCheckpoint:function(){return !!pendingCheckpoint && !tracking && !busy;},
  isCheckpointPending:function(){return !!pendingCheckpoint || !!tracking || busy;},
  getOverview:function(){ return overview; },
  checkpointDelay:checkpointDelay,
  checkpointOutcome:checkpointOutcome
};
if(pendingCheckpoint && backend()?.isAuthenticated())resumeCheckpoint();

})();