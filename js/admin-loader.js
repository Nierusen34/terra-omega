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

var promise=null;
var loaded=false;
var pendingScripts=new Map();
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
function preloadScripts(){
  return scripts.filter(src=>!existingScript(src)).map(function(src){
    var link=document.createElement("link");link.rel="preload";link.as="script";link.href=src;
    document.head.appendChild(link);return link;
  });
}
function detachBootstrap(){
  var button=document.getElementById("adminPanelBtn");
  if(button)button.removeEventListener("click",openAdmin);
}
async function loadAll(){
  if(loaded)return window.TerraOmegaApp;
  if(promise)return promise;
  promise=(async function(){
    document.documentElement.classList.add("admin-loading");
    var hints=preloadScripts();
    try{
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
    if(authenticated())await loadAll();
    else{await loadScript("js/admin-panel.js");detachBootstrap();}
    if(window.TerraOmegaApp.adminPanel)window.TerraOmegaApp.adminPanel.open();
  }catch(error){
    var core=window.TerraOmegaCore;
    if(core&&core.showToast)core.showToast("Não foi possível abrir a Administração. Tente novamente.","error",5000);
  }finally{
    if(button){button.disabled=false;delete button.dataset.loading;}
  }
}
function warmAuthenticated(){if(authenticated()&&!loaded)loadAll().catch(function(){});}
function setup(){
  var button=document.getElementById("adminPanelBtn");
  if(button)button.addEventListener("click",openAdmin);
  // backend-client dispatches auth-changed without detail.
  document.addEventListener("terra-omega:auth-changed",warmAuthenticated);
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",warmAuthenticated,{once:true});
  else queueMicrotask(warmAuthenticated);
}
window.TerraOmegaApp.adminLoader={
  load:loadAll,open:openAdmin,isLoaded:function(){return loaded;},modules:function(){return scripts.slice();}
};
setup();
})();
