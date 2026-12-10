import {test,expect} from "@playwright/test";
test("Administração enxuta preserva registro de sessões e conteúdo Mestre",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{const a=window.TerraOmegaApp;await a.adminLoader.load();a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;a.backend.request=async(path,opts)=>{if(String(path).startsWith("/api/session")&&opts?.method==="POST"){window.__sessionSaved=opts.body.session;return {session:{...opts.body.session,id:"test"}};}return {content:{characters:{},master:{goals:[{id:"g",title:"Objetivo de teste",body:"Teste",status:"active"}],clues:[],revelations:[],notes:[],npcStates:[]},graph:{nodes:[],edges:[]}},items:[]};};await a.masterWorkspace.open("goals");});
 await expect(page.locator("#masterWorkspaceOverview button")).toHaveCount(4);
 await expect(page.locator("#masterWorkspaceList")).toContainText("Objetivo de teste");
 await page.locator("#masterWorkspaceOverview [data-master-tab=clues]").click();
 await expect(page.locator("#masterWorkspaceTabs [data-master-tab=clues]")).toHaveClass(/active/);
 await page.evaluate(()=>{const a=window.TerraOmegaApp;a.masterWorkspace.close();a.sessionEditor.open("");});
 await expect(page.locator("#sessionEditorPanel")).toHaveClass(/show/);
 await page.locator("#sessionTitle").fill("Sessão de teste");
 await page.locator("#sessionTab-narrative").click();
 await page.locator("#sessionSummary").fill("Registro de teste");
 await page.locator("#sessionTab-access").click();
 await page.locator("#sessionVisibility").selectOption("master");
 await page.locator("#sessionSaveBtn").click();
 await expect.poll(()=>page.evaluate(()=>window.__sessionSaved?.title)).toBe("Sessão de teste");
 expect(await page.evaluate(()=>window.__sessionSaved.visibility)).toBe("master");
 for(const id of ["tableModePanel","sessionModePanel","masterQuickPanel","presentationModal"])await expect(page.locator("#"+id)).toHaveCount(0);
 await page.evaluate(()=>{const a=window.TerraOmegaApp;a.backend.isAuthenticated=()=>false;document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));});
 await expect(page.locator("#masterWorkspaceOverview")).toBeEmpty();
});


test("Login leve e carregamento administrativo sem duplicação",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await expect(page.locator("script[data-admin-module]")).toHaveCount(0);
 await page.locator("#adminPanelBtn").click();
 await expect(page.locator("#adminLoggedOut")).toBeVisible();
 await expect(page.locator("script[data-admin-module]")).toHaveCount(1);
 expect(await page.evaluate(()=>window.TerraOmegaApp.adminLoader.isLoaded())).toBe(false);
 await page.evaluate(async()=>{const a=window.TerraOmegaApp;await Promise.all([a.adminLoader.load(),a.adminLoader.load()]);});
 expect(await page.evaluate(()=>window.TerraOmegaApp.adminLoader.isLoaded())).toBe(true);
 const counts=await page.evaluate(()=>({expected:window.TerraOmegaApp.adminLoader.modules().length,actual:document.querySelectorAll("script[data-admin-module]").length,unique:new Set([...document.querySelectorAll("script[data-admin-module]")].map(n=>n.dataset.adminModule)).size}));
 expect(counts.actual).toBe(counts.expected);expect(counts.unique).toBe(counts.expected);
});
test("Cache público de quadrinhos mantém uma entrada e funciona offline",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await expect.poll(()=>page.evaluate(async()=>{await navigator.serviceWorker.ready;return !!navigator.serviceWorker.controller;}),{timeout:30000}).toBe(true);
 const result=await page.evaluate(async()=>{
  for(const v of ["audit-1","audit-2"]){const r=await fetch("data/comics.json?bust="+v);if(!r.ok)throw Error("Catálogo indisponível");await r.json();}
  const keys=await caches.keys();const name=keys.find(x=>x.startsWith("terra-omega-pwa-")&&x.endsWith("-core"));if(!name)throw Error("Cache do núcleo indisponível");
  const cache=await caches.open(name);return (await cache.keys()).filter(r=>new URL(r.url).pathname.endsWith("/data/comics.json")).map(r=>new URL(r.url).search);
 });
 expect(result).toEqual([""]);
 await page.context().setOffline(true);
 try{expect(await page.evaluate(async()=>{const r=await fetch("data/comics.json?bust=offline");return r.ok&&!!(await r.json());})).toBe(true);}
 finally{await page.context().setOffline(false);}
});

