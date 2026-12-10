(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};
var core = window.TerraOmegaCore;
if(!core) throw new Error('Terra Omega: núcleo não carregado antes de js/publishing.js');

var showToast = core.showToast;

function el(id){ return document.getElementById(id); }
function backend(){ return window.TerraOmegaApp && window.TerraOmegaApp.backend; }
function editor(){ return window.TerraOmegaApp && window.TerraOmegaApp.editor; }

function setStatus(text,state){
  var node = el('publishStatus');
  if(!node) return;
  node.textContent = text;
  node.setAttribute('data-state',state || 'idle');
}

function pending(){
  var e = editor();
  return e && e.getPendingChanges ? e.getPendingChanges() : {};
}

function refresh(){
  var b = backend();
  var changes = pending();
  var count = Object.keys(changes).length;
  var configured = !!(b && b.isConfigured());
  var authenticated = !!(b && b.isAuthenticated());

  if(el('publishCount')) el('publishCount').textContent = String(count);
  if(el('publishSubmitBtn')) el('publishSubmitBtn').disabled = count === 0 || !configured || !authenticated;

  var loggedOut = el('publishLoggedOut');
  var loggedIn = el('publishLoggedIn');
  if(loggedOut) loggedOut.hidden = !configured || authenticated;
  if(loggedIn) loggedIn.hidden = !configured || !authenticated;

  if(!configured) setStatus('Backend seguro ainda não conectado', 'setup');
  else if(!authenticated) setStatus('Faça login como editor para publicar', 'setup');
  else if(count === 0) setStatus('Nenhuma alteração pendente', 'idle');
  else setStatus(count + (count === 1 ? ' alteração pronta para publicar' : ' alterações prontas para publicar'),'ready');
}

function openPanel(){
  var panel = el('publishPanel');
  if(!panel) return;
  panel.classList.add('show');
  document.body.style.overflow = 'hidden';
  refresh();
}

function closePanel(){
  var panel = el('publishPanel');
  if(panel) panel.classList.remove('show');
  document.body.style.overflow = '';
}

async function login(){
  var b = backend();
  var input = el('publishPassword');
  if(!b || !b.isConfigured()) return setStatus('Backend seguro ainda não conectado','setup');
  var password = input ? input.value : '';
  if(!password) return setStatus('Informe a senha do editor','error');

  try {
    setStatus('Autenticando…','working');
    await b.login(password);
    if(input) input.value = '';
    showToast('Editor autenticado', 'success');
    refresh();
  } catch(err){
    setStatus(err.message,'error');
  }
}

function logout(){
  var b = backend();
  if(b) b.logout();
  refresh();
  showToast('Sessão de editor encerrada','info');
}

function buildPayload(){
  var changes = pending();
  var e = editor();
  var ids = Object.keys(changes);
  var messageInput = el('publishMessage');
  var message = messageInput ? messageInput.value.trim() : '';

  return {
    schema:'terra-omega-publish-v1',
    type:'content-overrides',
    message:message || 'content: atualizar conteúdo pelo editor do Universo Oblívio',
    changes:changes,
    base:e && e.getPublishedBaseline ? e.getPublishedBaseline(ids) : {},
    client:{url:location.href,timestamp:new Date().toISOString()}
  };
}

// Ordinary content commits are not production checkpoints. Keep the legacy
// Pages polling only for deployments that still explicitly use that flow.
function shouldTrackDeployment(statusUrl){
  if(!statusUrl) return false;
  var config=(window.TerraOmegaConfig||{}).publishing||{};
  if(config.deploymentStrategy!=='controlled-vercel-checkpoint') return true;
  try{
    var url=new URL(statusUrl,backend().endpoint('/'));
    return url.origin===new URL(backend().endpoint('/')).origin &&
      url.pathname==='/api/status' && url.searchParams.get('kind')==='vercel' &&
      /^[a-f0-9]{40}$/i.test(url.searchParams.get('sha')||'');
  }catch(error){return false;}
}

