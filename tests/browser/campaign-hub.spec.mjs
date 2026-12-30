import {test,expect} from "@playwright/test";
test("Central da campanha mostra somente registros públicos",async({page})=>{
 // Freeze the fixture to this checked-out revision instead of live GitHub data.
 await page.route(url=>url.pathname==="/api/health"&&url.searchParams.get("runtime")==="1",route=>route.abort());
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 const hub=page.locator("#campaignHub");
 await expect(hub).toBeVisible();
 await page.waitForFunction(()=>!!window.TerraOmegaApp?.sessions?.upsert);
 // Keep this invariant independent of campaign titles and new sessions.
 // Fixtures live only in this browser context, never in the repository.
 await page.evaluate(()=>{
   const sessions=window.TerraOmegaApp.sessions;
   sessions.upsert({id:"publication-test-public-old",title:"REGISTRO PÚBLICO ANTERIOR TESTE",realDate:"2099-01-01",visibility:"public"});
   sessions.upsert({id:"publication-test-public",title:"REGISTRO PÚBLICO TESTE",realDate:"2099-01-02",visibility:"public"});
   sessions.upsert({id:"publication-test-master",title:"SEGREDO TESTE",realDate:"2099-01-03",visibility:"master"});
   sessions.upsert({id:"publication-test-spoiler",title:"SPOILER TESTE",realDate:"2099-01-04",visibility:"spoiler"});
 });
 await expect(hub.locator(".campaign-hub-latest h4")).toHaveText("REGISTRO PÚBLICO TESTE");
 await expect(hub).toContainText("REGISTRO PÚBLICO ANTERIOR TESTE");
 await expect(hub).not.toContainText("SEGREDO TESTE");
 await expect(hub).not.toContainText("SPOILER TESTE");
 await hub.getByRole("button",{name:"Diário de sessões"}).click();
 await expect(page.locator("#sub-tz-sessoes.active")).toBeVisible();
});
