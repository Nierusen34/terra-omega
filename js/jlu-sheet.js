
(function(){
"use strict";

window.TerraOmegaApp=window.TerraOmegaApp||{};
var STORAGE_KEY="terraOmega_jlu_sheets_v1";
var ACTIVE_KEY="terraOmega_jlu_active_v1";
var VERSION="20261219-sheet-diagnostics";
var schema=null,state=null,activeId="",mounted=false,saveTimer=null,currentPage=2,zoom=1;
let editorMode=false,publicSheetLoaded=false,roleChanging=false;
function editorAllowed(){return editorMode&&!roleChanging&&!!window.TerraOmegaApp.backend?.isAuthenticated();}
function sheetAvailable(){return !roleChanging&&(editorMode||publicSheetLoaded);}
function updateSheetRole(){
 const shell=document.querySelector(".jlu-sheet-shell");if(!shell)return;
 shell.dataset.jluRole=editorMode?"editor":"public";shell.dataset.jluLoaded=String(sheetAvailable());
 for(const node of document.querySelectorAll("[data-jlu-editor-only]"))node.hidden=!editorMode;
 for(const id of ["jluSheetImportInput","jluSheetArtInput"])if(el(id))el(id).hidden=true;
 const pdf=el("jluSheetPrintBtn");if(pdf)pdf.disabled=!sheetAvailable();
 const info=el("jluPublicIntro");if(info)info.hidden=editorMode||publicSheetLoaded;
 const label=el("jluOfficialName");if(label){label.hidden=editorMode||!publicSheetLoaded;label.textContent=publicSheetLoaded?(get("HERO NAME")||activeSheet()?.title||"Ficha publicada"):"";}
}
function handleSheetAuthChange(){
 if(!mounted||roleChanging||editorMode===!!window.TerraOmegaApp.backend?.isAuthenticated())return;
 if(editorMode&&saveTimer)persist(true);
 roleChanging=true;clearTimeout(saveTimer);clearTimeout(coverRefreshTimer);
 document.querySelector(".jlu-sheet-shell")?.setAttribute("hidden","");
 document.querySelectorAll("#jluSheetMobileEditor,dialog.jlu-reference-dialog").forEach(node=>{if(node.open)node.close();node.hidden=true;node.replaceChildren();});
 document.body.classList.remove("jlu-sheet-panel-open");
 el("jluSheetPageHost")?.replaceChildren();el("jluSheetSelect")?.replaceChildren();
 window.location.reload();
}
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
let sheetDbPromise=null,storageQueue=Promise.resolve(),storageSequence=0;
function sheetDatabase(){
  if(!sheetDbPromise)sheetDbPromise=new Promise((resolve,reject)=>{
    if(!window.indexedDB){reject(Error("IndexedDB indisponível"));return;}
    const r=indexedDB.open("terraOmegaJlu",1);
    r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains("snapshots"))r.result.createObjectStore("snapshots");};
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Armazenamento bloqueado"));
  });
  return sheetDbPromise;
}
async function readSnapshot(key){
  const db=await sheetDatabase();return new Promise((resolve,reject)=>{const r=db.transaction("snapshots","readonly").objectStore("snapshots").get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
function validSnapshot(s){return !!s&&Array.isArray(s.state?.items)&&s.state.items.length>0&&s.state.items.every(x=>x?.id&&x.fields);}
function stateTimestamp(s){return Number(s?.savedAt)||Math.max(0,...(s?.items||[]).map(x=>Number(x.updatedAt)||0));}
async function restoreIndexedState(){
  try{
    const saved=await readSnapshot("current");
    if(validSnapshot(saved)&&stateTimestamp(saved.state)>=stateTimestamp(state)){state=saved.state;activeId=state.items.some(x=>x.id===saved.activeId)?saved.activeId:state.items[0].id;}
    else if(!validSnapshot(saved)||stateTimestamp(state)>stateTimestamp(saved.state))await writeSnapshot({state:clone(state),activeId});
  }catch(e){console.warn("JLU: armazenamento local de compatibilidade",e);}
}
async function writeSnapshot(snapshot){
  const db=await sheetDatabase();return new Promise((resolve,reject)=>{
    const tx=db.transaction("snapshots","readwrite"),store=tx.objectStore("snapshots"),r=store.get("current");
    r.onsuccess=()=>{if(validSnapshot(r.result))store.put(r.result,"previous");store.put(snapshot,"current");};
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error("Gravação interrompida"));
  });
}
function loadState(){
  try{
    var raw=localStorage.getItem(STORAGE_KEY);
    var parsed=raw?JSON.parse(raw):null;
    if(!parsed||!Array.isArray(parsed.items))parsed={version:1,items:[]};
    state=parsed;
  }catch(e){state={version:1,items:[]};}
  if(!state.items.length){state.items.push(newSheet("Nova ficha"));state.items[0].updatedAt=0;}
  try{activeId=localStorage.getItem(ACTIVE_KEY)||state.items[0].id;}catch(e){activeId=state.items[0].id;}
  if(!state.items.some(function(x){return x.id===activeId;}))activeId=state.items[0].id;
}
function activeSheet(){return state.items.find(function(x){return x.id===activeId;})||state.items[0];}
function persist(immediate){
  if(!editorMode||roleChanging)return;
  var run=function(){
    saveTimer=null;
    var sheet=activeSheet();
    if(sheet){
      sheet.updatedAt=Date.now();
      var hero=trim(sheet.fields["HERO NAME"]);
      if(!sheet.manualTitle&&hero)sheet.title=hero;
      if(!trim(sheet.title))sheet.title=hero||"Nova ficha";
    }
    state.savedAt=Date.now();const seq=++storageSequence,snapshot={state:clone(state),activeId};let fallback=false;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));localStorage.setItem(ACTIVE_KEY,activeId);fallback=true;}catch(e){}
    setStatus(fallback?"Salvo neste navegador":"Salvando no armazenamento local…",fallback?"saved":"working");
    storageQueue=storageQueue.catch(()=>{}).then(()=>writeSnapshot(snapshot)).then(()=>{if(seq===storageSequence)setStatus("Salvo neste navegador (IndexedDB)","saved");}).catch(e=>{if(seq===storageSequence)setStatus(fallback?"Salvo localmente · backup recomendado":"Não foi possível salvar · exporte um backup",fallback?"saved":"error");});
    renderSheetList();
  };
  clearTimeout(saveTimer);saveTimer=null;
  if(immediate)run(); else {setStatus("Salvando…","working");saveTimer=setTimeout(run,260);}
}
function setStatus(text,kind){var n=el("jluSheetStatus");if(!n)return;n.textContent=text||"";n.setAttribute("data-state",kind||"idle");}