test("Ferramentas administrativas são carregadas apenas ao solicitar",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.locator("#adminPanelBtn").click();
 await expect(page.locator("#adminLoggedOut")).toBeVisible();
 await expect(page.locator("script[data-admin-module]")).toHaveCount(1);
 await page.evaluate(()=>{
  const a=window.TerraOmegaApp;
  let authenticated=false;
  a.backend.isAuthenticated=()=>authenticated;a.backend.isConfigured=()=>true;
  a.backend.login=async()=>{authenticated=true;document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));};
  a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true});
  a.backend.request=async()=>({content:{characters:{},master:{goals:[],clues:[],revelations:[],notes:[],npcStates:[]},graph:{nodes:[],edges:[]}},items:[]});
 });
 await page.locator("#adminPassword").fill("isolated-test-password");
 await page.locator("#adminLoginBtn").click();
 await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.adminLoader.isCoreLoaded())).toBe(true);
 await expect(page.locator("#adminLoginBtn")).toBeEnabled();
 const coreCount=await page.evaluate(()=>window.TerraOmegaApp.adminLoader.coreModules().length);
 expect(coreCount).toBe(11);
 await expect(page.locator("script[data-admin-module]")).toHaveCount(coreCount);
 await expect(page.locator('script[data-admin-module="js/master-workspace.js"]')).toHaveCount(0);
 await expect(page.locator("#adminLoggedIn")).toBeVisible();
 await page.locator('#adminPanel [data-admin-action="master"]').click();
 await expect(page.locator("#masterWorkspacePanel")).toHaveClass(/show/);
 await expect(page.locator('script[data-admin-module="js/master-workspace.js"]')).toHaveCount(1);
 await expect(page.locator("script[data-admin-module]")).toHaveCount(coreCount+1);
 await expect(page.locator('script[data-admin-module="js/comic-manager.js"]')).toHaveCount(0);
 await page.evaluate(async()=>{const a=window.TerraOmegaApp;await Promise.all([a.adminLoader.loadTool("masterWorkspace"),a.adminLoader.loadTool("masterWorkspace")]);});
 await expect(page.locator("script[data-admin-module]")).toHaveCount(coreCount+1);
 await page.evaluate(()=>{const a=window.TerraOmegaApp;a.backend.isAuthenticated=()=>false;document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));});
 expect(await page.evaluate(async()=>{try{await window.TerraOmegaApp.adminLoader.loadTool("comicManager");return false;}catch(e){return true;}})).toBe(true);
 await expect(page.locator('script[data-admin-module="js/comic-manager.js"]')).toHaveCount(0);
});

