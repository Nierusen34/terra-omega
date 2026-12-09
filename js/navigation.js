(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};
var core = window.TerraOmegaCore;
if(!core) throw new Error('Terra Omega: núcleo não carregado antes de js/navigation.js');

var showToast = core.showToast;

/* ===== CONFIGURAÇÃO DOS JORNAIS ===== */
var paperConfig = {
  "oblivio":{
    title:'Dossiê <span class="city">Central</span>',
    subtitle:'Terra Omega · Arquivo central do Universo Oblívio',
    section:'Arquivo de Continuidade · Terra Omega',
    footer:'UNIVERSO OBLÍVIO · TERRA OMEGA · DOSSIÊ CENTRAL · v2.1 · JAN 2027',
    edition:'✦ Arquivo Central ✦',
    context:'Terra Omega · Universo Oblívio',
    issue:'Continuidade Narrativa'
  },
  "farol":{
    title:'O Farol de <span class="city">Vanguard</span>',
    subtitle:'"A verdade ilumina a Cidade Dourada"',
    section:'Dossiê Completo Universo',
    footer:'O FAROL DE VANGUARD · Dossiê Especial · v2.1 · Jan 2027',
    edition:'✦ Edição Especial ✦',
    context:'Fundação 1882 · Cidade Dourada',
    issue:'Nº 145 · Jan/2027'
  },
  "vbn":{
    title:'VBN · Vanguard <span class="city">Broadcasting</span>',
    subtitle:'🔴 AO VIVO · Informação em Tempo Real',
    section:'VBN Mapas · Transmissão Contínua',
    footer:'VBN – VANGUARD BROADCASTING NETWORK · Dossiê Especial · Jan 2027',
    edition:'Vanguard Broadcasting Network',
    context:'Informação em Tempo Real',
    issue:'Mapas · Terra Omega'
  },
  "cais":{
    title:'O Diário do <span class="city">Cais</span>',
    subtitle:'"O jornal do povo trabalhador"',
    section:'Caderno Cotidiano · Transporte & Serviço',
    footer:'O DIÁRIO DO CAIS · Caderno de Serviço · v2.1 · Jan 2027',
    edition:'Caderno Cotidiano',
    context:'O jornal do povo trabalhador',
    issue:'Transporte & Serviço'
  },
  "sentinela":{
    title:'A Sentinela <span class="city">Dourada</span>',
    subtitle:'🔥 Nada escapa do nosso radar',
    section:'🔥 EXCLUSIVO · O que ninguém quer que você saiba',
    footer:'A SENTINELA DOURADA · Edição Especial · Jan 2027',
    edition:'Edição Especial',
    context:'A Sentinela Dourada',
    issue:'Nada escapa do nosso radar'
  }
};

function applyPaper(k, publicationKey){
  if(!paperConfig[k]) return;
  var publication = (publicationKey && paperConfig[publicationKey]) ? publicationKey : k;
  document.documentElement.setAttribute('data-paper', k);
  document.documentElement.setAttribute('data-publication', publication);
  var c = paperConfig[publication];
  var mt = document.getElementById('mastTitle');
  var ms = document.getElementById('mastSubtitle');
  var msec = document.getElementById('mastSection');
  var ft = document.getElementById('footerText');
  var edition = document.getElementById('mastEdition');
  var context = document.getElementById('mastContext');
  var issue = document.getElementById('mastIssue');
  if(mt) mt.innerHTML = c.title;
  if(ms) ms.textContent = c.subtitle;
  if(msec) msec.textContent = c.section;
  if(ft) ft.textContent = c.footer;
  if(edition) edition.textContent = c.edition || '';
  if(context) context.textContent = c.context || '';
  if(issue) issue.textContent = c.issue || '';
}

applyPaper(
  document.documentElement.getAttribute('data-paper') || 'oblivio',
  document.documentElement.getAttribute('data-publication') || document.documentElement.getAttribute('data-paper') || 'oblivio'
);



var readingMode = false;
function toggleReadingMode(){
  readingMode = !readingMode;
  document.body.classList.toggle('reading-mode', readingMode);
  localStorage.setItem('terraOmega_reading', readingMode ? '1' : '0');
  if(readingMode) showToast('Modo Leitura ativado — pressione ESC para sair', 'info', 3500);
  window.scrollTo({top:0, behavior:'smooth'});
}

function toggleChangelog(){
  var el = document.getElementById('changelogContent');
  if(el) el.classList.toggle('open');
}