function fieldSpec(name){return (schema.fields||[]).find(function(f){return f.name===name;})||null;}
function get(name){var s=activeSheet();return s&&s.fields?String(s.fields[name]??""):"";}
var TIER_RULES={
  E:{pax:20,resolve:9,defense:12,attack:0,die:"D6",attributeMax:null,powerMax:null},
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
  s.fields["PAX TOTAL"]=String(preset.pax+(s.evolution||[]).reduce((sum,e)=>sum+Math.max(0,Math.floor(num(e.pax))),0));
  s.fields["Resolve Base"]=String(preset.resolve+Math.max(0,Math.floor(num(s.purchasedResolve))));
  s.fields["Damage Dice"]=preset.die;
}
function set(name,value,options){
  if(!editorAllowed())return;
  var s=activeSheet();if(!s)return;
  const next=value==null?"":String(value);
  if(name==="Tier"&&!Object.hasOwn(TIER_RULES,next))return;
  const changed=s.fields[name]!==next;
  if(!changed)return;
  const costKey=referenceCostField(name);
  if(changed&&costKey&&s.kitCredit?.field===name&&refMatch(next,"Poder")?.name!==s.kitCredit.name)delete s.kitCredit;
  if(changed&&name==="Origin"&&s.kitCredit){delete s.kitCredit;}
  if(changed&&name==="Origin"&&s.originGrants){s.originGrantReview=true;}
  if(changed&&costKey&&Object.hasOwn(s.autoCosts||{},costKey)&&s.autoCosts[costKey]===s.fields[costKey]){
    // Um Grau diferente do mesmo Poder deve recalcular sem perder a origem da automação.
    const samePower=refKind(name)==="Poder"&&refMatch(s.fields[name],"Poder")&&refMatch(s.fields[name],"Poder")===refMatch(next,"Poder");
    if(!samePower){s.fields[costKey]="";delete s.autoCosts[costKey];}
  }
  if(changed&&/^(TRAIT COST |KNOWLEDGE COST |Powers PAX )/.test(name)&&s.autoCosts)delete s.autoCosts[name];
  s.fields[name]=next;
  if(name==="Tier"&&changed){
    if(next==="S"&&!validTierSHistory(s.tierSPreSteps)&&Array.from({length:6},(_,i)=>num(s.fields["Attribute Base "+(i+1)])).every(v=>v===0))s.tierSPreSteps=[0,0,0,0,0,0];
    applyTierDefaults(next);
  }
  recalc();
  renderCover();renderBudget();renderMobileEditorValues();updateReferenceHint();persist(options&&options.immediate);
}
function permanentBonuses(fields){
 const r={power:0,resistance:0,defense:0,rd:0,initiative:0,cronalInitiative:0,agilityAdvisory:0,speedConflict:false,notes:[]},grades={};
 for(const [key,value] of Object.entries(fields)){
  if(!/^Powers Line (?:1|2|3\.\d+)$/.test(key))continue;
  const name=refNorm(value),g=refGrade(value);
  if(!g)continue;
  for(const p of ["superforca","resistencia aprimorada","velocidade sobre humana","forca de aceleracao","manipulacao cronal"])if(name.startsWith(p+" "))grades[p]=Math.max(grades[p]||0,g);
 }
 const a=grades.superforca||0,b=grades["resistencia aprimorada"]||0,c=grades["velocidade sobre humana"]||0;
 if(a){r.power=2*a;r.notes.push("Superforça G"+a+": Potência +"+2*a+" (p. 128)");}
 if(b){r.resistance=2*b;r.defense=b;r.rd=b;r.notes.push("Resistência Aprimorada G"+b+": Resistência +"+2*b+" (interpretação atual em revisão), Defesa e RD +"+b+" (p. 129)");}
 const speed=grades["forca de aceleracao"]||0;
 const cronal=grades["manipulacao cronal"]||0;
 if(cronal){r.cronalInitiative=cronal;r.notes.push("Percepção Acelerada G"+cronal+": Iniciativa +"+cronal+" e Defesa +"+cronal+" (p. 126); confira Defesa manual.");}
 if(c){r.initiative=5;r.notes.push("Velocidade Sobre-Humana: Iniciativa +5 (p. 130)");}
 if(speed){r.agilityAdvisory=3*speed;r.notes.push("Força de Aceleração G"+speed+": Agilidade +"+3*speed+" (p. 103); confira o modificador manual.");}
 r.speedConflict=!!(speed&&c);
 if(r.speedConflict)r.notes.push("Poderes incompatíveis: Força de Aceleração e Velocidade Sobre-Humana (p. 130).");
 return r;
}
// Livro pp. 49, 51, 167 e representação da Potência na Ficha Rápida.
function exoForceReview(sheet){
  const f=sheet.fields,base=num(f["Attribute Base 1"]);
  const entries=Object.entries(f).filter(([k,v])=>/^Powers Line (?:1|2|3\.\d+)$/.test(k)&&/^(?:exoesqueleto|exo skeleton|exoskeleton)(?: |$)/.test(refNorm(v)));
  const grade=entries.length===1?refGrade(entries[0][1]):null;
  const expected=grade?10+3*(grade-1):null;
  const special=[10,13,16,19,22].includes(base);
  const exempt=sheet.exoForce===true&&expected!==null&&base===expected;
  let warning="";
  if(sheet.exoForce===true&&!entries.length)warning="Sistemas de Força: nenhum Exoesqueleto identificado. Não há isenção automática de PAX.";
  else if(sheet.exoForce===true&&expected===null)warning="Sistemas de Força: registre um único Exoesqueleto com Grau explícito (p. 167). Isenção de PAX pendente.";
  else if(sheet.exoForce===true&&!exempt)warning="Sistemas de Força (p. 167): a Potência definida pelo Exoesqueleto G"+grade+" é "+expected+". Se usar o valor no campo Base, confira a correspondência para aplicar a isenção de PAX; demais representações exigem revisão.";
  else if(entries.length&&sheet.exoForce===undefined&&special)warning="Confirme se o Exoesqueleto possui a melhoria Sistemas de Força (p. 167). A isenção de PAX só será aplicada após confirmação explícita.";
  return {exempt,warning};
}
function creationReview(f,tier){
  const warnings=[],limit={D:2,C:2,B:3,A:3,S:4}[tier];
  if(limit!==undefined){
    if(!Object.keys(f).some(k=>/^LIMITATION \d+$/i.test(k)&&trim(f[k])))warnings.push("Todo Herói precisa de uma Limitação definida com o Editor (p. 49).");
    if(trim(f.Archetype)){
      const picks=[2,3,4,5].map(i=>trim(f["Archetype Line "+i])).filter(Boolean);
      if(picks.length!==limit)warnings.push("Arquétipo: "+picks.length+" de "+limit+" habilidades registradas no Tier "+tier+" (p. 60). Revise as escolhas.");
      if(new Set(picks.map(refNorm)).size!==picks.length)warnings.push("Arquétipo: habilidades repetidas; revise as escolhas (p. 60).");
    }
  }
  return warnings;
}
function recalc(){
  var s=activeSheet();if(!s)return;
  var f=s.fields,tier=trim(f.Tier).toUpperCase();
  if(!Object.hasOwn(TIER_RULES,tier))tier="D";
  f.Tier=tier;
  var tierRule=TIER_RULES[tier]||TIER_RULES.D;
  var tierAtk={E:0,D:1,C:2,B:3,A:4,S:5},tierDef={E:12,D:15,C:18,B:21,A:25,S:30},archPick={E:0,D:2,C:2,B:3,A:3,S:4};
  var i;
  const bonuses=permanentBonuses(f), auto=s.permanentAuto===true;
 for(i=1;i<=6;i++)f["Attribute Total "+i]=String(num(f["Attribute Base "+i])+num(f["Attribute Modifier "+i])+(auto?(i===1?bonuses.power:i===4?bonuses.resistance:0):0));
  f["Resolve Spirit"]=String(num(f["Attribute Total 6"])+num(f["Attribute Total 4"]));
  f["Resolve Total"]=String(num(f["Resolve Base"])+num(f["Resolve Spirit"])+num(f["Resolve Mod"]));
  f["Attack Base"]=String(tierAtk[tier]??tierRule.attack);
  f["Accuracy Mod"]=String(num(f["Attribute Total 2"]));
  f["Attack Total"]=String(num(f["Attack Base"])+num(f["Accuracy Mod"])+num(f["Attack Mod"]));
  f["Defense Base"]=String(tierDef[tier]??tierRule.defense);
  f["Defense Total"]=String(num(f["Defense Base"])+num(f["Defense Mod"])+(auto?bonuses.defense:0));
  f["Block Base"]=String(num(f["Defense Total"]));
  f["Resistance Mod"]=String(num(f["Attribute Total 4"]));
  f["Block Total"]=String(num(f["Block Base"])+num(f["Resistance Mod"])+num(f["Block Mod"]));
  f["Dodge Base"]=String(num(f["Defense Total"]));
  f["Agility Mod"]=String(num(f["Attribute Total 3"]));
  f["Dodge Total"]=String(num(f["Dodge Base"])+num(f["Agility Mod"])+num(f["Dodge Mod"]));
  f["Archetype Pick"]="ESCOLHA "+(archPick[tier]??2);
  var mind=num(f["Attribute Total 5"]),spirit=num(f["Attribute Total 6"]);var signedRoll=v=>v>=0?"+"+v:String(v);
  f["Tactics Roll"]="ROLE "+signedRoll(mind)+" P/ DAR A UM ALVO";
  f["Tactics Field 1"]=signedRoll(mind)+" NA PRÓXIMA ESQUIVA";
  f["Tactics Field 2"]=signedRoll(Math.floor(mind/2))+" NA INICIATIVA";
  var cap=(tierAtk[tier]??tierRule.attack)+3;
  f["Tactics Field 3"]=signedRoll(Math.min(mind,cap))+" NO PRÓXIMO ATAQUE";
  f["Tactics Field 4"]=signedRoll(Math.floor(mind/2))+" NA REDUÇÃO DE DANO";
  f["Tactics Field 5"]=signedRoll(Math.floor(mind/2))+" NO PRÓXIMO BLOQUEIO";
  f["Inspire Roll"]="ROLE "+signedRoll(spirit)+" P/ DAR A UM ALVO";
  f["Inspire Field 1"]=signedRoll(spirit)+" NO PRÓX. ATQ, BLOQ. OU ESQ.";
  f["Inspire Field 2"]="ATÉ "+signedRoll(spirit)+" DE DETERMINAÇÃO POR CENA";
  if(!["D6","D8","D12"].includes(f["Damage Dice"]))f["Damage Dice"]=tierRule.die;
  var die={D6:"1d6",D8:"1d8",D12:"1d12"}[f["Damage Dice"]];
  var stat=String(f["Damage Stat"]||"Off");
  var bonus=/^[1-6]$/.test(stat)?num(f["Attribute Total "+stat]):0;
  bonus+=num(f["Damage Mod"]);
  f["Damage Total"]=die+(bonus>0?" + "+bonus:(bonus<0?" - "+(-bonus):""));
  const exoReview=exoForceReview(s);
  var spent=Math.max(0,Math.floor(num(s.purchasedResolve)))*2;
  for(i=1;i<=6;i++){
    var base=num(f["Attribute Base "+i]);
    if(i===1&&exoReview.exempt)continue;
    spent+=attributePurchaseCost(base,tier,validTierSHistory(s.tierSPreSteps)?s.tierSPreSteps[i-1]:null);
  }
  [["TRAIT ","TRAIT COST "],["KNOWLEDGE ","KNOWLEDGE COST "]].forEach(function(pair){
    for(var x=1;x<=9;x++){
      var name=pair[0]+x;
      var nameAlt=(pair[0]==="TRAIT "&&x===9)?"Trait 9":((pair[0]==="KNOWLEDGE "&&x===9)?"Knowledge 9":name);
      var val=trim(f[nameAlt]),costName=pair[1]+x;
      if(!val){f[costName]="";if(s.autoCosts)delete s.autoCosts[costName];continue;}
      var cost=trim(f[costName]);
      if(referenceData){
        const entry=refMatch(val,pair[0]==="TRAIT "?"Traço":"Conhecimento");
        const standard=nonPowerPurchaseCost(s,nameAlt,entry,refMatch(f.Origin,"Origem"));
        const auto=Object.hasOwn(s.autoCosts||{},costName)&&String(s.autoCosts[costName])===cost;
        if(standard!=null&&(!cost||auto)){cost=String(standard);f[costName]=cost;(s.autoCosts??={})[costName]=cost;}
      }
      if(!/^(free|gratis|grátis)$/i.test(cost)){var cn=Number(cost);spent+=Number.isFinite(cn)?Math.max(0,cn):0;}
    }
  });
  for(const spec of schema.fields){
    if(refKind(spec.name)!=="Poder")continue;
    const key=referenceCostField(spec.name);if(!fieldSpec(key))continue;
    const value=trim(f[spec.name]);
    if(!value){f[key]="";if(s.autoCosts)delete s.autoCosts[key];continue;}
    const entry=referenceData?refMatch(value,"Poder"):null;
    const expected=entry?powerStandardCost(s,spec.name,entry,refMatch(f.Origin,"Origem")):null;
    const auto=Object.hasOwn(s.autoCosts||{},key)&&String(s.autoCosts[key])===String(f[key]);
    if(expected!=null&&(!trim(f[key])||auto)){f[key]=String(expected);(s.autoCosts??={})[key]=f[key];}
    else if(expected==null&&auto&&!powerPurchaseReview(s,entry,refMatch(f.Origin,"Origem"))){f[key]="";delete s.autoCosts[key];}
    spent+=Math.max(0,num(f[key]));
  }
  f["PAX AVAILABLE"]=String(num(f["PAX TOTAL"])-spent);
  s._spentPax=spent;
  s._validation=validateSheet(f,tier,spent);
  if(exoReview.warning)s._validation.push(exoReview.warning);
  if(num(s.purchasedResolve)>0&&num(f["Resolve Base"])<(tierRule.resolve+num(s.purchasedResolve)))s._validation.push("A Determinação base está abaixo da base do Tier mais os pontos comprados; confira o ajuste manual.");
}
// Livro p. 50: compras realizadas no Tier S custam 10 PAX por +3.
function validTierSHistory(value){return Array.isArray(value)&&value.length===6&&value.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=6);}
function attributePurchaseCost(base,tier,priorSteps){
  const steps=Math.max(0,Math.floor(Number(base)/3)||0);
  if(tier!=="S")return steps*5;
  // Compatibilidade: conservar a estimativa antiga até o Editor confirmar o histórico.
  // Não interpretar o limite +21 como regra oficial de custo.
  if(priorSteps==null)return Math.min(steps,7)*5+Math.max(0,steps-7)*10;
  return steps*10-Math.min(steps,priorSteps)*5;
}
function validateSheet(f,tier,spent){
  var warnings=creationReview(f,tier);
 const sheet=activeSheet(),bonus=permanentBonuses(f),exoReview=exoForceReview(sheet);
 for(const [k,v] of Object.entries(f)){
  if(!/^(Attribute (Base|Modifier) \d|Resolve (Base|Mod|Pool)|Attack Mod|Defense Mod|Block Mod|Dodge Mod|Damage Mod|Damage Reduction|PAX TOTAL)$/.test(k))continue;
  if(trim(v)&&!/^[-+]?\d+$/.test(trim(v)))warnings.push("Valor numérico inválido em "+labelFor(k)+": "+v+". Corrija; o total pode estar incorreto.");
 }
 if(bonus.speedConflict)warnings.push("Força de Aceleração e Velocidade Sobre-Humana não podem coexistir (p. 130).");
 if(bonus.agilityAdvisory)warnings.push("Força de Aceleração: confira se o modificador de Agilidade inclui +"+bonus.agilityAdvisory+" (p. 103); não aplicado automaticamente.");
 if(bonus.notes.length&&!sheet.permanentAuto)warnings.push("Bônus passivos reconhecidos: "+bonus.notes.join("; ")+". Confira os modificadores manuais ou ative a automação na Revisão da ficha.");
 if(sheet.permanentAuto&&((bonus.power&&num(f["Attribute Modifier 1"]))||(bonus.resistance&&num(f["Attribute Modifier 4"]))||(bonus.defense&&num(f["Defense Mod"]))))warnings.push("Automação passiva ativa: confira se os modificadores manuais não repetem os bônus de poderes.");
 if(f["Damage Dice"]!==TIER_RULES[tier].die)warnings.push("Dado de dano diferente do padrão do Tier; confirme se há benefício ou ajuste intencional.");
 var rule=TIER_RULES[tier];
 if(tier==="S"&&!validTierSHistory(sheet.tierSPreSteps))warnings.push("Tier S: orçamento provisório, cálculo anterior preservado. Na Revisão da ficha, confirme os incrementos +3 comprados antes do Tier S (p. 50: novas compras custam 10 PAX). Para criação direta no S, confirme zero nos seis atributos.");
 if(tier==="S"&&validTierSHistory(sheet.tierSPreSteps)&&sheet.tierSPreSteps.some((n,i)=>n>Math.max(0,Math.floor(num(f["Attribute Base "+(i+1)])/3))))warnings.push("Tier S: um atributo está abaixo do histórico confirmado; revise as compras anteriores.");
  if(tier==="E"){warnings.push("Tier E: humano comum ou ameaça básica (p. 37). Os valores base vêm da Ficha Rápida; a criação padrão de Heróis começa no Tier D (p. 49–50).");if(num(f["PAX TOTAL"])===40&&num(f["Resolve Base"])===12+Math.max(0,Math.floor(num(activeSheet().purchasedResolve))))warnings.push("Possível configuração antiga de Tier E com valores de D. Use Restaurar bases do Tier se não forem ajustes intencionais.");}
  for(var i=1;i<=6;i++){
    var base=num(f["Attribute Base "+i]);
    if(base<0)warnings.push(ATTR_LABELS[i-1]+": valor base negativo; confira a compra direta.");
    if(base%3!==0&&!(i===1&&exoReview.exempt))warnings.push(ATTR_LABELS[i-1]+": compras diretas de Atributo devem progredir em múltiplos de +3.");
    if(rule&&rule.attributeMax!=null&&tier!=="S"&&base>rule.attributeMax&&!(i===1&&exoReview.exempt))warnings.push(ATTR_LABELS[i-1]+": "+signed(base)+" ultrapassa o limite de compra direta do Tier "+tier+" ("+signed(rule.attributeMax)+").");
  }
  Object.keys(f).filter(k=>/^(Powers PAX |TRAIT COST |KNOWLEDGE COST )/.test(k)).forEach(k=>{const v=trim(f[k]);if(v&&!/^(free|gratis|grátis)$/i.test(v)&&(!Number.isSafeInteger(Number(v))||Number(v)<0))warnings.push("Custo inválido em "+labelFor(k)+": "+v+".");});
  if(referenceData){
    const origin=refMatch(f.Origin,"Origem"),limit={D:2,C:3,B:4,A:5}[tier];
    const archetype=refMatch(f.Archetype,"Arquétipo");
    if(archetype){
      const abilities=new Set(archetype.sections.filter(x=>x.ability).map(x=>refNorm(x.name)));
      if(abilities.size)for(const i of [2,3,4,5]){
        const value=trim(f["Archetype Line "+i]);
        if(value&&!abilities.has(refNorm(value)))warnings.push("Arquétipo: "+value+" não corresponde a uma habilidade catalogada de "+archetype.name+". Confira o nome ou a escolha com o Editor (p. 60).");
      }
    }
    const hasPortador=Object.keys(f).some(k=>/^TRAIT \d+$/i.test(k)&&refMatch(f[k],"Traço")?.name==="Portador");
    let artifacts=0;
    let atMax=0;
    
    for(const spec of schema.fields){
      const kind=refKind(spec.name),value=trim(f[spec.name]);
      if(!kind||!value||!["Poder","Traço","Conhecimento"].includes(kind))continue;
      const entry=refMatch(value,kind),key=referenceCostField(spec.name),cost=trim(f[key]);
      if(!entry){
        const equipment=kind==="Poder"?referenceData.entries.find(e=>e.kind==="Equipamento"&&refNorm(value)===refNorm(e.name)):null;
        if(equipment){warnings.push(equipment.name+": Equipamento comum, custo básico "+equipment.fixedCost+" PAX; confira custo e modificadores registrados manualmente (pp. 69–71).");continue;}
        warnings.push("Entrada não reconhecida no catálogo: "+value+". Confira a regra e o custo com o Editor.");continue;
      }
      const grade=kind==="Poder"?refGrade(value):null;
      if(kind==="Poder"){
        const purchaseReview=powerPurchaseReview(activeSheet(),entry,origin);if(purchaseReview)warnings.push(purchaseReview);
        if(entry.cost!=null&&!grade)warnings.push(entry.name+": informe o Grau para validar.");
        if(grade&&limit&&grade>limit)warnings.push(entry.name+": Grau "+grade+" acima do limite de Tier "+tier+".");
        if(grade&&limit&&grade===limit){
          const member=sheetPowerKit(sheet,origin,entry);
          if(member===false)warnings.push(entry.name+": Poder fora do Kit não pode atingir o Grau máximo do Tier (p. 53).");
          if(origin?.name==="Metahumano"&&member===true){atMax++;if(atMax>1)warnings.push("Metahumano: apenas um Poder pode atingir o Grau máximo do Tier (p. 57).");}
        }
        if(!cost)warnings.push(entry.name+": PAX não informado; confirme custo, escolha ou desconto. O orçamento pode estar incompleto.");
        if(entry.page>=171&&entry.page<=182&&refNorm(entry.name)!=="equipamento unico"){
          const amazonBracelet=origin?.name==="Amazona"&&refNorm(entry.name)==="braceletes da submissao";
          if(!amazonBracelet){artifacts++;if(!hasPortador)warnings.push(entry.name+": confirme a concessão por Origem ou o Traço Portador (pp. 170, 192).");}
        }
        const grant=originPowerGrant(activeSheet(),spec.name,entry,origin);
        if(grant&&grade>1&&activeSheet().kitCredit?.field===spec.name)warnings.push(entry.name+": benefício de Origem e Grau gratuito do Kit na mesma linha; confira a combinação manualmente (pp. 53–59).");
        if(grant&&grade>1&&powerStandardCost(activeSheet(),spec.name,entry,origin)==null)warnings.push(entry.name+": evolução do benefício gratuito exige custo manual.");
        if(origin?.name==="Humano"&&powerKit(origin,entry)===false)warnings.push(entry.name+": Humano não pode comprar Poder fora do Kit. Confirme a categoria (p. 53).");
      }else{
        if(kind==="Traço"){const review=traitPurchaseReview(activeSheet(),entry,origin);if(review)warnings.push(review);}
        if(!cost)warnings.push(entry.name+": custo ainda não informado.");
      }
      const credit=activeSheet().kitCredit;const free=(kind==="Poder"&&credit?.field===spec.name&&credit.origin===f.Origin&&credit.name===entry.name)?1:0;
      const expected=kind==="Poder"?powerStandardCost(activeSheet(),spec.name,entry,origin):nonPowerPurchaseCost(sheet,spec.name,entry,origin);
      if(expected!=null&&cost&&!/^(free|gratis|grátis)$/i.test(cost)&&Number(cost)!==expected)warnings.push(entry.name+": custo base "+expected+" PAX; valor registrado "+cost+". Confira benefícios, descontos ou compras anteriores.");
    }
    const traitNames=schema.fields.filter(s=>refKind(s.name)==="Traço").map(s=>refMatch(f[s.name],"Traço")?.name).filter(Boolean);
    if(traitNames.filter(n=>n==="Portador").length>1)warnings.push("Portador: só pode ser adquirido uma vez (p. 192).");
    if(traitNames.includes("Bilionário"))warnings.push("Bilionário: concede Recursos Financeiros; desconto de 3 PAX por compra de Base de Operações, Fortaleza Oculta, Veículo Especial, Veículo Lendário e Mordomo (mínimo 1). Mordomo é adaptação aprovada de Terra Ômega; demais benefícios: p. 194. Custos manuais preservados.");
    if(traitNames.includes("Intelecto Brilhante"))warnings.push("Intelecto Brilhante: +3 Mente e Conhecimentos pela metade do custo (mínimo 1). Confira modificadores e custos registrados, sem duplicar (p. 194).");
    if(traitNames.includes("Força Interior"))warnings.push("Força Interior: +2 Mente e Espírito; confira modificadores já registrados (p. 194).");
    if(traitNames.includes("Casca-Grossa"))warnings.push("Casca-Grossa: RD 2 e um Turno adicional ao marcar K.O.; confira RD registrada (p. 189).");
    if(schema.fields.some(s=>refKind(s.name)==="Limitação"&&trim(f[s.name])))warnings.push("Limitações comuns não concedem PAX. Limitação de Poder é regra opcional, exige acordo do Editor, reduz custo de evolução em 1 PAX (mínimo 2), exceto Artefatos (pp. 196–197).");
    const martialEntries=schema.fields.filter(s=>refKind(s.name)==="Poder").map(s=>refMatch(f[s.name],"Poder")).filter(Boolean);
    if(martialEntries.some(e=>refNorm(e.name)==="treinamento adicional")&&!martialEntries.some(martialTraining))warnings.push("Treinamento Adicional exige um Treinamento Marcial já adquirido (p. 78).");
    if(martialEntries.some(martialTraining))warnings.push("Treinamento Marcial: confira as técnicas escolhidas (2 no Grau 1, no máximo uma Passiva; +1 por Grau posterior) e compras adicionais. Bônus condicionados ao tipo de arma e efeitos escolhidos não são presumidos (pp. 73–78).");
    // Poderes concedidos por habilidades não representam automaticamente compras de PAX.
    const aero=schema.fields.filter(s=>refKind(s.name)==="Poder"&&refMatch(f[s.name],"Poder")?.name==="Aerocinese").map(s=>refGrade(f[s.name])||0);
    if(aero.some(g=>g>=3))warnings.push("Aerocinese G3+: Correntes Ascendentes concede Voo G2 (p. 82). Confira a ficha e a eventual compra independente de Voo; nenhum custo ou Grau adicional foi presumido.");
    if(martialEntries.some(e=>["Aerocinese","Ataque Supersônico"].includes(e.name)))warnings.push("Aerocinese / Ataque Supersônico: confirme a escolha de Potência ou Espírito para Dano na aquisição (pp. 82–83). Não alteramos o atributo de Dano global.");
    if(martialEntries.some(e=>refNorm(e.name)==="absorcao de energia"))warnings.push("Absorção de Energia: Carga máxima = 5 × Grau; dissipa ao fim da Cena (p. 80). Carga não é PAX nem Determinação.");
    const auditedPowerGrades=new Map();
    for(const spec of schema.fields){
      if(refKind(spec.name)!=="Poder")continue;
      const entry=refMatch(f[spec.name],"Poder"),g=refGrade(f[spec.name]);
      if(entry&&g)auditedPowerGrades.set(entry.name,Math.max(auditedPowerGrades.get(entry.name)||0,g));
    }
    if(auditedPowerGrades.has("Campo De Força")){
      const g=auditedPowerGrades.get("Campo De Força");
      warnings.push("Campo de Força: Geração de Campo concede +"+g+" Defesa e RD por 1 Rodada após ativação (p. 86); não some permanentemente.");
      if(g>=3)warnings.push("Campo Reforçado usa Espírito no lugar de Resistência ao bloquear (p. 87).");
      if(g>=4)warnings.push("Campo Potente: +6 Defesa e RD 5 até o fim da Cena ou receber Dano; Plataformas Móveis concede Voo G1 até o fim da Cena (p. 87).");
      if(g>=5)warnings.push("Campo Supremo e Protetor da Cidade: manutenção de 8 Determinação por Rodada (pp. 87–88).");
    }
    if((auditedPowerGrades.get("Controle Do Equilíbrio")||0)>=3)warnings.push("Controle do Equilíbrio G3+: Deslizamento Magnético concede Voo G2 (p. 90). Confira o benefício sem presumir compra de Voo.");
    if(auditedPowerGrades.has("Criocinese"))warnings.push("Criocinese: confira Potência ou Espírito nos Testes de Ataque conforme escolha de aquisição; Armadura Glacial concede +2 Defesa e RD 3 até o início do próximo Turno, não permanentemente (p. 94).");
    if((auditedPowerGrades.get("Criação Tecnológica")||0)>=3)warnings.push("Criação Tecnológica G3+: aprimoramentos do Androide de Combate pertencem ao androide, não ao Herói; confira escolhas e duração (pp. 92–93).");
    if(auditedPowerGrades.has("Disparo Energético")){
      const g=auditedPowerGrades.get("Disparo Energético");
      warnings.push("Disparo Energético: escolha Potência ou Espírito para Dano. Disparo Básico +"+(g+1)+" em Ataque e Dano apenas quando ativado (p. 95); ataque simples sem custo não recebe o bônus.");
      if(g>=4)warnings.push("Múltiplos Disparos: penalidades -3/-6 no segundo/terceiro Disparo substituem outras penalidades de ataques múltiplos, não se somam (p. 96).");
    }
    if(auditedPowerGrades.has("Duplicação"))warnings.push("Duplicação: controle clones, perda de 2 Determinação por clone destruído e efeitos temporários na Cena; não copie PAX nem altere a ficha de origem (pp. 96–97).");
    if(auditedPowerGrades.has("Empatia Animal"))warnings.push("Empatia Animal: +"+(2*auditedPowerGrades.get("Empatia Animal"))+" em Testes de interação com animais, não em todos os Testes (p. 97).");
    if(auditedPowerGrades.has("Elasticidade")){
      const g=auditedPowerGrades.get("Elasticidade"),tierBonus={D:1,C:2,B:3,A:4,S:5}[tier];
      warnings.push("Elasticidade: RD "+g+(g>=4&&tierBonus?" + "+tierBonus+" do Tier (Mestre da Extensão)":"")+" exclusivamente contra Dano Físico (pp. 99–100). Não somar como RD universal.");
    }
    if((auditedPowerGrades.get("Empatia Sombria")||0)>=2)warnings.push("Absorver a Dor: transfere até 10 Determinação ou uma Condição até Ferido para o próprio Herói; não é cura gratuita (p. 100).");
    if(auditedPowerGrades.has("Eletrocinese"))warnings.push("Eletrocinese: escolha Potência ou Espírito para Testes de Dano. Estímulo Voltaico é bônus de Iniciativa da Cena ou remoção de Status, não bônus permanente (p. 101).");
    if(auditedPowerGrades.has("Explosão"))warnings.push("Explosão: escolha Dano Físico ou Energético na aquisição (p. 102). Não modificar o Dano global.");
    if(auditedPowerGrades.has("Força De Aceleração")){
      const g=auditedPowerGrades.get("Força De Aceleração");
      const movement={1:"Movimento Acelerado permite uma Ação de Movimento como Reação quando ativado",2:"uma Ação de Movimento gratuita por Turno, antes ou depois do Ataque",3:"cada Ação de Movimento atravessa 2 Zonas; movimento vertical com superfície",4:"cada Ação de Movimento atravessa 3 Zonas; movimento gratuito antes ou depois de cada Ação de Ataque",5:"não precisa mais se preocupar com Zonas"};
      warnings.push("Força de Aceleração G"+g+": "+movement[g]+" (pp. 103–105). Resgate Relâmpago custa 6 DET mesmo no G1. Não conceder bônus duas vezes.");
    }
    if(auditedPowerGrades.has("Forma Gigante")){
      const g=auditedPowerGrades.get("Forma Gigante");
      warnings.push("Gigantificação ativa: +"+(2*g)+" Potência e Resistência, RD "+g+". Ativação 2 DET e manutenção 1 ao final de cada Turno (p. 105); bônus não permanente.");
    }
    if(auditedPowerGrades.has("Forma Minúscula")){
      const g=auditedPowerGrades.get("Forma Minúscula");
      warnings.push("Forma Minúscula: Contração Biométrica concede +2 Defesa na forma encolhida; Massa Condensada ignora "+(g+1)+" RD em ataques corpo a corpo nessa forma (p. 106). Não somar à RD do Herói.");
    }
    if(auditedPowerGrades.has("Presas/Garras")){
      const g=auditedPowerGrades.get("Presas/Garras");
      warnings.push("Armas Naturais: +"+g+" Ataque com presas/garras; rerrole 1 no Dado de Dano, mantendo o segundo resultado."+ (g>=3?" Rasgar Armadura ignora "+g+" RD nesse ataque.":"") +" (pp. 107–108).");
    }
    if(auditedPowerGrades.has("Geocinese")){
      const g=auditedPowerGrades.get("Geocinese");
      warnings.push("Geocinese: Bastião Tectônico +"+(g+1)+" no Bloqueio contra ataque físico/energético, mediante Reação e 1 DET."+ (g>=4?" Carapaça Rochosa: RD "+(5+g)+" física/elemental até o fim da Cena.":"") +" (pp. 108–109).");
    }
    if(auditedPowerGrades.has("Hidrocinese")){
      const g=auditedPowerGrades.get("Hidrocinese");
      warnings.push("Hidrocinese: escolha Potência ou Espírito para Testes de Dano. Fluxo Aquático concede +2 Defesa somente em contato com água (p. 110).");
      if(g>=2)warnings.push("Escudo Torrencial: +"+(g+1)+" no Bloqueio mediante Reação/2 DET; Jato de Alta Pressão ignora RD igual ao Tier +2, não reduz a RD permanentemente (p. 110).");
      if(g>=5)warnings.push("Construto de Maré Viva concede os benefícios de Forma Gigante G4 durante o restante da Cena (p. 111), não uma aquisição permanente.");
    }
    if(auditedPowerGrades.has("Ilusionismo")){
      warnings.push("Criar Ilusão: Defesa da ilusão = 10 + Espírito do Herói, manutenção 1 DET/Rodada (p. 111). Não é Defesa do Herói.");
      if(auditedPowerGrades.get("Ilusionismo")>=3)warnings.push("Cenário Imersivo: manutenção 1 DET/Rodada; Ilusão Autônoma não consome Ações do Herói para agir (p. 112).");
    }
    if(auditedPowerGrades.has("Intangibilidade")){
      const g=auditedPowerGrades.get("Intangibilidade");
      warnings.push("Intangibilidade: Fase Vibracional reduz à metade Dano Físico de fontes mundanas durante o efeito. Energia, magia e psiquismo continuam afetando normalmente, salvo benefícios de Graus superiores (pp. 112–113).");
      if(g>=4)warnings.push("Resiliência Astral: RD "+g+" contra ataques não físicos enquanto intangível, com duração pela Cena (p. 113). Não é RD universal.");
    }
    if(auditedPowerGrades.has("Invisibilidade")){
      const g=auditedPowerGrades.get("Invisibilidade");
      warnings.push("Invisibilidade: o efeito termina ao atacar nos Graus 1–3; no G4+, termina ao sofrer Dano, respeitando a duração e a habilidade ativa (pp. 113–114).");
      if(g>=3)warnings.push("Manto Invisível: 3 DET, não 4; aplicado a aliado em vez de si (p. 114).");
    }
    if(auditedPowerGrades.has("Invulnerabilidade")){
      const g=auditedPowerGrades.get("Invulnerabilidade");
      warnings.push("Corpo de Aço: bônus permanente +"+g+" Defesa e +"+g+" RD (p. 114). Confira ambos nos campos da ficha; não somamos automaticamente para evitar duplicação.");
      if(g>=3)warnings.push("Imunidade Parcial: escolha um tipo de Dano; redução pela metade (p. 115).");
      if(g>=5)warnings.push("Intocável: imunidade ao tipo já escolhido OU metade do Dano de outro tipo (p. 115). Registre a escolha; não presuma imunidade universal.");
    }
    if(auditedPowerGrades.has("Fotocinese"))warnings.push("Fotocinese: escolha Precisão, Mente ou Espírito para Testes de Ataque e Dano ao adquirir (p. 115).");
    if((auditedPowerGrades.get("Fotocinese")||0)>=2)warnings.push("Construtos de Luz concede +2 Defesa de Cobertura aos aliados, não Defesa permanente (p. 116).");
    if((auditedPowerGrades.get("Manipulação De Densidade")||0)>=2){
      const g=auditedPowerGrades.get("Manipulação De Densidade");
      warnings.push("Compressão de Liga ativa: +"+(g+1)+" Potência/Resistência e RD "+g+" apenas contra impactos físicos até o fim da Cena (p. 117).");
    }
    if((auditedPowerGrades.get("Manipulação De Gravidade")||0)>=3)warnings.push("Voo Gravitacional: Voo G3 concedido pela Cena após ativação (p. 118), sem presumir compra independente.");
    if(auditedPowerGrades.has("A Matriz Nuclear")){
      const g=auditedPowerGrades.get("A Matriz Nuclear");
      warnings.push("A Matriz Nuclear: Forma Alternativa gratuita, transformação em 1 Ação; Autossustento G2 e Fusão de Duas Mentes enquanto transformado (pp. 119–120). Confira benefícios sem compra de PAX adicional. Restrição Orgânica: transmutação direta de alvo vivo falha e impõe Enfraquecido.");
      if(g>=2)warnings.push("Propulsão Nuclear: 1 Ação/1 DET, voo até o fim da Cena (p. 120), sem Grau de Voo especificado.");
      if(g>=4)warnings.push("Poder Nuclear: +3 Potência e Resistência, RD 3 contra Dano Físico (p. 120), no contexto da forma nuclear. Não duplicar modificadores ou tratar RD física como universal.");
    }
    if(auditedPowerGrades.has("O Verde")){
      const g=auditedPowerGrades.get("O Verde");
      warnings.push("Conexão Natural: em contato com natureza, uma vez por Cena, custo de ativação reduzido em 1 (mínimo 1); ambiente escasso de natureza aumenta custo em "+g+" DET por habilidade d’O Verde (p. 121). Custos do catálogo são nominais.");
      if(g>=4)warnings.push("Fisiologia Botânica: RD "+g+", benefícios de Regeneração G2 e Limitação Inerente de Dano dobrado por fogo (p. 122). Confira sem comprar Regeneração adicional nem somar RD duas vezes.");
    }
    if(auditedPowerGrades.has("Manipulação De Sombras")){
      const g=auditedPowerGrades.get("Manipulação De Sombras");
      warnings.push("Manto Sombrio: invisibilidade condicionada a penumbra/sombra; termina ao atacar, entrar em iluminação intensa ou sofrer Dano (p. 123).");
      if(g>=2)warnings.push("Véu de Proteção: +"+g+" Defesa apenas contra o ataque que disparou a Reação (p. 123).");
    }
    if(auditedPowerGrades.has("Magnetismo")){
      const g=auditedPowerGrades.get("Magnetismo");
      warnings.push("Escudo de Sucata: RD 5 contra o ataque, RD 10 se puramente metálico, mediante Reação/1 DET (p. 124).");
      if(g>=3)warnings.push("Levitação Eletromagnética concede Voo G3 pela Cena, mediante 4 DET (p. 124).");
      if(g>=4)warnings.push("Domo Magnético: RD 10 contra ataques físicos e energéticos que cruzem o Domo, manutenção 6 DET/Rodada (p. 124).");
    }
    if(auditedPowerGrades.has("Manipulação Climática")){
      const g=auditedPowerGrades.get("Manipulação Climática");
      warnings.push("Vento Defletor: +"+g+" Defesa contra o Ataque à Distância que disparou a Reação (p. 125).");
      if(g>=3)warnings.push("Domar o Relâmpago concede Voo G"+(g-1)+" (Grau de Manipulação Climática menos 1, p. 125). Não presumir compra independente.");
    }
    if(auditedPowerGrades.has("Manipulação Cronal")){
      const g=auditedPowerGrades.get("Manipulação Cronal");
      warnings.push("Percepção Acelerada: +"+g+" Iniciativa e Defesa (p. 126). Iniciativa de referência inclui o bônus; Defesa permanece manual para evitar duplicidade.");
    }
    if(auditedPowerGrades.has("Metamorfose Corporal")){
      const g=auditedPowerGrades.get("Metamorfose Corporal");
      warnings.push("Enrijecimento Celular: RD "+(g+1)+" exclusivamente contra Dano Físico (p. 127); não some como RD universal.");
      if(g>=3)warnings.push("Expansão de Massa: escolha benefícios de Forma Gigante G1 OU Forma Minúscula G1 até o fim da Cena; não são compras de PAX (p. 127).");
      if(g>=4)warnings.push("Dispersão Gasosa: 6 DET, manutenção 1 DET por Rodada; Voo G1, imunidade física, Vantagem para ataques elementais contra o Herói e restrição de ataques enquanto transformado (p. 128).");
    }
    if(auditedPowerGrades.has("Superforça")){
      const g=auditedPowerGrades.get("Superforça");
      if(g>=3)warnings.push("Arremesso Poderoso: +"+g+" no Ataque e um Dado de Dano adicional; Empurrão Poderoso G3 custa 2 DET (p. 128–129).");
      if(g>=5)warnings.push("Super-Soco: +"+(2*g)+" Ataque e Dano, ignora RD, apenas ao ativar por 8 DET (p. 129).");
    }
    if(auditedPowerGrades.has("Resistência Aprimorada")){
      const g=auditedPowerGrades.get("Resistência Aprimorada");
      if(g>=2)warnings.push("Corpo Robusto (p. 129): redação ambígua sobre +2 fixo ou +2 por Grau em Resistência; Defesa e RD +Grau são explícitos. A automação existente mantém provisoriamente +2 por Grau; confira com o Editor e use modificadores manuais se necessário.");
      if(g>=4)warnings.push("Ignorar a Dor remove penalidades da Condição Ferido nas rolagens de d20, não a Condição (p. 130).");
      if(g>=5)warnings.push("Titã Indomável: Reação sem custo, uma vez por Edição; turno adicional e 1 DET, depois marque K.O. (p. 130).");
    }
    if(auditedPowerGrades.has("Precognição")){
      const g=auditedPowerGrades.get("Precognição");
      warnings.push("Precognição: Dado do Destino é rolado no início da Edição; usos/resultados são consumidos. G2 menciona dois usos; G3 três Dados. Não presumir rolagens adicionais no G2 (p. 130).");
      if(g>=5)warnings.push("Futuro Possível: 8 DET e uma Condição, uma vez por Edição; restauração do estado do início da Rodada depende do Editor (p. 130).");
    }
    if(auditedPowerGrades.has("Velocidade Sobre-Humana")){
      const g=auditedPowerGrades.get("Velocidade Sobre-Humana");
      const movement={1:"Disparada: Ação de Movimento como Reação (Passiva)",2:"1 movimento gratuito por Turno antes/depois da Ação de Ataque",3:"2 Zonas por Ação de Movimento; elevação com superfície",4:"3 Zonas por Ação de Movimento; movimento gratuito antes/depois de cada Ação de Ataque",5:"ignora Zonas"};
      warnings.push("Velocidade Sobre-Humana G"+g+": "+movement[g]+" (pp. 130–131). Reflexos Aprimorados: +5 Iniciativa, não +5 por Grau.");
    }
    if(auditedPowerGrades.has("Voo")){
      const g=auditedPowerGrades.get("Voo");
      warnings.push("Pouso de Super-Herói: +"+g+" Iniciativa somente ao entrar em combate aterrissando de um voo; aliados que virem recuperam "+g+" DET (p. 132). Não incluído na Iniciativa permanente.");
    }
    if(auditedPowerGrades.has("Portais")){
      const g=auditedPowerGrades.get("Portais");
      warnings.push("Chegar com Estilo: +"+g+" Iniciativa para o Herói e equipe, uma vez por Edição, ao chegar usando portais (p. 133). Ajuste situacional.");
      if(g>=4)warnings.push("Caminhos Estelares exige 3 Ações + 1 Rodada e 6 DET; concentração mantém o portal (p. 134).");
    }
    if(auditedPowerGrades.has("Supersalto")&&auditedPowerGrades.get("Supersalto")>=4)warnings.push("Cratera de Impacto: Ação Livre/4 DET quando usar Impacto Sísmico (p. 134); não substitui automaticamente a ativação de Impacto Sísmico.");
    if(auditedPowerGrades.has("Oniromancia")){
      const g=auditedPowerGrades.get("Oniromancia");
      if(g>=2)warnings.push("Sonho Lúcido: escolha Disparo Energético, Campo de Força OU Voo G1 até o fim da Cena (p. 135); não é compra permanente.");
      if(g>=3)warnings.push("Monstro do Pesadelo: 20 DET, até 2 Condições, Defesa 10+Espírito do Herói, 2d6 Dano Psíquico, duas adaptações; age no Turno do Herói (p. 135). Não somar à ficha do Herói.");
      if(g>=5)warnings.push("A Realidade é um Sonho: 8 DET, Espírito reduzido a 0 até descanso e marcação de Condição após uso (p. 135). Controle manual.");
    }
    for(const spec of schema.fields){
      if(refKind(spec.name)!=="Poder"||refMatch(f[spec.name],"Poder")?.name!=="Sentidos Aprimorados")continue;
      const selected=senseChoice(f[spec.name]),g=refGrade(f[spec.name]);
      if(!selected)warnings.push("Sentidos Aprimorados: escolha explícita de modalidade necessária para calcular preço (Visão 3, Audição/Olfato 2 PAX/Grau, pp. 136–137). Use a biblioteca; custo manual existente preservado.");
      else if(g)warnings.push("Sentidos Aprimorados — "+selected.name+": +"+(2*g)+" em Testes de Mente envolvendo o sentido escolhido; 1 DET para ativar a modalidade. Não é bônus geral de Mente.");
    }
    if(auditedPowerGrades.has("Simbiose Urbana")){
      const g=auditedPowerGrades.get("Simbiose Urbana");
      warnings.push("Simbiose Urbana: todas as habilidades são Anuladas fora de ambientes urbanos (p. 137).");
      if(g>=2)warnings.push("Restauração Urbana: 4 DET e uma Condição por Nível de Integridade restaurado, até "+g+" níveis, uma vez por Edição (p. 138).");
      if(g>=3)warnings.push("Gárgula Viva: RD 5 durante a Cena; Alma da Cidade concede Cobertura +"+g+" Defesa à equipe na próxima Rodada (p. 138).");
    }
    if((auditedPowerGrades.get("Tecnopatia")||0)>=4)warnings.push("Exército de Silício: escolha um de três efeitos; Exército Protetor concede RD igual ao Grau ao Herói e aliados Próximos até o fim da Cena (p. 139). Não somar permanentemente.");
    if(auditedPowerGrades.has("Teletransporte")){
      const g=auditedPowerGrades.get("Teletransporte");
      warnings.push("Noção Espacial: +"+g+" em Testes de Agilidade relacionados a movimento/salto e +"+(g+1)+" Defesa permanente (p. 140). Confira Defesa manual; não somar duas vezes nem aumentar Agilidade global.");
      if(g>=2)warnings.push("Teletransporte Evasivo: Reação/2 DET, +"+g+" em Bloqueio OU Esquiva do ataque que disparou a reação (p. 140).");
    }
    if(auditedPowerGrades.has("Telepatia")){
      warnings.push("Telepatia: regra geral permite escolher Espírito ou Mente para Dano na aquisição; Golpe Psíquico cita Mente especificamente (p. 141). Confira interpretação com o Editor; não mudar atributo global.");
      if(auditedPowerGrades.get("Telepatia")>=4)warnings.push("Barreira Psíquica: +5 Defesa e RD contra ataques mentais até o fim da Cena, não RD universal (p. 142). Projeção Astral deixa o corpo Vulnerável.");
    }
    if((auditedPowerGrades.get("Telecinese")||0)>=2)warnings.push("Levitação: Voo G2 até o fim da Cena, mediante 2 DET (p. 143). Não presumir compra de Voo.");
    if((auditedPowerGrades.get("Telecinese")||0)>=4)warnings.push("Campo Telecinético: RD "+(auditedPowerGrades.get("Telecinese")+1)+" após ativação, até o fim da Cena (p. 143). Não somar permanentemente.");
    if(auditedPowerGrades.has("Mimetismo Animal")){
      const g=auditedPowerGrades.get("Mimetismo Animal");
      warnings.push("Mimetismo Animal: até "+g+" adaptações, 1 DET por adaptação ativada, duração de Cena (p. 143); Couro Reforçado +"+g+" Defesa apenas enquanto ativo; escolha efeitos manualmente.");
      if(g>=2)warnings.push("Asas da Águia: Voo G"+Math.min(4,g)+" enquanto a adaptação estiver ativa (p. 143), sem presumir compra adicional.");
      if(g>=3)warnings.push("Forma de Enxame: RD 5 contra Dano Físico e não pode atacar (p. 143).");
    }
    if(auditedPowerGrades.has("Pirocinese")){
      const g=auditedPowerGrades.get("Pirocinese");
      warnings.push("Pirocinese: Dano Elemental; escolha Potência ou Espírito quando uma habilidade exigir Atributo de Dano (p. 144).");
      if(g>=3)warnings.push("Esquentar as Coisas: marque 1 Condição; +"+(g+1)+" Potência, Resistência e Agilidade até fim da Cena (p. 144). Não é bônus permanente.");
    }
    if(auditedPowerGrades.has("Radiocinese")){
      const g=auditedPowerGrades.get("Radiocinese");
      if(g>=2)warnings.push("Vanguarda Atômica: Reação/3 DET, +"+(g+1)+" ao Bloqueio (p. 146).");
      if(g>=3)warnings.push("Propulsão Ionizante concede Voo G2 passivamente (p. 146); não presumir compra adicional.");
      if(g>=4)warnings.push("Absorção Radioativa: +"+(g+1)+" em Potência, Agilidade OU Resistência perto de fonte radioativa. O texto não especifica duração (p. 146); confira com o Editor.");
    }
    if(auditedPowerGrades.has("Projeção Espiritual")){
      const g=auditedPowerGrades.get("Projeção Espiritual");
      warnings.push("Projeção Espiritual: Espírito é o Atributo principal. Elo Espiritual ativo impõe Desvantagem nos próprios Testes; não concede controle do hospedeiro (p. 147).");
      if(g>=3)warnings.push("Usurpar exige Elo Espiritual ativo; Memória Muscular só funciona durante esse controle. Não transferir atributos, memórias ou PAX permanentemente (p. 148).");
      if(g>=4)warnings.push("No Banco do Motorista exige controle de Usurpar ativo; o Herói usa sua própria Determinação e também sofre Dano, Condição ou Status do hospedeiro enquanto o possui totalmente (p. 148).");
      if(g>=5)warnings.push("Domínio Absoluto dispensa Elo/Usurpar, 1/Edição, falha marca uma Condição; Espírito Errante permite novo Elo sem custo adicional ao sair voluntariamente (p. 149).");
    }
    if(auditedPowerGrades.has("Regeneração")){
      const g=auditedPowerGrades.get("Regeneração");
      warnings.push("Regeneração Básica: recupera "+(g+1)+" DET no começo de cada Rodada, respeitando o máximo (p. 149); não a cada Turno. Não aumenta a DET máxima.");
      if(g>=3)warnings.push("Reconstrução Anatômica: 1 Ação/3 DET, 1/Cena, remove uma Condição até Ferido (p. 149).");
      if(g>=4)warnings.push("Resiliência Absoluta: Status negativos duram apenas até o fim do próximo Turno (p. 149).");
      if(g>=5)warnings.push("Quase Imortal: 1/Edição, no início do próximo Turno após gatilho de K.O., remove Condições até Ferido e restaura DET para metade do máximo; não funciona se corpo completamente desintegrado (p. 149).");
    }
    if(auditedPowerGrades.has("Restauração")){
      const g=auditedPowerGrades.get("Restauração");
      warnings.push("Estabilizar recupera DET do aliado Adjacente igual ao Dado de Dano do Herói + Espírito ou Mente (p. 149); não altera DET máxima.");
      if(g>=4)warnings.push("Recuperação Completa: 1/Cena, até dois Status negativos removidos e recuperação de metade da DET máxima do aliado (p. 150).");
    }
    if((auditedPowerGrades.get("Hiperosmia")||0)>=2)warnings.push("Visão Olfativa: imunidade aos efeitos de Cego e sem Desvantagem ao atacar/defender contra Invisíveis, encobertos ou fortemente camuflados (p. 150), não imunidade geral a Status.");
    if((auditedPowerGrades.get("Hiperosmia")||0)>=3)warnings.push("Antecipação Olfativa: +"+auditedPowerGrades.get("Hiperosmia")+" Defesa contra o ataque que dispara a Reação, 4 DET; se errar, Vantagem no próximo ataque contra o mesmo alvo (p. 151).");
    if((auditedPowerGrades.get("Supersopro")||0)>=2)warnings.push("Vento de Furacão: uso normal 1 Ação/2 DET; também admite Reação para salvar aliado/civil em queda (p. 151).");
    if(["Feitiçaria","Artes Ocultas","Pacto Das Trevas"].some(n=>auditedPowerGrades.has(n)))warnings.push("Preço da Magia: 1 Ponto de Edição adicional por personagem com ao menos uma tradição, respeitando o limite normal (p. 154). Controle pelo Editor.");
    if(auditedPowerGrades.has("Feitiçaria"))warnings.push("Feitiçaria: Espírito; acesso aos efeitos do Grau adquirido e inferiores. Barreira Mística concede Defesa e RD temporárias, não permanentes (pp. 154–157).");
    if(auditedPowerGrades.has("Artes Ocultas"))warnings.push("Artes Ocultas: exige Ocultismo; dois Rituais escolhidos por Grau, além dos Efeitos Instantâneos. Confira escolhas, componentes e preparação (pp. 158–162).");
    if(auditedPowerGrades.has("Pacto Das Trevas"))warnings.push("Pacto das Trevas: Exigência do Patrono a cada Edição; descumprimento suspende habilidades durante a próxima Edição. Proteção Infernal é circunstancial (pp. 162–164).");
    if(auditedPowerGrades.has("Tridente De Poseidon"))warnings.push("Tridente de Poseidon: concede Aquamancia, Armas Brancas e Empatia Animal no Grau do Artefato enquanto empunhado; Explosão das Águas custa 2 DET após acerto corpo a corpo (pp. 180–181).");
    if(auditedPowerGrades.has("Orbe De Rá"))warnings.push("Orbe de Rá: concede Metamorfose Corporal, Toxinas e Regeneração no Grau do Artefato. Escudo Metamórfico: Reação/2 DET, uma vez por Cena, RD fixa 10 somente contra o ataque físico ou energético (p. 181).");
    if(auditedPowerGrades.has("Pedra Filosofal"))warnings.push("Pedra Filosofal: 15 PAX/Grau conforme confirmação do responsável do projeto. Transmutação Irrestrita: 2 Ações/4 DET; Catalisador Alquímico: dobro da DET normal de efeito G1 de Feitiçaria ou Artes Ocultas.");
    if(auditedPowerGrades.has("Totem Tantu"))warnings.push("Totem Tantu: concede Empatia Animal, Mimetismo Animal, Resistência Aprimorada e Sentidos Aprimorados no Grau do Artefato; não presumir compras independentes (pp. 181–182).");
    if(auditedPowerGrades.has("O Escaravelho")){
      const g=auditedPowerGrades.get("O Escaravelho");
      warnings.push("O Escaravelho: 3 Ações para ativar e 1 DET por Rodada ativa; concede cinco Poderes G"+Math.max(1,g-1)+" enquanto ativo (p. 182).");
      if(g<5)warnings.push("Mente Simbiótica: Página Dupla ou Corte Editorial exige Teste de Mente contra Tensão "+(21+g)+"; falha transfere controle ao Editor até o final do próximo Turno do Herói.");
    }
    if(martialEntries.some(e=>refNorm(e.name)==="equipamento unico"))warnings.push("Equipamento Único: um Poder elegível por item, custo básico +2 PAX/Grau; exclui Artefatos, Força de Aceleração e Magia. Limite de itens com superpoderes: Espírito dividido por 3, mínimo 1 (p. 182). Confira composição e custo manualmente.");
    if(auditedPowerGrades.has("Laço Da Verdade")){
      const g=auditedPowerGrades.get("Laço Da Verdade");
      warnings.push("Laço da Verdade: requer Amazona; arma branca de alcance Próximo, inquebrável. Revelar a Verdade permite "+g+" perguntas a um alvo tocado pelo Laço (pp. 178–179).");
      if(g>=3)warnings.push("Laço Protetor: +"+g+" ao Bloqueio, não à Defesa permanente.");
      if(g>=5)warnings.push("Domínio da Alma: uma vez por Saga, escolha um dos dois efeitos.");
    }
    if(auditedPowerGrades.has("Garra De Hórus"))warnings.push("Garra de Hórus: enquanto empunhada, concede Invulnerabilidade, Magnetismo e Superforça no Grau do Artefato; Voo G1 ou +1 Grau de Voo existente enquanto equipada. Golpe do Núcleo: uma vez por Edição, marque uma Condição própria (p. 179).");
    if(auditedPowerGrades.has("Lança Do Destino")){
      const g=auditedPowerGrades.get("Lança Do Destino");
      warnings.push("Lança do Destino: concede Feitiçaria e Armas Brancas no Grau do Artefato enquanto empunhada. Dominação Metahumana: 2 Ações, 4 DET. Mácula da Loucura: Teste de Mente contra Tensão "+(20+g)+" nos gatilhos descritos no livro; não automatizar Perda de Controle (p. 179).");
    }
    if(auditedPowerGrades.has("Livro Do Destino"))warnings.push("Livro do Destino: concede Precognição e três habilidades específicas de Manipulação Cronal, não todo o Poder. Onisciência Crônica: 3 DET, até três perguntas ao Editor na Cena. Desvantagem em furtividade e acrobacias ativas (pp. 179–180).");
    if(auditedPowerGrades.has("Anel Do Coração Estelar")){
      const g=auditedPowerGrades.get("Anel Do Coração Estelar");
      warnings.push("Anel do Coração Estelar: imunidade restrita a Dano físico de balas padrão, estilhaços e lâminas de aço mundanas, não imunidade física geral (p. 180).");
      if(g>=2)warnings.push("Escudo Supremo: Reação, 2 DET; modificador de Espírito à Defesa apenas contra o ataque que dispara a Reação.");
      if(g>=5)warnings.push("Portal da Realidade: uma vez por Edição, 3 Ações/8 DET; Ponto de Enredo usado imediatamente.");
    }
    if(auditedPowerGrades.has("Anel Da Lanterna Violeta"))warnings.push("Anel da Lanterna Violeta: Características Únicas exigem Psicologia ou Estratégia conforme a escolha; confira Bateria e Volatilidade Emocional (pp. 174–176).");
    if(auditedPowerGrades.has("Armadura Égide")){
      const g=auditedPowerGrades.get("Armadura Égide");
      warnings.push("Armadura Égide: enquanto vestida, concede Resistência Aprimorada, Campo de Força e Invulnerabilidade G"+g+" e RD adicional "+g+". Confira efeitos e modificadores já registrados; Âncora Cinética custa 2 DET como Reação durante Bloqueio (p. 176).");
    }
    if(auditedPowerGrades.has("Braceletes Da Submissão"))warnings.push("Braceletes da Submissão: requisito Amazona; Defletir exige Velocidade Sobre-Humana e Onda de Choque exige Superforça. Defletir é Reação de 2 DET, uma vez por Rodada, contra um Ataque à Distância (pp. 176–177).");
    if(auditedPowerGrades.has("Cajado Cósmico"))warnings.push("Cajado Cósmico concede Campo de Força, Disparo Energético, Manipulação de Gravidade, Resistência Aprimorada e Voo no Grau do Artefato; não presumir compras independentes (p. 177).");
    if(auditedPowerGrades.has("Espada Ceifadora De Almas"))warnings.push("Espada Ceifadora de Almas: enquanto desembainhada, concede Armas Brancas e Projeção Espiritual no Grau do Artefato e +2 Iniciativa e Defesa. Colheita Neural depende de K.O. causado pela espada e dura até o fim da Edição (p. 177).");
    if(auditedPowerGrades.has("Elmo Do Destino"))warnings.push("Elmo do Destino: concede Ocultismo, Magia e Voo; confira tradição escolhida, exceção para usuário de Magia e Perda de Controle por Corte Editorial. Não automatizar possessão nem escolher tradição pelo jogador (pp. 177–178).");
    if(auditedPowerGrades.has("Aliado Robótico"))warnings.push("Aliado Robótico: escolha duas Melhorias no G1 e mais uma por Grau; Defesa 12, RD 1 e uma Caixa de Condição próprias. Comandar em combate exige uma Ação (p. 166).");
    if(auditedPowerGrades.has("Arma De Energia"))warnings.push("Arma de Energia concede Disparo Energético no mesmo Grau; não exige aquisição independente (p. 166).");
    if(auditedPowerGrades.has("Exoesqueleto"))warnings.push("Exoesqueleto: escolha duas Melhorias no G1 e mais uma por Grau; Blindagem Composta somente se escolhida. Todas as Melhorias são desativadas a zero DET (pp. 166–167).");
    if(auditedPowerGrades.has("Esferas Tecnológicas"))warnings.push("Esferas Tecnológicas: limite de funções ativas igual ao Grau, sem acumular funções iguais. Modo Propulsão concede Voo G1; Modo Defesa é temporário. Desativação a zero DET (pp. 167–168).");
    if(auditedPowerGrades.has("Mochila A Jato"))warnings.push("Mochila a Jato: uma Ação para ativar; Voo no mesmo Grau enquanto ativa (p. 168).");
    if(auditedPowerGrades.has("Mecha Gigante")){
      const g=auditedPowerGrades.get("Mecha Gigante");
      warnings.push("Mecha Gigante G"+g+": Defesa própria "+(14+2*g)+", Agilidade 6, Potência limitada a "+(3*g)+", Resistência 6 + metade da Mente do Herói, duas Caixas de Condição próprias e "+(g+1)+" Aprimoramentos selecionáveis. Não substituir atributos permanentes do Herói (pp. 168–170).");
    }
    if(auditedPowerGrades.has("Toxinas"))warnings.push("Retaliação Venenosa: 2 pontos de Dano Elemental a quem acerta o Herói em Ataque Corpo a Corpo (p. 152), não bônus de Dano global.");
    if(artifacts>1)warnings.push("Mais de um Artefato sem a exceção Herança Amazona: Portador só concede acesso a um Artefato; confira outras concessões de Origem com o Editor (p. 192).");
    if(origin?.name==="Kryptoniano"){
      const b={D:1,C:2,B:3,A:4,S:5}[tier];
      if(b)warnings.push("Sangue de Krypton: confira +"+b+" em Potência e RD (p. 56), sem duplicar modificadores; efeitos solares e Kryptonita são situacionais.");
    }
    if(origin?.name==="Clone")warnings.push("Clone: registre a matriz, seu Conhecimento e o Superpoder Algo Mais; Kit da matriz limitado ao Grau 4, salvo a escolha adicional (pp. 54–55). Custos dependem de revisão manual.");
    if(origin?.name==="Mítico")warnings.push("Mítico: confira a Fonte de Poder e a Vulnerabilidade escolhida com o Editor (pp. 57–58).");
    if(origin?.name==="Construto"&&!["computador embutido","arma acoplada","ia tatica"].includes(originChoice(sheet,"Melhoria")))warnings.push("Construto: registre uma única Melhoria (p. 55): Melhoria: Computador Embutido, Arma Acoplada ou IA Tática.");
    if(activeSheet().originGrantReview)warnings.push("A Origem foi alterada. Revise os benefícios gratuitos registrados anteriormente; nenhuma compra foi removida automaticamente.");
    // Limitação obrigatória de todo Herói é validada independentemente do catálogo.
  }
  var available=num(f["PAX TOTAL"])-spent;
  if(available<0)warnings.push("PAX excedidos em "+Math.abs(available)+".");
  return warnings;
}
function renderBudget(){
  var s=activeSheet();if(!s)return;
  var available=num(s.fields["PAX AVAILABLE"]),total=num(s.fields["PAX TOTAL"]),spent=editorMode?Number(s._spentPax||0):total-available;
  var budget=el("jluSheetBudget");
  if(budget){
    budget.innerHTML="<strong>Tier "+escapeHtml(s.fields.Tier)+" · "+spent+" PAX gastos</strong><span>"+available+" disponíveis de "+total+"</span>";
    budget.setAttribute("data-state",available<0?"error":available<=5?"warning":"ok");
  }
  const bought=el("jluResolvePurchase");if(bought&&document.activeElement!==bought)bought.value=String(Math.max(0,Math.floor(num(s.purchasedResolve))));
  const exo=el("jluExoForce");if(exo){exo.checked=s.exoForce===true;exo.indeterminate=s.exoForce===undefined;}
  var warn=el("jluSheetWarnings"),messages=s._validation||[];
  if(warn){
    warn.hidden=!editorMode||!messages.length;
    warn.innerHTML=messages.map(function(m){return "<div>⚠ "+escapeHtml(m)+"</div>";}).join("");
  }
}


