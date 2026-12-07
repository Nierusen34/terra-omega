import {test,expect} from "@playwright/test";
test("Galeria JLU pública: listar e filtrar fichas sem login",async({page})=>{
 test.setTimeout(120000);
 await page.route("**/api/jlu-sheets**",async route=>route.fulfill({json:{items:[{id:"jlu-test-123",hero:"Herói de teste",title:"Ficha pública",tier:"D",dossier:"",updatedAt:1},{id:"jlu-test-456",hero:"Segundo herói",title:"Outra ficha",tier:"C",dossier:"",updatedAt:2}]},headers:{"access-control-allow-origin":"*"}}));
 await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#jluPublicGalleryOpen")).toBeVisible({timeout:60000});
 await page.locator("#jluPublicGalleryOpen").click();
 const d=page.locator("#jluPublicGallery");
 await expect(d.locator(".jlu-public-card")).toHaveCount(2,{timeout:30000});
 await d.getByLabel("Pesquisar fichas públicas").fill("Segundo");
 await expect(d.locator(".jlu-public-card")).toHaveCount(1);
 await expect(d.locator(".jlu-public-card")).toContainText("Tier C");
 await expect(page.locator("#jluSharedPublish")).toBeHidden();
});
