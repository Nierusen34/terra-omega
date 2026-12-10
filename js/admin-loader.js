(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp || {};

var scripts=[
  "js/admin-foundation.js",
  "js/editor.js",
  "js/private-content.js",
  "js/publishing.js",
  "js/master-migration.js",
  "js/media-manager.js",
  "js/media-library.js",
  "js/comic-manager.js",
  "js/portrait-browser.js",
  "js/master-workspace.js",
  "js/character-editor.js",
  "js/organization-editor.js",
  "js/taxonomy-manager.js",
  "js/bulk-editor.js",
  "js/backup-export.js",
  "js/session-editor.js",
  "js/timeline-editor.js",
  "js/integrity-checker.js",
  "js/history-manager.js",
  "js/visibility-manager.js",
  "js/admin-panel.js"
];

// Keep immediately visible controls, private data, editing and pending checkpoint tracking ready.
var deferred={
  mediaLibrary:"media-library",comicManager:"comic-manager",portraitBrowser:"portrait-browser",
  masterWorkspace:"master-workspace",organizationEditor:"organization-editor",
  taxonomyManager:"taxonomy-manager",bulkEditor:"bulk-editor",backupExport:"backup-export",
  integrityChecker:"integrity-checker",visibilityManager:"visibility-manager"
};
function toolPath(key){return Object.hasOwn(deferred,key)?"js/"+deferred[key]+".js":"";}
var coreScripts=scripts.filter(src=>!Object.keys(deferred).some(key=>toolPath(key)===src));
var corePromise=null;
var coreLoaded=false;
var promise=null;
var loaded=false;
var pendingScripts=new Map();
var editorialStylePending=null;
function loadEditorialStyle(){
  var existing=document.querySelector('link[data-editorial-style]');
  if(existing&&existing.dataset.loaded==="true")return Promise.resolve();
  if(editorialStylePending)return editorialStylePending;
  var link=existing||document.createElement("link");
  editorialStylePending=new Promise(function(resolve,reject){
    link.addEventListener("load",function(){link.dataset.loaded="true";resolve();},{once:true});
    link.addEventListener("error",function(){link.remove();reject(new Error("Estilo editorial indisponível."));},{once:true});
    if(!existing){link.rel="stylesheet";link.href="css/editorial-workspace.css";link.dataset.editorialStyle="true";document.head.appendChild(link);}
  }).finally(function(){editorialStylePending=null;});
  return editorialStylePending;
}
function ensureEditorialStyle(){
  // Existing CSS is the fallback; an unavailable stylesheet must not block editing.
  return loadEditorialStyle().catch(function(error){console.warn("Terra Omega editorial:",error);});
}
function authenticated(){
  var b=window.TerraOmegaApp.backend;
  return !!(b&&b.isConfigured&&b.isConfigured()&&b.isAuthenticated&&b.isAuthenticated());
}
function existingScript(src){return document.querySelector('script[data-admin-module="'+src+'"]');}
function loadScript(src){
  var existing=existingScript(src);
  if(existing&&existing.dataset.loaded==="true")return Promise.resolve();
  if(pendingScripts.has(src))return pendingScripts.get(src);
  var script=existing||document.createElement("script");
  var task=new Promise(function(resolve,reject){
    script.addEventListener("load",function(){script.dataset.loaded="true";resolve();},{once:true});
    script.addEventListener("error",function(){script.remove();reject(new Error("Falha ao carregar "+src));},{once:true});
    if(!existing){
      script.src=src;script.defer=false;script.async=false;script.dataset.adminModule=src;
      document.head.appendChild(script);
    }
  }).finally(function(){pendingScripts.delete(src);});
  pendingScripts.set(src,task);return task;
}
// Preload in parallel, evaluate in dependency order. A failed script can be retried.
function preloadScripts(list=scripts){
  return list.filter(src=>!existingScript(src)).map(function(src){
    var link=document.createElement("link");link.rel="preload";link.as="script";link.href=src;
    document.head.appendChild(link);return link;
  });
}
function detachBootstrap(){
  var button=document.getElementById("adminPanelBtn");
  if(button)button.removeEventListener("click",openAdmin);
}
async function loadCore(){
  if(coreLoaded){await ensureEditorialStyle();return window.TerraOmegaApp;}
  if(corePromise)return corePromise;
  corePromise=(async function(){
    var hints=preloadScripts(coreScripts);
    var style=ensureEditorialStyle();
    try{
      for(const src of coreScripts)await loadScript(src);
      await style;
      coreLoaded=true;detachBootstrap();
      document.dispatchEvent(new CustomEvent("terra-omega:admin-modules-loaded"));
      return window.TerraOmegaApp;
    }finally{hints.forEach(link=>link.remove());}
  })();
  try{return await corePromise;}
  catch(error){corePromise=null;throw error;}
}
async function loadTool(key){
  var path=toolPath(key);
  if(!path)throw new Error("Ferramenta administrativa desconhecida.");
  if(!authenticated())throw new Error("Entre como editor para usar esta ferramenta.");
  await loadCore();
  if(!authenticated())throw new Error("Sessão de editor encerrada.");
  await loadScript(path);
  if(!authenticated())throw new Error("Sessão de editor encerrada.");
  var tool=window.TerraOmegaApp[key];
  if(!tool)throw new Error("Ferramenta indisponível. Recarregue o site.");
  return tool;
}
async function runTool(key,method,...args){
  try{
    var tool=await loadTool(key);
    if(!["open","openManager"].includes(method)||typeof tool[method]!=="function")throw new Error("Ação administrativa indisponível.");
    return await tool[method](...args);
  }catch(error){
    window.TerraOmegaCore?.showToast(error.message||"Não foi possível abrir a ferramenta.","error",5000);
  }
}
// Full loader retained for diagnostic/test compatibility; normal navigation uses the core and one tool.
async function loadAll(){
  if(loaded)return window.TerraOmegaApp;
  if(promise)return promise;
  promise=(async function(){
    document.documentElement.classList.add("admin-loading");
    var hints=preloadScripts();
    try{
      await loadCore();
      for(const src of scripts)await loadScript(src);
      loaded=true;document.documentElement.classList.add("admin-loaded");
      detachBootstrap();
      document.dispatchEvent(new CustomEvent("terra-omega:admin-modules-loaded"));
      return window.TerraOmegaApp;
    }finally{
      hints.forEach(link=>link.remove());document.documentElement.classList.remove("admin-loading");
    }
  })();
  try{return await promise;}
  catch(error){
    promise=null;console.error("Terra Omega admin loader:",error);
    var core=window.TerraOmegaCore;
    if(core&&core.showToast)core.showToast("Falha ao carregar as ferramentas administrativas. Tente novamente.","error",6500);
    throw error;
  }
}
async function openAdmin(){
  var button=document.getElementById("adminPanelBtn");
  if(button){button.disabled=true;button.dataset.loading="true";}
  try{
    if(authenticated())await loadCore();
    else{await loadScript("js/admin-panel.js");detachBootstrap();}
    if(window.TerraOmegaApp.adminPanel)window.TerraOmegaApp.adminPanel.open();
  }catch(error){
    var core=window.TerraOmegaCore;
    if(core&&core.showToast)core.showToast("Não foi possível abrir a Administração. Tente novamente.","error",5000);
  }finally{
    if(button){button.disabled=false;delete button.dataset.loading;}
  }
}
function warmAuthenticated(){if(authenticated()&&!coreLoaded)loadCore().catch(function(error){console.warn('Terra Omega admin core:',error);});}
function setup(){
  var button=document.getElementById("adminPanelBtn");
  if(button)button.addEventListener("click",openAdmin);
  // backend-client dispatches auth-changed without detail.
  document.addEventListener("terra-omega:auth-changed",warmAuthenticated);
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",warmAuthenticated,{once:true});
  else queueMicrotask(warmAuthenticated);
}
window.TerraOmegaApp.adminLoader={
  load:loadAll,loadCore:loadCore,loadTool:loadTool,runTool:runTool,open:openAdmin,isLoaded:function(){return loaded;},isCoreLoaded:function(){return coreLoaded;},modules:function(){return scripts.slice();},coreModules:function(){return coreScripts.slice();}
};
setup();
})();
