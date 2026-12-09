import { test, expect } from "@playwright/test";

test("Atlas público: catálogo, filtros, vínculos e navegação",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/#/atlas/pontos-de-interesse",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#sub-atlas-locais")).toBeVisible();
  const cards=page.locator("#atlasPlaceResults .atlas-place-card");
  await expect(cards).toHaveCount(53);
  await expect(page.locator("#atlasPlaceStatus")).toHaveText("53 de 53 locais públicos");
  await expect(page.locator("#atlasPlaceResults")).not.toContainText("Ilha Quimera");
  await expect(page.locator(".tab-content.active .breadcrumbs")).toContainText("Atlas");
  await expect(page.locator(".tabs-nav [data-area='atlas']")).toHaveAttribute("aria-current","true");
  await page.locator("#atlasPlaceSearch").fill("shaw spire");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Shaw Spire");
  await expect(cards.getByRole("link",{name:"Shaw Innovations"})).toHaveAttribute("href","#/organizacoes/shaw-innovations");
  await page.locator("#atlasPlaceDistrict").selectOption("downtown");
  await expect(cards).toHaveCount(0);
  await expect(page.locator("#atlasPlaceResults")).toContainText("Nenhum local corresponde");
  await page.locator("#atlasPlaceDistrict").selectOption("a-muralha");
  await expect(cards).toHaveCount(1);
  await page.locator("#atlasPlaceKind").selectOption("Financeiro");
  await expect(cards).toHaveCount(0);
  await page.locator("#atlasPlaceKind").selectOption("");
  await expect(cards).toHaveCount(1);
  await cards.getByRole("link",{name:"Consultar distrito"}).click();
  await expect(page.locator("#sub-distritos")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.router.current())).toBe("/distritos/a-muralha");
  expect(errors).toEqual([]);
});

test("Atlas e Noticiário carregam os renderizadores somente quando visitados",async({page})=>{
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  const scripts=()=>page.locator("script[src$='js/atlas-places.js'],script[src$='js/news.js']");
  await expect(scripts()).toHaveCount(0);
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/atlas/pontos-de-interesse"));
  await expect(page.locator("#atlasPlaceResults .atlas-place-card")).toHaveCount(53);
  await expect(scripts()).toHaveCount(1);
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/cidade/noticiario"));
  await expect(page.locator("#newsCalendar .newsroom-agenda-card")).toHaveCount(5);
  await expect(scripts()).toHaveCount(2);
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/atlas/pontos-de-interesse"));
  await expect(scripts()).toHaveCount(2);
});