async function waitForDeployment(statusUrl){
  if(!shouldTrackDeployment(statusUrl)) return null;
  var b = backend();
  for(var attempt=0; attempt<35; attempt++){
    await new Promise(function(resolve){ setTimeout(resolve,2000); });
    var result = await b.publicJson(statusUrl);
    if(result.status === 'published' || result.status === 'success') return true;
    if(result.status === 'failed' || result.status === 'error') throw new Error(result.message || 'Falha no deploy.');
  }
  return false;
}


function trackDeployment(statusUrl){
  if(!shouldTrackDeployment(statusUrl)) return;
  waitForDeployment(statusUrl)
    .then(function(ok){
      if(ok) document.dispatchEvent(new CustomEvent('terra-omega:static-deploy-synced'));
    })
    .catch(function(error){
      console.warn('Terra Omega static deploy:',error);
    });
}

async function publish(){
  var b = backend();
  var changes = pending();

  if(!Object.keys(changes).length){
    showToast('Nenhuma alteração pendente para publicar','warning');
    return;
  }
  if(!b || !b.isConfigured()){
    openPanel();
    return setStatus('Backend seguro ainda não conectado','setup');
  }
  if(!b.isAuthenticated()){
    openPanel();
    return setStatus('Faça login como editor para continuar','setup');
  }

  var btn = el('publishSubmitBtn');
  if(btn) btn.disabled = true;
  setStatus('Salvando no GitHub…','working');

  try {
    var result = await b.request('/api/publish',{method:'POST',body:buildPayload()});

    window.TerraOmegaData = window.TerraOmegaData || {};
    window.TerraOmegaData.contentOverrides = Object.assign(
      {},
      window.TerraOmegaData.contentOverrides || {},
      changes
    );

    var e = editor();
    var remaining = e && e.markPublished ? e.markPublished(changes) : 0;

    setStatus(
      remaining ? 'Salvo; há novas alterações locais' : 'Salvo com sucesso',
      'success'
    );
    showToast(
      remaining
        ? 'Alterações salvas. Novas edições locais foram preservadas.'
        : 'Alterações salvas no Universo Oblívio.',
      'success',
      4500
    );

    var runtime = window.TerraOmegaApp && window.TerraOmegaApp.runtimeData;
    if(runtime && runtime.refresh) runtime.refresh({force:true,bust:result.sha,silent:true});

    trackDeployment(result.status_url);
    refresh();
  } catch(err){
    console.error('Terra Omega publish:',err);
    setStatus(err.message || 'Falha ao publicar','error');
    showToast('Erro ao publicar: ' + (err.message || 'falha desconhecida'),'error',6000);
  } finally {
    refresh();
  }
}

function setup(){
  var pairs = [
    ['publishBtn',openPanel],
    ['publishClose',closePanel],
    ['publishCancelBtn',closePanel],
    ['publishSubmitBtn',publish],
    ['publishLoginBtn',login],
    ['publishLogoutBtn',logout]
  ];
  pairs.forEach(function(pair){
    var node = el(pair[0]);
    if(node) node.addEventListener('click',pair[1]);
  });

  var input = el('publishPassword');
  if(input) input.addEventListener('keydown',function(e){ if(e.key === 'Enter') login(); });

  var panel = el('publishPanel');
  if(panel) panel.addEventListener('click',function(e){ if(e.target === panel) closePanel(); });

  document.addEventListener('terra-omega:edits-changed',refresh);
  document.addEventListener('terra-omega:auth-changed',refresh);
  refresh();
}

setup();

window.TerraOmegaApp.publishing = {
  open:openPanel,
  close:closePanel,
  refresh:refresh,
  publish:publish,
  shouldTrackDeployment:shouldTrackDeployment,
  waitForDeployment:waitForDeployment,
  trackDeployment:trackDeployment,
  isConfigured:function(){ var b=backend(); return !!(b && b.isConfigured()); }
};

})();