var COMIC_ASSET_VERSION="20261120-reader-v4k";
window.TerraOmegaApp.comicAssetVersion=COMIC_ASSET_VERSION;
var OPEN_PAGE_FLIP_VERSION="0.7.0";
var comicStylesPromise = null;
var comicPhysicsPromise = null;
function ensureComicStyles(){
  if(document.getElementById('comicStylesheet')) return Promise.resolve(true);
  if(comicStylesPromise) return comicStylesPromise;

  comicStylesPromise=new Promise(function(resolve,reject){
    var link=document.createElement('link');
    link.id='comicStylesheet';
    link.rel='stylesheet';
    link.href='css/comic-reader.css?v='+encodeURIComponent(COMIC_ASSET_VERSION);
    link.addEventListener('load',function(){ resolve(true); },{once:true});
    link.addEventListener('error',function(){
      comicStylesPromise=null;
      reject(new Error('Falha ao carregar os estilos de quadrinhos.'));
    },{once:true});
    document.head.appendChild(link);
  });
  return comicStylesPromise;
}

function ensureComicPhysics(){
  if(window.__TerraOmegaOpenPageFlipReady&&window.OpenPageFlip&&typeof window.OpenPageFlip.createBook==="function"){
    return Promise.resolve(window.OpenPageFlip);
  }
  if(comicPhysicsPromise) return comicPhysicsPromise;

  var cssPromise=new Promise(function(resolve,reject){
    var cssId="openPageFlipStylesheet";
    var existingLink=document.getElementById(cssId);
    if(existingLink){
      if(existingLink.sheet){resolve(true);return;}
      existingLink.addEventListener("load",function(){resolve(true);},{once:true});
      existingLink.addEventListener("error",reject,{once:true});
      return;
    }
    var link=document.createElement("link");
    link.id=cssId;
    link.rel="stylesheet";
    link.href="https://cdn.jsdelivr.net/npm/@openpageflip/core@"+OPEN_PAGE_FLIP_VERSION+"/dist/styles.css";
    link.crossOrigin="anonymous";
    link.addEventListener("load",function(){resolve(true);},{once:true});
    link.addEventListener("error",function(){reject(new Error("Falha ao carregar os estilos do motor físico."));},{once:true});
    document.head.appendChild(link);
  });

  var scriptPromise=new Promise(function(resolve,reject){
    var existing=document.querySelector("script[data-open-page-flip]");
    if(existing){
      if(window.OpenPageFlip && typeof window.OpenPageFlip.createBook==="function"){
        resolve(window.OpenPageFlip);
        return;
      }
      existing.addEventListener("load",function(){
        if(window.OpenPageFlip&&typeof window.OpenPageFlip.createBook==="function")resolve(window.OpenPageFlip);
        else reject(new Error("OpenPageFlip carregou sem expor createBook."));
      },{once:true});
      existing.addEventListener("error",reject,{once:true});
      return;
    }

    var script=document.createElement("script");
    script.src="https://cdn.jsdelivr.net/npm/@openpageflip/core@"+OPEN_PAGE_FLIP_VERSION+"/dist/index.iife.js";
    script.defer=true;
    script.crossOrigin="anonymous";
    script.setAttribute("data-open-page-flip",OPEN_PAGE_FLIP_VERSION);
    script.addEventListener("load",function(){
      if(window.OpenPageFlip && typeof window.OpenPageFlip.createBook==="function") resolve(window.OpenPageFlip);
      else reject(new Error("OpenPageFlip carregou sem expor createBook."));
    },{once:true});
    script.addEventListener("error",function(){reject(new Error("Falha ao carregar o motor físico de páginas."));},{once:true});
    document.head.appendChild(script);
  });

  comicPhysicsPromise=Promise.all([cssPromise,scriptPromise]).then(function(){
    window.__TerraOmegaOpenPageFlipReady=true;
    return window.OpenPageFlip;
  }).catch(function(error){
    window.__TerraOmegaOpenPageFlipReady=false;
    comicPhysicsPromise=null;
    throw error;
  });
  return comicPhysicsPromise;
}

