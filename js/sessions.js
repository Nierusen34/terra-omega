(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};
var core = window.TerraOmegaCore;
if(!core) throw new Error('Terra Omega: núcleo não carregado antes de js/sessions.js');

var escapeHtml = core.escapeHtml;
var escapeAttr = core.escapeAttr;
var publicSessions = (window.TerraOmegaData && window.TerraOmegaData.sessions) || [];
var privateSessions = [];
var privateSessionEpoch=0;

function backend(){ return window.TerraOmegaApp && window.TerraOmegaApp.backend; }

function allSessions(){
  var byId = {};
  publicSessions.forEach(function(item){
    if(item && item.id) byId[item.id] = item;
  });
  privateSessions.forEach(function(item){
    if(item && item.id) byId[item.id] = item;
  });
  return Object.keys(byId).map(function(id){ return byId[id]; });
}

function characterLink(name){
  var manager = window.TerraOmegaApp && window.TerraOmegaApp.characters;
  var hasFicha = !!(manager && manager.get && manager.get(name));

  if(!hasFicha){
    return '<span class="session-chip session-character-unavailable" title="Sem ficha ativa">' + escapeHtml(name) + '</span>';
  }

  var router = window.TerraOmegaApp.router;
  var slug = router && router.slugify ? router.slugify(name) : '';
  return '<button class="session-chip session-character" data-character="' + escapeAttr(name) + '" data-character-slug="' + escapeAttr(slug) + '">' + escapeHtml(name) + '</button>';
}

function locationLink(name){
  var router = window.TerraOmegaApp && window.TerraOmegaApp.router;
  var route = router && router.routeForLocation ? router.routeForLocation(name) : '';

  if(!route){
    return '<span class="session-chip">' + escapeHtml(name) + '</span>';
  }

  return '<button class="session-chip session-location" data-location-route="' + escapeAttr(route) + '">' + escapeHtml(name) + '</button>';
}

function normalizeVisibility(level){
  if(level === 'rumor') return 'spoiler';
  return level === 'master' || level === 'spoiler' ? level : 'public';
}
function visibilityBadge(level){
  level=normalizeVisibility(level);
  if(level === 'master') return '<span class="session-visibility master">🔒 Mestre</span>';
  if(level === 'spoiler') return '<span class="session-visibility spoiler">⚠️ Spoiler</span>';
  return '<span class="session-visibility public">🌐 Público</span>';
}


function publicCampaignRows(rows){
  return rows.filter(row=>row&&row.id&&row.visibility==="public").slice().sort((a,b)=>String(b.realDate||"").localeCompare(String(a.realDate||"")));
}
function renderCampaignHub(){
  const root=document.getElementById("campaignHubContent");if(!root)return;
  const rows=publicCampaignRows(publicSessions),latest=rows[0],app=window.TerraOmegaApp;
  function node(tag,value,cls){const e=document.createElement(tag);if(value!==undefined)e.textContent=String(value);if(cls)e.className=cls;return e;}
  function button(label,fn){const b=node("button",label);b.type="button";b.addEventListener("click",fn);return b;}
  root.replaceChildren();
  const journal=document.getElementById("campaignHubJournal");
  if(journal)journal.onclick=()=>app.router?.go("/universo/sessoes");
  if(!latest){root.append(node("p","Nenhuma sessão pública registrada."));return;}
  const main=node("article",undefined,"campaign-hub-latest"),meta=node("p",[(latest.realDate||""),(latest.inWorldDate||"")].filter(Boolean).join(" · "),"campaign-hub-meta");
  main.append(node("p","ÚLTIMA SESSÃO PÚBLICA","campaign-hub-kicker"),node("h4",latest.title||"Sessão sem título"),meta);
  const summary=String(latest.summary||"").trim();if(summary)main.append(node("p",summary.length>480?summary.slice(0,480).replace(/\s+\S*$/,"")+"…":summary,"campaign-hub-summary"));
  main.append(button("Ler registro completo",()=>app.router?.openSession(latest.id)));
  const side=node("div",undefined,"campaign-hub-side");side.append(node("p",rows.length+" sessão"+(rows.length===1?" pública registrada":"ões públicas registradas"),"campaign-hub-kicker"));
  const tax=window.TerraOmegaData?.characterTaxonomy?.characters||{};
  const names=(Array.isArray(latest.characters)?latest.characters:[]).filter(name=>tax[name]?.visibility==="public"&&app.characters?.canView(name));
  if(names.length){side.append(node("h4","Personagens envolvidos"));const chips=node("div",undefined,"campaign-hub-chips");for(const name of names)chips.append(button(name,()=>{if(tax[name]?.visibility==="public"&&app.characters?.canView(name))app.characters.open(name);}));side.append(chips);}
  const places=Array.isArray(latest.locations)?latest.locations:[];
  if(places.length){side.append(node("h4","Locais registrados"));const chips=node("div",undefined,"campaign-hub-chips");for(const name of places){const route=app.router?.routeForLocation(name);if(route)chips.append(button(name,()=>app.router.go(route)));else chips.append(node("span",name));}side.append(chips);}
  const consequences=Array.isArray(latest.consequences)?latest.consequences:[];
  if(consequences.length){side.append(node("h4","Consequências públicas"));const ul=node("ul");for(const text of consequences.slice(0,4))ul.append(node("li",text));side.append(ul);}
  if(rows.length>1){side.append(node("h4","Sessões anteriores"));for(const row of rows.slice(1,4))side.append(button(row.title||"Sessão",()=>app.router?.openSession(row.id)));}
  root.append(main,side);
}

