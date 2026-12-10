(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp || {};
var core=window.TerraOmegaCore;
if(!core) throw new Error("Terra Omega: núcleo não carregado antes de js/graph.js");

var showToast=core.showToast;
var showConfirm=core.showConfirm;
var escapeHtml=core.escapeHtml;
var escapeAttr=core.escapeAttr;

var GRAPH_KEY="terraOmega_graph_v3";
var GRAPH_BACKUP_KEY="terraOmega_graph_backup_v3";

var KIND={
  character:{label:"Personagem",icon:"👤",color:"#8b1a1a"},
  team:{label:"Equipe",icon:"🛡️",color:"#286c8f"},
  faction:{label:"Facção",icon:"⚑",color:"#76578d"},
  organization:{label:"Organização",icon:"◆",color:"#a47719"},
  location:{label:"Local",icon:"📍",color:"#3f7f53"},
  event:{label:"Evento",icon:"✦",color:"#a24f2d"},
  custom:{label:"Outro",icon:"●",color:"#3a3028"}
};

var RELATION={
  family:{label:"Família",color:"#c4186f"},
  romance:{label:"Romance",color:"#b33c7a"},
  ally:{label:"Aliado",color:"#0064a8"},
  mentor:{label:"Mentoria",color:"#2586a8"},
  member:{label:"Membro de",color:"#3f7f53"},
  command:{label:"Comando",color:"#a47719"},
  business:{label:"Negócio",color:"#8a6a45"},
  investigation:{label:"Investigação",color:"#607d8b"},
  origin:{label:"Origem",color:"#7a4aff"},
  clone:{label:"Clone",color:"#7a4aff"},
  tension:{label:"Tensão",color:"#cc4444"},
  enemy:{label:"Inimizade",color:"#b51f1f"},
  rivalry:{label:"Rivalidade",color:"#d06b28"},
  other:{label:"Outro",color:"#6f6862"}
};

var legacyCharacterMap={
  oliver:"Oliver Queen",dinah:"Dinah Lance",tristan:"Tristan Queen",
  connor:"Connor Hawke",bruce:"Bruce Wayne",damian:"Damian Wayne",
  jason:"Jason Todd",dick:"Dick Grayson",tim:"Tim Drake",
  mgann:"M'gann M'orzz",conner2:"Conner Kent",mark:"M'ark",
  jonn:"J'onn J'onzz",lobo:"Lobo",riot:"Riot",kendra:"Kendra Saunders"
};

var defaultGraph=(window.TerraOmegaData && window.TerraOmegaData.defaultGraph) || {version:3,quadrants:[],nodes:[],edges:[]};
var publishedGraph=(window.TerraOmegaData && window.TerraOmegaData.graphOverride) || null;
var graphData=null;
var selectedNodeId="";
var selectedEdgeId="";
var graphRelationFilter="all";
var graphEntityFilter="all";
var graphSearch="";
var graphActiveNucleus="all";
var graphSearchPrevious=null;
var graphNucleusViewMode="only";
var visibilityCapability=null;
var graphV3Capability=null;
var graphRevisionCapability=false;
var editorGraphRevision="";
var editorRemovedPrivate=new Set();
var graphAuthEpoch=0;
var GRAPH_SCALE_KEY="terraOmega_graph_scale_v1";
var graphScale=1.3;
var graphPortraitPending=Object.create(null);
var graphPortraitQueue=[];
var graphPortraitActive=0;
var graphPortraitAttempts=Object.create(null);

var editorDraft=null;
var editorMode="nodes";
var editorSelectedId="";
var editorSearch="";
var editorUndoStack=[];
var editorLayoutDrag=null;
var editorTracker=null,editorBusy=false,editorOpenRequest=0,editorRelationFilter="",editorOriginalMaster=new Set(),editorStatusFrame=0;

var graphViewPositions=Object.create(null);
var graphViewDrag=null;
var graphSuppressClickUntil=0;

var graphFocusNodeId="";
var graphFullscreen=false;
var graphFullscreenSnapshot=null;
var graphInspectorCollapsed=false;
var graphViewCenter={x:null,y:null};
var graphPan=null;
var graphTouchPoints=new Map();
var graphPinch=null;
var graphPanSuppressClickUntil=0;

var quickRelationState={
  sourceId:"",
  targetId:"",
  draft:false,
  picking:false
};

function clone(value){ return JSON.parse(JSON.stringify(value)); }
function backend(){ return window.TerraOmegaApp && window.TerraOmegaApp.backend; }
function router(){ return window.TerraOmegaApp && window.TerraOmegaApp.router; }
function privateContent(){ return window.TerraOmegaApp && window.TerraOmegaApp.privateContent; }

function slugify(value){
  var r=router();
  if(r && r.slugify) return r.slugify(value);
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
}

function normalizeVisibility(value){
  var raw=String(value || "public");
  if(raw==="master" || raw==="private") return "master";
  if(raw==="spoiler" || raw==="rumor" || raw==="restricted") return "spoiler";
  return "public";
}

function normalizeKind(value){
  return KIND[value] ? value : "custom";
}

function normalizeRelation(value){
  return RELATION[value] ? value : "other";
}

function edgeId(edge,index){
  return String(edge && edge.id || ("edge-"+(index+1)));
}

function normalizeGraph(graph){
  graph=clone(graph || {version:3,nuclei:[],quadrants:[],nodes:[],edges:[]});
  graph.version=3;
  graph.quadrants=Array.isArray(graph.quadrants) ? graph.quadrants : [];

  var rawNuclei=Array.isArray(graph.nuclei) && graph.nuclei.length
    ? graph.nuclei
    : graph.quadrants.map(function(q){
        return {id:q.id,label:q.title || q.id,color:q.color || "#6f6862"};
      });
  var seenNuclei=new Set();
  graph.nuclei=rawNuclei.map(function(item,index){
    item=item||{};
    return {
      id:String(item.id || ("nucleus-"+(index+1))).trim(),
      label:String(item.label || item.title || item.id || ("Núcleo "+(index+1))).trim(),
      color:/^#[0-9a-f]{6}$/i.test(String(item.color||"")) ? String(item.color) : "#6f6862"
    };
  }).filter(function(item){
    if(!item.id || seenNuclei.has(item.id)) return false;
    seenNuclei.add(item.id);
    return true;
  });

  var nucleusIds=new Set(graph.nuclei.map(function(item){return item.id;}));
  // Preserve older private memberships without modifying the vault.
  var legacyNucleusIds={wayne:"gotham",marciano:"martian",lobo:"lobo-cadmus"};
  function compatibleNucleusId(id){
    id=String(id||"").trim();
    return nucleusIds.has(id)?id:(legacyNucleusIds[id]||id);
  }
  function inferredNuclei(node){
    var x=Number(node && node.x),y=Number(node && node.y);
    if(!Number.isFinite(x)||!Number.isFinite(y)) return [];
    var q=graph.quadrants.find(function(row){
      return x>=Number(row.x)&&x<=Number(row.x)+Number(row.w)&&
        y>=Number(row.y)&&y<=Number(row.y)+Number(row.h);
    });
    return q && nucleusIds.has(q.id) ? [q.id] : [];
  }

  graph.nodes=(Array.isArray(graph.nodes) ? graph.nodes : []).map(function(node,index){
    var legacy=legacyCharacterMap[node.id] || "";
    var kind=normalizeKind(node.kind || (legacy ? "character" : "custom"));
    var ref=String(node.ref || legacy || "");
    var hadNuclei=Array.isArray(node.nuclei);
    var nuclei=hadNuclei
      ? [...new Set(node.nuclei.map(compatibleNucleusId).filter(function(id){return nucleusIds.has(id);}))].slice(0,100)
      : inferredNuclei(node);
    return {
      id:String(node.id || ("node-"+(index+1))),
      label:String(node.label || node.id || "ENTIDADE"),
      subtitle:String(node.subtitle || ref || ""),
      kind:kind,
      ref:ref,
      route:String(node.route || ""),
      icon:String(node.icon || ""),
      mediaMode:["none","character","library","url"].includes(node.mediaMode)
        ? node.mediaMode
        : (kind==="character" && ref ? "character" : "none"),
      mediaId:String(node.mediaId || ""),
      mediaUrl:/^https:\/\//i.test(String(node.mediaUrl || "")) ? String(node.mediaUrl) : "",
      mediaFraming:{
        fit:node.mediaFraming && node.mediaFraming.fit==="contain" ? "contain" : "cover",
        x:Number.isFinite(Number(node.mediaFraming && node.mediaFraming.x)) ? Math.max(0,Math.min(100,Number(node.mediaFraming.x))) : 50,
        y:Number.isFinite(Number(node.mediaFraming && node.mediaFraming.y)) ? Math.max(0,Math.min(100,Number(node.mediaFraming.y))) : 24,
        zoom:Number.isFinite(Number(node.mediaFraming && node.mediaFraming.zoom)) ? Math.max(.5,Math.min(2.5,Number(node.mediaFraming.zoom))) : 1
      },
      x:Number.isFinite(Number(node.x)) ? Number(node.x) : 500,
      y:Number.isFinite(Number(node.y)) ? Number(node.y) : 360,
      color:/^#[0-9a-f]{6}$/i.test(String(node.color || "")) ? String(node.color) : KIND[kind].color,
      r:Number.isFinite(Number(node.r)) ? Math.max(18,Math.min(120,Number(node.r))) : 38,
      visibility:normalizeVisibility(node.visibility),
      nuclei:nuclei
    };
  });

  graph.edges=(Array.isArray(graph.edges) ? graph.edges : []).map(function(edge,index){
    return {
      id:edgeId(edge,index),
      from:String(edge.from || ""),
      to:String(edge.to || ""),
      type:normalizeRelation(edge.type),
      label:String(edge.label || ""),
      note:String(edge.note || ""),
      strength:Number.isFinite(Number(edge.strength)) ? Math.max(1,Math.min(5,Number(edge.strength))) : 3,
      directed:edge.directed===true,
      visibility:normalizeVisibility(edge.visibility)
    };
  });

  return graph;
}

function graphNucleus(id,source){
  var graph=source || graphData;
  return graph && Array.isArray(graph.nuclei)
    ? graph.nuclei.find(function(item){return item && item.id===id;}) || null
    : null;
}

// Display-only layouts. Never use projected coordinates when saving the graph.
function projectGraphLayout(graph,mode,rootId,activeNucleus,depth,relationType,compactMobile){
  if(mode==="published")return graph;
  var nodes=graph.nodes||[],edges=graph.edges||[],byId=new Map(nodes.map(n=>[n.id,n]));
  var zones=[],positions=new Map();
  var cmp=(a,b)=>String(a.label).localeCompare(String(b.label),"pt-BR")||String(a.id).localeCompare(String(b.id));
  var maxRadius=Math.max(38,...nodes.map(n=>Number(n.r)||38));
  var stepX=Math.max(240,maxRadius*2+50),stepY=Math.max(154,maxRadius*2+60);
  if(mode==="compact"){
    // Fit only the selected scope; place unlinked entities beside the linked ones,
    // never at their distant staging coordinates. This is a display projection.
    var linkedIds=new Set(edges.flatMap(e=>[e.from,e.to]));
    var primary=n=>activeNucleus==="all"||(n.nuclei||[]).includes(activeNucleus);
    var ordered=nodes.slice().sort((a,b)=>Number(primary(b))-Number(primary(a))||Number(linkedIds.has(b.id))-Number(linkedIds.has(a.id))||cmp(a,b));
    var columns=Math.min(ordered.length||1,compactMobile?2:Math.max(2,Math.min(4,Math.ceil(Math.sqrt(ordered.length)))));
    var sx=Math.max(166,maxRadius*2+36),sy=Math.max(126,maxRadius*2+48);
    for(var i=0;i<ordered.length;i++){
      var row=Math.floor(i/columns),rowCount=Math.min(columns,ordered.length-row*columns);
      positions.set(ordered[i].id,{x:Math.round((i%columns-(rowCount-1)/2)*sx),y:row*sy});
    }
    optimizeLocalGraphLayout(ordered,edges,positions,primary,linkedIds);
    return {...graph,quadrants:[],nodes:nodes.map(n=>({...n,...positions.get(n.id)}))};
  }
  if(mode==="individual"){
    var root=byId.get(rootId);
    if(!root)return {...graph,nodes:[],edges:[],quadrants:[]};
    depth=Math.max(1,Math.min(3,Number(depth)||1));
    var reach=graphTraversal(graph,rootId,depth,relationType).distances;
    var direct=edges.filter(e=>reach.has(e.from)&&reach.has(e.to)&&(relationType==="all"||!relationType||e.type===relationType)&&(depth>1||e.from===rootId||e.to===rootId));
    var neighbors=nodes.filter(n=>n.id!==rootId&&reach.has(n.id)).sort((a,b)=>reach.get(a.id)-reach.get(b.id)||cmp(a,b));
    positions.set(rootId,{x:0,y:0});
    var ring=1;
    for(var level=1;level<=depth;level++){
      var members=neighbors.filter(n=>reach.get(n.id)===level),index=0;
      while(index<members.length){
        var count=Math.min(ring*7,members.length-index),radius=Math.max(280,stepX*1.16)*ring;
        for(var j=0;j<count;j++){
          var angle=-Math.PI/2+2*Math.PI*j/count;
          positions.set(members[index++].id,{x:Math.round(radius*Math.cos(angle)),y:Math.round(radius*Math.sin(angle))});
        }
        ring++;
      }
    }
    return {...graph,quadrants:[],nodes:[root,...neighbors].map(n=>({...n,...positions.get(n.id)})),edges:direct};
  }
  var groups=[];
  if(mode==="nuclei"){
    var defs=new Map((graph.nuclei||[]).map(n=>[n.id,n])),buckets=new Map();
    nodes.forEach(n=>{
      var memberships=n.nuclei||[];
      var id=memberships.includes(activeNucleus)?activeNucleus:memberships.find(id=>defs.has(id))||"__ungrouped";
      if(!buckets.has(id))buckets.set(id,[]);
      buckets.get(id).push(n);
    });
    (graph.nuclei||[]).forEach(n=>{if(buckets.has(n.id))groups.push({id:n.id,title:n.label,color:n.color,nodes:buckets.get(n.id)});});
    if(buckets.has("__ungrouped"))groups.push({id:"__ungrouped",title:"Sem núcleo cadastrado",color:"#6f6862",nodes:buckets.get("__ungrouped")});
  }else{
    var adjacent=new Map(nodes.map(n=>[n.id,[]]));
    edges.forEach(e=>{if(adjacent.has(e.from)&&adjacent.has(e.to)){adjacent.get(e.from).push(e.to);adjacent.get(e.to).push(e.from);}});
    var seen=new Set(),isolated=[],components=[];
    nodes.slice().sort(cmp).forEach(n=>{
      if(seen.has(n.id))return;
      if(!adjacent.get(n.id).length){seen.add(n.id);isolated.push(n);return;}
      var queue=[n.id],component=[];seen.add(n.id);
      for(var i=0;i<queue.length;i++){
        var id=queue[i];component.push(byId.get(id));
        adjacent.get(id).forEach(other=>{if(!seen.has(other)){seen.add(other);queue.push(other);}});
      }
      components.push(component);
    });
    components.sort((a,b)=>b.length-a.length||cmp(a[0],b[0]));
    components.forEach((members,i)=>groups.push({id:"component-"+i,title:"Rede conectada "+(i+1),color:"#77736e",nodes:members}));
    if(isolated.length)groups.push({id:"isolated",title:"Entidades sem relações registradas",color:"#77736e",nodes:isolated});
  }
  var groupColumns=mode==="nuclei"?3:1,insideColumns=mode==="nuclei"?3:8;
  var cellWidth=insideColumns*stepX+56,gap=34,y=30;
  for(var start=0;start<groups.length;start+=groupColumns){
    var batch=groups.slice(start,start+groupColumns),rowHeight=0;
    batch.forEach((group,col)=>{
      var members=mode==="nuclei"?group.nodes.slice().sort(cmp):group.nodes;
      var rows=Math.ceil(members.length/insideColumns);
      var h=88+rows*stepY, x=30+col*(cellWidth+gap);
      zones.push({id:group.id,title:group.title,x:x,y:y,w:cellWidth,h:h,color:group.color||"#6f6862",bg:"rgba(100,100,100,.035)"});
      members.forEach((n,i)=>positions.set(n.id,{x:x+28+stepX*(i%insideColumns+.5),y:y+78+stepY*(Math.floor(i/insideColumns)+.5)}));
      rowHeight=Math.max(rowHeight,h);
    });
    y+=rowHeight+gap;
  }
  return {...graph,quadrants:zones,nodes:nodes.map(n=>({...n,...positions.get(n.id)}))};
}

// Deterministic bounded local layout: penalize crossings, long links and unrelated portraits.
function optimizeLocalGraphLayout(nodes,edges,positions,primary,linkedIds){
  if(nodes.length<3||nodes.length>22||edges.length>60)return;
  var links=edges.filter(e=>positions.has(e.from)&&positions.has(e.to));
  if(!links.length)return;
  var orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  function score(){
    var value=0;
    for(var i=0;i<links.length;i++){
      var e=links[i],a=positions.get(e.from),b=positions.get(e.to),dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
      value+=Math.sqrt(len)*.015;
      for(var n of nodes){
        if(n.id===e.from||n.id===e.to)continue;
        var p=positions.get(n.id),t=((p.x-a.x)*dx+(p.y-a.y)*dy)/(len||1);
        if(t<=0||t>=1)continue;
        if(Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<(Number(n.r)||38)+12)value+=80;
      }
      for(var j=0;j<i;j++){
        var q=links[j];if(e.from===q.from||e.from===q.to||e.to===q.from||e.to===q.to)continue;
        var c=positions.get(q.from),d=positions.get(q.to);
        if(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0)value+=45;
      }
    }
    return value;
  }
  var best=score();
  for(var pass=0;pass<3;pass++){
    var improved=false;
    for(var i=0;i<nodes.length;i++)for(var j=i+1;j<nodes.length;j++){
      var a=nodes[i],b=nodes[j];
      if(primary(a)!==primary(b)||linkedIds.has(a.id)!==linkedIds.has(b.id))continue;
      var pa=positions.get(a.id),pb=positions.get(b.id);
      positions.set(a.id,pb);positions.set(b.id,pa);
      var candidate=score();
      if(candidate+.001<best){best=candidate;improved=true;}
      else{positions.set(a.id,pa);positions.set(b.id,pb);}
    }
    if(!improved)break;
  }
}
// Traversal follows recorded links in either direction; never implies a new relationship.
function graphTraversal(graph,start,maxDepth,relationType){
  var ids=new Set((graph.nodes||[]).map(n=>n.id)),adj=new Map([...ids].map(id=>[id,[]]));
  (graph.edges||[]).forEach(e=>{
    if(!ids.has(e.from)||!ids.has(e.to)||(relationType&&relationType!=="all"&&e.type!==relationType))return;
    adj.get(e.from).push({to:e.to,edge:e.id});adj.get(e.to).push({to:e.from,edge:e.id});
  });
  adj.forEach(rows=>rows.sort((a,b)=>a.to.localeCompare(b.to)||a.edge.localeCompare(b.edge)));
  var distances=new Map(),previous=new Map(),queue=[];
  if(ids.has(start)){distances.set(start,0);queue.push(start);}
  for(var i=0;i<queue.length;i++){
    var id=queue[i],depth=distances.get(id);
    if(depth>=maxDepth)continue;
    adj.get(id).forEach(row=>{if(distances.has(row.to))return;distances.set(row.to,depth+1);previous.set(row.to,{from:id,edge:row.edge});queue.push(row.to);});
  }
  return {distances:distances,previous:previous};
}
function shortestGraphPath(graph,from,to,relationType){
  var result=graphTraversal(graph,from,Infinity,relationType);
  if(!result.distances.has(to))return null;
  var nodeIds=[to],edgeIds=[],at=to;
  while(at!==from){var step=result.previous.get(at);if(!step)return null;edgeIds.unshift(step.edge);at=step.from;nodeIds.unshift(at);}
  return {nodeIds:nodeIds,edgeIds:edgeIds,hops:edgeIds.length};
}

var graphPerspective="nuclei";
var graphDetailedLabels=false;
var graphExploreDepth=1;
var graphPathRequest=null;
var graphPathResult=null;
var graphIndividualRoot="";
var graphPerspectivePositions=new Map();
var graphProjectionCache=null;
function perspectiveKey(){return [graphPerspective,graphActiveNucleus,graphNucleusViewMode,graphPerspective==="individual"?graphIndividualRoot+":"+graphExploreDepth+":"+graphRelationFilter:"",graphSearch?"search:"+graphSearch.toLowerCase():"",graphPathRequest?"path:"+graphPathRequest.from+":"+graphPathRequest.to:"",graphCompactViewport()?"mobile":"desktop"].join("|");}
function projectedView(graph){
  var mode=graphSearch.trim()||graphPathRequest||graphActiveNucleus!=="all"&&graphPerspective!=="individual"?"compact":graphPerspective;
  if(mode==="published")return graph;
  var key=perspectiveKey()+"|"+graph.nodes.map(n=>n.id).join(",")+"|"+graph.edges.map(e=>e.id).join(",");
  if(graphProjectionCache&&graphProjectionCache.source===graphData&&graphProjectionCache.key===key)return graphProjectionCache.view;
  var view=projectGraphLayout(graph,mode,graphIndividualRoot,graphActiveNucleus,graphExploreDepth,graphRelationFilter,graphCompactViewport());
  graphProjectionCache={source:graphData,key:key,view:view};
  return view;
}
function stashPerspectivePositions(){graphPerspectivePositions.set(perspectiveKey(),graphViewPositions);}
function restorePerspectivePositions(){graphViewPositions=graphPerspectivePositions.get(perspectiveKey())||Object.create(null);graphViewDrag=null;graphViewCenter={x:null,y:null};}
function updatePerspectiveControls(){
  var select=document.getElementById("graphPerspective"),rootSelect=document.getElementById("graphIndividualRoot"),wrap=document.getElementById("graphIndividualControl");
  if(select)select.value=graphPerspective;
  if(wrap)wrap.hidden=graphPerspective!=="individual";
  if(rootSelect&&graphPerspective==="individual"){
    var nodes=(graphData?.nodes||[]).filter(registryNodeAllowed).slice().sort((a,b)=>String(a.label).localeCompare(String(b.label),"pt-BR"));
    rootSelect.innerHTML=nodes.map(n=>'<option value="'+escapeAttr(n.id)+'">'+escapeHtml(n.label)+'</option>').join("");
    rootSelect.value=graphIndividualRoot;
  }
}
function setGraphPerspective(mode,rootId){
  graphPathRequest=null;graphPathResult=null;
  graphSearchPrevious=null;graphSearch="";var searchInput=document.getElementById("graphSearch");if(searchInput)searchInput.value="";
  mode=["published","nuclei","general","individual"].includes(mode)?mode:"published";
  stashPerspectivePositions();
  graphPerspective=mode;
  if(mode==="individual"){
    graphActiveNucleus="all";
    var nodes=(graphData?.nodes||[]).filter(registryNodeAllowed),ids=new Set(nodes.map(n=>n.id));
    var connected=(graphData?.edges||[]).find(e=>allowed(e.visibility)&&ids.has(e.from)&&ids.has(e.to));
    graphIndividualRoot=[rootId,selectedNodeId,graphIndividualRoot,connected?.from,nodes[0]?.id].find(id=>ids.has(id))||"";
    selectedNodeId=graphIndividualRoot;selectedEdgeId="";graphFocusNodeId=graphIndividualRoot;
    graphSearch="";graphEntityFilter="all";graphRelationFilter="all";
    var search=document.getElementById("graphSearch"),entity=document.getElementById("graphEntityFilter"),relation=document.getElementById("graphRelationFilter");
    if(search)search.value="";if(entity)entity.value="all";if(relation)relation.value="all";
  }else{
    if(mode==="general"||mode==="published")graphActiveNucleus="all";
    if(mode==="nuclei"&&graphActiveNucleus==="all")graphActiveNucleus=initialGraphNucleus();
    graphFocusNodeId="";selectedNodeId="";selectedEdgeId="";
  }
  restorePerspectivePositions();
  updateNucleusPickerUi();renderGraph();renderInspector();fitGraphView(false);
  return graphPerspective;
}

function authorizedGraph(){
  var base=graphData || {version:3,nuclei:[],quadrants:[],nodes:[],edges:[]};
  var permitted=base.nodes.filter(registryNodeAllowed);
  var permittedIds=new Set(permitted.map(function(node){return node.id;}));
  return {...base,nodes:permitted,edges:base.edges.filter(function(edge){return allowed(edge.visibility)&&permittedIds.has(edge.from)&&permittedIds.has(edge.to);})};
}

function initialGraphNucleus(){var graph=authorizedGraph();return (graph.nuclei||[]).find(n=>graph.nodes.some(node=>(node.nuclei||[]).includes(n.id)))?.id||"all";}
function viewGraph(){
  var base=authorizedGraph();
  if(graphPathRequest&&base.nodes.some(n=>n.id===graphPathRequest.from)&&base.nodes.some(n=>n.id===graphPathRequest.to)){
    var path=shortestGraphPath(base,graphPathRequest.from,graphPathRequest.to,"all");
    var pathIds=new Set(path?path.nodeIds:[graphPathRequest.from,graphPathRequest.to]);
    var edgeIds=new Set(path?path.edgeIds:[]);
    return projectedView({...base,quadrants:[],nodes:base.nodes.filter(n=>pathIds.has(n.id)),edges:base.edges.filter(e=>edgeIds.has(e.id))});
  }
  if(graphSearch.trim()){
    var nodes=visibleNodes(base),ids=new Set(nodes.map(n=>n.id));
    return projectedView({...base,quadrants:[],nodes:nodes,edges:base.edges.filter(e=>ids.has(e.from)&&ids.has(e.to))});
  }
  if(graphActiveNucleus==="all" || !graphNucleus(graphActiveNucleus,base)) return projectedView(base);

  var primaryIds=new Set((base.nodes||[]).filter(function(node){
    return allowed(node.visibility) && Array.isArray(node.nuclei) && node.nuclei.includes(graphActiveNucleus);
  }).map(function(node){return node.id;}));

  var includedIds=new Set(primaryIds);
  if(graphNucleusViewMode==="connections"){
    var visibleIds=new Set((base.nodes||[]).filter(function(node){return allowed(node.visibility);}).map(function(node){return node.id;}));
    (base.edges||[]).forEach(function(edge){
      if(!allowed(edge.visibility)||!visibleIds.has(edge.from)||!visibleIds.has(edge.to))return;
      if(primaryIds.has(edge.from)) includedIds.add(edge.to);
      if(primaryIds.has(edge.to)) includedIds.add(edge.from);
    });
  }

  var nodes=(base.nodes||[]).filter(function(node){return includedIds.has(node.id);});
  var edges=(base.edges||[]).filter(function(edge){
    if(!includedIds.has(edge.from)||!includedIds.has(edge.to)) return false;
    if(graphNucleusViewMode==="connections"){
      return primaryIds.has(edge.from)||primaryIds.has(edge.to);
    }
    return primaryIds.has(edge.from)&&primaryIds.has(edge.to);
  });

  return projectedView({
    version:3,
    nuclei:base.nuclei || [],
    quadrants:[],
    nodes:nodes,
    edges:edges
  });
}

function privateGraph(){
  var api=privateContent();
  return canEdit() && api && api.getPrivateGraph ? api.getPrivateGraph() : {nodes:[],edges:[]};
}

function mergePrivateGraph(base){
  var graph=normalizeGraph(base);
  var privateData=privateGraph();
  var secure=normalizeGraph({
    version:3,
    nuclei:graph.nuclei,
    quadrants:graph.quadrants,
    nodes:privateData.nodes || [],
    edges:privateData.edges || []
  });
  var ids=new Set(graph.nodes.map(function(node){ return node.id; }));

  secure.nodes.forEach(function(node){
    if(ids.has(node.id)) return;
    graph.nodes.push({...node,visibility:"master"});
    ids.add(node.id);
  });

  secure.edges.forEach(function(edge){
    var copy={...edge,visibility:"master"};
    if(!graph.edges.some(function(row){ return row.id===copy.id; })) graph.edges.push(copy);
  });

  return graph;
}

function publicGraphSnapshot(graph){
  graph=normalizeGraph(graph);
  var masterIds=new Set(graph.nodes.filter(function(n){
    var data=window.TerraOmegaData||{},profile=data.characterOverrides?.[n.ref],meta=data.characterTaxonomy?.characters?.[n.ref];
    return n.visibility==="master"||(n.kind==="character"&&(profile?.privateRuntime||normalizeVisibility(meta?.visibility)==="master"));
  }).map(function(n){ return n.id; }));
  return {
    version:3,
    nuclei:clone(graph.nuclei),
    quadrants:clone(graph.quadrants),
    nodes:graph.nodes.filter(function(n){ return !masterIds.has(n.id); }),
    edges:graph.edges.filter(function(e){
      return e.visibility!=="master" && !masterIds.has(e.from) && !masterIds.has(e.to);
    })
  };
}

// The canonical public registry is the source for automatic nodes, never for inferred edges.
// Keep authored nodes, their IDs, media, geometry and links untouched.
function syncCharacterRegistry(graph,data){
  data=data||{};
  var taxonomy=data.characterTaxonomy||{};
  var meta=taxonomy.characters||{};
  var overrides=data.characterOverrides||{};
  var base=data.characters||{};
  var alias={wayne:"gotham",marciano:"martian",lobo:"lobo-cadmus"};
  var nuclei=new Map((graph.nuclei||[]).map(function(n){return [n.id,n];}));
  (taxonomy.nuclei||[]).forEach(function(n){
    if(!n||!n.id||!n.label||nuclei.has(n.id))return;
    var item={id:n.id,label:n.label,color:/^#[0-9a-f]{6}$/i.test(n.color||"")?n.color:"#6f6862"};
    graph.nuclei.push(item);nuclei.set(item.id,item);
  });
  var refs=new Set(graph.nodes.filter(function(n){return n.kind==="character"&&n.ref;}).map(function(n){return n.ref;}));
  var ids=new Set(graph.nodes.map(function(n){return n.id;}));
  function memberships(name){
    return [...new Set((Array.isArray(meta[name]?.nuclei)?meta[name].nuclei:[]).map(function(id){return nuclei.has(id)?id:(alias[id]||id);}).filter(function(id){return nuclei.has(id);}))].slice(0,100);
  }
  function eligible(name){
    var p=overrides[name]||{};
    return !p.deleted&&!p.privateRuntime&&(Object.hasOwn(base,name)||p.created===true)&&normalizeVisibility(meta[name]?.visibility)==="public";
  }
  function stableId(name){
    var hash=2166136261;
    for(var i=0;i<name.length;i++)hash=Math.imul(hash^name.charCodeAt(i),16777619);
    return "registry-"+slugify(name).slice(0,45)+"-"+(hash>>>0).toString(36);
  }
  // Only automatic memberships follow subsequent registry changes. Authored graph
  // overrides retain their manually chosen memberships and layout.
  graph.nodes.forEach(function(node){
    if(node.kind==="character"&&String(node.id).startsWith("registry-")&&eligible(node.ref)){
      node.nuclei=memberships(node.ref);
    }
  });
  var candidates=[...new Set(Object.keys(base).concat(Object.keys(overrides)))].filter(eligible);
  candidates.sort(function(a,b){
    var group=String(memberships(a)[0]||"~").localeCompare(String(memberships(b)[0]||"~"),"pt-BR");
    return group||a.localeCompare(b,"pt-BR");
  });
  // Reserve a staging area below the existing layout; the next phase refines its composition.
  var maxY=Math.max(700,...graph.nodes.map(function(n){return Number(n.y)+Number(n.r||38);}),...graph.quadrants.map(function(q){return Number(q.y)+Number(q.h);}));
  var slot=0;
  var occupied=graph.nodes.slice();
  function nextPosition(){
    // Use the reserved area where possible; never create coordinates outside the API limits.
    var startY=Math.min(3900,maxY+120);
    for(var tries=0;tries<10000;tries++){
      var index=slot++,x=120+(index%7)*245,y=startY+Math.floor(index/7)*145;
      if(y>4800){x=-4700+(index%38)*245;y=-4600+(Math.floor(index/38)%64)*145;}
      if(y>4800)continue;
      if(!occupied.some(function(node){return Math.abs(node.x-x)<225&&Math.abs(node.y-y)<130;}))return {x:x,y:y};
    }
    return {x:120,y:4800};
  }
  candidates.forEach(function(name){
    if(refs.has(name))return;
    var root=stableId(name),id=root,suffix=2;
    while(ids.has(id))id=root+"-"+suffix++;
    var groups=memberships(name),primary=nuclei.get(groups[0]);
    var card=overrides[name]?.card||base[name]?.card||{};
    var pos=nextPosition();
    var node={id:id,label:name,subtitle:String(card.codename||"")===name?"":String(card.codename||""),kind:"character",ref:name,route:"",icon:"",mediaMode:"character",mediaId:"",mediaUrl:"",mediaFraming:{fit:"cover",x:50,y:24,zoom:1},x:pos.x,y:pos.y,color:primary?.color||KIND.character.color,r:38,visibility:"public",nuclei:groups};
    graph.nodes.push(node);occupied.push(node);refs.add(name);ids.add(id);
  });
  return graph;
}

// A profile's access restriction is a lower bound on graph visibility. Tombstones
// and orphaned auto-nodes are not exposed, but authored data is retained for review.
function registryNodeAllowed(node){
  if(!node||!allowed(node.visibility))return false;
  if(node.kind!=="character"||!node.ref)return true;
  var data=window.TerraOmegaData||{},overrides=data.characterOverrides||{},base=data.characters||{};
  var p=overrides[node.ref],meta=data.characterTaxonomy?.characters?.[node.ref];
  if(p?.deleted)return false;
  if(String(node.id).startsWith("registry-")&&!Object.hasOwn(base,node.ref)&&!p?.created)return false;
  if(p?.privateRuntime&&!allowed("master"))return false;
  return allowed(meta?.visibility||"public");
}

function loadGraph(){
  var base=publishedGraph && Array.isArray(publishedGraph.nodes) ? publishedGraph : defaultGraph;
  if(!publishedGraph){
    try{
      var saved=localStorage.getItem(GRAPH_KEY);
      if(!saved) saved=localStorage.getItem("terraOmega_graph_v2");
      if(saved) base=JSON.parse(saved);
    }catch(error){ console.error(error); }
  }
  return mergePrivateGraph(syncCharacterRegistry(normalizeGraph(base),window.TerraOmegaData));
}

function saveLocalGraph(){
  try{
    var snapshot=publicGraphSnapshot(graphData);
    localStorage.setItem(GRAPH_KEY,JSON.stringify(snapshot));
  }catch(error){ console.error(error); }
}

function storeLayoutBackup(graph){
  try{
    var source=publicGraphSnapshot(graph);
    var positions={};
    source.nodes.forEach(function(node){
      if(normalizeVisibility(node.visibility)==="master") return;
      positions[node.id]={x:node.x,y:node.y,r:node.r};
    });
    localStorage.setItem(GRAPH_BACKUP_KEY,JSON.stringify({
      version:2,
      kind:"layout",
      savedAt:new Date().toISOString(),
      positions:positions
    }));
  }catch(error){ console.error(error); }
}

function allowed(level){
  var visibility=window.TerraOmegaApp && window.TerraOmegaApp.visibility;
  return !visibility || !visibility.isLevelAllowed || visibility.isLevelAllowed(normalizeVisibility(level));
}

function canEdit(){
  var b=backend();
  return !!(b && b.isConfigured && b.isConfigured() && b.isAuthenticated && b.isAuthenticated());
}

async function supportsVisibilitySystem(){
  if(visibilityCapability!==null) return visibilityCapability;
  var b=backend();
  if(!b || !b.health) return false;
  try{
    var health=await b.health();
    visibilityCapability=!!(
      health &&
      health.visibility_system==="public-spoiler-master" &&
      health.secure_master_relations===true
    );
  }catch(error){ visibilityCapability=false; }
  return visibilityCapability;
}

async function supportsGraphV3(){
  if(graphV3Capability!==null) return graphV3Capability;
  var b=backend();
  if(!b || !b.health) return false;
  try{
    var health=await b.health();
    graphRevisionCapability=health?.graph_revision_v1===true;
    graphV3Capability=!!(
      health &&
      health.relations_graph_v3===true &&
      health.relations_entity_editor===true &&
      health.graph_nuclei_v1===true &&
      health.media_library_v1===true &&
      health.graph_independent_media===true
    );
  }catch(error){ graphV3Capability=false; }
  return graphV3Capability;
}

async function fetchEditableGraph(){
  if(!canEdit())throw Error("Sessão de editor encerrada.");
  if(!graphRevisionCapability)return {graph:normalizeGraph(graphData),revision:""};
  var epoch=graphAuthEpoch;
  var result=await backend().request("/api/graph",{method:"GET"});
  if(epoch!==graphAuthEpoch||!canEdit()||!result?.revision||!result?.graph||!Array.isArray(result.graph.nodes)||!Array.isArray(result.graph.edges))throw Error("Não foi possível confirmar o grafo completo. Nenhum dado será salvo.");
  return {graph:syncCharacterRegistry(normalizeGraph(result.graph),window.TerraOmegaData),revision:result.revision};
}
function routeForNode(node){
  if(!node) return "";
  if(node.route && node.route.charAt(0)==="/") return node.route;
  var ref=String(node.ref || node.subtitle || node.label || "");
  var r=router();

  if(node.kind==="character") return ref ? "/personagens/"+slugify(ref) : "";
  if(node.kind==="team") return ref ? "/equipes/"+slugify(ref) : "";
  if((node.kind==="organization" || node.kind==="faction") && r && r.organizationRoute) return r.organizationRoute(ref);
  if(node.kind==="event") return ref ? "/linha-do-tempo/"+slugify(ref) : "";
  if(node.kind==="location" && r && r.routeForLocation) return r.routeForLocation(ref);
  return "";
}

function nodeById(id,source){
  var graph=source || viewGraph();
  return graph && graph.nodes ? graph.nodes.find(function(node){ return node.id===id; }) : null;
}

function edgeById(id,source){
  var graph=source || viewGraph();
  return graph && graph.edges ? graph.edges.find(function(edge){ return edge.id===id; }) : null;
}

function quickRelationGraph(){
  return quickRelationState.draft && editorDraft ? editorDraft : graphData;
}

function quickRelationNode(id){
  return nodeById(id,quickRelationGraph());
}

function quickRelationOptions(selectedId){
  var graph=quickRelationGraph() || {nodes:[]};
  return (graph.nodes || []).filter(function(node){
    return node.id!==quickRelationState.sourceId && (quickRelationState.draft || registryNodeAllowed(node));
  }).sort(function(a,b){
    return String(a.label).localeCompare(String(b.label),"pt-BR");
  }).map(function(node){
    return '<option value="'+escapeAttr(node.id)+'"'+(node.id===selectedId?' selected':'')+'>'+escapeHtml(node.label)+'</option>';
  }).join("");
}

function quickRelationTypeOptions(selected){
  return Object.keys(RELATION).map(function(type){
    return '<option value="'+type+'"'+(type===selected?' selected':'')+'>'+escapeHtml(RELATION[type].label)+'</option>';
  }).join("");
}

function setQuickRelationStatus(message,state){
  var node=document.getElementById("graphQuickStatus");
  if(!node) return;
  node.textContent=message || "";
  node.dataset.state=state || "idle";
}

function updateQuickPair(){
  var from=quickRelationNode(quickRelationState.sourceId);
  var target=document.getElementById("graphQuickTarget");
  var targetId=target ? target.value : quickRelationState.targetId;
  var to=quickRelationNode(targetId);
  var fromLabel=document.getElementById("graphQuickFromLabel");
  var toLabel=document.getElementById("graphQuickToLabel");
  if(fromLabel) fromLabel.textContent=from ? from.label : "—";
  if(toLabel) toLabel.textContent=to ? to.label : "Escolha o destino";
}

function updateConnectBar(){
  var bar=document.getElementById("graphConnectBar");
  if(!bar) return;
  var active=!!(!quickRelationState.draft && quickRelationState.picking && quickRelationState.sourceId);
  bar.hidden=!active;
  if(!active) return;
  var source=quickRelationNode(quickRelationState.sourceId);
  var title=document.getElementById("graphConnectBarTitle");
  var text=document.getElementById("graphConnectBarText");
  if(title) title.textContent="🔗 Conectando "+(source ? source.label : "entidade");
  if(text) text.textContent="Clique ou toque na segunda bolinha. Você também pode escolher o destino pela lista.";
}

function closeQuickRelationModal(){
  var modal=document.getElementById("graphQuickRelationModal");
  if(modal){
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden","true");
  }
}

function resetQuickRelationState(){
  quickRelationState={sourceId:"",targetId:"",draft:false,picking:false};
  updateConnectBar();
}

function cancelQuickRelation(){
  closeQuickRelationModal();
  resetQuickRelationState();
  renderGraph();
  if(editorMode==="layout" && editorDraft) renderEditorDetail();
}

function openQuickRelation(sourceId,targetId,options){
  options=options || {};
  if(!canEdit()){
    showToast("Entre como editor para criar relações.","warning",4200);
    return;
  }

  quickRelationState={
    sourceId:String(sourceId || ""),
    targetId:String(targetId || ""),
    draft:options.draft===true,
    picking:false
  };
  var source=quickRelationNode(quickRelationState.sourceId);
  if(!source){
    showToast("Entidade de origem não encontrada.","warning");
    resetQuickRelationState();
    return;
  }

  var modal=document.getElementById("graphQuickRelationModal");
  var target=document.getElementById("graphQuickTarget");
  var type=document.getElementById("graphQuickType");
  var label=document.getElementById("graphQuickLabel");
  var strength=document.getElementById("graphQuickStrength");
  var directed=document.getElementById("graphQuickDirected");
  var visibility=document.getElementById("graphQuickVisibility");
  var note=document.getElementById("graphQuickNote");

  if(target){
    target.innerHTML='<option value="">Escolha uma entidade…</option>'+quickRelationOptions(quickRelationState.targetId);
    target.value=quickRelationState.targetId || "";
  }
  if(type){type.innerHTML=quickRelationTypeOptions("ally");type.value="ally";}
  if(label) label.value="";
  if(strength) strength.value="3";
  if(directed) directed.checked=false;
  if(visibility) visibility.value="public";
  if(note) note.value="";
  setQuickRelationStatus(
    quickRelationState.draft
      ? "A conexão entrará no rascunho atual e será publicada quando você salvar o grafo."
      : "A nova conexão será salva diretamente no Grafo 2.0.",
    "idle"
  );
  updateQuickPair();
  updateConnectBar();

  if(modal){
    modal.classList.add("show");
    modal.setAttribute("aria-hidden","false");
  }
}

function beginQuickPick(sourceId,options){
  options=options || {};
  if(!canEdit()){
    showToast("Entre como editor para criar relações.","warning",4200);
    return;
  }

  quickRelationState={
    sourceId:String(sourceId || quickRelationState.sourceId || ""),
    targetId:"",
    draft:options.draft===true || quickRelationState.draft===true,
    picking:true
  };
  if(!quickRelationNode(quickRelationState.sourceId)){
    resetQuickRelationState();
    return;
  }

  closeQuickRelationModal();
  updateConnectBar();

  if(quickRelationState.draft && editorMode==="layout" && editorDraft){
    renderEditorDetail();
    showToast("Toque ou clique na segunda bolinha para criar a conexão.","info",4200);
  }else{
    renderGraph();
    var wrap=document.querySelector(".graph-canvas-card");
    if(wrap) wrap.scrollIntoView({behavior:"smooth",block:"start"});
  }
}

function existingQuickRelation(graph,edge){
  return (graph.edges || []).find(function(row){
    if(row.type!==edge.type) return false;
    if(row.directed || edge.directed){
      return row.from===edge.from && row.to===edge.to && row.directed===edge.directed;
    }
    return (row.from===edge.from && row.to===edge.to) || (row.from===edge.to && row.to===edge.from);
  }) || null;
}

function quickRelationEdge(graph){
  var target=document.getElementById("graphQuickTarget");
  var type=document.getElementById("graphQuickType");
  var label=document.getElementById("graphQuickLabel");
  var strength=document.getElementById("graphQuickStrength");
  var directed=document.getElementById("graphQuickDirected");
  var visibility=document.getElementById("graphQuickVisibility");
  var note=document.getElementById("graphQuickNote");
  var targetId=String(target && target.value || quickRelationState.targetId || "");
  if(!targetId || targetId===quickRelationState.sourceId) return null;

  var base="relacao-"+quickRelationState.sourceId+"-"+targetId+"-"+String(type && type.value || "ally");
  var used=new Set((graph.edges || []).map(function(row){return row.id;}));
  var id=slugify(base) || "relacao";
  var candidate=id,i=2;
  while(used.has(candidate)){candidate=id+"-"+i;i++;}

  return {
    id:candidate,
    from:quickRelationState.sourceId,
    to:targetId,
    type:normalizeRelation(type && type.value || "ally"),
    label:String(label && label.value || "").trim(),
    note:String(note && note.value || "").trim(),
    strength:Math.max(1,Math.min(5,Number(strength && strength.value)||3)),
    directed:!!(directed && directed.checked),
    visibility:normalizeVisibility(visibility && visibility.value || "public")
  };
}

async function saveQuickRelation(){
  var graph=quickRelationGraph();
  if(!graph) return;
  var edge=quickRelationEdge(graph);
  if(!edge){
    setQuickRelationStatus("Escolha uma entidade de destino diferente da origem.","warning");
    return;
  }
  if(existingQuickRelation(graph,edge)){
    setQuickRelationStatus("Essa conexão já existe. Abra a relação existente para editá-la.","warning");
    return;
  }

  if(edge.visibility!=="public" && !(await supportsVisibilitySystem())){
    setQuickRelationStatus("O backend atual ainda não permite salvar relações Spoiler/Mestre.","warning");
    return;
  }

  if(quickRelationState.draft){
    pushEditorUndo();
    editorDraft.edges.push(edge);
    editorSelectedId=editorMode==="layout" ? edge.from : edge.id;
    closeQuickRelationModal();
    resetQuickRelationState();
    if(editorMode==="layout") renderEditorDetail();
    else {
      editorMode="edges";
      renderEditorTabs();renderEditorList();renderEditorDetail();
    }
    showToast("Conexão adicionada ao rascunho. Salve o grafo quando terminar.","success",4800);
    return;
  }

  if(!(await supportsGraphV3())){
    setQuickRelationStatus("O backend de Relações 2.0 ainda não está disponível.","warning");
    return;
  }

  var save=document.getElementById("graphQuickSave");
  if(save){save.disabled=true;save.textContent="Salvando…";}
  try{
    var snapshot=await fetchEditableGraph();
    var next=snapshot.graph;
    if(!nodeById(edge.from,next)||!nodeById(edge.to,next)||existingQuickRelation(next,edge))throw Error("A rede mudou ou essa conexão já existe. Revise os dados antes de salvar.");
    next.edges.push(edge);
    var before=clone(graphData);
    var b=backend();
    var epoch=graphAuthEpoch;
    var result=await b.request("/api/graph",{method:"POST",body:{graph:next,revision:snapshot.revision,removedPrivateIds:[]}});
    if(epoch!==graphAuthEpoch||!canEdit())return;
    storeLayoutBackup(before);
    publishedGraph=result.publicGraph ? clone(result.publicGraph) : publishedGraph;
    graphData=syncCharacterRegistry(result.graph ? normalizeGraph(result.graph) : normalizeGraph(next),window.TerraOmegaData);

    var pc=privateContent();
    if(pc && pc.reload){
      await pc.reload();
      if(epoch!==graphAuthEpoch||!canEdit())return;
      graphData=loadGraph();
    }
    saveLocalGraph();
    closeQuickRelationModal();
    resetQuickRelationState();
    selectedEdgeId=edge.id;selectedNodeId="";
    renderGraph();renderInspector();
    showToast("Conexão criada com sucesso.","success",4200);

    var runtime=window.TerraOmegaApp && window.TerraOmegaApp.runtimeData;
    if(runtime && runtime.refresh) runtime.refresh({force:true,bust:result.sha,silent:true});
    var publishing=window.TerraOmegaApp && window.TerraOmegaApp.publishing;
    if(publishing && publishing.trackDeployment && result.status_url) publishing.trackDeployment(result.status_url);
  }catch(error){
    console.error("Terra Omega quick relation:",error);
    setQuickRelationStatus(error.message || "Não foi possível criar a conexão.","error");
  }finally{
    if(save){save.disabled=false;save.textContent="＋ Criar conexão";}
  }
}

function selectQuickTarget(id){
  if(!quickRelationState.picking || !quickRelationState.sourceId) return false;
  if(id===quickRelationState.sourceId){
    showToast("Escolha outra entidade para formar a conexão.","info",3000);
    return true;
  }
  quickRelationState.targetId=id;
  openQuickRelation(quickRelationState.sourceId,id,{draft:quickRelationState.draft});
  return true;
}

function graphViewportAspect(){
  var svg=document.getElementById("graphSvg");
  if(svg && svg.getBoundingClientRect){
    var rect=svg.getBoundingClientRect();
    if(rect.width>120 && rect.height>120){
      return Math.max(.45,Math.min(3,rect.width/rect.height));
    }
  }
  return graphCompactViewport() ? .8 : 1.55;
}

function graphCanvasBounds(source,runtimeView){
  var graph=source || runtimeView || viewGraph() || {nodes:[],quadrants:[]};
  var runtime=!source;
  var nodes=(graph.nodes || []).filter(function(node){
    return !runtime || allowed(node.visibility);
  }).map(function(node){
    return runtime ? graphDisplayNode(node) : node;
  });

  var minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;

  function includeBox(x1,y1,x2,y2){
    if(![x1,y1,x2,y2].every(function(value){return Number.isFinite(Number(value));})) return;
    minX=Math.min(minX,Number(x1));
    minY=Math.min(minY,Number(y1));
    maxX=Math.max(maxX,Number(x2));
    maxY=Math.max(maxY,Number(y2));
  }

  (graph.quadrants || []).forEach(function(q){
    includeBox(
      Number(q.x)||0,
      Number(q.y)||0,
      (Number(q.x)||0)+(Number(q.w)||0),
      (Number(q.y)||0)+(Number(q.h)||0)
    );
  });

  function nodeVisualBox(node){
    var r=Math.max(30,Number(node.r)||38);
    var labelHalf=Math.min(132,Math.max(38,String(node.label||"").length*4.7));
    var halfW=Math.max(r+22,labelHalf+12);
    var top=r+22;
    var bottom=r+48;
    return {
      x1:Number(node.x)-halfW,
      y1:Number(node.y)-top,
      x2:Number(node.x)+halfW,
      y2:Number(node.y)+bottom
    };
  }

  nodes.forEach(function(node){
    var box=nodeVisualBox(node);
    includeBox(box.x1,box.y1,box.x2,box.y2);
  });

  if(!Number.isFinite(minX)||!Number.isFinite(minY)||!Number.isFinite(maxX)||!Number.isFinite(maxY)){
    return {x:-42,y:-42,w:1084,h:804};
  }

  var active=runtime && graphActiveNucleus!=="all";
  var compactScope=runtime&&(active||graphSearch.trim()||graphPathRequest||graphPerspective==="individual");
  var compact=runtime && graphCompactViewport();
  var pad=compactScope ? 18 : 42;
  var cx=(minX+maxX)/2;
  var cy=(minY+maxY)/2;

  // Em visualização por núcleo, o centro deve continuar sendo o próprio núcleo.
  // Entidades externas do modo "Núcleo + conexões" ampliam o quadro de forma
  // simétrica, sem puxar a câmera para um lado.
  if(active&&!compactScope){
    var primary=nodes.filter(function(node){
      return Array.isArray(node.nuclei)&&node.nuclei.includes(graphActiveNucleus);
    });
    if(primary.length){
      var pMinX=Infinity,pMinY=Infinity,pMaxX=-Infinity,pMaxY=-Infinity;
      primary.forEach(function(node){
        var box=nodeVisualBox(node);
        pMinX=Math.min(pMinX,box.x1);pMinY=Math.min(pMinY,box.y1);
        pMaxX=Math.max(pMaxX,box.x2);pMaxY=Math.max(pMaxY,box.y2);
      });
      cx=(pMinX+pMaxX)/2;
      cy=(pMinY+pMaxY)/2;
      var halfW=Math.max(cx-minX,maxX-cx)+pad;
      var halfH=Math.max(cy-minY,maxY-cy)+pad;
      minX=cx-halfW;maxX=cx+halfW;
      minY=cy-halfH;maxY=cy+halfH;
    }else{
      minX-=pad;minY-=pad;maxX+=pad;maxY+=pad;
    }
  }else{
    minX-=pad;minY-=pad;maxX+=pad;maxY+=pad;
  }

  var width=Math.max(1,maxX-minX);
  var height=Math.max(1,maxY-minY);
  var minWidth=compactScope ? 230 : 1000;
  var minHeight=compactScope ? 180 : 720;

  width=Math.max(width,minWidth);
  height=Math.max(height,minHeight);

  if(runtime){
    var aspect=graphViewportAspect();
    if(width/height<aspect) width=height*aspect;
    else height=width/aspect;
  }

  return {
    x:Math.floor(cx-width/2),
    y:Math.floor(cy-height/2),
    w:Math.ceil(width),
    h:Math.ceil(height)
  };
}

function graphQuadrantForNode(node,source){
  if(!node) return null;
  var graph=source || viewGraph() || {quadrants:[]};
  var current=(graph.quadrants || []).find(function(q){
    return node.x>=q.x && node.x<=q.x+q.w && node.y>=q.y && node.y<=q.y+q.h;
  });
  if(current) return current;

  var base=(defaultGraph.nodes || []).find(function(item){return item.id===node.id;});
  if(base){
    return (graph.quadrants || []).find(function(q){
      return base.x>=q.x && base.x<=q.x+q.w && base.y>=q.y && base.y<=q.y+q.h;
    }) || null;
  }
  return null;
}

function graphConnectedIds(nodeId,source,visible){
  var view=source||viewGraph();
  var ids=new Set((visible||visibleNodes(view)).map(n=>n.id));
  var filtered={nodes:view.nodes.filter(n=>ids.has(n.id)),edges:view.edges.filter(e=>ids.has(e.from)&&ids.has(e.to))};
  return new Set(graphTraversal(filtered,nodeId,graphExploreDepth,graphRelationFilter).distances.keys());
}

function graphFocusActive(){
  return !!(graphFocusNodeId && nodeById(graphFocusNodeId));
}

function updateGraphFocusButton(){
  var button=document.getElementById("graphFocusBtn");
  if(!button) return;
  var selected=selectedNodeId && nodeById(selectedNodeId);
  var active=graphFocusActive();
  button.disabled=!selected;
  button.textContent=active ? "◎ Rede completa" : "🎯 Foco";
  button.title=active
    ? "Mostrar novamente toda a rede"
    : (selected ? "Destacar "+selected.label+" e suas conexões até "+graphExploreDepth+" grau(s)" : "Selecione uma entidade para focar");
}

function setGraphFocus(nodeId,active){
  if(active===false){selectedNodeId="";selectedEdgeId="";}
  graphFocusNodeId=active===false ? "" : String(nodeId || selectedNodeId || "");
  renderGraph();
  renderInspector();
}

function graphViewportBox(){
  var bounds=graphCanvasBounds();
  var zoom=Math.max(.6,Math.min(3,Number(graphScale)||1));
  if(!Number.isFinite(graphViewCenter.x) || !Number.isFinite(graphViewCenter.y)){
    graphViewCenter={x:bounds.x+bounds.w/2,y:bounds.y+bounds.h/2};
  }
  var w=bounds.w/zoom;
  var h=bounds.h/zoom;
  return {
    x:graphViewCenter.x-w/2,
    y:graphViewCenter.y-h/2,
    w:w,
    h:h,
    bounds:bounds
  };
}

function clampGraphCenter(){
  var bounds=graphCanvasBounds();
  if(!Number.isFinite(graphViewCenter.x) || !Number.isFinite(graphViewCenter.y)){
    graphViewCenter={x:bounds.x+bounds.w/2,y:bounds.y+bounds.h/2};
    return;
  }
  var w=bounds.w/Math.max(.6,graphScale);
  var h=bounds.h/Math.max(.6,graphScale);
  if(w<=bounds.w){
    graphViewCenter.x=Math.max(bounds.x+w/2,Math.min(bounds.x+bounds.w-w/2,graphViewCenter.x));
  }else{
    graphViewCenter.x=bounds.x+bounds.w/2;
  }
  if(h<=bounds.h){
    graphViewCenter.y=Math.max(bounds.y+h/2,Math.min(bounds.y+bounds.h-h/2,graphViewCenter.y));
  }else{
    graphViewCenter.y=bounds.y+bounds.h/2;
  }
}

function fitGraphView(persist){
  var bounds=graphCanvasBounds();
  graphViewCenter={x:bounds.x+bounds.w/2,y:bounds.y+bounds.h/2};
  graphScale=1;
  if(persist!==false){
    try{localStorage.setItem(GRAPH_SCALE_KEY,String(graphScale));}catch(error){}
  }
  applyGraphScale();
}

function graphCompactViewport(){
  return !!(window.matchMedia && window.matchMedia("(max-width: 760px)").matches);
}

function updateFullscreenUi(){
  var layout=document.querySelector(".relations-layout");
  if(layout){
    layout.classList.toggle("graph-fullscreen",graphFullscreen);
    layout.classList.toggle("graph-inspector-collapsed",graphInspectorCollapsed);
  }
  document.body.classList.toggle("graph-fullscreen-open",graphFullscreen);
  var button=document.getElementById("graphFullscreenBtn");
  if(button){
    button.textContent=graphFullscreen ? "✕ Tela cheia" : "⛶ Tela cheia";
    button.setAttribute("aria-pressed",graphFullscreen?"true":"false");
  }
  var inspectorButton=document.getElementById("graphInspectorToggleBtn");
  if(inspectorButton){
    inspectorButton.textContent=graphInspectorCollapsed ? "☰ Mostrar painel" : "☰ Ocultar painel";
    inspectorButton.setAttribute("aria-pressed",graphInspectorCollapsed?"true":"false");
  }
}

function toggleGraphFullscreen(force){
  var nextState=typeof force==="boolean" ? force : !graphFullscreen;
  if(nextState===graphFullscreen) return;

  if(nextState){
    graphFullscreenSnapshot={
      scale:graphScale,
      center:{x:graphViewCenter.x,y:graphViewCenter.y},
      inspectorCollapsed:graphInspectorCollapsed
    };
    graphFullscreen=true;
    graphInspectorCollapsed=graphCompactViewport();
    updateFullscreenUi();
    requestAnimationFrame(function(){ fitGraphView(false); });
    return;
  }

  graphFullscreen=false;
  graphInspectorCollapsed=graphFullscreenSnapshot ? !!graphFullscreenSnapshot.inspectorCollapsed : false;
  if(graphFullscreenSnapshot){
    graphScale=graphFullscreenSnapshot.scale;
    graphViewCenter={
      x:graphFullscreenSnapshot.center.x,
      y:graphFullscreenSnapshot.center.y
    };
  }
  graphFullscreenSnapshot=null;
  updateFullscreenUi();
  requestAnimationFrame(applyGraphScale);
}

function toggleGraphInspector(){
  graphInspectorCollapsed=!graphInspectorCollapsed;
  updateFullscreenUi();
  requestAnimationFrame(function(){ applyGraphScale(); });
}

function panGraphByClientDelta(dx,dy,svg,startCenter,startBox){
  var rect=svg.getBoundingClientRect();
  if(!rect.width || !rect.height) return;
  graphViewCenter.x=startCenter.x-(dx/rect.width)*startBox.w;
  graphViewCenter.y=startCenter.y-(dy/rect.height)*startBox.h;
  clampGraphCenter();
  applyGraphScale();
}

function setupGraphPanZoom(svg){
  if(!svg || svg.dataset.panZoomReady==="1") return;
  svg.dataset.panZoomReady="1";
  svg.style.touchAction="none";

  svg.addEventListener("wheel",function(event){
    if(event.target.closest && event.target.closest("[data-node-id],[data-edge-id]")) return;
    event.preventDefault();
    var factor=event.deltaY<0 ? 1.1 : .9;
    setGraphScale(graphScale*factor,true);
  },{passive:false});

  svg.addEventListener("pointerdown",function(event){
    if(event.button!==undefined && event.button!==0) return;
    if(event.target.closest && event.target.closest("[data-node-id],[data-edge-id]")) return;
    if(quickRelationState.picking) return;

    if(event.pointerType==="touch"){
      graphTouchPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});
      try{svg.setPointerCapture(event.pointerId);}catch(error){}
      if(graphTouchPoints.size===2){
        var pts=Array.from(graphTouchPoints.values());
        graphPinch={
          distance:Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y)||1,
          scale:graphScale
        };
        graphPan=null;
        return;
      }
    }

    graphPan={
      pointerId:event.pointerId,
      startClientX:event.clientX,
      startClientY:event.clientY,
      startCenter:{x:graphViewCenter.x,y:graphViewCenter.y},
      startBox:graphViewportBox(),
      moved:false
    };
    try{svg.setPointerCapture(event.pointerId);}catch(error){}
  });

  svg.addEventListener("pointermove",function(event){
    if(event.pointerType==="touch" && graphTouchPoints.has(event.pointerId)){
      graphTouchPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(graphTouchPoints.size>=2 && graphPinch){
        event.preventDefault();
        var pts=Array.from(graphTouchPoints.values()).slice(0,2);
        var distance=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y)||1;
        setGraphScale(graphPinch.scale*(distance/graphPinch.distance),false);
        return;
      }
    }

    if(!graphPan || graphPan.pointerId!==event.pointerId) return;
    event.preventDefault();
    var dx=event.clientX-graphPan.startClientX;
    var dy=event.clientY-graphPan.startClientY;
    if(Math.hypot(dx,dy)>3) graphPan.moved=true;
    panGraphByClientDelta(dx,dy,svg,graphPan.startCenter,graphPan.startBox);
  });

  var finish=function(event){
    if(event.pointerType==="touch") graphTouchPoints.delete(event.pointerId);
    if(graphTouchPoints.size<2) graphPinch=null;
    if(graphPan && graphPan.pointerId===event.pointerId){
      if(graphPan.moved) graphPanSuppressClickUntil=Date.now()+360;
      graphPan=null;
    }
    try{svg.releasePointerCapture(event.pointerId);}catch(error){}
    try{localStorage.setItem(GRAPH_SCALE_KEY,String(graphScale));}catch(error){}
  };
  svg.addEventListener("pointerup",finish);
  svg.addEventListener("pointercancel",finish);
  svg.addEventListener("click",function(event){
    if(Date.now()<graphPanSuppressClickUntil||quickRelationState.picking||event.target.closest("[data-node-id],[data-edge-id]"))return;
    if(selectedNodeId||selectedEdgeId||graphFocusNodeId){selectedNodeId="";selectedEdgeId="";graphFocusNodeId="";renderGraph();renderInspector();}
  });
}