test("Central compacta preserva acessos contextuais e migrações pendentes",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{
  const a=window.TerraOmegaApp;
  a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;
  a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true,master_content:"ready",private_character_encryption:"aes-256-gcm",secure_master_sections:true,secure_master_relations:true,production_update_from_site:true,visibility_system:"public-spoiler-master",private_character_profiles:true,backup_export_v2:true});
  a.backend.request=async(path)=>String(path).startsWith("/api/publish")?{sync:{state:"synced"},history:[1,2,3,4,5].map(i=>({sha:String(i).repeat(40),message:"Teste "+i})),auto_deploy_paused:true}:{content:{characters:{},master:{goals:[],clues:[],revelations:[],notes:[],npcStates:[]},graph:{nodes:[],edges:[]}},items:[]};
  await a.adminLoader.loadCore();a.adminPanel.open();
 });
 await expect(page.locator("#adminPanel [data-admin-module]")).toHaveCount(14);
 await expect(page.locator("#adminPanel details[data-admin-module]")).toHaveCount(0);
 await expect(page.locator("#adminRecentChanges .admin-recent-row")).toHaveCount(3);
 await expect(page.locator("#adminCheckpointDirect")).toBeDisabled();
 const restricted=await page.locator('[data-visibility="restricted"]:not([data-private-rendered])').count();
 if(restricted){await expect(page.locator("#adminPrivacyState")).toHaveText("Migração pendente");await expect(page.locator("#adminAlertsBlock")).toBeVisible();}
 await page.locator('#adminPanel [data-admin-action="visibility"]').click();
 await expect(page.locator("#visibilityManagerPanel")).toHaveClass(/show/);
 if(restricted)await expect(page.locator("#visibilityMigrateStatic")).toBeVisible();
 await page.locator("#visibilityManagerClose").click();
 await page.evaluate(()=>window.TerraOmegaApp.adminPanel.open());
 await page.locator('#adminPanel [data-admin-action="backup-export"]').click();
 await expect(page.locator("#backupImportDraft")).toBeVisible();
 await expect(page.locator("#backupResetDraft")).toBeVisible();
 await page.locator("#backupExportClose").click();
 await page.evaluate(()=>window.TerraOmegaApp.adminPanel.open());
 await page.locator('#adminPanel [data-admin-action="characters"]').click();
 await expect(page.locator("#addCharacterBtn")).toBeVisible();
 await expect(page.locator("#characterBulkEditBtn")).toBeVisible();
});


test("Fundação editorial é administrativa e suporta abas acessíveis sem descartar campos",async({page})=>{
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await expect(page.locator("link[data-editorial-style]")).toHaveCount(0);
 await page.locator("#adminPanelBtn").click();
 await expect(page.locator("#adminLoggedOut")).toBeVisible();
 await expect(page.locator("link[data-editorial-style]")).toHaveCount(0);
 await page.evaluate(async()=>{await window.TerraOmegaApp.adminLoader.load();});
 await expect(page.locator('link[data-editorial-style][data-loaded="true"]')).toHaveCount(1);
 await expect(page.locator("[data-editorial-module]")).toHaveCount(6);
 await page.evaluate(()=>{
   const root=document.createElement("section");root.id="ew-test";root.dataset.editorialModule="test";
   root.innerHTML='<div data-ew-tablist><button id="ew-tab-a" data-ew-tab="a">Identidade</button><button id="ew-tab-b" data-ew-tab="b">Ficha</button></div><div id="ew-panel-a" data-ew-panel="a"><input id="ew-field" value="Original"></div><div id="ew-panel-b" data-ew-panel="b">Ficha</div>';
   document.body.appendChild(root);
   const api=window.TerraOmegaApp.adminFoundation;
   window.__ewTabs=api.createTabs(root,"a");
   window.__ewDraft=api.createDraftTracker(()=>({title:document.getElementById("ew-field").value}));
   window.__ewDraft.reset();
   // Close existing admin overlay so the isolated component can receive keyboard focus.
   window.TerraOmegaApp.adminPanel.close();
 });
 await expect(page.locator("#ew-tab-a")).toHaveAttribute("aria-selected","true");
 await expect(page.locator("#ew-panel-b")).toBeHidden();
 await page.locator("#ew-field").fill("Alterado");
 await page.locator("#ew-tab-a").focus();
 await page.keyboard.press("ArrowRight");
 await expect(page.locator("#ew-tab-b")).toBeFocused();
 await expect(page.locator("#ew-panel-a")).toBeHidden();
 await expect(page.locator("#ew-panel-b")).toBeVisible();
 await page.keyboard.press("Home");
 await expect(page.locator("#ew-field")).toHaveValue("Alterado");
 expect(await page.evaluate(()=>window.__ewDraft.isDirty())).toBe(true);
 await page.locator("#ew-field").fill("Original");
 expect(await page.evaluate(()=>window.__ewDraft.isDirty())).toBe(false);
 await page.evaluate(()=>{window.__ewTabs.destroy();document.getElementById("ew-test").remove();});
});


