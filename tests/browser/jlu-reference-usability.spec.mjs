import {mockJluEditor} from "./jlu-editor-helper.mjs";
import {test,expect} from "@playwright/test";

test("Biblioteca JLU: busca indexada, categoria, paginação e leitura mobile",async({page},info)=>{
 test.setTimeout(120000);
 const mobile=info.project.name==="mobile-chromium";
 if(mobile)await page.setViewportSize({width:360,height:780});
 await mockJluEditor(page);
 await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#jluSheetQuickEdit")).toBeEnabled({timeout:60000});
 await page.locator("#jluReferenceOpen").click();
 const d=page.locator("#jluReferenceDialog"),results=d.locator("[data-ref-results]"),query=d.locator("[data-ref-query]");
 await expect(d).toBeVisible();
 await expect(results.locator("button")).toHaveCount(30);
 await expect(d.locator("[data-ref-count]")).toContainText("227 resultado(s)");
 await d.locator("[data-ref-more]").click();
 await expect(results.locator("button")).toHaveCount(60);
 await query.fill("  HIDROCINESE  ");
 await expect(results.locator("button").first()).toContainText("Hidrocinese");
 await d.locator("[data-ref-kind]").selectOption("Poder");
 await results.getByRole("button",{name:/^Hidrocinese/}).click();
 await expect(d.locator("[data-ref-detail] h2")).toHaveText("Hidrocinese");
 await expect(d.locator("[data-ref-detail]")).toBeVisible();
 if(mobile){
  await expect(results).toBeHidden();
  await d.locator("[data-ref-back]").click();
  await expect(query).toHaveValue("  HIDROCINESE  ");
  await expect(results).toBeVisible();
 }
 await d.locator("[data-ref-clear]").click();
 await expect(results.locator("button")).toHaveCount(30);
 await expect(d.locator("[data-ref-count]")).toContainText("227");
 await query.fill("zzzz inexistente");
 await expect(results).toContainText("Nenhuma entrada encontrada");
 await d.locator("[data-ref-close]").click();
 await page.locator("#jluSheetQuickEdit").click();
 const editor=page.locator("#jluSheetMobileEditor");
 await expect(editor).toBeVisible();
 await editor.locator("#jluEditorReferenceOpen").click();
 await expect(d).toBeVisible();
 await d.locator("[data-ref-close]").click();
 await expect(editor).toBeVisible();
 await editor.locator("#jluSheetMobileClose").click();
});

test("Consulta de campo no editor mantém o campo e a ficha ao retornar",async({page})=>{
 test.setTimeout(120000);
 await mockJluEditor(page);
 await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#jluSheetQuickEdit")).toBeEnabled({timeout:60000});
 await page.locator("#jluSheetQuickEdit").click();
 const editor=page.locator("#jluSheetMobileEditor");
 await editor.locator("#jluEditGroupJump").selectOption("8");
 const power=editor.locator('[data-jlu-mobile="Powers Line 1"]');
 await power.fill("Hidrocinese grau 2");
 await editor.locator("#jluEditorReferenceContext").click();
 const d=page.locator("#jluReferenceDialog");
 await expect(d.locator("[data-ref-detail] h2")).toHaveText("Hidrocinese");
 await expect(d.locator('[data-availability="current"]')).toHaveCount(5);
 await d.locator("[data-ref-close]").click();
 await expect(power).toHaveValue("Hidrocinese grau 2");
 await expect(editor).toBeVisible();
 await editor.locator("#jluSheetMobileClose").click();
});