function graphDisplayNode(node){
  if(!node) return null;
  var pos=graphViewPositions[node.id];
  if(!pos) return node;
  return {...node,x:Number(pos.x),y:Number(pos.y)};
}

function graphDisplayNodeById(id){
  return graphDisplayNode(nodeById(id));
}

function graphViewHasChanges(){
  return Object.keys(graphViewPositions).length>0;
}

function updateGraphViewResetButton(){
  var button=document.getElementById("graphViewResetBtn");
  if(!button) return;
  var changed=graphViewHasChanges();
  button.disabled=!changed;
  button.setAttribute("aria-disabled",changed?"false":"true");
  button.title=changed
    ? "Restaurar as posições da perspectiva atual"
    : "As entidades já estão nas posições da perspectiva atual";
}

function resetGraphViewPositions(showMessage){
  graphViewPositions=Object.create(null);
  graphPerspectivePositions.set(perspectiveKey(),graphViewPositions);
  graphViewDrag=null;
  graphSuppressClickUntil=0;
  var wrap=document.querySelector(".graph-wrap-v2");
  if(wrap) wrap.classList.remove("is-node-dragging");
  renderGraph();
  if(showMessage!==false) showToast("Posições restauradas para a perspectiva atual.","info",3200);
}

function svgPointFromEvent(svg,event){
  var ctm=svg && svg.getScreenCTM ? svg.getScreenCTM() : null;
  if(!ctm) return {x:0,y:0};
  var point=svg.createSVGPoint();
  point.x=Number(event.clientX)||0;
  point.y=Number(event.clientY)||0;
  return point.matrixTransform(ctm.inverse());
}

