import { createHash } from "node:crypto";
import { applyCors } from "./_lib/cors.js";
import { requireEditor } from "./_lib/auth.js";
import { getHead, readTextFile, commitFiles } from "./_lib/github.js";
import { parseDataAssignment, renderGraphOverride } from "./_lib/data-files.js";
import {
  PRIVATE_CHARACTER_DATA_PATH,
  readPrivateCharacterData,
  renderPrivateCharacterData
} from "./_lib/private-character-data.js";

function text(value,max=240){
  return String(value == null ? "" : value).replace(/[<>]/g,"").trim().slice(0,max);
}

function number(value,min,max,fallback){
  const n=Number(value);
  if(!Number.isFinite(n)) return fallback;
  return Math.min(max,Math.max(min,n));
}

function color(value,fallback="#3a3028"){
  const v=String(value || "");
  return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
}

function rgba(value,fallback="rgba(0,0,0,.04)"){
  const v=String(value || "").trim();
  return /^rgba?\([0-9.,\s%]+\)$/i.test(v) ? v.slice(0,80) : fallback;
}

function httpsUrl(value){
  const raw=String(value || "").trim().slice(0,1600);
  if(!raw) return "";
  try{
    const url=new URL(raw);
    return url.protocol==="https:" ? url.toString() : "";
  }catch(error){
    return "";
  }
}

function framing(value){
  const source=value && typeof value==="object" && !Array.isArray(value) ? value : {};
  return {
    fit:source.fit==="contain" ? "contain" : "cover",
    x:number(source.x,0,100,50),
    y:number(source.y,0,100,24),
    zoom:number(source.zoom,.5,2.5,1)
  };
}

function visibility(value){
  const raw=String(value || "public");
  if(raw==="master" || raw==="private") return "master";
  if(raw==="spoiler" || raw==="rumor" || raw==="restricted") return "spoiler";
  return "public";
}

function bool(value){ return value===true || value==="true" || value===1 || value==="1"; }

function stringList(value,maxItems=20,maxLength=80){
  const input=Array.isArray(value) ? value : [];
  return [...new Set(input.map(item=>text(item,maxLength)).filter(Boolean))].slice(0,maxItems);
}

const NODE_KINDS=new Set([
  "character","team","faction","organization","location","event","custom"
]);

const MEDIA_MODES=new Set(["none","character","library","url"]);

const EDGE_TYPES=new Set([
  "family","ally","tension","clone","member","enemy","mentor","romance",
  "business","investigation","origin","command","rivalry","other"
]);

