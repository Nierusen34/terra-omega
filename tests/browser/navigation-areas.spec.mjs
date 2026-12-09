import { test, expect } from "@playwright/test";

const areas=[
 ["capa","/capa"],
 ["cidade","/cidade/visao-geral"],
 ["atlas","/mapas/visao-geral"],
 ["universo","/universo/visao-geral"],
 ["campanha","/universo/sessoes"]
];
const route=page=>page.evaluate(()=>window.TerraOmegaApp.router.current());

test("cinco áreas na barra, navegação e links anteriores",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  const buttons=page.locator(".tabs-nav .area-nav-btn");
  await expect(buttons).toHaveCount(5);
  expect(await buttons.evaluateAll(ns=>ns.map(n=>n.dataset.area))).toEqual(areas.map(a=>a[0]));
  for(const [area,path] of areas){
    const b=buttons.locator("..").first().locator('[data-area="'+area+'"]');
    await b.click();
    await expect.poll(()=>route(page)).toBe(path);
    await expect(b).toHaveAttribute("aria-current","true");
  }
  for(const [path,area] of [["/transporte/sistema","atlas"],["/mapas/nacional","atlas"],["/universo/sessoes","campanha"],["/capa/ficha","campanha"],["/universo/relacoes","universo"]]){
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
    await expect(drawer.locator(".mobile-area-group")).toHaveCount(5);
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