function updateGraphViewEdgeDom(svg,nodeId){
  var view=viewGraph();
  (view && view.edges || []).forEach(function(edge){
    if(edge.from!==nodeId && edge.to!==nodeId) return;
    var group=svg.querySelector('[data-edge-id="'+CSS.escape(edge.id)+'"]');
    if(!group) return;
    var a=graphDisplayNodeById(edge.from),b=graphDisplayNodeById(edge.to);
    if(!a||!b) return;
    var index=Number(group.getAttribute("data-edge-index"))||0;
    var geometry=curveForEdge(a,b,index);
    group.querySelectorAll("path").forEach(function(path){ path.setAttribute("d",geometry.d); });
    var label=group.querySelector(".graph-edge-label");
    if(label) label.setAttribute("transform","translate("+(geometry.mx+Number(label.dataset.labelDx||0))+" "+(geometry.my+Number(label.dataset.labelDy||0))+")");
  });
}

function updateGraphViewNodeDom(svg,node,drag){
  var group=svg.querySelector('[data-node-id="'+CSS.escape(node.id)+'"]');
  if(group){
    group.setAttribute("transform","translate("+(node.x-drag.startX)+" "+(node.y-drag.startY)+")");
    group.classList.add("dragging");
  }
  updateGraphViewEdgeDom(svg,node.id);
}

function bindGraphViewDrag(svg,group){
  var id=group.getAttribute("data-node-id")||"";
  if(!id) return;

  group.addEventListener("pointerdown",function(event){
    if(event.button!==undefined && event.button!==0) return;

    if(!quickRelationState.draft && quickRelationState.picking){
      event.preventDefault();
      event.stopPropagation();
      graphSuppressClickUntil=Date.now()+360;
      selectQuickTarget(id);
      return;
    }

    var start=graphDisplayNodeById(id);
    if(!start) return;

    event.preventDefault();
    event.stopPropagation();

    graphViewDrag={
      id:id,
      pointerId:event.pointerId,
      startClientX:event.clientX,
      startClientY:event.clientY,
      startX:start.x,
      startY:start.y,
      moved:false
    };

    var wrap=svg.closest(".graph-wrap-v2");
    if(wrap) wrap.classList.add("is-node-dragging");
    try{ group.setPointerCapture(event.pointerId); }catch(error){}

    var move=function(moveEvent){
      if(!graphViewDrag || graphViewDrag.id!==id || graphViewDrag.pointerId!==moveEvent.pointerId) return;
      moveEvent.preventDefault();
      moveEvent.stopPropagation();

      var distance=Math.hypot(
        moveEvent.clientX-graphViewDrag.startClientX,
        moveEvent.clientY-graphViewDrag.startClientY
      );
      if(distance<2 && !graphViewDrag.moved) return;

      var base=nodeById(id);
      if(!base) return;
      var point=svgPointFromEvent(svg,moveEvent);
      var pad=Math.max(8,Number(base.r)||38);
      var dragBounds=graphCanvasBounds();
      var x=Math.round(Math.max(dragBounds.x+pad,Math.min(dragBounds.x+dragBounds.w-pad,point.x)));
      var y=Math.round(Math.max(dragBounds.y+pad,Math.min(dragBounds.y+dragBounds.h-pad-30,point.y)));

      graphViewDrag.moved=true;
      graphViewPositions[id]={x:x,y:y};
      updateGraphViewNodeDom(svg,graphDisplayNodeById(id),graphViewDrag);
      updateGraphViewResetButton();
    };

    var finish=function(endEvent){
      if(!graphViewDrag || graphViewDrag.id!==id || graphViewDrag.pointerId!==endEvent.pointerId) return;
      endEvent.preventDefault();
      endEvent.stopPropagation();

      var moved=graphViewDrag.moved;
      try{ group.releasePointerCapture(endEvent.pointerId); }catch(error){}
      if(wrap) wrap.classList.remove("is-node-dragging");

      window.removeEventListener("pointermove",move,true);
      window.removeEventListener("pointerup",finish,true);
      window.removeEventListener("pointercancel",finish,true);

      graphViewDrag=null;
      if(moved){
        graphSuppressClickUntil=Date.now()+360;
        requestAnimationFrame(function(){ renderGraph(); });
      }
      if(portraitRenderDeferred)schedulePortraitRender();
    };

    window.addEventListener("pointermove",move,{capture:true,passive:false});
    window.addEventListener("pointerup",finish,{capture:true,passive:false});
    window.addEventListener("pointercancel",finish,{capture:true,passive:false});
  });
}

function relationColor(type){
  return (RELATION[normalizeRelation(type)] || RELATION.other).color;
}

function svgId(value){
  return String(value || "node").replace(/[^a-zA-Z0-9_-]+/g,"-");
}

function characterMediaApi(){
  return window.TerraOmegaApp && window.TerraOmegaApp.characterMedia;
}

function mediaLibraryApi(){
  return window.TerraOmegaApp && window.TerraOmegaApp.mediaLibrary;
}

function libraryAsset(id){
  var api=mediaLibraryApi();
  if(api && api.getAsset) return api.getAsset(id);
  var library=(window.TerraOmegaData && window.TerraOmegaData.mediaLibrary) || {};
  return (library.assets || []).find(function(asset){ return asset && asset.id===id; }) || null;
}

function libraryAssetUrl(asset){
  var api=mediaLibraryApi();
  if(api && api.assetUrl) return api.assetUrl(asset);
  if(!asset) return "";
  var src=String(asset.src || "");
  var runtime=window.TerraOmegaApp && window.TerraOmegaApp.runtimeData;
  return runtime && runtime.mediaUrl ? runtime.mediaUrl(src) : src;
}

function frameStyle(frame){
  frame=frame || {};
  var fit=frame.fit==="contain" ? "contain" : "cover";
  var x=Number.isFinite(Number(frame.x)) ? Number(frame.x) : 50;
  var y=Number.isFinite(Number(frame.y)) ? Number(frame.y) : 24;
  var zoom=Number.isFinite(Number(frame.zoom)) ? Number(frame.zoom) : 1;
  return "--portrait-fit:"+fit+";--portrait-x:"+x+"%;--portrait-y:"+y+"%;--portrait-zoom:"+zoom;
}

function nodeMedia(node){
  if(!node || node.mediaMode==="none") return {src:"",style:"",mode:"none"};

  if(node.mediaMode==="library"){
    var asset=libraryAsset(node.mediaId);
    return {
      src:libraryAssetUrl(asset),
      style:frameStyle(node.mediaFraming || (asset && asset.framing)),
      mode:"library",
      asset:asset
    };
  }

  if(node.mediaMode==="url"){
    return {
      src:/^https:\/\//i.test(String(node.mediaUrl || "")) ? String(node.mediaUrl) : "",
      style:frameStyle(node.mediaFraming),
      mode:"url"
    };
  }

  if(node.mediaMode==="character" && node.ref){
    var api=characterMediaApi();
    var meta=api && api.get ? api.get(node.ref) : {};
    return {
      src:String(meta && meta.src || ""),
      style:api && api.framingStyle
        ? api.framingStyle(node.ref,"graph")
        : frameStyle(node.mediaFraming),
      mode:"character",
      meta:meta || {}
    };
  }

  return {src:"",style:"",mode:"none"};
}

function queueGraphPortrait(node){
  if(!node || node.mediaMode!=="character" || !node.ref || !registryNodeAllowed(node))return;
  if(graphPortraitPending[node.ref]||Date.now()-(graphPortraitAttempts[node.ref]||0)<60000)return;
  var api=characterMediaApi();
  if(!api||!api.resolveAutomatic)return;
  graphPortraitPending[node.ref]=true;
  graphPortraitQueue.push({id:node.id,ref:node.ref,epoch:graphAuthEpoch});
  drainGraphPortraitQueue();
}
function drainGraphPortraitQueue(){
  while(graphPortraitActive<4&&graphPortraitQueue.length){
    const item=graphPortraitQueue.shift();
    const node=(graphData?.nodes||[]).find(n=>n.id===item.id);
    if(item.epoch!==graphAuthEpoch||!graphSurfaceVisible()||!registryNodeAllowed(node)||nodeMedia(node).src){
      delete graphPortraitPending[item.ref];continue;
    }
    graphPortraitActive++;graphPortraitAttempts[item.ref]=Date.now();
    Promise.resolve().then(()=>characterMediaApi().resolveAutomatic(item.ref)).then(result=>{
      if(result?.found&&item.epoch===graphAuthEpoch&&registryNodeAllowed(node))schedulePortraitRender();
    }).catch(()=>{}).finally(()=>{
      graphPortraitActive--;delete graphPortraitPending[item.ref];drainGraphPortraitQueue();
    });
  }
}

function inspectorPortrait(node,size){
  if(!node) return "";
  var kind=KIND[node.kind] || KIND.custom;
  var media=nodeMedia(node);

  if(media.mode==="character" && node.ref){
    var api=characterMediaApi();
    if(api && api.renderPortraitHtml){
      return '<div class="graph-inspector-portrait">'+api.renderPortraitHtml(node.ref,size || "large","graph")+'</div>';
    }
  }

  if(media.src){
    var displaySrc=size==="small"?(characterMediaApi()?.thumbnailUrl?.(media.src)||media.src):media.src;
    return '<div class="graph-inspector-portrait graph-inspector-independent">'+
      '<div class="graph-node-portrait-frame" style="'+escapeAttr(media.style)+'">'+
        '<img src="'+escapeAttr(displaySrc)+'" alt="'+escapeAttr(node.label || "")+'" loading="eager" decoding="async" referrerpolicy="no-referrer">'+
      '</div>'+
    '</div>';
  }

  return '<div class="graph-inspector-portrait graph-inspector-portrait-fallback"><span>'+escapeHtml(node.icon || kind.icon)+'</span></div>';
}

function hydrateInspectorPortraits(root){
  var api=characterMediaApi();
  if(api && api.hydrate && root) api.hydrate(root);
}

function applyGraphScale(){
  var svg=document.getElementById("graphSvg");
  if(svg){
    clampGraphCenter();
    var box=graphViewportBox();
    svg.setAttribute("viewBox",[box.x,box.y,box.w,box.h].map(function(n){return Math.round(n*100)/100;}).join(" "));
    svg.style.width="100%";
    svg.style.height="100%";
    svg.style.minWidth="0";
    svg.style.maxWidth="none";
    svg.style.aspectRatio="auto";
  }

  var range=document.getElementById("graphZoomRange");
  var label=document.getElementById("graphZoomLabel");
  if(range) range.value=String(Math.round(graphScale*100));
  if(label) label.textContent=Math.round(graphScale*100)+"%";
}

function setGraphScale(value,persist){
  var next=Math.max(.6,Math.min(3,Number(value) || 1.15));
  graphScale=Math.round(next*20)/20;
  if(persist!==false){
    try{ localStorage.setItem(GRAPH_SCALE_KEY,String(graphScale)); }catch(error){}
  }
  applyGraphScale();
}