export const GRAPH_LIMITS=Object.freeze({nodes:600,edges:2400,nuclei:100,quadrants:100,memberships:100});
function graphError(code,message,status=400){const error=new Error(message);error.code=code;error.status=status;throw error;}
function validateGraphInput(input){
  if(!input||typeof input!=="object"||Array.isArray(input))graphError("invalid_graph","Grafo inválido.");
  for(const key of ["nodes","edges","nuclei","quadrants"]){
    if(!Array.isArray(input[key]))graphError("invalid_graph_array","Lista obrigatória ausente: "+key+".");
    if(input[key].length>GRAPH_LIMITS[key])graphError("graph_limit_exceeded","Limite de "+key+": "+GRAPH_LIMITS[key]+". Nenhuma alteração foi salva.",413);
  }
  const unique=(rows,key,max)=>{
    const ids=new Set();
    for(const row of rows){
      const id=row?.id;
      if(typeof id!=="string"||!id.trim()||id!==text(id,max)||ids.has(id))graphError("invalid_graph_id","Identificador ausente, inválido ou duplicado em "+key+".");
      ids.add(id);
    }
    return ids;
  };
  const nuclei=unique(input.nuclei,"núcleos",80),nodes=unique(input.nodes,"entidades",80);
  unique(input.edges,"relações",100);unique(input.quadrants,"quadrantes",80);
  const checkVisibility=value=>{if(value!=null&&!["public","spoiler","master","private","rumor","restricted"].includes(value))graphError("invalid_visibility","Nível de visibilidade inválido.");};
  for(const node of input.nodes){
    checkVisibility(node.visibility);
    if(!String(node.label||"").trim())graphError("invalid_graph_label","Entidade sem nome.");
    if(Array.isArray(node.nuclei)&&(node.nuclei.length>GRAPH_LIMITS.memberships||node.nuclei.some(id=>!nuclei.has(id))))graphError("invalid_graph_membership","A entidade possui núcleo inexistente ou excede o limite de núcleos.");
  }
  for(const edge of input.edges){
    checkVisibility(edge.visibility);
    if(!nodes.has(edge.from)||!nodes.has(edge.to)||edge.from===edge.to)graphError("invalid_graph_endpoint","Relação com origem ou destino inválido.");
  }
}
export function normalizeGraph(input){
  validateGraphInput(input);
  if(!input || typeof input!=="object" || Array.isArray(input)){
    const error=new Error("Grafo inválido.");
    error.status=400;
    error.code="invalid_graph";
    throw error;
  }

  const quadrants=Array.isArray(input.quadrants) ? input.quadrants.map((q,i)=>({
    id:text(q && q.id,80) || "quadrant-"+(i+1),
    title:text(q && q.title,120),
    x:number(q && q.x,-5000,5000,0),
    y:number(q && q.y,-5000,5000,0),
    w:number(q && q.w,10,10000,400),
    h:number(q && q.h,10,10000,300),
    color:color(q && q.color),
    bg:rgba(q && q.bg)
  })) : [];

  const rawNuclei=Array.isArray(input.nuclei) && input.nuclei.length
    ? input.nuclei
    : quadrants.map(q=>({id:q.id,label:q.title,color:q.color}));

  const nuclei=[];
  const nucleusIds=new Set();
  rawNuclei.forEach((item,index)=>{
    const id=text(item && item.id,80) || "nucleus-"+(index+1);
    if(nucleusIds.has(id)) return;
    nucleusIds.add(id);
    nuclei.push({
      id,
      label:text(item && (item.label || item.title),120) || id,
      color:color(item && item.color,"#6f6862")
    });
  });

  function inferNuclei(node){
    const x=Number(node && node.x),y=Number(node && node.y);
    if(!Number.isFinite(x)||!Number.isFinite(y)) return [];
    const match=quadrants.find(q=>x>=q.x&&x<=q.x+q.w&&y>=q.y&&y<=q.y+q.h);
    return match && nucleusIds.has(match.id) ? [match.id] : [];
  }

  const nodes=Array.isArray(input.nodes) ? input.nodes.map((n,i)=>({
    id:text(n && n.id,80) || "node-"+(i+1),
    label:text(n && n.label,100),
    subtitle:text(n && n.subtitle,160),
    kind:NODE_KINDS.has(n && n.kind) ? n.kind : "custom",
    ref:text(n && n.ref,180),
    route:text(n && n.route,260),
    icon:text(n && n.icon,12),
    mediaMode:MEDIA_MODES.has(n && n.mediaMode)
      ? n.mediaMode
      : ((n && n.kind)==="character" && text(n && n.ref,180) ? "character" : "none"),
    mediaId:text(n && n.mediaId,100),
    mediaUrl:httpsUrl(n && n.mediaUrl),
    mediaFraming:framing(n && n.mediaFraming),
    x:number(n && n.x,-5000,5000,500),
    y:number(n && n.y,-5000,5000,400),
    color:color(n && n.color),
    r:number(n && n.r,18,120,38),
    visibility:visibility(n && n.visibility),
    nuclei:(()=> {
      if(Array.isArray(n && n.nuclei)){
        return stringList(n.nuclei,GRAPH_LIMITS.memberships,80).filter(id=>nucleusIds.has(id));
      }
      return inferNuclei(n);
    })()
  })) : [];

  for(const node of nodes){
    if(node.mediaMode==="library" && !node.mediaId){
      const error=new Error("Entidade com mídia da Biblioteca precisa selecionar um ativo.");
      error.status=400;
      error.code="missing_graph_media_asset";
      throw error;
    }
    if(node.mediaMode==="url" && !node.mediaUrl){
      const error=new Error("Entidade com URL própria precisa informar uma URL HTTPS válida.");
      error.status=400;
      error.code="invalid_graph_media_url";
      throw error;
    }
    if(node.visibility==="master" && node.mediaMode==="library"){
      const error=new Error("Entidades Mestre não podem usar ativos públicos da Biblioteca. Use URL direta ou sem imagem.");
      error.status=400;
      error.code="master_graph_public_media";
      throw error;
    }
  }

  const nodeIds=new Set(nodes.map(n=>n.id));
  if(nodeIds.size!==nodes.length){
    const error=new Error("O grafo contém IDs de nós duplicados.");
    error.status=400;
    error.code="duplicate_graph_node";
    throw error;
  }

  const edges=Array.isArray(input.edges) ? input.edges.map((e,i)=>({
    id:text(e && e.id,100) || "edge-"+(i+1),
    from:text(e && e.from,80),
    to:text(e && e.to,80),
    type:EDGE_TYPES.has(e && e.type) ? e.type : "other",
    label:text(e && e.label,120),
    note:text(e && e.note,1200),
    strength:number(e && e.strength,1,5,3),
    directed:bool(e && e.directed),
    visibility:visibility(e && e.visibility)
  })) : [];

  const edgeIds=new Set();
  edges.forEach((edge,index)=>{
    if(edgeIds.has(edge.id)) graphError("duplicate_graph_edge","ID de relação duplicado.");
    edgeIds.add(edge.id);
  });

  const byId=new Map(nodes.map(node=>[node.id,node]));
  edges.forEach(edge=>{
    const from=byId.get(edge.from),to=byId.get(edge.to);
    if((from && from.visibility==="master") || (to && to.visibility==="master")){
      edge.visibility="master";
    }
  });

  return {
    version:3,
    nuclei,
    quadrants,
    nodes,
    edges
  };
}

