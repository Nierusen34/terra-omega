import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {mockJluEditor} from "./jlu-editor-helper.mjs";
const schema=JSON.parse(readFileSync("data/jlu-sheet-schema.json","utf8"));
const fields=Object.fromEntries(schema.f.map(a=>[a[0],String(a[5]??"")]));
function mockOfficial(page){
 let downloads=0;
 return page.route("**/api/jlu-sheets**",route=>{
  const id=new URL(route.request().url()).searchParams.get("id");
  const items=[{id:"jlu-test-123",hero:"Herói de teste",title:"Ficha oficial",tier:"D",revision:"r1",updatedAt:1},{id:"jlu-test-456",hero:"Segundo herói",title:"Outra ficha",tier:"C",revision:"r2",updatedAt:2}];
  if(id){downloads++;return route.fulfill({json:{revision:"r1",sheet:{id,title:"Ficha oficial",art:"",fields:{...fields,"HERO NAME":"Herói de teste","Tier":"D","PAX TOTAL":"40","PAX AVAILABLE":"17","Attribute Base 2":"3","Powers Line 1":"Armas Marciais — Katana (Cortante)","Powers PAX 1":"1"}}},headers:{"access-control-allow-origin":"*"}});}
  return route.fulfill({json:{items},headers:{"access-control-allow-origin":"*"}});
 }).then(()=>()=>downloads);
}
test("Visitante consulta apenas fichas oficiais e não baixa PDF até selecionar",async({page},info)=>{
 test.setTimeout(120000);
 const old=JSON.stringify({version:1,items:[{id:"jlu-private-test",title:"Rascunho reservado",fields:{"HERO NAME":"Rascunho reservado"}}]});
 await page.addInitScript(value=>localStorage.setItem("terraOmega_jlu_sheets_v1",value),old);
 let pdfRequests=0;
 page.on("request",req=>{if(/\/data\/jlu-original\/part-/.test(req.url()))pdfRequests++;});
 const downloads=await mockOfficial(page);
 const start=Date.now();
 await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#jluSharedSelect option")).toHaveCount(3,{timeout:30000});
 const listMs=Date.now()-start;
 expect(pdfRequests).toBe(0);expect(downloads()).toBe(0);
 for(const id of ["jluSheetSelect","jluSheetQuickEdit","jluSheetNewBtn","jluManageTools","jluAdvancedTools","jluSharedPublish","jluSharedRemove","jluReviewOpen"])await expect(page.locator("#"+id)).toBeHidden();
 expect(await page.locator("#jluSheetSelect option").count()).toBe(0);
 await page.locator("#jluPublicGalleryOpen").click();
 const d=page.locator("#jluPublicGallery");
 await expect(d.locator(".jlu-public-card")).toHaveCount(2);
 await expect(d).not.toContainText("Rascunho reservado");
 await d.getByLabel("Filtrar por Tier").selectOption("D");
 await expect(d.locator(".jlu-public-card")).toHaveCount(1);
 const opening=Date.now();
 await d.getByRole("button",{name:"Abrir ficha oficial"}).click();
 await expect(d).toBeHidden();
 await expect(page.locator("#jluOfficialName")).toHaveText("Herói de teste");
 await expect(page.locator("#jluSheetBudget")).toContainText("17 disponíveis de 40");
 await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:60000});
 await page.locator('[data-jlu-page="2"]').click();
 const name=page.locator('#jluSheetPageHost [name="HERO NAME"]');
 await expect(name).toHaveValue("Herói de teste",{timeout:30000});await expect(name).not.toBeEditable();
 expect(downloads()).toBe(1);
 expect(await page.evaluate(()=>localStorage.getItem("terraOmega_jlu_sheets_v1"))).toBe(old);
 console.log("JLU_OFFICIAL_METRICS "+JSON.stringify({project:info.project.name,listMs,pdfMs:Date.now()-opening,downloads:downloads(),pdfRequests}));
 await page.locator('[data-jlu-page="3"]').click();
 const equipment=page.locator('#jluSheetPageHost [name="Powers Line 1"]');
 await expect(equipment).toHaveValue("Armas Marciais — Katana (Cortante)",{timeout:30000});
 await equipment.dblclick();
 const rules=page.locator("#jluReferenceDialog");
 await expect(rules.locator("[data-ref-detail] h2")).toHaveText("Armas Marciais");
 await expect(rules.locator("[data-ref-detail]")).toContainText("Equipamento");
 await expect(rules.getByRole("button",{name:"Adicionar à ficha",exact:true})).toHaveCount(0);
 await rules.locator("[data-ref-close]").click();
 await page.locator("#jluReferenceOpen").click();
 await rules.locator("[data-ref-query]").fill("Hidrocinese");await rules.locator("[data-ref-results] button").first().click();
 await expect(rules.getByRole("button",{name:"Adicionar à ficha",exact:true})).toHaveCount(0);
});
test("Logout do Mestre preserva rascunho e reinicia a consulta pública",async({page})=>{
 test.setTimeout(120000);
 await mockJluEditor(page);await mockOfficial(page);
 await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#jluSheetQuickEdit")).toBeEnabled({timeout:60000});
 await page.locator("#jluSheetQuickEdit").click();
 await page.locator('#jluSheetMobileEditor [data-jlu-mobile="HERO NAME"]').fill("Rascunho do Mestre");
 await page.locator("#jluSheetMobileClose").click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("terraOmega_jlu_sheets_v1")).items.some(s=>s.fields["HERO NAME"]==="Rascunho do Mestre"))).toBe(true);
 await page.evaluate(()=>{sessionStorage.setItem("jlu-test-role","public");document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));});
 await expect(page.locator(".jlu-sheet-shell")).toHaveAttribute("data-jlu-role","public",{timeout:30000});
 await expect(page.locator("#jluSharedSelect option")).toHaveCount(3,{timeout:30000});
 await expect(page.locator("#jluSheetQuickEdit")).toBeHidden();
 await expect(page.locator("#jluSheetPageHost .pdfViewer")).toHaveCount(0);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("terraOmega_jlu_sheets_v1")).items.some(s=>s.fields["HERO NAME"]==="Rascunho do Mestre"))).toBe(true);
});

