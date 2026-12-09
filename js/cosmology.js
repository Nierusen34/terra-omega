(function(){
"use strict";
var categories={realidade:"Realidades",mundo:"Mundos e civilizações",dimensao:"Dimensões e planos",entidade:"Entidades cósmicas",fenomeno:"Fenômenos metafísicos",evento:"Acontecimentos cósmicos",editorial:"Referências editoriais"};
var natures={canon:"Cânone Terra Omega",reference:"Referência DC"};
function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function nonblank(v){return typeof v==="string"&&v.trim().length>0;}
function safeRoute(v){return typeof v==="string"&&(/^\/universo\/visao-geral$/.test(v)||/^\/linha-do-tempo\/[a-z0-9-]+$/.test(v));}
function norm(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
function publicRecords(input){
  var seen=new Set();
  return (Array.isArray(input)?input:[]).filter(function(r){
    if(!r||r.visibility!=="public"||!nonblank(r.id)||seen.has(r.id)||!own(categories,r.category)||!own(natures,r.nature)||!nonblank(r.title)||!nonblank(r.description)||!nonblank(r.source)||!safeRoute(r.route))return false;
    seen.add(r.id);return true;
  }).map(function(r){return {id:r.id,title:r.title,category:r.category,nature:r.nature,description:r.description,source:r.source,route:r.route};});
}
function filterRecords(records,query,nature,category){
  var q=norm(query);
  return records.filter(function(r){return (!nature||r.nature===nature)&&(!category||r.category===category)&&(!q||norm([r.title,r.description,categories[r.category],natures[r.nature]].join(" ")).includes(q));});
}
function node(tag,cls,value){var n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
var records=[],loaded=false;
function draw(){
  if(!loaded)return;
  var root=document.getElementById("cosmologyResults"),status=document.getElementById("cosmologyStatus");
  if(!root||!status)return;
  var items=filterRecords(records,document.getElementById("cosmologySearch").value,document.getElementById("cosmologyStatusFilter").value,document.getElementById("cosmologyCategory").value);
  root.replaceChildren();
  status.textContent=items.length+" de "+records.length+" registros documentados";
  if(!items.length){root.appendChild(node("p","newsroom-empty","Nenhum registro documentado corresponde aos filtros."));return;}
  items.forEach(function(r){
    var card=node("article","cosmology-record");card.dataset.nature=r.nature;card.dataset.cosmologyId=r.id;
    card.appendChild(node("div","newsroom-meta",natures[r.nature]+" · "+categories[r.category]));
    card.appendChild(node("h3","",r.title));card.appendChild(node("p","",r.description));
    card.appendChild(node("span","cosmology-source","Fonte: "+r.source));
    var a=node("a","","Consultar fonte no dossiê →");a.href="#"+r.route;card.appendChild(a);
    root.appendChild(card);
  });
}
function load(){
  fetch("./data/cosmology.json").then(function(response){if(!response.ok)throw Error("Arquivo indisponível");return response.json();}).then(function(data){
    if(!data||data.schemaVersion!==1||!Array.isArray(data.records))throw Error("Arquivo inválido");
    records=publicRecords(data.records);loaded=true;draw();
  }).catch(function(){
    var status=document.getElementById("cosmologyStatus"),root=document.getElementById("cosmologyResults");
    if(status)status.textContent="Não foi possível carregar o arquivo cosmológico.";
    if(root){root.replaceChildren();var retry=node("button","newsroom-link","Tentar novamente");retry.type="button";retry.addEventListener("click",function(){retry.disabled=true;load();});root.appendChild(retry);}
  });
}
function init(){
  var search=document.getElementById("cosmologySearch");if(!search)return;
  search.addEventListener("input",draw);
  ["cosmologyStatusFilter","cosmologyCategory"].forEach(function(id){document.getElementById(id).addEventListener("change",draw);});
  load();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