function visibleNodes(source){
  var view=source||viewGraph();
  if(!view) return [];
  var base=view.nodes.filter(function(node){
    if(!allowed(node.visibility)) return false;
    if(graphEntityFilter!=="all" && node.kind!==graphEntityFilter) return false;
    return true;
  });
  if(graphRelationFilter!=="all"){
    var typeIds=new Set(base.map(n=>n.id));
    var relationIds=new Set(view.edges.filter(e=>e.type===graphRelationFilter&&typeIds.has(e.from)&&typeIds.has(e.to)).flatMap(e=>[e.from,e.to]));
    base=base.filter(n=>relationIds.has(n.id)||(graphPerspective==="individual"&&n.id===graphIndividualRoot));
  }

  var needle=String(graphSearch || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  if(!needle) return base;

  var matched=new Set();
  base.forEach(function(node){
    var text=[node.label,node.subtitle,node.ref,KIND[node.kind] && KIND[node.kind].label].join(" ")
      .normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
    if(text.indexOf(needle)!==-1) matched.add(node.id);
  });

  if(!matched.size) return [];

  var expanded=new Set(matched);
  view.edges.forEach(function(edge){
    if(!allowed(edge.visibility)||(graphRelationFilter!=="all"&&edge.type!==graphRelationFilter))return;
    if(matched.has(edge.from)) expanded.add(edge.to);
    if(matched.has(edge.to)) expanded.add(edge.from);
  });
  return base.filter(function(node){ return expanded.has(node.id); });
}

function visibleEdges(nodeIds,displayNodes,source){
  var view=source||viewGraph();
  if(!view) return [];
  return view.edges.filter(function(edge){
    if(!allowed(edge.visibility)) return false;
    if(graphRelationFilter!=="all" && edge.type!==graphRelationFilter) return false;
    if(!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) return false;
    var from=displayNodes?displayNodes.get(edge.from):nodeById(edge.from),to=displayNodes?displayNodes.get(edge.to):nodeById(edge.to);
    return from && to && allowed(from.visibility) && allowed(to.visibility);
  });
}

function nodeShape(node){
  var x=node.x,y=node.y,r=node.r,color=node.color;
  var common=' fill="'+escapeAttr(color)+'" stroke="var(--graph-node-stroke,#fff)" stroke-width="2.5"';
  if(node.kind==="team"){
    return '<rect x="'+(x-r*1.35)+'" y="'+(y-r*.72)+'" width="'+(r*2.7)+'" height="'+(r*1.44)+'" rx="'+(r*.35)+'"'+common+'/>';
  }
  if(node.kind==="location"){
    var d=r*1.02;
    return '<polygon points="'+x+','+(y-d)+' '+(x+d)+','+y+' '+x+','+(y+d)+' '+(x-d)+','+y+'"'+common+'/>';
  }
  if(node.kind==="event"){
    return '<rect x="'+(x-r*1.25)+'" y="'+(y-r*.68)+'" width="'+(r*2.5)+'" height="'+(r*1.36)+'" rx="6"'+common+'/>';
  }
  if(node.kind==="faction" || node.kind==="organization"){
    var dx=r*.92,dy=r*.78;
    return '<polygon points="'+(x-dx)+','+y+' '+(x-dx*.45)+','+(y-dy)+' '+(x+dx*.45)+','+(y-dy)+' '+(x+dx)+','+y+' '+(x+dx*.45)+','+(y+dy)+' '+(x-dx*.45)+','+(y+dy)+'"'+common+'/>';
  }
  if(node.kind==="custom"){
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'"'+common+' stroke-dasharray="5 3"/>';
  }
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'"'+common+'/>';
}

function cubicPoint(a,c1,c2,b,t){
  var mt=1-t;
  return {
    x:mt*mt*mt*a.x+3*mt*mt*t*c1.x+3*mt*t*t*c2.x+t*t*t*b.x,
    y:mt*mt*mt*a.y+3*mt*mt*t*c1.y+3*mt*t*t*c2.y+t*t*t*b.y
  };
}

function graphLocalScope(){
  return graphActiveNucleus!=="all"||!!graphSearch.trim()||!!graphPathRequest||graphPerspective==="individual";
}
function graphNodeCaption(node,linked){
  if(!linked)return "Sem vínculos aqui";
  if(node.kind!=="character")return (KIND[node.kind]||KIND.custom).label;
  var data=window.TerraOmegaData||{};
  var name=node.ref||node.label;
  var value=String(data.characterOverrides?.[name]?.card?.codename||data.characters?.[name]?.card?.codename||"").trim();
  if(!value||/^(nenhum|nenhuma|não tem|não possui|sem codinome|desconhecido|não definido)(\b|$)/i.test(value)||value.toLowerCase()===String(node.label).toLowerCase()||value.toLowerCase()===String(name).toLowerCase())return "";
  return value.length>25?value.slice(0,24)+"…":value;
}
function graphEdgeCaption(edge){
  return String(edge.label||RELATION[edge.type]?.label||"Vínculo").trim();
}
function graphEdgeLabelSize(label){
  var short=label.length>24?label.slice(0,23)+"…":label;
  return {text:short,width:Math.max(34,short.length*6.3+16),height:20};
}
function placeGraphEdgeLabel(geometry,size,nodes,occupied,bounds){
  // Keep labels off portraits, names and previously placed labels.
  var positions=[[0,0],[0,-17],[0,17],[-22,0],[22,0],[-25,-16],[25,-16],[-25,16],[25,16],[0,-34],[0,34],[-42,0],[42,0]];
  var best=null,bestScore=Infinity;
  for(var [dx,dy] of positions){
    var x=geometry.mx+dx,y=geometry.my+dy;
    var box={x1:x-size.width/2,y1:y-size.height/2,x2:x+size.width/2,y2:y+size.height/2};
    var overlap=(a,b)=>Math.max(0,Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1))*Math.max(0,Math.min(a.y2,b.y2)-Math.max(a.y1,b.y1));
    var score=occupied.reduce((sum,b)=>sum+overlap(box,b)*4,0);
    for(var n of nodes){
      var r=Number(n.r)||38,half=Math.max(r,Math.min(100,String(n.label).length*4.2));
      score+=overlap(box,{x1:n.x-half-3,x2:n.x+half+3,y1:n.y-r-3,y2:n.y+r+35})*10;
    }
    if(box.x1<bounds.x||box.x2>bounds.x+bounds.w||box.y1<bounds.y||box.y2>bounds.y+bounds.h)score+=100000;
    score+=Math.hypot(dx,dy)*.1;
    if(score<bestScore){bestScore=score;best={x,y,box,dx,dy};}
  }
  if(bestScore>=8)return null;
  occupied.push(best.box);
  return best;
}
function curveForEdge(a,b,index,source,canvasBounds,zoneById){
  var qa=zoneById?zoneById.get(a.id):graphQuadrantForNode(a,source),qb=zoneById?zoneById.get(b.id):graphQuadrantForNode(b,source);
  var cross=!!(qa && qb && qa.id!==qb.id);
  var dx=b.x-a.x,dy=b.y-a.y;
  var length=Math.sqrt(dx*dx+dy*dy) || 1;

  if(!cross){
    var sign=index%2===0 ? 1 : -1;
    var amount=Math.min(42,Math.max(12,length*.08))*sign;
    var mx=(a.x+b.x)/2 + (-dy/length)*amount;
    var my=(a.y+b.y)/2 + (dx/length)*amount;
    var start=a,end=b;
    if(graphLocalScope()){
      var inset=(node,toward)=>{
        var vx=toward.x-node.x,vy=toward.y-node.y,len=Math.hypot(vx,vy)||1;
        var distance=Math.min((Number(node.r)||38)+4,length*.3);
        return {x:node.x+vx/len*distance,y:node.y+vy/len*distance};
      };
      var control={x:mx,y:my};
      start=inset(a,control);end=inset(b,control);
      return {d:"M "+start.x+" "+start.y+" Q "+mx+" "+my+" "+end.x+" "+end.y,
        mx:(start.x+2*mx+end.x)/4,my:(start.y+2*my+end.y)/4,cross:false};
    }
    return {d:"M "+a.x+" "+a.y+" Q "+mx+" "+my+" "+b.x+" "+b.y,mx:mx,my:my,cross:false};
  }

  var bounds=canvasBounds||graphCanvasBounds();
  var lanes=[
    {side:"top",score:(a.y-bounds.y)+(b.y-bounds.y)},
    {side:"bottom",score:(bounds.y+bounds.h-a.y)+(bounds.y+bounds.h-b.y)},
    {side:"left",score:(a.x-bounds.x)+(b.x-bounds.x)},
    {side:"right",score:(bounds.x+bounds.w-a.x)+(bounds.x+bounds.w-b.x)}
  ].sort(function(x,y){return x.score-y.score;});
  var side=lanes[0].side;
  var margin=18+(index%3)*12;
  var c1,c2;
  if(side==="top"){
    var yTop=bounds.y+margin;
    c1={x:a.x,y:yTop};c2={x:b.x,y:yTop};
  }else if(side==="bottom"){
    var yBottom=bounds.y+bounds.h-margin;
    c1={x:a.x,y:yBottom};c2={x:b.x,y:yBottom};
  }else if(side==="left"){
    var xLeft=bounds.x+margin;
    c1={x:xLeft,y:a.y};c2={x:xLeft,y:b.y};
  }else{
    var xRight=bounds.x+bounds.w-margin;
    c1={x:xRight,y:a.y};c2={x:xRight,y:b.y};
  }
  var mid=cubicPoint(a,c1,c2,b,.5);
  return {
    d:"M "+a.x+" "+a.y+" C "+c1.x+" "+c1.y+" "+c2.x+" "+c2.y+" "+b.x+" "+b.y,
    mx:mid.x,my:mid.y,cross:true
  };
}

function renderDefs(nodes){
  var markers=Object.keys(RELATION).map(function(type){
    var color=RELATION[type].color;
    return '<marker id="graph-arrow-'+type+'" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="strokeWidth">'+
      '<path d="M0,0 L7,3.5 L0,7 z" fill="'+color+'"/></marker>';
  }).join("");

  var clips=(nodes || []).filter(function(node){
    return !!nodeMedia(node).src;
  }).map(function(node){
    return '<clipPath id="graph-portrait-clip-'+svgId(node.id)+'">'+
      '<circle cx="'+node.x+'" cy="'+node.y+'" r="'+Math.max(10,node.r-3)+'"/>'+
    '</clipPath>';
  }).join("");

  return '<defs>'+
    '<filter id="graph-shadow" x="-40%" y="-40%" width="180%" height="180%">'+
      '<feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity=".18"/>'+
    '</filter>'+
    '<filter id="graph-selected" x="-50%" y="-50%" width="200%" height="200%">'+
      '<feDropShadow dx="0" dy="0" stdDeviation="7" flood-color="#b58a50" flood-opacity=".7"/>'+
    '</filter>'+
    '<pattern id="graph-grid" width="32" height="32" patternUnits="userSpaceOnUse">'+
      '<path d="M 32 0 L 0 0 0 32" fill="none" stroke="currentColor" stroke-opacity=".07" stroke-width="1"/>'+
    '</pattern>'+
    markers+
    clips+
  '</defs>';
}

function renderGraph(){
  var svg=document.getElementById("graphSvg");
  if(!svg || !graphData) return;
  // Avoid building the graph before its first visit. Once rendered, keep existing
  // visibility/authentication refreshes intact so restricted nodes are cleared.
  if(!graphSurfaceVisible()&&!svg.hasChildNodes()) return;

  var view=viewGraph();
  var canvas=document.getElementById("graphRelationsLayout");if(canvas)canvas.classList.toggle("graph-compact-scope",!!graphSearch.trim()||!!graphPathRequest||graphActiveNucleus!=="all"||graphPerspective==="individual");
  var nodes=visibleNodes(view).map(graphDisplayNode);
  var displayNodes=new Map(nodes.map(function(n){return [n.id,n];}));
  var nodeIds=new Set(displayNodes.keys());
  var edges=visibleEdges(nodeIds,displayNodes,view);
  var linkedIds=new Set(edges.flatMap(e=>[e.from,e.to]));
  var html=renderDefs(nodes);
  var bounds=graphCanvasBounds(null,view);
  var zonesById=new Map(nodes.map(n=>[n.id,graphQuadrantForNode(n,view)]));
  var focusSet=graphFocusActive() ? graphConnectedIds(graphFocusNodeId,view,nodes) : null;
  graphPathResult=graphPathRequest?shortestGraphPath(authorizedGraph(),graphPathRequest.from,graphPathRequest.to,"all"):null;
  var pathNodes=new Set(graphPathResult?.nodeIds||[]),pathEdges=new Set(graphPathResult?.edgeIds||[]);
  var localScope=graphLocalScope(),labelBoxes=[],hiddenLabels=0;
  var labelRoot=nodeIds.has(graphFocusNodeId)?graphFocusNodeId:nodeIds.has(selectedNodeId)?selectedNodeId:"";
  var detailedToggle=document.getElementById("graphDetailedLabels");
  if(detailedToggle){detailedToggle.setAttribute("aria-pressed",String(graphDetailedLabels));detailedToggle.textContent=graphDetailedLabels?"Rótulos: detalhado":"Rótulos: automático";}
  var activeConnections=new Set(labelRoot?[labelRoot]:[]);
  if(labelRoot)edges.forEach(e=>{if(e.from===labelRoot)activeConnections.add(e.to);if(e.to===labelRoot)activeConnections.add(e.from);});

  html+='<rect x="'+bounds.x+'" y="'+bounds.y+'" width="'+bounds.w+'" height="'+bounds.h+'" class="graph-grid-bg" fill="url(#graph-grid)"/>';

  (view && view.quadrants || []).forEach(function(q){
    html+='<g class="graph-zone">'+
      '<rect x="'+q.x+'" y="'+q.y+'" width="'+q.w+'" height="'+q.h+'" rx="18" fill="'+escapeAttr(q.bg)+'" stroke="'+escapeAttr(q.color)+'" stroke-opacity=".36" stroke-dasharray="4 5"/>'+
      '<text x="'+(q.x+18)+'" y="'+(q.y+26)+'" fill="'+escapeAttr(q.color)+'" class="graph-zone-title">'+escapeHtml(q.title)+'</text>'+
    '</g>';
  });

  edges.forEach(function(edge,index){
    var a=displayNodes.get(edge.from),b=displayNodes.get(edge.to);
    if(!a || !b) return;
    var geometry=curveForEdge(a,b,index,view,bounds,zonesById);
    var color=relationColor(edge.type);
    var selected=edge.id===selectedEdgeId;
    var focusRelevant=!!(focusSet && (graphExploreDepth===1?(edge.from===graphFocusNodeId||edge.to===graphFocusNodeId):(focusSet.has(edge.from)&&focusSet.has(edge.to))));
    var width=1.2+Number(edge.strength || 3)*.45;
    var dash=(edge.type==="tension" || edge.type==="enemy" || edge.type==="rivalry" || edge.type==="clone") ? ' stroke-dasharray="7 5"' : "";
    var marker=edge.directed ? ' marker-end="url(#graph-arrow-'+escapeAttr(edge.type)+')"' : "";
    var edgeClass=(selected?' selected':'')+(geometry.cross?' cross-nucleus':'')+(focusSet?(focusRelevant?' focus-relevant':' focus-muted'):'')+(graphPathResult?(pathEdges.has(edge.id)?' path-relevant':' path-muted'):'');
    var caption=graphEdgeCaption(edge);
    var relevant=!!labelRoot&&(edge.from===labelRoot||edge.to===labelRoot);
    var showLabel=!!(caption&&(pathEdges.has(edge.id)||selected||relevant||graphDetailedLabels));
    var size=graphEdgeLabelSize(caption);
    var labelPos=showLabel&&(labelBoxes.length<80||selected||relevant||pathEdges.has(edge.id))?placeGraphEdgeLabel(geometry,size,nodes,labelBoxes,bounds):null;
    if(showLabel&&!labelPos)hiddenLabels++;
    if(selected&&!labelPos)labelPos={x:geometry.mx,y:geometry.my,dx:0,dy:0};
    if(!graphDetailedLabels&&labelRoot&&!relevant&&!selected&&!pathEdges.has(edge.id))edgeClass+=" graph-context-muted";

    html+='<g class="graph-edge-group'+edgeClass+'" data-edge-id="'+escapeAttr(edge.id)+'" data-edge-index="'+index+'" tabindex="0" role="button" aria-label="'+escapeAttr((a.ref||a.label)+(edge.directed?" → ":" ↔ ")+(b.ref||b.label)+" · "+caption)+'">'+
      '<title>'+escapeHtml((a.ref||a.label)+(edge.directed?" → ":" ↔ ")+(b.ref||b.label)+" · "+caption)+'</title>'+
      '<path class="graph-edge-hit" d="'+geometry.d+'" stroke="transparent" stroke-width="16" fill="none"/>'+
      '<path class="graph-edge-line" d="'+geometry.d+'" stroke="'+color+'" stroke-width="'+width+'" fill="none"'+dash+marker+' opacity="'+(selected?'1':'.75')+'"/>'+
      (labelPos
        ? '<g class="graph-edge-label" data-label-dx="'+labelPos.dx+'" data-label-dy="'+labelPos.dy+'" transform="translate('+labelPos.x+' '+labelPos.y+')">'+
            '<rect x="'+(-size.width/2)+'" y="-10" width="'+size.width+'" height="20" rx="8" style="stroke:'+color+'"/>'+
            '<text x="0" y="4" text-anchor="middle">'+escapeHtml(size.text)+'</text>'+
          '</g>'
        : '')+
    '</g>';
  });

  if(!quickRelationState.draft && quickRelationState.picking && quickRelationState.sourceId){
    var quickSource=graphDisplayNodeById(quickRelationState.sourceId);
    if(quickSource){
      html+='<line id="graphConnectPreview" class="graph-connect-preview" x1="'+quickSource.x+'" y1="'+quickSource.y+'" x2="'+quickSource.x+'" y2="'+quickSource.y+'"/>';
    }
  }

  nodes.forEach(function(node){
    var selected=node.id===selectedNodeId;
    var kind=KIND[node.kind] || KIND.custom;
    var route=routeForNode(node);
    var matched=true;
    if(graphSearch){
      var needle=graphSearch.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
      var hay=[node.label,node.subtitle,node.ref].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
      matched=hay.indexOf(needle)!==-1;
    }

    var media=nodeMedia(node);
    var smallSrc=characterMediaApi()?.thumbnailUrl?.(media.src)||media.src;
    if(node.mediaMode==="character" && !media.src && graphSurfaceVisible()) queueGraphPortrait(node);

    var nodeVisual='';
    if(media.src){
      nodeVisual=
        '<g filter="'+(selected?'url(#graph-selected)':'url(#graph-shadow)')+'">'+
          '<circle cx="'+node.x+'" cy="'+node.y+'" r="'+node.r+'" fill="'+escapeAttr(node.color)+'" stroke="var(--graph-node-stroke,#fff)" stroke-width="2.5"/>'+
        '</g>'+
        '<foreignObject class="graph-node-portrait-fo" x="'+(node.x-node.r+3)+'" y="'+(node.y-node.r+3)+'" width="'+((node.r-3)*2)+'" height="'+((node.r-3)*2)+'" clip-path="url(#graph-portrait-clip-'+svgId(node.id)+')">'+
          '<div xmlns="http://www.w3.org/1999/xhtml" class="graph-node-portrait-frame" style="'+escapeAttr(media.style)+'">'+
            '<img src="'+escapeAttr(smallSrc)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'+
          '</div>'+
        '</foreignObject>'+
        '<circle cx="'+node.x+'" cy="'+node.y+'" r="'+(node.r-1.5)+'" fill="none" stroke="var(--graph-node-stroke,#fff)" stroke-width="2.5"/>';
    }else{
      nodeVisual=
        '<g filter="'+(selected?'url(#graph-selected)':'url(#graph-shadow)')+'">'+nodeShape(node)+'</g>'+
        '<text x="'+node.x+'" y="'+(node.y+3)+'" text-anchor="middle" class="graph-node-icon">'+escapeHtml(node.icon || kind.icon)+'</text>';
    }

    var captionText=graphNodeCaption(node,linkedIds.has(node.id));
    var focusClass="";
    if(focusSet){
      if(node.id===graphFocusNodeId) focusClass=" focus-primary";
      else if(focusSet.has(node.id)) focusClass=" focus-related";
      else focusClass=" focus-muted";
    }

    if(!graphDetailedLabels&&labelRoot&&!activeConnections.has(node.id)&&!focusSet&&!graphPathResult)focusClass+=" graph-context-muted";
    if(graphPathResult)focusClass+=(pathNodes.has(node.id)?" path-relevant":" path-muted");
    var nucleusContextClass="";
    if(graphActiveNucleus!=="all" && graphNucleusViewMode==="connections"){
      nucleusContextClass=(Array.isArray(node.nuclei)&&node.nuclei.includes(graphActiveNucleus))
        ? " nucleus-primary"
        : " nucleus-external";
    }

    html+='<g class="graph-node-v2'+(route?' routable':'')+(selected?' selected':'')+(matched?' search-match':' search-context')+focusClass+nucleusContextClass+'" data-node-id="'+escapeAttr(node.id)+'" tabindex="0" role="button" aria-label="'+escapeAttr(node.label)+'">'+
      nodeVisual+
      '<circle class="graph-node-drag-hit" cx="'+node.x+'" cy="'+node.y+'" r="'+Math.max(46,node.r+14)+'" fill="transparent" style="touch-action:none"/>'+
      '<title>'+escapeHtml(node.label)+'</title>'+
      '<text x="'+node.x+'" y="'+(node.y+node.r+18)+'" text-anchor="middle" class="graph-node-label">'+escapeHtml(String(node.label).length>23?String(node.label).slice(0,22)+"…":node.label)+'</text>'+
      (captionText?'<text x="'+node.x+'" y="'+(node.y+node.r+34)+'" text-anchor="middle" class="graph-node-kind">'+escapeHtml(captionText)+'</text>':"")+
      (normalizeVisibility(node.visibility)!=="public"
        ? '<text x="'+(node.x+node.r*.76)+'" y="'+(node.y-node.r*.7)+'" text-anchor="middle" class="graph-node-visibility">'+(node.visibility==="master"?"🔒":"⚠")+'</text>'
        : '')+
    '</g>';
  });

  svg.innerHTML=html;
  var labelStatus=document.getElementById("graphLabelStatus");
  if(labelStatus)labelStatus.textContent=hiddenLabels?"Alguns rótulos foram recolhidos para evitar sobreposição. Clique no vínculo ou consulte os detalhes.":graphDetailedLabels?"Rótulos visíveis onde houver espaço.":"Selecione um personagem ou vínculo para ver os rótulos.";

  svg.querySelectorAll("[data-node-id]").forEach(function(group){
    bindGraphViewDrag(svg,group);
    var choose=function(){
      var id=group.getAttribute("data-node-id") || "";
      if(selectQuickTarget(id)) return;
      if(selectedNodeId===id){selectedNodeId="";selectedEdgeId="";graphFocusNodeId="";}
      else{selectedNodeId=id;selectedEdgeId="";graphFocusNodeId=graphPerspective==="published"?id:"";}
      renderGraph();
      renderInspector();
      // Keep the map in view; the details remain directly below.
    };
    group.addEventListener("click",function(event){
      event.stopPropagation();
      if(Date.now()<graphSuppressClickUntil) return;
      choose();
    });
    group.addEventListener("keydown",function(event){
      if(event.key==="Enter" || event.key===" "){ event.preventDefault(); choose(); }
    });
    group.addEventListener("dblclick",function(event){
      event.stopPropagation();
      if(Date.now()<graphSuppressClickUntil) return;
      var node=nodeById(group.getAttribute("data-node-id"));
      openNodeRoute(node);
    });
  });

  if(!quickRelationState.draft && quickRelationState.picking){
    svg.addEventListener("pointermove",function(event){
      var line=svg.querySelector("#graphConnectPreview");
      if(!line) return;
      var point=svgPointFromEvent(svg,event);
      var previewBounds=graphCanvasBounds();
      line.setAttribute("x2",Math.max(previewBounds.x,Math.min(previewBounds.x+previewBounds.w,point.x)));
      line.setAttribute("y2",Math.max(previewBounds.y,Math.min(previewBounds.y+previewBounds.h,point.y)));
    },{passive:true});
  }

  svg.querySelectorAll("[data-edge-id]").forEach(function(group){
    var chooseEdge=function(){
      var id=group.getAttribute("data-edge-id")||"";
      selectedEdgeId=selectedEdgeId===id?"":id;
      selectedNodeId="";graphFocusNodeId="";renderGraph();renderInspector();
    };
    group.addEventListener("click",function(event){event.stopPropagation();chooseEdge();});
    group.addEventListener("keydown",function(event){if(event.key==="Enter"||event.key===" "){event.preventDefault();chooseEdge();}});
  });

  setupGraphPanZoom(svg);
  applyGraphScale();
  updateGraphFocusButton();
  updateFullscreenUi();
  updateGraphViewResetButton();
  updateGraphStats(nodes,edges);
  renderLegend();
  renderGraphExplorer(nodes,edges);
  document.dispatchEvent(new CustomEvent("terra-omega:graph-rendered",{detail:{nodes:nodes.length,edges:edges.length}}));
}

function updateGraphStats(nodes,edges){
  var entity=document.getElementById("graphEntityCount");
  var relation=document.getElementById("graphRelationCount");
  var visible=document.getElementById("graphVisibleCount");
  var view=viewGraph();
  if(entity) entity.textContent=String(view ? view.nodes.length : 0);
  if(relation) relation.textContent=String((edges||[]).length);
  if(visible) visible.textContent=String((nodes || []).length);
}

function renderLegend(){
  var root=document.getElementById("graphLegend");
  if(!root) return;
  var view=viewGraph();
  var used=new Set((view && view.edges || []).map(function(edge){ return edge.type; }));
  root.innerHTML='<button type="button" data-graph-legend="all" aria-pressed="'+(graphRelationFilter==="all"?'true':'false')+'">Todos os vínculos</button>'+Object.keys(RELATION).filter(function(type){ return used.has(type)||graphRelationFilter===type; }).map(function(type){
    return '<button type="button" data-graph-legend="'+escapeAttr(type)+'" aria-pressed="'+(graphRelationFilter===type?'true':'false')+'">'+
      '<span style="background:'+RELATION[type].color+'"></span>'+escapeHtml(RELATION[type].label)+'</button>';
  }).join("");

  root.querySelectorAll("[data-graph-legend]").forEach(function(button){
    button.addEventListener("click",function(){
      var type=button.getAttribute("data-graph-legend");
      graphPathRequest=null;graphPathResult=null;
      stashPerspectivePositions();
      graphRelationFilter=graphRelationFilter===type ? "all" : type;
      if(graphPerspective==="individual")restorePerspectivePositions();
      var select=document.getElementById("graphRelationFilter");
      if(select) select.value=graphRelationFilter;
      renderGraph();renderInspector();fitGraphView(false);
    });
  });
}

function inspectorEmpty(){
  return '<div class="graph-inspector-empty">'+
    '<div class="graph-inspector-symbol">◎</div>'+
    '<strong>Selecione uma entidade ou relação</strong>'+
    '<p>Clique em um nó ou vínculo para ver detalhes e conexões.'+
      (canEdit() ? ' Para criar um vínculo: selecione uma bolinha e use <strong>Conectar</strong>.' : '')+
    '</p>'+
  '</div>';
}