test("Biblioteca pública retoma consulta após conexão sem recarregar a página",async({page})=>{
  let available=false;
  const item={id:"jlu-test-789",hero:"Herói publicado",title:"Ficha publicada",tier:"D",revision:"r1",updatedAt:1};
  await page.route("**/api/jlu-sheets**",route=>available?route.fulfill({json:{items:[item]},headers:{"access-control-allow-origin":"*"}}):route.fulfill({status:503,json:{message:"Indisponível"},headers:{"access-control-allow-origin":"*"}}));
  await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#jluSharedStatus")).toContainText("Biblioteca oficial indisponível",{timeout:30000});
  await expect(page.locator("#jluSharedStatus")).toContainText("HTTP 503");
  available=true;
  await page.evaluate(()=>window.dispatchEvent(new Event("online")));
  await expect(page.locator("#jluSharedSelect option")).toHaveCount(2,{timeout:30000});
  await expect(page.locator("#jluSharedStatus")).toContainText("1 ficha(s) oficial(is) publicada(s).");
  await page.locator("#jluPublicGalleryOpen").click();
  await expect(page.locator("#jluPublicGallery .jlu-public-card")).toHaveCount(1);
  await expect(page.locator("#jluPublicGallery")).toContainText("Herói publicado");
});


test("Biblioteca distingue erros de HTTP, rede e resposta inválida sem divulgar payload",async({page})=>{
  test.setTimeout(90000);
  let status=403;
  const item={id:"jlu-test-789",hero:"Herói publicado",title:"Ficha publicada",tier:"D",revision:"r1",updatedAt:1};
  await page.route("**/api/jlu-sheets**",route=>{
    const headers={"access-control-allow-origin":"*"};
    if(status==="network")return route.abort("failed");
    if(status==="invalid")return route.fulfill({body:"invalid json",contentType:"application/json",headers});
    if(status===200&&!new URL(route.request().url()).searchParams.get("id"))return route.fulfill({json:{items:[item]},headers});
    return route.fulfill({status:status===200?404:status,json:{message:"private-data"},headers});
  });
  await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
  const message=page.locator("#jluSharedStatus");
  await expect(message).toContainText("HTTP 403",{timeout:30000});
  for(const [next,code] of [[401,"HTTP 401"],[429,"HTTP 429"],["invalid","JLU-RESPOSTA"],["network","JLU-REDE"]]){
    status=next;await page.locator("#jluSharedRefresh").click();
    await expect(message).toContainText(code,{timeout:15000});
    await expect(message).not.toContainText("private-data");
  }
  status=200;await page.locator("#jluSharedRefresh").click();
  await expect(page.locator("#jluSharedSelect option")).toHaveCount(2);
  await page.locator("#jluPublicGalleryOpen").click();
  const gallery=page.locator("#jluPublicGallery");
  await gallery.getByRole("button",{name:"Abrir ficha oficial"}).click();
  await expect(gallery.locator(".jlu-library-status")).toContainText("HTTP 404");
  await expect(gallery).not.toContainText("private-data");
});