function fingerprint(value){return createHash("sha256").update(JSON.stringify(value)).digest("hex");}
async function readGraphState(){
  const head=await getHead();
  const [publicFile,privateData,taxonomyFile]=await Promise.all([
    readTextFile("data/graph-overrides.js",head),
    readPrivateCharacterData(head),
    readTextFile("data/character-meta.js",head)
  ]);
  const publicGraph=parseDataAssignment(publicFile.content,"graphOverride");
  const privateGraph=privateData.graph||{nodes:[],edges:[]};
  const taxonomy=parseDataAssignment(taxonomyFile.content,"characterTaxonomy");
  const revision=fingerprint([publicGraph,privateGraph,taxonomy]);
  const nodes=[...(publicGraph.nodes||[]),...(privateGraph.nodes||[]).map(n=>({...n,visibility:"master"}))];
  const edges=[...(publicGraph.edges||[]),...(privateGraph.edges||[]).map(e=>({...e,visibility:"master"}))];
  const nuclei=[...(publicGraph.nuclei||[])];
  for(const n of privateGraph.nuclei||[])if(!nuclei.some(p=>p.id===n.id))nuclei.push(n);
  const graph={version:3,nuclei,quadrants:publicGraph.quadrants||[],nodes,edges};
  return {head,revision,graph,publicGraph,privateGraph,privateData,taxonomy};
}
export function enforceGraphProtection(graph,state,removedIds=[]){
  const removals=new Set(Array.isArray(removedIds)?removedIds:[]);
  const profiles=state.privateData?.characters||{};
  const privateNames=new Set(Object.entries(profiles).filter(([name,row])=>row?.profile&&!Object.hasOwn(state.taxonomy?.characters||{},name)).map(([name])=>name));
  const rank={public:0,spoiler:1,master:2};
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  for(const node of graph.nodes){
    if(node.kind!=="character"||!node.ref)continue;
    const level=privateNames.has(node.ref)?"master":visibility(state.taxonomy?.characters?.[node.ref]?.visibility);
    if(rank[level]>rank[node.visibility])node.visibility=level;
  }
  const edges=new Map(graph.edges.map(e=>[e.id,e]));
  for(const edge of graph.edges){
    const level=Math.max(rank[edge.visibility],rank[nodes.get(edge.from).visibility],rank[nodes.get(edge.to).visibility]);
    edge.visibility=["public","spoiler","master"][level];
  }
  for(const [kind,oldRows,current] of [["node",state.privateGraph.nodes||[],nodes],["edge",state.privateGraph.edges||[],edges]]){
    for(const old of oldRows){
      const row=current.get(old.id);
      if(!row&&!removals.has(kind+":"+old.id))graphError("protected_graph_omission","O rascunho não inclui todo o conteúdo Mestre. Reabra o editor antes de salvar.",409);
      if(row&&row.visibility!=="master")graphError("protected_graph_downgrade","Uma entidade ou relação Mestre não pode ser tornada pública por este salvamento. Revise a classificação.",409);
    }
  }
  for(const node of graph.nodes)if(node.visibility==="master"&&node.mediaMode==="library")graphError("master_graph_public_media","Entidades Mestre não podem usar ativos públicos da Biblioteca.");
  return graph;
}
function statusUrl(req,sha){
  const proto=String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
  return proto+"://"+req.headers.host+"/api/status?sha="+encodeURIComponent(sha);
}