function renderInspector(){
  var root=document.getElementById("graphInspector");
  if(!root) return;

  if(selectedNodeId){
    var node=nodeById(selectedNodeId);
    if(!registryNodeAllowed(node)){ selectedNodeId=""; root.innerHTML=inspectorEmpty(); return; }
    var kind=KIND[node.kind] || KIND.custom;
    var route=routeForNode(node);
    var view=authorizedGraph();
    var relations=(view && view.edges || []).filter(function(edge){
      return (edge.from===node.id || edge.to===node.id) && allowed(edge.visibility);
    });

    root.innerHTML='<div class="graph-inspector-card">'+
      inspectorPortrait(node,"large")+
      '<div class="graph-inspector-kicker">'+escapeHtml(kind.icon+" "+kind.label)+'</div>'+
      '<h3>'+escapeHtml(node.label)+'</h3>'+
      (node.subtitle ? '<p class="graph-inspector-subtitle">'+escapeHtml(node.subtitle)+'</p>' : '')+
      '<div class="graph-inspector-meta">'+
        '<span>'+escapeHtml(node.visibility==="master"?"🔒 Mestre":(node.visibility==="spoiler"?"⚠️ Spoiler":"🌐 Público"))+'</span>'+
        '<span>'+relations.length+(relations.length===1?" relação":" relações")+'</span>'+
      '</div>'+
      '<div class="graph-inspector-actions">'+
        (route ? '<button type="button" id="graphInspectorOpen">Abrir entidade →</button>' : '')+
        '<button type="button" id="graphInspectorFocus">'+(graphFocusNodeId===node.id?'◎ Rede completa':'🎯 Focar conexões')+'</button>'+
        '<button type="button" id="graphInspectorIndividual">Explorar rede individual</button>'+
        (canEdit() ? '<button type="button" id="graphInspectorConnect" class="primary">🔗 Conectar</button><button type="button" id="graphInspectorEdit">⚙️ Editar</button>' : '')+
      '</div>'+
      '<div class="graph-inspector-relations">'+
        '<div class="graph-inspector-heading">Conexões diretas</div>'+
        (relations.length ? relations.map(function(edge){
          var other=nodeById(edge.from===node.id ? edge.to : edge.from);
          var info=RELATION[edge.type] || RELATION.other;
          return '<button type="button" data-inspector-edge="'+escapeAttr(edge.id)+'">'+
            '<span class="graph-inspector-relation-dot" style="background:'+info.color+'"></span>'+
            '<span><strong>'+escapeHtml(other ? other.label : "Entidade")+'</strong><small>'+escapeHtml((edge.directed?(edge.from===node.id?"→ ":"← "):"↔ ")+(edge.label || info.label))+'</small></span>'+
          '</button>';
        }).join("") : '<p class="graph-inspector-none">Nenhuma conexão registrada.</p>')+
      '</div>'+
    '</div>';

    hydrateInspectorPortraits(root);
    var open=document.getElementById("graphInspectorOpen");
    if(open) open.addEventListener("click",function(){ openNodeRoute(node); });
    var focus=document.getElementById("graphInspectorFocus");
    if(focus) focus.addEventListener("click",function(){
      setGraphFocus(node.id,graphFocusNodeId===node.id ? false : true);
    });
    var individual=document.getElementById("graphInspectorIndividual");
    if(individual) individual.addEventListener("click",function(){setGraphPerspective("individual",node.id);});
    var connect=document.getElementById("graphInspectorConnect");
    if(connect) connect.addEventListener("click",function(){ beginQuickPick(node.id,{draft:false}); });
    var edit=document.getElementById("graphInspectorEdit");
    if(edit) edit.addEventListener("click",function(){ openGraphEditor("nodes",node.id); });
    root.querySelectorAll("[data-inspector-edge]").forEach(function(button){
      button.addEventListener("click",function(){
        selectedEdgeId=button.getAttribute("data-inspector-edge");
        selectedNodeId="";
        graphFocusNodeId="";
        renderGraph();
        renderInspector();
      });
    });
    return;
  }

  if(selectedEdgeId){
    var edge=edgeById(selectedEdgeId);
    if(!edge||!allowed(edge.visibility)){ selectedEdgeId=""; root.innerHTML=inspectorEmpty(); return; }
    var from=nodeById(edge.from),to=nodeById(edge.to);
    if(!registryNodeAllowed(from)||!registryNodeAllowed(to)){selectedEdgeId="";root.innerHTML=inspectorEmpty();return;}
    var relation=RELATION[edge.type] || RELATION.other;

    root.innerHTML='<div class="graph-inspector-card relation">'+
      '<div class="graph-relation-portraits">'+
        '<div>'+inspectorPortrait(from,"small")+'<span>'+escapeHtml(from ? from.label : edge.from)+'</span></div>'+
        '<div class="graph-relation-portrait-arrow">'+(edge.directed?"→":"↔")+'</div>'+
        '<div>'+inspectorPortrait(to,"small")+'<span>'+escapeHtml(to ? to.label : edge.to)+'</span></div>'+
      '</div>'+
      '<div class="graph-inspector-kicker" style="color:'+relation.color+'">'+escapeHtml(relation.label)+'</div>'+
      '<h3>'+escapeHtml(edge.label || relation.label)+'</h3>'+
      '<div class="graph-inspector-route">'+
        '<button type="button" data-inspector-node="'+escapeAttr(edge.from)+'">'+escapeHtml(from ? from.label : edge.from)+'</button>'+
        '<span>'+(edge.directed?"→":"↔")+'</span>'+
        '<button type="button" data-inspector-node="'+escapeAttr(edge.to)+'">'+escapeHtml(to ? to.label : edge.to)+'</button>'+
      '</div>'+
      '<div class="graph-strength"><span>Intensidade</span><strong>'+("●".repeat(edge.strength))+'<i>'+("○".repeat(5-edge.strength))+'</i></strong></div>'+
      (edge.note ? '<p class="graph-inspector-note">'+escapeHtml(edge.note)+'</p>' : '')+
      '<div class="graph-inspector-meta"><span>'+escapeHtml(edge.visibility==="master"?"🔒 Mestre":(edge.visibility==="spoiler"?"⚠️ Spoiler":"🌐 Público"))+'</span></div>'+
      (canEdit() ? '<div class="graph-inspector-actions"><button type="button" id="graphInspectorEditEdge">✏️ Editar relação</button></div>' : '')+
    '</div>';

    hydrateInspectorPortraits(root);
    root.querySelectorAll("[data-inspector-node]").forEach(function(button){
      button.addEventListener("click",function(){
        selectedNodeId=button.getAttribute("data-inspector-node");
        selectedEdgeId="";
        graphFocusNodeId=selectedNodeId;
        renderGraph();renderInspector();
      });
    });
    var editEdge=document.getElementById("graphInspectorEditEdge");
    if(editEdge) editEdge.addEventListener("click",function(){ openGraphEditor("edges",edge.id); });
    return;
  }

  root.innerHTML=inspectorEmpty();
}

function openNodeRoute(node){
  var route=routeForNode(node);
  var r=router();
  if(route && r && r.go){
    if(graphFullscreen) toggleGraphFullscreen(false);
    r.go(route);
  }else showToast("Esta entidade ainda não possui um destino navegável.","info",3500);
}

function updateFilterOptions(){
  var relation=document.getElementById("graphRelationFilter");
  if(relation){
    relation.innerHTML='<option value="all">Todos os vínculos</option>'+
      Object.keys(RELATION).map(function(type){
        return '<option value="'+type+'">'+escapeHtml(RELATION[type].label)+'</option>';
      }).join("");
    relation.value=graphRelationFilter;
  }

  var entity=document.getElementById("graphEntityFilter");
  if(entity){
    entity.innerHTML='<option value="all">Todas as entidades</option>'+
      Object.keys(KIND).map(function(kind){
        return '<option value="'+kind+'">'+escapeHtml(KIND[kind].icon+" "+KIND[kind].label)+'</option>';
      }).join("");
    entity.value=graphEntityFilter;
  }
}

function setupQuickRelation(){
  var connectCancel=document.getElementById("graphConnectCancelBtn");
  if(connectCancel) connectCancel.addEventListener("click",cancelQuickRelation);

  var connectChoose=document.getElementById("graphConnectChooseBtn");
  if(connectChoose) connectChoose.addEventListener("click",function(){
    if(quickRelationState.sourceId) openQuickRelation(quickRelationState.sourceId,"",{draft:false});
  });

  var modal=document.getElementById("graphQuickRelationModal");
  if(modal) modal.addEventListener("click",function(event){
    if(event.target===modal) cancelQuickRelation();
  });

  var close=document.getElementById("graphQuickRelationClose");
  var cancel=document.getElementById("graphQuickCancel");
  var save=document.getElementById("graphQuickSave");
  var pick=document.getElementById("graphQuickPickBtn");
  var target=document.getElementById("graphQuickTarget");

  if(close) close.addEventListener("click",cancelQuickRelation);
  if(cancel) cancel.addEventListener("click",cancelQuickRelation);
  if(save) save.addEventListener("click",saveQuickRelation);
  if(pick) pick.addEventListener("click",function(){
    beginQuickPick(quickRelationState.sourceId,{draft:quickRelationState.draft});
  });
  if(target) target.addEventListener("change",function(){
    quickRelationState.targetId=target.value || "";
    updateQuickPair();
  });

  document.addEventListener("keydown",function(event){
    if(event.key!=="Escape") return;
    var quickModal=document.getElementById("graphQuickRelationModal");
    if((quickModal && quickModal.classList.contains("show")) || quickRelationState.picking){
      event.preventDefault();
      cancelQuickRelation();
    }
  });
}

function activeNucleus(){
  return graphActiveNucleus==="all" ? null : graphNucleus(graphActiveNucleus,graphData);
}

function updateNucleusPickerUi(){
  if(graphActiveNucleus!=="all" && !graphNucleus(graphActiveNucleus,graphData)) graphActiveNucleus="all";
  var mobileSelect=document.getElementById("graphNucleusMobileSelect");
  var mobileMode=document.getElementById("graphNucleusMobileMode");
  if(mobileSelect){
    var nuclei=graphData && Array.isArray(graphData.nuclei) ? graphData.nuclei : [];
    var mobileHtml='<option value="all">Todos os núcleos</option>';
    nuclei.forEach(function(item){
      mobileHtml+='<option value="'+escapeAttr(item.id)+'">'+escapeHtml(item.label)+'</option>';
    });
    mobileSelect.innerHTML=mobileHtml;
    mobileSelect.value=graphActiveNucleus;
  }
  if(mobileMode){
    mobileMode.value=graphNucleusViewMode;
    mobileMode.disabled=graphActiveNucleus==="all";
  }
  var current=activeNucleus();
  var active=!!current;
  var view=viewGraph();
  var visibleCount=(view&&view.nodes||[]).filter(function(node){return allowed(node.visibility);}).length;
  var modeLabel=graphNucleusViewMode==="connections" ? "Núcleo + conexões" : "Somente núcleo";

  var layout=document.getElementById("graphRelationsLayout");
  if(layout){
    layout.classList.toggle("graph-nucleus-active",active);
    if(active) layout.style.setProperty("--graph-nucleus-color",current.color||"var(--accent)");
    else layout.style.removeProperty("--graph-nucleus-color");
  }

  var title=document.getElementById("graphCanvasTitle");
  var hint=document.getElementById("graphCanvasHint");
  var root=(graphData?.nodes||[]).find(n=>n.id===graphIndividualRoot&&registryNodeAllowed(n));
  if(title) title.textContent=graphPathRequest?"Caminho entre entidades":graphSearch.trim()?"Resultados da busca":graphPerspective==="individual"?(root?root.label:"Visão individual"):active?current.label:graphPerspective==="nuclei"?"Mapa por núcleos":graphPerspective==="general"?"Rede geral":"Mapa de relações";
  if(hint){
    hint.textContent=graphPathRequest?"Somente as entidades do caminho pesquisado":graphSearch.trim()?"Resultados na rede autorizada · selecione uma entidade":graphPerspective==="individual"?"Selecione uma entidade para ver seus detalhes":active
      ? visibleCount+(visibleCount===1?" entidade":" entidades")+" · "+(view?.edges?.length||0)+" vínculos · clique para explorar"
      : "Arraste o fundo para navegar · roda/pinça ajusta o zoom · arraste bolinhas para reorganizar só na sua tela.";
  }

  var badge=document.getElementById("graphNucleusBadge");
  if(badge){
    badge.hidden=!active;
    badge.innerHTML=active
      ? '<span class="graph-nucleus-badge-dot" style="background:'+escapeAttr(current.color||"#6f6862")+'"></span>'+
        '<span><strong>'+escapeHtml(current.label)+'</strong><small>'+escapeHtml(modeLabel)+'</small></span>'
      : "";
  }

  updatePerspectiveControls();
}

function setGraphNucleus(id,options){
  options=options||{};
  graphPathRequest=null;graphPathResult=null;
  graphSearchPrevious=null;graphSearch="";var searchInput=document.getElementById("graphSearch");if(searchInput)searchInput.value="";
  var next=String(id||"all");
  if(next!=="all" && !graphNucleus(next,graphData)) next="all";
  stashPerspectivePositions();
  if(next!=="all")graphPerspective="nuclei";
  else if(graphPerspective==="individual")graphPerspective="nuclei";
  graphActiveNucleus=next;
  restorePerspectivePositions();
  selectedNodeId="";
  selectedEdgeId="";
  graphFocusNodeId="";
  graphViewCenter={x:null,y:null};
  updateNucleusPickerUi();
  renderGraph();
  renderInspector();
  if(options.fit!==false) setTimeout(function(){fitGraphView(false);},20);
  return graphActiveNucleus;
}

function setGraphNucleusMode(mode,options){
  graphPathRequest=null;graphPathResult=null;
  stashPerspectivePositions();
  graphNucleusViewMode=mode==="connections" ? "connections" : "only";
  restorePerspectivePositions();
  updateNucleusPickerUi();
  if(graphActiveNucleus!=="all"){
    selectedNodeId="";
    selectedEdgeId="";
    graphFocusNodeId="";
    graphViewCenter={x:null,y:null};
    renderGraph();renderInspector();
    if(!options||options.fit!==false) setTimeout(function(){fitGraphView(false);},20);
  }
  return graphNucleusViewMode;
}

function setGraphExploreDepth(value){
  stashPerspectivePositions();graphExploreDepth=Math.max(1,Math.min(3,Math.round(Number(value)||1)));
  if(graphPerspective==="individual"){restorePerspectivePositions();graphProjectionCache=null;}
  renderGraph();renderInspector();if(graphPerspective==="individual")fitGraphView(false);
  return graphExploreDepth;
}
function clearGraphPath(){
  graphPathRequest=null;graphPathResult=null;restorePerspectivePositions();updateNucleusPickerUi();renderGraph();renderInspector();fitGraphView(false);
}
function findGraphPath(from,to){
  var graph=authorizedGraph(),ids=new Set(graph.nodes.map(n=>n.id));
  if(!ids.has(from)||!ids.has(to)||from===to){clearGraphPath();return null;}
  // Path searches explicitly span the full authorized network, not a hidden or filtered subgraph.
  graphSearch="";graphEntityFilter="all";graphRelationFilter="all";
  ["graphSearch","graphEntityFilter","graphRelationFilter"].forEach((id,i)=>{var el=document.getElementById(id);if(el)el.value=i?"all":"";});
  setGraphPerspective("general");
  graphPathRequest={from:from,to:to};restorePerspectivePositions();updateNucleusPickerUi();renderGraph();renderInspector();fitGraphView(false);
  return graphPathResult?clone(graphPathResult):null;
}
function renderGraphExplorer(nodes,edges){
  var depth=document.getElementById("graphExploreDepth");
  if(depth)depth.value=String(graphExploreDepth);
  var details=document.getElementById("graphExplorer"),from=document.getElementById("graphPathFrom"),to=document.getElementById("graphPathTo"),status=document.getElementById("graphPathStatus"),result=document.getElementById("graphPathResult"),clear=document.getElementById("graphPathClear");
  if(!details||!from||!to||!status||!result)return;
  var authorized=authorizedGraph(),byId=new Map(authorized.nodes.map(n=>[n.id,n])),byEdge=new Map(authorized.edges.map(e=>[e.id,e]));
  var ordered=authorized.nodes.slice().sort((a,b)=>String(a.label).localeCompare(String(b.label),"pt-BR")||a.id.localeCompare(b.id));
  var options='<option value="">Selecionar entidade</option>'+ordered.map(n=>'<option value="'+escapeAttr(n.id)+'">'+escapeHtml(n.label)+'</option>').join("");
  [from,to].forEach(el=>{var old=el.value;if(el.dataset.signature!==options){el.innerHTML=options;el.dataset.signature=options;el.value=byId.has(old)?old:"";}});
  if(graphPathRequest&&(!byId.has(graphPathRequest.from)||!byId.has(graphPathRequest.to))){graphPathRequest=null;graphPathResult=null;}
  if(graphPathRequest){from.value=graphPathRequest.from;to.value=graphPathRequest.to;}
  if(clear)clear.disabled=!graphPathRequest;
  status.textContent=graphPathRequest?(graphPathResult?graphPathResult.hops+" vínculo(s) no caminho mais curto.":"Nenhum caminho registrado entre as entidades no modo atual."):"Busca na rede completa autorizada; percorre vínculos em ambos os sentidos.";
  var resultHtml=graphPathResult?graphPathResult.nodeIds.map((id,i)=>{
    var edge=i?byEdge.get(graphPathResult.edgeIds[i-1]):null;
    var direction=edge&&edge.directed?(edge.from===graphPathResult.nodeIds[i-1]?" → ":" ← "):" ↔ ";
    return (edge?'<li class="graph-path-link">'+escapeHtml(direction+(edge.label||RELATION[edge.type]?.label||"Vínculo"))+'</li>':'')+'<li><button type="button" data-graph-explore-node="'+escapeAttr(id)+'">'+escapeHtml(byId.get(id)?.label||"Entidade")+'</button></li>';
  }).join(""):"";
  if(result.innerHTML!==resultHtml)result.innerHTML=resultHtml;
  var list=document.getElementById("graphEntityList"),count=document.getElementById("graphListCount");
  if(count)count.textContent=nodes.length+" entidades · "+edges.length+" vínculos visíveis";
  if(!list)return;
  if(!details.open){list.innerHTML="";return;}
  var counts=new Map(nodes.map(n=>[n.id,0]));edges.forEach(e=>{counts.set(e.from,(counts.get(e.from)||0)+1);counts.set(e.to,(counts.get(e.to)||0)+1);});
  var html=nodes.slice().sort((a,b)=>String(a.label).localeCompare(String(b.label),"pt-BR")||a.id.localeCompare(b.id)).map(n=>'<button type="button" data-graph-explore-node="'+escapeAttr(n.id)+'" aria-pressed="'+(n.id===selectedNodeId?'true':'false')+'"><strong>'+escapeHtml(n.label)+'</strong><small>'+escapeHtml(KIND[n.kind]?.label||"Entidade")+' · '+(counts.get(n.id)||0)+' vínculo(s)</small></button>').join("")||'<p>Nenhuma entidade corresponde aos filtros.</p>';
  if(list.innerHTML!==html)list.innerHTML=html;
}
function setupGraphExplorer(){
  var details=document.getElementById("graphExplorer"),depth=document.getElementById("graphExploreDepth"),find=document.getElementById("graphPathFind"),clear=document.getElementById("graphPathClear");
  if(depth)depth.addEventListener("change",()=>setGraphExploreDepth(depth.value));
  if(find)find.addEventListener("click",()=>{
    var from=document.getElementById("graphPathFrom").value,to=document.getElementById("graphPathTo").value;
    if(!from||!to||from===to){clearGraphPath();document.getElementById("graphPathStatus").textContent="Escolha duas entidades diferentes.";return;}
    findGraphPath(from,to);
  });
  if(clear)clear.addEventListener("click",clearGraphPath);
  if(details){
    details.addEventListener("toggle",()=>renderGraph());
    details.addEventListener("click",event=>{
      var btn=event.target.closest("[data-graph-explore-node]");
      if(!btn)return;
      var id=btn.getAttribute("data-graph-explore-node"),node=nodeById(id);
      if(!registryNodeAllowed(node))return;
      selectedNodeId=id;selectedEdgeId="";graphFocusNodeId=graphPathResult?"":id;
      var display=graphDisplayNodeById(id)||node;graphViewCenter={x:display.x,y:display.y};
      renderGraph();renderInspector();
      var inspector=document.getElementById("graphInspector");if(inspector&&graphCompactViewport())inspector.scrollIntoView({block:"nearest",behavior:"smooth"});
    });
  }
}

