(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp||{};
var core=window.TerraOmegaCore;
if(!core) throw new Error("Terra Omega: núcleo não carregado antes de js/backup-export.js");

var showToast=core.showToast;
var escapeHtml=core.escapeHtml;

function el(id){return document.getElementById(id);}
function app(){return window.TerraOmegaApp||{};}
function backend(){return app().backend;}
function authenticated(){var b=backend();return !!(b&&b.isAuthenticated&&b.isAuthenticated());}
var capability=null;
async function supported(force){
  if(force)capability=null;
  if(capability!==null)return capability;
  var b=backend();
  if(!b||!b.health)return false;
  try{
    var health=await b.health();
    capability=!!(health&&health.backup_export_v2===true);
  }catch(error){capability=false;}
  return capability;
}
function download(name,content,type){
  var blob=new Blob([content],{type:type||"application/octet-stream"});
  var url=URL.createObjectURL(blob);
  var a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url);},1000);
}
function stamp(){return new Date().toISOString().replace(/[:.]/g,"-");}
function setStatus(message,state){
  var node=el("backupExportStatus");if(!node)return;
  node.textContent=message||"";node.setAttribute("data-state",state||"idle");
}
async function completeBackup(){
  if(!authenticated())return;
  if(!(await supported(false))){
    showToast("O backup completo aguarda o novo checkpoint da Vercel.","warning",6000);
    return;
  }
  var button=el("backupExportComplete");if(button)button.disabled=true;
  setStatus("Montando snapshot criptografado da campanha…","working");
  try{
    var result=await backend().request("/api/publish",{method:"POST",body:{action:"export-backup"}});
    download("terra-omega-backup-"+stamp()+".json",JSON.stringify(result.backup,null,2),"application/json;charset=utf-8");
    var migrated=Object.hasOwn(result.backup?.files||{},"data/private-static-blocks.enc.json");
    setStatus(migrated ? "Snapshot gerado. Cofres e fichas compartilhadas permanecem criptografados. Preserve também o commit Git, as chaves e as fichas locais." : "Snapshot gerado. Atenção: os blocos restritos legados ainda podem constar em texto claro. Guarde o arquivo em local privado.",migrated?"success":"warning");
    showToast("Backup completo do Universo Oblívio exportado.","success",4500);
  }catch(error){
    console.error("Terra Omega backup export:",error);
    setStatus(error.message||"Falha ao exportar backup.","error");
    showToast(error.message||"Falha ao exportar backup.","error",6000);
  }finally{if(button)button.disabled=false;}
}
async function serverBackup(){
  return backend().request("/api/publish",{method:"POST",body:{action:"export-backup"}});
}
async function exportPublicJson(){
  if(!authenticated())return;
  if(!(await supported(false))){
    showToast("O snapshot JSON aguarda o novo checkpoint da Vercel.","warning",6000);
    return;
  }
  var button=el("backupExportPublicJson");if(button)button.disabled=true;
  try{
    var result=await serverBackup();
    var source=result.backup||{};
    // Legacy restricted content can still be present in public source files until migration.
    if(!Object.hasOwn(source.files||{},"data/private-static-blocks.enc.json")){
      throw new Error("Conclua a proteção dos blocos restritos antes de exportar o snapshot público JSON.");
    }
    var files={};
    Object.keys(source.files||{}).forEach(function(path){
      if(path==="data/private-character-data.enc.json"||path==="data/private-sessions.enc.json"||path==="data/private-static-blocks.enc.json"||path==="data/private-table-draft.enc.json"||/^data\/private-/i.test(path)||/\.enc\.json$/i.test(path))return;
      files[path]=source.files[path];
    });
    var exported={
      schema:"terra-omega-public-export-v2",
      generated_at:new Date().toISOString(),
      head_sha:source.head_sha||"",
      files:files,
      media_manifest:source.media_manifest||[]
    };
    download("terra-omega-publico-"+stamp()+".json",JSON.stringify(exported,null,2),"application/json;charset=utf-8");
    showToast("Snapshot público exportado sem conteúdo Mestre.","success",4000);
  }catch(error){
    console.error("Terra Omega public export:",error);
    showToast(error.message||"Falha ao exportar snapshot público.","error",6000);
  }finally{if(button)button.disabled=false;}
}
function htmlEscape(value){
  return String(value==null?"":value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function readingBody(includeMaster){
  var source=document.querySelector(".container");
  var clone=source?source.cloneNode(true):document.createElement("main");

  clone.querySelectorAll([
    "script","button","input","textarea","select",
    ".sidebar",".breadcrumbs",".timeline-controls",".character-filter-bar",
    ".graph-toolbar",".edit-active",".deep-link-copy",".session-edit-btn"
  ].join(",")).forEach(function(node){node.remove();});

  if(!includeMaster){
    // The interactive graph may have been rendered in full editor mode. Its SVG,
    // inspector, counts and list cannot be safely reused in a static public export.
    const graphSection=clone.querySelector("#sub-tz-relacoes");
    if(graphSection){
      graphSection.querySelectorAll(".relations-layout,.graph-explorer,.graph-perspective-bar,.relations-toolbar,.relations-stats").forEach(node=>node.remove());
      const note=document.createElement("p");note.textContent="O grafo interativo está disponível no site; esta exportação pública não inclui a rede renderizada em modo de edição.";graphSection.append(note);
    }
    clone.querySelectorAll([
      '[data-visibility="master"]','[data-visibility="private"]','[data-visibility="spoiler"]','[data-visibility="restricted"]','[data-private-rendered]',
      '[data-character-visibility="master"]','[data-character-visibility="private"]','[data-character-visibility="spoiler"]','[data-character-visibility="restricted"]'
    ].join(",")).forEach(function(node){node.remove();});
  }

  clone.querySelectorAll("[contenteditable]").forEach(function(node){node.removeAttribute("contenteditable");});
  clone.querySelectorAll("[style]").forEach(function(node){
    if(/display\s*:\s*none/i.test(node.getAttribute("style")||""))node.removeAttribute("style");
  });
  return clone.innerHTML;
}
async function readingHtml(includeMaster){
  var appendix="";
  if(includeMaster&&authenticated()){
    var pc=app().privateContent;
    if(pc&&pc.load)await pc.load();
    var master=pc&&pc.getMasterState?pc.getMasterState():{};
    appendix='<section class="master-export"><h2>Conteúdo Mestre</h2><pre>'+htmlEscape(JSON.stringify(master,null,2))+"</pre></section>";
  }

  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Universo Oblívio · Terra Omega · Exportação</title><style>body{max-width:1100px;margin:40px auto;padding:0 24px;font:16px/1.65 system-ui,sans-serif;color:#161616;background:#faf8f2}h1,h2,h3,h4{font-family:Georgia,serif}h2{border-bottom:1px solid #bbb;padding-bottom:8px;margin-top:40px}img{max-width:100%;height:auto}article,.card,.box{break-inside:avoid}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#fff;border:1px solid #ddd;padding:14px}.tab-content,.sub-content{display:block!important}.master-export{margin-top:60px;border-top:3px solid #222}</style></head><body><h1>Universo Oblívio · Terra Omega</h1><p>Exportado em '+htmlEscape(new Date().toLocaleString("pt-BR"))+"</p>"+readingBody(includeMaster)+appendix+"</body></html>";
}
async function exportReading(includeMaster){
  var html=await readingHtml(includeMaster);
  download("universo-oblivio-terra-omega-dossie-"+(includeMaster?"mestre-":"")+stamp()+".html",html,"text/html;charset=utf-8");
  showToast(includeMaster?"Dossiê Mestre exportado.":"Dossiê público exportado.","success",4000);
}
async function open(){
  if(!authenticated()){showToast("Entre como editor para abrir Backup e Exportação.","warning",4500);return;}
  var panel=el("backupExportPanel");if(panel)panel.classList.add("show");
  var ready=await supported(false);
  var complete=el("backupExportComplete"),publicJson=el("backupExportPublicJson");
  if(complete)complete.disabled=!ready;
  if(publicJson)publicJson.disabled=!ready;
  setStatus(
    ready
      ? "O backup completo mantém o conteúdo Mestre criptografado."
      : "Backup JSON completo aguarda o novo checkpoint; exportações HTML continuam disponíveis.",
    ready?"idle":"warning"
  );
  document.body.style.overflow="hidden";
}
function close(){
  var panel=el("backupExportPanel");if(panel)panel.classList.remove("show");
  var keep=!!document.querySelector("#adminPanel.show,#masterWorkspacePanel.show");
  document.body.style.overflow=keep?"hidden":"";
}
function setup(){
  var closeBtn=el("backupExportClose");if(closeBtn)closeBtn.addEventListener("click",close);
  var complete=el("backupExportComplete");if(complete)complete.addEventListener("click",completeBackup);
  var publicJson=el("backupExportPublicJson");if(publicJson)publicJson.addEventListener("click",exportPublicJson);
  var htmlPublic=el("backupExportHtmlPublic");if(htmlPublic)htmlPublic.addEventListener("click",function(){exportReading(false);});
  var htmlMaster=el("backupExportHtmlMaster");if(htmlMaster)htmlMaster.addEventListener("click",function(){exportReading(true);});
  var old=el("backupExportLocalDraft");if(old)old.addEventListener("click",function(){if(authenticated()&&app().editor&&app().editor.exportEdits)app().editor.exportEdits();});
  el("backupImportDraft")?.addEventListener("click",function(){if(authenticated())app().editor?.importEdits?.();});
  el("backupResetDraft")?.addEventListener("click",function(){if(authenticated())app().editor?.reset?.();});
  var panel=el("backupExportPanel");if(panel)panel.addEventListener("click",function(e){if(e.target===panel)close();});
  document.addEventListener("terra-omega:auth-changed",function(){capability=null;if(!authenticated())close();});
}
setup();
window.TerraOmegaApp.backupExport={open:open,close:close,complete:completeBackup,exportPublic:exportPublicJson,exportReading:exportReading};
})();