test("Central Editorial separa consulta de criação e mantém o acesso operacional",async({page})=>{
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{
   const a=window.TerraOmegaApp;
   a.backend.isConfigured=()=>true;a.backend.isAuthenticated=()=>true;
   a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true,timeline_editor_v1:true});
   a.backend.request=async()=>({content:{characters:{},master:{},graph:{nodes:[],edges:[]}},items:[],sync:{state:"synced"},history:[]});
   await a.adminLoader.loadCore();a.adminPanel.open();
 });
 await expect(page.locator("#adminPanelTitle")).toHaveText("Central Editorial");
 await expect(page.locator("#adminPanel .ew-module-card")).toHaveCount(6);
 await expect(page.locator("#adminPanel [data-admin-module]")).toHaveCount(14);
 await page.locator('#adminPanel [data-admin-action="sessions"]').click();
 await expect(page.locator("#sub-tz-sessoes")).toHaveClass(/active/);
 await expect(page.locator("#sessionEditorPanel")).not.toHaveClass(/show/);
 await page.evaluate(()=>window.TerraOmegaApp.adminPanel.open());
 await page.locator('#adminPanel [data-admin-action="new-session"]').click();
 await expect(page.locator("#sessionEditorPanel")).toHaveClass(/show/);
 await page.locator("#sessionCancelBtn").click();
 await page.evaluate(()=>window.TerraOmegaApp.adminPanel.open());
 await page.locator('#adminPanel [data-admin-action="timeline-list"]').click();
 await expect(page.locator("#sub-tz-timeline")).toHaveClass(/active/);
 await expect(page.locator("#timelineEditorPanel")).not.toHaveClass(/show/);
 await page.evaluate(()=>window.TerraOmegaApp.adminPanel.open());
 await expect(page.locator('#adminPanel [data-admin-action="timeline"]')).toBeVisible();
 await expect(page.locator('#adminPanel [data-admin-action="checkpoint"]')).toBeVisible();
 await expect(page.locator('#adminPanel [data-admin-action="backup-export"]')).toBeVisible();
 await expect(page.locator('#adminPanel [data-admin-action="master"]')).toBeVisible();
 expect(await page.evaluate(()=>{const card=document.querySelector("#adminPanel .admin-card");return card.scrollWidth<=card.clientWidth+2;})).toBe(true);
});


