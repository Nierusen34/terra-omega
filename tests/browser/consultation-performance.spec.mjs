import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
const source=readFileSync("js/router.js","utf8");
const routes=[...source.matchAll(/\{route:'([^']+)',tab:'([^']+)',sub:'([^']+)',title:'([^']+)'\}/g)].map(m=>({route:m[1],tab:m[2],sub:m[3]}));
const frame=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));

test("Grafo não monta SVG antes da primeira consulta e reaparece ao retornar",async({page})=>{
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await frame(page);
  const graph=page.locator("#graphSvg");
  expect(await graph.evaluate(el=>el.childElementCount)).toBe(0);
  expect(await page.evaluate(()=>window.TerraOmegaApp.graph.getAuthorizedData().nodes.length)).toBeGreaterThan(0);
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/universo/relacoes"));
  await expect(graph).toBeVisible();
  await expect.poll(()=>graph.locator("[data-node-id]").count()).toBeGreaterThan(0);
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/capa"));
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/universo/relacoes"));
  await expect(graph).toBeVisible();
  await expect.poll(()=>graph.locator("[data-node-id]").count()).toBeGreaterThan(0);
});

test("Auditoria de consulta: 22 rotas, métricas e erros de navegador",async({page},info)=>{
  test.setTimeout(120000);
  expect(routes).toHaveLength(22);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await frame(page);
  const startup=await page.evaluate(()=>{
    const nav=performance.getEntriesByType("navigation")[0];
    return {domContentLoadedMs:Math.round(nav.domContentLoadedEventEnd),resources:performance.getEntriesByType("resource").length,domNodes:document.querySelectorAll("*").length,graphNodes:document.querySelector("#graphSvg").childElementCount};
  });
  const measurements=[];
  for(const r of routes){
    const start=Date.now();
    await page.evaluate(path=>window.TerraOmegaApp.router.go(path),r.route);
    await expect(page.locator("#"+r.tab+".active #"+r.sub+".active")).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.router.current())).toBe(r.route);
    if(r.sub==="sub-tz-relacoes")await expect.poll(()=>page.locator("#graphSvg [data-node-id]").count()).toBeGreaterThan(0);
    await frame(page);
    const measure=await page.evaluate(()=>({overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),domNodes:document.querySelectorAll("*").length,resources:performance.getEntriesByType("resource").length}));
    measurements.push({route:r.route,ms:Date.now()-start,...measure});
  }
  console.log("CONSULTATION_METRICS "+JSON.stringify({project:info.project.name,startup,measurements,errors:[...new Set(errors)]}));
  expect(errors).toEqual([]);
  expect(measurements.filter(m=>m.overflow>4),JSON.stringify(measurements.filter(m=>m.overflow>4))).toEqual([]);
});

test("Indicador de tabela horizontal acompanha a seção visível",async({page},info)=>{
  test.skip(info.project.name!=="mobile-chromium","Teste do viewport mobile");
  await page.goto("/#/transporte/internas",{waitUntil:"domcontentloaded"});
  await frame(page);
  const table=page.locator("#sub-dist-internas .mobile-table-scroll").first();
  await expect(table).toBeVisible();
  await expect(table).toHaveClass(/is-scrollable/);
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/capa"));
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/transporte/internas"));
  await expect(table).toHaveClass(/is-scrollable/);
});

test("Um único índice contextual acompanha a área ativa",async({page})=>{
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  const index=page.locator(".mobile-area-index");
  await expect(index).toHaveCount(1);
  await expect(index.locator(".mobile-area-link")).toHaveCount(22);
  for(const path of ["/cidade/distritos","/mapas/visao-geral","/universo/relacoes","/universo/sessoes","/capa/ficha","/capa"]){
    await page.evaluate(r=>window.TerraOmegaApp.router.go(r),path);
    await expect(page.locator(".tab-content.active .sidebar .mobile-area-index")).toHaveCount(1);
    await expect(index).toHaveCount(1);
    await expect(index.locator('[aria-current="page"]')).toHaveCount(1);
  }
});


test("Grafo usa somente o seletor nativo de núcleos e mantém os filtros",async({page})=>{
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  const select=page.locator("#graphNucleusMobileSelect");
  await expect(select).toBeVisible();
  await expect(page.locator("#graphNucleusPicker,#graphNucleusMenu,#graphNucleusOptions")).toHaveCount(0);
  await expect.poll(()=>select.locator("option").count()).toBeGreaterThan(1);
  const nucleus=await select.locator("option").nth(1).getAttribute("value");
  await select.selectOption(nucleus);
  await expect(select).toHaveValue(nucleus);
  await page.locator("#graphAdvancedOptions summary").click();
  const mode=page.locator("#graphNucleusMobileMode");
  await mode.selectOption("connections");
  await expect(mode).toHaveValue("connections");
  await select.selectOption("all");
  await expect(mode).toBeDisabled();
});


test("Cronologia não monta DOM no início, mas mantém índice e link direto",async({page})=>{
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  const timeline=page.locator("#timelineData");
  await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.timeline.events().length)).toBeGreaterThan(0);
  await expect(timeline.locator(".timeline-event")).toHaveCount(0);
  const event=await page.evaluate(()=>window.TerraOmegaApp.timeline.events().find(e=>e.visibility==="public"&&e.source!=="session")?.id);
  expect(event).toBeTruthy();
  await page.evaluate(id=>window.TerraOmegaApp.router.go("/linha-do-tempo/"+id),event);
  await expect(timeline.locator('[data-timeline-id="'+event+'"]')).toBeVisible();
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/capa"));
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/universo/linha-do-tempo"));
  await expect(timeline.locator('[data-timeline-id="'+event+'"]')).toBeVisible();
});

test("Busca local materializa cronologia antes de procurar texto",async({page})=>{
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#timelineData .timeline-event")).toHaveCount(0);
  await page.evaluate(()=>window.switchSearchMode("local"));
  await page.locator("#searchInput").fill("Vanguard");
  await expect.poll(()=>page.locator("#timelineData .timeline-event").count()).toBeGreaterThan(0);
  await expect.poll(()=>page.locator("#timelineData mark.search-hit").count()).toBeGreaterThan(0);
});


test("PWA preserva parte do PDF oficial em cache e fora da rede",async({page})=>{
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await expect.poll(()=>page.evaluate(async()=>{await navigator.serviceWorker.ready;return Boolean(navigator.serviceWorker.controller);}),{timeout:30000}).toBe(true);
  const part="data/jlu-original/part-00.b64";
  const original=await page.evaluate(async path=>(await (await fetch(path,{cache:"force-cache"})).text()).length,part);
  expect(original).toBeGreaterThan(400000);
  await page.context().setOffline(true);
  try{
    const cached=await page.evaluate(async path=>(await (await fetch(path,{cache:"force-cache"})).text()).length,part);
    expect(cached).toBe(original);
  }finally{await page.context().setOffline(false);}
});
