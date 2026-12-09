import {test,expect} from "@playwright/test";

test("Barra de áreas cabe na tela e mantém legibilidade em larguras móveis",async({page},info)=>{
 test.skip(info.project.name!=="mobile-chromium","Teste responsivo");
 for(const width of [320,360,390,430]){
   await page.setViewportSize({width,height:844});
   await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
   const buttons=page.locator(".tabs-nav .area-nav-btn");
   await expect(buttons).toHaveCount(4);
   const rects=await buttons.evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect(),label=n.querySelector(".area-nav-label");return {left:b.left,right:b.right,height:b.height,clipped:label.scrollWidth>label.clientWidth+1};}));
   expect(rects.every(r=>r.left>=-1&&r.right<=width+1&&r.height>=44&&!r.clipped),JSON.stringify({width,rects})).toBe(true);
   await buttons.last().click();
   await expect(page.locator("#sub-universo-visao")).toBeVisible();
   await expect(buttons.last()).toHaveAttribute("aria-current","true");
   await buttons.first().click();
   await expect(page.locator("#sub-capa-visao")).toBeVisible();
 }
});

test("Destinos preservados mantêm trilha após retirada das seções redundantes",async({page})=>{
 for(const [route,selector,heading] of [["/cidade/eventos","#sub-eventos","Eventos"],["/cidade/distritos","#sub-distritos","Distritos"],["/mapas/visao-geral","#sub-mapa-detalhado","Mapa de Vanguard Bay"]]){
  await page.goto("/#"+route,{waitUntil:"domcontentloaded"});
  await expect(page.locator(selector)).toBeVisible();
  await expect(page.locator(".tab-content.active .breadcrumbs .current")).toHaveText(heading);
 }
});