var nativeViewer=null,nativeDoc=null,nativeFields=null,nativeTask=null,nativeSheetId=null,nativeEpoch=0,pdfOriginal=null,nativeBus=null;
const PDFJS_BASE="https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/";
const PDFLIB_URL="https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";
let nativeArtValue=null,nativeLinks=null,nativeLib=null,nativeReload=null,nativeFonts={};
const ART_RATIO=595.276/841.89;
function artSettings(sheet){
  const p=sheet?.artPlacement||{};
  return {mode:p.mode==="fill"?"fill":"fit",zoom:Math.max(.25,Math.min(3,Number(p.zoom)||1)),x:Math.max(-100,Math.min(100,Number(p.x)||0)),y:Math.max(-100,Math.min(100,Number(p.y)||0))};
}
// Reproduce the original document's cover drivers using its own AcroForm
// fields, embedded font and optional-content layers. No replacement art.
function coverSettings(sheet){
  const f=sheet?.fields||{};
  const arch=refNorm(f.Archetype).replace(/^(o|a|os|as|the) /,"");
  const layers={"campeao do amanha":"Champion of Tomorrow","cavaleiro das trevas":"Dark Knight","genio":"Genius","enfurecido":"Enraged","anti heroi":"Anti-Hero","avatar escolhido":"Chosen Avatar","detetive":"Detective","emissario da paz":"Emissary of Peace","artista":"Entertainer","performista":"Entertainer","nobre":"Noble","revolucionario":"Revolutionary","novato":"Rookie","soldado da causa":"Soldier for the Cause","viajante":"Traveler"};
  return {name:String(f["HERO NAME"]||"").toUpperCase().slice(0,20),arched:!!trim(f.Origin),tier:Object.hasOwn(TIER_RULES,f.Tier)?f.Tier:"D",layer:layers[arch]||"Enraged"};
}
function artKey(sheet){return JSON.stringify([sheet?.art||"",artSettings(sheet),coverSettings(sheet)]);}
const COVER_INK={"A":.7183,"B":.6577,"C":.6895,"D":.7075,"E":.6782,"F":.6401,"G":.7358,"H":.7485,"I":.332,"J":.6157,"K":.7637,"L":.6099,"M":.8623,"N":.6758,"O":.731,"P":.6187,"Q":.731,"R":.7446,"S":.6025,"T":.6973,"U":.7036,"V":.7183,"W":.9243,"X":.7822,"Y":.6987,"Z":.6182,"0":.5967,"1":.4209,"2":.5698,"3":.5664,"4":.6045,"5":.5625,"6":.5854,"7":.5952,"8":.562,"9":.5854,"-":.2646,"'":.1128,"&":.7637,".":.1821,"!":.1846,"?":.5493,"/":.4272};
const COVER_OFF={"B":.0073,"C":.0095,"D":.001,"E":.0171,"F":.019,"G":.0137,"J":-.0107,"K":.019,"L":.0249,"N":.0061,"P":.0193,"R":.0186,"S":.0049,"Z":.0046,"1":.022,"2":-.0032,"3":-.0029,"4":.0039,"5":.0107,"6":.0051,"7":.0066,"8":.0022,"9":-.0051,"&":.0176,"?":-.0046,"/":-.0151};
function coverNameLayout(settings){
  const chars=Array.from(settings.name).slice(0,20),n=chars.length,rows=[];
  if(!n)return rows;
  const norm=c=>c.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  for(let i=0;i<n;i++){
    const t=n>1?(i-(n-1)/2)/((n-1)/2):0,ch=chars[i],plain=norm(ch);
    const size=settings.arched?(i===0||i===n-1?120:80*(1+.13*t*t)):80;
    rows.push({ch,size,ink:size*(ch===" "?.65:COVER_INK[plain]??.70),offset:ch===" "?0:size*(COVER_OFF[plain]??0),gap:0});
  }
  for(let i=0;i<n-1;i++)rows[i].gap=.05*(rows[i].size+rows[i+1].size)/2;
  const total=rows.reduce((sum,r)=>sum+r.ink+r.gap,0),scale=Math.min(1,470/total);
  let cur=297.6-total*scale/2;
  return rows.map((r,i)=>{
    const size=r.size*scale,w=r.ink*scale,cx=cur+w/2-r.offset*scale;
    cur+=w+r.gap*scale;
    const bw=size*1.12,hh=.8*size,bc=settings.arched?(748+(i===0||i===n-1?5:0)-.35*size):720;
    return {ch:r.ch,size,rect:[cx-bw/2,bc-hh,cx+bw/2,bc+hh]};
  });
}
function applyOriginalCover(pdf,lib,settings){
  const {PDFName,PDFNumber,PDFString,PDFHexString,PDFDict,PDFArray}=lib,N=PDFName.of,ctx=pdf.context,form=pdf.getForm();
  for(const letter of "EDCBAS"){
    for(const prefix of ["tierGlow_","tierDot_"]){
      const field=form.getField(prefix+letter);
      field.acroField.dict.set(N("F"),PDFNumber.of(letter===settings.tier?4:6));
    }
  }
  const props=pdf.catalog.lookupMaybe(N("OCProperties"),PDFDict),config=props?.lookupMaybe(N("D"),PDFDict),groups=props?.lookupMaybe(N("OCGs"),PDFArray);
  if(config&&groups){
    const layerNames=new Set(["Champion of Tomorrow","Dark Knight","Genius","Enraged","Anti-Hero","Chosen Avatar","Detective","Emissary of Peace","Entertainer","Noble","Revolutionary","Rookie","Soldier for the Cause","Traveler"]);
    const byName=new Map();
    for(let i=0;i<groups.size();i++){
      const ref=groups.get(i),dict=ctx.lookup(ref,PDFDict),name=dict.lookupMaybe(N("Name"),PDFString,PDFHexString)?.decodeText();
      if(layerNames.has(name))byName.set(name,ref);
    }
    if(byName.has(settings.layer)){
      const target=byName.get(settings.layer),known=new Set(Array.from(byName.values()).map(String));
      for(const [key,extra] of [["OFF",Array.from(byName.values()).filter(r=>String(r)!==String(target))],["ON",[target]]]){
        const old=config.lookupMaybe(N(key),PDFArray),retained=[];
        if(old)for(let i=0;i<old.size();i++)if(!known.has(String(old.get(i))))retained.push(old.get(i));
        config.set(N(key),ctx.obj(retained.concat(extra)));
      }
    }
  }
  if(!settings.name)return;
  // The supplied PDF embeds Bookman Old Style Bold with WinAnsi encoding.
  // Use that resource directly in each original name-field appearance.
  const fontName="BookmanOldStyle,Bold",fontRef=form.acroForm.dict.lookup(N("DR"),PDFDict).lookup(N("Font"),PDFDict).get(N(fontName));
  const font=ctx.lookup(fontRef,PDFDict),widths=font.lookup(N("Widths"),PDFArray),rows=coverNameLayout(settings);
  function glyphByte(ch){
    const code=ch.codePointAt(0),special={"’":146,"‘":145,"–":150,"—":151,"“":147,"”":148};
    return code>=32&&code<=255&&!(code>=127&&code<=159)?code:special[ch]??63;
  }
  const n=x=>String(Math.round(x*1000)/1000);
  for(let i=0;i<20;i++){
    for(const shadow of [true,false]){
      const field=form.getField((shadow?"nms":"nm")+i),dict=field.acroField.dict,row=rows[i];
      if(!row||shadow&&!settings.arched){dict.set(N("V"),PDFHexString.fromText(""));dict.delete(N("AP"));continue;}
      const {ch,size}=row,rect=row.rect.map((v,j)=>v+(shadow?(j%2===0?1.6:-2.8):0));
      const w=rect[2]-rect[0],h=rect[3]-rect[1],color=shadow?"0.78 0.05 0.05":"1 1 1",byte=glyphByte(ch);
      const glyphWidth=widths.lookup(byte,PDFNumber).asNumber()*size/1000,x=(w-glyphWidth)/2,y=h/2-.3515*size;
      dict.set(N("Rect"),ctx.obj(rect));dict.set(N("DA"),PDFString.of("/"+fontName+" "+n(size)+" Tf "+color+" rg"));
      dict.set(N("V"),PDFHexString.fromText(ch));
      const stream=ctx.flateStream("q /Tx BMC BT /"+fontName+" "+n(size)+" Tf "+color+" rg 1 0 0 1 "+n(x)+" "+n(y)+" Tm <"+byte.toString(16).padStart(2,"0")+"> Tj ET EMC Q",{Type:"XObject",Subtype:"Form",FormType:1,BBox:[0,0,w,h],Resources:{Font:{[fontName]:fontRef}}});
      dict.set(N("AP"),ctx.obj({N:ctx.register(stream)}));
    }
  }
}
function drawPlacedArt(canvas,img,settings){
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const scale=(settings.mode==="fill"?Math.max:Math.min)(w/img.naturalWidth,h/img.naturalHeight)*settings.zoom;
  const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
  ctx.drawImage(img,(w-iw)/2+settings.x*w/100,(h-ih)/2+settings.y*h/100,iw,ih);
}
let artDraft=null;
function artEditor(){
  let dialog=el("jluArtEditor");
  if(dialog)return dialog;
  dialog=document.createElement("dialog");dialog.id="jluArtEditor";dialog.className="jlu-art-editor";
  dialog.innerHTML='<div class="jlu-art-editor-head"><strong>Enquadramento da imagem da capa</strong><button type="button" data-art-cancel aria-label="Fechar">×</button></div><div class="jlu-art-editor-body"><canvas width="420" height="594" aria-label="Prévia do enquadramento da imagem"></canvas><div class="jlu-art-options"><p>Ajuste a imagem na proporção da página original. Os painéis da ficha permanecem por cima dela.</p><label>Modo<select data-art-mode><option value="fit">Encaixar — imagem inteira</option><option value="fill">Preencher — sem margens</option></select></label><label>Escala <output data-art-zoom-label></output><input type="range" data-art-zoom min="25" max="300" step="5"></label><label>Posição horizontal<input type="range" data-art-x min="-100" max="100" step="1"></label><label>Posição vertical<input type="range" data-art-y min="-100" max="100" step="1"></label><button type="button" data-art-reset>Centralizar e restaurar escala</button><div class="jlu-art-editor-actions"><button type="button" data-art-cancel>Cancelar</button><button type="button" data-art-apply>Aplicar à capa</button></div></div></div>';
  document.body.appendChild(dialog);
  const q=s=>dialog.querySelector(s);
  function render(){
    if(!artDraft)return;
    const settings={mode:q("[data-art-mode]").value,zoom:Number(q("[data-art-zoom]").value)/100,x:Number(q("[data-art-x]").value),y:Number(q("[data-art-y]").value)};
    artDraft.placement=settings;q("[data-art-zoom-label]").textContent=Math.round(settings.zoom*100)+"%";
    drawPlacedArt(q("canvas"),artDraft.image,settings);
  }
  const preview=q("canvas");let drag=null;
  preview.addEventListener("pointerdown",e=>{if(!artDraft)return;const rect=preview.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:Number(q("[data-art-x]").value),top:Number(q("[data-art-y]").value),w:rect.width,h:rect.height};preview.setPointerCapture(e.pointerId);});
  preview.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;q("[data-art-x]").value=Math.max(-100,Math.min(100,Math.round(drag.left+(e.clientX-drag.x)*100/drag.w)));q("[data-art-y]").value=Math.max(-100,Math.min(100,Math.round(drag.top+(e.clientY-drag.y)*100/drag.h)));render();});
  preview.addEventListener("pointerup",()=>{drag=null;});preview.addEventListener("pointercancel",()=>{drag=null;});
  const full=refElement("button","Prévia da capa completa");full.type="button";q(".jlu-art-options").append(full);
  const fullCanvas=refElement("canvas");fullCanvas.hidden=true;fullCanvas.setAttribute("aria-label","Capa original com imagem enquadrada");q(".jlu-art-options").append(fullCanvas);
  full.onclick=async()=>{const draft=artDraft;if(!draft)return;full.disabled=true;full.textContent="Renderizando o PDF…";let task;
    try{const bytes=await pdfWithArt(draft.data,draft.placement);const lib=nativeLib||await import(PDFJS_BASE+"build/pdf.mjs");lib.GlobalWorkerOptions.workerSrc=PDFJS_BASE+"build/pdf.worker.mjs";task=lib.getDocument({data:bytes,isEvalSupported:false});const doc=await task.promise;const page=await doc.getPage(1),fields=await doc.getFieldObjects(),values=nativeCoverValues();for(const [k,ws] of Object.entries(fields||{})){if(Object.hasOwn(values,k))for(const w of ws)if(w.type==="text")doc.annotationStorage.setValue(w.id,{value:String(values[k]??"")});}
      const vp=page.getViewport({scale:.9});fullCanvas.width=Math.ceil(vp.width);fullCanvas.height=Math.ceil(vp.height);await page.render({canvasContext:fullCanvas.getContext("2d"),viewport:vp,annotationMode:lib.AnnotationMode.ENABLE_STORAGE}).promise;fullCanvas.hidden=false;
    }catch(e){console.warn(e);full.textContent="Falha na prévia. Tentar novamente.";return;}finally{if(task)await task.destroy();full.disabled=false;if(full.textContent==="Renderizando o PDF…")full.textContent="Atualizar prévia da capa";}};
  dialog.addEventListener("input",()=>{fullCanvas.hidden=true;});
  dialog.addEventListener("input",render);
  dialog.addEventListener("change",render);
  dialog.querySelectorAll("[data-art-cancel]").forEach(b=>b.addEventListener("click",()=>dialog.close()));
  q("[data-art-reset]").addEventListener("click",()=>{q("[data-art-zoom]").value=100;q("[data-art-x]").value=0;q("[data-art-y]").value=0;render();});
  q("[data-art-apply]").addEventListener("click",async()=>{
    const draft=artDraft;if(!draft||activeId!==draft.id){dialog.close();return;}
    const sheet=activeSheet(),oldArt=sheet.art,oldPlacement=sheet.artPlacement;
    const apply=q("[data-art-apply]");apply.disabled=true;
    try{
      sheet.art=draft.data;sheet.artPlacement=draft.placement;setPage(1);
      await refreshNativeDocument();persist(true);dialog.close();
    }catch(error){sheet.art=oldArt;sheet.artPlacement=oldPlacement;console.error(error);setStatus("Falha ao aplicar o enquadramento","error");}
    finally{apply.disabled=false;}
  });
  dialog.addEventListener("close",()=>{artDraft=null;});
  return dialog;
}
async function openArtEditor(data,placement,id=activeId){
  const img=await imageFromData(data);
  if(id!==activeId)return;
  const dialog=artEditor();artDraft={data,image:img,placement,id};
  const q=s=>dialog.querySelector(s);
  q("[data-art-mode]").value=placement.mode;
  q("[data-art-zoom]").value=Math.round(placement.zoom*100);
  q("[data-art-x]").value=placement.x;q("[data-art-y]").value=placement.y;
  q("[data-art-zoom-label]").textContent=Math.round(placement.zoom*100)+"%";
  drawPlacedArt(q("canvas"),img,placement);
  const full=dialog.querySelector('canvas[aria-label="Capa original com imagem enquadrada"]');if(full)full.hidden=true;
  if(!dialog.open)dialog.showModal();
}
function adjustExistingArt(){
  const sheet=activeSheet();if(!sheet.art){openArtPicker();return;}
  openArtEditor(sheet.art,artSettings(sheet),sheet.id).catch(e=>{console.error(e);setStatus("Não foi possível abrir o ajuste de imagem","error");});
}
function imageFromData(data){
  return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("Imagem inválida"));img.src=data;});
}
async function pdfWithArt(art,placement=artSettings(activeSheet()),cover=coverSettings(activeSheet())){
  const [original,lib]=await Promise.all([originalPdf(),import(PDFLIB_URL)]);
  // Always prepare the cover numeric widgets, including an uncustomized sheet.
  const pdf=await lib.PDFDocument.load(original.slice(),{updateMetadata:false});
  if(art){
    if(!/^data:image\/(png|jpeg|webp);base64,/i.test(art))throw Error("Formato de imagem não suportado");
    const img=await imageFromData(art),canvas=document.createElement("canvas");
    canvas.height=1684;canvas.width=Math.round(canvas.height*ART_RATIO);drawPlacedArt(canvas,img,placement);
    const embedded=await pdf.embedPng(canvas.toDataURL("image/png"));
    pdf.getForm().getButton("HeroArt").setImage(embedded,lib.ImageAlignment.Center);
  }
  applyOriginalCover(pdf,lib,cover);
  // Clear the baked default appearances without touching the artwork or chrome.
  // The actual values are still supplied through annotationStorage for PDF export.
  const form=pdf.getForm();
  const blank=pdf.context.register(pdf.context.flateStream("",{Type:"XObject",Subtype:"Form",BBox:[0,0,1,1],Resources:{}}));
  for(const name of COVER_NUMERIC_FIELDS){
    const field=form.getTextField(name);
    for(const widget of field.acroField.getWidgets())widget.setNormalAppearance(blank);
  }
  return pdf.save({updateFieldAppearances:false});
}
async function refreshNativeDocument(){
  if(!nativeViewer||!nativeLib||!nativeLinks)return;
  if(nativeReload)return nativeReload.then(()=>{if(nativeArtValue!==artKey(activeSheet()))return refreshNativeDocument();});
  const desired=artKey(activeSheet()),art=activeSheet().art||"",placement=artSettings(activeSheet()),cover=coverSettings(activeSheet());
  if(nativeDoc&&nativeArtValue===desired){nativeSheetId=activeId;syncNativeFields();return;}
  const page=currentPage;
  nativeReload=(async()=>{
    const bytes=await pdfWithArt(art,placement,cover);
    const nextTask=nativeLib.getDocument({data:bytes,isEvalSupported:false,cMapUrl:PDFJS_BASE+"cmaps/",cMapPacked:true,standardFontDataUrl:PDFJS_BASE+"standard_fonts/"});
    let nextDoc,nextFields;
    try{nextDoc=await nextTask.promise;if(nextDoc.numPages!==3)throw Error("PDF inesperado");nextFields=await nextDoc.getFieldObjects();}
    catch(error){await nextTask.destroy();throw error;}
    const oldTask=nativeTask;
    nativeViewer.setDocument(null);nativeLinks.setDocument(null);
    nativeTask=nextTask;nativeDoc=nextDoc;nativeFields=nextFields;nativeArtValue=desired;
    nativeFonts={};nativeSheetId=activeId;currentPage=page;
    syncNativeFields();nativeLinks.setDocument(nativeDoc);nativeViewer.setDocument(nativeDoc);
    if(oldTask)await oldTask.destroy();
  })();
  try{await nativeReload;}finally{nativeReload=null;}
  if(nativeArtValue!==artKey(activeSheet()))await refreshNativeDocument();
}
async function installCoverArtHotspot(){
  if(!editorAllowed())return;
  const doc=nativeDoc,view=nativeViewer?.getPageView(0);
  if(!doc||!view?.div||!view.viewport)return;
  const page=await doc.getPage(1);
  const widget=(await page.getAnnotations()).find(a=>a.fieldName==="Character Art");
  if(!widget||doc!==nativeDoc)return;
  const rect=view.viewport.convertToViewportRectangle(widget.rect);
  let hit=view.div.querySelector(".jlu-pdf-art-hit");
  if(!hit){
    hit=document.createElement("button");hit.type="button";hit.className="jlu-pdf-art-hit";
    hit.title="Clique para substituir a arte do personagem (recomenda-se PNG transparente)";
    hit.setAttribute("aria-label","Inserir ou substituir imagem do personagem");
    hit.addEventListener("click",openArtPicker);view.div.appendChild(hit);
  }
  const {width,height}=view.viewport;
  Object.assign(hit.style,{left:Math.min(rect[0],rect[2])/width*100+"%",top:Math.min(rect[1],rect[3])/height*100+"%",width:Math.abs(rect[2]-rect[0])/width*100+"%",height:Math.abs(rect[3]-rect[1])/height*100+"%"});
}
async function discoverNativeFonts(pageNumber){
  if(pageNumber!==2||!nativeDoc||!nativeLib)return;
  const doc=nativeDoc,page=await doc.getPage(2);
  const ops=await page.getOperatorList();
  if(doc!==nativeDoc)return;
  for(let i=0;i<ops.fnArray.length;i++){
    if(ops.fnArray[i]!==nativeLib.OPS.setFont)continue;
    try{
      const font=page.commonObjs.get(ops.argsArray[i][0]);
      const name=String(font?.name||"")+" "+String(font?.fontFamily||"");
      const key=/Throlacon.?Slant/i.test(name)?"tactics":/Exo.?Extra.?Bold/i.test(name)?"numbers":"";
      if(key&&font.loadedName&&document.fonts.check('10px "'+font.loadedName+'"'))nativeFonts[key]=font.loadedName;
    }catch(e){}
  }
  syncNativeFields();
}
let originalPdfPromise=null;
async function originalPdf(){
  if(pdfOriginal)return pdfOriginal;
  if(originalPdfPromise)return originalPdfPromise;
  originalPdfPromise=(async()=>{
  async function readVerifiedPdf(cacheMode){
    const parts=await Promise.all(Array.from({length:16},async (_,i)=>{
      const res=await fetch("data/jlu-original/part-"+String(i).padStart(2,"0")+".b64",{cache:cacheMode});
      if(!res.ok)throw Error("Parte do PDF indisponível: "+i);
      return (await res.text()).trim();
    }));
    try{
      const binary=atob(parts.join(""));
      const bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
      if(bytes.length===5729109&&hash==="9a85731b155c541119bee1ac30c0c3552311044f62ee171b31a77301bfa5b911")return bytes;
    }catch(error){}
    return null;
  }
  let bytes=await readVerifiedPdf("force-cache");
  if(!bytes&&navigator.onLine)bytes=await readVerifiedPdf("reload");
  if(!bytes)throw Error("Integridade do PDF original não conferida.");
  return pdfOriginal=bytes;
  })().catch(e=>{originalPdfPromise=null;throw e;});
  return originalPdfPromise;
}
async function downloadNativePdf(){
  if(!sheetAvailable())return;
  try{
    await nativeInitPromise;
    await refreshNativeDocument();
    if(!nativeDoc||nativeSheetId!==activeId)throw Error("A ficha ainda não foi carregada.");
    syncNativeFields();
    const bytes=await nativeDoc.saveDocument();
    const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
    const a=document.createElement("a");a.href=url;a.download=(trim(get("HERO NAME"))||"Ficha JLU")+".pdf";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){setStatus("Falha ao exportar PDF","error");console.error(e);}
}
function nativeCoverValues(){
  const f=activeSheet().fields;
  return {"Origin Cover":f.Origin,"Archetype Cover":f.Archetype,"Knowledge Cover":collectLines("KNOWLEDGE"),"Traits Cover":collectLines("TRAIT"),"Powers Cover":collectPowers(),"Limitations Cover":collectLines("LIMITATION"),"Potency Cover":signed(f["Attribute Total 1"]),"Accuracy Cover":signed(f["Attribute Total 2"]),"Agility Cover":signed(f["Attribute Total 3"]),"Resistance Cover":signed(f["Attribute Total 4"]),"Mind Cover":signed(f["Attribute Total 5"]),"Spirit Cover":signed(f["Attribute Total 6"]),"Attack Cover":signed(f["Attack Total"]),"Resolve Cover":f["Resolve Total"],"Defense Cover":f["Defense Total"],"DMG Reduction Cover":f["Damage Reduction"],"PAX Cover Total":f["PAX TOTAL"],"nameDriver":f["HERO NAME"],"tierDriver":f.Tier,"archDriver":f.Archetype};
}
function styleNativeWidget(node,name,w,option){
  const spec=fieldSpec(name);
  const readonly=!editorAllowed()||CALCULATED.has(name)||spec?.readonly||!Object.hasOwn(activeSheet().fields,name);
  if(node.matches("input[type=radio],input[type=checkbox],select"))node.disabled=!!readonly;
  node.classList.add("jlu-pdf-widget");
  if(/^(TRAIT|KNOWLEDGE|LIMITATION) \d+$/i.test(name)||/^(Origin|Archetype) Line \d+$/.test(name)||/^Powers Line /.test(name))node.classList.add("jlu-pdf-line-entry");
  if(name==="Damage Mod")node.classList.add("jlu-pdf-damage-mod");
  node.closest("section")?.classList.add("jlu-pdf-widget-section");
  if(name==="Damage Dice"||["Tired","Wounded","Defeated"].includes(name))node.classList.add("jlu-pdf-native-toggle");
  if(name==="Damage Dice"){node.classList.add("jlu-pdf-dice");node.closest("section")?.classList.add("jlu-pdf-dice-section");node.setAttribute("aria-label",String(option));}
  if(/^(Origin|Archetype|Knowledge|Traits|Powers|Limitations) Cover$/.test(name)){node.classList.add("jlu-pdf-cover-summary");node.closest("section")?.classList.add("jlu-pdf-cover-summary-section");}
  if(["Tired","Wounded","Defeated"].includes(name))node.classList.add("jlu-pdf-condition");
  node.classList.toggle("jlu-pdf-readonly",!!readonly);
  if(node.matches("input:not([type=radio]):not([type=checkbox]),textarea")||(w.type==="text"&&node.matches("div,span"))){
    node.readOnly=!!readonly;
    if(/^(Tactics|Inspire) (Field|Roll)/.test(name)){
      node.classList.add("jlu-pdf-tactics");
      if(name.endsWith("Roll")){node.classList.add("jlu-pdf-roll");node.closest("section")?.classList.add("jlu-pdf-roll-section");}
      else {node.classList.add("jlu-pdf-effect");node.closest("section")?.classList.add("jlu-pdf-effect-section");}
      if(nativeFonts.tactics){node.style.setProperty("font-family",'"'+nativeFonts.tactics+'"',"important");node.style.setProperty("font-style","normal","important");node.style.setProperty("font-weight","normal","important");}
    }else if(/^(Attribute |Attack |Defense |Block |Dodge |Resolve |Damage |Accuracy Mod|Resistance Mod|Agility Mod|PAX |Powers PAX|TRAIT COST|KNOWLEDGE COST)/.test(name)&&!node.matches("textarea")){
      node.classList.add("jlu-pdf-number");
      if(nativeFonts.numbers){node.style.setProperty("font-family",'"'+nativeFonts.numbers+'"',"important");node.style.setProperty("font-weight","normal","important");}
    }
  }
  if(node.type==="radio"&&(name==="Damage Stat"||name==="Tier")){
    const label=name==="Damage Stat"?["POTÊNCIA","PRECISÃO","AGILIDADE","RESISTÊNCIA","MENTE","ESPÍRITO"][Number(option)-1]:option;
    if(label){
      node.classList.add("jlu-pdf-selector");
      node.classList.add(name==="Tier"?"jlu-pdf-tier":"jlu-pdf-damage-stat");
      if(name==="Tier")node.closest("section")?.classList.add("jlu-pdf-tier-section");
      node.setAttribute("aria-label",label);
      node.title=label;
      node.dataset.label=label;
    }
  }
}
function fitNativeText(node){
  const tactics=node.classList.contains("jlu-pdf-tactics"),line=node.classList.contains("jlu-pdf-line-entry"),cover=node.classList.contains("jlu-pdf-cover-summary");
  if(!tactics&&!line&&!cover)return;
  const page=node.closest(".page"),section=node.closest("section");
  const scale=(page?.clientWidth||595.276)/595.276;
  const width=section?.clientWidth||node.clientWidth;
  if(!width||!scale)return;
  const roll=node.classList.contains("jlu-pdf-roll");
  const maxSize=(roll?8:tactics?9:cover?11:9)*scale;
  node.style.setProperty("font-size",maxSize+"px","important");
  const ctx=fitNativeText.ctx||(fitNativeText.ctx=document.createElement("canvas").getContext("2d"));
  const style=getComputedStyle(node);
  ctx.font=style.fontStyle+" "+style.fontWeight+" "+maxSize+"px "+style.fontFamily;
  const value=node.value??node.textContent??"";
  const available=Math.max(1,width-4*scale);
  if(cover){
    const height=section?.clientHeight||node.clientHeight;
    let size=maxSize;
    function linesAt(s){ctx.font=style.fontStyle+" "+style.fontWeight+" "+s+"px "+style.fontFamily;let lines=0;for(const paragraph of value.split("\n")){let row="";for(const word of paragraph.split(/\s+/)){const next=row?row+" "+word:word;if(ctx.measureText(next).width>available&&row){lines++;row=word;}else row=next;}lines+=Math.max(1,Math.ceil(ctx.measureText(row).width/available));}return lines;}
    while(size>4*scale&&linesAt(size)*size*1.1>height-3*scale)size-=.5*scale;
    node.style.setProperty("font-size",size+"px","important");return;
  }
  const measured=ctx.measureText(value).width;
  if(measured>available)node.style.setProperty("font-size",Math.max(3*scale,maxSize*available/measured)+"px","important");
}
/* AcroForm widget IDs from the unmodified official PDF. Never assume
   getFieldObjects() has the same ordering as the geometry schema. */
