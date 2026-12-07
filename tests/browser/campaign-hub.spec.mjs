import {test,expect} from "@playwright/test";
test("Central da campanha mostra somente registros públicos",async({page})=>{
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 const hub=page.locator("#campaignHub");
 await expect(hub).toBeVisible();
 await expect(hub).toContainText("Dupla Improvável");
 await page.evaluate(()=>{window.TerraOmegaApp.sessions.upsert({id:"master-test",title:"SEGREDO TESTE",realDate:"2099-01-01",visibility:"master"});window.TerraOmegaApp.sessions.upsert({id:"spoiler-test",title:"SPOILER TESTE",realDate:"2099-01-02",visibility:"spoiler"});});
 await expect(hub).not.toContainText("SEGREDO TESTE");
 await expect(hub).not.toContainText("SPOILER TESTE");
 await expect(hub).toContainText("Dupla Improvável");
 await hub.getByRole("button",{name:"Diário de sessões"}).click();
 await expect(page.locator("#sub-tz-sessoes.active")).toBeVisible();
});