var comicReaderPromise = null;
function ensureComicReader(){
  var physics=ensureComicPhysics().catch(function(error){
    console.warn("Terra Omega Comics: motor físico indisponível, usando fallback.",error);
    return null;
  });
  var styles=ensureComicStyles();

  if(window.TerraOmegaApp && window.TerraOmegaApp.comicReader){
    return Promise.all([styles,physics]).then(function(){
      if(window.TerraOmegaApp.comicReader.mount) window.TerraOmegaApp.comicReader.mount();
      return window.TerraOmegaApp.comicReader;
    });
  }
  if(comicReaderPromise) return comicReaderPromise;

  comicReaderPromise = Promise.all([styles,physics]).then(function(){
    return new Promise(function(resolve,reject){
      var existing=document.querySelector('script[data-comic-reader]');
      if(existing){
        existing.addEventListener('load',function(){
          var reader=window.TerraOmegaApp && window.TerraOmegaApp.comicReader;
          if(reader && reader.mount) reader.mount();
          resolve(reader || null);
        },{once:true});
        existing.addEventListener('error',reject,{once:true});
        return;
      }

      var script=document.createElement('script');
      script.src='js/comic-reader.js?v='+encodeURIComponent(COMIC_ASSET_VERSION);
      script.defer=true;
      script.setAttribute('data-comic-reader','1');
      script.addEventListener('load',function(){
        var reader=window.TerraOmegaApp && window.TerraOmegaApp.comicReader;
        if(reader && reader.mount) reader.mount();
        resolve(reader || null);
      },{once:true});
      script.addEventListener('error',function(){
        comicReaderPromise=null;
        reject(new Error('Falha ao carregar o leitor de quadrinhos.'));
      },{once:true});
      document.head.appendChild(script);
    });
  }).catch(function(error){
    comicReaderPromise=null;
    throw error;
  });

  return comicReaderPromise;
}

var JLU_SHEET_VERSION="20261207-sheet-native-v5rc22-superpowers10";
var jluSheetStylesPromise=null;
var jluSheetPromise=null;

function ensureJluSheetStyles(){
  if(document.getElementById("jluSheetStylesheet"))return Promise.resolve(true);
  if(jluSheetStylesPromise)return jluSheetStylesPromise;
  jluSheetStylesPromise=new Promise(function(resolve,reject){
    var link=document.createElement("link");
    link.id="jluSheetStylesheet";
    link.rel="stylesheet";
    link.href="css/jlu-sheet.css?v="+encodeURIComponent(JLU_SHEET_VERSION);
    link.addEventListener("load",function(){resolve(true);},{once:true});
    link.addEventListener("error",function(){
      jluSheetStylesPromise=null;
      reject(new Error("Falha ao carregar os estilos da ficha JLU."));
    },{once:true});
    document.head.appendChild(link);
  });
  return jluSheetStylesPromise;
}

function ensureJluSheet(){
  var styles=ensureJluSheetStyles();
  if(window.TerraOmegaApp&&window.TerraOmegaApp.jluSheet){
    return styles.then(function(){
      if(window.TerraOmegaApp.jluSheet.mount)return window.TerraOmegaApp.jluSheet.mount().then(function(){return window.TerraOmegaApp.jluSheet;});
      return window.TerraOmegaApp.jluSheet;
    });
  }
  if(jluSheetPromise)return jluSheetPromise;
  jluSheetPromise=styles.then(function(){
    return new Promise(function(resolve,reject){
      var existing=document.querySelector("script[data-jlu-sheet]");
      if(existing){
        existing.addEventListener("load",function(){
          var sheet=window.TerraOmegaApp&&window.TerraOmegaApp.jluSheet;
          Promise.resolve(sheet&&sheet.mount?sheet.mount():null).then(function(){resolve(sheet||null);});
        },{once:true});
        existing.addEventListener("error",reject,{once:true});
        return;
      }
      var script=document.createElement("script");
      script.src="js/jlu-sheet.js?v="+encodeURIComponent(JLU_SHEET_VERSION);
      script.defer=true;
      script.setAttribute("data-jlu-sheet",JLU_SHEET_VERSION);
      script.addEventListener("load",function(){
        var sheet=window.TerraOmegaApp&&window.TerraOmegaApp.jluSheet;
        Promise.resolve(sheet&&sheet.mount?sheet.mount():null).then(function(){resolve(sheet||null);});
      },{once:true});
      script.addEventListener("error",function(){
        jluSheetPromise=null;
        reject(new Error("Falha ao carregar a ficha JLU."));
      },{once:true});
      document.head.appendChild(script);
    });
  }).catch(function(error){
    jluSheetPromise=null;
    throw error;
  });
  return jluSheetPromise;
}

window.TerraOmegaApp=window.TerraOmegaApp||{};
window.TerraOmegaApp.ensureComicStyles=ensureComicStyles;
window.TerraOmegaApp.ensureComicPhysics=ensureComicPhysics;
window.TerraOmegaApp.ensureJluSheet=ensureJluSheet;