function setupGraphView(){
  graphScale=1;
  updateFilterOptions();
  var perspective=document.getElementById("graphPerspective"),individual=document.getElementById("graphIndividualRoot");
  if(perspective)perspective.addEventListener("change",()=>setGraphPerspective(perspective.value));
  if(individual)individual.addEventListener("change",()=>setGraphPerspective("individual",individual.value));
  setupGraphExplorer();
  var labelToggle=document.getElementById("graphDetailedLabels");
  if(labelToggle)labelToggle.addEventListener("click",function(){graphDetailedLabels=!graphDetailedLabels;renderGraph();renderInspector();});

  var search=document.getElementById("graphSearch");
  if(search) search.addEventListener("input",function(){
    graphPathRequest=null;graphPathResult=null;
    var value=search.value||"";
    if(value.trim()&&!graphSearch.trim()){
      stashPerspectivePositions();graphSearchPrevious={mode:graphPerspective,nucleus:graphActiveNucleus};graphPerspective="general";graphActiveNucleus="all";
    }
    graphSearch=value;
    if(!value.trim()&&graphSearchPrevious){graphPerspective=graphSearchPrevious.mode;graphActiveNucleus=graphSearchPrevious.nucleus;graphSearchPrevious=null;}
    graphViewPositions=Object.create(null);graphViewCenter={x:null,y:null};graphFocusNodeId="";selectedNodeId="";selectedEdgeId="";
    updateNucleusPickerUi();renderGraph();renderInspector();fitGraphView(false);
  });

  var entity=document.getElementById("graphEntityFilter");
  if(entity) entity.addEventListener("change",function(){
    graphPathRequest=null;graphPathResult=null;
    graphEntityFilter=entity.value || "all";
    renderGraph();renderInspector();
  });

  var relation=document.getElementById("graphRelationFilter");
  if(relation) relation.addEventListener("change",function(){
    graphPathRequest=null;graphPathResult=null;
    stashPerspectivePositions();
    graphRelationFilter=relation.value || "all";
    if(graphPerspective==="individual")restorePerspectivePositions();
    renderGraph();renderInspector();
  });

  var mobileNucleus=document.getElementById("graphNucleusMobileSelect");
  if(mobileNucleus) mobileNucleus.addEventListener("change",function(){
    setGraphNucleus(mobileNucleus.value||"all",{fit:true});
  });

  var mobileNucleusMode=document.getElementById("graphNucleusMobileMode");
  if(mobileNucleusMode) mobileNucleusMode.addEventListener("change",function(){
    setGraphNucleusMode(mobileNucleusMode.value,{fit:true});
  });

  updateNucleusPickerUi();

  var clear=document.getElementById("graphClearFilters");
  if(clear) clear.addEventListener("click",function(){
    graphPathRequest=null;graphPathResult=null;
    if(graphSearchPrevious){graphPerspective=graphSearchPrevious.mode;graphActiveNucleus=graphSearchPrevious.nucleus;graphSearchPrevious=null;}
    graphSearch="";graphEntityFilter="all";graphRelationFilter="all";
    if(search) search.value="";
    if(entity) entity.value="all";
    if(relation) relation.value="all";
    selectedNodeId="";selectedEdgeId="";graphFocusNodeId="";
    updateNucleusPickerUi();renderGraph();renderInspector();fitGraphView(false);
  });

  var edit=document.getElementById("graphOpenBtn");
  if(edit) edit.addEventListener("click",function(){ openGraphEditor("layout",""); });

  var resetView=document.getElementById("graphViewResetBtn");
  if(resetView) resetView.addEventListener("click",function(){ resetGraphViewPositions(true); });

  var zoomOut=document.getElementById("graphZoomOut");
  var zoomIn=document.getElementById("graphZoomIn");
  var zoomRange=document.getElementById("graphZoomRange");
  var fit=document.getElementById("graphFitBtn");
  var focus=document.getElementById("graphFocusBtn");
  var fullscreen=document.getElementById("graphFullscreenBtn");
  var inspectorToggle=document.getElementById("graphInspectorToggleBtn");

  if(zoomOut) zoomOut.addEventListener("click",function(){ setGraphScale(graphScale-.1,true); });
  if(zoomIn) zoomIn.addEventListener("click",function(){ setGraphScale(graphScale+.1,true); });
  if(zoomRange) zoomRange.addEventListener("input",function(){ setGraphScale(Number(zoomRange.value)/100,true); });
  if(fit) fit.addEventListener("click",function(){ fitGraphView(true); });
  if(focus) focus.addEventListener("click",function(){
    if(!selectedNodeId) return;
    setGraphFocus(selectedNodeId,graphFocusNodeId===selectedNodeId ? false : true);
  });
  if(fullscreen) fullscreen.addEventListener("click",function(){ toggleGraphFullscreen(); });
  if(inspectorToggle) inspectorToggle.addEventListener("click",toggleGraphInspector);

  applyGraphScale();
  updateGraphFocusButton();
  updateFullscreenUi();
  updateConnectBar();

  var svg=document.getElementById("graphSvg");
  if(svg){
    setupGraphPanZoom(svg);
    svg.addEventListener("click",function(event){
      if(Date.now()<graphPanSuppressClickUntil) return;
      if(event.target===svg || event.target.classList.contains("graph-grid-bg")){
        if(quickRelationState.picking){
          showToast("Escolha uma bolinha de destino ou cancele a conexão.","info",2800);
          return;
        }
        selectedNodeId="";
        selectedEdgeId="";
        graphFocusNodeId="";
        renderGraph();
        renderInspector();
      }
    });
  }

  document.addEventListener("keydown",function(event){
    if(event.key!=="Escape") return;
    if(!graphFullscreen) return;
    var quickModal=document.getElementById("graphQuickRelationModal");
    if((quickModal && quickModal.classList.contains("show")) || quickRelationState.picking) return;
    event.preventDefault();
    toggleGraphFullscreen(false);
  });

  var resizeFrame=0,lastCompactViewport=graphCompactViewport();
  window.addEventListener("resize",function(){
    if(resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame=requestAnimationFrame(function(){
      resizeFrame=0;
      if(lastCompactViewport!==graphCompactViewport()){
        lastCompactViewport=graphCompactViewport();graphProjectionCache=null;restorePerspectivePositions();
        if(graphSurfaceVisible())renderGraph();
      }
      if(!graphSurfaceVisible())return;
      if(graphActiveNucleus!=="all"||graphSearch.trim()||graphPathRequest||graphPerspective==="individual"){
        graphViewCenter={x:null,y:null};
        fitGraphView(false);
      }else{
        applyGraphScale();
      }
    });
  });

  refreshGraphAccess();
  setupQuickRelation();
}

async function refreshGraphAccess(){
  var edit=document.getElementById("graphOpenBtn");
  if(!edit) return;

  if(!canEdit()){
    edit.disabled=true;
    edit.title="Entre como editor para administrar o grafo";
    return;
  }

  var ready=await supportsGraphV3();
  edit.disabled=!ready;
  edit.title=ready
    ? "Criar, editar ou excluir entidades e relações"
    : "Publique o checkpoint desta etapa para ativar Relações 2.0 + Biblioteca de Mídia no backend";
}

function editorGraph(){ return editorDraft || graphData; }

function makeId(prefix,label){
  var base=slugify(label || prefix) || prefix;
  var graph=editorGraph();
  var used=new Set((graph.nodes || []).map(function(n){ return n.id; })
    .concat((graph.edges || []).map(function(e){ return e.id; }))
    .concat((graph.nuclei || []).map(function(n){ return n.id; })));
  var candidate=base;
  var i=2;
  while(used.has(candidate)){ candidate=base+"-"+i; i++; }
  return candidate;
}


function graphEditorOpen(){return !!document.getElementById("graphEditorModal")?.classList.contains("show");}
function graphDraftSnapshot(){return {graph:editorDraft,removed:[...editorRemovedPrivate].sort()};}
function graphDraftDirty(){return !!(editorTracker&&editorTracker.isDirty());}
function updateGraphEditorStatus(){
  if(!editorDraft||!editorTracker)return;
  var foundation=window.TerraOmegaApp.adminFoundation;
  foundation.setEditorialStatus(document.getElementById("graphEditorDraftStatus"),editorBusy?"saving":graphDraftDirty()?"dirty":"idle",
    editorBusy?"Operação em andamento…":graphDraftDirty()?"Alterações não salvas":"Sem alterações pendentes");
  document.getElementById("graphEditorSummary").textContent=editorDraft.nodes.length+" entidades · "+editorDraft.edges.length+" relações · "+(editorDraft.nuclei||[]).length+" núcleos";
  document.getElementById("graphUndoBtn").disabled=editorBusy||!editorUndoStack.length;
}
function scheduleGraphEditorStatus(){
  if(!editorTracker||editorStatusFrame)return;
  editorStatusFrame=requestAnimationFrame(function(){editorStatusFrame=0;updateGraphEditorStatus();});
}
function setGraphEditorBusy(value){
  editorBusy=value;
  var modal=document.getElementById("graphEditorModal");
  modal.querySelector(".graph-editor-topbar").inert=value;
  modal.querySelector(".graph-editor-workspace").inert=value;
  modal.querySelectorAll(".graph-editor-footer button,#graphEditorClose").forEach(button=>button.disabled=value);
  updateGraphEditorStatus();
}
function graphPrivateTransitions(){
  if(!editorDraft)return false;
  return editorDraft.nodes.some(n=>editorOriginalMaster.has("node:"+n.id)&&normalizeVisibility(n.visibility)!=="master")||
    editorDraft.edges.some(e=>editorOriginalMaster.has("edge:"+e.id)&&normalizeVisibility(e.visibility)!=="master");
}
function confirmGraphLeave(next){
  var request=editorOpenRequest;
  window.TerraOmegaApp.adminFoundation.confirmDiscard({busy:editorBusy,dirty:graphDraftDirty(),next:next,
    valid:()=>request===editorOpenRequest&&!editorBusy&&graphEditorOpen()&&canEdit()});
}
function requestGraphClose(){confirmGraphLeave(closeGraphEditor);}
function setGraphEditorMode(mode,id,relationFilter){
  if(!editorDraft||editorBusy)return;
  editorMode=["nodes","edges","nuclei","layout"].includes(mode)?mode:"nodes";
  editorSelectedId=id||"";editorRelationFilter=editorMode==="edges"?(relationFilter||""):"";
  editorSearch="";document.getElementById("graphEditorSearch").value="";
  renderEditorTabs();renderEditorList();renderEditorDetail();
}
function renderEditorTabs(){
  document.querySelectorAll("[data-ge-tab]").forEach(function(button){
    var active=button.getAttribute("data-ge-tab")===editorMode;
    button.classList.toggle("active",active);
    button.setAttribute("aria-pressed",active?"true":"false");
    button.setAttribute("aria-selected",String(active));button.tabIndex=active?0:-1;
  });
  var modal=document.getElementById("graphEditorModal");
  if(modal) modal.classList.toggle("graph-editor-layout-mode",editorMode==="layout");
  document.getElementById("graphEditorDetail").setAttribute("aria-labelledby","graphEditorTab-"+editorMode);
  var add=document.getElementById("graphEditorAdd");
  if(add){
    add.hidden=false;
    add.textContent=editorMode==="edges"
      ? "＋ Nova relação"
      : (editorMode==="nuclei" ? "＋ Novo núcleo" : "＋ Nova entidade");
  }
}

function editorNucleusById(id){
  return editorDraft && Array.isArray(editorDraft.nuclei)
    ? editorDraft.nuclei.find(function(item){return item && item.id===id;}) || null
    : null;
}

function editorItemTitle(item){
  if(editorMode==="nodes" || editorMode==="nuclei") return item.label || item.id;
  var from=nodeById(item.from,editorDraft),to=nodeById(item.to,editorDraft);
  return (from ? from.label : item.from)+" "+(item.directed?"→":"↔")+" "+(to ? to.label : item.to);
}

function editorItemSubtitle(item){
  if(editorMode==="nodes"){
    var kind=KIND[item.kind] || KIND.custom;
    var nucleusLabels=(item.nuclei||[]).map(function(id){
      var nucleus=editorNucleusById(id);
      return nucleus ? nucleus.label : id;
    });
    return kind.icon+" "+kind.label+(item.subtitle ? " · "+item.subtitle : "")+
      (nucleusLabels.length ? " · "+nucleusLabels.join(" / ") : " · Sem núcleo");
  }
  if(editorMode==="nuclei"){
    var count=(editorDraft.nodes||[]).filter(function(node){
      return Array.isArray(node.nuclei)&&node.nuclei.includes(item.id);
    }).length;
    return count+(count===1?" entidade":" entidades")+" · ID "+item.id;
  }
  var relation=RELATION[item.type] || RELATION.other;
  return relation.label+(item.label ? " · "+item.label : "");
}

function editorItems(){
  var graph=editorGraph();
  var items=editorMode==="edges"
    ? graph.edges
    : (editorMode==="nuclei" ? (graph.nuclei||[]) : graph.nodes);
  if(editorMode==="edges"&&editorRelationFilter)items=items.filter(edge=>edge.from===editorRelationFilter||edge.to===editorRelationFilter);
  var needle=editorSearch.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  if(!needle) return items;
  return items.filter(function(item){
    return (editorItemTitle(item)+" "+editorItemSubtitle(item)).normalize("NFD")
      .replace(/[\u0300-\u036f]/g,"").toLowerCase().indexOf(needle)!==-1;
  });
}

function renderEditorList(){
  var root=document.getElementById("graphEditorList");
  if(!root) return;
  scheduleGraphEditorStatus();
  var filter=document.getElementById("graphEditorRelationFilter"),filtered=editorMode==="edges"&&!!editorRelationFilter;
  filter.hidden=!filtered;document.getElementById("graphEditorRelationFilterLabel").textContent=filtered?"Relações de "+(nodeById(editorRelationFilter,editorDraft)?.label||editorRelationFilter):"";
  if(editorMode==="layout"){ root.innerHTML="";document.getElementById("graphEditorListCount").textContent="";return; }
  var items=editorItems(),total=editorMode==="edges"?editorDraft.edges.length:editorMode==="nuclei"?(editorDraft.nuclei||[]).length:editorDraft.nodes.length;
  document.getElementById("graphEditorListCount").textContent=items.length+" de "+total+" registros";
  root.innerHTML=items.length ? items.map(function(item){
    var id=item.id;
    return '<button type="button" class="ge-list-item'+(id===editorSelectedId?' active':'')+'"'+(id===editorSelectedId?' aria-current="true"':'')+' data-ge-select="'+escapeAttr(id)+'">'+
      '<strong>'+escapeHtml(editorItemTitle(item))+'</strong>'+
      '<span>'+escapeHtml(editorItemSubtitle(item))+'</span>'+
    '</button>';
  }).join("") : '<div class="ge-list-empty">Nenhum item encontrado.</div>';

  root.querySelectorAll("[data-ge-select]").forEach(function(button){
    button.addEventListener("click",function(){
      editorSelectedId=button.getAttribute("data-ge-select") || "";
      renderEditorList();
      renderEditorDetail();
    });
  });
}

function visibilityOptions(value){
  return [
    ["public","🌐 Público"],
    ["spoiler","⚠️ Spoiler"],
    ["master","🔒 Mestre"]
  ].map(function(row){
    return '<option value="'+row[0]+'"'+(value===row[0]?' selected':'')+'>'+row[1]+'</option>';
  }).join("");
}

function kindOptions(value){
  return Object.keys(KIND).map(function(kind){
    return '<option value="'+kind+'"'+(value===kind?' selected':'')+'>'+escapeHtml(KIND[kind].icon+" "+KIND[kind].label)+'</option>';
  }).join("");
}

function relationOptions(value){
  return Object.keys(RELATION).map(function(type){
    return '<option value="'+type+'"'+(value===type?' selected':'')+'>'+escapeHtml(RELATION[type].label)+'</option>';
  }).join("");
}

function nodeOptions(value){
  return (editorDraft.nodes || []).map(function(node){
    return '<option value="'+escapeAttr(node.id)+'"'+(value===node.id?' selected':'')+'>'+escapeHtml(node.label)+'</option>';
  }).join("");
}

function nucleusChecklist(selected){
  selected=Array.isArray(selected)?selected:[];
  var nuclei=editorDraft && Array.isArray(editorDraft.nuclei) ? editorDraft.nuclei : [];
  if(!nuclei.length){
    return '<div class="ge-nucleus-empty">Nenhum núcleo cadastrado. Crie um na aba Núcleos.</div>';
  }
  return '<div class="ge-nucleus-checklist">'+nuclei.map(function(item){
    var checked=selected.includes(item.id);
    return '<label class="ge-nucleus-choice">'+
      '<input type="checkbox" data-ge-nucleus="'+escapeAttr(item.id)+'"'+(checked?' checked':'')+'>'+
      '<span class="ge-nucleus-choice-dot" style="background:'+escapeAttr(item.color)+'"></span>'+
      '<span>'+escapeHtml(item.label)+'</span>'+
    '</label>';
  }).join("")+'</div>';
}

function mediaAssetOptions(value){
  var library=(window.TerraOmegaData && window.TerraOmegaData.mediaLibrary) || {};
  var list=Array.isArray(library.assets) ? library.assets : [];
  return '<option value="">Selecione um ativo…</option>'+list.map(function(asset){
    return '<option value="'+escapeAttr(asset.id)+'"'+(value===asset.id?' selected':'')+'>'+escapeHtml(asset.label || asset.id)+'</option>';
  }).join("");
}

function mediaModeOptions(value){
  return [
    ["none","Sem imagem"],
    ["character","Retrato da referência/personagem"],
    ["library","Biblioteca de Mídia"],
    ["url","URL direta"]
  ].map(function(row){
    return '<option value="'+row[0]+'"'+(value===row[0]?' selected':'')+'>'+row[1]+'</option>';
  }).join("");
}

function graphEditorMediaPreview(item){
  var media=nodeMedia(item);
  var kind=KIND[item.kind] || KIND.custom;
  if(!media.src){
    return '<div class="ge-media-preview empty"><span>'+escapeHtml(item.icon || kind.icon)+'</span><small>Sem imagem</small></div>';
  }
  return '<div class="ge-media-preview">'+
    '<div class="graph-node-portrait-frame" style="'+escapeAttr(media.style)+'">'+
      '<img src="'+escapeAttr(media.src)+'" alt="'+escapeAttr(item.label || "")+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">'+
    '</div>'+
  '</div>';
}


function pushEditorUndoSnapshot(snapshot){
  if(!snapshot) return;
  editorUndoStack.push({graph:clone(snapshot),removed:[...editorRemovedPrivate]});
  if(editorUndoStack.length>12) editorUndoStack.shift();
}

function pushEditorUndo(){
  if(editorDraft) pushEditorUndoSnapshot(editorDraft);
}

function undoEditorDraft(){
  if(editorBusy)return;
  if(!editorUndoStack.length){
    showToast("Nada para desfazer nesta edição.","info",3000);
    return;
  }
  var snapshot=editorUndoStack.pop();editorDraft=normalizeGraph(snapshot.graph);editorRemovedPrivate=new Set(snapshot.removed);
  if(editorSelectedId &&
     !nodeById(editorSelectedId,editorDraft) &&
     !edgeById(editorSelectedId,editorDraft) &&
     !editorNucleusById(editorSelectedId)) editorSelectedId="";
  renderEditorTabs();renderEditorList();renderEditorDetail();
  showToast("Última operação estrutural ou de layout desfeita.","info",3000);
}

function smartLayoutAssignments(graph){
  var registered=Array.isArray(graph.nuclei)?graph.nuclei:[];
  var valid=new Set(registered.map(function(item){return item.id;}));
  var groups=[];
  var buckets={};

  registered.forEach(function(item){
    var hasNodes=(graph.nodes||[]).some(function(node){
      return Array.isArray(node.nuclei)&&node.nuclei.includes(item.id);
    });
    if(!hasNodes) return;
    groups.push({id:item.id,label:item.label,color:item.color||"#6f6862"});
    buckets[item.id]=[];
  });

  var hasUnassigned=(graph.nodes||[]).some(function(node){
    return !(node.nuclei||[]).some(function(id){return valid.has(id);});
  });
  if(hasUnassigned){
    groups.push({id:"__other",label:"SEM NÚCLEO",color:"#6f6862"});
    buckets.__other=[];
  }

  if(!groups.length){
    groups=[{id:"__all",label:"REDE",color:"#6f6862"}];
    buckets.__all=[];
  }

  var cols=Math.min(3,Math.max(1,Math.ceil(Math.sqrt(groups.length))));
  var cellW=470,cellH=330,gapX=20,gapY=20;
  var quadrants=groups.map(function(group,index){
    var col=index%cols,row=Math.floor(index/cols);
    return {
      id:group.id,
      title:String(group.label||group.id).toUpperCase(),
      x:20+col*(cellW+gapX),
      y:20+row*(cellH+gapY),
      w:cellW,
      h:cellH,
      color:group.color,
      bg:"rgba(0,0,0,.025)"
    };
  });

  var assignment={};
  (graph.nodes||[]).forEach(function(node){
    var qid=(node.nuclei||[]).find(function(id){return valid.has(id)&&buckets[id];}) || (hasUnassigned?"__other":"__all");
    assignment[node.id]=qid;
    if(!buckets[qid]) buckets[qid]=[];
    buckets[qid].push(node);
  });

  graph.quadrants=quadrants;
  return {quadrants:quadrants,buckets:buckets,assignment:assignment};
}

function layoutRowsForNodes(nodes,edges){
  if(!nodes.length) return [];
  var ids=new Set(nodes.map(function(node){return node.id;}));
  var adjacency={};
  nodes.forEach(function(node){adjacency[node.id]=[];});
  edges.forEach(function(edge){
    if(!ids.has(edge.from)||!ids.has(edge.to)) return;
    adjacency[edge.from].push(edge.to);
    adjacency[edge.to].push(edge.from);
  });

  var unvisited=new Set(nodes.map(function(node){return node.id;}));
  var levels=[];
  while(unvisited.size){
    var candidates=nodes.filter(function(node){return unvisited.has(node.id);});
    candidates.sort(function(a,b){
      var degreeDiff=(adjacency[b.id]||[]).length-(adjacency[a.id]||[]).length;
      if(degreeDiff) return degreeDiff;
      var da=(defaultGraph.nodes||[]).find(function(n){return n.id===a.id;});
      var db=(defaultGraph.nodes||[]).find(function(n){return n.id===b.id;});
      var ax=da?da.x:a.x,bx=db?db.x:b.x;
      return ax-bx || String(a.label).localeCompare(String(b.label),"pt-BR");
    });
    var root=candidates[0];
    var queue=[{id:root.id,depth:0}];
    unvisited.delete(root.id);
    var seen=new Set([root.id]);
    while(queue.length){
      var current=queue.shift();
      (levels[current.depth]=levels[current.depth]||[]).push(nodeById(current.id,{nodes:nodes}));
      (adjacency[current.id]||[]).forEach(function(next){
        if(seen.has(next)||!unvisited.has(next)) return;
        seen.add(next);unvisited.delete(next);
        queue.push({id:next,depth:current.depth+1});
      });
    }
  }

  levels.forEach(function(row){
    row.sort(function(a,b){
      var da=(defaultGraph.nodes||[]).find(function(n){return n.id===a.id;});
      var db=(defaultGraph.nodes||[]).find(function(n){return n.id===b.id;});
      var ax=da?da.x:a.x,bx=db?db.x:b.x;
      return ax-bx || String(a.label).localeCompare(String(b.label),"pt-BR");
    });
  });
  return levels.filter(Boolean);
}

function layoutNodesInRegion(nodes,edges,region){
  if(!nodes.length) return;
  var maxRadius=nodes.reduce(function(max,node){return Math.max(max,Number(node.r)||38);},38);
  var side=Math.max(54,maxRadius+18);
  var top=region.y+Math.max(72,maxRadius+38);
  var bottom=region.y+region.h-Math.max(66,maxRadius+28);
  var left=region.x+side;
  var right=region.x+region.w-side;
  var maxPerRow=Math.max(2,Math.floor(Math.max(120,right-left)/Math.max(86,maxRadius*2+16)));
  var levels=layoutRowsForNodes(nodes,edges);
  var rows=[];
  levels.forEach(function(level){
    for(var i=0;i<level.length;i+=maxPerRow) rows.push(level.slice(i,i+maxPerRow));
  });
  if(!rows.length) rows=[nodes.slice()];

  rows.forEach(function(row,rowIndex){
    var y=rows.length===1 ? (top+bottom)/2 : top+(bottom-top)*(rowIndex/(rows.length-1));
    row.forEach(function(node,index){
      var x=row.length===1 ? (left+right)/2 : left+(right-left)*(index/(row.length-1));
      node.x=Math.round(Math.max(region.x+node.r+8,Math.min(region.x+region.w-node.r-8,x)));
      node.y=Math.round(Math.max(region.y+node.r+8,Math.min(region.y+region.h-node.r-34,y)));
    });
  });
}

function smartArrangeGraph(graph){
  var setup=smartLayoutAssignments(graph);
  setup.quadrants.forEach(function(q){
    layoutNodesInRegion(setup.buckets[q.id]||[],graph.edges||[],q);
  });
  return graph;
}

function layoutEditorNodeVisual(node){
  var kind=KIND[node.kind]||KIND.custom;
  var media=nodeMedia(node);
  var r=Math.max(22,Math.min(52,Number(node.r)||38));
  var visual="";
  if(media.src){
    visual='<circle cx="0" cy="0" r="'+r+'" fill="'+escapeAttr(node.color)+'" class="ge-layout-node-bg"/>'+
      '<image href="'+escapeAttr(characterMediaApi()?.thumbnailUrl?.(media.src)||media.src)+'" x="'+(-r+3)+'" y="'+(-r+3)+'" width="'+((r-3)*2)+'" height="'+((r-3)*2)+'" preserveAspectRatio="xMidYMid slice" clip-path="url(#ge-layout-clip-'+svgId(node.id)+')"/>'+
      '<circle cx="0" cy="0" r="'+(r-1.5)+'" fill="none" class="ge-layout-node-ring"/>';
  }else{
    visual='<circle cx="0" cy="0" r="'+r+'" fill="'+escapeAttr(node.color)+'" class="ge-layout-node-bg"/>'+
      '<text x="0" y="4" text-anchor="middle" class="ge-layout-node-icon">'+escapeHtml(node.icon||kind.icon)+'</text>';
  }
  return '<g class="ge-layout-node'+(node.id===editorSelectedId?" selected":"")+(quickRelationState.draft&&quickRelationState.picking&&node.id===quickRelationState.sourceId?" connecting-source":"")+'" data-layout-node-id="'+escapeAttr(node.id)+'" transform="translate('+node.x+' '+node.y+')" tabindex="0" role="button">'+
    '<circle class="ge-layout-hit" cx="0" cy="0" r="'+Math.max(48,r+18)+'" fill="transparent" style="touch-action:none"/>'+
    visual+
    '<text x="0" y="'+(r+17)+'" text-anchor="middle" class="ge-layout-node-label">'+escapeHtml(node.label)+'</text>'+
  '</g>';
}

function layoutPoint(svg,event){
  var ctm=svg.getScreenCTM();
  if(!ctm) return {x:0,y:0};
  var point=svg.createSVGPoint();
  point.x=event.clientX;point.y=event.clientY;
  return point.matrixTransform(ctm.inverse());
}

function refreshLayoutSelection(root){
  if(!root) return;
  root.querySelectorAll("[data-layout-node-id]").forEach(function(group){
    group.classList.toggle("selected",group.getAttribute("data-layout-node-id")===editorSelectedId);
  });
  var selected=nodeById(editorSelectedId,editorDraft);
  var status=root.querySelector("#geLayoutSelection");
  if(status) status.textContent=selected ? selected.label+" · X "+Math.round(selected.x)+" · Y "+Math.round(selected.y) : "Toque em uma bolinha para selecionar.";
  var connect=root.querySelector("#geLayoutConnectSelected");
  var edit=root.querySelector("#geLayoutEditSelected");
  var del=root.querySelector("#geLayoutDeleteSelected");
  if(connect) connect.disabled=!selected;
  if(edit) edit.disabled=!selected;
  if(del) del.disabled=!selected;
}

function updateLayoutPositionStatus(root,node){
  var status=root && root.querySelector("#geLayoutSelection");
  if(status && node) status.textContent=node.label+" · X "+Math.round(node.x)+" · Y "+Math.round(node.y);
}

function updateLayoutNodeDom(svg,node){
  var group=svg.querySelector('[data-layout-node-id="'+CSS.escape(node.id)+'"]');
  if(group) group.setAttribute("transform","translate("+node.x+" "+node.y+")");
  svg.querySelectorAll('.ge-layout-edge[data-from="'+CSS.escape(node.id)+'"]').forEach(function(line){
    line.setAttribute("x1",node.x);line.setAttribute("y1",node.y);
  });
  svg.querySelectorAll('.ge-layout-edge[data-to="'+CSS.escape(node.id)+'"]').forEach(function(line){
    line.setAttribute("x2",node.x);line.setAttribute("y2",node.y);
  });
}

// SVG hit circles can overlap in densely packed auto-arranged nuclei.
// Resolve the actual pointer to the closest node center, rather than letting
// the last painted transparent hit circle steal the drag.
function layoutPointerNode(svg,event,fallbackGroup){
  var point=layoutPoint(svg,event);
  var nearest=fallbackGroup,best=Infinity;
  svg.querySelectorAll("[data-layout-node-id]").forEach(function(candidate){
    var node=nodeById(candidate.getAttribute("data-layout-node-id"),editorDraft);
    if(!node)return;
    var hit=candidate.querySelector(".ge-layout-hit");
    var radius=Number(hit&&hit.getAttribute("r"));
    var distance=Math.hypot(point.x-node.x,point.y-node.y);
    if(radius>0&&distance<=radius&&(distance<best||(distance===best&&candidate===fallbackGroup))){
      nearest=candidate;best=distance;
    }
  });
  return nearest;
}

function renderLayoutEditor(root){
  if(!editorDraft){root.innerHTML="";return;}
  var clips=editorDraft.nodes.map(function(node){
    var r=Math.max(22,Math.min(52,Number(node.r)||38));
    return '<clipPath id="ge-layout-clip-'+svgId(node.id)+'"><circle cx="0" cy="0" r="'+Math.max(10,r-4)+'"/></clipPath>';
  }).join("");
  var zones=(editorDraft.quadrants||[]).map(function(q){
    return '<g class="ge-layout-zone"><rect x="'+q.x+'" y="'+q.y+'" width="'+q.w+'" height="'+q.h+'" rx="18" fill="'+escapeAttr(q.bg)+'" stroke="'+escapeAttr(q.color)+'"/>'+
      '<text x="'+(q.x+18)+'" y="'+(q.y+27)+'" fill="'+escapeAttr(q.color)+'">'+escapeHtml(q.title)+'</text></g>';
  }).join("");
  var edges=(editorDraft.edges||[]).map(function(edge){
    var a=nodeById(edge.from,editorDraft),b=nodeById(edge.to,editorDraft);
    if(!a||!b) return "";
    var dash=(edge.type==="tension"||edge.type==="enemy"||edge.type==="rivalry"||edge.type==="clone")?' stroke-dasharray="8 6"':"";
    return '<line class="ge-layout-edge" data-from="'+escapeAttr(edge.from)+'" data-to="'+escapeAttr(edge.to)+'" x1="'+a.x+'" y1="'+a.y+'" x2="'+b.x+'" y2="'+b.y+'" stroke="'+relationColor(edge.type)+'" stroke-width="'+(1.5+Number(edge.strength||3)*.4)+'"'+dash+'/>';
  }).join("");
  var nodes=editorDraft.nodes.map(layoutEditorNodeVisual).join("");
  var layoutBounds=graphCanvasBounds(editorDraft);

  root.innerHTML='<div class="ge-layout-editor">'+
    '<div class="ge-layout-toolbar">'+
      '<div><strong>✥ Layout visual</strong><span id="geLayoutSelection">Arraste uma bolinha com o mouse ou dedo.</span></div>'+
      '<div class="ge-layout-actions">'+
        '<button id="geLayoutUndo" type="button">↶ Desfazer</button>'+
        '<button id="geLayoutConnectSelected" class="primary" type="button" disabled>🔗 Conectar</button>'+
        '<button id="geLayoutEditSelected" type="button" disabled>✏️ Editar dados</button>'+
        '<button id="geLayoutDeleteSelected" class="danger" type="button" disabled>🗑️ Remover</button>'+
      '</div>'+
    '</div>'+
    '<div class="ge-layout-hint">'+
      (quickRelationState.draft&&quickRelationState.picking
        ? '🔗 Modo conexão: toque na segunda bolinha · a origem está destacada · Esc cancela.'
        : 'Arraste para mover · toque para selecionar · use Conectar para criar vínculos · duplo clique no PC para editar.')+
    '</div>'+
    '<div class="ge-layout-canvas"><svg id="graphLayoutSvg" viewBox="'+layoutBounds.x+' '+layoutBounds.y+' '+layoutBounds.w+' '+layoutBounds.h+'" xmlns="http://www.w3.org/2000/svg">'+
      '<defs>'+clips+'<pattern id="ge-layout-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="currentColor" stroke-opacity=".08"/></pattern></defs>'+
      '<rect class="ge-layout-bg" x="'+layoutBounds.x+'" y="'+layoutBounds.y+'" width="'+layoutBounds.w+'" height="'+layoutBounds.h+'" fill="url(#ge-layout-grid)"/>'+
      zones+edges+nodes+
    '</svg></div>'+
  '</div>';

  var svg=root.querySelector("#graphLayoutSvg");
  refreshLayoutSelection(root);

  svg.querySelectorAll("[data-layout-node-id]").forEach(function(originalGroup){
    var originalId=originalGroup.getAttribute("data-layout-node-id");
    originalGroup.addEventListener("pointerdown",function(event){
      if(event.button!==undefined && event.button!==0) return;
      event.preventDefault();
      event.stopPropagation();

      // Real mouse/touch coordinates identify the intended node even when
      // neighboring SVG hit circles overlap. Synthetic untrusted pointer
      // events (used by accessibility/test clients) retain their explicit target.
      var group=event.isTrusted?layoutPointerNode(svg,event,originalGroup):originalGroup;
      var id=group.getAttribute("data-layout-node-id");
      if(quickRelationState.draft && quickRelationState.picking){
        selectQuickTarget(id);
        return;
      }

      var node=nodeById(id,editorDraft);if(!node)return;
      editorSelectedId=id;
      refreshLayoutSelection(root);

      var canvas=svg.closest(".ge-layout-canvas");
      if(canvas) canvas.classList.add("is-node-dragging");

      editorLayoutDrag={
        id:id,
        pointerId:event.pointerId,
        startClientX:event.clientX,
        startClientY:event.clientY,
        snapshot:clone(editorDraft),
        undoPushed:false,
        moved:false
      };
      try{group.setPointerCapture(event.pointerId);}catch(error){}

      var move=function(moveEvent){
        if(!editorLayoutDrag||editorLayoutDrag.id!==id||editorLayoutDrag.pointerId!==moveEvent.pointerId)return;
        moveEvent.preventDefault();
        moveEvent.stopPropagation();

        var distance=Math.hypot(
          moveEvent.clientX-editorLayoutDrag.startClientX,
          moveEvent.clientY-editorLayoutDrag.startClientY
        );
        if(distance<2&&!editorLayoutDrag.moved)return;

        if(!editorLayoutDrag.undoPushed){
          pushEditorUndoSnapshot(editorLayoutDrag.snapshot);
          editorLayoutDrag.undoPushed=true;
        }

        editorLayoutDrag.moved=true;
        var current=nodeById(id,editorDraft);if(!current)return;
        var point=layoutPoint(svg,moveEvent);
        var dragBounds=graphCanvasBounds(editorDraft);
        current.x=Math.round(Math.max(dragBounds.x+current.r+8,Math.min(dragBounds.x+dragBounds.w-current.r-8,point.x)));
        current.y=Math.round(Math.max(dragBounds.y+current.r+8,Math.min(dragBounds.y+dragBounds.h-current.r-34,point.y)));
        updateLayoutNodeDom(svg,current);
        updateLayoutPositionStatus(root,current);
      };

      var end=function(endEvent){
        if(!editorLayoutDrag||editorLayoutDrag.id!==id||editorLayoutDrag.pointerId!==endEvent.pointerId)return;
        endEvent.preventDefault();
        endEvent.stopPropagation();

        try{group.releasePointerCapture(endEvent.pointerId);}catch(error){}
        if(canvas) canvas.classList.remove("is-node-dragging");

        window.removeEventListener("pointermove",move,true);
        window.removeEventListener("pointerup",end,true);
        window.removeEventListener("pointercancel",end,true);

        editorLayoutDrag=null;scheduleGraphEditorStatus();
      };

      window.addEventListener("pointermove",move,{capture:true,passive:false});
      window.addEventListener("pointerup",end,{capture:true,passive:false});
      window.addEventListener("pointercancel",end,{capture:true,passive:false});
    });
    originalGroup.addEventListener("dblclick",function(event){
      event.preventDefault();event.stopPropagation();
      editorSelectedId=originalId;editorMode="nodes";
      renderEditorTabs();renderEditorList();renderEditorDetail();
    });
    originalGroup.addEventListener("keydown",function(event){
      if(event.key==="Enter"||event.key===" "){
        event.preventDefault();editorSelectedId=originalId;refreshLayoutSelection(root);
      }
    });
  });

  var bg=root.querySelector(".ge-layout-bg");
  if(bg)bg.addEventListener("pointerdown",function(){editorSelectedId="";refreshLayoutSelection(root);});
  var connect=root.querySelector("#geLayoutConnectSelected");
  if(connect)connect.addEventListener("click",function(){
    if(!nodeById(editorSelectedId,editorDraft))return;
    openQuickRelation(editorSelectedId,"",{draft:true});
  });
  var edit=root.querySelector("#geLayoutEditSelected");
  if(edit)edit.addEventListener("click",function(){
    if(!nodeById(editorSelectedId,editorDraft))return;
    editorMode="nodes";renderEditorTabs();renderEditorList();renderEditorDetail();
  });
  var del=root.querySelector("#geLayoutDeleteSelected");
  if(del)del.addEventListener("click",deleteEditorCurrent);
  var undo=root.querySelector("#geLayoutUndo");
  if(undo)undo.addEventListener("click",undoEditorDraft);
}

function renderEditorDetail(){
  var root=document.getElementById("graphEditorDetail");
  if(!root) return;
  scheduleGraphEditorStatus();
  if(editorMode==="layout"){ renderLayoutEditor(root); return; }

  if(!editorSelectedId){
    var emptyLabel=editorMode==="nuclei" ? "núcleo" : (editorMode==="edges" ? "relação" : "entidade");
    root.innerHTML='<div class="ge-detail-empty"><strong>Escolha um '+emptyLabel+'</strong><p>Selecione um item na lista, ou crie um novo.</p></div>';
    return;
  }

  var item=editorMode==="edges"
    ? edgeById(editorSelectedId,editorDraft)
    : (editorMode==="nuclei" ? editorNucleusById(editorSelectedId) : nodeById(editorSelectedId,editorDraft));
  if(!item){ editorSelectedId=""; return renderEditorDetail(); }

  if(editorMode==="nodes"){
    root.innerHTML='<div class="ge-detail-head"><div><span>ENTIDADE</span><h3>'+escapeHtml(item.label)+'</h3></div><button type="button" class="danger" id="geDeleteCurrent">🗑️ Excluir</button></div>'+
      '<div class="ew-graph-context"><button type="button" id="geRelatedEdges">Ver relações desta entidade ('+editorDraft.edges.filter(e=>e.from===item.id||e.to===item.id).length+')</button><button type="button" id="geEditCharacter" hidden>Editar ficha vinculada</button></div>'+
      '<div class="ge-form-grid">'+
        '<label>Nome / rótulo<input data-ge-field="label" type="text" maxlength="100" value="'+escapeAttr(item.label)+'"></label>'+
        '<label>Tipo<select data-ge-field="kind">'+kindOptions(item.kind)+'</select></label>'+
        '<label class="ge-wide">Subtítulo / identificação<input data-ge-field="subtitle" type="text" maxlength="160" value="'+escapeAttr(item.subtitle)+'" placeholder="Ex.: Oliver Queen, Liga da Justiça, O Dique"></label>'+
        '<label>Referência interna<input data-ge-field="ref" type="text" maxlength="180" value="'+escapeAttr(item.ref)+'" placeholder="Nome canônico ou ID"></label>'+
        '<label>Rota manual<input data-ge-field="route" type="text" maxlength="260" value="'+escapeAttr(item.route)+'" placeholder="/cidade/visao-geral"></label>'+
        '<label>Ícone<input data-ge-field="icon" type="text" maxlength="12" value="'+escapeAttr(item.icon)+'" placeholder="'+escapeAttr((KIND[item.kind]||KIND.custom).icon)+'"></label>'+
        '<div class="ge-wide ge-nucleus-box"><div class="ge-nucleus-box-head"><strong>Núcleos</strong><span>Uma entidade pode pertencer a mais de um núcleo.</span></div>'+nucleusChecklist(item.nuclei)+'</div>'+
        '<div class="ge-wide ge-media-box">'+
          '<div class="ge-media-box-head"><strong>Imagem da entidade</strong><button type="button" id="geOpenMediaLibrary">🖼️ Biblioteca</button></div>'+
          '<div class="ge-media-preview-row">'+graphEditorMediaPreview(item)+'</div>'+
          '<div class="ge-media-grid">'+
            '<label>Fonte visual<select data-ge-field="mediaMode">'+mediaModeOptions(item.mediaMode)+'</select></label>'+
            (item.mediaMode==="library"
              ? '<label>Ativo da biblioteca<select data-ge-field="mediaId">'+mediaAssetOptions(item.mediaId)+'</select></label>'
              : '')+
            (item.mediaMode==="url"
              ? '<label class="ge-wide">URL HTTPS<input data-ge-field="mediaUrl" type="url" maxlength="1600" value="'+escapeAttr(item.mediaUrl)+'" placeholder="https://..."></label>'
              : '')+
            (item.mediaMode==="library" || item.mediaMode==="url"
              ? '<label>Modo<select data-ge-frame="fit"><option value="cover"'+(item.mediaFraming.fit==="cover"?' selected':'')+'>Preencher / recortar</option><option value="contain"'+(item.mediaFraming.fit==="contain"?' selected':'')+'>Imagem inteira</option></select></label>'+
                '<label>Ampliação<input data-ge-frame="zoom" data-ge-frame-scale type="range" min="50" max="250" step="5" value="'+Math.round(item.mediaFraming.zoom*100)+'"></label>'+
                '<label>Horizontal<input data-ge-frame="x" type="range" min="0" max="100" step="1" value="'+item.mediaFraming.x+'"></label>'+
                '<label>Vertical<input data-ge-frame="y" type="range" min="0" max="100" step="1" value="'+item.mediaFraming.y+'"></label>'
              : '')+
          '</div>'+
          '<div class="ge-media-help">'+
            (item.mediaMode==="character"
              ? 'Usa a imagem da ficha quando houver. A entidade pode existir no grafo mesmo sem card.'
              : (item.mediaMode==="library"
                ? 'A imagem vem da Biblioteca de Mídia e não exige ficha de personagem.'
                : (item.mediaMode==="url"
                  ? 'Imagem exclusiva desta entidade. Para reutilizar em vários lugares, prefira a Biblioteca.'
                  : 'A entidade será exibida apenas com cor/ícone.')))+
          '</div>'+
        '</div>'+
        '<label>Visibilidade<select data-ge-field="visibility">'+visibilityOptions(item.visibility)+'</select></label>'+
        '<label>Cor<input data-ge-field="color" type="color" value="'+escapeAttr(item.color)+'"></label>'+
        '<label>Tamanho<input data-ge-field="r" data-ge-number type="number" min="18" max="120" value="'+item.r+'"></label>'+
        '<label>Posição X<input data-ge-field="x" data-ge-number type="number" step="1" value="'+item.x+'"></label>'+
        '<label>Posição Y<input data-ge-field="y" data-ge-number type="number" step="1" value="'+item.y+'"></label>'+
        '<div class="ge-wide ge-help">O ID permanente é <code>'+escapeHtml(item.id)+'</code>. Para personagem/equipe/local/evento, a referência interna permite abrir diretamente a área correspondente do Terra Omega.</div>'+
      '</div>';
  }else if(editorMode==="nuclei"){
    var count=(editorDraft.nodes||[]).filter(function(node){
      return Array.isArray(node.nuclei)&&node.nuclei.includes(item.id);
    }).length;
    root.innerHTML='<div class="ge-detail-head"><div><span>NÚCLEO</span><h3>'+escapeHtml(item.label)+'</h3></div><button type="button" class="danger" id="geDeleteCurrent">🗑️ Excluir</button></div>'+
      '<div class="ge-form-grid">'+
        '<label class="ge-wide">Nome do núcleo<input data-ge-nucleus-field="label" type="text" maxlength="120" value="'+escapeAttr(item.label)+'"></label>'+
        '<label>Cor<input data-ge-nucleus-field="color" type="color" value="'+escapeAttr(item.color)+'"></label>'+
        '<div class="ge-nucleus-stat"><span>Entidades</span><strong>'+count+'</strong></div>'+
        '<div class="ge-wide ge-help">ID permanente: <code>'+escapeHtml(item.id)+'</code>. Excluir o núcleo não apaga personagens ou relações; apenas remove esta classificação das entidades.</div>'+
      '</div>';
  }else{
    root.innerHTML='<div class="ge-detail-head"><div><span>RELAÇÃO</span><h3>'+escapeHtml(editorItemTitle(item))+'</h3></div><button type="button" class="danger" id="geDeleteCurrent">🗑️ Excluir</button></div>'+
      '<div class="ge-form-grid">'+
        '<label>De<select data-ge-field="from">'+nodeOptions(item.from)+'</select></label>'+
        '<label>Para<select data-ge-field="to">'+nodeOptions(item.to)+'</select></label>'+
        '<label>Tipo<select data-ge-field="type">'+relationOptions(item.type)+'</select></label>'+
        '<label>Rótulo<input data-ge-field="label" type="text" maxlength="120" value="'+escapeAttr(item.label)+'" placeholder="Ex.: mentor, pai, investiga"></label>'+
        '<label>Intensidade<select data-ge-field="strength">'+[1,2,3,4,5].map(function(n){ return '<option value="'+n+'"'+(item.strength===n?' selected':'')+'>'+n+' / 5</option>'; }).join("")+'</select></label>'+
        '<label>Visibilidade<select data-ge-field="visibility">'+visibilityOptions(item.visibility)+'</select></label>'+
        '<label class="ge-check"><input data-ge-field="directed" type="checkbox"'+(item.directed?' checked':'')+'> Relação possui direção (→)</label>'+
        '<label class="ge-wide">Nota narrativa<textarea data-ge-field="note" rows="5" maxlength="1200" placeholder="Contexto opcional para esta relação...">'+escapeHtml(item.note)+'</textarea></label>'+
        '<div class="ge-wide ge-help">ID permanente: <code>'+escapeHtml(item.id)+'</code></div>'+
      '</div>';
  }

  root.querySelectorAll("[data-ge-field]").forEach(function(input){
    var handler=function(){
      var field=input.getAttribute("data-ge-field");
      var value=input.type==="checkbox" ? input.checked : input.value;
      if(input.hasAttribute("data-ge-number") || field==="strength") value=Number(value);
      item[field]=value;
      if(editorMode==="nodes" && field==="kind" && !item.color) item.color=KIND[value].color;
      if(editorMode==="nodes" && field==="mediaId" && item.mediaMode==="library"){
        var asset=libraryAsset(value);
        if(asset && asset.framing){
          item.mediaFraming={
            fit:asset.framing.fit==="contain" ? "contain" : "cover",
            x:Number(asset.framing.x ?? 50),
            y:Number(asset.framing.y ?? 50),
            zoom:Number(asset.framing.zoom ?? 1)
          };
        }
      }
      renderEditorList();
      if(field==="mediaMode" || field==="mediaId" || field==="mediaUrl") renderEditorDetail();
    };
    input.addEventListener("input",handler);
    input.addEventListener("change",handler);
  });

  root.querySelectorAll("[data-ge-nucleus-field]").forEach(function(input){
    var update=function(){
      var field=input.getAttribute("data-ge-nucleus-field");
      item[field]=input.value;

      var quadrant=(editorDraft.quadrants||[]).find(function(q){return q&&q.id===item.id;});
      if(quadrant){
        if(field==="label") quadrant.title=String(item.label||item.id).toUpperCase();
        if(field==="color") quadrant.color=item.color;
      }

      renderEditorList();
    };
    input.addEventListener("input",update);
    input.addEventListener("change",update);
  });

  root.querySelectorAll("[data-ge-nucleus]").forEach(function(input){
    input.addEventListener("change",function(){
      var id=input.getAttribute("data-ge-nucleus")||"";
      var selected=new Set(Array.isArray(item.nuclei)?item.nuclei:[]);
      if(input.checked) selected.add(id);
      else selected.delete(id);
      item.nuclei=Array.from(selected);
      renderEditorList();
    });
  });

  root.querySelectorAll("[data-ge-frame]").forEach(function(input){
    var update=function(){
      var field=input.getAttribute("data-ge-frame");
      var value=input.value;
      if(input.hasAttribute("data-ge-frame-scale")) value=Number(value)/100;
      else if(field!=="fit") value=Number(value);
      item.mediaFraming=item.mediaFraming || {fit:"cover",x:50,y:24,zoom:1};
      item.mediaFraming[field]=value;
      var preview=root.querySelector(".ge-media-preview-row");
      if(preview) preview.innerHTML=graphEditorMediaPreview(item);
      scheduleGraphEditorStatus();
    };
    input.addEventListener("input",update);
    input.addEventListener("change",update);
  });

  var related=document.getElementById("geRelatedEdges");
  if(related)related.addEventListener("click",function(){setGraphEditorMode("edges","",item.id);});
  var fichaButton=document.getElementById("geEditCharacter");
  if(fichaButton){
    function linkedName(){
      var manager=window.TerraOmegaApp.characters;
      return item.kind==="character"&&item.ref&&manager&&manager.get&&manager.get(item.ref)?item.ref:"";
    }
    function updateLink(){fichaButton.hidden=!linkedName();}
    updateLink();
    root.querySelectorAll('[data-ge-field="kind"],[data-ge-field="ref"]').forEach(input=>{input.addEventListener("input",updateLink);input.addEventListener("change",updateLink);});
    fichaButton.addEventListener("click",function(){
      var name=linkedName();if(!name||!canEdit())return;
      confirmGraphLeave(function(){if(!canEdit())return;closeGraphEditor();window.TerraOmegaApp.characterEditor.open(name);});
    });
  }
  var libraryButton=document.getElementById("geOpenMediaLibrary");
  if(libraryButton) libraryButton.addEventListener("click",function(){
    window.TerraOmegaApp.adminLoader?.runTool('mediaLibrary','open');
  });

  var del=document.getElementById("geDeleteCurrent");
  if(del) del.addEventListener("click",deleteEditorCurrent);
}

function addEditorItem(){
  if(!editorDraft||editorBusy)return;
  pushEditorUndo();

  if(editorMode==="nuclei"){
    var nucleusCount=(editorDraft.nuclei||[]).length;
    var nucleusId=makeId("nucleo","nucleo-"+(nucleusCount+1));
    var nucleus={
      id:nucleusId,
      label:"Novo núcleo",
      color:"#6f6862"
    };
    editorDraft.nuclei=Array.isArray(editorDraft.nuclei)?editorDraft.nuclei:[];
    editorDraft.nuclei.push(nucleus);
    editorSelectedId=nucleusId;
    renderEditorList();renderEditorDetail();
    return;
  }

  if(editorMode==="nodes" || editorMode==="layout"){
    var count=editorDraft.nodes.length;
    var id=makeId("entidade","entidade-"+(count+1));
    var angle=(count%12)/12*Math.PI*2;
    var initialNuclei=[];
    if(graphActiveNucleus!=="all" && editorNucleusById(graphActiveNucleus)) initialNuclei=[graphActiveNucleus];
    var node={
      id:id,label:"NOVA ENTIDADE",subtitle:"",kind:"custom",ref:"",route:"",icon:"",
      mediaMode:"none",mediaId:"",mediaUrl:"",
      mediaFraming:{fit:"cover",x:50,y:24,zoom:1},
      x:Math.round(500+Math.cos(angle)*230),y:Math.round(360+Math.sin(angle)*220),
      color:KIND.custom.color,r:38,visibility:"public",nuclei:initialNuclei
    };
    editorDraft.nodes.push(node);
    editorSelectedId=id;
  }else{
    if(editorDraft.nodes.length<2){
      showToast("Crie pelo menos duas entidades antes de adicionar uma relação.","warning");
      return;
    }
    var edgeIdValue=makeId("relacao","relacao-"+(editorDraft.edges.length+1));
    var edge={
      id:edgeIdValue,from:editorRelationFilter&&nodeById(editorRelationFilter,editorDraft)?editorRelationFilter:editorDraft.nodes[0].id,to:editorDraft.nodes.find(n=>n.id!==(editorRelationFilter&&nodeById(editorRelationFilter,editorDraft)?editorRelationFilter:editorDraft.nodes[0].id)).id,
      type:"ally",label:"",note:"",strength:3,directed:false,visibility:"public"
    };
    editorDraft.edges.push(edge);
    editorSelectedId=edgeIdValue;
  }
  renderEditorList();renderEditorDetail();
}

function deleteEditorCurrent(){
  if(!editorSelectedId) return;
  var item=editorMode==="edges"
    ? edgeById(editorSelectedId,editorDraft)
    : (editorMode==="nuclei" ? editorNucleusById(editorSelectedId) : nodeById(editorSelectedId,editorDraft));
  if(!item) return;

  var isNucleus=editorMode==="nuclei";
  var isNode=editorMode!=="edges" && !isNucleus;
  if(isNode&&item.kind==="character"&&String(item.id).startsWith("registry-")&&registryNodeAllowed(item)){
    showToast("Este nó acompanha o cadastro público de personagens. Edite a ficha ou suas relações, em vez de excluir a entidade automática.","info",5500);return;
  }
  var message=isNucleus
    ? 'Excluir o núcleo "'+item.label+'"? As entidades não serão apagadas; apenas deixarão de pertencer a este núcleo.'
    : (isNode
      ? 'Excluir "'+item.label+'"? Todas as relações ligadas a esta entidade também serão removidas.'
      : 'Excluir esta relação do grafo?');
  var noun=isNucleus?"núcleo":(isNode?"entidade":"relação");

  var request=editorOpenRequest;
  showConfirm("Excluir "+noun,message,function(){
    if(request!==editorOpenRequest||!editorDraft||editorBusy||!canEdit())return;
    pushEditorUndo();
    if(isNucleus){
      editorDraft.nuclei=(editorDraft.nuclei||[]).filter(function(nucleus){return nucleus.id!==item.id;});
      editorDraft.nodes.forEach(function(node){
        node.nuclei=(node.nuclei||[]).filter(function(id){return id!==item.id;});
      });
      editorDraft.quadrants=(editorDraft.quadrants||[]).filter(function(q){return q.id!==item.id;});
    }else if(isNode){
      if(item.visibility==="master")editorRemovedPrivate.add("node:"+item.id);
      editorDraft.edges.filter(e=>(e.from===item.id||e.to===item.id)&&e.visibility==="master").forEach(e=>editorRemovedPrivate.add("edge:"+e.id));
      editorDraft.nodes=editorDraft.nodes.filter(function(node){ return node.id!==item.id; });
      editorDraft.edges=editorDraft.edges.filter(function(edge){ return edge.from!==item.id && edge.to!==item.id; });
    }else{
      if(item.visibility==="master")editorRemovedPrivate.add("edge:"+item.id);
      editorDraft.edges=editorDraft.edges.filter(function(edge){ return edge.id!==item.id; });
    }
    editorSelectedId="";
    renderEditorList();renderEditorDetail();
  },"Excluir");
}

function autoArrangeDraft(){
  if(!editorDraft || editorBusy || !editorDraft.nodes.length) return;
  pushEditorUndo();
  smartArrangeGraph(editorDraft);
  showToast("Layout reorganizado por núcleos e relações. Revise arrastando os nós antes de salvar.","info",5000);
  renderEditorList();renderEditorDetail();
}

async function openGraphEditor(mode,id){
  if(!canEdit()){
    showToast("Entre como editor para administrar Relações 2.0.","warning",5000);
    if(window.TerraOmegaApp.publishing)window.TerraOmegaApp.publishing.open();
    return false;
  }
  if(editorBusy)return false;
  // Contextual entry within an existing editor must never replace its draft.
  if(graphEditorOpen()&&editorDraft){setGraphEditorMode(mode,id);return true;}
  var request=++editorOpenRequest,authEpoch=graphAuthEpoch;
  try{
    await window.TerraOmegaApp.adminLoader.loadCore();
    if(request!==editorOpenRequest||authEpoch!==graphAuthEpoch||!canEdit())return false;
    if(!(await supportsGraphV3())){showToast("Publique primeiro o checkpoint desta etapa para ativar o backend de Relações 2.0.","warning",6500);return false;}
    var snapshot=await fetchEditableGraph();
    if(request!==editorOpenRequest||authEpoch!==graphAuthEpoch||!canEdit())return false;
    editorDraft=snapshot.graph;editorGraphRevision=snapshot.revision;editorRemovedPrivate=new Set();
  }catch(error){if(request===editorOpenRequest)showToast(error.message||"Não foi possível abrir a versão completa do grafo.","error",6500);return false;}
  editorUndoStack=[];editorLayoutDrag=null;editorOriginalMaster=new Set();
  editorDraft.nodes.filter(n=>normalizeVisibility(n.visibility)==="master").forEach(n=>editorOriginalMaster.add("node:"+n.id));
  editorDraft.edges.filter(e=>normalizeVisibility(e.visibility)==="master").forEach(e=>editorOriginalMaster.add("edge:"+e.id));
  editorTracker=window.TerraOmegaApp.adminFoundation.createDraftTracker(graphDraftSnapshot);editorTracker.reset();
  setGraphEditorMode(mode,id);
  document.getElementById("graphEditorModal").classList.add("show");document.body.style.overflow="hidden";
  setGraphEditorBusy(false);return true;
}

async function openCharacterRelations(name){
  if(!(await openGraphEditor("nodes",""))||!editorDraft||!canEdit())return false;
  var node=editorDraft.nodes.find(n=>n.kind==="character"&&n.ref===name);
  if(!node){showToast("Nenhuma entidade com referência exata a esta ficha. Use a importação ou crie a entidade no grafo.","info",5000);return false;}
  setGraphEditorMode("edges","",node.id);
  return true;
}
function importKey(value){
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
}

function importDisplayName(value){
  var raw=String(value || "").trim();
  return raw.replace(/\s+\((?:prime earth|new earth|earth-[^)]+|pre-zero hour|post-zero hour)\)\s*$/i,"").trim() || raw;
}

