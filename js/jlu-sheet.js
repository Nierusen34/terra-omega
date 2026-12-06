
(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp||{};
var STORAGE_KEY="terraOmega_jlu_sheets_v1";
var ACTIVE_KEY="terraOmega_jlu_active_v1";
var VERSION="20261206-sheet-v2c";
var schema=null,state=null,activeId="",mounted=false,saveTimer=null,currentPage=2,zoom=1;
var ATTR_LABELS=["Potência","Precisão","Agilidade","Resistência","Mente","Espírito"];
var CALCULATED=new Set([
  "Archetype Pick","PAX AVAILABLE","Resolve Spirit","Resolve Total",
  "Attribute Total 1","Attribute Total 2","Attribute Total 3","Attribute Total 4","Attribute Total 5","Attribute Total 6",
  "Attack Base","Accuracy Mod","Attack Total","Defense Base","Defense Total","Block Base","Resistance Mod","Block Total",
  "Dodge Base","Agility Mod","Dodge Total","Tactics Roll","Inspire Roll",
  "Tactics Field 1","Tactics Field 2","Tactics Field 3","Tactics Field 4","Tactics Field 5",
  "Inspire Field 1","Inspire Field 2","Damage Total"
]);

function el(id){return document.getElementById(id);}
function uid(){return "jlu-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8);}
function clone(v){return JSON.parse(JSON.stringify(v));}
function escapeHtml(v){return String(v==null?"":v).replace(/[&<>"']/g,function(ch){return({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch];});}
function num(v){var n=Number(v);return Number.isFinite(n)?n:0;}
function signed(v){v=num(v);return (v>0?"+":"")+v;}
function trim(v){return String(v==null?"":v).trim();}
function normalizeLetters(v){return trim(v).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z]/g,"");}

function decodeSchema(raw){
  if(raw&&Array.isArray(raw.fields))return raw;
  if(!raw||!Array.isArray(raw.f))throw new Error("Mapa da ficha JLU inválido.");
  return {
    version:raw.v||1,pageWidth:raw.w||595.276,pageHeight:raw.h||841.89,
    fields:raw.f.map(function(a){return {name:a[0],page:a[1],type:a[2]==="b"?"button":"text",readonly:!!a[3],multiline:!!a[4],initial:a[5],widgets:(a[6]||[]).map(function(w){return {left:w[0],top:w[1],width:w[2],height:w[3],option:w[4]||undefined};})};}),
    cover:Object.fromEntries(Object.entries(raw.c||{}).map(function(entry){var v=entry[1];return [entry[0],{left:v[0],top:v[1],width:v[2],height:v[3]}];}))
  };
}

function defaults(){
  var fields={};
  (schema.fields||[]).forEach(function(f){fields[f.name]=f.initial==null?"":String(f.initial);});
  if(!fields.Tier)fields.Tier="D";
  if(!fields["Damage Stat"])fields["Damage Stat"]="Off";
  return fields;
}
function newSheet(name){return {id:uid(),title:name||"Nova ficha",createdAt:Date.now(),updatedAt:Date.now(),fields:defaults(),art:""};}
function loadState(){
  try{
    var raw=localStorage.getItem(STORAGE_KEY);
    var parsed=raw?JSON.parse(raw):null;
    if(!parsed||!Array.isArray(parsed.items))parsed={version:1,items:[]};
    state=parsed;
  }catch(e){state={version:1,items:[]};}
  if(!state.items.length)state.items.push(newSheet("Nova ficha"));
  activeId=localStorage.getItem(ACTIVE_KEY)||state.items[0].id;
  if(!state.items.some(function(x){return x.id===activeId;}))activeId=state.items[0].id;
}
function activeSheet(){return state.items.find(function(x){return x.id===activeId;})||state.items[0];}
function persist(immediate){
  var run=function(){
    var sheet=activeSheet();
    if(sheet){
      sheet.updatedAt=Date.now();
      var hero=trim(sheet.fields["HERO NAME"]);
      if(!sheet.manualTitle&&hero)sheet.title=hero;
      if(!trim(sheet.title))sheet.title=hero||"Nova ficha";
    }
    try{
      localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
      localStorage.setItem(ACTIVE_KEY,activeId);
      setStatus("Salvo neste navegador","saved");
    }catch(e){setStatus("Sem espaço para salvar localmente","error");}
    renderSheetList();
  };
  clearTimeout(saveTimer);
  if(immediate)run(); else {setStatus("Salvando…","working");saveTimer=setTimeout(run,260);}
}
function setStatus(text,kind){var n=el("jluSheetStatus");if(!n)return;n.textContent=text||"";n.setAttribute("data-state",kind||"idle");}

function fieldSpec(name){return (schema.fields||[]).find(function(f){return f.name===name;})||null;}
function get(name){var s=activeSheet();return s&&s.fields?String(s.fields[name]??""):"";}
var TIER_RULES={
  D:{pax:40,resolve:12,defense:15,attack:1,die:"D6",attributeMax:6,powerMax:"Grau 2"},
  C:{pax:60,resolve:15,defense:18,attack:2,die:"D6",attributeMax:9,powerMax:"Grau 3"},
  B:{pax:100,resolve:20,defense:21,attack:3,die:"D8",attributeMax:12,powerMax:"Grau 4"},
  A:{pax:150,resolve:30,defense:25,attack:4,die:"D8",attributeMax:18,powerMax:"Grau 5"},
  S:{pax:250,resolve:50,defense:30,attack:5,die:"D12",attributeMax:21,powerMax:"Sem limites"}
};
function applyTierDefaults(tier){
  var s=activeSheet();if(!s)return;
  var preset=TIER_RULES[String(tier||"").toUpperCase()];
  if(!preset)return;
  s.fields["PAX TOTAL"]=String(preset.pax);
  s.fields["Resolve Base"]=String(preset.resolve);
  s.fields["Damage Dice"]=preset.die;
}
function set(name,value,options){
  var s=activeSheet();if(!s)return;
  s.fields[name]=value==null?"":String(value);
  if(name==="Tier")applyTierDefaults(value);
  recalc();
  syncAllVisibleFields();
  renderCover();renderBudget();renderMobileEditorValues();persist(options&&options.immediate);
}
function recalc(){
  var s=activeSheet();if(!s)return;
  var f=s.fields,tier=trim(f.Tier)||"D";
  var tierRule=TIER_RULES[tier]||TIER_RULES.D;
  var tierAtk={D:1,C:2,B:3,A:4,S:5},tierDef={D:15,C:18,B:21,A:25,S:30},archPick={D:2,C:2,B:3,A:3,S:4};
  var i;
  for(i=1;i<=6;i++)f["Attribute Total "+i]=String(num(f["Attribute Base "+i])+num(f["Attribute Modifier "+i]));
  f["Resolve Spirit"]=String(num(f["Attribute Total 6"])+num(f["Attribute Total 4"]));
  f["Resolve Total"]=String(num(f["Resolve Base"])+num(f["Resolve Spirit"])+num(f["Resolve Mod"]));
  f["Attack Base"]=String(tierAtk[tier]??tierRule.attack);
  f["Accuracy Mod"]=String(num(f["Attribute Total 2"]));
  f["Attack Total"]=String(num(f["Attack Base"])+num(f["Accuracy Mod"])+num(f["Attack Mod"]));
  f["Defense Base"]=String(tierDef[tier]??tierRule.defense);
  f["Defense Total"]=String(num(f["Defense Base"])+num(f["Defense Mod"]));
  f["Block Base"]=String(num(f["Defense Total"]));
  f["Resistance Mod"]=String(num(f["Attribute Total 4"]));
  f["Block Total"]=String(num(f["Block Base"])+num(f["Resistance Mod"])+num(f["Block Mod"]));
  f["Dodge Base"]=String(num(f["Defense Total"]));
  f["Agility Mod"]=String(num(f["Attribute Total 3"]));
  f["Dodge Total"]=String(num(f["Dodge Base"])+num(f["Agility Mod"])+num(f["Dodge Mod"]));
  f["Archetype Pick"]="ESCOLHA "+(archPick[tier]??2);
  var mind=num(f["Attribute Total 5"]),spirit=num(f["Attribute Total 6"]);
  f["Tactics Roll"]="ROLE "+signed(mind)+" P/ DAR A UM ALVO";
  f["Tactics Field 1"]=signed(mind)+" NA PRÓXIMA ESQUIVA";
  f["Tactics Field 2"]=signed(Math.floor(mind/2))+" NA INICIATIVA";
  var cap=(tierAtk[tier]??tierRule.attack)+3;
  f["Tactics Field 3"]=signed(Math.min(mind,cap))+" NO PRÓXIMO ATAQUE";
  f["Tactics Field 4"]=signed(Math.floor(mind/2))+" NA REDUÇÃO DE DANO";
  f["Tactics Field 5"]=signed(Math.floor(mind/2))+" NO PRÓXIMO BLOQUEIO";
  f["Inspire Roll"]="ROLE "+signed(spirit)+" P/ DAR A UM ALVO";
  f["Inspire Field 1"]=signed(spirit)+" NO PRÓX. ATQ, BLOQ. OU ESQ.";
  f["Inspire Field 2"]="ATÉ "+signed(spirit)+" DE DETERMINAÇÃO POR CENA";
  var die={D6:"1d6",D8:"1d8",D12:"1d12"}[f["Damage Dice"]]||"1d6";
  var stat=String(f["Damage Stat"]||"Off");
  var bonus=/^[1-6]$/.test(stat)?num(f["Attribute Total "+stat]):0;
  bonus+=num(f["Damage Mod"]);
  f["Damage Total"]=die+(bonus>0?" + "+bonus:(bonus<0?" - "+(-bonus):""));
  var hasExo=false;
  ["Powers Line 1","Powers Line 2"].concat(Array.from({length:29},function(_,x){return "Powers Line 3."+x;})).forEach(function(n){if(normalizeLetters(f[n]).indexOf("exo")>=0)hasExo=true;});
  var spent=0;
  for(i=1;i<=6;i++){
    var base=num(f["Attribute Base "+i]);
    if(i===1&&hasExo&&[10,13,16,19,22].indexOf(base)>=0)continue;
    var steps=Math.max(0,Math.floor(base/3));
    if(tier==="S"&&base>21)spent+=35+Math.max(0,steps-7)*10;
    else spent+=steps*5;
  }
  [["TRAIT ","TRAIT COST "],["KNOWLEDGE ","KNOWLEDGE COST "]].forEach(function(pair){
    for(var x=1;x<=9;x++){
      var name=pair[0]+x;
      var nameAlt=(pair[0]==="TRAIT "&&x===9)?"Trait 9":((pair[0]==="KNOWLEDGE "&&x===9)?"Knowledge 9":name);
      var val=trim(f[nameAlt]),costName=pair[1]+x;
      if(!val){f[costName]="";continue;}
      var cost=trim(f[costName]);if(!cost){cost="4";f[costName]="4";}
      if(!/^(free|gratis|grátis)$/i.test(cost)){var cn=Number(cost);spent+=Number.isFinite(cn)?cn:4;}
    }
  });
  ["Powers PAX 1","Powers PAX 2"].concat(Array.from({length:29},function(_,x){return "Powers PAX 3."+x;})).forEach(function(n){spent+=num(f[n]);});
  f["PAX AVAILABLE"]=String(num(f["PAX TOTAL"])-spent);
  s._spentPax=spent;
  s._validation=validateSheet(f,tier,spent);
}
function validateSheet(f,tier,spent){
  var warnings=[];
  var rule=TIER_RULES[tier];
  if(tier==="E")warnings.push("Tier E aparece na ficha rápida, mas não integra a tabela padrão de criação de Heróis do Capítulo 4. Use D–S para criação oficial.");
  for(var i=1;i<=6;i++){
    var base=num(f["Attribute Base "+i]);
    if(base%3!==0)warnings.push(ATTR_LABELS[i-1]+": compras diretas de Atributo devem progredir em múltiplos de +3.");
    if(rule&&tier!=="S"&&base>rule.attributeMax)warnings.push(ATTR_LABELS[i-1]+": "+signed(base)+" ultrapassa o limite de compra direta do Tier "+tier+" ("+signed(rule.attributeMax)+").");
  }
  var available=num(f["PAX TOTAL"])-spent;
  if(available<0)warnings.push("PAX excedidos em "+Math.abs(available)+".");
  return warnings;
}
function renderBudget(){
  var s=activeSheet();if(!s)return;
  var spent=Number(s._spentPax||0),available=num(s.fields["PAX AVAILABLE"]),total=num(s.fields["PAX TOTAL"]);
  var budget=el("jluSheetBudget");
  if(budget){
    budget.innerHTML="<strong>"+spent+" PAX gastos</strong><span>"+available+" disponíveis de "+total+"</span>";
    budget.setAttribute("data-state",available<0?"error":available<=5?"warning":"ok");
  }
  var warn=el("jluSheetWarnings"),messages=s._validation||[];
  if(warn){
    warn.hidden=!messages.length;
    warn.innerHTML=messages.map(function(m){return "<div>⚠ "+escapeHtml(m)+"</div>";}).join("");
  }
}

function textInput(field,widget){
  var input=document.createElement(field.multiline?"textarea":"input");
  if(!field.multiline)input.type="text";
  input.className="jlu-sheet-field"+(field.readonly?" is-readonly":"");
  input.setAttribute("data-jlu-field",field.name);input.value=get(field.name);if(field.readonly)input.readOnly=true;
  Object.assign(input.style,{left:widget.left+"%",top:widget.top+"%",width:widget.width+"%",height:widget.height+"%"});
  input.addEventListener("input",function(){if(!field.readonly)set(field.name,input.value);});
  input.addEventListener("focus",function(){highlightPanelField(field.name);});
  return input;
}
function buttonHit(field,widget){
  var b=document.createElement("button");b.type="button";b.className="jlu-sheet-hit";
  b.setAttribute("data-jlu-field",field.name);b.setAttribute("data-option",widget.option||"Yes");b.setAttribute("aria-label",field.name+" "+(widget.option||""));
  Object.assign(b.style,{left:widget.left+"%",top:widget.top+"%",width:widget.width+"%",height:widget.height+"%"});
  b.addEventListener("click",function(){
    var opt=widget.option||"Yes",cur=get(field.name);
    var lockedRadio=field.name==="Tier"||field.name==="Damage Dice";
    set(field.name,(lockedRadio||cur!==opt)?opt:"Off");
  });
  return b;
}
function syncVisibleFields(name){
  document.querySelectorAll('[data-jlu-field="'+CSS.escape(name)+'"]').forEach(function(node){
    if(node.matches("input,textarea")&&document.activeElement!==node)node.value=get(name);
    if(node.classList.contains("jlu-sheet-hit")){
      var opt=node.getAttribute("data-option")||"Yes";node.classList.toggle("selected",get(name)===opt);node.setAttribute("aria-pressed",get(name)===opt?"true":"false");
    }
  });
}
function syncAllVisibleFields(){(schema.fields||[]).forEach(function(f){syncVisibleFields(f.name);});}
function vectorBackdrop(page){
  var d=document.createElement("div");
  d.className="jlu-sheet-vector-backdrop";
  d.setAttribute("aria-hidden","true");
  if(page===1){
    d.innerHTML='<div class="jlu-v-cover-frame"></div><div class="jlu-v-logo">JUSTICE LEAGUE <b>UNLIMITED</b></div><div class="jlu-v-sub">THE ROLEPLAYING GAME</div><div class="jlu-v-cover-title">FICHA DE HERÓI</div><div class="jlu-v-cover-rule"></div><div class="jlu-v-cover-foot">SISTEMA ENTROPIA · TERRA OMEGA</div>';
  }else if(page===2){
    d.innerHTML='<div class="jlu-v-logo">JUSTICE LEAGUE <b>UNLIMITED</b></div><div class="jlu-v-sub">THE ROLEPLAYING GAME</div>'+
      '<div class="jlu-v-rule jlu-v-r1"></div><div class="jlu-v-rule jlu-v-r2"></div>'+
      '<div class="jlu-v-head" style="left:39%;top:6.6%">NOME DO HERÓI</div>'+
      '<div class="jlu-v-head" style="left:74%;top:16.6%">IDENTIDADE / TIER</div>'+
      '<div class="jlu-v-section" style="left:11%;top:21%">ATRIBUTOS</div>'+
      '<div class="jlu-v-section" style="left:38%;top:20%">DETERMINAÇÃO</div>'+
      '<div class="jlu-v-section" style="left:67%;top:25%">ORIGEM</div>'+
      '<div class="jlu-v-section" style="left:67%;top:47%">ARQUÉTIPO</div>'+
      '<div class="jlu-v-section" style="left:67%;top:67%">LIMITAÇÕES</div>'+
      '<div class="jlu-v-section" style="left:67%;top:82%">PERÍCIAS</div>'+
      '<div class="jlu-v-section" style="left:10%;top:57%">COMBATE</div>'+
      '<div class="jlu-v-section" style="left:36%;top:72%">TÁTICAS</div>'+
      '<div class="jlu-v-section" style="left:36%;top:88%">INSPIRAR</div>'+
      '<div class="jlu-v-section" style="left:10%;top:84%">TRAÇOS</div>'+
      '<div class="jlu-v-attrlabels"><span>POTÊNCIA</span><span>PRECISÃO</span><span>AGILIDADE</span><span>RESISTÊNCIA</span><span>MENTE</span><span>ESPÍRITO</span></div>'+
      '<div class="jlu-v-combatlabels"><span>BÔNUS DE ATAQUE</span><span>DEFESA</span><span>BLOQUEIO</span><span>ESQUIVA</span><span>REDUÇÃO DE DANO</span></div>'+
      '<div class="jlu-v-gridbox jlu-v-g1"></div><div class="jlu-v-gridbox jlu-v-g2"></div><div class="jlu-v-gridbox jlu-v-g3"></div>';
  }else{
    var rows="";for(var i=0;i<31;i++)rows+='<i></i>';
    d.innerHTML='<div class="jlu-v-logo">JUSTICE LEAGUE <b>UNLIMITED</b></div><div class="jlu-v-sub">THE ROLEPLAYING GAME</div>'+
      '<div class="jlu-v-powers-title">PODERES</div><div class="jlu-v-powers-head"><span>PODER / HABILIDADE</span><span>PAX</span></div>'+
      '<div class="jlu-v-powers-grid">'+rows+'</div><div class="jlu-v-powers-note">Registre aqui Poderes, Técnicas, Artefatos e seus custos em PAX.</div>';
  }
  return d;
}
function renderPage(){
  var host=el("jluSheetPageHost");if(!host)return;host.innerHTML="";
  var sheet=document.createElement("div");sheet.className="jlu-sheet-page";sheet.setAttribute("data-page",String(currentPage));
  sheet.appendChild(vectorBackdrop(currentPage));
  var bg=document.createElement("img");
  bg.className="jlu-sheet-bg";
  bg.alt="";
  bg.src="images/jlu-sheet/jlu-sheet-page-"+currentPage+".webp?v="+VERSION;
  bg.addEventListener("load",function(){
    if(bg.naturalWidth<500||bg.naturalHeight<700)bg.classList.add("is-broken");
  });
  bg.addEventListener("error",function(){bg.classList.add("is-broken");});
  sheet.appendChild(bg);
  host.appendChild(sheet);
  if(currentPage===1)renderCover(sheet);
  else{
    (schema.fields||[]).filter(function(f){return f.page===currentPage;}).forEach(function(field){field.widgets.forEach(function(widget){sheet.appendChild(field.type==="button"?buttonHit(field,widget):textInput(field,widget));});});
    syncAllVisibleFields();
  }
  applyZoom();updatePageButtons();
}
function coverBox(name,text){
  var r=schema.cover[name];if(!r)return null;
  var n=document.createElement("div");n.className="jlu-cover-value";
  Object.assign(n.style,{left:r.left+"%",top:r.top+"%",width:r.width+"%",height:r.height+"%"});n.textContent=text||"";n.title=name;return n;
}
function renderCover(existing){
  if(currentPage!==1&&!existing)return;
  var page=existing||document.querySelector('.jlu-sheet-page[data-page="1"]');if(!page)return;
  page.querySelectorAll(".jlu-cover-dynamic").forEach(function(n){n.remove();});
  var s=activeSheet();if(!s)return;var f=s.fields;
  var artRect=schema.cover["Character Art"],art=document.createElement("div");art.className="jlu-cover-dynamic jlu-cover-art";
  Object.assign(art.style,{left:artRect.left+"%",top:artRect.top+"%",width:artRect.width+"%",height:artRect.height+"%"});
  if(s.art)art.innerHTML='<img src="'+escapeHtml(s.art)+'" alt="">';else art.innerHTML='<button type="button" data-jlu-art>＋ Arte do personagem</button>';
  page.appendChild(art);var artBtn=art.querySelector("[data-jlu-art]");if(artBtn)artBtn.addEventListener("click",openArtPicker);
  var hero=document.createElement("div");hero.className="jlu-cover-dynamic jlu-cover-hero-name";hero.textContent=f["HERO NAME"]||"";page.appendChild(hero);
  var mirrors={
    "Origin Cover":f.Origin,"Archetype Cover":f.Archetype,"Knowledge Cover":collectLines("KNOWLEDGE"),"Traits Cover":collectLines("TRAIT"),
    "Powers Cover":collectPowers(),"Limitations Cover":collectLines("LIMITATION"),"Potency Cover":signed(f["Attribute Total 1"]),
    "Accuracy Cover":signed(f["Attribute Total 2"]),"Agility Cover":signed(f["Attribute Total 3"]),"Resistance Cover":signed(f["Attribute Total 4"]),
    "Mind Cover":signed(f["Attribute Total 5"]),"Spirit Cover":signed(f["Attribute Total 6"]),"Attack Cover":signed(f["Attack Total"]),
    "Resolve Cover":f["Resolve Total"],"Defense Cover":f["Defense Total"],"DMG Reduction Cover":f["Damage Reduction"],"PAX Cover Total":f["PAX TOTAL"]
  };
  Object.keys(mirrors).forEach(function(k){var n=coverBox(k,mirrors[k]);if(n){n.classList.add("jlu-cover-dynamic");page.appendChild(n);}});
  var tier=document.createElement("div");tier.className="jlu-cover-dynamic jlu-cover-tier";tier.textContent="TIER "+(f.Tier||"D");page.appendChild(tier);
  var edit=document.createElement("button");edit.type="button";edit.className="jlu-cover-dynamic jlu-cover-art-edit";edit.textContent=s.art?"Trocar arte":"Adicionar arte";edit.addEventListener("click",openArtPicker);page.appendChild(edit);
}
function collectLines(prefix){
  var f=activeSheet().fields,out=[];
  for(var i=1;i<=9;i++){var key=prefix+" "+i;if(prefix==="TRAIT"&&i===9)key="Trait 9";if(prefix==="KNOWLEDGE"&&i===9)key="Knowledge 9";if(prefix==="LIMITATION"&&i===9)key="Limitation 9";if(trim(f[key]))out.push(trim(f[key]));}
  return out.join(prefix==="LIMITATION"?"\n":", ");
}
function collectPowers(){var f=activeSheet().fields,out=[];["Powers Line 1","Powers Line 2"].concat(Array.from({length:29},function(_,i){return "Powers Line 3."+i;})).forEach(function(k){if(trim(f[k]))out.push(trim(f[k]));});return out.join(", ");}

function renderSheetList(){
  var select=el("jluSheetSelect");if(!select||!state)return;
  select.innerHTML=state.items.slice().sort(function(a,b){return (b.updatedAt||0)-(a.updatedAt||0);}).map(function(item){var hero=trim(item.fields&&item.fields["HERO NAME"]),title=trim(item.title)||hero||"Sem nome";var label=hero&&title!==hero?title+" · "+hero:title;return '<option value="'+escapeHtml(item.id)+'">'+escapeHtml(label)+'</option>';}).join("");
  select.value=activeId;
}
function selectSheet(id){if(!state.items.some(function(x){return x.id===id;}))return;activeId=id;localStorage.setItem(ACTIVE_KEY,id);recalc();renderSheetList();renderPage();renderBudget();renderMobileEditor();setStatus("Ficha carregada","saved");}
function createSheet(){var s=newSheet("Nova ficha");state.items.push(s);activeId=s.id;applyTierDefaults("D");recalc();persist(true);renderPage();renderBudget();renderMobileEditor();}
function duplicateSheet(){var src=activeSheet();if(!src)return;var copy=clone(src);copy.id=uid();copy.title=(src.title||trim(src.fields["HERO NAME"])||"Ficha")+" · cópia";copy.manualTitle=true;copy.createdAt=Date.now();copy.updatedAt=Date.now();state.items.push(copy);activeId=copy.id;recalc();persist(true);renderPage();renderBudget();renderMobileEditor();}
function renameSheet(){
  var s=activeSheet();if(!s)return;
  var next=prompt("Nome desta ficha:",s.title||trim(s.fields["HERO NAME"])||"Nova ficha");
  if(next===null)return;
  next=trim(next);if(!next)return;
  s.title=next;s.manualTitle=true;persist(true);renderSheetList();
}
function deleteSheet(){
  if(state.items.length<=1){if(!confirm("Limpar a ficha atual?"))return;var s=activeSheet();s.fields=defaults();s.art="";persist(true);renderPage();renderMobileEditor();return;}
  if(!confirm("Excluir esta ficha salva neste navegador?"))return;state.items=state.items.filter(function(x){return x.id!==activeId;});activeId=state.items[0].id;persist(true);renderPage();renderMobileEditor();
}
function exportSheet(){
  var s=activeSheet();if(!s)return;
  var blob=new Blob([JSON.stringify({type:"terra-omega-jlu-sheet",version:1,sheet:s},null,2)],{type:"application/json"});
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=(trim(s.fields["HERO NAME"])||"ficha-jlu").toLowerCase().replace(/[^a-z0-9]+/g,"-")+".json";a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
}
function importSheet(file){
  if(!file)return;var r=new FileReader();
  r.onload=function(){try{var obj=JSON.parse(r.result),s=obj.sheet||obj;if(!s||!s.fields)throw new Error("Arquivo inválido");s=clone(s);s.id=uid();s.createdAt=Date.now();s.updatedAt=Date.now();var d=defaults();Object.keys(s.fields||{}).forEach(function(k){d[k]=String(s.fields[k]??"");});s.fields=d;s.art=s.art||"";state.items.push(s);activeId=s.id;recalc();persist(true);renderPage();renderMobileEditor();}catch(e){alert("Não foi possível importar esta ficha.");}};r.readAsText(file);
}
function openArtPicker(){var input=el("jluSheetArtInput");if(input){input.value="";input.click();}}
function loadArt(file){
  if(!file||!/^image\//.test(file.type))return;
  var fr=new FileReader();fr.onload=function(){var img=new Image();img.onload=function(){var max=1000,scale=Math.min(1,max/Math.max(img.width,img.height)),w=Math.round(img.width*scale),h=Math.round(img.height*scale);var c=document.createElement("canvas");c.width=w;c.height=h;var ctx=c.getContext("2d");ctx.drawImage(img,0,0,w,h);activeSheet().art=c.toDataURL("image/webp",.84);persist(true);renderCover();renderMobileEditor();};img.src=fr.result;};fr.readAsDataURL(file);
}

function pageName(n){return n===1?"Capa":n===2?"Ficha":n===3?"Poderes":String(n);}
function updatePageButtons(){document.querySelectorAll("[data-jlu-page]").forEach(function(b){b.classList.toggle("active",Number(b.dataset.jluPage)===currentPage);});var l=el("jluSheetPageLabel");if(l)l.textContent=pageName(currentPage);}
function setPage(n){currentPage=Math.max(1,Math.min(3,Number(n)||2));renderPage();}
function applyZoom(){
  var host=el("jluSheetPageHost"),page=host&&host.querySelector(".jlu-sheet-page");if(!host||!page)return;
  var available=Math.max(280,host.clientWidth-24);
  var mobile=window.matchMedia&&window.matchMedia("(max-width:760px)").matches;
  var base=mobile?Math.max(720,available):Math.min(900,available);
  page.style.width=Math.round(base*zoom)+"px";
  var z=el("jluSheetZoomLabel");if(z)z.textContent=Math.round(zoom*100)+"%";
}
function setZoom(v){zoom=Math.max(.75,Math.min(2,Number(v)||1));applyZoom();}

function labelFor(name){
  var attrMap={1:"Potência",2:"Precisão",3:"Agilidade",4:"Resistência",5:"Mente",6:"Espírito"},m;
  if(name==="HERO NAME")return"Nome do herói";
  if(name==="SECRET IDENTITY")return"Identidade secreta";
  if(name==="PAX TOTAL")return"PAX total";
  if(name==="PAX AVAILABLE")return"PAX disponível";
  if(name==="Resolve Base")return"Determinação base";
  if(name==="Resolve Spirit")return"Espírito + Resistência";
  if(name==="Resolve Mod")return"Mod. de Determinação";
  if(name==="Resolve Total")return"Determinação total";
  if(name==="Resolve Pool")return"Determinação atual";
  if(name==="Damage Reduction")return"Redução de dano";
  if(name==="Damage Dice")return"Dado de dano";
  if(name==="Damage Stat")return"Atributo do dano";
  if(name==="Damage Mod")return"Mod. de dano";
  if(name==="Damage Total")return"Dano total";
  if(name==="Tier")return"Tier";
  if(name==="Origin")return"Origem";
  if(name==="Archetype")return"Arquétipo";
  if(name==="Archetype Pick")return"Escolhas do Arquétipo";
  if((m=name.match(/^Attribute (Base|Modifier|Total) ([1-6])$/)))return attrMap[m[2]]+" · "+({Base:"base",Modifier:"mod.",Total:"total"}[m[1]]);
  if((m=name.match(/^(Attack|Defense|Block|Dodge) (Base|Mod|Total)$/)))return ({Attack:"Ataque",Defense:"Defesa",Block:"Bloqueio",Dodge:"Esquiva"}[m[1]])+" · "+({Base:"base",Mod:"mod.",Total:"total"}[m[2]]);
  if(name==="Accuracy Mod")return"Precisão";
  if(name==="Resistance Mod")return"Resistência";
  if(name==="Agility Mod")return"Agilidade";
  if(/^Origin Line/.test(name))return"Linha de Origem "+name.split(" ").pop();
  if(/^Archetype Line/.test(name))return"Linha de Arquétipo "+name.split(" ").pop();
  if(/^LIMITATION /.test(name)||name==="Limitation 9")return"Limitação "+(name.match(/\d+/)||["9"])[0];
  if(/^TRAIT /.test(name)||name==="Trait 9")return"Traço "+(name.match(/\d+/)||["9"])[0];
  if(/^TRAIT COST/.test(name))return"Custo do traço "+name.split(" ").pop();
  if(/^KNOWLEDGE /.test(name)||name==="Knowledge 9")return"Perícia "+(name.match(/\d+/)||["9"])[0];
  if(/^KNOWLEDGE COST/.test(name))return"Custo da perícia "+name.split(" ").pop();
  if(/^Powers Line/.test(name))return"Poder";
  if(/^Powers PAX/.test(name))return"PAX gasto";
  if(/^Tactics/.test(name))return name.replace("Tactics","Táticas");
  if(/^Inspire/.test(name))return name.replace("Inspire","Inspirar");
  if(name==="Tired")return"Cansado";
  if(name==="Wounded")return"Ferido";
  if(name==="Defeated")return"Derrotado";
  return name;
}
function mobileGroups(){
  return [
    ["Dados",["HERO NAME","SECRET IDENTITY","Tier","PAX TOTAL","PAX AVAILABLE","Origin","Origin Line 1","Origin Line 2","Origin Line 3","Origin Line 4","Archetype","Archetype Pick","Archetype Line 2","Archetype Line 3","Archetype Line 4","Archetype Line 5"]],
    ["Atributos",Array.from({length:6},function(_,i){var n=i+1;return["Attribute Base "+n,"Attribute Modifier "+n,"Attribute Total "+n];}).flat()],
    ["Determinação e condições",["Resolve Base","Resolve Spirit","Resolve Mod","Resolve Total","Resolve Pool","Tired","Wounded","Defeated"]],
    ["Combate",["Attack Base","Accuracy Mod","Attack Mod","Attack Total","Defense Base","Defense Mod","Defense Total","Block Base","Resistance Mod","Block Mod","Block Total","Dodge Base","Agility Mod","Dodge Mod","Dodge Total","Damage Reduction","Damage Dice","Damage Stat","Damage Mod","Damage Total"]],
    ["Táticas e Inspirar",["Tactics Roll","Tactics Field 1","Tactics Field 2","Tactics Field 3","Tactics Field 4","Tactics Field 5","Inspire Roll","Inspire Field 1","Inspire Field 2"]],
    ["Limitações",["LIMITATION 1","LIMITATION 2","LIMITATION 3","LIMITATION 4","LIMITATION 5","LIMITATION 6","LIMITATION 7","LIMITATION 8","Limitation 9"]],
    ["Traços",["TRAIT 1","TRAIT COST 1","TRAIT 2","TRAIT COST 2","TRAIT 3","TRAIT COST 3","TRAIT 4","TRAIT COST 4","TRAIT 5","TRAIT COST 5","TRAIT 6","TRAIT COST 6","TRAIT 7","TRAIT COST 7","TRAIT 8","TRAIT COST 8","Trait 9","TRAIT COST 9"]],
    ["Perícias",["KNOWLEDGE 1","KNOWLEDGE COST 1","KNOWLEDGE 2","KNOWLEDGE COST 2","KNOWLEDGE 3","KNOWLEDGE COST 3","KNOWLEDGE 4","KNOWLEDGE COST 4","KNOWLEDGE 5","KNOWLEDGE COST 5","KNOWLEDGE 6","KNOWLEDGE COST 6","KNOWLEDGE 7","KNOWLEDGE COST 7","KNOWLEDGE 8","KNOWLEDGE COST 8","Knowledge 9","KNOWLEDGE COST 9"]],
    ["Poderes",["Powers Line 1","Powers PAX 1","Powers Line 2","Powers PAX 2"].concat(Array.from({length:29},function(_,i){return["Powers Line 3."+i,"Powers PAX 3."+i];}).flat())]
  ];
}
function mobileControl(name){
  var spec=fieldSpec(name);if(!spec)return"";
  var val=get(name),disabled=spec.readonly||CALCULATED.has(name);
  if(spec.type==="button"){
    var opts=spec.widgets.map(function(w){return w.option;}).filter(Boolean);
    if(opts.length===1&&opts[0]==="Yes")return '<label class="jlu-mobile-check"><input type="checkbox" data-jlu-mobile="'+escapeHtml(name)+'" '+(val==="Yes"?"checked":"")+'> '+escapeHtml(labelFor(name))+'</label>';
    var displayOpts=opts.slice();if(name==="Damage Stat")displayOpts.unshift("Off");if(name==="Damage Dice"&&!val)displayOpts.unshift("");
    return '<label><span>'+escapeHtml(labelFor(name))+'</span><select data-jlu-mobile="'+escapeHtml(name)+'">'+displayOpts.map(function(o){var label=name==="Tier"?o:(name==="Damage Stat"?(o==="Off"?"Nenhum":ATTR_LABELS[Number(o)-1]||o):(name==="Damage Dice"&&o===""?"Padrão (d6)":o));return'<option value="'+escapeHtml(o)+'" '+(val===o?"selected":"")+'>'+escapeHtml(label)+'</option>';}).join("")+'</select></label>';
  }
  return '<label><span>'+escapeHtml(labelFor(name))+'</span><input type="text" data-jlu-mobile="'+escapeHtml(name)+'" value="'+escapeHtml(val)+'" '+(disabled?"readonly":"")+'></label>';
}
function renderMobileEditor(){
  var host=el("jluSheetMobileFields");if(!host||!schema)return;
  host.innerHTML=mobileGroups().map(function(group){return '<details class="jlu-mobile-group" '+(group[0]==="Dados"?"open":"")+'><summary>'+escapeHtml(group[0])+'</summary><div class="jlu-mobile-grid">'+group[1].map(mobileControl).join("")+'</div></details>';}).join("");
  host.querySelectorAll("[data-jlu-mobile]").forEach(function(ctrl){
    var name=ctrl.getAttribute("data-jlu-mobile");
    ["input","change"].forEach(function(evt){ctrl.addEventListener(evt,function(){var v=ctrl.type==="checkbox"?(ctrl.checked?"Yes":"Off"):ctrl.value;if(!CALCULATED.has(name))set(name,v);});});
  });
}
function renderMobileEditorValues(){var host=el("jluSheetMobileFields");if(!host)return;host.querySelectorAll("[data-jlu-mobile]").forEach(function(ctrl){var name=ctrl.getAttribute("data-jlu-mobile"),val=get(name);if(ctrl.type==="checkbox")ctrl.checked=val==="Yes";else if(document.activeElement!==ctrl)ctrl.value=val;});}
function highlightPanelField(name){var panel=el("jluSheetMobileEditor");if(!panel)return;var ctrl=panel.querySelector('[data-jlu-mobile="'+CSS.escape(name)+'"]');if(!ctrl)return;var details=ctrl.closest("details");if(details)details.open=true;}

function bind(){
  if(mounted)return;mounted=true;
  el("jluSheetSelect")?.addEventListener("change",function(){selectSheet(this.value);});
  el("jluSheetNewBtn")?.addEventListener("click",createSheet);
  el("jluSheetDuplicateBtn")?.addEventListener("click",duplicateSheet);
  el("jluSheetRenameBtn")?.addEventListener("click",renameSheet);
  el("jluSheetDeleteBtn")?.addEventListener("click",deleteSheet);
  el("jluSheetExportBtn")?.addEventListener("click",exportSheet);
  el("jluSheetImportBtn")?.addEventListener("click",function(){var i=el("jluSheetImportInput");i.value="";i.click();});
  el("jluSheetImportInput")?.addEventListener("change",function(){importSheet(this.files&&this.files[0]);});
  el("jluSheetArtInput")?.addEventListener("change",function(){loadArt(this.files&&this.files[0]);});
  document.querySelectorAll("[data-jlu-page]").forEach(function(b){b.addEventListener("click",function(){setPage(Number(b.dataset.jluPage));});});
  el("jluSheetPrevPage")?.addEventListener("click",function(){setPage(currentPage-1);});
  el("jluSheetNextPage")?.addEventListener("click",function(){setPage(currentPage+1);});
  el("jluSheetZoomOut")?.addEventListener("click",function(){setZoom(zoom-.15);});
  el("jluSheetZoomIn")?.addEventListener("click",function(){setZoom(zoom+.15);});
  el("jluSheetZoomFit")?.addEventListener("click",function(){setZoom(1);});
  el("jluSheetMobileEditBtn")?.addEventListener("click",function(){el("jluSheetMobileEditor")?.classList.add("open");document.body.classList.add("jlu-sheet-panel-open");});
  el("jluSheetMobileClose")?.addEventListener("click",function(){el("jluSheetMobileEditor")?.classList.remove("open");document.body.classList.remove("jlu-sheet-panel-open");});
  el("jluSheetPrintBtn")?.addEventListener("click",function(){window.print();});
  window.addEventListener("resize",applyZoom);
}
async function mount(){
  bind();
  if(!schema){
    var res=await fetch("data/jlu-sheet-schema.json?v="+encodeURIComponent(VERSION),{cache:"force-cache"});
    if(!res.ok)throw new Error("Falha ao carregar o mapa da ficha JLU.");
    schema=decodeSchema(await res.json());loadState();recalc();
  }
  renderSheetList();renderPage();renderBudget();renderMobileEditor();setStatus("Salvo neste navegador","saved");
}
window.TerraOmegaApp.jluSheet={mount:mount,version:VERSION};
})();
