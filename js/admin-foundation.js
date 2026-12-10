(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp || {};

function normalize(value){
  return String(value == null ? "" : value)
    .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

function slugify(value){
  return normalize(value)
    .replace(/['’]/g,"")
    .replace(/[^a-z0-9]+/g,"-")
    .replace(/^-+|-+$/g,"")
    .slice(0,100);
}

function unique(values){
  return [...new Set((values || []).map(function(value){ return String(value || "").trim(); }).filter(Boolean))];
}

function createSelection(options){
  options=options || {};
  var selected=new Set();
  var listeners=new Set();

  function emit(){
    var snapshot=api.values();
    listeners.forEach(function(listener){
      try{ listener(snapshot); }catch(error){ console.error(error); }
    });
    if(options.eventName){
      document.dispatchEvent(new CustomEvent(options.eventName,{detail:{values:snapshot}}));
    }
  }

  var api={
    has:function(id){ return selected.has(String(id || "")); },
    toggle:function(id,force){
      id=String(id || "");
      if(!id) return api.values();
      var shouldAdd=force===undefined ? !selected.has(id) : !!force;
      if(shouldAdd) selected.add(id); else selected.delete(id);
      emit();
      return api.values();
    },
    add:function(ids){ unique(Array.isArray(ids)?ids:[ids]).forEach(function(id){ selected.add(id); });emit();return api.values(); },
    remove:function(ids){ unique(Array.isArray(ids)?ids:[ids]).forEach(function(id){ selected.delete(id); });emit();return api.values(); },
    replace:function(ids){ selected=new Set(unique(ids));emit();return api.values(); },
    clear:function(){ if(!selected.size) return []; selected.clear();emit();return []; },
    values:function(){ return Array.from(selected); },
    size:function(){ return selected.size; },
    subscribe:function(listener){ if(typeof listener==="function") listeners.add(listener);return function(){listeners.delete(listener);}; }
  };
  return api;
}

function filterRows(rows,options){
  options=options || {};
  var term=normalize(options.search);
  var fields=Array.isArray(options.fields) ? options.fields : [];
  var predicates=Array.isArray(options.predicates) ? options.predicates : [];

  return (Array.isArray(rows)?rows:[]).filter(function(row){
    if(term){
      var hay=fields.map(function(field){
        var value=typeof field==="function" ? field(row) : row && row[field];
        return Array.isArray(value) ? value.join(" ") : value;
      }).join(" ");
      if(normalize(hay).indexOf(term)===-1) return false;
    }
    return predicates.every(function(predicate){ return typeof predicate!=="function" || predicate(row); });
  });
}

// Opt-in presentation primitives. Editors retain ownership of data and persistence.
function createTabs(root,initial){
  var list=root.querySelector("[data-ew-tablist]");
  if(!list)throw Error("Editorial: lista de abas ausente.");
  var tabs=Array.from(list.querySelectorAll("[data-ew-tab]"));
  var panels=Array.from(root.querySelectorAll("[data-ew-panel]"));
  var keys=tabs.map(tab=>tab.dataset.ewTab);
  var panelKeys=panels.map(panel=>panel.dataset.ewPanel);
  if(!keys.length||keys.some(key=>!key)||new Set(keys).size!==keys.length||
     panels.length!==tabs.length||keys.some(key=>panelKeys.filter(value=>value===key).length!==1)||
     [...tabs,...panels].some(node=>!node.id||document.getElementById(node.id)!==node)||
     new Set([...tabs,...panels].map(node=>node.id)).size!==tabs.length+panels.length||
     tabs.some(tab=>tab.tagName!=="BUTTON"))throw Error("Editorial: abas e painéis precisam de IDs únicos e correspondentes.");
  var current=null;
  list.setAttribute("role","tablist");
  tabs.forEach(function(tab){
    var panel=panels.find(p=>p.dataset.ewPanel===tab.dataset.ewTab);
    tab.type="button";tab.setAttribute("role","tab");tab.setAttribute("aria-controls",panel.id);
    panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby",tab.id);
  });
  function select(key,focus){
    var tab=tabs.find(t=>t.dataset.ewTab===key&&!t.disabled);
    if(!tab)return false;
    current=key;
    tabs.forEach(t=>{var active=t===tab;t.setAttribute("aria-selected",String(active));t.tabIndex=active?0:-1;});
    panels.forEach(p=>{p.hidden=p.dataset.ewPanel!==key;});
    if(focus)tab.focus();
    return true;
  }
  function click(event){
    var tab=event.target.closest("[data-ew-tab]");
    if(tabs.includes(tab))select(tab.dataset.ewTab,false);
  }
  function keyboard(event){
    var tab=event.target.closest("[data-ew-tab]");
    var enabled=tabs.filter(t=>!t.disabled);
    var index=enabled.indexOf(tab);
    if(index<0)return;
    var next;
    switch(event.key){
      case "ArrowRight":next=enabled[(index+1)%enabled.length];break;
      case "ArrowLeft":next=enabled[(index+enabled.length-1)%enabled.length];break;
      case "Home":next=enabled[0];break;
      case "End":next=enabled[enabled.length-1];break;
      default:return;
    }
    event.preventDefault();select(next.dataset.ewTab,true);
  }
  if(!select(initial,false)){
    var first=tabs.find(tab=>!tab.disabled);
    if(first)select(first.dataset.ewTab,false);
    else throw Error("Editorial: nenhuma aba disponível.");
  }
  list.addEventListener("click",click);
  list.addEventListener("keydown",keyboard);
  return {select:select,current:()=>current,destroy:function(){list.removeEventListener("click",click);list.removeEventListener("keydown",keyboard);}};
}

// Snapshots are supplied by each editor after hydration and canonical normalization.
// No storage, network, publish or access to confidential fields is performed here.
function createDraftTracker(snapshot,onChange){
  if(typeof snapshot!=="function")throw Error("Editorial: snapshot obrigatório.");
  var baseline,ready=false;
  function dirty(){return ready&&JSON.stringify(snapshot())!==baseline;}
  function notify(){var changed=dirty();if(typeof onChange==="function")onChange(changed);return changed;}
  function reset(){baseline=JSON.stringify(snapshot());ready=true;return notify();}
  return {reset:reset,isDirty:dirty,refresh:notify};
}

function setEditorialStatus(node,state,message){
  if(!node||!["idle","dirty","saving","saved","error"].includes(state))return false;
  node.dataset.state=state;
  node.setAttribute("role","status");
  node.setAttribute("aria-live","polite");
  node.textContent=String(message==null?"":message);
  return true;
}

// Shared navigation and confirmation; editors own their draft, auth and lifecycle.
function confirmDiscard(options){
  if(options.busy)return false;
  if(!options.dirty){options.next();return true;}
  window.TerraOmegaCore.showConfirm("Descartar alterações não salvas?",options.message||
    "As alterações não salvas serão descartadas. Os dados já salvos permanecerão intactos.",function(){
    if(options.valid())options.next();
  },"Descartar e continuar");
  return false;
}
function returnToCentral(close){
  var app=window.TerraOmegaApp,b=app.backend;
  if(!b||!b.isAuthenticated||!b.isAuthenticated())return;
  close();
  if(app.adminPanel&&app.adminPanel.open)app.adminPanel.open();
}
function bindCentralReturn(root,leave,close){
  var button=root.querySelector("[data-ew-central]");
  if(button)button.addEventListener("click",function(){leave(function(){returnToCentral(close);});});
}
function bindTabScroll(root,bodySelector){
  var list=root.querySelector("[data-ew-tablist]"),body=root.querySelector(bodySelector);
  if(!list||!body)return;
  function reset(){body.scrollTop=0;}
  list.addEventListener("click",reset);
  list.addEventListener("keydown",function(e){if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key))reset();});
}
// Text-only projection: never copy markup or private sections.
function publicSheetProjection(visibility,sections){
  if(visibility!=="public")return [];
  return (sections||[]).filter(section=>section.visibility==="public").map(section=>({title:String(section.title||"").trim(),text:String(section.text||"").trim()}));
}
window.TerraOmegaApp.adminFoundation={
  normalize:normalize,
  slugify:slugify,
  unique:unique,
  createSelection:createSelection,
  filterRows:filterRows,
  createTabs:createTabs,
  createDraftTracker:createDraftTracker,
  setEditorialStatus:setEditorialStatus,
  confirmDiscard:confirmDiscard,
  returnToCentral:returnToCentral,
  bindCentralReturn:bindCentralReturn,
  bindTabScroll:bindTabScroll,
  publicSheetProjection:publicSheetProjection
};

document.dispatchEvent(new CustomEvent("terra-omega:admin-foundation-ready"));
})();