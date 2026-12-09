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

test("Novas áreas mantêm filtros legíveis, estados de foco e trilha de navegação",async({page},info)=>{
 for(const [route,selector,heading] of [["/cidade/noticiario","#sub-noticiario","Noticiário"],["/atlas/pontos-de-interesse","#sub-atlas-locais","Pontos de Interesse"]]){
  await page.goto("/#"+route,{waitUntil:"domcontentloaded"});
  const section=page.locator(selector);
  await expect(section).toBeVisible();
  await expect(section.locator("h2")).toHaveText(heading);
  await expect(page.locator(".tab-content.active .breadcrumbs .current")).toHaveText(heading);
  const controls=section.locator(".newsroom-filters input,.newsroom-filters select");
  await expect(controls).toHaveCount(3);
  const sizes=await controls.evaluateAll(ns=>ns.map(n=>({height:n.getBoundingClientRect().height,font:parseFloat(getComputedStyle(n).fontSize)})));
  expect(sizes.every(s=>s.height>=44&&s.font>=(info.project.name==="mobile-chromium"?16:14))).toBe(true);
  await controls.first().focus();
  expect(await controls.first().evaluate(n=>getComputedStyle(n).outlineStyle)).not.toBe("none");
 }
});
