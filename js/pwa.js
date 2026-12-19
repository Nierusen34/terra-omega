(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp||{};
var core=window.TerraOmegaCore;
var showToast=core&&core.showToast?core.showToast:function(){};
var deferredPrompt=null;
var registration=null;
var refreshing=false;
var updatePending=null;
var lastAutomaticUpdate=0;
var UPDATE_INTERVAL=60000;

function standalone(){
  return window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone===true;
}
function ios(){
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
}
function installButton(){
  var old=document.getElementById("pwaInstallBtn");
  if(old)return old;
  var host=document.querySelector(".topbar-actions");
  if(!host)return null;
  var button=document.createElement("button");
  button.id="pwaInstallBtn";
  button.type="button";
  button.className="pwa-install-btn";
  button.hidden=true;
  button.textContent="⬇ App";
  button.title="Instalar Terra Omega neste dispositivo";
  var separator=host.querySelector(".topbar-separator");
  host.insertBefore(button,separator||null);
  button.addEventListener("click",install);
  return button;
}
function statusPill(){
  var node=document.getElementById("pwaNetworkStatus");
  if(node)return node;
  node=document.createElement("div");
  node.id="pwaNetworkStatus";
  node.className="pwa-network-status";
  node.setAttribute("role","status");
  node.hidden=true;
  node.textContent="◌ Offline · dados em cache; fichas oficiais exigem conexão";
  document.body.appendChild(node);
  return node;
}
function updateBanner(){
  var node=document.getElementById("pwaUpdateBanner");
  if(node)return node;
  node=document.createElement("div");
  node.id="pwaUpdateBanner";
  node.className="pwa-update-banner";
  node.hidden=true;
  node.innerHTML='<span><strong>Nova versão do Terra Omega disponível</strong><small>Atualize quando for conveniente.</small></span><button id="pwaUpdateApply" type="button">Atualizar</button><button id="pwaUpdateLater" type="button" aria-label="Fechar">Depois</button>';
  document.body.appendChild(node);
  node.querySelector("#pwaUpdateApply").addEventListener("click",applyUpdate);
  node.querySelector("#pwaUpdateLater").addEventListener("click",function(){node.hidden=true;});
  return node;
}
function showUpdate(){updateBanner().hidden=false;}
function applyUpdate(){
  if(!registration||!registration.waiting)return;
  refreshing=true;
  registration.waiting.postMessage({type:"SKIP_WAITING"});
}
function syncInstall(){
  var button=installButton();
  if(!button)return;
  if(standalone()){button.hidden=true;return;}
  button.hidden=!(deferredPrompt||ios());
}
async function install(){
  if(standalone())return;
  if(deferredPrompt){
    deferredPrompt.prompt();
    var choice=await deferredPrompt.userChoice.catch(function(){return null;});
    if(choice&&choice.outcome==="accepted") showToast("Instalação do Terra Omega iniciada.","success",3500);
    deferredPrompt=null;
    syncInstall();
    return;
  }
  if(ios()){
    showToast("No iPhone/iPad: toque em Compartilhar e depois em “Adicionar à Tela de Início”.","info",6500);
  }
}
function setDisabled(selector,offline){
  document.querySelectorAll(selector).forEach(function(node){
    if(offline){
      if(!node.disabled)node.dataset.pwaWasEnabled="1";
      node.disabled=true;
      node.setAttribute("aria-disabled","true");
      node.title="Requer conexão com a internet";
    }else if(node.dataset.pwaWasEnabled==="1"){
      node.disabled=false;
      delete node.dataset.pwaWasEnabled;
      node.removeAttribute("aria-disabled");
    }
  });
}
function syncNetwork(){
  var offline=!navigator.onLine;
  document.body.classList.toggle("pwa-offline",offline);
  var pill=statusPill();
  pill.hidden=!offline;
  setDisabled("#publishBtn,#adminLoginBtn,[data-admin-action='publish'],#backupExportComplete,#backupExportPublicJson",offline);
  document.dispatchEvent(new CustomEvent("terra-omega:network-changed",{detail:{online:!offline}}));
}
function checkUpdate(force){
  if(!registration||!navigator.onLine)return Promise.resolve();
  if(updatePending)return updatePending;
  if(!force&&Date.now()-lastAutomaticUpdate<UPDATE_INTERVAL)return Promise.resolve();
  lastAutomaticUpdate=Date.now();
  var pending=registration.update().finally(function(){
    if(updatePending===pending)updatePending=null;
  });
  updatePending=pending;
  return pending;
}
async function register(){
  if(!("serviceWorker" in navigator))return;
  try{
    registration=await navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"});
    if(registration.waiting&&navigator.serviceWorker.controller)showUpdate();

    registration.addEventListener("updatefound",function(){
      var worker=registration.installing;
      if(!worker)return;
      worker.addEventListener("statechange",function(){
        if(worker.state==="installed"&&navigator.serviceWorker.controller)showUpdate();
      });
    });

    navigator.serviceWorker.addEventListener("controllerchange",function(){
      if(refreshing)location.reload();
    });

    // register already checks for updates.
    lastAutomaticUpdate=Date.now();
  }catch(error){
    console.warn("Terra Omega PWA:",error);
  }
}
function setup(){
  document.documentElement.classList.toggle("pwa-standalone",standalone());
  installButton();
  statusPill();
  updateBanner();
  syncInstall();
  syncNetwork();
  register();
  window.addEventListener("online",function(){syncNetwork();checkUpdate(true).catch(function(){});});
  window.addEventListener("focus",function(){checkUpdate(false).catch(function(){});});
  window.addEventListener("offline",syncNetwork);
  window.addEventListener("appinstalled",function(){
    deferredPrompt=null;
    syncInstall();
    showToast("Terra Omega instalado neste dispositivo.","success",4000);
  });
  document.addEventListener("visibilitychange",function(){
    if(document.visibilityState==="visible"&&navigator.onLine&&registration){
      checkUpdate(false).catch(function(){});
    }
  });
  var observer=new MutationObserver(function(){
    if(!navigator.onLine)setDisabled("#publishBtn,#adminLoginBtn,[data-admin-action='publish'],#backupExportComplete,#backupExportPublicJson",true);
  });
  var admin=document.getElementById("adminPanel");
  if(admin)observer.observe(admin,{childList:true,subtree:true});
}
window.addEventListener("beforeinstallprompt",function(event){
  event.preventDefault();
  deferredPrompt=event;
  syncInstall();
});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup);
else setup();

window.TerraOmegaApp.pwa={
  isStandalone:standalone,
  isOnline:function(){return navigator.onLine;},
  registration:function(){return registration;},
  checkUpdate:function(){return checkUpdate(true);}
};
})();