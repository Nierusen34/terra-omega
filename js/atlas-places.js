(function(){
"use strict";
function norm(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
function array(v){return Array.isArray(v)?v:[];}
function publicLocation(v){return v&&(!Object.prototype.hasOwnProperty.call(v,"visibility")||v.visibility==="public");}
function nonblank(v){return typeof v==="string"&&v.trim().length>0;}
function slug(v){return norm(v).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");}
function collectPlaces(data){
  data=data||{};
  var rows=[],seen=new Set();
  function add(p,area,id,areaKey){
    if(!publicLocation(p)||!nonblank(p.name))return;
    var key=areaKey+":"+norm(p.name);
    if(seen.has(key))return;
    seen.add(key);
    var name=norm(p.name);
    // Explicit public relations only; never index notes, spoiler fields or private records.
    var organizations=array(data.organizations).filter(function(o){
      return o&&o.visibility==="public"&&nonblank(o.name)&&nonblank(o.id)&&array(o.relatedLocations).some(function(v){return norm(v)===name;});
    }).map(function(o){return {id:o.id,name:o.name};});
    var events=array(data.timeline).flatMap(function(g){return array(g&&g.items).concat(array(g&&g.events));}).filter(function(e){
      return e&&e.visibility==="public"&&nonblank(e.id)&&array(e.locations).some(function(v){return norm(v)===name;});
    }).map(function(e){return {id:e.id,name:e.title||e.year||"Acontecimento registrado"};});
    rows.push({key:key,name:p.name,kind:nonblank(p.kind)?p.kind:"Local",description:nonblank(p.description)?p.description:"",area:area,areaKey:areaKey,districtId:id,organizations:organizations,events:events});
  }
  array(data.districts).forEach(function(d){
    if(!publicLocation(d)||!nonblank(d.id)||!nonblank(d.name))return;
    array(d.pointsOfInterest).forEach(function(p){add(p,d.name,d.id,d.id);});
  });
  array(data.strategicSites).forEach(function(p){if(p)add(p,nonblank(p.area)?p.area:"Vanguard Bay",null,"strategic");});
  return rows.sort(function(a,b){return a.area.localeCompare(b.area,"pt-BR")||a.name.localeCompare(b.name,"pt-BR");});
}
function filterPlaces(rows,query,area,kind){
  var q=norm(query);
  return rows.filter(function(p){
    return (!area||area===p.areaKey)&&(!kind||kind===p.kind)&&(!q||norm([p.name,p.kind,p.area,p.description].join(" ")).includes(q));
  });
}
function node(tag,cls,value){
  var n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;
}
function link(label,route){var a=node("a","",label);a.href="#"+route;return a;}
function options(select,rows,empty){
  var previous=select.value;select.replaceChildren();
  var first=node("option","",empty);first.value="";select.appendChild(first);
  rows.forEach(function(row){var o=node("option","",row[1]);o.value=row[0];select.appendChild(o);});
  if(rows.some(function(r){return r[0]===previous;}))select.value=previous;
}
var rows=[];
function draw(){
  var root=document.getElementById("atlasPlaceResults"),status=document.getElementById("atlasPlaceStatus");
  if(!root||!status)return;
  var items=filterPlaces(rows,document.getElementById("atlasPlaceSearch").value,document.getElementById("atlasPlaceDistrict").value,document.getElementById("atlasPlaceKind").value);
  status.textContent=items.length+" de "+rows.length+" locais públicos";
  root.replaceChildren();
  if(!items.length){root.appendChild(node("p","newsroom-empty","Nenhum local corresponde aos filtros."));return;}
  items.forEach(function(p){
    var card=node("article","atlas-place-card");card.dataset.placeKey=p.key;
    card.appendChild(node("div","newsroom-meta",p.kind+" · "+p.area));
    card.appendChild(node("h3","",p.name));
    if(p.description)card.appendChild(node("p","",p.description));
    var links=node("div","atlas-place-links");
    links.appendChild(link(p.districtId?"Consultar distrito →":"Consultar locais estratégicos →",p.districtId?"/distritos/"+slug(p.districtId):"/cidade/distritos"));
    if(p.organizations.length){links.appendChild(node("strong","","Organizações relacionadas"));p.organizations.forEach(function(o){links.appendChild(link(o.name,"/organizacoes/"+slug(o.id)));});}
    if(p.events.length){links.appendChild(node("strong","","Acontecimentos relacionados"));p.events.forEach(function(e){links.appendChild(link(e.name,"/linha-do-tempo/"+slug(e.id)));});}
    card.appendChild(links);root.appendChild(card);
  });
}
function refresh(){
  rows=collectPlaces(window.TerraOmegaData||{});
  var areas=new Map(),kinds=new Set();
  rows.forEach(function(p){areas.set(p.areaKey,p.areaKey==="strategic"?"Locais estratégicos":p.area);kinds.add(p.kind);});
  options(document.getElementById("atlasPlaceDistrict"),[...areas].sort(function(a,b){return a[1].localeCompare(b[1],"pt-BR");}),"Todas as áreas");
  options(document.getElementById("atlasPlaceKind"),[...kinds].sort(function(a,b){return a.localeCompare(b,"pt-BR");}).map(function(k){return [k,k];}),"Todos os tipos");
  draw();
}
function init(){
  var search=document.getElementById("atlasPlaceSearch");if(!search)return;
  search.addEventListener("input",draw);
  ["atlasPlaceDistrict","atlasPlaceKind"].forEach(function(id){document.getElementById(id).addEventListener("change",draw);});
  document.addEventListener("terra-omega:runtime-data-loaded",refresh);
  refresh();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