function importNodePosition(){
  var quadrants=(editorDraft && editorDraft.quadrants || []).filter(function(q){
    return Number(q.w)>0 && Number(q.h)>0;
  });
  if(!quadrants.length) return {x:500,y:360};

  if(graphActiveNucleus!=="all"){
    var activeQuadrant=quadrants.find(function(q){return q.id===graphActiveNucleus;});
    if(activeQuadrant){
      quadrants=[activeQuadrant];
    }
  }

  var ranked=quadrants.map(function(q){
    var inside=(editorDraft.nodes || []).filter(function(node){
      return node.x>=q.x && node.x<=q.x+q.w && node.y>=q.y && node.y<=q.y+q.h;
    }).length;
    return {q:q,count:inside};
  }).sort(function(a,b){return a.count-b.count;});

  var choice=ranked[0];
  var q=choice.q;
  var index=choice.count;
  var cols=Math.max(2,Math.floor(Math.max(180,q.w-100)/100));
  var col=index%cols;
  var row=Math.floor(index/cols)%Math.max(2,Math.floor(Math.max(160,q.h-120)/100));
  var x=q.x+58+(col*(Math.max(100,q.w-116)/Math.max(1,cols-1)));
  var y=q.y+82+(row*96);
  return {
    x:Math.round(Math.max(48,Math.min(952,x))),
    y:Math.round(Math.max(58,Math.min(660,y)))
  };
}