function render(){
  renderCampaignHub();
  var root = document.getElementById('campaignSessions');
  var count = document.getElementById('campaignSessionCount');
  if(!root) return;

  var sessions = allSessions();
  if(count) count.textContent = sessions.length + (sessions.length === 1 ? ' sessão registrada' : ' sessões registradas');

  if(!sessions.length){
    root.innerHTML = '<div class="campaign-empty"><strong>Nenhuma sessão registrada ainda.</strong><p>Quando você adicionar a primeira sessão, ela aparecerá aqui com personagens, locais e consequências ligados ao restante do dossiê.</p></div>';
    return;
  }

  var b = backend();
  var canEdit = !!(b && b.isConfigured && b.isConfigured() && b.isAuthenticated && b.isAuthenticated());

  var ordered = sessions.slice().sort(function(a,b){
    return String(b.realDate || '').localeCompare(String(a.realDate || ''));
  });

  var html = '';
  ordered.forEach(function(session){
    var visibility = normalizeVisibility(session.visibility);
    html += '<article class="session-entry session-' + escapeAttr(visibility) + '" data-session-id="' + escapeAttr(session.id || '') + '" data-visibility="' + escapeAttr(visibility) + '">';
    html += '<div class="session-meta">';
    if(session.realDate) html += '<span>' + escapeHtml(session.realDate) + '</span>';
    if(session.inWorldDate) html += '<span>· ' + escapeHtml(session.inWorldDate) + '</span>';
    html += visibilityBadge(visibility);
    html += '</div>';
    html += '<div class="session-title-row"><h3>' + escapeHtml(session.title || 'Sessão sem título') + '</h3>';
    if(canEdit) html += '<button class="session-edit-btn" data-session-edit="' + escapeAttr(session.id || '') + '">✏️ Editar</button>';
    html += '</div>';
    if(session.summary) html += '<p class="session-summary">' + escapeHtml(session.summary) + '</p>';

    if(Array.isArray(session.characters) && session.characters.length){
      html += '<div class="session-block"><strong>Personagens</strong><div class="session-chips">';
      session.characters.forEach(function(name){ html += characterLink(name); });
      html += '</div></div>';
    }

    if(Array.isArray(session.locations) && session.locations.length){
      html += '<div class="session-block"><strong>Locais</strong><div class="session-chips">';
      session.locations.forEach(function(name){ html += locationLink(name); });
      html += '</div></div>';
    }

    if(Array.isArray(session.consequences) && session.consequences.length){
      html += '<div class="session-block"><strong>Consequências</strong><ul>';
      session.consequences.forEach(function(item){ html += '<li>' + escapeHtml(item) + '</li>'; });
      html += '</ul></div>';
    }

    html += '</article>';
  });

  root.innerHTML = html;

  root.querySelectorAll('[data-session-edit]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var id = btn.getAttribute('data-session-edit');
      if(window.TerraOmegaApp.sessionEditor) window.TerraOmegaApp.sessionEditor.open(id);
    });
  });

  root.querySelectorAll('[data-character]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var name = btn.getAttribute('data-character');
      if(window.TerraOmegaApp.characters) window.TerraOmegaApp.characters.open(name);
    });
  });

  root.querySelectorAll('[data-location-route]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var route = btn.getAttribute('data-location-route');
      var router = window.TerraOmegaApp && window.TerraOmegaApp.router;
      if(router && router.go) router.go(route);
    });
  });

  // Refresh session visibility without dismissing the administration during login.
  if(window.TerraOmegaApp.visibility) window.TerraOmegaApp.visibility.apply({closeSensitive:false});
  document.dispatchEvent(new CustomEvent('terra-omega:sessions-rendered'));
}

async function loadPrivateSessions(){
  var b = backend(),epoch=++privateSessionEpoch;

  if(!b || !b.isConfigured() || !b.isAuthenticated()){
    privateSessions = [];
    render();
    return;
  }

  try {
    var result = await b.request('/api/private-sessions',{method:'GET'});
    if(epoch!==privateSessionEpoch||!b.isAuthenticated())return;
    privateSessions = Array.isArray(result.sessions) ? result.sessions : [];
  } catch(error){
    if(epoch!==privateSessionEpoch)return;
    privateSessions = [];
    console.error('Terra Omega private sessions:',error);
  }

  render();
}

function removeSession(id){
  if(!id) return;
  publicSessions = publicSessions.filter(function(row){ return !row || row.id !== id; });
  privateSessions = privateSessions.filter(function(row){ return !row || row.id !== id; });
  render();
}

function upsertSession(item){
  if(!item || !item.id) return;

  item.visibility=normalizeVisibility(item.visibility);
  if(item.visibility === 'master'){
    var privateIndex = privateSessions.findIndex(function(row){ return row && row.id === item.id; });
    if(privateIndex >= 0) privateSessions[privateIndex] = item;
    else privateSessions.push(item);

    publicSessions = publicSessions.filter(function(row){ return !row || row.id !== item.id; });
  } else {
    var publicIndex = publicSessions.findIndex(function(row){ return row && row.id === item.id; });
    if(publicIndex >= 0) publicSessions[publicIndex] = item;
    else publicSessions.push(item);

    privateSessions = privateSessions.filter(function(row){ return !row || row.id !== item.id; });
  }

  render();
}

document.addEventListener('terra-omega:auth-changed', loadPrivateSessions);
document.addEventListener('terra-omega:characters-rendered',renderCampaignHub);
document.addEventListener('terra-omega:runtime-data-loaded',function(){
  publicSessions = (window.TerraOmegaData && window.TerraOmegaData.sessions) || [];
  render();
});

render();
if(backend() && backend().isAuthenticated()) loadPrivateSessions();

window.TerraOmegaApp.sessions = {
  render:render,
  reloadPrivate:loadPrivateSessions,
  upsert:upsertSession,
  remove:removeSession,
  getAll:allSessions,
  count:function(){ return allSessions().length; }
};

})();