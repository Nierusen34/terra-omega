import {mockJluEditor} from "./jlu-editor-helper.mjs";
import {test,expect} from "@playwright/test";

test("JLU: totais visíveis e capa sincronizada após edição e recarga",async({page})=>{
 test.setTimeout(120000);
 await mockJluEditor(page);
 await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:60000});
 await page.locator('[data-jlu-page="2"]').click();
 const field=name=>page.locator('#jluSheetPageHost [name="'+name+'"]');
 await expect(field("Attribute Base 2")).toBeVisible({timeout:30000});
 for(const [name,value] of [["Attribute Modifier 1","4"],["Attribute Base 2","3"],["Attribute Base 4","3"],["Attribute Modifier 4","2"],["Attribute Base 6","3"]]){
  await field(name).fill(value);
 }
 await field("Damage Stat").and(page.locator('[data-jlu-option="1"]')).click();
 const total=name=>page.locator('#jluSheetPageHost .jlu-calculated-live[aria-label="'+name+'"]:visible');
 for(const [name,value] of [["Attribute Total 1","4"],["Attribute Total 2","3"],["Attribute Total 4","5"],["Resolve Total","20"],["Attack Total","4"],["Block Total","20"],["Damage Total","1d6 + 4"]]){
  await expect(total(name)).toHaveText(value,{timeout:15000});
 }
 await page.locator('[data-jlu-page="1"]').click();
 const cover=name=>page.locator('#jluSheetPageHost .jlu-cover-live[data-cover-field="'+name+'"]');
 await expect(cover("Potency Cover")).toHaveText("+4");
 await expect(cover("Resolve Cover")).toHaveText("20");
 await expect(cover("Attack Cover")).toHaveText("+4");
 await expect.poll(()=>page.evaluate(()=>{try{return JSON.parse(localStorage.getItem("terraOmega_jlu_sheets_v1")).items.some(x=>x.fields["Resolve Total"]==="20");}catch{return false;}})).toBe(true);
 await page.reload({waitUntil:"domcontentloaded"});
 await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:60000});
 await page.locator('[data-jlu-page="1"]').click();
 await expect(cover("Resolve Cover")).toHaveText("20",{timeout:30000});
});