const NATIVE_RADIO_OPTIONS={
  Tier:{"378R":"E","373R":"D","375R":"C","377R":"B","380R":"A","386R":"S"},
  "Damage Dice":{"366R":"D6","369R":"D8","381R":"D12"},
  "Damage Stat":{"401R":"1","408R":"2","411R":"3","409R":"4","406R":"5","412R":"6"}
};
function nativeOption(name,w,widgets=[]){
  const known=NATIVE_RADIO_OPTIONS[name],id=String(w?.id||"");
  if(known&&Object.hasOwn(known,id))return known[id];
  const allowed=known?Object.values(known):null;
  const direct=[w?.buttonValue,w?.exportValue,...(Array.isArray(w?.exportValues)&&w.exportValues.length===1?w.exportValues:[])].filter(v=>v!=null&&v!=="Off"&&v!=="on");
  const match=direct.find(v=>!allowed||allowed.includes(String(v)));
  if(match!=null)return String(match);
  const idx=widgets.indexOf(w);
  const fallback=fieldSpec(name)?.widgets?.[idx]?.option;
  return fallback??"Yes";
}
// PDF.js can paint readonly widgets into the canvas instead of rendering a form
// control. Explicitly overlay the calculated value using the official widget rectangle.
function syncCalculatedOverlay(name,w,value){
 if(!CALCULATED.has(name)&&!fieldSpec(name)?.readonly)return;
 const host=el("jluSheetPageHost");
 if(!host||!w.id)return;
 const sections=host.querySelectorAll('.annotationLayer section[data-annotation-id="'+CSS.escape(w.id)+'"]');
 for(const section of sections){
  let overlay=section.querySelector(".jlu-calculated-live");
  if(!overlay){overlay=document.createElement("span");overlay.className="jlu-calculated-live";overlay.setAttribute("aria-label",name);section.appendChild(overlay);}
  overlay.textContent=value;
  section.classList.add("jlu-calculated-live-section");
  const special=/^(Tactics|Inspire) (Field|Roll)/.test(name);
  overlay.classList.toggle("jlu-calculated-tactics",special);
  overlay.classList.toggle("jlu-calculated-roll",special&&name.endsWith("Roll"));
 }
 // If PDF.js does not create a section for a readonly field, use its rect.
 const spec=fieldSpec(name),pageNo=spec?.page;
 if(sections.length){
  for(const stale of host.querySelectorAll('[data-jlu-calculated-id="'+CSS.escape(w.id)+'"]'))stale.remove();
  return;
 }
 if(!pageNo||!spec?.widgets?.length)return;
 const page=host.querySelector('.page[data-page-number="'+pageNo+'"]');
 if(!page)return;
 const layer=page.querySelector(".annotationLayer");
 if(!layer)return;
 const widget=spec.widgets[0];
 let overlay=layer.querySelector('[data-jlu-calculated-id="'+CSS.escape(w.id)+'"]');
 if(!overlay){overlay=document.createElement("span");overlay.className="jlu-calculated-live jlu-calculated-fallback";overlay.dataset.jluCalculatedId=w.id;overlay.setAttribute("aria-label",name);layer.appendChild(overlay);}
 Object.assign(overlay.style,{left:widget.left+"%",top:widget.top+"%",width:widget.width+"%",height:widget.height+"%"});
 overlay.textContent=value;
 const special=/^(Tactics|Inspire) (Field|Roll)/.test(name);
 overlay.classList.toggle("jlu-calculated-tactics",special);
 overlay.classList.toggle("jlu-calculated-roll",special&&name.endsWith("Roll"));
}
// Cover coordinates are percentages of the original PDF page, not points.
// Render the live summary independently of readonly AcroForm appearances.
const COVER_NUMERIC_FIELDS=new Set(["Potency Cover","Accuracy Cover","Agility Cover","Resistance Cover","Mind Cover","Spirit Cover","Attack Cover","Resolve Cover","Defense Cover","DMG Reduction Cover","PAX Cover Total"]);
function syncLiveCover(values){
 const page=el("jluSheetPageHost")?.querySelector('.page[data-page-number="1"]');
 if(!page||!schema?.cover)return;
 let layer=page.querySelector(".jlu-cover-live-layer");
 if(!layer){layer=document.createElement("div");layer.className="jlu-cover-live-layer";page.appendChild(layer);}
 for(const [name,rect] of Object.entries(schema.cover)){
  if(!name.endsWith(" Cover")&&name!=="PAX Cover Total")continue;
  if(!Object.hasOwn(values,name))continue;
  let node=layer.querySelector('[data-cover-field="'+CSS.escape(name)+'"]');
  if(!node){node=document.createElement("span");node.dataset.coverField=name;node.className="jlu-cover-live";node.setAttribute("aria-label",name);layer.appendChild(node);}
  const summary=/^(Origin|Archetype|Knowledge|Traits|Powers|Limitations) Cover$/.test(name);
  node.classList.toggle("jlu-cover-live-summary",summary);
  Object.assign(node.style,{left:rect.left+"%",top:rect.top+"%",width:rect.width+"%",height:rect.height+"%"});
  node.textContent=String(values[name]??"");
  const scale=page.clientWidth/schema.pageWidth;
  if(summary){let size=10*scale;node.style.fontSize=size+"px";while(size>4*scale&&node.scrollHeight>node.clientHeight+1){size-=.5*scale;node.style.fontSize=size+"px";}}
  else {
   const large=["Resolve Cover","Defense Cover","DMG Reduction Cover"].includes(name);
   node.style.fontSize=(large?19:16)*scale+"px";
   node.style.fontFamily=nativeFonts.numbers?'"'+nativeFonts.numbers+'",Exo,Arial,sans-serif':"Exo,Arial,sans-serif";
  }
 }
}
function syncNativeFields(){
 if(roleChanging||!nativeDoc||!nativeFields||nativeSheetId!==activeId)return;
 const values=Object.assign({},nativeCoverValues(),activeSheet().fields);
 const host=el("jluSheetPageHost"),nodesById=new Map();
 if(host)host.querySelectorAll("[data-element-id]").forEach(node=>{const id=node.dataset.elementId;let list=nodesById.get(id);if(!list){list=[];nodesById.set(id,list);}list.push(node);});
 syncLiveCover(values);
 for(const [name,widgets] of Object.entries(nativeFields)){
  if(!Object.hasOwn(values,name))continue;
  const value=String(values[name]??"");
  for(const w of widgets){
   if(!w.id||!["text","checkbox","radiobutton","combobox","listbox"].includes(w.type))continue;
   const button=w.type==="checkbox"||w.type==="radiobutton";
   const option=nativeOption(name,w,widgets),selected=value===String(option);
   nativeDoc.annotationStorage.setValue(w.id,{value:button?selected:value});
   if(COVER_NUMERIC_FIELDS.has(name)){
    const coverPage=el("jluSheetPageHost")?.querySelector('.page[data-page-number="1"]');
    if(coverPage)for(const section of coverPage.querySelectorAll('.annotationLayer section[data-annotation-id="'+CSS.escape(w.id)+'"]'))section.classList.add("jlu-cover-native-number-hidden");
   }
   const nodes=nodesById.get(w.id)||[];
   for(const node of nodes){
    styleNativeWidget(node,name,w,option);
    if(button&&node.matches("input")){node.dataset.jluOption=String(option);node.value=String(option);node.checked=selected;}
    else if(document.activeElement===node&&!node.readOnly&&!CALCULATED.has(name))continue;
    else if(node.matches("input,textarea,select"))node.value=value;
    else if(w.type==="text"&&node.matches("div,span"))node.textContent=value;
    fitNativeText(node);
   }
   if(!button&&/^(Attribute Total [1-6]|Resolve Total|Attack Total|Defense Total|Block Total|Dodge Total|Damage Total)$/.test(name))syncCalculatedOverlay(name,w,value);
  }
 }
}
function nativeChange(event){
  if(!editorAllowed()){syncNativeFields();return;}
  const node=event.target;
  if(!node.matches("input,textarea,select")||!node.name||nativeSheetId!==activeId)return;
  if(!Object.hasOwn(activeSheet().fields,node.name)||CALCULATED.has(node.name)||fieldSpec(node.name)?.readonly)return;
  if(node.type==="radio"&&!node.checked)return;
  const widget=(nativeFields?.[node.name]||[]).find(w=>w.id===node.dataset.elementId);
  const option=node.dataset.jluOption||nativeOption(node.name,widget,nativeFields?.[node.name]||[]);
  const value=node.type==="radio"||node.type==="checkbox"?(node.checked?option:"Off"):node.value;
  set(node.name,value);
  fitNativeText(node);
}
let nativeRuntimePromise=null;
function prepareNativeRuntime(){
  if(!nativeRuntimePromise)nativeRuntimePromise=(async()=>{
    const style=new Promise((resolve,reject)=>{
      const existing=el("jluPdfViewerStyles");
      if(existing){resolve();return;}
      const link=document.createElement("link");link.id="jluPdfViewerStyles";link.rel="stylesheet";link.href=PDFJS_BASE+"web/pdf_viewer.css";
      link.onload=resolve;link.onerror=()=>{link.remove();reject(Error("Estilos do PDF indisponíveis"));};
      document.head.appendChild(link);
    });
    const modules=import(PDFJS_BASE+"build/pdf.mjs").then(async lib=>{
      globalThis.pdfjsLib=lib;
      lib.GlobalWorkerOptions.workerSrc=PDFJS_BASE+"build/pdf.worker.mjs";
      return [lib,await import(PDFJS_BASE+"web/pdf_viewer.mjs")];
    });
    const [, , pair]=await Promise.all([style,originalPdf(),modules,import(PDFLIB_URL)]);
    return pair;
  })().catch(error=>{nativeRuntimePromise=null;throw error;});
  return nativeRuntimePromise;
}
async function initNative(){
  const host=el("jluSheetPageHost");
  if(!host)return;
  if(!nativeViewer){
    host.innerHTML="<p class='jlu-native-loading'>Carregando o PDF original…</p>";
    const [lib,view]=await prepareNativeRuntime();nativeLib=lib;
    host.replaceChildren();
    const container=document.createElement("div");container.className="jlu-native-container";
    const viewer=document.createElement("div");viewer.className="pdfViewer";container.appendChild(viewer);host.appendChild(container);
    nativeBus=new view.EventBus();
    const links=new view.PDFLinkService({eventBus:nativeBus});nativeLinks=links;
    nativeViewer=new view.PDFViewer({container,viewer,eventBus:nativeBus,linkService:links,annotationMode:lib.AnnotationMode.ENABLE_FORMS,textLayerMode:0,imageResourcesPath:PDFJS_BASE+"web/images/"});
    links.setViewer(nativeViewer);
    nativeBus.on("annotationlayerrendered",e=>{syncNativeFields();if(e.pageNumber===1)installCoverArtHotspot().catch(console.warn);});
    nativeBus.on("pagerendered",e=>{syncNativeFields();if(e.pageNumber===1)installCoverArtHotspot().catch(console.warn);else if(e.pageNumber===2)discoverNativeFonts(2).catch(console.warn);});
    nativeBus.on("scalechanging",()=>requestAnimationFrame(()=>{document.querySelectorAll(".jlu-pdf-tactics,.jlu-pdf-line-entry,.jlu-pdf-cover-summary").forEach(fitNativeText);installCoverArtHotspot().catch(console.warn);}));
    nativeBus.on("pagechanging",e=>{currentPage=e.pageNumber;updatePageButtons();if(currentPage===1&&!nativeReload&&nativeDoc&&nativeArtValue!==artKey(activeSheet()))scheduleCoverRefresh();});
    nativeBus.on("pagesinit",()=>{applyZoom();nativeViewer.currentPageNumber=currentPage;});
    container.addEventListener("input",nativeChange);
    container.addEventListener("change",nativeChange);
    container.addEventListener("focusin",e=>refTrack(e.target));
    container.addEventListener("input",e=>refTrack(e.target));
    container.addEventListener("dblclick",async e=>{
      const field=e.target?.name,kind=refKind(field);
      if(!kind||!trim(get(field)))return;
      const sheetId=activeId;refTrack(e.target);
      // Visitors do not prefetch the rules catalogue. Load it on first consultation.
      try{await loadReference();if(!roleChanging&&sheetId===activeId&&contextualReference(get(field),kind)){referenceField=field;openReference(true);}}catch(error){setStatus("Não foi possível carregar o catálogo de regras","error");}
    });
    container.addEventListener("focusout",e=>{if(e.target.matches("input,textarea,select"))fitNativeText(e.target);});
    await refreshNativeDocument();
  }
  nativeSheetId=activeId;syncNativeFields();updatePageButtons();
}
let nativeInitPromise=null;
function renderPage(){
  if(!sheetAvailable())return;
  if(!nativeInitPromise)nativeInitPromise=initNative().catch(error=>{
    console.error(error);nativeInitPromise=null;nativeViewer=null;nativeDoc=null;
    const host=el("jluSheetPageHost");if(host)host.textContent="Não foi possível abrir a ficha original. Reabra a aba para tentar novamente.";
    setStatus("Falha ao carregar PDF original","error");
  });
  nativeInitPromise.then(async()=>{if(nativeViewer){if(!nativeDoc||nativeReload||currentPage===1)await refreshNativeDocument();nativeSheetId=activeId;syncNativeFields();nativeViewer.currentPageNumber=currentPage;updatePageButtons();}}).catch(error=>{console.error(error);setStatus("Falha ao atualizar a arte da ficha","error");});
}
let coverRefreshTimer=null;
function scheduleCoverRefresh(){
  clearTimeout(coverRefreshTimer);
  coverRefreshTimer=setTimeout(()=>{
    if(currentPage!==1||!nativeViewer||!nativeDoc||nativeArtValue===artKey(activeSheet()))return;
    refreshNativeDocument().catch(e=>{console.error(e);setStatus("Falha ao atualizar a capa","error");});
  },180);
}
function renderCover(){syncNativeFields();if(currentPage===1&&nativeDoc&&nativeArtValue!==artKey(activeSheet()))scheduleCoverRefresh();}
function collectLines(prefix){
  var f=activeSheet().fields,out=[];
  for(var i=1;i<=9;i++){var key=prefix+" "+i;if(prefix==="TRAIT"&&i===9)key="Trait 9";if(prefix==="KNOWLEDGE"&&i===9)key="Knowledge 9";if(prefix==="LIMITATION"&&i===9)key="Limitation 9";if(trim(f[key]))out.push(trim(f[key]));}
  return out.join(prefix==="LIMITATION"?"\n":", ");
}
function collectPowers(){var f=activeSheet().fields,out=[];["Powers Line 1","Powers Line 2"].concat(Array.from({length:29},function(_,i){return "Powers Line 3."+i;})).forEach(function(k){if(trim(f[k]))out.push(trim(f[k]));});return out.join(", ");}


