import { test, expect } from "@playwright/test";

test("Cosmologia pública distingue cânone de referências editoriais",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/#/universo/cosmologia",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#sub-cosmologia")).toBeVisible();
  const cards=page.locator("#cosmologyResults .cosmology-record");
  await expect(cards).toHaveCount(5);
  await expect(page.locator("#cosmologyStatus")).toHaveText("5 de 5 registros documentados");
  await expect(page.locator(".tab-content.active .breadcrumbs")).toContainText("Cosmologia");
  await expect(page.locator(".tabs-nav [data-area='universo']")).toHaveAttribute("aria-current","true");
  await page.locator("#cosmologyStatusFilter").selectOption("reference");
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({hasText:"Terra Principal"})).toBeVisible();
  await page.locator("#cosmologyStatusFilter").selectOption("canon");
  await expect(cards).toHaveCount(3);
  await page.locator("#cosmologySearch").fill("rei omega");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Ascensão do Rei Ômega");
  await page.locator("#cosmologySearch").fill("");
  await page.locator("#cosmologyCategory").selectOption("dimensao");
  await expect(cards).toHaveCount(0);
  await expect(page.locator("#cosmologyResults")).toContainText("Nenhum registro documentado");
  await page.locator("#cosmologyCategory").selectOption("mundo");
  await expect(cards).toHaveCount(1);
  await cards.getByRole("link",{name:"Consultar fonte no dossiê"}).click();
  await expect(page.locator("#sub-tz-timeline")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.router.current())).toBe("/linha-do-tempo/guerra-civil-marciana");
  expect(errors).toEqual([]);
});

test("Cosmologia carrega sob demanda e tem entrada na Central de Comandos",async({page})=>{
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await expect(page.locator("script[src$='js/cosmology.js']")).toHaveCount(0);
  await page.locator("#commandPaletteBtn").click();
  await page.locator("#commandPaletteInput").fill("Cosmologia");
  await page.locator(".command-palette-result").filter({hasText:"Cosmologia"}).first().click();
  await expect(page.locator("#cosmologyResults .cosmology-record")).toHaveCount(5);
  await expect(page.locator("script[src$='js/cosmology.js']")).toHaveCount(1);
});