function findImportedNode(options){
  if(!editorDraft) return null;
  var keys=[
    options && options.characterName,
    options && options.label,
    options && options.wikiTitle,
    importDisplayName(options && options.wikiTitle)
  ].map(importKey).filter(Boolean);

  return (editorDraft.nodes || []).find(function(node){
    var nodeKeys=[node.ref,node.label,node.subtitle].map(importKey).filter(Boolean);
    return keys.some(function(key){ return nodeKeys.includes(key); });
  }) || null;
}

async function importDcNode(options){
  options=options && typeof options==="object" ? options : {};
  if(!canEdit()){
    showToast("Entre como editor para adicionar esta referência ao grafo.","warning",5000);
    return {ok:false,reason:"auth"};
  }

  if(!(await openGraphEditor("layout",""))||!editorDraft) return {ok:false,reason:"editor"};

  var characterName=String(options.characterName || "").trim();
  var wikiTitle=String(options.wikiTitle || "").trim();
  var existing=findImportedNode(options);
  if(existing){
    if(characterName && importKey(existing.ref)!==importKey(characterName)){
      pushEditorUndo();
      existing.kind="character";
      existing.ref=characterName;
      existing.mediaMode="character";
      existing.mediaId="";
      existing.mediaUrl="";
      if(!existing.subtitle && wikiTitle && importKey(wikiTitle)!==importKey(existing.label)) existing.subtitle=wikiTitle;
      showToast(existing.label+" já estava no grafo e foi vinculado ao novo card. Revise e salve as relações.","success",5200);
    }else{
      showToast(existing.label+" já está no grafo. A entidade existente foi selecionada.","info",4500);
    }
    editorSelectedId=existing.id;
    renderEditorTabs();renderEditorList();renderEditorDetail();
    return {ok:true,created:false,id:existing.id,linked:!!characterName};
  }

  pushEditorUndo();
  var label=String(options.label || characterName || importDisplayName(wikiTitle) || "NOVA ENTIDADE").trim();
  var pos=importNodePosition();
  var mediaUrl=/^https:\/\//i.test(String(options.imageUrl || "")) ? String(options.imageUrl) : "";
  var node={
    id:makeId("personagem",label),
    label:label,
    subtitle:wikiTitle && importKey(wikiTitle)!==importKey(label) ? wikiTitle : "",
    kind:"character",
    ref:characterName,
    route:"",
    icon:"",
    mediaMode:characterName ? "character" : (mediaUrl ? "url" : "none"),
    mediaId:"",
    mediaUrl:characterName ? "" : mediaUrl,
    mediaFraming:{fit:"cover",x:50,y:24,zoom:1},
    x:pos.x,
    y:pos.y,
    color:KIND.character.color,
    r:38,
    visibility:"public",
    nuclei:(graphActiveNucleus!=="all" && editorNucleusById(graphActiveNucleus)) ? [graphActiveNucleus] : []
  };

  editorDraft.nodes.push(node);
  editorSelectedId=node.id;
  renderEditorTabs();renderEditorList();renderEditorDetail();
  showToast(
    characterName
      ? label+" foi preparado no grafo. Posicione a bolinha, use “Conectar” se quiser criar vínculos e depois salve."
      : label+" foi adicionado como rascunho da DC. Posicione a bolinha, conecte se necessário e depois salve.",
    "success",
    5800
  );
  return {ok:true,created:true,id:node.id};
}

function closeGraphEditor(){
  editorOpenRequest++;
  if(editorStatusFrame)cancelAnimationFrame(editorStatusFrame);editorStatusFrame=0;
  editorTracker=null;editorOriginalMaster=new Set();editorRelationFilter="";
  if(quickRelationState.draft){
    closeQuickRelationModal();
    resetQuickRelationState();
  }
  var modal=document.getElementById("graphEditorModal");
  if(modal&&modal.classList.contains("show")){modal.classList.remove("show");document.body.style.overflow="";}
  setGraphEditorBusy(false);document.getElementById("graphSaveBtn").textContent="💾 Salvar alterações";
  ["graphEditorDetail","graphEditorList","graphEditorListCount","graphEditorRelationFilterLabel","graphEditorDraftStatus","graphEditorSummary"].forEach(id=>{document.getElementById(id).replaceChildren();});
  document.getElementById("graphEditorSearch").value="";document.getElementById("graphEditorRelationFilter").hidden=true;
  editorDraft=null;editorGraphRevision="";editorRemovedPrivate=new Set();editorSelectedId="";editorSearch="";editorUndoStack=[];editorLayoutDrag=null;
}

function restoreEditorBackup(){
  try{
    var raw=localStorage.getItem(GRAPH_BACKUP_KEY);
    if(!raw){ showToast("Nenhum layout anterior encontrado neste dispositivo.","warning"); return; }
    var parsed=JSON.parse(raw);
    var positions={};
    if(parsed && parsed.kind==="layout" && parsed.positions){
      positions=parsed.positions;
    }else if(parsed && Array.isArray(parsed.nodes)){
      parsed.nodes.forEach(function(node){
        if(node && node.id) positions[node.id]={x:node.x,y:node.y,r:node.r};
      });
    }
    var keys=Object.keys(positions);
    if(!keys.length){showToast("O backup anterior não possui posições válidas.","warning");return;}
    pushEditorUndo();
    var restored=0;
    editorDraft.nodes.forEach(function(node){
      var pos=positions[node.id];if(!pos)return;
      if(Number.isFinite(Number(pos.x)))node.x=Number(pos.x);
      if(Number.isFinite(Number(pos.y)))node.y=Number(pos.y);
      if(Number.isFinite(Number(pos.r)))node.r=Math.max(18,Math.min(120,Number(pos.r)));
      restored++;
    });
    editorSelectedId="";
    renderEditorList();renderEditorDetail();
    showToast("Layout anterior restaurado em "+restored+" entidade"+(restored===1?"":"s")+". Salve para publicar.","info",4800);
  }catch(error){ showToast("Não foi possível abrir o layout anterior.","error"); }
}

function graphUsesAdvancedVisibility(graph){
  return (graph.nodes || []).some(function(node){ return normalizeVisibility(node.visibility)!=="public"; }) ||
    (graph.edges || []).some(function(edge){ return normalizeVisibility(edge.visibility)!=="public"; });
}

function saveGraphEditor(){
  if(!editorDraft||editorBusy||!canEdit())return;
  if(graphPrivateTransitions()){
    var request=editorOpenRequest,snapshot=JSON.stringify(graphDraftSnapshot());
    showConfirm("Retirar registros do cofre privado?","Entidades ou relações Mestre foram alteradas para outro nível. Confirme somente se não houver informações confidenciais nesses registros.",function(){if(request===editorOpenRequest&&editorDraft&&!editorBusy&&canEdit()&&snapshot===JSON.stringify(graphDraftSnapshot()))saveGraphEditorInternal();},"Confirmar mudança de visibilidade");return;
  }
  return saveGraphEditorInternal();
}
async function saveGraphEditorInternal(){
  if(!editorDraft||editorBusy||!canEdit())return;
  var request=editorOpenRequest;setGraphEditorBusy(true);
  try{return await persistGraphEditor(request);}finally{if(request===editorOpenRequest)setGraphEditorBusy(false);}
}
async function persistGraphEditor(request){
  var b=backend();

  if(!(await supportsGraphV3())){
    showToast("O backend de Relações 2.0 ainda não está ativo em produção.","warning",6500);
    return;
  }

  if(request!==editorOpenRequest||!editorDraft||!canEdit())return;
  if(graphUsesAdvancedVisibility(editorDraft) && !(await supportsVisibilitySystem())){
    showToast("Publique primeiro o backend consolidado para salvar conteúdo Spoiler/Mestre no grafo.","warning",6500);
    return;
  }

  if(request!==editorOpenRequest||!editorDraft||!canEdit())return;
  var nucleusIds=new Set();
  var nucleusLabels=new Set();
  for(var n=0;n<(editorDraft.nuclei||[]).length;n++){
    var nucleus=editorDraft.nuclei[n];
    var nucleusId=String(nucleus&&nucleus.id||"").trim();
    var nucleusLabel=String(nucleus&&nucleus.label||"").trim();
    if(!nucleusId||!nucleusLabel){ showToast("Todo núcleo precisa de ID e nome.","warning"); return; }
    if(nucleusIds.has(nucleusId)){ showToast("Há IDs de núcleos duplicados.","error"); return; }
    if(nucleusLabels.has(nucleusLabel.toLocaleLowerCase("pt-BR"))){ showToast("Há nomes de núcleos duplicados.","error"); return; }
    nucleusIds.add(nucleusId);
    nucleusLabels.add(nucleusLabel.toLocaleLowerCase("pt-BR"));
  }

  var ids=new Set();
  for(var i=0;i<editorDraft.nodes.length;i++){
    var node=editorDraft.nodes[i];
    if(!node.label.trim()){ showToast("Toda entidade precisa de um nome.","warning"); return; }
    if(ids.has(node.id)){ showToast("Há IDs de entidades duplicados.","error"); return; }
    ids.add(node.id);
    for(var ni=0;ni<(node.nuclei||[]).length;ni++){
      if(!nucleusIds.has(node.nuclei[ni])){
        showToast("A entidade "+node.label+" aponta para um núcleo inexistente.","error");
        return;
      }
    }
  }

  var save=document.getElementById("graphSaveBtn");
  if(save){ save.disabled=true;save.textContent="Salvando…"; }

  try{
    var graphBeforeSave=graphData ? clone(graphData) : null;
    if(!canEdit())throw Error("Sessão encerrada. Nenhuma alteração foi enviada.");
    var removedPrivateIds=[...editorRemovedPrivate].filter(key=>{var colon=key.indexOf(":"),kind=key.slice(0,colon),id=key.slice(colon+1);return !(kind==="node"?editorDraft.nodes:editorDraft.edges).some(row=>row.id===id);});
    var epoch=graphAuthEpoch;
    var result=await b.request("/api/graph",{method:"POST",body:{graph:editorDraft,revision:editorGraphRevision,removedPrivateIds:removedPrivateIds}});
    if(epoch!==graphAuthEpoch||!canEdit())return;
    if(graphBeforeSave) storeLayoutBackup(graphBeforeSave);
    publishedGraph=result.publicGraph ? clone(result.publicGraph) : publishedGraph;
    graphData=syncCharacterRegistry(result.graph ? normalizeGraph(result.graph) : normalizeGraph(editorDraft),window.TerraOmegaData);

    var pc=privateContent();
    if(pc && pc.reload){
      await pc.reload();
      if(epoch!==graphAuthEpoch||!canEdit())return;
      graphData=loadGraph();
    }

    saveLocalGraph();
    closeGraphEditor();
    selectedNodeId="";selectedEdgeId="";
    updateNucleusPickerUi();
    renderGraph();renderInspector();
    showToast("Relações 3.0 salvas com sucesso.","success",4500);

    var runtime=window.TerraOmegaApp && window.TerraOmegaApp.runtimeData;
    if(runtime && runtime.refresh) runtime.refresh({force:true,bust:result.sha,silent:true});

    var publishing=window.TerraOmegaApp && window.TerraOmegaApp.publishing;
    if(publishing && publishing.trackDeployment && result.status_url){
      publishing.trackDeployment(result.status_url);
    }
  }catch(error){
    console.error("Terra Omega graph save:",error);
    showToast(error.message || "Falha ao salvar o grafo.","error",6500);
  }finally{
    if(save&&request===editorOpenRequest){save.textContent="💾 Salvar alterações";}
  }
}

function resetDraft(){
  if(!editorDraft||editorBusy) return;
  if(editorDraft.nodes.some(n=>n.visibility==="master")||editorDraft.edges.some(e=>e.visibility==="master")){showToast("O grafo contém dados Mestre. Use a restauração de posições, sem substituir os dados protegidos.","warning",6500);return;}
  showConfirm(
    "Restaurar grafo padrão",
    "Substituir o rascunho atual pelo grafo padrão do Terra Omega? Nada será publicado até você clicar em Salvar alterações.",
    function(){
      if(!editorDraft||editorBusy||!canEdit()||!graphEditorOpen())return;
      pushEditorUndo();
      editorDraft=syncCharacterRegistry(normalizeGraph(defaultGraph),window.TerraOmegaData);
      editorSelectedId="";
      renderEditorList();renderEditorDetail();
      showToast("Padrão carregado no rascunho.","info");
    },
    "Restaurar"
  );
}

function setupGraphEditor(){
  var modal=document.getElementById("graphEditorModal");
  if(modal) modal.addEventListener("click",function(event){ if(event.target===modal) requestGraphClose(); });
  modal.querySelector("[data-ew-central]").addEventListener("click",()=>confirmGraphLeave(()=>window.TerraOmegaApp.adminFoundation.returnToCentral(closeGraphEditor)));

  var tablist=modal.querySelector(".graph-editor-tabs");
  var buttons=Array.from(tablist.querySelectorAll("[data-ge-tab]"));
  buttons.forEach(button=>button.addEventListener("click",()=>setGraphEditorMode(button.dataset.geTab,"")));
  tablist.addEventListener("keydown",function(event){
    var i=buttons.indexOf(event.target),next;
    if(i<0||editorBusy)return;
    if(event.key==="ArrowRight")next=buttons[(i+1)%buttons.length];
    else if(event.key==="ArrowLeft")next=buttons[(i+buttons.length-1)%buttons.length];
    else if(event.key==="Home")next=buttons[0];else if(event.key==="End")next=buttons[buttons.length-1];else return;
    event.preventDefault();setGraphEditorMode(next.dataset.geTab,"");next.focus();
  });
  document.getElementById("graphEditorClearRelationFilter").addEventListener("click",()=>setGraphEditorMode("edges",""));
  modal.addEventListener("keydown",function(event){if(event.key==="Escape"&&!quickRelationState.draft&&modal.contains(document.activeElement))requestGraphClose();});

  var search=document.getElementById("graphEditorSearch");
  if(search) search.addEventListener("input",function(){
    editorSearch=search.value || "";
    renderEditorList();
  });

  var actions={
    graphEditorClose:requestGraphClose,
    graphCancelBtn:requestGraphClose,
    graphEditorAdd:addEditorItem,
    graphAutoArrangeBtn:autoArrangeDraft,
    graphUndoBtn:undoEditorDraft,
    graphRestoreBtn:restoreEditorBackup,
    graphResetBtn:resetDraft,
    graphSaveBtn:saveGraphEditor
  };
  Object.keys(actions).forEach(function(id){
    var node=document.getElementById(id);
    if(node) node.addEventListener("click",actions[id]);
  });
}

function graphSurfaceVisible(){
  var section=document.getElementById("sub-tz-relacoes");
  var modal=document.getElementById("graphEditorModal");
  return !!(
    (section && section.classList.contains("active") && section.closest(".tab-content.active")) ||
    (modal && modal.classList.contains("show")) ||
    graphFullscreen
  );
}

function refreshGraphFromSources(){
  var modal=document.getElementById("graphEditorModal");
  if(modal && modal.classList.contains("show")) return;
  graphData=loadGraph();
  // Keep local view positions for surviving IDs during registry refreshes.
  var surviving=new Set(graphData.nodes.filter(registryNodeAllowed).map(function(node){return node.id;}));
  Object.keys(graphViewPositions).forEach(function(id){if(!surviving.has(id))delete graphViewPositions[id];});
  graphPerspectivePositions.forEach(function(positions){Object.keys(positions).forEach(function(id){if(!surviving.has(id))delete positions[id];});});
  graphViewDrag=null;
  if(!surviving.has(graphFocusNodeId))graphFocusNodeId="";
  if(graphPerspective==="individual"&&!surviving.has(graphIndividualRoot)){graphIndividualRoot="";graphPerspective="nuclei";graphActiveNucleus=initialGraphNucleus();restorePerspectivePositions();}
  if(!surviving.has(selectedNodeId))selectedNodeId="";
  if(graphActiveNucleus!=="all" && !graphNucleus(graphActiveNucleus,graphData)) graphActiveNucleus="all";
  saveLocalGraph();
  updateNucleusPickerUi();

  if(graphSurfaceVisible()){
    renderGraph();
    renderInspector();
  }
}

document.addEventListener("terra-omega:runtime-data-loaded",function(){
  publishedGraph=(window.TerraOmegaData && window.TerraOmegaData.graphOverride) || publishedGraph;
  refreshGraphFromSources();
});
document.addEventListener("terra-omega:characters-rendered",function(){
  // Local character deletions can precede the next backend refresh.
  // Do not replace a newer graph returned by an explicit save with an older runtime snapshot.
  refreshGraphFromSources();
});
document.addEventListener("terra-omega:private-content-loaded",refreshGraphFromSources);
document.addEventListener("terra-omega:private-content-cleared",refreshGraphFromSources);
document.addEventListener("terra-omega:visibility-changed",function(){
  if(graphPerspective==="individual"&&!(graphData?.nodes||[]).some(n=>n.id===graphIndividualRoot&&registryNodeAllowed(n))){setGraphPerspective("nuclei");return;}
  updateNucleusPickerUi();renderGraph();renderInspector();
});
var portraitRenderFrame=0;
var portraitRenderDeferred=false;
function schedulePortraitRender(){
  if(portraitRenderFrame)return;
  portraitRenderFrame=requestAnimationFrame(function(){
    portraitRenderFrame=0;
    var panel=document.getElementById("sub-tz-relacoes");
    if(!panel?.classList.contains("active")||!graphSurfaceVisible())return;
    if(graphViewDrag){portraitRenderDeferred=true;return;}
    portraitRenderDeferred=false;
    renderGraph();
    if(selectedNodeId || selectedEdgeId) renderInspector();
  });
}
document.addEventListener("terra-omega:auto-portrait-resolved",schedulePortraitRender);
document.addEventListener("terra-omega:media-library-changed",function(){
  graphPortraitAttempts=Object.create(null);
  renderGraph();
  renderInspector();
  var modal=document.getElementById("graphEditorModal");
  if(modal && modal.classList.contains("show") && editorMode==="nodes") renderEditorDetail();
});
document.addEventListener("terra-omega:auth-changed",function(){
  visibilityCapability=null;
  graphAuthEpoch++;
  graphPortraitQueue.forEach(item=>delete graphPortraitPending[item.ref]);graphPortraitQueue=[];graphPortraitAttempts=Object.create(null);
  graphV3Capability=null;graphRevisionCapability=false;
  if(!canEdit()){
    closeQuickRelationModal();resetQuickRelationState();closeGraphEditor();
    graphPathRequest=null;graphPathResult=null;selectedNodeId="";selectedEdgeId="";graphFocusNodeId="";
    graphPerspectivePositions.clear();graphViewPositions=Object.create(null);graphProjectionCache=null;
    graphData=loadGraph();
  }
  refreshGraphAccess();
  renderGraph();renderInspector();
});

try{
  graphData=loadGraph();
  graphActiveNucleus=initialGraphNucleus();
  setupGraphView();
  setupGraphEditor();
  if(graphSurfaceVisible()){renderGraph();renderInspector();}
}catch(error){
  console.error("Terra Omega Graph 2.0:",error);
}

function revealNodeNucleus(node,options){
  options=options||{};
  if(!node) return;
  var memberships=Array.isArray(node.nuclei)?node.nuclei:[];
  if(graphActiveNucleus!=="all" && memberships.includes(graphActiveNucleus)) return;
  if(memberships.length){
    setGraphNucleus(memberships[0],{fit:options.fit===true});
  }else{setGraphPerspective("individual",node.id);}
}

function focusCharacterInGraph(name,options){
  options=options || {};
  var key=slugify(name);
  var node=(graphData && graphData.nodes || []).find(function(row){
    return registryNodeAllowed(row)&&row.kind==="character" && (
      slugify(row.ref)===key ||
      slugify(row.label)===key ||
      slugify(row.subtitle)===key
    );
  });
  if(!node) return false;

  if(graphPerspective==="individual")setGraphPerspective("individual",node.id);
  else revealNodeNucleus(node,{fit:false});
  var r=router();
  if(r && r.go) r.go("/universo/relacoes");
  selectedNodeId=node.id;
  selectedEdgeId="";
  graphFocusNodeId=node.id;
  var displayed=graphDisplayNodeById(node.id)||node;
  graphViewCenter={x:Number(displayed.x)||0,y:Number(displayed.y)||0};
  setTimeout(function(){
    renderGraph();renderInspector();
    var target=document.querySelector(".graph-canvas-card");
    if(target) target.scrollIntoView({behavior:"smooth",block:"start"});
    if(options.connect===true && canEdit()) beginQuickPick(node.id,{draft:false});
  },60);
  return true;
}

function focusEntityInGraph(kind,value){
  var wanted=slugify(value);
  if(!wanted) return false;
  var node=(graphData && graphData.nodes || []).find(function(row){
    if(!registryNodeAllowed(row))return false;
    if(kind && row.kind!==kind && !(kind==="organization" && row.kind==="faction")) return false;
    return slugify(row.id)===wanted ||
      slugify(row.ref)===wanted ||
      slugify(row.label)===wanted ||
      slugify(row.subtitle)===wanted;
  });
  if(!node) return false;

  if(graphPerspective==="individual")setGraphPerspective("individual",node.id);
  else revealNodeNucleus(node,{fit:false});
  var r=router();
  if(r && r.go) r.go("/universo/relacoes");
  selectedNodeId=node.id;
  selectedEdgeId="";
  graphFocusNodeId=node.id;
  var displayed=graphDisplayNodeById(node.id)||node;
  graphViewCenter={x:Number(displayed.x)||0,y:Number(displayed.y)||0};
  setTimeout(function(){
    renderGraph();renderInspector();
    var target=document.querySelector(".graph-canvas-card");
    if(target) target.scrollIntoView({behavior:"smooth",block:"start"});
  },60);
  return true;
}

window.TerraOmegaApp.graph={
  render:function(){renderGraph();renderInspector();},
  openEditor:openGraphEditor,
  openCharacterRelations:openCharacterRelations,
  closeEditor:closeGraphEditor,
  autoArrange:function(){ if(editorDraft){ autoArrangeDraft(); return clone(editorDraft); } return null; },
  openLayout:function(){ return openGraphEditor("layout",""); },
  beginConnect:function(id,options){ return beginQuickPick(id,options || {}); },
  openQuickRelation:function(sourceId,targetId,options){ return openQuickRelation(sourceId,targetId,options || {}); },
  focusCharacter:focusCharacterInGraph,
  focusEntity:focusEntityInGraph,
  setPerspective:setGraphPerspective,
  setExploreDepth:setGraphExploreDepth,
  findPath:findGraphPath,
  clearPath:clearGraphPath,
  getPath:function(){return graphPathResult?clone(graphPathResult):null;},
  getPerspective:function(){return graphPerspective;},
  getPerspectiveView:function(){return clone(viewGraph());},
  setNucleus:function(id,options){ return setGraphNucleus(id,options || {}); },
  setNucleusMode:function(mode,options){ return setGraphNucleusMode(mode,options || {}); },
  getNucleus:function(){ return graphActiveNucleus; },
  getNucleusMode:function(){ return graphNucleusViewMode; },
  listNuclei:function(){ return clone((graphData && graphData.nuclei) || []); },
  importCharacter:function(name,options){
    options=options || {};
    return importDcNode({
      characterName:name,
      label:name,
      wikiTitle:options.wikiTitle || "",
      imageUrl:""
    });
  },
  importFromDc:function(options){ return importDcNode(options || {}); },
  resetView:function(){ resetGraphViewPositions(true); },
  getViewPositions:function(){ return clone(graphViewPositions); },
  reset:async function(){ if(await openGraphEditor("nodes",""))resetDraft(); },
  getData:function(){ return graphData ? clone(graphData) : {version:3,nuclei:[],quadrants:[],nodes:[],edges:[]}; },
  getAuthorizedData:function(){return clone(authorizedGraph());},
  getCharacterMap:function(){
    var map={};
    (graphData && graphData.nodes || []).forEach(function(node){
      if(node.kind==="character" && node.ref) map[node.id]=node.ref;
    });
    return map;
  },
  focusNode:function(id){
    var node=(graphData && graphData.nodes || []).find(function(row){return row.id===id;});
    if(!registryNodeAllowed(node)) return false;
    if(graphPerspective==="individual")setGraphPerspective("individual",node.id);
  else revealNodeNucleus(node,{fit:false});
    selectedNodeId=id;selectedEdgeId="";graphFocusNodeId=id;
    var displayed=graphDisplayNodeById(node.id)||node;
  graphViewCenter={x:Number(displayed.x)||0,y:Number(displayed.y)||0};
    renderGraph();renderInspector();
    return true;
  },
  setFocus:function(id,active){ if(!nodeById(id)) return false; setGraphFocus(id,active!==false); return true; },
  fitView:function(){ fitGraphView(true); },
  toggleFullscreen:function(force){ toggleGraphFullscreen(force); return graphFullscreen; },
  toggleInspector:toggleGraphInspector,
  getViewport:function(){
    var box=graphViewportBox();
    return {scale:graphScale,center:clone(graphViewCenter),viewBox:{x:box.x,y:box.y,w:box.w,h:box.h},fullscreen:graphFullscreen,focusNodeId:graphFocusNodeId};
  }
};

})();
