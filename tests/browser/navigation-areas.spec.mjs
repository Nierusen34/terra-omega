import { test, expect } from "@playwright/test";

const areas=[
 ["campanha","/capa"],
 ["cidade","/cidade/visao-geral"],
 ["atlas","/mapas/visao-geral"],
 ["universo","/universo/visao-geral"]
];
const route=page=>page.evaluate(()=>window.TerraOmegaApp.router.current());

test("quatro áreas na barra, navegação e links anteriores",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  const buttons=page.locator(".tabs-nav .area-nav-btn");
  await expect(buttons).toHaveCount(4);
  expect(await buttons.evaluateAll(ns=>ns.map(n=>n.dataset.area))).toEqual(areas.map(a=>a[0]));
  for(const [area,path] of areas){
    const b=buttons.locator("..").first().locator('[data-area="'+area+'"]');
    await b.click();
    await expect.poll(()=>route(page)).toBe(path);
    await expect(b).toHaveAttribute("aria-current","true");
  }
  for(const [path,area] of [["/capa","campanha"],["/capa/quadrinhos","campanha"],["/transporte/sistema","atlas"],["/mapas/nacional","atlas"],["/universo/sessoes","campanha"],["/capa/ficha","campanha"],["/universo/relacoes","universo"]]){
    await page.evaluate(r=>window.TerraOmegaApp.router.go(r),path);
    await expect.poll(()=>route(page)).toBe(path);
    await expect(page.locator('.tabs-nav [data-area="'+area+'"]')).toHaveAttribute("aria-current","true");
  }
  expect(errors).toEqual([]);
});

test("índice mobile permite alternar áreas sem etapas intermediárias",async({page},info)=>{
  test.skip(info.project.name!=="mobile-chromium","Drawer exclusivo do mobile");
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  const menu=page.locator("#menuBtn");
  for(const [sub,path] of [["sub-sistema-transporte","/transporte/sistema"],["sub-tz-sessoes","/universo/sessoes"],["sub-capa-quadrinhos","/capa/quadrinhos"],["sub-tz-personagens","/universo/personagens"]]){
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded","true");
    const drawer=page.locator(".tab-content.active .sidebar.open");
    await expect(drawer.locator(".mobile-area-group")).toHaveCount(4);
    await expect(drawer.locator(".mobile-area-link")).toHaveCount(22);
    await drawer.locator('[data-destination-sub="'+sub+'"]').click();
    await expect.poll(()=>route(page)).toBe(path);
    await expect(menu).toHaveAttribute("aria-expanded","false");
    await expect(page.locator("#drawerOverlay")).toBeHidden();
  }
  await menu.click();
  await expect(page.locator('.tab-content.active .mobile-area-link[aria-current="page"]')).toHaveAttribute("data-destination-sub","sub-tz-personagens");
  await menu.click();
  await expect(page.locator("#drawerOverlay")).toBeHidden();
});

test("Atlas e Campanha compartilham menu contextual, trilha e títulos",async({page},info)=>{
  await page.goto("/#/mapas/nacional",{waitUntil:"domcontentloaded"});
  const active=()=>page.locator(".tab-content.active");
  const crumb=()=>active().locator(".breadcrumbs");
  await expect(crumb()).toContainText("Atlas");
  await expect(crumb().locator(".current")).toHaveText("Mapa Nacional");
  await expect(page).toHaveTitle("Atlas · Mapa Nacional · Terra Omega");
  if(info.project.name==="desktop-chromium"){
    const atlas=active().locator(".mobile-area-group.context-active");
    await expect(atlas.locator(".mobile-area-link")).toHaveCount(7);
    await atlas.locator('[data-destination-sub="sub-sistema-transporte"]').click();
    await expect.poll(()=>route(page)).toBe("/transporte/sistema");
    await expect(crumb()).toContainText("Atlas");
    await expect(crumb().locator(".current")).toHaveText("Sistema de Transporte");
    await expect(active().locator(".mobile-area-group.context-active .mobile-area-link")).toHaveCount(7);
  }
  await page.locator('.tabs-nav [data-area="campanha"]').click();
  await expect.poll(()=>route(page)).toBe("/capa");
  await expect(crumb()).toContainText("Campanha");
  await expect(page).toHaveTitle("Campanha · Visão Geral · Terra Omega");
  if(info.project.name==="desktop-chromium"){
    await expect(active().locator(".mobile-area-group.context-active .mobile-area-link")).toHaveCount(4);
    await active().locator('.mobile-area-link[data-destination-sub="sub-tz-sessoes"]').click();
    await expect.poll(()=>route(page)).toBe("/universo/sessoes");
    await expect(page).toHaveTitle("Campanha · Sessões · Terra Omega");
    await expect(active().locator(".mobile-area-group.context-active .mobile-area-link")).toHaveCount(4);
    await active().locator('.mobile-area-link[data-destination-sub="sub-capa-ficha"]').click();
    await expect.poll(()=>route(page)).toBe("/capa/ficha");
    await expect(crumb()).toContainText("Campanha");
    await expect(page).toHaveTitle("Campanha · Ficha JLU · Terra Omega");
  }
});

test("Central de Comandos encontra destinos públicos das novas áreas",async({page})=>{
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await page.locator("#commandPaletteBtn").click();
  await page.locator("#commandPaletteInput").fill("Sistema de Transporte");
  const result=page.locator(".command-palette-result").filter({hasText:"Sistema de Transporte"}).first();
  await expect(result).toContainText("Atlas");
  await result.click();
  await expect.poll(()=>route(page)).toBe("/transporte/sistema");
  const manifest=await page.evaluate(async()=>await (await fetch("./manifest.webmanifest")).json());
  expect(manifest.shortcuts.find(s=>s.short_name==="Atlas").url).toBe("./#/mapas/visao-geral");
  expect(manifest.shortcuts.find(s=>s.short_name==="Ficha JLU").url).toBe("./#/capa/ficha");
});