test("Editor de organizações preserva rascunhos ao consultar o acervo e alternar abas",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{
  const a=window.TerraOmegaApp;
  a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;
  a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true});
  await a.adminLoader.load();
  window.TerraOmegaData.organizations=[{id:"org-a",name:"Instituição Alfa",icon:"A",category:"corporate",categoryLabel:"Empresa",visibility:"public",aliases:["Primeira"]},{id:"org-b",name:"Instituição Beta",icon:"B",category:"agency",categoryLabel:"Agência",visibility:"spoiler"}];
  a.backend.request=async(path,opts)=>{
   if(path==="/api/organization"&&opts.method==="POST"){window.__orgSaved=opts.body;const item=opts.body.organization;return {organization:item,organizations:[item,window.TerraOmegaData.organizations[1]]};}
   return {content:{characters:{},master:{},graph:{nodes:[],edges:[]}},items:[]};
  };
  a.organizationEditor.open("org-a");
 });
 const modal=page.locator("#organizationEditorModal");
 await expect(modal).toHaveClass(/show/);
 await expect(page.locator("#organizationEditorPreviewName")).toHaveText("Instituição Alfa");
 await page.locator("#organizationEditorName").fill("Alfa editada");
 await expect(page.locator("#organizationEditorPreviewName")).toHaveText("Alfa editada");
 await expect(page.locator("#organizationEditorDraftStatus")).toHaveText("Alterações não salvas");
 await page.locator("#organizationEditorTab-structure").click();
 await page.locator("#organizationEditorBase").fill("Vanguard Bay");
 await page.locator("#organizationEditorTab-identity").click();
 await expect(page.locator("#organizationEditorName")).toHaveValue("Alfa editada");
 if(await page.locator("#organizationEditorSidebar").isHidden())await page.locator("#organizationEditorToggleList").click();
 await page.locator("#organizationEditorSearch").fill("agencia");
 await expect(page.locator("#organizationEditorList button")).toHaveCount(1);
 await page.locator('[data-organization-editor-select="org-b"]').click();
 await expect(page.locator("#organizationEditorName")).toHaveValue("Alfa editada");
 await page.getByRole("button",{name:"Descartar e continuar",exact:true}).click();
 await expect(page.locator("#organizationEditorName")).toHaveValue("Instituição Beta");
 await expect(page.locator("#organizationEditorDraftStatus")).toHaveText("Sem alterações pendentes");
 await page.locator("#organizationEditorTab-access").click();
 await expect(page.locator("#organizationEditorVisibility option")).toHaveCount(2);
 await page.locator("#organizationEditorSpoiler").fill("Informação de teste");
 await page.locator("#organizationEditorSave").click();
 await expect(page.locator("#organizationEditorDraftStatus")).toHaveText("Sem alterações pendentes");
 expect(await page.evaluate(()=>window.__orgSaved.id)).toBe("org-b");
 expect(await page.evaluate(()=>window.__orgSaved.organization.visibility)).toBe("spoiler");
 await page.evaluate(()=>{window.TerraOmegaApp.backend.isAuthenticated=()=>false;document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));});
 await expect(modal).not.toHaveClass(/show/);
 await expect(page.locator("#organizationEditorSpoiler")).toHaveValue("");
});


test("Editor de sessões preserva rascunho, confirma saída de Mestre e limpa dados no logout",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{
  const a=window.TerraOmegaApp;a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;
  a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true,visibility_system:"public-spoiler-master"});
  a.backend.request=async(path,opts)=>{
   if(path==="/api/session"&&opts?.method==="POST"){window.__savedEditorialSession=opts.body.session;return {session:{...opts.body.session,id:"private-editorial-test"}};}
   return {content:{characters:{},master:{},graph:{nodes:[],edges:[]}},sessions:[],items:[]};
  };
  await a.adminLoader.load();
  a.sessions.upsert({id:"private-editorial-test",title:"Registro privado de teste",visibility:"master",summary:"Texto reservado de teste",characters:[],locations:[],consequences:[]});
  a.sessionEditor.open("private-editorial-test");
 });
 const panel=page.locator("#sessionEditorPanel");
 await expect(page.locator("#sessionDraftStatus")).toHaveText("Sem alterações pendentes");
 await page.locator("#sessionTitle").fill("Título revisado");
 await expect(page.locator("#sessionPreviewTitle")).toHaveText("Título revisado");
 await page.locator("#sessionTab-narrative").click();
 await expect(page.locator("#sessionSummary")).toHaveValue("Texto reservado de teste");
 await page.locator("#sessionSummary").fill("Texto privado revisado");
 await page.locator("#sessionTab-access").click();
 await page.locator("#sessionVisibility").selectOption("public");
 await page.locator("#sessionSaveBtn").click();
 await expect(page.getByRole("button",{name:"Confirmar mudança de visibilidade",exact:true})).toBeVisible();
 expect(await page.evaluate(()=>window.__savedEditorialSession)).toBeUndefined();
 await page.getByRole("button",{name:"Confirmar mudança de visibilidade",exact:true}).click();
 await expect(panel).not.toHaveClass(/show/);
 expect(await page.evaluate(()=>window.__savedEditorialSession.visibility)).toBe("public");
 expect(await page.evaluate(()=>window.__savedEditorialSession.summary)).toBe("Texto privado revisado");
 await page.evaluate(()=>window.TerraOmegaApp.sessionEditor.openDraft({title:"Rascunho importado",summary:"Ainda não salvo",visibility:"master"}));
 await expect(page.locator("#sessionDraftStatus")).toHaveText("Alterações não salvas");
 await page.locator("#sessionDiaryBtn").click();
 await expect(panel).toHaveClass(/show/);
 await page.getByRole("button",{name:"Descartar e continuar",exact:true}).click();
 await expect(panel).not.toHaveClass(/show/);
 await expect(page.locator("#sub-tz-sessoes")).toHaveClass(/active/);
 await page.evaluate(()=>window.TerraOmegaApp.sessionEditor.openDraft({title:"Segredo de teste",summary:"Privado",visibility:"master"}));
 await page.evaluate(()=>{window.TerraOmegaApp.backend.isAuthenticated=()=>false;document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));});
 await expect(panel).not.toHaveClass(/show/);
 await expect(page.locator("#sessionTitle")).toHaveValue("");
 await expect(page.locator("#sessionSummary")).toHaveValue("");
 await expect(page.locator("#sessionPreviewTitle")).toBeEmpty();
});