export default async function handler(req,res){
  if(applyCors(req,res)) return;
  res.setHeader("Cache-Control","no-store, max-age=0");
  if(req.method!=="POST"&&req.method!=="GET"){
    res.setHeader("Allow","GET, POST, OPTIONS");
    return res.status(405).json({error:"method_not_allowed"});
  }
  if(!requireEditor(req,res)) return;

  try {
    const state=await readGraphState();
    if(req.method==="GET")return res.status(200).json({ok:true,graph:state.graph,publicGraph:state.publicGraph,revision:state.revision,limits:GRAPH_LIMITS});
    const body=req.body||{};
    if(body.revision!==state.revision)graphError("graph_revision_conflict","O grafo ou cadastro mudou. Seu rascunho não foi salvo. Reabra o editor para revisar a versão atual.",409);
    const graph=enforceGraphProtection(normalizeGraph(body.graph),state,body.removedPrivateIds);
    const masterNodeIds=new Set(
      graph.nodes.filter(node=>node.visibility==="master").map(node=>node.id)
    );

    const publicGraph={
      version:3,
      nuclei:graph.nuclei,
      quadrants:graph.quadrants,
      nodes:graph.nodes.filter(node=>node.visibility!=="master"),
      edges:graph.edges.filter(edge=>
        edge.visibility!=="master" &&
        !masterNodeIds.has(edge.from) &&
        !masterNodeIds.has(edge.to)
      )
    };

    const privateGraph={
      version:3,
      nuclei:graph.nuclei,
      nodes:graph.nodes.filter(node=>node.visibility==="master"),
      edges:graph.edges.filter(edge=>
        edge.visibility==="master" ||
        masterNodeIds.has(edge.from) ||
        masterNodeIds.has(edge.to)
      ).map(edge=>({...edge,visibility:"master"}))
    };

    const privateData=state.privateData;
    privateData.graph=privateGraph;

    const head=state.head;
    const commit=await commitFiles([
      {path:"data/graph-overrides.js",content:renderGraphOverride(publicGraph),encoding:"utf-8"},
      {path:PRIVATE_CHARACTER_DATA_PATH,content:renderPrivateCharacterData(privateData),encoding:"utf-8"}
    ],"relations: atualizar Grafo 3.0",head);

    return res.status(200).json({
      ok:true,
      sha:commit.sha,
      graph,
      publicGraph,
      revision:fingerprint([publicGraph,privateGraph,state.taxonomy]),
      status_url:statusUrl(req,commit.sha)
    });
  } catch(error){
    console.error(error);
    return res.status(error.status || 500).json({
      error:error.code || "graph_publish_failed",
      message:error.status ? error.message : "Falha ao publicar o grafo de relações."
    });
  }
}
