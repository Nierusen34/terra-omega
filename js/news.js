(function(){
"use strict";
var publications={farol:"O Farol de Vanguard",vbn:"Vanguard Broadcasting Network",cais:"O Diário do Cais",sentinela:"A Sentinela Dourada"};
var categories={cidade:"Cidade",seguranca:"Segurança",politica:"Política",cultura:"Cultura",economia:"Economia",transporte:"Transporte",mundo:"Mundo"};
function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function nonblank(v){return typeof v==="string"&&v.trim().length>0;}
function validDate(v){
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  var d=new Date(v+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
function approvedArticles(records){
  var seen=new Set();
  return (Array.isArray(records)?records:[]).filter(function(a){
    if(!a||a.status!=="published"||a.visibility!=="public"||!nonblank(a.id)||
       !own(publications,a.publication)||!own(categories,a.category)||!validDate(a.date)||
       !nonblank(a.title)||!nonblank(a.summary)||!Array.isArray(a.body)||
       !a.body.length||!a.body.every(nonblank)||!nonblank(a.source)||seen.has(a.id))return false;
    seen.add(a.id);return true;
  }).slice().sort(function(a,b){return b.date.localeCompare(a.date)||a.id.localeCompare(b.id);});
}
function norm(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
function filterArticles(records,query,publication,category){
  var q=norm(query);
  return approvedArticles(records).filter(function(a){
    return (!publication||a.publication===publication)&&(!category||a.category===category)&&
      (!q||norm([a.title,a.summary,publications[a.publication],categories[a.category]].join(" ")).includes(q));
  });
}
function node(tag,cls,value){
  var n=document.createElement(tag);
  if(cls)n.className=cls;
  if(value!==undefined)n.textContent=value;
  return n;
}
function formatDate(date){return date.split("-").reverse().join("/");}
function drawArticles(){
  var root=document.getElementById("newsArticles"),status=document.getElementById("newsStatus");
  if(!root||!status)return;
  var data=window.TerraOmegaData||{};
  var records=approvedArticles(data.newsArticles);
  var items=filterArticles(records,document.getElementById("newsSearch").value,document.getElementById("newsPublication").value,document.getElementById("newsCategory").value);
  root.replaceChildren();
  status.textContent=items.length+" "+(items.length===1?"matéria encontrada":"matérias encontradas");
  if(!items.length){
    root.appendChild(node("p","newsroom-empty",records.length?"Nenhuma matéria corresponde aos filtros.":"Nenhuma matéria foi publicada nesta seção. Consulte a agenda anual abaixo."));
    return;
  }
  items.forEach(function(a){
    var article=node("article","newsroom-article");
    article.dataset.newsId=a.id;
    article.appendChild(node("div","newsroom-meta",publications[a.publication]+" · "+categories[a.category]+" · "+formatDate(a.date)));
    article.appendChild(node("h4","",a.title));
    article.appendChild(node("p","",a.summary));
    var details=node("details"),summary=node("summary","","Ler matéria completa");
    details.appendChild(summary);
    a.body.forEach(function(p){details.appendChild(node("p","",p));});
    details.appendChild(node("p","newsroom-meta","Referência editorial: "+a.source));
    article.appendChild(details);root.appendChild(article);
  });
}
function drawCalendar(){
  var root=document.getElementById("newsCalendar");
  if(!root)return;
  root.replaceChildren();
  var records=(window.TerraOmegaData||{}).annualEvents;
  if(!Array.isArray(records))return;
  records.forEach(function(e){
    if(!e||!nonblank(e.name)||!nonblank(e.month)||!nonblank(e.description))return;
    // Canonical annualEvents is the public calendar already shown in Cidade > Eventos.
    if(e.visibility&&e.visibility!=="public")return;
    var article=node("article","newsroom-agenda-card");
    article.appendChild(node("div","newsroom-meta",e.month));
    article.appendChild(node("h4","",e.name));
    article.appendChild(node("p","",e.description));
    root.appendChild(article);
  });
}
function init(){
  var search=document.getElementById("newsSearch");
  if(!search)return;
  search.addEventListener("input",drawArticles);
  ["newsPublication","newsCategory"].forEach(function(id){document.getElementById(id).addEventListener("change",drawArticles);});
  drawArticles();drawCalendar();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
document.addEventListener("terra-omega:runtime-data-loaded",function(){drawArticles();drawCalendar();});
})();