test("Editor de eventos preserva chave cronológica, vínculo de sessão e rascunho privado",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{
  const a=window.TerraOmegaApp;
  a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;
  a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true,timeline_event_editor:true,secure_master_timeline:true});
  a.backend.request=async(path,opts)=>{
   if(path==="/api/publish"&&opts?.body?.action==="timeline-event-upsert"){window.__timelineSaved=opts.body;return {event:opts.body.event};}
   return {content:{characters:{},master:{},graph:{nodes:[],edges:[]}},sessions:[],items:[]};
  };
  await a.adminLoader.load();
  const event={id:"editorial-test",source:"lore",title:"Evento privado",year:"Janeiro de 2027",sortKey:20270101,category:"current",visibility:"master",text:"Descrição reservada",characters:[],locations:[],teams:[]};
  a.timeline.getEvent=id=>id==="editorial-test"?event:id==="session-test"?{id,source:"session",sessionId:"session-original"}:null;
  a.timeline.upsertLore=()=>{};a.router.openTimelineEvent=()=>{};
  a.runtimeData.refresh=async()=>{};
  await a.timelineEditor.open("editorial-test");
 });
 const panel=page.locator("#timelineEditorPanel");
 await expect(panel).toHaveClass(/show/);
 await expect(page.locator("#timelineEditorDraftStatus")).toHaveText("Sem alterações pendentes");
 await page.locator("#timelineTab-chronology").click();
 await page.locator("#timelineEditorSortKey").fill("2027-04-11");
 await expect(page.locator("#timelinePreviewSort")).toHaveText("20270411");
 await page.locator("#timelineTab-narrative").click();
 await page.locator("#timelineEditorText").fill("Descrição revisada");
 await page.locator("#timelineTab-access").click();
 await page.locator("#timelineEditorVisibility").selectOption("public");
 await page.locator("#timelineEditorSave").click();
 await expect(page.getByRole("button",{name:"Confirmar mudança de visibilidade",exact:true})).toBeVisible();
 expect(await page.evaluate(()=>window.__timelineSaved)).toBeUndefined();
 await page.getByRole("button",{name:"Confirmar mudança de visibilidade",exact:true}).click();
 await expect(panel).not.toHaveClass(/show/);
 expect(await page.evaluate(()=>window.__timelineSaved.event)).toMatchObject({id:"editorial-test",sortKey:20270411,text:"Descrição revisada",visibility:"public"});
 await page.evaluate(()=>window.TerraOmegaApp.timelineEditor.open("editorial-test"));
 await page.locator("#timelineTab-narrative").click();
 await page.locator("#timelineEditorText").fill("Rascunho privado");
 await page.locator("#timelineEditorBack").click();
 await expect(page.getByRole("button",{name:"Descartar e continuar",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Descartar e continuar",exact:true}).click();
 await expect(panel).not.toHaveClass(/show/);
 await page.evaluate(async()=>{const a=window.TerraOmegaApp;a.sessionEditor.open=id=>window.__linkedSession=id;await a.timelineEditor.open("session-test");});
 expect(await page.evaluate(()=>window.__linkedSession)).toBe("session-original");
 await page.evaluate(()=>window.TerraOmegaApp.timelineEditor.open("editorial-test"));
 await page.evaluate(()=>{window.TerraOmegaApp.backend.isAuthenticated=()=>false;document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));});
 await expect(panel).not.toHaveClass(/show/);
 await expect(page.locator("#timelineEditorText")).toHaveValue("");
 await expect(page.locator("#timelinePreviewTitle")).toBeEmpty();
});