// Optional public sections load only when opened; their scripts are precached for PWA use.
var editorialLoads={};
function ensureEditorialSection(key){
  if(editorialLoads[key])return editorialLoads[key];
  editorialLoads[key]=new Promise(function(resolve,reject){
    var script=document.createElement('script');
    if(key==='news')script.src='js/news.js';
    else if(key==='places')script.src='js/atlas-places.js';
    else{reject(new Error('Seção desconhecida'));return;}
    script.addEventListener('load',resolve,{once:true});
    script.addEventListener('error',function(){
      script.remove();reject(new Error('Falha ao carregar a seção.'));
    },{once:true});
    document.head.appendChild(script);
  }).catch(function(error){
    delete editorialLoads[key];
    var status=document.getElementById(key==='news'?'newsStatus':'atlasPlaceStatus');
    if(status)status.textContent='Não foi possível carregar. Reabra a seção para tentar novamente.';
    console.warn('Terra Omega:',error);
  });
  return editorialLoads[key];
}

document.querySelectorAll('.tab-btn').forEach(function(btn){
  btn.addEventListener('click', function(){
    var t = btn.getAttribute('data-tab');
    var p = btn.getAttribute('data-paper') || 'farol';
    var publication = btn.getAttribute('data-publication') || p;
    document.querySelectorAll('.tab-btn').forEach(function(b){ b.classList.remove('active'); });
    document.querySelectorAll('.tab-content').forEach(function(c){ c.classList.remove('active'); });
    btn.classList.add('active');
    var el = document.getElementById(t); if(el) el.classList.add('active');
    if(el && window.TerraOmegaApp && window.TerraOmegaApp.media){
      window.TerraOmegaApp.media.hydrate(el.querySelector('.sub-content.active') || el);
    }
    if(el&&el.querySelector('#sub-noticiario.active'))ensureEditorialSection('news');
    if(el&&el.querySelector('#sub-atlas-locais.active'))ensureEditorialSection('places');
    if(el&&el.querySelector('#sub-tz-relacoes.active')&&window.TerraOmegaApp.graph)window.TerraOmegaApp.graph.render();
    applyPaper(p, publication);
    syncGlobalSidebar(t, null);
    closeDrawer();
    window.scrollTo(0,0);
  });
});

document.querySelectorAll('.sidebar-item').forEach(function(item){
  item.addEventListener('click', function(){
    var parent = item.closest('.tab-content'); if(!parent) return;
    var t = item.getAttribute('data-sub');
    parent.querySelectorAll('.sidebar-item').forEach(function(i){ i.classList.remove('active'); });
    parent.querySelectorAll('.sub-content').forEach(function(c){ c.classList.remove('active'); });
    item.classList.add('active');
    var el = document.getElementById(t); if(el) el.classList.add('active');
    if(el && window.TerraOmegaApp && window.TerraOmegaApp.media) window.TerraOmegaApp.media.hydrate(el);
    if(t === 'sub-noticiario') ensureEditorialSection('news');
    if(t === 'sub-atlas-locais') ensureEditorialSection('places');
    if(t === 'sub-capa-quadrinhos') ensureComicReader().catch(function(error){ console.error('Terra Omega Comics:',error); });
    if(t === 'sub-capa-ficha') ensureJluSheet().catch(function(error){ console.error('Terra Omega JLU Sheet:',error); });
    var crumb = parent.querySelector('.breadcrumbs .current');
    if(crumb) crumb.textContent = item.textContent.replace(/[^\w\sÀ-ÿ]/g,'').trim();
    syncGlobalSidebar(parent.id, t);
    closeDrawer();
    window.scrollTo(0,0);
    if(t === 'sub-tz-relacoes' && window.TerraOmegaApp && window.TerraOmegaApp.graph) window.TerraOmegaApp.graph.render();
  });
});

