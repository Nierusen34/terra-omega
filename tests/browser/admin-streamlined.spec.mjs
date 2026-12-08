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
 await page.locator("#sessionSummary").fill("Registro de teste");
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
  const keys=await caches.keys();const name=keys.find(x=>x.includes("20261208-performance-core"));
  const cache=await caches.open(name);return (await cache.keys()).filter(r=>new URL(r.url).pathname.endsWith("/data/comics.json")).map(r=>new URL(r.url).search);
 });
 expect(result).toEqual([""]);
 await page.context().setOffline(true);
 try{expect(await page.evaluate(async()=>{const r=await fetch("data/comics.json?bust=offline");return r.ok&&!!(await r.json());})).toBe(true);}
 finally{await page.context().setOffline(false);}
});