// Fichas compartilhadas: o navegador mantém rascunhos e backups; o servidor
// é a autoridade da publicação. Nenhuma ficha local é publicada implicitamente.
let sharedRows=[],sharedBusy=false,sharedListRequest=null,sharedListState="idle",sharedLastCheck=0,sharedListFailure="",sharedOpenFailure="";
const SHARED_REVALIDATE_MS=60000;
function sharedBackend(){return window.TerraOmegaApp?.backend;}
// User-facing codes are bounded and safe to share: do not expose payloads,
// tokens, raw exceptions, GitHub details or URLs containing query parameters.
function sharedProblem(code){const e=Error("Consulta JLU não concluída");e.code=code;return e;}
function sharedFailureDetail(error,online=navigator.onLine){
 const status=Number(error?.status);
 if(status===401||status===403)return "Acesso à consulta recusado. Confira o endereço oficial e tente novamente. (HTTP "+status+")";
 if(status===404)return "A publicação não foi encontrada. Atualize a lista. (HTTP 404)";
 if(status===409)return "A revisão mudou. Atualize a lista antes de abrir novamente. (HTTP 409)";
 if(status===429)return "Muitas consultas em pouco tempo. Aguarde um momento e tente novamente. (HTTP 429)";
 if(status>=500&&status<=599)return "O servidor da biblioteca está temporariamente indisponível. Tente novamente. (HTTP "+status+")";
 if(status>=400&&status<=499)return "A solicitação foi recusada. Tente atualizar a lista. (HTTP "+status+")";
 if(error?.code==="JLU_CONFIG")return "O endereço do serviço não foi configurado. Abra o site oficial. (JLU-CONFIG)";
 if(error?.code==="JLU_RESPONSE")return "O servidor retornou uma resposta inesperada. Tente novamente. (JLU-RESPOSTA)";
 if(online===false)return "Sem conexão com a internet. Reconecte-se e atualize a lista. (JLU-OFFLINE)";
 if(error?.code==="JLU_TIMEOUT")return "O serviço demorou para responder. Tente novamente. (JLU-TEMPO)";
 if(error?.name==="TypeError"||error?.name==="NetworkError"||error?.name==="AbortError")return "Não foi possível alcançar o serviço. Pode ser conexão ou bloqueio do navegador. Tente pelo endereço oficial. (JLU-REDE)";
 return "Falha inesperada na consulta. Tente novamente. (JLU-CONSULTA)";
}
async function sharedPublicRequest(path){
 const backend=sharedBackend();
 if(typeof backend?.request!=="function"||(typeof backend.isConfigured==="function"&&!backend.isConfigured()))throw sharedProblem("JLU_CONFIG");
 if(navigator.onLine===false)throw sharedProblem("JLU_OFFLINE");
 const controller=typeof AbortController==="function"?new AbortController():null;
 const timer=controller?setTimeout(()=>controller.abort(),20000):null;
 try{
  const data=await backend.request(path,{method:"GET",cache:"no-store",...(controller?{signal:controller.signal}:{})},false);
  if(controller?.signal.aborted)throw sharedProblem("JLU_TIMEOUT");
  return data;
 }catch(error){if(controller?.signal.aborted)throw sharedProblem("JLU_TIMEOUT");throw error;}
 finally{if(timer!==null)clearTimeout(timer);}
}
function sharedMessage(message){const n=el("jluSharedStatus");if(n)n.textContent=message;}
function sharedControls(){
 const select=el("jluSharedSelect"),pub=el("jluSharedPublish"),remove=el("jluSharedRemove"),open=el("jluSharedOpen");
 if(!select)return;
 const auth=editorAllowed(),s=activeSheet();
 if(pub){pub.hidden=!auth;pub.disabled=sharedBusy||!s;}
 if(remove){remove.hidden=!auth;remove.disabled=sharedBusy||!select.value;}
 if(open)open.disabled=sharedBusy||!select.value;
}
async function refreshShared(){
 if(sharedListRequest)return sharedListRequest;
 const select=el("jluSharedSelect");if(!select)return false;
 sharedLastCheck=Date.now();sharedListState="loading";
 sharedListRequest=(async()=>{
 try{
  const data=await sharedPublicRequest("/api/jlu-sheets");
  if(!Array.isArray(data?.items))throw sharedProblem("JLU_RESPONSE");
  sharedRows=data.items.filter(r=>r&&typeof r.id==="string"&&/^jlu-[a-z0-9-]{5,100}$/.test(r.id)&&typeof r.title==="string");
  sharedListState="ready";sharedListFailure="";
  const previous=select.value;select.replaceChildren(new Option("Selecione uma ficha publicada",""));
  for(const r of sharedRows.slice().sort((a,b)=>b.updatedAt-a.updatedAt))select.add(new Option(r.title+(r.hero&&r.hero!==r.title?" · "+r.hero:""),r.id));
  if(sharedRows.some(r=>r.id===previous))select.value=previous;
  sharedMessage(sharedRows.length?sharedRows.length+" ficha(s) oficial(is) publicada(s).":"Nenhuma ficha publicada pelo Mestre.");
 }catch(e){sharedListState="error";sharedListFailure=sharedFailureDetail(e);sharedMessage("Biblioteca oficial indisponível. "+sharedListFailure+(sharedRows.length?" Exibindo a última lista desta visita.":""));}
 sharedControls();return sharedListState==="ready";
 })().finally(()=>{sharedListRequest=null;});
 return sharedListRequest;
}
// Revalidate when returning to the JLU screen or recovering connectivity.
// Never reload the PDF, replace drafts or request the library while hidden.
function refreshSharedOnReturn(event){
 if(document.hidden||navigator.onLine===false||sharedBusy||!el("sub-capa-ficha")?.classList.contains("active"))return;
 if(event.type!=="online"&&Date.now()-sharedLastCheck<SHARED_REVALIDATE_MS)return;
 const gallery=el("jluPublicGallery");
 if(gallery?.open&&typeof gallery._refreshPublicLibrary==="function")gallery._refreshPublicLibrary();
 else refreshShared();
}
async function openShared(requestedId){
 sharedOpenFailure="";
 const id=typeof requestedId==="string"?requestedId:el("jluSharedSelect")?.value;if(!/^jlu-[a-z0-9-]{5,100}$/.test(id||"")||sharedBusy)return false;
 const existing=editorMode?state.items.find(s=>s.id===id):null;
 if(existing&&!confirm("Já existe uma cópia local dessa ficha. Substituí-la pela versão pública? Exporte o backup antes se necessário."))return false;
 sharedBusy=true;sharedControls();sharedMessage("Carregando a ficha pública…");setStatus("Carregando ficha pública…","working");
 try{
  const data=await sharedPublicRequest("/api/jlu-sheets?id="+encodeURIComponent(id));
  if(!data?.sheet||data.sheet.id!==id||!data.revision||!data.sheet.fields||typeof data.sheet.fields!=="object")throw sharedProblem("JLU_RESPONSE");
  if(roleChanging)return false;
  if(saveTimer&&editorMode)persist(true);
  const incoming=clone(data.sheet);incoming.sharedRevision=data.revision;
  if(incoming.publicDossier&&!isPublicDossier(incoming.publicDossier))delete incoming.publicDossier;
  if(editorMode){
    if(!editorAllowed())return false;
    state.items=state.items.filter(s=>s.id!==id);state.items.push(incoming);activeId=id;recalc();persist(true);
  }else{
    // Public consultation: in-memory published record, no local state or recalculation.
    // Empty missing schema fields so a previous record's values cannot survive a switch.
    incoming.fields=Object.assign(Object.fromEntries(schema.fields.map(f=>[f.name,""])),incoming.fields);
    state={version:1,items:[incoming]};activeId=id;publicSheetLoaded=true;
    setStatus("Versão oficial publicada · somente leitura","saved");
  }
  el("jluSharedSelect").value=id;updateSheetRole();renderPage();renderBudget();renderMobileEditor();updateReferenceHint();
  sharedMessage(editorMode?"Versão publicada aberta como rascunho administrativo.":"Ficha oficial aberta em modo de leitura.");return true;
 }catch(e){sharedOpenFailure=sharedFailureDetail(e);sharedMessage("Não foi possível abrir a ficha oficial. "+sharedOpenFailure);setStatus("Não foi possível abrir a ficha pública","error");return false;}
 finally{sharedBusy=false;sharedControls();}
}
async function publishShared(){
 const s=activeSheet(),backend=sharedBackend();if(!s||!editorAllowed()||!backend?.isAuthenticated()||sharedBusy)return;
 if(!confirm("Publicar esta ficha completa para todos os visitantes, incluindo identidade, anotações e arte? Não publique informações secretas do Mestre. A versão local será mantida."))return;
 if(saveTimer)persist(true);
 const snapshot=clone(s),expectedRevision=s.sharedRevision||null;
 if(snapshot.publicDossier&&!isPublicDossier(snapshot.publicDossier)){sharedMessage("Vínculo de dossiê inválido ou não público. Revise o vínculo antes de publicar.");return;}
 delete snapshot.sharedRevision;
 sharedBusy=true;sharedControls();sharedMessage("Publicando ficha…");
 try{
  const data=await backend.request("/api/jlu-sheets",{method:"POST",body:{sheet:snapshot,expectedRevision,confirmPublic:true}});
  if(!data.item?.revision)throw Error("Publicação não confirmada.");
  const current=state.items.find(x=>x.id===s.id);
  if(current){current.sharedRevision=data.item.revision;persist(true);}
  // POST acknowledged a durable server revision. A separate anonymous read
  // must confirm that this exact revision reached the public library.
  let verified=await refreshShared();
  if(verified&&!sharedRows.some(r=>r.id===s.id&&r.revision===data.item.revision))verified=await refreshShared();
  const visible=verified&&sharedRows.some(r=>r.id===s.id&&r.revision===data.item.revision);
  if(sharedRows.some(r=>r.id===s.id))el("jluSharedSelect").value=s.id;
  sharedMessage(visible?"Ficha publicada e confirmada na biblioteca pública.":"Ficha salva no servidor, mas a biblioteca pública ainda não confirmou esta revisão. Atualize a lista antes de republicar.");
 }catch(e){sharedMessage("Não publicada: "+e.message+" A ficha local permanece salva.");}
 finally{sharedBusy=false;sharedControls();}
}
async function removeShared(){
 const id=el("jluSharedSelect")?.value,row=sharedRows.find(r=>r.id===id);
 if(!row||!editorAllowed()||!sharedBackend()?.isAuthenticated()||sharedBusy)return;
 if(!confirm("Retirar esta ficha da biblioteca pública? As cópias locais já baixadas não serão apagadas."))return;
 sharedBusy=true;sharedControls();
 try{
  await sharedBackend().request("/api/jlu-sheets",{method:"DELETE",body:{id,expectedRevision:row.revision}});
  const local=state.items.find(s=>s.id===id);if(local){delete local.sharedRevision;persist(true);}
  const verified=await refreshShared();sharedMessage(verified&&!sharedRows.some(r=>r.id===id)?"Ficha retirada da biblioteca pública.":"Retirada salva no servidor, mas a biblioteca pública ainda não confirmou. Atualize a lista.");
 }catch(e){sharedMessage("Não removida: "+e.message);}
 finally{sharedBusy=false;sharedControls();}
}
// Read only the public index or local metadata for browsing. No PDF/art requests per card.
function libraryFilterRows(rows,query,tier,sort){
 const q=refNorm(query);
 return rows.filter(r=>(!tier||r.tier===tier)&&(!q||refNorm([r.title,r.hero,r.dossier,r.tier].join(" ")).includes(q))).slice().sort((a,b)=>sort==="recent"?(Number(b.updatedAt)||0)-(Number(a.updatedAt)||0):String(a.hero||a.title).localeCompare(String(b.hero||b.title),"pt-BR"));
}
function publicGallery(){
 const d=reportDialog("jluPublicGallery","Biblioteca de fichas oficiais JLU"),h=d.querySelector(".jlu-tool-body");
 h.replaceChildren();
 const intro=refElement("p",editorMode?"Fichas oficiais publicadas. Ao abrir, o Mestre pode preparar uma revisão não publicada.":"Consulte a versão publicada pelo Mestre. As fichas são somente leitura.","jlu-library-description");
 const controls=refElement("div",undefined,"jlu-library-filters"),filter=refElement("input");
 filter.type="search";filter.placeholder="Pesquisar personagem ou ficha";filter.setAttribute("aria-label","Pesquisar fichas públicas");
 const tier=refElement("select");tier.setAttribute("aria-label","Filtrar por Tier");tier.append(new Option("Todos os Tiers",""),...["E","D","C","B","A","S"].map(t=>new Option("Tier "+t,t)));
 const sort=refElement("select");sort.setAttribute("aria-label","Ordenar fichas");sort.append(new Option("Nome (A–Z)","name"),new Option("Recentes","recent"));
 const refresh=refElement("button","Atualizar lista");refresh.type="button";controls.append(filter,tier,sort,refresh);
 const status=refElement("p",undefined,"jlu-library-status");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const list=refElement("div",undefined,"jlu-public-gallery"),more=refElement("button","Mostrar mais fichas");more.type="button";more.hidden=true;
 h.append(intro,controls,status,list,more);
 let limit=24,opening=false,openNotice="";
 function draw(){
  refresh.disabled=opening||sharedListState==="loading";
  const rows=libraryFilterRows(sharedRows,filter.value,tier.value,sort.value);
  list.replaceChildren();
  const loading=sharedListState==="loading",failed=sharedListState==="error";
  status.textContent=openNotice||(loading?"Atualizando biblioteca…":failed?"Não foi possível atualizar a biblioteca. "+sharedListFailure+(sharedRows.length?" Exibindo a última lista desta visita; abrir exige conexão.":""):rows.length+" ficha(s) encontrada(s).");
  for(const r of rows.slice(0,limit)){
   const card=refElement("section",undefined,"jlu-public-card"),title=r.hero||r.title;
   card.append(refElement("h3",title),refElement("p",r.tier?"Tier "+r.tier:"Tier não informado","jlu-library-tier"));
   if(r.title&&r.title!==title)card.append(refElement("p",r.title,"jlu-library-subtitle"));
   const actions=refElement("div",undefined,"jlu-library-actions"),open=refElement("button",editorMode?"Abrir para revisão":"Abrir ficha oficial","jlu-library-primary");open.type="button";open.disabled=opening;
   open.onclick=async()=>{if(opening||sharedBusy)return;opening=true;openNotice="Abrindo "+title+"…";draw();const ok=await openShared(r.id);opening=false;openNotice=ok?"":(sharedOpenFailure?"Não foi possível abrir a ficha. "+sharedOpenFailure:"Abertura cancelada.");if(ok&&d.open)d.close();else if(d.open)draw();};actions.append(open);
   if(r.dossier&&isPublicDossier(r.dossier)){const link=refElement("button","Ver dossiê");link.type="button";link.disabled=opening;link.onclick=()=>{d.close();window.TerraOmegaApp.characters.open(r.dossier);};actions.append(link);}
   card.append(actions);list.append(card);
  }
  if(!rows.length&&!loading&&!failed)list.append(refElement("p","Nenhuma ficha pública encontrada."));
  more.hidden=rows.length<=limit;more.disabled=opening;
 }
 function search(){limit=24;openNotice="";draw();}
 async function update(){openNotice="";const pending=refreshShared();draw();await pending;if(d.open)draw();}
 filter.oninput=search;tier.onchange=search;sort.onchange=search;refresh.onclick=update;more.onclick=()=>{limit+=24;draw();};
 d._refreshPublicLibrary=update;
 if(!d.open)d.showModal();update();
}
function bindShared(){
 const toolbar=el("jluSheetSelect")?.closest(".jlu-sheet-toolbar");if(!toolbar||el("jluSharedSelect"))return;
 const host=document.createElement("div");host.className="jlu-reference-bar";
 host.innerHTML='<div id="jluSharedOptions" class="jlu-official-select"><label><span>Fichas oficiais publicadas</span> <select id="jluSharedSelect" aria-label="Fichas compartilhadas"><option value="">Carregando…</option></select></label><button id="jluSharedOpen" type="button">Abrir ficha oficial</button><button id="jluSharedRefresh" type="button">Atualizar lista</button><button id="jluSharedPublish" type="button" data-jlu-editor-only hidden>Salvar e publicar ficha</button><button id="jluSharedRemove" type="button" data-jlu-editor-only hidden>Retirar publicação</button></div><span id="jluSharedStatus" role="status" aria-live="polite"></span>';
 host.classList.add("jlu-shared-library-bar");toolbar.before(host);
 const library=refElement("button","Biblioteca oficial");library.id="jluPublicGalleryOpen";library.type="button";
 toolbar.querySelector(".jlu-sheet-main-actions").prepend(library);
 el("jluSharedOpen").onclick=openShared;el("jluSharedRefresh").onclick=refreshShared;el("jluPublicGalleryOpen").onclick=publicGallery;
 el("jluSharedPublish").onclick=publishShared;el("jluSharedRemove").onclick=removeShared;
 el("jluSharedSelect").onchange=sharedControls;
 document.addEventListener("terra-omega:auth-changed",handleSheetAuthChange);
 window.addEventListener("focus",refreshSharedOnReturn);
 window.addEventListener("online",refreshSharedOnReturn);
 document.addEventListener("visibilitychange",refreshSharedOnReturn);
 sharedControls();
}

let sheetListMarkup=null;
function renderSheetList(){
  var select=el("jluSheetSelect");if(!editorMode||!select||!state)return;
  const markup=state.items.slice().sort(function(a,b){return (b.updatedAt||0)-(a.updatedAt||0);}).map(function(item){var hero=trim(item.fields&&item.fields["HERO NAME"]),title=trim(item.title)||hero||"Sem nome";var label=hero&&title!==hero?title+" · "+hero:title;return '<option value="'+escapeHtml(item.id)+'">'+escapeHtml(label)+'</option>';}).join("");
  if(markup!==sheetListMarkup){select.innerHTML=markup;sheetListMarkup=markup;}
  select.value=activeId;sharedControls();
}
function selectSheet(id){if(!editorAllowed()||id===activeId||!state.items.some(function(x){return x.id===id;}))return;if(saveTimer)persist(true);activeId=id;recalc();persist(true);renderSheetList();renderPage();renderBudget();renderMobileEditor();setStatus("Ficha carregada","saved");}
function createSheet(){if(!editorAllowed())return;if(saveTimer)persist(true);var s=newSheet("Nova ficha");state.items.push(s);activeId=s.id;applyTierDefaults("D");recalc();persist(true);renderPage();renderBudget();renderMobileEditor();}
function duplicateSheet(){var src=activeSheet();if(!src)return;var copy=clone(src);copy.id=uid();delete copy.sharedRevision;copy.title=(src.title||trim(src.fields["HERO NAME"])||"Ficha")+" · cópia";copy.manualTitle=true;copy.createdAt=Date.now();copy.updatedAt=Date.now();state.items.push(copy);activeId=copy.id;recalc();persist(true);renderPage();renderBudget();renderMobileEditor();}
function renameSheet(){
  var s=activeSheet();if(!s)return;
  var next=prompt("Nome desta ficha:",s.title||trim(s.fields["HERO NAME"])||"Nova ficha");
  if(next===null)return;
  next=trim(next);if(!next)return;
  s.title=next;s.manualTitle=true;persist(true);renderSheetList();
}
function deleteSheet(){
  if(state.items.length<=1){if(!confirm("Limpar a ficha atual?"))return;var s=activeSheet();s.fields=defaults();s.art="";delete s.artPlacement;delete s.purchasedResolve;delete s.exoForce;delete s.evolution;delete s.kitCredit;delete s.originGrants;delete s.autoCosts;delete s.publicDossier;delete s.permanentAuto;delete s.tierSPreSteps;applyTierDefaults("D");recalc();persist(true);renderPage();renderBudget();renderMobileEditor();updateReferenceHint();return;}
  if(!confirm("Excluir esta ficha salva neste navegador?"))return;state.items=state.items.filter(function(x){return x.id!==activeId;});activeId=state.items[0].id;recalc();persist(true);renderPage();renderBudget();renderMobileEditor();updateReferenceHint();
}
function exportSheet(){
  var s=activeSheet();if(!s)return;
  var blob=new Blob([JSON.stringify({type:"terra-omega-jlu-sheet",version:1,sheet:s},null,2)],{type:"application/json"});
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=(trim(s.fields["HERO NAME"])||"ficha-jlu").toLowerCase().replace(/[^a-z0-9]+/g,"-")+".json";a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
}
// Preserve explicit mechanical choices; never infer them from already-derived totals.
function restoreAutomationMetadata(target,source){
 for(const key of ["permanentAuto","originGrantReview"])if(typeof source[key]==="boolean")target[key]=source[key];
 if(Array.isArray(source.tierSPreSteps)&&source.tierSPreSteps.length===6&&source.tierSPreSteps.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=6))target.tierSPreSteps=source.tierSPreSteps.slice();
 if(source.autoCosts&&typeof source.autoCosts==="object"&&!Array.isArray(source.autoCosts)){
  target.autoCosts=Object.fromEntries(Object.entries(source.autoCosts).filter(([k,v])=>/^(Powers PAX |TRAIT COST |KNOWLEDGE COST )/.test(k)&&Object.hasOwn(target.fields,k)&&typeof v==="string"&&v===target.fields[k]&&/^\d+$/.test(v)));
 }
 return target;
}
function importSheet(file){
  if(!file)return;if(file.type==="application/pdf"||/\.pdf$/i.test(file.name)){importFilledPdf(file);return;}var r=new FileReader();
  r.onload=function(){try{var obj=JSON.parse(r.result),items=obj.type==="terra-omega-jlu-backup"?obj.items:[obj.sheet||obj];if(!Array.isArray(items)||!items.length||items.length>200)throw Error("Arquivo inválido");var imported=items.map(function(s){if(!s||!s.fields||typeof s.fields!=="object")throw Error("Ficha inválida");var d=defaults();Object.keys(d).forEach(function(k){if(Object.hasOwn(s.fields,k))d[k]=String(s.fields[k]??"").slice(0,20000);});var n=newSheet(String(s.title||"Ficha importada").slice(0,120));n.fields=d;n.manualTitle=!!s.manualTitle;n.art=typeof s.art==="string"&&/^data:image\/(png|jpeg|webp);base64,/.test(s.art)&&s.art.length<=6000000?s.art:"";n.artPlacement=artSettings(s);n.purchasedResolve=Math.max(0,Math.min(10000,Math.floor(num(s.purchasedResolve))));if(typeof s.exoForce==="boolean")n.exoForce=s.exoForce;if(s.kitCredit&&typeof s.kitCredit.field==="string"&&refKind(s.kitCredit.field)==="Poder"&&typeof s.kitCredit.origin==="string"&&typeof s.kitCredit.name==="string")n.kitCredit={field:s.kitCredit.field,origin:s.kitCredit.origin.slice(0,120),name:s.kitCredit.name.slice(0,120)};if(s.originGrants&&typeof s.originGrants==="object"&&!Array.isArray(s.originGrants))n.originGrants=Object.fromEntries(Object.entries(s.originGrants).filter(([k,v])=>k.length<200&&typeof v==="string").slice(0,40));if(typeof s.publicDossier==="string")n.publicDossier=s.publicDossier.slice(0,200);if(Array.isArray(s.evolution))n.evolution=s.evolution.filter(e=>e&&typeof e.note==="string"&&Number.isSafeInteger(e.pax)&&e.pax>0&&Number.isFinite(Date.parse(e.date))).slice(-1000).map(e=>({date:e.date,pax:e.pax,note:e.note.slice(0,500),tier:String(e.tier||"")}));return restoreAutomationMetadata(n,s);});state.items.push(...imported);activeId=imported[0].id;recalc();persist(true);renderPage();renderBudget();renderMobileEditor();updateReferenceHint();}catch(e){alert("Não foi possível importar esta ficha.");}};r.readAsText(file);
}
function openArtPicker(){if(!editorAllowed())return;var input=el("jluSheetArtInput");if(input){input.value="";input.click();}}
async function loadArt(file){
  if(!file||!/^image\/(png|jpeg|webp)$/i.test(file.type))return;
  const sheet=activeSheet(),id=sheet.id,old=sheet.art||"";
  const url=URL.createObjectURL(file);
  try{
    setStatus("Preparando imagem…","working");
    const img=await imageFromData(url);
    const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    if(!state.items.some(s=>s.id===id))return;
    const data=canvas.toDataURL("image/webp",.86);
    if(activeId===id){await openArtEditor(data,artSettings(sheet),id);setStatus("Ajuste a imagem antes de aplicar","idle");}
  }catch(error){sheet.art=old;console.error(error);setStatus("Não foi possível inserir a imagem","error");}
  finally{URL.revokeObjectURL(url);}
}
async function removeArt(){
  const sheet=activeSheet();if(!sheet.art)return;
  const old=sheet.art,oldPlacement=sheet.artPlacement;sheet.art="";delete sheet.artPlacement;
  try{await refreshNativeDocument();persist(true);}
  catch(error){sheet.art=old;sheet.artPlacement=oldPlacement;setStatus("Não foi possível remover a imagem","error");console.error(error);}
}

