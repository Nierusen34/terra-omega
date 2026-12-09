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

test("Biblioteca alterna publicadas e locais sem baixar ficha ao abrir cópia local",async({page})=>{
 test.setTimeout(120000);
 let downloads=0;
 await page.route("**/api/jlu-sheets**",async route=>{
  if(new URL(route.request().url()).searchParams.has("id")){downloads++;return route.fulfill({status:503,json:{message:"Teste de rede"},headers:{"access-control-allow-origin":"*"}});}
  return route.fulfill({json:{items:[{id:"jlu-test-123",hero:"Herói de teste",title:"Ficha pública",tier:"D",revision:"r1",updatedAt:1},{id:"jlu-test-456",hero:"Outro herói",title:"Outra ficha",tier:"C",updatedAt:2}]},headers:{"access-control-allow-origin":"*"}});
 });
 await page.addInitScript(()=>{
  localStorage.setItem("terraOmega_jlu_sheets_v1",JSON.stringify({version:1,savedAt:1,items:[{id:"jlu-test-123",title:"Cópia local",manualTitle:true,createdAt:1,updatedAt:1,sharedRevision:"r1",fields:{"HERO NAME":"Herói de teste","Tier":"D"},art:""}]}));
  localStorage.setItem("terraOmega_jlu_active_v1","jlu-test-123");
 });
 await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#jluPublicGalleryOpen")).toBeVisible({timeout:60000});
 await page.locator("#jluPublicGalleryOpen").click();
 const d=page.locator("#jluPublicGallery");
 await expect(d.locator(".jlu-public-card")).toHaveCount(2,{timeout:30000});
 await d.getByLabel("Filtrar por Tier").selectOption("D");
 await expect(d.locator(".jlu-public-card")).toHaveCount(1);
 await expect(d.getByRole("button",{name:"Abrir cópia local"})).toBeVisible();
 await d.getByRole("button",{name:"Neste navegador (1)"}).click();
 await expect(d.locator(".jlu-public-card")).toHaveCount(1);
 await d.getByRole("button",{name:"Abrir cópia local"}).click();
 await expect(d).toBeHidden();
 expect(downloads).toBe(0);
 await expect(page.locator("#jluSheetSelect")).toHaveValue("jlu-test-123");
 await page.locator("#jluPublicGalleryOpen").click();
 await expect(d.locator(".jlu-public-card")).toHaveCount(2);
 page.once("dialog",dialog=>dialog.dismiss());
 await d.getByRole("button",{name:"Atualizar da publicação"}).click();
 await expect(d).toBeVisible();
 expect(downloads).toBe(0);
});
