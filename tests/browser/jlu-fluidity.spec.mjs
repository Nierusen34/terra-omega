import {mockJluEditor} from "./jlu-editor-helper.mjs";
import {test,expect} from "@playwright/test";

test("Campos disponíveis antes de o PDF terminar e alterações sincronizadas",async({page})=>{
 test.setTimeout(120000);
 let release;const gate=new Promise(resolve=>{release=resolve;});
 await page.route("**/data/jlu-original/part-00.b64",async route=>{await gate;await route.continue();});
 try{
  await mockJluEditor(page);
  await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
  const edit=page.locator("#jluSheetQuickEdit");
  await expect(edit).toBeEnabled({timeout:30000});
  await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(0);
  await edit.click();
  const panel=page.locator("#jluSheetMobileEditor");
  await expect(panel).toBeVisible();
  const name=panel.locator('[data-jlu-mobile="HERO NAME"]');
  await name.fill("Teste de fluidez");
  expect(await name.evaluate(n=>parseFloat(getComputedStyle(n).fontSize))).toBeGreaterThanOrEqual(16);
  await panel.locator("#jluEditGroupJump").selectOption("1");
  await expect(panel.locator("#jluEditGroup1")).toHaveAttribute("open","");
  await panel.locator('[data-jlu-mobile="Attribute Base 2"]').fill("3");
  await panel.locator("#jluSheetMobileClose").click();
  await expect(panel).toBeHidden();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("terraOmega_jlu_sheets_v1"))?.items?.some(s=>s.fields["HERO NAME"]==="Teste de fluidez"&&s.fields["Attribute Base 2"]==="3"))).toBe(true);
 }finally{release();}
 await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:60000});
 await page.locator('[data-jlu-page="2"]').click();
 await expect(page.locator('#jluSheetPageHost [name="Attribute Base 2"]')).toHaveValue("3",{timeout:30000});
});

test("Troca de ficha nas páginas internas reutiliza PDF e preserva dados",async({page})=>{
 test.setTimeout(120000);
 await mockJluEditor(page);
 await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
 const pdf=page.locator("#jluSheetPageHost .pdfViewer .page");
 await expect(pdf).toHaveCount(3,{timeout:60000});
 await page.locator('[data-jlu-page="2"]').click();
 const field=page.locator('#jluSheetPageHost [name="Attribute Base 2"]');
 await expect(field).toBeVisible({timeout:30000});
 await field.fill("3");
 const old=await page.locator("#jluSheetSelect").inputValue();
 await page.evaluate(()=>{window.__jluPage=document.querySelector("#jluSheetPageHost .pdfViewer .page[data-page-number='2']");});
 await page.locator("#jluSheetNewBtn").click();
 await expect.poll(()=>page.locator("#jluSheetSelect").inputValue()).not.toBe(old);
 await expect.poll(()=>page.evaluate(()=>window.__jluPage===document.querySelector("#jluSheetPageHost .pdfViewer .page[data-page-number='2']"))).toBe(true);
 await page.locator("#jluSheetSelect").selectOption(old);
 await expect(field).toHaveValue("3",{timeout:30000});
 await expect.poll(()=>page.evaluate(()=>window.__jluPage===document.querySelector("#jluSheetPageHost .pdfViewer .page[data-page-number='2']"))).toBe(true);
});