test("Grafo editorial preserva rascunho entre modos, filtra relações e limpa ao descartar",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{
  const a=window.TerraOmegaApp;
  a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;
  a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true,relations_graph_v3:true,relations_entity_editor:true,graph_nuclei_v1:true,media_library_v1:true,graph_independent_media:true,graph_revision_v1:true});
  const graph={version:3,nuclei:[],quadrants:[],nodes:[{id:"ew-alpha",label:"Alfa Editorial",kind:"custom",x:100,y:100,r:38,visibility:"public"},{id:"ew-beta",label:"Beta Editorial",kind:"custom",x:250,y:100,r:38,visibility:"public"}],edges:[{id:"ew-edge",from:"ew-alpha",to:"ew-beta",type:"ally",strength:3,visibility:"public"}]};
  a.backend.request=async(path,opts)=>String(path)==="/api/graph"&&opts?.method==="GET"?{graph,revision:"editorial-test"}:{ok:true,content:{characters:{},master:{},graph:{nodes:[],edges:[]}},items:[]};
  await a.adminLoader.loadCore();await a.graph.openEditor("nodes","ew-alpha");
 });
 await expect(page.locator("#graphEditorDraftStatus")).toHaveText("Sem alterações pendentes");
 await page.locator('#graphEditorDetail [data-ge-field="label"]').fill("Alfa alterada");
 await expect(page.locator("#graphEditorDraftStatus")).toHaveText("Alterações não salvas");
 await page.locator("#geRelatedEdges").click();
 await expect(page.locator("#graphEditorTab-edges")).toHaveAttribute("aria-selected","true");
 await expect(page.locator("#graphEditorList [data-ge-select]")).toHaveCount(1);
 await expect(page.locator("#graphEditorRelationFilterLabel")).toContainText("Alfa alterada");
 await page.evaluate(()=>window.TerraOmegaApp.graph.openEditor("nodes","ew-alpha"));
 await expect(page.locator('#graphEditorDetail [data-ge-field="label"]')).toHaveValue("Alfa alterada");
 await page.locator("#graphCancelBtn").click();
 await expect(page.locator("#confirmModal")).toHaveClass(/show/);
 await page.locator("#confirmOk").click();
 await expect(page.locator("#graphEditorModal")).not.toHaveClass(/show/);
 await expect(page.locator("#graphEditorDetail")).toBeEmpty();
 await expect(page.locator("#graphEditorList")).toBeEmpty();
});