// Presentation groups only: canonical tab/sub IDs remain unchanged.
var globalStructure = [
  {id:'capa',icon:'📰',label:'Capa',subs:[
    {tab:'tab-home',id:'sub-capa-visao',label:'Visão Geral'},
    {tab:'tab-home',id:'sub-capa-quadrinhos',label:'Quadrinhos'}
  ]},
  {id:'cidade',icon:'🏛️',label:'Cidade',subs:[
    {tab:'tab-city',id:'sub-visao',label:'Visão Geral'},
    {tab:'tab-city',id:'sub-distritos',label:'Distritos'},
    {tab:'tab-city',id:'sub-historia',label:'História'},
    {tab:'tab-city',id:'sub-cultura',label:'Cultura'},
    {tab:'tab-city',id:'sub-eventos',label:'Eventos'},
    {tab:'tab-city',id:'sub-noticiario',label:'Noticiário'}
  ]},
  {id:'atlas',icon:'🗺️',label:'Atlas',subs:[
    {tab:'tab-maps',id:'sub-mapa-detalhado',label:'Mapa de Vanguard Bay'},
    {tab:'tab-maps',id:'sub-mapa-transporte',label:'Mapa de Transporte'},
    {tab:'tab-maps',id:'sub-mapa-nacional',label:'Mapa Nacional'},
    {tab:'tab-maps',id:'sub-mapa-criminal',label:'Criminalidade'},
    {tab:'tab-maps',id:'sub-atlas-locais',label:'Pontos de Interesse'},
    {tab:'tab-transport',id:'sub-dist-internas',label:'Distâncias Internas'},
    {tab:'tab-transport',id:'sub-cidades-externas',label:'Cidades Externas'},
    {tab:'tab-transport',id:'sub-sistema-transporte',label:'Sistema de Transporte'}
  ]},
  {id:'universo',icon:'🌌',label:'Universo',subs:[
    {tab:'tab-terraz',id:'sub-universo-visao',label:'Visão Geral'},
    {tab:'tab-terraz',id:'sub-tz-personagens',label:'Personagens'},
    {tab:'tab-terraz',id:'sub-tz-timeline',label:'Linha do Tempo'},
    {tab:'tab-terraz',id:'sub-tz-equipes',label:'Equipes'},
    {tab:'tab-terraz',id:'sub-tz-organizacoes',label:'Organizações'},
    {tab:'tab-terraz',id:'sub-tz-relacoes',label:'Relações'}
  ]},
  {id:'campanha',icon:'🎲',label:'Campanha',subs:[
    {tab:'tab-terraz',id:'sub-tz-sessoes',label:'Sessões'},
    {tab:'tab-home',id:'sub-capa-ficha',label:'Ficha JLU'}
  ]}
];

function findNavigationGroup(tab, sub){
  return globalStructure.find(function(group){
    return group.subs.some(function(item){return item.tab===tab && item.id===sub;});
  }) || globalStructure.find(function(group){
    return group.subs.some(function(item){return item.tab===tab;});
  }) || null;
}

function openIndexDestination(tab, sub){
  var tabBtn = document.querySelector('.tab-btn[data-tab="' + tab + '"]');
  var tabContent = document.getElementById(tab);
  if(!tabBtn || !tabContent) return;
  var subBtn = tabContent.querySelector('.sidebar-item[data-sub="' + sub + '"]');
  if(!subBtn) return;
  if(!tabBtn.classList.contains('active')) tabBtn.click();
  subBtn.click();
}

function buildGlobalSidebar(){
  var sidebar = document.getElementById('globalSidebar');
  if(!sidebar) return;
  var html = '<div class="gs-title">📑 Índice</div>';
  globalStructure.forEach(function(group){
    var first=group.subs[0];
    html += '<div class="gs-group" data-group="' + group.id + '">';
    html += '<button type="button" class="gs-group-btn" data-tab="' + first.tab + '" data-sub="' + first.id + '" aria-expanded="false"><span style="margin-right:6px">' + group.icon + '</span>' + group.label + '</button>';
    html += '<div class="gs-sub">';
    group.subs.forEach(function(sub){
      html += '<button type="button" class="gs-sub-btn" data-tab="' + sub.tab + '" data-sub="' + sub.id + '">' + sub.label + '</button>';
    });
    html += '</div></div>';
  });
  html += '<div class="gs-footer">Universo Oblívio · Terra Omega · v2.1<br>Jan 2027</div>';
  sidebar.innerHTML = html;
  sidebar.querySelectorAll('.gs-group-btn,.gs-sub-btn').forEach(function(btn){
    btn.addEventListener('click',function(){
      openIndexDestination(btn.getAttribute('data-tab'),btn.getAttribute('data-sub'));
    });
  });
}