function pageName(n){return n===1?"Capa":n===2?"Ficha":n===3?"Poderes":String(n);}
function updatePageButtons(){document.querySelectorAll("[data-jlu-page]").forEach(function(b){const active=Number(b.dataset.jluPage)===currentPage;b.classList.toggle("active",active);if(active)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});var l=el("jluSheetPageLabel");if(l)l.textContent=pageName(currentPage);const prev=el("jluSheetPrevPage"),next=el("jluSheetNextPage");if(prev)prev.disabled=currentPage===1;if(next)next.disabled=currentPage===3;}
function setPage(n){currentPage=Math.max(1,Math.min(3,Number(n)||2));if(nativeViewer)nativeViewer.currentPageNumber=currentPage;else renderPage();if(currentPage===1&&nativeDoc&&nativeArtValue!==artKey(activeSheet()))scheduleCoverRefresh();updatePageButtons();}
let fitEntirePage=false;
function syncZoomControls(){
  const label=el("jluSheetZoomLabel"),range=el("jluSheetZoomRange");
  if(label)label.textContent=fitEntirePage?"Página inteira":Math.round(zoom*100)+"%";
  if(range)range.value=String(Math.round(zoom*100));
}
function applyZoom(){
  if(nativeViewer){
    if(fitEntirePage){nativeViewer.currentScaleValue="page-fit";syncZoomControls();return;}
    const container=el("jluSheetPageHost")?.querySelector(".jlu-native-container"),view=nativeViewer.getPageView(0);
    const baseWidth=view?.viewport?.width/(view?.scale||1);
    if(container&&baseWidth>0&&container.clientWidth>24){
      const target=(container.clientWidth-20)/baseWidth*zoom;
      // Do not temporarily reset to page-width: that recreates the annotation layer.
      if(Math.abs(nativeViewer.currentScale-target)>0.0001)nativeViewer.currentScale=target;
    }else if(nativeViewer.currentScaleValue!=="page-width"){
      nativeViewer.currentScaleValue="page-width";
    }
  }
  syncZoomControls();
}
function bindSheetResize(){
  let width=window.innerWidth,height=window.innerHeight,timer=0,pending=false;
  function editing(){
    const node=document.activeElement;
    return !!(node&&node.closest&&node.closest("#jluSheetPageHost,#jluSheetMobileEditor,dialog[open]")&&(node.isContentEditable||node.matches("input,textarea,select")));
  }
  function flush(){
    if(editing())return;
    if(!pending)return;
    pending=false;
    const host=el("jluSheetPageHost");
    if(host&&host.getBoundingClientRect().width>0)applyZoom();
  }
  window.addEventListener("resize",()=>{
    const w=window.innerWidth,h=window.innerHeight;
    const widthChanged=w!==width,heightChanged=h!==height;
    width=w;height=h;
    // The virtual keyboard changes height without changing the available page width.
    if(!widthChanged&&!(fitEntirePage&&heightChanged))return;
    pending=true;
    clearTimeout(timer);timer=setTimeout(flush,180);
  },{passive:true});
  document.addEventListener("focusout",()=>{
    if(!pending)return;
    clearTimeout(timer);timer=setTimeout(flush,250);
  });
}
function setZoom(v,anchor){
  const container=el("jluSheetPageHost")?.querySelector(".jlu-native-container");
  const previousScale=nativeViewer?.currentScale;
  const rect=container?.getBoundingClientRect();
  const point=anchor&&rect?{x:anchor.x-rect.left,y:anchor.y-rect.top}:null;
  const content=point?{x:container.scrollLeft+point.x,y:container.scrollTop+point.y}:null;
  fitEntirePage=false;zoom=Math.max(.5,Math.min(3,Number(v)||1));applyZoom();
  const ratio=nativeViewer?.currentScale/previousScale;
  if(content&&ratio>0&&Number.isFinite(ratio)&&container){
    requestAnimationFrame(()=>{container.scrollLeft=content.x*ratio-point.x;container.scrollTop=content.y*ratio-point.y;});
  }
}
function bindPinchZoom(){
  const host=el("jluSheetPageHost");if(!host)return;
  let pinch=null;
  function distance(t){return Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);}
  function center(t){return{x:(t[0].clientX+t[1].clientX)/2,y:(t[0].clientY+t[1].clientY)/2};}
  function editing(){const n=document.activeElement;return n&&host.contains(n)&&(n.isContentEditable||n.matches("input,textarea,select"));}
  host.addEventListener("touchstart",e=>{
    if(e.touches.length!==2||editing()||!nativeViewer)return;
    const container=host.querySelector(".jlu-native-container"),view=nativeViewer.getPageView(0);
    const base=view?.viewport?.width/(view?.scale||1),fitScale=base>0&&container?(container.clientWidth-20)/base:0;
    const initial=fitEntirePage&&fitScale>0?nativeViewer.currentScale/fitScale:zoom;
    pinch={distance:distance(e.touches),initial,next:initial,anchor:center(e.touches),moved:false};
    if(e.cancelable)e.preventDefault();
  },{passive:false});
  host.addEventListener("touchmove",e=>{
    if(!pinch||e.touches.length!==2)return;
    if(e.cancelable)e.preventDefault();
    if(pinch.distance<1)return;
    const ratio=distance(e.touches)/pinch.distance;
    pinch.next=Math.max(.5,Math.min(3,pinch.initial*ratio));
    pinch.moved=pinch.moved||Math.abs(ratio-1)>.04;
    pinch.anchor=center(e.touches);
    if(pinch.moved){const label=el("jluSheetZoomLabel");if(label)label.textContent=Math.round(pinch.next*100)+"%";}
  },{passive:false});
  host.addEventListener("touchend",e=>{
    if(!pinch||e.touches.length>=2)return;
    const p=pinch;pinch=null;
    if(p.moved)setZoom(p.next,p.anchor);else syncZoomControls();
  },{passive:true});
  host.addEventListener("touchcancel",()=>{pinch=null;syncZoomControls();},{passive:true});
}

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
  if(/^TRAIT \d+$/i.test(name))return"Traço "+(name.match(/\d+/)||["9"])[0];
  if(/^TRAIT COST/.test(name))return"Custo do traço "+name.split(" ").pop();
  if(/^KNOWLEDGE \d+$/i.test(name))return"Conhecimento (Perícia) "+(name.match(/\d+/)||["9"])[0];
  if(/^KNOWLEDGE COST/.test(name))return"Custo do Conhecimento "+name.split(" ").pop();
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
    ["Conhecimentos (Perícias)",["KNOWLEDGE 1","KNOWLEDGE COST 1","KNOWLEDGE 2","KNOWLEDGE COST 2","KNOWLEDGE 3","KNOWLEDGE COST 3","KNOWLEDGE 4","KNOWLEDGE COST 4","KNOWLEDGE 5","KNOWLEDGE COST 5","KNOWLEDGE 6","KNOWLEDGE COST 6","KNOWLEDGE 7","KNOWLEDGE COST 7","KNOWLEDGE 8","KNOWLEDGE COST 8","Knowledge 9","KNOWLEDGE COST 9"]],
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
  if(spec.multiline&&!disabled)return '<label class="jlu-mobile-long"><span>'+escapeHtml(labelFor(name))+'</span><textarea rows="2" data-jlu-mobile="'+escapeHtml(name)+'">'+escapeHtml(val)+'</textarea></label>';
  return '<label><span>'+escapeHtml(labelFor(name))+'</span><input type="text" data-jlu-mobile="'+escapeHtml(name)+'" value="'+escapeHtml(val)+'" '+(disabled?"readonly":"")+'></label>';
}
function renderMobileEditor(){
  var host=el("jluSheetMobileFields");if(!host||!schema||!el("jluSheetMobileEditor")?.classList.contains("open"))return;
  if(host.childElementCount){renderMobileEditorValues();return;}
  host.innerHTML=mobileGroups().map(function(group,i){return '<details id="jluEditGroup'+i+'" class="jlu-mobile-group" '+(i===0?"open":"")+'><summary>'+escapeHtml(group[0])+'</summary><div class="jlu-mobile-grid">'+group[1].map(mobileControl).join("")+'</div></details>';}).join("");
  var jump=el("jluEditGroupJump");
  if(jump)jump.replaceChildren(new Option("Ir para uma seção…",""),...mobileGroups().map((g,i)=>new Option(g[0],String(i))));
}
function openFieldEditor(){
  if(!editorAllowed()||!schema||!state)return;
  const panel=el("jluSheetMobileEditor");
  panel?.classList.add("open");document.body.classList.add("jlu-sheet-panel-open");
  renderMobileEditor();el("jluSheetMobileClose")?.focus();
}
function closeFieldEditor(){
  el("jluSheetMobileEditor")?.classList.remove("open");document.body.classList.remove("jlu-sheet-panel-open");
  if(saveTimer)persist(true);
}
function mobileFieldChanged(event){
  if(!editorAllowed())return;
  var ctrl=event.target,name=ctrl?.getAttribute?.("data-jlu-mobile");
  if(!name||CALCULATED.has(name)||fieldSpec(name)?.readonly)return;
  set(name,ctrl.type==="checkbox"?(ctrl.checked?"Yes":"Off"):ctrl.value);refTrack(ctrl);
}
function renderMobileEditorValues(){var host=el("jluSheetMobileFields");if(!host)return;host.querySelectorAll("[data-jlu-mobile]").forEach(function(ctrl){var name=ctrl.getAttribute("data-jlu-mobile"),val=get(name);if(ctrl.type==="checkbox")ctrl.checked=val==="Yes";else if(document.activeElement!==ctrl)ctrl.value=val;});}
/* The reference is a separate UI. It never draws or modifies the official sheet. */
let referenceData=null,referenceLoad=null,referenceField="",bookDocument=null,bookTask=null,bookGeneration=0;
function refNorm(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
function referenceCostField(field){
  if(/^TRAIT \d+$/i.test(field))return "TRAIT COST "+field.match(/\d+$/)[0];
  if(/^KNOWLEDGE \d+$/i.test(field))return "KNOWLEDGE COST "+field.match(/\d+$/)[0];
  if(/^Powers Line \d+(?:\.\d+)?$/.test(field))return field.replace("Powers Line ","Powers PAX ");
  return "";
}
function refKind(field){return field==="Origin"?"Origem":field==="Archetype"?"Arquétipo":/^Powers Line \d+(?:\.\d+)?$/.test(field)?"Poder":/^TRAIT \d+$/i.test(field)?"Traço":/^KNOWLEDGE \d+$/i.test(field)?"Conhecimento":/^LIMITATION \d+$/i.test(field)?"Limitação":"";}
// Livro básico p. 53: categorias e exceções explícitas. Clone e escolhas abertas requerem confirmação.
function powerKit(origin,entry){
  if(!origin||!entry||origin.name==="Clone")return null;
  const n=refNorm(entry.name),p=entry.page;
  if(n==="equipamento unico")return null;
  const martial=p>=74&&p<=78,superpower=p>=80&&p<=152,magic=p>=154&&p<=162,tech=p>=166&&p<=168,artifact=p>=171&&p<=182;
  if(origin.name==="Metahumano")return superpower&&n!=="forca de aceleracao";
  const kit=(origin.sections||[]).flatMap(x=>x.kit||[]).map(refNorm);
  if(kit.some(k=>k===n))return true;
  if(kit.includes("treinamento marcial")&&martial)return true;
  if(kit.includes("treinamento marcial armas brancas")&&n==="armas brancas")return true;
  if(kit.includes("magia")&&magic)return true;
  if(kit.includes("tecnologia")&&tech)return true;
  if(kit.includes("artefato")&&artifact)return true;
  if(kit.includes("magia apenas artes ocultas ou pacto das trevas")&&["artes ocultas","pacto das trevas"].includes(n))return true;
  if(kit.includes("portais dimensionais")&&n==="portais")return true;
  if(kit.some(k=>k.startsWith("manipulacao elemental"))&&["aerocinese","criocinese","eletrocinese","hidrocinese","pirocinese"].includes(n))return null;
  return false;
}
// Escolhas explícitas nas linhas de Origem. Convenção técnica; não cria regra nova.
function originChoice(sheet,label){
  const values=[];
  for(let i=1;i<=4;i++){
    const raw=String(sheet.fields["Origin Line "+i]||""),at=raw.indexOf(":");
    if(at>=0&&refNorm(raw.slice(0,at))===refNorm(label))values.push(refNorm(raw.slice(at+1)));
  }
  return values.length===1&&values[0]?values[0]:null;
}
function sheetPowerKit(sheet,origin,entry){
  const member=powerKit(origin,entry),n=refNorm(entry?.name);
  if(origin?.name==="Construto"&&["aerocinese","criocinese","eletrocinese","hidrocinese","pirocinese"].includes(n)){
    const chosen=originChoice(sheet,"Manipulação Elemental");
    if(!["aerocinese","criocinese","eletrocinese","hidrocinese","pirocinese"].includes(chosen))return null;
    return chosen===n;
  }
  return member;
}
function originCostChoice(sheet,entry,origin){
  const n=refNorm(entry?.name);
  if(origin?.name==="Homo Magi"&&entry.page>=154&&entry.page<=162){
    const chosen=originChoice(sheet,"Tradição Mágica");
    return ["feiticaria","artes ocultas","pacto das trevas"].includes(chosen)?{discount:chosen===n?1:0,normal:false}:null;
  }
  if(origin?.name==="Novo Deus"&&["A","S"].includes(sheet.fields.Tier)&&sheetPowerKit(sheet,origin,entry)===false){
    const chosen=originChoice(sheet,"Ascensão Divina");
    // A escolha deve corresponder a exatamente um Poder efetivamente registrado fora do Kit.
    if(!chosen)return null;
    // Catálogo é conferido na interface; aqui não presumimos seleção para entrada não reconhecida.
    const selected=Object.keys(sheet.fields).filter(k=>/^Powers Line (?:1|2|3\.\d+)$/.test(k)&&refNorm(sheet.fields[k]).replace(/ (?:grau|g) (?:[1-5]|i|ii|iii|iv|v)$/,"")===chosen);
    if(selected.length!==1)return null;
    if(chosen!==n)return null; // Não presumir validade do outro Poder escolhido sem conferir o catálogo.
    return {discount:0,normal:true};
  }
  return {discount:0,normal:false};
}
const ORIGIN_GRANTS={
 "Amazona":[["Traço","Perene"],["Poder","Braceletes Da Submissão"],["Poder","Armas Brancas","Atirador"]],
 "Construto":[["Conhecimento","Tecnologia"]],
 "Homo Magi":[["Conhecimento","Ocultismo"]],
 "Humano":[["Conhecimento","*"],["Traço","*"]],
 "Meta-Animal":[["Poder","Presas/Garras","Sentidos Aprimorados"]],
 "Mítico":[["Conhecimento","Ocultismo"]],
 "Novo Deus":[["Traço","Perene"],["Poder","Autossustento"]],
 "Velocista":[["Poder","Força De Aceleração"]],
 "Thanagariano":[["Poder","Voo"],["Poder","Armas Brancas"]]
};
// Benefício explícito da Origem, distinto do Grau gratuito escolhido no Kit (pp. 53–59).
function originPowerGrant(sheet,field,entry,origin){
  if(!origin||!entry||!sheet.originGrants)return false;
  const n=refNorm(entry.name),groups=ORIGIN_GRANTS[origin.name]||[];
  const registered=groups.some(([kind,...names])=>kind==="Poder"&&names.includes(entry.name)&&sheet.originGrants[origin.name+":"+kind+":"+names.join("|")]===entry.name);
  if(!registered)return false;
  const matches=Object.keys(sheet.fields).filter(k=>/^Powers Line (?:1|2|3\.\d+)$/.test(k)&&(refNorm(sheet.fields[k])===n||refNorm(sheet.fields[k]).startsWith(n+" ")));
  return matches.length===1&&matches[0]===field;
}
function nonPowerPurchaseCost(sheet,field,entry,origin){
  if(!entry||!["Traço","Conhecimento"].includes(entry.kind)||entry.fixedCost==null)return null;
  const f=sheet.fields||{},n=refNorm(entry.name),kind=entry.kind;
  const matches=Object.entries(f).filter(([k,v])=> (kind==="Traço"?/^TRAIT \d+$/i:/^KNOWLEDGE \d+$/i).test(k)&&refNorm(v)===n);
  const granted=origin&& (origin.name!=="Construto"||originChoice(sheet,"Melhoria")==="computador embutido")&&(ORIGIN_GRANTS[origin.name]||[]).some(([k,...names])=>k===kind&&(names.includes(entry.name)||names.includes("*"))&&sheet.originGrants?.[origin.name+":"+k+":"+names.join("|")]===entry.name);
  if(granted&&matches.length===1&&matches[0][0]===field)return 0;
  if(granted)return null; // Benefício duplicado: não presumir qual linha é gratuita.
  const hasTrait=name=>Object.entries(f).some(([k,v])=>/^TRAIT \d+$/i.test(k)&&refNorm(v)===name);
  if(kind==="Conhecimento"&&hasTrait("intelecto brilhante"))return Math.max(1,Math.ceil(entry.fixedCost/2));
  if(kind==="Traço"&&hasTrait("bilionario")){
    if(n==="recursos financeiros")return matches.length===1?0:null;
    if(["base de operacoes","fortaleza oculta","veiculo especial","veiculo lendario","mordomo"].includes(n))return Math.max(1,entry.fixedCost-3);
  }
  return entry.fixedCost;
}
function traitPurchaseReview(sheet,entry,origin){
  const f=sheet.fields||{},n=refNorm(entry?.name),o=refNorm(origin?.name);
  const has=(pattern,names)=>Object.entries(f).some(([k,v])=>pattern.test(k)&&names.some(name=>refNorm(v)===name||refNorm(v).startsWith(name+" grau ")));
  if(n==="atirador nato"&&!has(/^Powers Line \d+(?:\.\d+)?$/,["atirador"]))return "Atirador Nato: requer Atirador (p. 189).";
  if(n==="magia falada"&&!has(/^Powers Line \d+(?:\.\d+)?$/,["feiticaria","artes ocultas","pacto das trevas"]))return "Magia Falada: requer Magia; confira eventual concessão por Artefato (p. 190).";
  if(n==="motorista fantastico"&&!has(/^KNOWLEDGE \d+$/i,["pilotagem"]))return "Motorista Fantástico: requer Pilotagem (p. 190).";
  if(n==="fama"&&!["C","B","A","S"].includes(String(f.Tier||"").toUpperCase()))return "Fama: requer Tier C ou superior (p. 191).";
  if(n==="metalutador"&&o!=="metahumano")return "Metalutador: requer Metahumano (p. 191).";
  if(n==="forca interior"&&o!=="humano")return "Força Interior: requer Humano (p. 194).";
  if(n==="intelecto brilhante"&&Number(f["Attribute Base 5"]||0)+Number(f["Attribute Modifier 5"]||0)<9)return "Intelecto Brilhante: requer Mente 9 ou maior antes do benefício; confira modificadores registrados (p. 194).";
  return "";
}
function powerPurchaseReview(sheet,entry,origin){
  if(!entry)return "";
  const n=refNorm(entry.name),o=refNorm(origin?.name),tier=String(sheet.fields.Tier||"").toUpperCase();
  if(n==="artes ocultas"&&!Object.entries(sheet.fields||{}).some(([key,value])=>/^KNOWLEDGE \d+$/i.test(key)&&refNorm(value)==="ocultismo"))return "Artes Ocultas: requer Conhecimento Ocultismo registrado na ficha (p. 158). Registre o Conhecimento antes de validar o custo automático; custos existentes são preservados para revisão.";
  if(n==="braceletes da submissao"&&o!=="amazona")return "Braceletes da Submissão: requer Origem Amazona (p. 176). Custo manual para revisão.";
  if(o==="humano"&&powerKit(origin,entry)===false)return entry.name+": Humanos não podem comprar Poderes fora do Kit (pp. 53, 55). Não há sugestão automática.";
  if(n==="forca de aceleracao"&&o!=="velocista")return "Força de Aceleração: somente Velocistas podem adquirir este Poder (p. 103). Revise a Origem; não há custo automático para esta combinação.";
  if(o==="velocista"&&entry.page>=80&&entry.page<=152&&powerKit(origin,entry)===false)return entry.name+": Velocistas não podem adquirir Superpoderes fora do Kit (pp. 58–59). Custo registrado preservado para revisão; não há sugestão automática.";
  if(o==="construto"&&sheetPowerKit(sheet,origin,entry)===null&&["aerocinese","criocinese","eletrocinese","hidrocinese","pirocinese"].includes(n))return entry.name+": escolha Manipulação Elemental na Origem (p. 55); custo pendente de revisão.";
  if(o==="homo magi"&&entry.page>=154&&entry.page<=162&&!originCostChoice(sheet,entry,origin))return entry.name+": indique a tradição escolhida na criação (p. 154); custo manual até confirmação.";
  if(o==="novo deus"&&["A","S"].includes(tier)&&powerKit(origin,entry)===false&&!originCostChoice(sheet,entry,origin))return entry.name+": Ascensão Divina (p. 58): confira se é o único Poder fora do Kit escolhido pelo custo padrão; os demais seguem o custo dobrado. Informe o custo manualmente.";
  return "";
}
// Livro pp. 136–137: escolher uma modalidade de um sentido; preços distintos.
const SENSE_CHOICES=[{"name":"VISÃO ESPECIAL","price":3,"choices":["Visão de Raio X","Visão Térmica","Visão Microscópica","Visão Noturna"]},{"name":"AUDIÇÃO ESPECIAL","price":2,"choices":["Audição Seletiva","Sonar","Percepção de Frequências","Detecção de Mentiras"]},{"name":"OLFATO ESPECIAL","price":2,"choices":["Faro Rastreador","Análise Química","Percepção Empática","Memória Olfativa"]}];
function senseChoice(value){
  const q=refNorm(value).replace(/ (?:grau|g) (?:[1-5]|i|ii|iii|iv|v)$/,"");
  const matches=SENSE_CHOICES.flatMap(v=>v.choices.map(name=>({name,price:v.price,group:v.name}))).filter(v=>q===refNorm("Sentidos Aprimorados "+v.group+" "+v.name));
  return matches.length===1?matches[0]:null;
}
function powerStandardCost(sheet,field,entry,origin){
  if(powerPurchaseReview(sheet,entry,origin))return null;
  if(entry.fixedCost!=null)return entry.fixedCost;
  const degree=refGrade(sheet.fields[field]),member=sheetPowerKit(sheet,origin,entry);
  const grant=originPowerGrant(sheet,field,entry,origin);
  if(grant&&degree===1)return 0;
  const price=refNorm(entry.name)==="sentidos aprimorados"?senseChoice(sheet.fields[field])?.price:entry.cost;
  if(price==null||!degree||member==null||(!member&&origin?.name==="Humano"))return null;
  const choice=originCostChoice(sheet,entry,origin);
  if(!choice)return null;
  const credit=sheet.kitCredit;
  const free=member&&credit?.field===field&&credit.origin===sheet.fields.Origin&&credit.name===entry.name?1:0;
  // Não presumir acumulação de dois benefícios sobre a mesma compra nem evolução de artefato concedido fora do Kit.
  if(grant&&(free||!member))return null;
  return (price-choice.discount)*Math.max(0,degree-free-(grant?1:0))*(member||choice.normal?1:2);
}
function refGrade(text){const m=refNorm(text).match(/\b(?:grau|g)\s*([1-5]|iii|iv|ii|i|v)\b/);return m?({i:1,ii:2,iii:3,iv:4,v:5}[m[1]]||Number(m[1])):null;}
function refMatch(text,kind){
  const q=refNorm(text);if(!q||!referenceData)return null;
  const found=referenceData.entries.filter(e=>e.kind===kind).map(e=>({e,key:refNorm(e.name).replace(/^o /,"")}));
  return (found.find(x=>q===x.key||q===refNorm(x.e.name))||found.sort((a,b)=>b.key.length-a.key.length).find(x=>(" "+q+" ").includes(" "+x.key+" ")))?.e||null;
}
// Contextual consultation only: never use this function for automatic costs, power kits or bonuses.
function contextualReference(value,kind){
 if(kind!=="Poder")return refMatch(value,kind);
 const raw=String(value||"").trim(),normalized=refNorm(raw);
 const equipment=(referenceData?.entries||[]).filter(e=>e.kind==="Equipamento");
 const exact=equipment.find(e=>refNorm(e.name)===normalized);
 if(exact)return exact;
 const prefixes=raw.split(/\s*(?:[—–·:]|\s-\s)\s*/);
 if(prefixes.length>1){
  const explicit=equipment.find(e=>refNorm(e.name)===refNorm(prefixes[0]));
  if(explicit)return explicit;
 }
 return refMatch(value,"Poder");
}
async function loadReference(){
  if(referenceData)return referenceData;
  if(!referenceLoad)referenceLoad=fetch("data/jlu-reference-index.json?v="+encodeURIComponent(VERSION)).then(r=>{if(!r.ok)throw Error("Catálogo indisponível");return r.json();}).then(x=>{if(!Array.isArray(x.entries)||x.entries.length<100)throw Error("Catálogo inválido");referenceData=x;if(mounted&&schema&&state&&activeSheet()){updateReferenceHint();if(editorAllowed()){recalc();syncNativeFields();renderBudget();renderMobileEditorValues();}}return x;}).catch(e=>{referenceLoad=null;throw e;});
  return referenceLoad;
}
function updateReferenceHint(){
  const hint=el("jluReferenceHint"),btn=el("jluReferenceContext");
  if(!hint||!btn)return;
  const kind=refKind(referenceField),value=kind?get(referenceField):"",entry=contextualReference(value,kind);
  hint.textContent=kind?(entry?entry.name+(entry.kind==="Poder"?(refGrade(value)?" · Grau "+refGrade(value):" · Grau não informado"):entry.kind==="Equipamento"?" · Equipamento":""):value?"Pesquisar: "+value:"Digite o nome de "+(kind==="Poder"?"poder ou equipamento":kind.toLowerCase())+" no campo da ficha."):"Selecione Origem, Arquétipo, Poder, Equipamento, Traço, Limitação ou Perícia (Conhecimento).";
  btn.hidden=!kind;btn.disabled=!kind;btn.textContent=entry?"Consultar "+entry.name:"Consultar campo";
  const editor=el("jluEditorReferenceContext");if(editor){editor.hidden=!kind;editor.disabled=!kind;editor.textContent=btn.textContent;}
}
function refTrack(target){
  const name=target?.name||target?.getAttribute?.("data-jlu-mobile")||"";
  if(refKind(name)){referenceField=name;updateReferenceHint();}
}
async function saveLocalBook(bytes){
  const db=await sheetDatabase();return new Promise((resolve,reject)=>{const tx=db.transaction("snapshots","readwrite");tx.objectStore("snapshots").put(bytes,"rulebook");tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
}
async function loadLocalBook(bytes){
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
  if(hash!=="ac563363cbccf0c3eb9758374292ea882964bc569d70e6926f6783a636edee06")throw Error("Selecione a mesma edição do livro básico usada no projeto.");
  const lib=nativeLib||await import(PDFJS_BASE+"build/pdf.mjs");lib.GlobalWorkerOptions.workerSrc=PDFJS_BASE+"build/pdf.worker.mjs";
  const task=lib.getDocument({data:bytes.slice(),isEvalSupported:false,cMapUrl:PDFJS_BASE+"cmaps/",cMapPacked:true,standardFontDataUrl:PDFJS_BASE+"standard_fonts/"});
  const doc=await task.promise;if(doc.numPages!==336){await task.destroy();throw Error("Livro incompatível");}
  if(bookTask)await bookTask.destroy();effectPageCache.clear();bookTask=task;bookDocument=doc;
}
// Extract the selected power from the verified, locally linked PDF.
// PDF.js text items retain geometry; read each column top to bottom.
// Geometric index generated from the exact, hash-verified local rulebook.
// Public metadata contains only title hashes and page/column positions, not rules.
const effectPageCache=new Map();
let localEffectPack=null,restoringEffects=null;
const EFFECT_PACK_KEY="power-effects-v1";
function validateEffectPack(data){
  if(data?.schema!==1||data.type!=="terra-omega-jlu-power-effects-local"||data.sourceSha256!=="ac563363cbccf0c3eb9758374292ea882964bc569d70e6926f6783a636edee06")throw Error("Arquivo de descrições JLU incompatível.");
  if(!data.pages||Object.keys(data.pages).length!==109)throw Error("Pacote de descrições incompleto.");
  for(let p=74;p<=182;p++){const rows=data.pages[p];if(!Array.isArray(rows)||(!rows.length&&p!==165)||rows.length>300||rows.some(row=>!Array.isArray(row)||row.length!==3||![0,1].includes(row[0])||!Number.isFinite(row[1])||row[1]<43||row[1]>800||typeof row[2]!=="string"||row[2].length>1000))throw Error("Dados inválidos na página "+p+".");}
  return data;
}
async function persistEffectPack(data){const db=await sheetDatabase();return new Promise((resolve,reject)=>{const tx=db.transaction("snapshots","readwrite");tx.objectStore("snapshots").put(data,EFFECT_PACK_KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function builtInPowerEffects(entry,sections){
  if(entry.kind!=="Poder"||!entry.builtInEffects||referenceData?.powerEffectSource?.schema!==1)return null;
  const map=new Map(Object.entries(entry.builtInEffects));
  const expected=sections.length?sections.map(s=>s.name):[entry.name];
  if(expected.some(name=>{const v=map.get(name);return !v||typeof v.text!=="string"||(!v.text&&!v.heading)||!Array.isArray(v.ranges)||!Number.isInteger(v.page)||!Number.isInteger(v.end);}))return null;
  return map;
}
function hasBuiltInPowerCatalog(){
  if(referenceData?.powerEffectSource?.schema!==1)return false;
  const powers=referenceData.entries.filter(e=>e.kind==="Poder");
  return powers.length>0&&powers.length===referenceData.powerEffectSource.powers&&powers.every(e=>builtInPowerEffects(e,powerSections(e))!==null);
}
function refreshEffectPackStatus(d){
  const native=hasBuiltInPowerCatalog(),node=d.querySelector("[data-ref-pack-status]");
  if(node)node.textContent=native?"Descrições de todos os poderes integradas à biblioteca. Nenhuma importação necessária.":localEffectPack?"Catálogo completo de poderes vinculado neste dispositivo.":"Catálogo leve não vinculado. Importe o arquivo JSON de descrições uma única vez.";
  const add=d.querySelector("[data-ref-pack]");if(add)add.hidden=native;
  const remove=d.querySelector("[data-ref-pack-remove]");if(remove)remove.hidden=native||!localEffectPack;
}
function restoreEffectPack(d){if(hasBuiltInPowerCatalog()||localEffectPack||restoringEffects){refreshEffectPackStatus(d);return;}restoringEffects=(async()=>{try{const data=await readSnapshot(EFFECT_PACK_KEY);if(data){localEffectPack=validateEffectPack(data);refreshEffectPackStatus(d);if(d.open&&d._entry)renderReferenceDetail(d,d._entry);}}catch(e){console.warn("Pacote de poderes indisponível",e);}finally{restoringEffects=null;}})();}
async function unlinkEffectPack(d){if(!confirm("Remover somente as descrições locais dos poderes? Nenhuma ficha será apagada."))return;try{const db=await sheetDatabase();await new Promise((resolve,reject)=>{const tx=db.transaction("snapshots","readwrite");tx.objectStore("snapshots").delete(EFFECT_PACK_KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});localEffectPack=null;refreshEffectPackStatus(d);if(d._entry)renderReferenceDetail(d,d._entry);}catch(e){console.warn(e);}}
let effectAnchorPromise=null;
function effectKey(text){return refNorm(String(text||"").replace(/\u00ad/g,""));}
function effectHash(text){let h=2166136261;for(const c of effectKey(text))h=Math.imul(h^c.charCodeAt(0),16777619);return h&65535;}
// Livro pp. 73–78: técnicas são escolhas; Grau não equivale a aquisição.
function martialTraining(entry){
  return entry?.kind==="Poder"&&["artes marciais","armas brancas","atirador"].includes(refNorm(entry.name));
}
function martialTechniqueInfo(section){
  const name=String(section.name||""),grade=Number(section.grade);
  if(!grade||grade>5||/^GRAU\s+\d+$/i.test(name))return null;
  const activation=name.match(/\((Passiva|Reação|Ação Livre|\d+ Ações|\d+ Ação)\)\)*$/i)?.[1];
  if(!activation)return null;
  const passive=refNorm(activation)==="passiva";
  return {activation,passive,resolve:passive?null:[0,1,2,4,6,8][grade]};
}
function martialChoiceCount(grade){
  return Number.isInteger(grade)&&grade>=1&&grade<=5?grade+1:null;
}
function powerSections(entry){
  if(entry.kind!=="Poder")return entry.sections;
  const result=[];
  for(const s of entry.sections){
    const last=result[result.length-1];
    const fragment=/^\(|^(?:Grau\s+\d+|Instantâneo)\)/i.test(s.name)||/\(.*$/.test(last?.name||"")&&!/\)/.test(last?.name||"");
    if(last&&fragment&&!/^GRAU\s+\d+$/i.test(s.name)){last.name+=" "+s.name;continue;}
    result.push({...s});
  }
  return result;
}

function decodeEffectAnchors(data){
  if(data.schema!==1||data.sourceSha256!=="ac563363cbccf0c3eb9758374292ea882964bc569d70e6926f6783a636edee06"||data.firstPage!==74||data.pages?.length!==109)throw Error("Índice geométrico incompatível");
  const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const decode=s=>Array.from(s).reduce((n,c)=>{const digit=alphabet.indexOf(c);if(digit<0)throw Error("Índice inválido");return n*64+digit;},0);
  const all=[];
  for(const [i,row] of data.pages.entries()){
    if(row.length%6)throw Error("Índice inválido");
    for(let j=0;j<row.length;j+=6){
      const hash=decode(row.slice(j,j+3)),v=decode(row.slice(j+3,j+6));
      all.push({hash,page:data.firstPage+i,col:(v>>11)&1,kind:(v>>12)&3,y:(v&2047)/2,tail:((v>>14)&15)*2});
    }
  }
  if(all.length!==1225)throw Error("Índice incompleto");
  return all;
}
function loadEffectAnchors(){
  if(!effectAnchorPromise)effectAnchorPromise=fetch("data/jlu-effect-anchors.json?v="+encodeURIComponent(VERSION)).then(r=>{if(!r.ok)throw Error("Índice de habilidades indisponível");return r.json();}).then(decodeEffectAnchors).catch(e=>{effectAnchorPromise=null;throw e;});
  return effectAnchorPromise;
}
function effectColumn(page,x){return x>=(page%2===0?311:294)?1:0;}
async function effectPage(doc,n){
  const cached=effectPageCache.get(n);if(cached)return cached;
  const page=await doc.getPage(n),viewport=page.getViewport({scale:1}),content=await page.getTextContent(),columns=[[],[]];
  for(const item of content.items){
    if(!item.str?.trim()||!item.transform)continue;
    const [a,b,c,d,x,y]=item.transform,top=viewport.height-y;
    if(Math.abs(b)>1||Math.abs(c)>1||x<36||x>viewport.width-36||top<43||top>800||Math.hypot(c,d)<6)continue;
    const col=effectColumn(n,x);
    let row=columns[col].find(r=>Math.abs(r.y-top)<2);
    if(!row){row={y:top,parts:[],page:n,col};columns[col].push(row);}
    const text=item.str;
    if(!row.parts.some(p=>Math.abs(p.x-x)<.8&&p.text.trim()===text.trim()))row.parts.push({x,w:item.width||0,text});
  }
  const lines=columns.flatMap(rows=>rows.sort((a,b)=>a.y-b.y).map(row=>{
    let text="",right=-Infinity;
    for(const part of row.parts.sort((a,b)=>a.x-b.x)){
      if(text&&part.x-right>1.2&&!/\s$/.test(text)&&!/^\s/.test(part.text))text+=" ";
      text+=part.text;right=Math.max(right,part.x+part.w);
    }
    return {text:text.trim(),page:row.page,col:row.col,y:row.y};
  })).filter(row=>row.text);
  if(doc===bookDocument)effectPageCache.set(n,lines);
  return lines;
}
function effectText(rows){
  let out="",prev=null;
  for(const row of rows){
    let text=row.text;
    if(!out)out=text;
    else if(/[\u00ad]$/.test(out))out=out.slice(0,-1)+text;
    else if(/[-\u2010]$/.test(out)&&/^\p{Ll}/u.test(text))out=out.slice(0,-1)+text;
    else if(/^\s*[•▪]/.test(text)||prev&&(row.page===prev.page&&row.col===prev.col&&row.y-prev.y>19))out+="\n"+text;
    else out+=" "+text;
    prev=row;
  }
  return out.replace(/\u00ad/g,"").trim();
}
function effectRanges(a,b){
  const ranges=[];
  for(let page=a.page;page<=b.page;page++){
    for(let col=0;col<2;col++){
      if(page===a.page&&col<a.col||page===b.page&&col>b.col)continue;
      const y1=page===a.page&&col===a.col?a.y+a.tail+3:43;
      const y2=page===b.page&&col===b.col?b.y-3:800;
      if(y2-y1>4)ranges.push({page,col,y1,y2});
    }
  }
  return ranges;
}
async function loadPowerEffects(entry,sections){
  const doc=bookDocument,pack=localEffectPack;if(!doc&&!pack)return new Map();
  const all=await loadEffectAnchors();
  const begin=all.findIndex(a=>a.kind===2&&a.hash===effectHash(entry.name)&&a.page>=entry.page&&a.page<=entry.end);
  if(begin<0)throw Error("Poder ausente do índice geométrico");
  let end=all.findIndex((a,i)=>i>begin&&a.kind>=2);if(end<0)end=all.length;
  const matches=new Map(),result=new Map();let cursor=begin+1;
  for(const section of sections){
    const i=all.findIndex((a,j)=>j>=cursor&&j<end&&a.hash===effectHash(section.name));
    if(i>=0){matches.set(section.name,i);cursor=i+1;}
  }
  if(!sections.length)matches.set(entry.name,begin);
  for(const [name,i] of matches){
    if(doc!==bookDocument||pack!==localEffectPack)return new Map();
    const a=all[i],b=all[i+1];if(!b)continue;
    const ranges=effectRanges(a,b),rows=[];
    for(const range of ranges){
      // Read only the body bounded by real PDF headings; do not guess boundaries from font sizes.
      const lines=pack?pack.pages[range.page].map(([col,y,text])=>({page:range.page,col,y,text})):await effectPage(doc,range.page);
      rows.push(...lines.filter(line=>line.col===range.col&&line.y>range.y1&&line.y<range.y2));
    }
    const text=effectText(rows),heading=a.kind===1||name==="CARACTERÍSTICAS ÚNICAS";
    result.set(name,{text,page:a.page,end:ranges.at(-1)?.page||a.page,ranges,heading});
  }
  return result;
}
async function renderEffectExcerpt(doc,ranges,host){
  for(const range of ranges){
    if(doc!==bookDocument||!host.isConnected)return;
    const p=await doc.getPage(range.page),scale=2,view=p.getViewport({scale});
    const full=document.createElement("canvas");full.width=Math.ceil(view.width);full.height=Math.ceil(view.height);
    await p.render({canvasContext:full.getContext("2d"),viewport:view}).promise;
    if(doc!==bookDocument||!host.isConnected){full.width=0;full.height=0;return;}
    const left=range.page%2===0?78:61,second=range.page%2===0?313:296;
    const x=range.col===0?left-3:second-3,right=range.col===0?second-7:view.width/scale-36;
    // PDF coordinates are baselines; allow ascenders of the first body line.
    const y=Math.max(43,range.y1-3),bottom=Math.min(800,range.y2-7);
    if(bottom>y&&right>x){
      const canvas=refElement("canvas");canvas.width=Math.ceil((right-x)*scale);canvas.height=Math.ceil((bottom-y)*scale);
      canvas.style.cssText="display:block;max-width:100%;height:auto;margin:5px 0;background:white";
      canvas.setAttribute("aria-label","Trecho original da página "+range.page);
      canvas.getContext("2d").drawImage(full,x*scale,y*scale,(right-x)*scale,(bottom-y)*scale,0,0,canvas.width,canvas.height);
      host.append(refElement("small","Página "+range.page,"jlu-ref-source"),canvas);
    }
    full.width=0;full.height=0;
  }
}
function appendPowerEffect(card,effect,doc){
  if(effect.text)card.append(refElement("p",effect.text,"jlu-ref-effect"));
  else if(effect.heading){card.append(refElement("p","Seção do livro; consulte as habilidades seguintes.","jlu-ref-note"));return;}
  const pageLabel="Livro básico · p. "+effect.page+(effect.end!==effect.page?"–"+effect.end:"");
  card.append(refElement("small",pageLabel,"jlu-ref-source"));
  if(!effect.ranges.length||!doc){if(!effect.text)card.append(refElement("p","Trecho textual indisponível. Vincule o PDF original para conferir a página.","jlu-ref-note"));return;}
  const box=refElement("div"),button=refElement("button",effect.text?"Ver trecho original":"Exibir trecho original da habilidade");button.type="button";
  card.append(button,box);
  button.onclick=async()=>{
    if(box.childNodes.length){box.replaceChildren();button.textContent="Ver trecho original";return;}
    button.disabled=true;button.textContent="Carregando trecho…";
    try{await renderEffectExcerpt(doc,effect.ranges,box);button.textContent="Ocultar trecho original";}
    catch(err){console.warn(err);button.textContent="Tentar trecho original novamente";}
    finally{button.disabled=false;}
  };
  if(!effect.text){card.append(refElement("p","O texto não pôde ser extraído; exibindo o trecho exato do livro.","jlu-ref-note"));requestAnimationFrame(()=>{if(card.isConnected&&doc===bookDocument)button.click();});}
}

let restoringBook=null;
function restoreLocalBook(d){
  if(bookDocument||restoringBook)return;
  restoringBook=(async()=>{try{const bytes=await readSnapshot("rulebook");if(!bytes)return;await loadLocalBook(bytes instanceof Uint8Array?bytes:new Uint8Array(bytes));d.querySelector("[data-ref-book-status]").textContent="Livro vinculado neste navegador. Nenhum arquivo enviado.";if(d.open&&d._entry)renderReferenceDetail(d,d._entry);}catch(e){console.warn("Livro local não disponível",e);}finally{restoringBook=null;}})();
}
async function unlinkBook(d){
  if(!confirm("Remover a cópia local do livro? As fichas salvas não serão afetadas."))return;
  try{const db=await sheetDatabase();await new Promise((resolve,reject)=>{const tx=db.transaction("snapshots","readwrite");tx.objectStore("snapshots").delete("rulebook");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});if(bookTask)await bookTask.destroy();bookTask=null;bookDocument=null;effectPageCache.clear();d.querySelector("[data-ref-book-status]").textContent="Livro desvinculado. O catálogo continua disponível.";if(d._entry)renderReferenceDetail(d,d._entry);}catch(e){console.warn(e);}
}
function refDialog(){
  let d=el("jluReferenceDialog");if(d)return d;
  d=document.createElement("dialog");d.id="jluReferenceDialog";d.className="jlu-reference-dialog";
  d.innerHTML='<header><strong>Biblioteca de regras JLU</strong><button type="button" data-ref-close aria-label="Fechar">×</button></header><div class="jlu-ref-tools"><input type="search" data-ref-query placeholder="Nome, habilidade ou termo…" aria-label="Pesquisar no catálogo"><select data-ref-kind aria-label="Categoria"><option value="">Todas as categorias</option><option>Origem</option><option>Arquétipo</option><option>Poder</option><option>Traço</option><option>Conhecimento</option><option>Limitação</option><option>Equipamento</option></select><button type="button" data-ref-clear>Limpar</button></div><p class="jlu-ref-note" data-ref-note></p><p class="jlu-ref-count" data-ref-count role="status" aria-live="polite"></p><button type="button" data-ref-back>← Voltar aos resultados</button><div class="jlu-ref-layout"><div class="jlu-ref-list-pane"><nav data-ref-results aria-label="Resultados"></nav><button type="button" data-ref-more hidden>Mostrar mais resultados</button></div><article data-ref-detail aria-label="Detalhes da regra"></article></div><details class="jlu-ref-sources"><summary>Fontes e arquivos locais</summary><footer><button type="button" data-ref-book>Vincular livro básico local</button><button type="button" data-ref-unlink>Desvincular livro</button><input type="file" accept="application/pdf,.pdf" data-ref-file hidden><span data-ref-book-status>PDF não vinculado. O arquivo permanece no seu dispositivo.</span><button type="button" data-ref-pack>Importar descrições dos poderes (.json)</button><button type="button" data-ref-pack-remove hidden>Remover descrições locais</button><input type="file" accept="application/json,.json" data-ref-pack-file hidden><span data-ref-pack-status>Catálogo leve não vinculado.</span></footer></details>';
  document.body.appendChild(d);const q=s=>d.querySelector(s);
  q("[data-ref-close]").onclick=()=>d.close();
  function search(){d._refLimit=30;d.dataset.refView="results";renderReferenceList(d);}
  q("[data-ref-query]").oninput=search;
  q("[data-ref-kind]").onchange=search;
  q("[data-ref-clear]").onclick=()=>{q("[data-ref-query]").value="";q("[data-ref-kind]").value="";search();q("[data-ref-query]").focus();};
  q("[data-ref-back]").onclick=()=>{d.dataset.refView="results";d.scrollTop=0;const selected=q("[data-ref-results] button.active");if(selected)selected.focus({preventScroll:true});else q("[data-ref-query]").focus({preventScroll:true});};
  q("[data-ref-more]").onclick=()=>{d._refLimit=(d._refLimit||30)+30;renderReferenceList(d,undefined,true);};
  q("[data-ref-book]").onclick=()=>q("[data-ref-file]").click();
  q("[data-ref-unlink]").onclick=()=>unlinkBook(d);
  q("[data-ref-pack]").onclick=()=>q("[data-ref-pack-file]").click();
  q("[data-ref-pack-remove]").onclick=()=>unlinkEffectPack(d);
  q("[data-ref-pack-file]").onchange=async()=>{const input=q("[data-ref-pack-file]"),file=input.files?.[0],status=q("[data-ref-pack-status]");if(!file)return;status.textContent="Verificando catálogo de poderes…";try{if(file.size>2000000)throw Error("Selecione o pacote JSON de descrições, não o backup da ficha.");const data=validateEffectPack(JSON.parse(await file.text()));localEffectPack=data;try{await persistEffectPack(data);refreshEffectPackStatus(d);}catch(e){refreshEffectPackStatus(d);status.textContent="Descrições disponíveis nesta sessão; não foi possível salvar no dispositivo.";}if(d._entry)renderReferenceDetail(d,d._entry);}catch(e){status.textContent=e.message||"Falha ao importar descrições.";console.warn(e);}finally{input.value="";}};
  q("[data-ref-file]").onchange=async()=>{
    const file=q("[data-ref-file]").files?.[0];if(!file)return;
    const status=q("[data-ref-book-status]");status.textContent="Verificando livro…";
    try{
      const bytes=new Uint8Array(await file.arrayBuffer());
      await loadLocalBook(bytes);
      try{await saveLocalBook(bytes);status.textContent="Livro vinculado neste navegador. Nenhum arquivo enviado.";}catch(e){status.textContent="Livro vinculado nesta sessão; armazenamento permanente indisponível.";}
      if(d._entry)renderReferenceDetail(d,d._entry);
    }catch(e){status.textContent=e.message||"Não foi possível abrir o livro.";console.warn(e);}
    finally{q("[data-ref-file]").value="";}
  };
  d.addEventListener("close",()=>{bookGeneration++;if(wizardReturning){wizardReturning=false;renderWizard();}});
  return d;
}
function refElement(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
// Presentation-only search index: never used to determine costs, grants or rules.
let referenceSearchCache=null,referenceSearchSource=null;
function buildReferenceSearch(entries){
 return entries.map((e,i)=>{
  const name=refNorm(e.name),terms=refNorm([e.name,e.summary,e.keywords,e.category,...(e.sections||[]).map(s=>s.name)].join(" "));
  return {entry:e,name,terms,order:i};
 });
}
function filterReferenceSearch(index,query,kind){
 const q=refNorm(query),tokens=q.split(" ").filter(Boolean);
 function rank(row){if(!q)return 0;if(row.name===q)return 0;if(row.name.startsWith(q))return 1;if(row.name.includes(q))return 2;if(tokens.every(t=>row.name.includes(t)))return 3;return 4;}
 return index.filter(r=>(!kind||r.entry.kind===kind)&&tokens.every(t=>r.terms.includes(t))).sort((a,b)=>rank(a)-rank(b)||a.order-b.order);
}
function renderReferenceList(d,selected,preserveScroll=false){
  if(!referenceData)return;
  if(referenceSearchSource!==referenceData){referenceSearchSource=referenceData;referenceSearchCache=buildReferenceSearch(referenceData.entries);}
  const q=d.querySelector("[data-ref-query]").value,kind=d.querySelector("[data-ref-kind]").value;
  const host=d.querySelector("[data-ref-results]"),scroll=host.scrollTop;
  const items=filterReferenceSearch(referenceSearchCache,q,kind),limit=d._refLimit||30;
  const fragment=document.createDocumentFragment();
  for(const row of items.slice(0,limit)){
    const e=row.entry,b=refElement("button",undefined,"jlu-ref-result");
    b.type="button";b.append(refElement("strong",e.name),refElement("small",e.kind+" · p. "+e.page));
    const active=e===(selected||d._entry);b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));
    b.onclick=()=>{
      // Preserve the results DOM and scroll position on selection.
      for(const node of host.querySelectorAll("button.active")){node.classList.remove("active");node.setAttribute("aria-pressed","false");}
      b.classList.add("active");b.setAttribute("aria-pressed","true");
      renderReferenceDetail(d,e);d.dataset.refView="detail";d.scrollTop=0;
    };
    fragment.append(b);
  }
  if(!items.length)fragment.append(refElement("p","Nenhuma entrada encontrada. Tente outro termo ou categoria."));
  host.replaceChildren(fragment);host.scrollTop=preserveScroll?scroll:0;
  d.querySelector("[data-ref-count]").textContent=items.length+" resultado(s)"+(items.length>limit?" · exibindo "+limit:"");
  d.querySelector("[data-ref-more]").hidden=items.length<=limit;
}
function grantOriginEntry(entry){
  const sheet=activeSheet(),kind=entry.kind,existing=schema.fields.find(s=>refKind(s.name)===kind&&refMatch(get(s.name),kind)===entry);
  if(existing){return "Já registrado. Confira se o benefício gratuito ou a evolução foi contabilizado no custo existente.";}
  const slot=schema.fields.find(s=>refKind(s.name)===kind&&!trim(get(s.name)));
  if(!slot)return "Não há linha livre para este benefício.";
  set(slot.name,entry.name+(kind==="Poder"?" · Grau 1":""),{immediate:true});
  const cost=referenceCostField(slot.name);if(fieldSpec(cost))set(cost,"0",{immediate:true});
  return "Benefício registrado a 0 PAX; confira demais escolhas e requisitos.";
}
function appendOriginGrants(host,d,entry){
  const sheet=activeSheet();
  if(entry.name==="Construto"&&originChoice(sheet,"Melhoria")!=="computador embutido")return;
  const groups=ORIGIN_GRANTS[entry.name]||[];if(!groups.length)return;
  const box=refElement("section",undefined,"jlu-ref-ability");box.append(refElement("strong","Benefícios de Origem — aplicação assistida"),refElement("p","Escolhas explícitas. Não substitui compras já registradas nem aplica efeitos circunstanciais."));host.append(box);
  const status=refElement("p","");box.append(status);
  for(const [kind,...names] of groups){
    const options=referenceData.entries.filter(e=>e.kind===kind&&(names.includes(e.name)||(names.includes("*")&&(kind!=="Traço"||e.fixedCost===4))));
    if(!options.length)continue;
    const row=refElement("div",undefined,"jlu-session-actions"),select=refElement("select");
    for(const e of options){const o=refElement("option",e.name);o.value=e.name;select.append(o);}
    const b=refElement("button","Registrar gratuito");b.type="button";b.onclick=()=>{
      if(d._sheetId!==activeId||refMatch(get("Origin"),"Origem")!==entry){status.textContent="Preencha esta Origem na ficha antes de aplicar.";return;}
      const selected=options.find(e=>e.name===select.value),key=entry.name+":"+kind+":"+names.join("|"),sheet=activeSheet();
      if(entry.name==="Construto"&&originChoice(sheet,"Melhoria")!=="computador embutido"){status.textContent="Registre a escolha Computador Embutido na linha de Origem antes de conceder Tecnologia.";return;}
      if(sheet.originGrants?.[key]){status.textContent="Este benefício já foi registrado. Revise a ficha antes de alterar escolhas.";return;}
      if(!confirm("Registrar "+selected.name+" como benefício gratuito de "+entry.name+"?"))return;
      const message=grantOriginEntry(selected);status.textContent=message;
      if(message.startsWith("Benefício registrado")){
        (sheet.originGrants??={})[key]=selected.name;
        if(kind==="Poder"){
          const slot=schema.fields.find(s=>refKind(s.name)==="Poder"&&refMatch(get(s.name),"Poder")===selected);
          if(slot&&powerStandardCost(sheet,slot.name,selected,entry)===0){
            const cost=referenceCostField(slot.name);(sheet.autoCosts??={})[cost]="0";
          }
        }
        recalc();syncNativeFields();renderBudget();persist(true);b.disabled=true;
      }
    };row.append(select,b);box.append(row);
  }
}
function renderReferenceDetail(d,e){
  bookGeneration++;d._entry=e;
  const h=d.querySelector("[data-ref-detail]");h.replaceChildren();h.scrollTop=0;
  h.append(refElement("h2",e.name),refElement("p",e.kind+" · Livro básico, p. "+e.page+(e.end!==e.page?"–"+e.end:"")+(e.cost!=null?" · "+e.cost+" PAX/Grau (custo indicado)":e.fixedCost!=null?" · "+e.fixedCost+" PAX por compra":"")));
  if(e.summary)h.append(refElement("p",e.summary));
  if(e.category)h.append(refElement("p","Categoria: "+e.category));
  if(e.kind==="Equipamento"){
    h.append(refElement("p","Equipamento comum: registre nome, custo e benefícios nos campos existentes conforme a ficha e o Editor. A biblioteca é consultiva; não aplica PAX, modificadores ou usos automaticamente.","jlu-ref-note"));
    if(e.category==="Arma"||e.category==="Melhoria de arma")h.append(refElement("p","Bônus de armas não cumulativos. Nomeie a arma; armas à distância fora do alcance efetivo sofrem Desvantagem (pp. 69–70).","jlu-ref-note"));
    if(e.category==="Material Especial")h.append(refElement("p","Em armas marciais, o material integra a arma; em armas à distância, é munição. Ao fim de uma Cena em que a munição especial foi utilizada, role o Dado de Dano do Tier: resultado 1 esgota a munição (p. 70).","jlu-ref-note"));
    if(e.category==="Armadura")h.append(refElement("p","Bônus somente enquanto vestida. Uma armadura por vez; incompatível com Exoesqueleto (p. 70).","jlu-ref-note"));
    if(e.category==="Apetrecho")h.append(refElement("p","3 usos, recarregados no começo de cada Edição; utilizar exige uma Ação (pp. 70–71). Controle os usos manualmente.","jlu-ref-note"));
  }
  if(e.kind==="Conhecimento")h.append(refElement("p","Perícias na ficha correspondem aos Conhecimentos do livro. A compra concede todas as habilidades listadas; benefícios gratuitos e descontos podem alterar o custo base.","jlu-ref-note"));
  if(e.kind==="Limitação")h.append(refElement("p","Defina a fonte, a circunstância e a consequência com o Editor. Limitações personalizadas são permitidas. Nenhum efeito ou desconto é aplicado automaticamente.","jlu-ref-note"));
  if(e.kind==="Origem"){
    h.append(refElement("p","Durante a criação, um Grau de um Poder do Kit é gratuito. Fora do Kit, o custo é dobrado e o limite de Grau é um abaixo do Tier; Humanos não podem comprar fora de seu Kit (p. 53).","jlu-ref-note"));
    const instructions={
      "Construto":"Nas linhas da Origem, registre Melhoria: Computador Embutido (ou Arma Acoplada / IA Tática) e Manipulação Elemental: nome do elemento escolhido (ex.: Hidrocinese). Apenas escolhas explícitas são usadas no cálculo.",
      "Homo Magi":"Na linha da Origem, registre Tradição Mágica: Feitiçaria (ou Artes Ocultas / Pacto das Trevas). Escolha feita na criação e não alterável depois (p. 154).",
      "Novo Deus":"No Tier A/S, registre Ascensão Divina: nome exato do Poder fora do Kit escolhido. Somente esse Poder tem custo normal; os demais custos fora do Kit continuam em revisão manual.",
      "Clone":"Registre matriz, Conhecimento e Algo Mais nas linhas da Origem. O Kit e os custos requerem revisão individual.",
      "Kryptoniano":"Sangue de Krypton: Potência e RD recebem bônus igual ao Tier. Registre nos modificadores manuais, sem repetir bônus. A exposição solar e Kryptonita exigem controle do Editor."
    };
    if(instructions[e.name])h.append(refElement("p",instructions[e.name],"jlu-ref-note"));
    if(editorAllowed())appendOriginGrants(h,d,e);
  }
  const additional=e.kind==="Poder"&&refNorm(e.name)==="treinamento adicional";
  // Compra repetível (p. 78): em consulta geral, não reutilizar a primeira compra.
  const existing=additional?null:schema.fields.find(x=>refKind(x.name)===e.kind&&refMatch(get(x.name),e.kind)===e)?.name;
  const field=d._field||existing||(e.kind==="Origem"?"Origin":e.kind==="Arquétipo"?"Archetype":schema.fields.find(x=>refKind(x.name)===e.kind&&!trim(get(x.name)))?.name||""),matching=refMatch(get(field),refKind(field))===e;
  let grade=matching?refGrade(get(field)):null;
  const grades=[...new Set(e.sections.map(s=>s.grade).filter(Boolean))].sort((a,b)=>a-b);
  let gradeSelect=null,senseSelect=null;
  const specialSense=e.kind==="Poder"&&refNorm(e.name)==="sentidos aprimorados";
  if(specialSense){
    const label=refElement("label","Escolha o sentido e a modalidade (pp. 136–137): ");
    senseSelect=refElement("select");const blank=refElement("option","Escolha não registrada");blank.value="";senseSelect.append(blank);
    for(const v of SENSE_CHOICES)for(const choice of v.choices){const opt=refElement("option",v.name+" — "+choice+" ("+v.price+" PAX/Grau)");opt.value=v.name+": "+choice;senseSelect.append(opt);}
    const chosen=matching?senseChoice(get(field)):null;if(chosen)senseSelect.value=chosen.group+": "+chosen.name;
    label.append(senseSelect);h.append(label);
  }
  if(e.kind==="Poder"&&(grades.length||e.cost!=null||specialSense)){
    const row=refElement("div",undefined,"jlu-ref-grade");const label=refElement("label","Grau atual ou em consulta ");
    gradeSelect=refElement("select");const empty=refElement("option","Não informado");empty.value="";gradeSelect.append(empty);
    for(let n=1;n<=(grades.length?Math.max(...grades):5);n++){const opt=refElement("option","Grau "+n);opt.value=String(n);gradeSelect.append(opt);}
    gradeSelect.value=grade==null?"":String(grade);label.append(gradeSelect);row.append(label);h.append(row);
  }
  const flags=refElement("p",undefined,"jlu-ref-note");h.append(flags);
  const list=refElement("div",undefined,"jlu-ref-abilities");h.append(list);
  const sections=powerSections(e);
  const integratedEffects=builtInPowerEffects(e,sections);
  let effects=integratedEffects;
  const effectDoc=bookDocument,effectPack=localEffectPack,hasEffectSource=!!(integratedEffects||effectDoc||effectPack);
  if(integratedEffects&&e.builtInGeneral?.text){
    const general=refElement("details",undefined,"jlu-ref-ability");
    general.append(refElement("summary","Regras gerais, aquisição e condições do poder"));
    appendPowerEffect(general,e.builtInGeneral,effectDoc);
    h.insertBefore(general,list);
  }
  if(e.kind==="Poder"&&!hasEffectSource&&sections.some(s=>!s.summary&&!/^GRAU\s+\d+$/i.test(s.name))){const help=refElement("section",undefined,"jlu-ref-source-notice");help.append(refElement("strong","Descrições completas não vinculadas"),refElement("p","Os resumos disponíveis aparecem abaixo. Para consultar todos os efeitos, importe uma única vez o catálogo leve (.json) ou vincule o PDF oficial."));const b=refElement("button","Importar catálogo de descrições");b.type="button";b.onclick=()=>d.querySelector("[data-ref-pack-file]").click();const pdf=refElement("button","Vincular PDF");pdf.type="button";pdf.onclick=()=>d.querySelector("[data-ref-file]").click();help.append(b,pdf);h.insertBefore(help,list);}
  function showSections(){
    grade=gradeSelect?.value?Number(gradeSelect.value):null;list.replaceChildren();
    const tier=get("Tier"),tierLimit={D:2,C:3,B:4,A:5}[tier];
    const martial=martialTraining(e);
    flags.textContent=e.kind==="Poder"?(grade==null?"Informe um Grau para separar habilidades atuais e futuras.":"Grau "+grade+" · Habilidades dos Graus adquiridos, salvo exceções específicas do livro."):"";
    if(martial)flags.textContent=(grade?"Grau "+grade+" · "+martialChoiceCount(grade)+" técnicas escolhidas pela progressão normal. ":"")+"No Grau 1, escolha 2 técnicas de Grau 1, no máximo uma Passiva; a cada Grau posterior, escolha mais uma técnica de Grau igual ou inferior. Treinamento Adicional pode conceder outras técnicas. Consultar não significa adquirir (pp. 73–78).";
    if(additional)flags.textContent="3 PAX por compra, repetível. Escolha uma técnica adicional de Treinamento Marcial que já possua; registre a técnica na ficha e confira os requisitos com o Editor (p. 78).";
    if(e.name==="Mimetismo Animal")flags.textContent=(grade?"Grau "+grade+": até "+grade+" adaptações. ":"")+"Escolha adaptações elegíveis; 1 DET por adaptação ativada, duração de Cena (p. 143). Consultar não significa ativar; o livro não especifica o tipo de Ação neste quadro.";
    if(specialSense){const selected=senseChoice(e.name+" "+(senseSelect?.value||""));flags.textContent="Escolha um sentido e uma modalidade. +2 por Grau em Testes de Mente que envolvam o sentido escolhido; ativação de 1 DET para a modalidade especial. "+(selected?selected.price+" PAX/Grau, antes de descontos.":"Visão 3 PAX/Grau; Audição ou Olfato 2 PAX/Grau. Sem escolha inequívoca, custo manual.");}
    if(grade&&tierLimit&&grade>tierLimit)flags.textContent+=" Atenção: ultrapassa o limite padrão do Tier "+tier+".";
    if(e.kind==="Poder"&&grade&&tierLimit&&tier!=="S"&&grade===tierLimit)flags.textContent+=" O Grau máximo do Tier é reservado ao Kit de Origem; verifique se este poder pertence ao Kit.";
    if(e.kind==="Arquétipo"){const count={E:0,D:2,C:2,B:3,A:3,S:4}[tier];flags.textContent="Escolha "+(count??"as")+" habilidades conforme o Tier; consultar não significa adquirir todas.";}
    let lastDisplayedGrade=null;
    for(const s of sections){
      const isGrade=e.kind==="Poder"&&/^GRAU\s+\d+$/i.test(s.name);
      if(e.kind==="Poder"&&s.grade&&s.grade!==lastDisplayedGrade&&!isGrade){const heading=refElement("h3","Grau "+s.grade,"jlu-ref-grade-heading");list.append(heading);}
      if(s.grade)lastDisplayedGrade=s.grade;
      const card=refElement("section",undefined,isGrade?"jlu-ref-ability jlu-ref-grade-heading":"jlu-ref-ability");
      if(s.grade&&grade!=null)card.dataset.availability=s.grade<=grade?(martial||s.optionList?"eligible":"current"):"future";
      const label=s.adaptation?"Grau "+s.grade+" · Adaptação selecionável (não é bônus permanente)":s.ruleNote?"Regra geral do Poder — não é habilidade independente":s.optionList?(s.grade?"Grau "+s.grade+" · ":"")+"Opção selecionável, não habilidade independente":s.grade?(grade==null?"Grau "+s.grade:s.grade<=grade?(martial?"Grau "+s.grade+" · Elegível para escolha":"Grau "+s.grade+" · Disponível pelo Grau"):"Grau "+s.grade+" · Evolução futura"):"Regra / opção";
      card.append(refElement("small",label),refElement("strong",s.name));
      const effect=effects?.get(s.name);
      const technique=martial?martialTechniqueInfo(s):null;
      const meta=technique?[technique.activation,technique.passive?"Sem ativação":technique.resolve+" Determinação"].join(" · "):[s.activation,s.costLabel||(s.resolve!=null?s.resolve+" Determinação":s.activation==="Passiva"?"Sem ativação":null)].filter(Boolean).join(" · ");
      // Metadados auditados distinguem Carga, custos variáveis e custos de Determinação.
      if(meta&&(e.reviewedActivation||! /^(Ativação:|Custo de Ativação:)/i.test(effect?.text||"")))card.append(refElement("p",meta));
      if(effect){appendPowerEffect(card,effect,effectDoc);}
      else if(isGrade&&effects!==null&&!s.summary)card.append(refElement("p","Habilidades deste Grau abaixo.","jlu-ref-note"));
      else if(s.summary){card.append(refElement("p",s.summary,"jlu-ref-effect"));if(s.summaryType==="resumo-editorial")card.append(refElement("small","Resumo de regras · Livro básico, p. "+e.page+(e.end!==e.page?"–"+e.end:""),"jlu-ref-source"));}
      else if(e.kind==="Poder"&&hasEffectSource&&effects===null)card.append(refElement("p","Carregando descrição…","jlu-ref-note"));
      else if(!s.heading){const read=refElement("button","Ver regras no livro");read.type="button";read.onclick=()=>{if(!bookDocument){d.querySelector("[data-ref-file]").click();return;}const existing=h.querySelector(".jlu-ref-book-pages");if(existing){existing.scrollIntoView({block:"start"});return;}renderBookPages(d,e,h,read).then(()=>h.querySelector(".jlu-ref-book-pages")?.scrollIntoView({block:"start"})).catch(console.warn);};card.append(read);}
      if(s.kit?.length)card.append(refElement("p",s.kit.join(" · ")));
      if(editorAllowed()&&e.kind==="Arquétipo"&&s.ability&&refMatch(get("Archetype"),"Arquétipo")===e){const add=refElement("button","Adicionar habilidade à ficha");add.type="button";add.onclick=()=>{if(d._sheetId!==activeId)return;const fields=["Archetype Line 2","Archetype Line 3","Archetype Line 4","Archetype Line 5"];if(fields.some(k=>refNorm(get(k))===refNorm(s.name)))return;const slot=fields.find(k=>!trim(get(k)));const limit={E:0,D:2,C:2,B:3,A:3,S:4}[get("Tier")];if(!slot||fields.filter(k=>trim(get(k))).length>=(limit??4)){flags.textContent="Limite de habilidades do Arquétipo atingido; revise as escolhas.";return;}set(slot,s.name,{immediate:true});add.disabled=true;add.textContent="Adicionada";};card.append(add);}
      list.append(card);
    }
    if(!sections.length&&e.kind==="Poder"){
      const effect=effects?.get(e.name);
      if(effect){const card=refElement("section",undefined,"jlu-ref-ability");card.append(refElement("strong","Regra do poder"));appendPowerEffect(card,effect,effectDoc);list.append(card);}
      else if(hasEffectSource&&effects===null)list.append(refElement("p","Carregando regra do livro…","jlu-ref-note"));
      else list.append(refElement("p","Consulte as páginas originais para esta regra.","jlu-ref-note"));
    }else if(!e.sections.length&&!e.summary)list.append(refElement("p","Esta entrada possui regras próprias. Consulte a página original."));
  }
  if(gradeSelect)gradeSelect.onchange=showSections;if(senseSelect)senseSelect.onchange=showSections;showSections();
  if(e.kind==="Poder"&&hasEffectSource&&!integratedEffects){loadPowerEffects(e,sections).then(result=>{if(d._entry!==e||!h.contains(list)||bookDocument!==effectDoc||localEffectPack!==effectPack)return;effects=result;showSections();}).catch(err=>{console.warn("Descrição local indisponível",err);if(d._entry===e&&h.contains(list)){effects=new Map();showSections();}});}
  if(e.kind==="Poder")h.append(refElement("p",integratedEffects?"Descrições integradas à biblioteca, extraídas do livro básico. O PDF é opcional.":effectPack?"Descrições do catálogo local, extraídas do livro básico.":effectDoc?"Descrições extraídas do PDF local.":"Resumos de regras disponíveis acima; para o catálogo completo, vincule o PDF ou importe o pacote de descrições.","jlu-ref-note"));
  else if(e.sections.some(s=>!s.summary&&!s.heading))h.append(refElement("p","As entradas sem resumo individual podem ser consultadas diretamente nas páginas do livro vinculado.","jlu-ref-note"));
  if(editorAllowed()&&field&&refKind(field)===e.kind){
    const apply=refElement("button",d._field?"Preencher nome na ficha":"Adicionar à ficha");apply.type="button";h.append(apply);
    const standard=refElement("label",undefined,"jlu-ref-check");let check=null,priceMode=null;
    if((e.kind==="Poder"&&(((e.cost!=null||specialSense)&&gradeSelect)||e.fixedCost!=null))||(["Traço","Conhecimento"].includes(e.kind)&&e.fixedCost!=null)){check=refElement("input");check.type="checkbox";standard.append(check,document.createTextNode(" Preencher também o custo base em PAX (sem descontos ou exceções)"));h.append(standard);}
    if(e.kind==="Poder"&&(e.cost!=null||specialSense)&&gradeSelect){const l=refElement("label","Regra de custo (p. 53): ");priceMode=refElement("select");for(const [v,t] of [["base","Normal / sem ajustes"],["free","Um Grau gratuito do Kit (criação)"],["outside","Fora do Kit — custo dobrado"]]){const o=refElement("option",t);o.value=v;priceMode.append(o);}l.append(priceMode);h.append(l);}
    apply.onclick=()=>{
      if(d._sheetId!==activeId){d.close();return;}
      const degree=gradeSelect?.value?Number(gradeSelect.value):null;
      if(e.kind==="Poder"&&gradeSelect&&!degree){flags.textContent="Escolha o Grau antes de preencher.";return;}
      if(!d._field&&trim(get(field))&&!matching&&!confirm("Substituir o campo "+labelFor(field)+"?"))return;
      const current=trim(get(field));
      const chosenSense=specialSense?senseChoice(e.name+" "+(senseSelect?.value||"")):null;
      if(specialSense&&!chosenSense){flags.textContent="Escolha um sentido e uma modalidade antes de preencher. Registros antigos podem ser revisados manualmente.";return;}
      const chosenName=specialSense?e.name+" · "+chosenSense.group+": "+chosenSense.name:e.name;
      const price=specialSense?chosenSense.price:e.cost;
      if(specialSense&&matching&&current&&!senseChoice(current)&&!confirm("Esta linha contém uma descrição anterior. Substituí-la pela modalidade escolhida?"))return;
      if(e.kind==="Limitação"&&matching&&current&&refNorm(current)!==refNorm(e.name)){if(!confirm("Substituir a descrição personalizada da Limitação pelo nome do catálogo?"))return;}
      const sheet=activeSheet(),mode=priceMode?.value||"base",origin=get("Origin"),oldCredit=sheet.kitCredit;
      if(check?.checked&&e.kind==="Poder"){
        const originEntry=refMatch(origin,"Origem"),review=powerPurchaseReview(sheet,e,originEntry),member=sheetPowerKit(sheet,originEntry,e);
        if(review){flags.textContent=review+" Desmarque o preenchimento de custo para registrar uma entrada em revisão.";return;}
        if(mode==="free"&&member===false){flags.textContent="O Grau gratuito só pode ser usado em Poder do Kit (p. 53).";return;}
        if(mode==="outside"&&member===true){flags.textContent="Este Poder pertence ao Kit; não aplique custo dobrado.";return;}
        if(mode==="base"&&member===false&&price!=null&&!originCostChoice(sheet,e,originEntry)?.normal){flags.textContent="Poder fora do Kit: use custo dobrado ou registre a exceção manualmente (p. 53).";return;}
        if(mode==="outside"&&originCostChoice(sheet,e,originEntry)?.normal){flags.textContent="Ascensão Divina: o Poder escolhido custa o valor padrão, sem dobrar.";return;}
        if(originPowerGrant(sheet,field,e,originEntry)){flags.textContent="Benefício de Origem registrado. Desmarque o custo para preservar a automação existente ou revisar o custo manualmente.";return;}
      }
      if(check?.checked&&mode==="free"){
        if(!trim(origin)||!degree){flags.textContent="Escolha a Origem e o Grau.";return;}
        if(oldCredit&&oldCredit.field!==field){flags.textContent="Já existe um Grau gratuito do Kit registrado em outra linha. Revise essa compra antes de mudar a escolha.";return;}
        if(!confirm("Confirmar que este Poder pertence ao Kit da Origem e usar o Grau gratuito de criação?"))return;
      }
      if(check?.checked&&mode==="outside"){
        if(refMatch(origin,"Origem")?.name==="Humano"){flags.textContent="Humanos não podem comprar Poderes fora do Kit (p. 53).";return;}
        if(!confirm("Confirmar que este Poder está fora do Kit e não possui exceção de custo?"))return;
      }
      // Preservar descrição de técnica escolhida já anotada na linha.
      if(additional&&matching&&current&&refNorm(current)!==refNorm(e.name)){
        if(!confirm("Substituir a técnica adicional registrada nesta linha?"))return;
      }
      if(martialTraining(e)&&matching&&current&&refNorm(current)!==refNorm(e.name+(degree?" Grau "+degree:""))){
        if(!confirm("Esta linha contém informações adicionais. Substituir pelo nome e Grau?"))return;
      }
      if(additional&&!schema.fields.some(s=>refKind(s.name)==="Poder"&&martialTraining(refMatch(get(s.name),"Poder")))){
        flags.textContent="Adquira primeiro um Treinamento Marcial (p. 78).";return;
      }
      set(field,chosenName+(degree?" · Grau "+degree:""));
      if(check?.checked&&(degree||e.fixedCost!=null)){
        const costField=referenceCostField(field);
        if(fieldSpec(costField)){
          if(mode==="free"){sheet.kitCredit={field,origin,name:e.name};}
          else if(sheet.kitCredit?.field===field)delete sheet.kitCredit;
          const choice=originCostChoice(sheet,e,refMatch(origin,"Origem"));
          const base=(e.kind==="Poder"?e.fixedCost:nonPowerPurchaseCost(sheet,field,e,refMatch(origin,"Origem")))??(price-(choice?.discount||0))*(mode==="free"?Math.max(0,degree-1):degree)*(mode==="outside"?2:1);
          if(Number.isFinite(base)){set(costField,String(base),{immediate:true});if(e.kind!=="Poder"){(sheet.autoCosts??={})[costField]=String(base);persist(true);}}
        }
      }
      updateReferenceHint();d.close();
    };
  }
  const exact=refElement("button",bookDocument?"Abrir páginas originais do livro":(integratedEffects||e.kind!=="Poder")?"Vincular PDF original (opcional)":"Vincular PDF para ler as regras completas");exact.type="button";h.append(exact);
  exact.onclick=()=>{if(!bookDocument){d.querySelector("[data-ref-file]").click();return;}renderBookPages(d,e,h,exact).catch(err=>{console.error(err);exact.textContent="Falha ao abrir páginas. Tentar novamente.";exact.disabled=false;});};
  h.append(refElement("p","Índice auxiliar: conferir efeitos completos, requisitos e exceções no livro. Habilidades de magia, artefatos e tecnologia podem ter escolhas próprias.", "jlu-ref-note"));
}
async function renderBookPages(d,e,host,button){
  const epoch=++bookGeneration;button.disabled=true;
  const box=refElement("div",undefined,"jlu-ref-book-pages");host.append(box);
  const end=Math.min(e.end,e.page+9,bookDocument.numPages);
  for(let n=e.page;n<=end;n++){
    if(epoch!==bookGeneration||!d.open)return;
    const p=await bookDocument.getPage(n);if(epoch!==bookGeneration||!d.open)return;
    const v=p.getViewport({scale:1.4}),canvas=refElement("canvas");
    canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);canvas.setAttribute("aria-label","Página "+n+" do livro");
    box.append(refElement("h4","Página "+n),canvas);
    await p.render({canvasContext:canvas.getContext("2d"),viewport:v}).promise;
  }
  if(epoch===bookGeneration)button.textContent="Páginas originais exibidas";
}
async function openReference(context=true){
  try{
    await loadReference();const d=refDialog(),field=context?referenceField:"";
    d._field=field;d._sheetId=activeId;d._entry=null;d._refLimit=30;d.dataset.refView="results";d.scrollTop=0;
    const kind=refKind(field),entry=contextualReference(get(field),kind);
    d.querySelector("[data-ref-kind]").value=entry?.kind||(kind==="Poder"?"":kind);
    d.querySelector("[data-ref-query]").value=entry?entry.name:kind?get(field).replace(/\s*(?:·|-)?\s*grau\s+[1-5iv]+\s*$/i,""):"";
    d.querySelector("[data-ref-note]").textContent=referenceData.entries.length+" entradas · "+referenceData.source;refreshEffectPackStatus(d);
    d.querySelector("[data-ref-detail]").replaceChildren(refElement("p","Selecione uma entrada para consultar."));
    renderReferenceList(d,entry);if(entry){renderReferenceDetail(d,entry);d.dataset.refView="detail";}if(!d.open)d.showModal();restoreLocalBook(d);restoreEffectPack(d);
  }catch(e){setStatus("Não foi possível carregar o catálogo de regras","error");console.error(e);}
}
function backupAllSheets(){
  const blob=new Blob([JSON.stringify({type:"terra-omega-jlu-backup",version:1,items:state.items},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="terra-omega-fichas-jlu.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function changePurchasedResolve(){
  const input=el("jluResolvePurchase"),sheet=activeSheet();if(!input||!sheet)return;
  const old=Math.max(0,Math.floor(num(sheet.purchasedResolve))),next=Math.max(0,Math.min(10000,Math.floor(num(input.value))));
  sheet.purchasedResolve=next;set("Resolve Base",num(get("Resolve Base"))+next-old,{immediate:true});input.value=String(next);
}
async function recoverPrevious(){
  try{const prev=await readSnapshot("previous");if(!validSnapshot(prev)){setStatus("Nenhum backup anterior disponível","idle");return;}
    if(!confirm("Importar cópias das fichas do backup anterior, preservando as atuais?"))return;
    const copies=prev.state.items.map(s=>{const n=clone(s);n.id=uid();delete n.sharedRevision;n.title=(n.title||"Ficha")+" · recuperada";n.manualTitle=true;return n;});
    state.items.push(...copies);activeId=copies[0].id;recalc();persist(true);renderPage();renderBudget();renderMobileEditor();updateReferenceHint();
  }catch(e){setStatus("Não foi possível recuperar o backup","error");}
}

async function importFilledPdf(file){
  let task;
  try{
    if(file.size>40*1024*1024)throw Error("PDF acima de 40 MB.");
    const lib=nativeLib||await import(PDFJS_BASE+"build/pdf.mjs");lib.GlobalWorkerOptions.workerSrc=PDFJS_BASE+"build/pdf.worker.mjs";
    const source=new Uint8Array(await file.arrayBuffer());
    const {PDFDocument}=await import(PDFLIB_URL);
    const originalForm=(await PDFDocument.load(source.slice(),{updateMetadata:false})).getForm();
    task=lib.getDocument({data:source,isEvalSupported:false,enableScripting:false});
    const doc=await task.promise,fields=await doc.getFieldObjects();
    if(doc.numPages!==3||!fields||!["HERO NAME","Tier","PAX TOTAL","Attribute Base 1","Powers Line 1"].every(k=>fields[k]))throw Error("O arquivo não corresponde à ficha oficial JLU.");
    const sheet=newSheet(file.name.replace(/\.pdf$/i,"")),f=sheet.fields;
    for(const k of Object.keys(f)){
      if(CALCULATED.has(k)||!fields[k]?.length)continue;
      const widgets=fields[k],field=widgets[0];let v=field.value;
      // Read the actual AcroForm parent /V, not a viewer widget default.
      // The official PDF stores radio groups as shared names (B, D8, etc.).
      if(["Tier","Damage Dice","Damage Stat","Tired","Wounded","Defeated"].includes(k)||field.type==="radiobutton"||field.type==="checkbox"){
        const value=originalForm.getField(k).acroField.getValue();
        v=typeof value?.decodeText==="function"?value.decodeText():"Off";
      }
      if(v!=null&&typeof v!=="object")f[k]=String(v).slice(0,20000);
    }
    if(!Object.hasOwn(TIER_RULES,f.Tier))throw Error("Tier inválido no PDF.");
    // Resolve Base is an editable PDF field, while purchased PAX metadata belongs to the site.
    // Do not infer purchases from its value: origin and manual modifiers can change the base.
    sheet.title=trim(f["HERO NAME"])||sheet.title;sheet.manualTitle=true;
    state.items.push(sheet);activeId=sheet.id;recalc();persist(true);renderPage();renderBudget();renderMobileEditor();
    alert("Campos importados para uma nova ficha. Confira compras, exceções e custos. A imagem da capa deve ser inserida separadamente.");
  }catch(e){alert(e.message||"Não foi possível importar o PDF.");}finally{if(task)await task.destroy();}
}
function refreshSheetTools(){recalc();syncNativeFields();renderBudget();renderMobileEditorValues();persist(true);}
function reportDialog(id,title){
  let d=el(id);if(d)return d;
  d=document.createElement("dialog");d.id=id;d.className="jlu-reference-dialog";
  const header=refElement("header");header.append(refElement("strong",title));const close=refElement("button","Fechar ×");close.type="button";close.onclick=()=>d.close();header.append(close);d.append(header,refElement("div",undefined,"jlu-tool-body"));document.body.append(d);return d;
}
function reviewSheet(){
  recalc();const d=reportDialog("jluReviewDialog","Revisão da ficha"),h=d.querySelector(".jlu-tool-body");h.replaceChildren();
  h.append(refElement("h2",get("HERO NAME")||"Nova ficha"),refElement("p","Tier "+get("Tier")+" · "+get("PAX AVAILABLE")+" PAX disponíveis"));
  const sheet=activeSheet(),f=sheet.fields,bonus=permanentBonuses(f),auto=sheet.permanentAuto===true;
 if(f.Tier==="S"){
   const box=refElement("section",undefined,"jlu-ref-ability");
   box.append(refElement("h3","Histórico de compras de Atributo — Tier S"),refElement("p","Cada +3 adquirido no Tier S custa 10 PAX. Informe quantos incrementos de +3 foram comprados nos Tiers anteriores, a 5 PAX. Criação direta no S: zero em todos. Não inclua bônus de Poder ou Origem."));
   const prior=validTierSHistory(sheet.tierSPreSteps)?sheet.tierSPreSteps:null,inputs=[];
   for(let i=0;i<6;i++){
     const label=refElement("label",ATTR_LABELS[i]+" — incrementos anteriores: "),input=refElement("input");input.type="number";input.min=0;input.max=Math.min(6,Math.max(0,Math.floor(num(f["Attribute Base "+(i+1)])/3)));input.step=1;input.value=prior?String(prior[i]):"";input.setAttribute("aria-label",ATTR_LABELS[i]+" incrementos anteriores ao Tier S");label.append(input);box.append(label);inputs.push(input);
   }
   const status=refElement("p",prior?"Histórico confirmado.":"Histórico não confirmado: cálculo anterior provisório.");
   const save=refElement("button","Confirmar histórico de Atributos");save.type="button";save.onclick=()=>{
     const values=inputs.map(x=>Number(x.value));
     if(inputs.some((x,i)=>!trim(x.value)||!Number.isSafeInteger(values[i])||values[i]<0||values[i]>Number(x.max))){status.textContent="Preencha os seis campos com inteiros dentro dos limites.";return;}
     if(!confirm("Confirmar histórico de compras e recalcular o orçamento?"))return;
     sheet.tierSPreSteps=values;refreshSheetTools();d.close();reviewSheet();
   };box.append(status,save);h.append(box);
 }
 h.append(refElement("h3","Memória de cálculo"),refElement("p","Base + modificador manual + bônus automático (quando ativado)."));
 const toggle=refElement("button",auto?"Desativar bônus automáticos":"Ativar bônus automáticos confirmados");toggle.type="button";
 toggle.onclick=()=>{if(!auto&&!confirm("Ativar Superforça e Resistência Aprimorada? A interpretação atual de Corpo Robusto (+2 Resistência por Grau) está em revisão por ambiguidade da p. 129; confira com o Editor. Retire dos modificadores manuais apenas os bônus já lançados, para evitar duplicidade. A RD e a iniciativa são demonstradas separadamente."))return;sheet.permanentAuto=!auto;recalc();syncNativeFields();renderBudget();renderMobileEditorValues();persist(true);d.close();reviewSheet();};h.append(toggle);
 for(let i=1;i<=6;i++){const add=auto?(i===1?bonus.power:i===4?bonus.resistance:0):0;h.append(refElement("p",ATTR_LABELS[i-1]+": "+get("Attribute Base "+i)+" + ("+get("Attribute Modifier "+i)+") + "+add+" = "+get("Attribute Total "+i)));}
 for(const [label,keys,total,add] of [["Determinação",["Resolve Base","Resolve Spirit","Resolve Mod"],"Resolve Total",0],["Ataque",["Attack Base","Accuracy Mod","Attack Mod"],"Attack Total",0],["Defesa",["Defense Base","Defense Mod"],"Defense Total",auto?bonus.defense:0],["Bloqueio",["Block Base","Resistance Mod","Block Mod"],"Block Total",0],["Esquiva",["Dodge Base","Agility Mod","Dodge Mod"],"Dodge Total",0]])h.append(refElement("p",label+": "+keys.map(k=>"("+get(k)+")").join(" + ")+(add?" + "+add:"")+" = "+get(total)));
 const genius=refNorm(f.Archetype)==="o genio"||refNorm(f.Archetype)==="genio",mindPenalty=genius?num(f["Attribute Total 5"]):0,initiativeBonus=(bonus.speedConflict?0:bonus.initiative)+bonus.cronalInitiative;
 h.append(refElement("p","Dano: "+get("Damage Total")),refElement("p","Iniciativa de referência: 10 + Agilidade "+get("Attribute Total 3")+" + "+initiativeBonus+(genius?" - Mente "+mindPenalty:"")+" = "+(10+num(get("Attribute Total 3"))+initiativeBonus-mindPenalty)+" (sem outros ajustes; Pouso de Super-Herói e Chegar com Estilo são situacionais)."),refElement("p","RD registrada: "+get("Damage Reduction")+" · contribuição de Resistência Aprimorada: "+bonus.rd+" (confira se já incluída; não somada automaticamente)."));
 for(const note of bonus.notes)h.append(refElement("p",note));
 const missing=[["HERO NAME","Nome do herói"],["Origin","Origem"],["Archetype","Arquétipo"]].filter(x=>!trim(get(x[0]))).map(x=>x[1]+" não informado.");
  const warnings=[...missing,...(activeSheet()._validation||[])];
  for(const msg of warnings)h.append(refElement("p","• "+msg));
  if(!warnings.length)h.append(refElement("p","Nenhum alerta nas verificações implementadas."));
  h.append(refElement("p","Revisão assistida, não certificação integral das regras. Confira benefícios e requisitos específicos no livro.","jlu-ref-note"));
  const b=refElement("button","Copiar relatório");b.type="button";b.onclick=()=>navigator.clipboard.writeText(h.innerText).catch(console.warn);h.append(b);d.showModal();
}
const WIZARD_STEPS=[
  ["Tier","Escolha o Tier. As bases são atualizadas pela ficha (p. 49–50).",["Tier"]],
  ["Origem","Escolha a Origem e consulte o Kit e os benefícios antes de registrá-los (p. 53–59).",["Origin","Origin Line 1","Origin Line 2","Origin Line 3","Origin Line 4"]],
  ["Arquétipo","Escolha o Arquétipo e as habilidades permitidas pelo Tier (p. 60–69).",["Archetype","Archetype Line 2","Archetype Line 3","Archetype Line 4","Archetype Line 5"]],
  ["Atributos","Distribua os atributos. Compras diretas: 5 PAX por +3; no Tier S, 10 PAX por +3 adquirido neste Tier. Confirme o histórico na Revisão da ficha (p. 50–53).",Array.from({length:6},(_,i)=>"Attribute Base "+(i+1))],
  ["Poderes","Escolha os poderes e informe os Graus e custos. Confirme Kit, requisitos e descontos (p. 71–79).",[]],
  ["Conhecimentos e Traços","Registre conhecimentos e traços, inclusive benefícios gratuitos (p. 182–196).",[]],
  ["Detalhes finais","Nome, identidade, limitações e revisão (p. 196–199).",["HERO NAME","SECRET IDENTITY","LIMITATION 1","LIMITATION 2","LIMITATION 3"]]
];
let wizardStep=0,wizardReturning=false;
function renderWizard(){
  const d=reportDialog("jluWizardDialog","Criação assistida · JLU"),h=d.querySelector(".jlu-tool-body"),[name,note,keys]=WIZARD_STEPS[wizardStep];h.replaceChildren();
  h.append(refElement("h2",(wizardStep+1)+" de 7 · "+name),refElement("p",note),refElement("p","PAX disponíveis: "+get("PAX AVAILABLE"),"jlu-ref-note"));
  let fields=keys;
  if(wizardStep===4)fields=schema.fields.filter(s=>refKind(s.name)==="Poder").map(s=>s.name);
  if(wizardStep===5)fields=schema.fields.filter(s=>["Conhecimento","Traço"].includes(refKind(s.name))).map(s=>s.name);
  const list=refElement("div",undefined,"jlu-wizard-fields");h.append(list);
  for(const key of fields){if(!fieldSpec(key))continue;
    const row=refElement("label",undefined,"jlu-wizard-row");row.append(refElement("span",labelFor(key)));let input;
    if(key==="Tier"){input=refElement("select");for(const t of Object.keys(TIER_RULES)){const opt=refElement("option",t);opt.value=t;input.append(opt);}}
    else{input=refElement("input");if(/^Attribute Base /.test(key)){input.type="number";input.step="3";}else input.type="text";}
    input.value=get(key);input.onchange=()=>{set(key,input.value,{immediate:true});h.querySelector(".jlu-ref-note").textContent="PAX disponíveis: "+get("PAX AVAILABLE");if(ck&&costInput)costInput.value=get(ck);};row.append(input);
    if(refKind(key)){const b=refElement("button","Consultar");b.type="button";b.onclick=()=>{referenceField=key;wizardReturning=true;d.close();openReference(true);};row.append(b);}
    const ck=referenceCostField(key);let costInput=null;if(ck&&fieldSpec(ck)){const c=refElement("input");costInput=c;c.value=get(ck);c.placeholder="PAX";c.setAttribute("aria-label","Custo de "+labelFor(key));c.onchange=()=>{set(ck,c.value,{immediate:true});h.querySelector(".jlu-ref-note").textContent="PAX disponíveis: "+get("PAX AVAILABLE");};row.append(c);}
    list.append(row);
  }
  const nav=refElement("div",undefined,"jlu-session-actions");
  const prev=refElement("button","Anterior");prev.type="button";prev.disabled=wizardStep===0;prev.onclick=()=>{wizardStep--;renderWizard();};
  const next=refElement("button",wizardStep===6?"Revisar ficha":"Próximo");next.type="button";next.onclick=()=>{if(wizardStep===6){d.close();reviewSheet();}else{wizardStep++;renderWizard();}};nav.append(prev,next);h.append(nav);
  if(!d.open)d.showModal();
}
function evolutionDialog(){
  const d=reportDialog("jluEvolutionDialog","Histórico de evolução"),h=d.querySelector(".jlu-tool-body");h.replaceChildren();
  const s=activeSheet();h.append(refElement("h2",get("HERO NAME")||s.title),refElement("p","Registre recompensas de PAX e alterações relevantes. Não modifica compras antigas automaticamente."));
  const amount=refElement("input");amount.type="number";amount.min=1;amount.step=1;amount.placeholder="PAX recebidos";amount.setAttribute("aria-label","PAX recebidos");
  const note=refElement("input");note.placeholder="Edição / motivo";note.setAttribute("aria-label","Motivo");
  const add=refElement("button","Registrar recompensa");add.type="button";add.onclick=()=>{const n=Number(amount.value);if(!Number.isSafeInteger(n)||n<=0||!trim(note.value))return;
    (s.evolution??=[]).push({date:new Date().toISOString(),pax:n,note:note.value.slice(0,500),tier:get("Tier")});set("PAX TOTAL",num(get("PAX TOTAL"))+n,{immediate:true});evolutionDialog();};
  h.append(amount,note,add);
  for(const e of (s.evolution||[]).slice().reverse())h.append(refElement("p",new Date(e.date).toLocaleDateString("pt-BR")+" · +"+e.pax+" PAX · "+e.note+" · Tier "+e.tier));
  if(!d.open)d.showModal();
}

function isPublicDossier(name){
  const app=window.TerraOmegaApp,tax=window.TerraOmegaData?.characterTaxonomy?.characters||{};
  return !!(tax[name]&&tax[name].visibility==="public"&&app?.characters?.names?.().includes(name)&&app.characters.canView(name));
}
function dossierDialog(){
  const d=reportDialog("jluDossierDialog","Vincular ao dossiê público"),h=d.querySelector(".jlu-tool-body");h.replaceChildren();
  const s=activeSheet(),app=window.TerraOmegaApp;
  h.append(refElement("p","Vínculo opcional com personagem público. Salve o vínculo e publique a ficha para habilitar o acesso pelo dossiê. Não copia segredos nem publica automaticamente."));
  const select=refElement("select");const empty=refElement("option","Sem vínculo");empty.value="";select.append(empty);
  const names=(app?.characters?.names?.()||[]).filter(isPublicDossier).sort((a,b)=>a.localeCompare(b,"pt-BR"));
  for(const name of names){const o=refElement("option",name);o.value=name;select.append(o);}
  select.value=isPublicDossier(s.publicDossier)?s.publicDossier:"";
  const save=refElement("button","Salvar vínculo");save.type="button";save.onclick=()=>{const name=select.value;if(name&&!isPublicDossier(name))return;s.publicDossier=name;persist(true);dossierDialog();};
  const copy=refElement("button","Usar nome público");copy.type="button";copy.onclick=()=>{if(!isPublicDossier(select.value))return;if(trim(get("HERO NAME"))&&!confirm("Substituir o nome do herói pelo nome público?"))return;set("HERO NAME",select.value,{immediate:true});};
  const open=refElement("button","Abrir dossiê vinculado");open.type="button";open.disabled=!isPublicDossier(s.publicDossier);open.onclick=()=>{if(!isPublicDossier(s.publicDossier))return;d.close();app.characters.open(s.publicDossier);};
  h.append(select,save,copy,open);if(!d.open)d.showModal();
}
function bind(){
  if(mounted)return;mounted=true;
  for(const event of ["click","change","input"])document.addEventListener(event,e=>{if(e.target?.closest?.("[data-jlu-editor-only]")&&!editorAllowed()){e.preventDefault();e.stopImmediatePropagation();}},true);
  el("jluDossierOpen")?.addEventListener("click",dossierDialog);
  el("jluReviewOpen")?.addEventListener("click",reviewSheet);
  el("jluWizardOpen")?.addEventListener("click",renderWizard);
  el("jluEvolutionOpen")?.addEventListener("click",evolutionDialog);
  el("jluReferenceOpen")?.addEventListener("click",()=>openReference(false));
  el("jluReferenceContext")?.addEventListener("click",()=>openReference(true));
  el("jluEditorReferenceOpen")?.addEventListener("click",()=>openReference(false));
  el("jluEditorReferenceContext")?.addEventListener("click",()=>openReference(true));
  el("jluSheetBackupBtn")?.addEventListener("click",backupAllSheets);
  el("jluSheetRecoverBtn")?.addEventListener("click",recoverPrevious);
  el("jluResolvePurchase")?.addEventListener("change",changePurchasedResolve);
  el("jluRestoreTierBases")?.addEventListener("click",()=>{if(!confirm("Restaurar PAX total, Determinação base e dado de dano aos valores iniciais do Tier? Compras e modificadores serão mantidos."))return;applyTierDefaults(get("Tier"));recalc();syncNativeFields();renderBudget();renderMobileEditorValues();persist(true);});
  el("jluExoForce")?.addEventListener("change",e=>{activeSheet().exoForce=e.target.checked;recalc();syncNativeFields();renderBudget();persist(true);});
  el("jluSheetMobileFields")?.addEventListener("focusin",e=>refTrack(e.target));
  el("jluSheetSelect")?.addEventListener("change",function(){selectSheet(this.value);});
  el("jluSheetNewBtn")?.addEventListener("click",createSheet);
  el("jluSheetDuplicateBtn")?.addEventListener("click",duplicateSheet);
  el("jluSheetRenameBtn")?.addEventListener("click",renameSheet);
  el("jluSheetDeleteBtn")?.addEventListener("click",deleteSheet);
  el("jluSheetExportBtn")?.addEventListener("click",exportSheet);
  el("jluSheetImportBtn")?.addEventListener("click",function(){var i=el("jluSheetImportInput");i.value="";i.click();});
  el("jluSheetImportInput")?.addEventListener("change",function(){importSheet(this.files&&this.files[0]);});
  el("jluSheetArtInput")?.addEventListener("change",function(){loadArt(this.files&&this.files[0]);});
  el("jluSheetArtBtn")?.addEventListener("click",openArtPicker);
  el("jluSheetAdjustArtBtn")?.addEventListener("click",adjustExistingArt);
  el("jluSheetRemoveArtBtn")?.addEventListener("click",removeArt);
  document.querySelectorAll("[data-jlu-page]").forEach(function(b){b.addEventListener("click",function(){setPage(Number(b.dataset.jluPage));});});
  el("jluSheetPrevPage")?.addEventListener("click",function(){setPage(currentPage-1);});
  el("jluSheetNextPage")?.addEventListener("click",function(){setPage(currentPage+1);});
  el("jluSheetZoomOut")?.addEventListener("click",function(){setZoom(zoom-.25);});
  el("jluSheetZoomIn")?.addEventListener("click",function(){setZoom(zoom+.25);});
  const zoomRange=el("jluSheetZoomRange");
  zoomRange?.addEventListener("input",()=>{const label=el("jluSheetZoomLabel");if(label)label.textContent=zoomRange.value+"%";});
  zoomRange?.addEventListener("change",()=>setZoom(Number(zoomRange.value)/100));
  bindPinchZoom();
  el("jluSheetZoomFit")?.addEventListener("click",function(){setZoom(1);});
  el("jluSheetFullPage")?.addEventListener("click",()=>{fitEntirePage=true;applyZoom();});
  el("jluSheetMobileEditBtn")?.addEventListener("click",openFieldEditor);
  el("jluSheetQuickEdit")?.addEventListener("click",openFieldEditor);
  if(el("jluSheetQuickEdit"))el("jluSheetQuickEdit").disabled=false;
  el("jluSheetMobileClose")?.addEventListener("click",closeFieldEditor);
  el("jluSheetMobileFields")?.addEventListener("input",mobileFieldChanged);
  el("jluSheetMobileFields")?.addEventListener("change",mobileFieldChanged);
  el("jluEditGroupJump")?.addEventListener("change",e=>{if(e.target.value==="")return;const group=el("jluEditGroup"+e.target.value);if(group){group.open=true;group.scrollIntoView({block:"start",behavior:"instant"});}});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")&&el("jluSheetMobileEditor")?.classList.contains("open"))closeFieldEditor();});
  el("jluSheetPrintBtn")?.addEventListener("click",downloadNativePdf);
  bindSheetResize();
  // Close the advanced zoom row when choosing its full-page preset.
  el("jluSheetFullPage")?.addEventListener("click",()=>{el("jluZoomOptions").open=false;});
  updatePageButtons();
  window.addEventListener("pagehide",()=>{if(saveTimer)persist(true);});
}
let sheetMountPromise=null;
async function mount(){
  if(sheetMountPromise)return sheetMountPromise;
  sheetMountPromise=(async()=>{
    // Only the authorized editor initializes drafts and PDF before selection.
    if(!schema){
      editorMode=!!window.TerraOmegaApp.backend?.isAuthenticated();
      const catalog=editorMode?loadReference().catch(console.warn):Promise.resolve();
      if(editorMode)prepareNativeRuntime().catch(()=>{});
      var res=await fetch("data/jlu-sheet-schema.json?v="+encodeURIComponent(VERSION),{cache:"force-cache"});
      if(!res.ok)throw new Error("Falha ao carregar o mapa da ficha JLU.");
      schema=decodeSchema(await res.json());
      if(editorMode){loadState();await restoreIndexedState();await catalog;recalc();}
      else{state={version:1,items:[newSheet("")]};activeId=state.items[0].id;}
    }else if(editorMode&&!referenceData){await loadReference().catch(console.warn);recalc();}
    if(editorMode!==!!window.TerraOmegaApp.backend?.isAuthenticated()){window.location.reload();return;}
    bind();bindShared();updateSheetRole();renderSheetList();if(sheetAvailable())renderBudget();refreshShared();
    const requested=window.TerraOmegaApp.pendingJluSheetId;
    if(requested){delete window.TerraOmegaApp.pendingJluSheetId;await openShared(requested);}
    if(sheetAvailable()){renderPage();renderMobileEditor();await nativeInitPromise;}else setStatus("Selecione uma ficha oficial para consultar","idle");
  })().finally(()=>{sheetMountPromise=null;});
  return sheetMountPromise;
}
window.TerraOmegaApp.jluSheet={mount:mount,version:VERSION};
})();