test("Taxonomias preservam rascunho entre abas e bloqueiam sobrescrita externa",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{
  const a=window.TerraOmegaApp;
  a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;
  a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true,taxonomy_manager_v2:true});
  a.backend.request=async()=>({content:{characters:{},master:{},graph:{nodes:[],edges:[]}},items:[]});
  await a.adminLoader.load();
  window.TerraOmegaData.characterTaxonomy={nuclei:[{id:"alpha",label:"Núcleo Alfa"},{id:"beta",label:"Núcleo Beta"}],types:[{id:"other",label:"Outros"}],statuses:[{id:"unknown",label:"Desconhecido"}],tags:[],characters:{}};
  await a.taxonomyManager.open();
 });
 await expect(page.locator("#taxonomyManagerDraftStatus")).toHaveText("Sem alterações pendentes");
 await page.locator("#taxonomyManagerSearch").fill("nucleo beta");
 await expect(page.locator("#taxonomyManagerList .taxonomy-manager-row")).toHaveCount(1);
 await expect(page.locator("#taxonomyManagerList [data-up]")).toBeDisabled();
 await page.locator("#taxonomyManagerSearch").fill("");
 await page.locator("#taxonomyManagerList [data-label='0']").fill("Alfa revisado");
 await page.locator("#taxonomyTab-types").click();
 await expect(page.locator("#taxonomyManagerList [data-delete]")).toBeDisabled();
 await page.locator("#taxonomyTab-nuclei").click();
 await expect(page.locator("#taxonomyManagerList [data-label='0']")).toHaveValue("Alfa revisado");
 await page.evaluate(()=>document.dispatchEvent(new CustomEvent("terra-omega:runtime-data-loaded")));
 await expect(page.locator("#taxonomyManagerList [data-label='0']")).toHaveValue("Alfa revisado");
 await page.evaluate(()=>{window.TerraOmegaData.characterTaxonomy.nuclei[0].label="Atualização externa";document.dispatchEvent(new CustomEvent("terra-omega:runtime-data-loaded"));});
 await expect(page.locator("#taxonomyManagerSave")).toBeDisabled();
 await expect(page.locator("#taxonomyManagerDraftStatus")).toContainText("atualizadas externamente");
 await page.locator("#taxonomyManagerCancel").click();
 await expect(page.locator("#confirmModal")).toHaveClass(/show/);
 await page.locator("#confirmOk").click();
 await expect(page.locator("#taxonomyManagerPanel")).not.toHaveClass(/show/);
 await page.evaluate(()=>window.TerraOmegaApp.taxonomyManager.open());
 await expect(page.locator("#taxonomyManagerList [data-label='0']")).toHaveValue("Atualização externa");
 await expect(page.locator("#taxonomyManagerDraftStatus")).toHaveText("Sem alterações pendentes");
});


test("Integração editorial: prévia pública exclui seções restritas e retorno respeita rascunho",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{
  const a=window.TerraOmegaApp;
  a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;
  a.backend.health=async()=>({ok:true,editor_auth:true,github_write:true});
  a.backend.request=async()=>({content:{characters:{},master:{},graph:{nodes:[],edges:[]}},items:[]});
  await a.adminLoader.load();
  a.characterEditor.openCreate();
 });
 await page.locator("#characterEditorName").fill("Personagem editorial de teste");
 await page.locator("#characterEditorTabSheet").click();
 const rows=page.locator("#characterEditorSections [data-character-section]");
 await rows.nth(0).locator(".character-section-content").fill("Texto público de teste");
 await rows.nth(1).locator(".character-section-visibility").selectOption("spoiler");
 await rows.nth(1).locator(".character-section-content").fill("Marcador spoiler de teste");
 await rows.nth(2).locator(".character-section-visibility").selectOption("master");
 await rows.nth(2).locator(".character-section-content").fill("Marcador Mestre de teste");
 await page.locator("#characterEditorPublicPreviewBtn").click();
 const preview=page.locator("#characterEditorPublicPreview");
 await expect(preview).toContainText("Texto público de teste");
 await expect(preview).not.toContainText("Marcador spoiler de teste");
 await expect(preview).not.toContainText("Marcador Mestre de teste");
 await page.locator("#characterEditorTabOrganization").click();
 await page.locator("#characterEditorVisibility").selectOption("master");
 await page.locator("#characterEditorTabSheet").click();
 await expect(preview).not.toContainText("Texto público de teste");
 await page.locator('[data-ew-central="characters"]').click();
 await expect(page.locator("#characterEditorPanel")).toHaveClass(/show/);
 await page.getByRole("button",{name:"Descartar e continuar",exact:true}).click();
 await expect(page.locator("#characterEditorPanel")).not.toHaveClass(/show/);
 await expect(page.locator("#adminPanel")).toHaveClass(/show/);
 await expect(preview).toBeEmpty();
});