// The presentation layer is independent of the canonical router and its controls.
var sharedAreaIndex=null;
function buildAreaNavigation(){
  var bar=document.querySelector('.tabs-nav');
  if(!bar) return;
  var buttons=document.createDocumentFragment();
  globalStructure.forEach(function(group){
    var button=document.createElement('button');
    button.type='button';
    button.className='area-nav-btn';
    button.setAttribute('data-area',group.id);
    var icon=document.createElement('span');icon.className='area-nav-icon';icon.setAttribute('aria-hidden','true');icon.textContent=group.icon;
    var label=document.createElement('span');label.className='area-nav-label';label.textContent=group.label;
    button.append(icon,label);
    button.addEventListener('click',function(){
      openIndexDestination(group.subs[0].tab,group.subs[0].id);
    });
    buttons.appendChild(button);
  });
  bar.appendChild(buttons);
  bar.setAttribute('role','navigation');
  bar.setAttribute('aria-label','Áreas de Terra Omega');
  var sidebar=document.querySelector('.tab-content.active .sidebar');
  if(!sidebar)return;
  // One shared contextual index instead of five identical DOM trees.
  var index=document.createElement('nav');
  index.className='mobile-area-index';
  index.setAttribute('aria-label','Índice de Terra Omega');
  globalStructure.forEach(function(group){
    var section=document.createElement('section');
    section.className='mobile-area-group';
    section.setAttribute('data-area',group.id);
    var heading=document.createElement('h3');
    heading.textContent=group.icon+' '+group.label;
    section.appendChild(heading);
    group.subs.forEach(function(sub){
      var button=document.createElement('button');
      button.type='button';
      button.className='mobile-area-link';
      button.setAttribute('data-destination-tab',sub.tab);
      button.setAttribute('data-destination-sub',sub.id);
      button.textContent=sub.label;
      section.appendChild(button);
    });
    index.appendChild(section);
  });
  index.addEventListener('click',function(event){
    var button=event.target.closest('.mobile-area-link');
    if(button&&index.contains(button))openIndexDestination(button.getAttribute('data-destination-tab'),button.getAttribute('data-destination-sub'));
  });
  sidebar.appendChild(index);
  sharedAreaIndex=index;
  document.documentElement.classList.add('area-navigation-ready');
  var menu=document.getElementById('menuBtn');
  if(menu){menu.setAttribute('aria-label','Abrir índice de navegação');menu.setAttribute('aria-expanded','false');}
}

function syncAreaNavigation(group,tab,sub){
  document.querySelectorAll('.area-nav-btn').forEach(function(button){
    var active=!!group && button.getAttribute('data-area')===group.id;
    button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','true');else button.removeAttribute('aria-current');
  });
  document.querySelectorAll('.mobile-area-link').forEach(function(button){
    var active=button.getAttribute('data-destination-tab')===tab && button.getAttribute('data-destination-sub')===sub;
    button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  });
}

// Contextual menus and breadcrumb share the same public destination registry.
function syncAreaContext(group,tab,sub){
  if(!group)return;
  document.querySelectorAll('.mobile-area-group').forEach(function(section){
    section.classList.toggle('context-active',section.getAttribute('data-area')===group.id);
  });
  var root=document.getElementById(tab);
  var crumb=root&&root.querySelector('.breadcrumbs');
  var destination=group.subs.find(function(item){return item.tab===tab&&item.id===sub;});
  if(crumb&&destination){
    // Preserve the masthead/publication identity; only change the navigation trail.
    var area=document.createElement('span');
    area.className='breadcrumb-area';
    area.textContent=group.label;
    var current=document.createElement('span');
    current.className='current';
    current.setAttribute('aria-current','page');
    current.textContent=destination.label;
    crumb.replaceChildren(document.createTextNode('Universo Oblívio › '),area,document.createTextNode(' › '),current);
  }
}

function getPublicAreas(){
  return globalStructure.map(function(group){
    return {id:group.id,label:group.label,icon:group.icon,subs:group.subs.map(function(item){
      return {tab:item.tab,id:item.id,label:item.label};
    })};
  });
}

function syncGlobalSidebar(activeTab, activeSub){
  var sidebar = document.getElementById('globalSidebar');
  if(!sidebar) return;
  var tabContent=document.getElementById(activeTab);
  var targetSidebar=tabContent&&tabContent.querySelector('.sidebar');
  if(sharedAreaIndex&&targetSidebar&&sharedAreaIndex.parentNode!==targetSidebar)targetSidebar.appendChild(sharedAreaIndex);
  if(!activeSub && tabContent){
    var activeItem=tabContent.querySelector('.sidebar-item.active');
    activeSub=activeItem && activeItem.getAttribute('data-sub');
  }
  var group=findNavigationGroup(activeTab,activeSub);
  syncAreaNavigation(group,activeTab,activeSub);
  syncAreaContext(group,activeTab,activeSub);
  sidebar.querySelectorAll('.gs-group').forEach(function(g){
    var active=!!group && g.getAttribute('data-group')===group.id;
    g.classList.toggle('expanded',active);
    var btn=g.querySelector('.gs-group-btn');
    if(btn){btn.classList.toggle('active',active);btn.setAttribute('aria-expanded',String(active));}
  });
  sidebar.querySelectorAll('.gs-sub-btn').forEach(function(b){
    var active=b.getAttribute('data-sub')===activeSub && b.getAttribute('data-tab')===activeTab;
    b.classList.toggle('active',active);
    if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
}

var sidebarToggle = document.getElementById('sidebarToggle');
if(sidebarToggle){
  sidebarToggle.addEventListener('click', function(){
    var sb = document.getElementById('globalSidebar');
    sb.classList.toggle('collapsed');
    document.body.classList.toggle('sidebar-collapsed');
    sidebarToggle.textContent = sb.classList.contains('collapsed') ? '📑' : '◀';
  });
}

var menuBtn = document.getElementById('menuBtn');
var overlay = document.getElementById('drawerOverlay');

function currentDrawerSidebar(){
  var activeTab = document.querySelector('.tab-content.active');
  return activeTab ? activeTab.querySelector('.sidebar') : null;
}

function openDrawer(){
  var sidebar = currentDrawerSidebar();
  if(!sidebar) return;

  sidebar.style.transition = '';
  sidebar.style.transform = '';
  sidebar.classList.add('open');
  if(menuBtn) menuBtn.setAttribute('aria-expanded','true');
  var current=sidebar.querySelector('.mobile-area-link.active');
  if(current) sidebar.scrollTop=Math.max(0,current.offsetTop-100);

  if(overlay){
    overlay.style.opacity = '';
    overlay.classList.add('show');
  }

  document.body.style.overflow = 'hidden';
}

function closeDrawer(){
  if(menuBtn) menuBtn.setAttribute('aria-expanded','false');
  document.querySelectorAll('.sidebar.open').forEach(function(s){
    s.style.transition = '';
    s.style.transform = '';
    s.classList.remove('open');
  });

  if(overlay){
    overlay.style.opacity = '';
    overlay.classList.remove('show');
  }

  document.body.style.overflow = '';
}

if(menuBtn) menuBtn.addEventListener('click', function(){
  var sidebar=currentDrawerSidebar();
  if(sidebar && sidebar.classList.contains('open')) closeDrawer();else openDrawer();
});
if(overlay) overlay.addEventListener('click', closeDrawer);

(function setupDrawerSwipe(){
  var gesture = null;
  var EDGE_PX = 28;
  var ACTIVATE_PX = 12;
  var FINISH_RATIO = .25;

  function mobile(){
    return window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
  }

  function modalBlocking(){
    return !!document.querySelector(
      '#fandomModal.show,#fichaModal.show,#graphEditorModal.show,' +
      '#confirmModal.show,#lightbox.show,.character-editor-panel.show,.admin-panel.show,' +
      '.taxonomy-manager-panel.show,.portrait-browser-modal.show,.table-mode-panel.show'
    );
  }

  document.addEventListener('touchstart',function(event){
    if(!mobile() || event.touches.length !== 1) return;
    // Native fields, selection handles and open dialogs own their touch gestures.
    var target=event.target;
    if(target&&target.closest&&target.closest('input,textarea,select,button,[contenteditable]:not([contenteditable="false"]),dialog[open],#jluSheetPageHost,#jluSheetMobileEditor')) return;
    var focused=document.activeElement;
    if(focused&&(focused.isContentEditable||focused.matches('input,textarea,select'))) return;

    var touch=event.touches[0];
    var openSidebar=document.querySelector('.sidebar.open');
    var opening=!openSidebar && touch.clientX >= window.innerWidth - EDGE_PX && !modalBlocking();
    var closing=!!(openSidebar && event.target.closest && event.target.closest('.sidebar.open'));

    if(!opening && !closing) return;

    var sidebar=closing ? openSidebar : currentDrawerSidebar();
    if(!sidebar) return;

    gesture={
      mode:opening ? 'open' : 'close',
      sidebar:sidebar,
      startX:touch.clientX,
      startY:touch.clientY,
      dragging:false,
      width:Math.max(sidebar.getBoundingClientRect().width,240)
    };
  },{passive:true});

  document.addEventListener('touchmove',function(event){
    if(!gesture || event.touches.length !== 1) return;

    var touch=event.touches[0];
    var dx=touch.clientX - gesture.startX;
    var dy=touch.clientY - gesture.startY;
    var horizontal=Math.abs(dx);

    if(!gesture.dragging){
      if(horizontal < ACTIVATE_PX) return;

      if(horizontal <= Math.abs(dy) + 6){
        gesture=null;
        return;
      }

      if(gesture.mode === 'open' && dx >= 0){ gesture=null; return; }
      if(gesture.mode === 'close' && dx <= 0){ gesture=null; return; }

      gesture.dragging=true;
      gesture.sidebar.style.transition='none';

      if(overlay){
        overlay.classList.add('show');
        overlay.style.transition='none';
      }
    }

    event.preventDefault();

    var progress=gesture.mode === 'open'
      ? Math.min(1,Math.max(0,(-dx)/gesture.width))
      : Math.min(1,Math.max(0,dx/gesture.width));

    var translate=gesture.mode === 'open'
      ? (100 - progress * 100)
      : (progress * 100);

    gesture.sidebar.style.transform='translateX(' + translate + '%)';
    if(overlay) overlay.style.opacity=String(gesture.mode === 'open' ? progress : (1-progress));
  },{passive:false});

  function finishGesture(){
    if(!gesture) return;

    var sidebar=gesture.sidebar;
    var transform=sidebar.style.transform || '';
    var match=transform.match(/translateX\(([-\d.]+)%\)/);
    var translate=match ? Math.abs(parseFloat(match[1])) : (gesture.mode === 'open' ? 100 : 0);
    var progress=gesture.mode === 'open' ? (1 - translate/100) : (translate/100);
    var complete=gesture.dragging && progress >= FINISH_RATIO;

    sidebar.style.transition='';
    sidebar.style.transform='';

    if(overlay){
      overlay.style.transition='';
      overlay.style.opacity='';
    }

    if(gesture.mode === 'open'){
      if(complete) openDrawer();
      else{
        sidebar.classList.remove('open');
        if(overlay) overlay.classList.remove('show');
      }
    }else{
      if(complete) closeDrawer();
      else{
        sidebar.classList.add('open');
        if(overlay) overlay.classList.add('show');
        document.body.style.overflow='hidden';
      }
    }

    gesture=null;
  }

  document.addEventListener('touchend',finishGesture,{passive:true});
  document.addEventListener('touchcancel',finishGesture,{passive:true});
})();

var themeBtn = document.getElementById('themeToggle');
if(themeBtn){
  themeBtn.addEventListener('click', function(){
    var root = document.documentElement;
    var next = (root.getAttribute('data-theme') === 'dark') ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    themeBtn.textContent = (next === 'dark') ? '☀️ Modo Claro' : '🌙 Modo Escuro';
    localStorage.setItem('terraOmega_theme', next);
  });
  var savedTheme = localStorage.getItem('terraOmega_theme');
  if(savedTheme){
    document.documentElement.setAttribute('data-theme', savedTheme);
    themeBtn.textContent = (savedTheme === 'dark') ? '☀️ Modo Claro' : '🌙 Modo Escuro';
  }
}

var bt = document.getElementById('backTop');
if(bt){
  window.addEventListener('scroll', function(){
    if(window.pageYOffset > 300) bt.classList.add('show');
    else bt.classList.remove('show');
  }, {passive:true});
  bt.addEventListener('click', function(){ window.scrollTo({top:0, behavior:'smooth'}); });
}

function openLightbox(src,alt){
  var lightbox = document.getElementById('lightbox');
  var image = document.getElementById('lightboxImg');
  if(!lightbox || !image || !src) return;

  image.src = src;
  image.alt = alt || '';
  lightbox.classList.add('show');
  document.body.style.overflow = 'hidden';
}

document.querySelectorAll('.photo img').forEach(function(img){
  img.addEventListener('click', function(){
    openLightbox(img.currentSrc || img.src,img.alt || '');
  });
});

function closeLightbox(){
  var lightbox = document.getElementById('lightbox');
  if(lightbox) lightbox.classList.remove('show');

  var keepLocked = !!document.querySelector(
    '#fichaModal.show,#graphEditorModal.show,.character-editor-panel.show'
  );
  document.body.style.overflow = keepLocked ? 'hidden' : '';
}

function initInteractiveTimeline(){
  document.querySelectorAll('.timeline').forEach(function(tl){
    tl.classList.add('interactive');
    tl.querySelectorAll('.timeline-item').forEach(function(item){
      item.addEventListener('click', function(e){
        if(e.target.tagName === 'A') return;
        item.classList.toggle('collapsed');
      });
    });
  });
}



try { buildAreaNavigation(); } catch(e){ console.error('buildAreaNavigation:',e); }
try { buildGlobalSidebar(); } catch(e){ console.error('buildGlobalSidebar:', e); }
try { initInteractiveTimeline(); } catch(e){ console.error('initInteractiveTimeline:', e); }
try { syncGlobalSidebar('tab-home', null); } catch(e){ console.error('syncGlobalSidebar:', e); }
try {
  if(localStorage.getItem('terraOmega_reading') === '1'){
    readingMode = true;
    document.body.classList.add('reading-mode');
  }
} catch(e){ console.error('reading:', e); }

window.openLightbox = openLightbox;
window.closeLightbox = closeLightbox;
window.toggleReadingMode = toggleReadingMode;
window.toggleChangelog = toggleChangelog;

window.TerraOmegaApp.navigation = {
  applyPaper: applyPaper,
  toggleReading: toggleReadingMode,
  isReading: function(){ return readingMode; },
  closeDrawer: closeDrawer,
  openLightbox: openLightbox,
  closeLightbox: closeLightbox,
  syncSidebar: syncGlobalSidebar,
  getPublicAreas: getPublicAreas
};

})();
