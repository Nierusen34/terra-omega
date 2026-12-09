import { test, expect } from "@playwright/test";

test("Noticiário exibe agenda canônica e estado inicial editorial",async({page})=>{
  await page.goto("/#/cidade/noticiario",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#sub-noticiario")).toBeVisible();
  await expect(page.locator("#newsroomTitle")).toHaveText("Noticiário");
  await expect(page.locator("#newsCalendar .newsroom-agenda-card")).toHaveCount(5);
  await expect(page.locator("#newsCalendar")).toContainText("Dia de Ouro");
  await expect(page.locator("#newsCalendar")).toContainText("Festival das Luzes Náuticas");
  await expect(page.locator("#newsArticles")).toContainText("Nenhuma matéria foi publicada");
  await expect(page.locator(".tabs-nav [data-area='cidade']")).toHaveAttribute("aria-current","true");
  await page.locator(".newsroom-link").click();
  await expect(page.locator("#sub-eventos")).toBeVisible();
  await expect(page.locator("#annualEventsBody tr")).toHaveCount(5);
});

test("Noticiário filtra matérias fictícias sem mostrar rascunhos e níveis não públicos",async({page})=>{
  await page.goto("/#/cidade/noticiario",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#newsStatus")).toContainText("0 matérias");
  await page.evaluate(()=>{
    const a={id:"synthetic-public",status:"published",visibility:"public",publication:"farol",category:"cultura",date:"2027-01-01",title:"Edição sintética",summary:"Teste editorial",body:["<b>Texto literal</b>"],source:"Fixture isolada"};
    window.TerraOmegaData.newsArticles=[a,{...a,id:"synthetic-new",date:"2027-01-02",publication:"vbn",title:"Boletim sintético"},{...a,id:"synthetic-draft",status:"draft",title:"Rascunho fictício"},{...a,id:"synthetic-master",visibility:"master",title:"Segredo fictício"},{...a,id:"synthetic-spoiler",visibility:"spoiler",title:"Spoiler fictício"}];
    document.dispatchEvent(new CustomEvent("terra-omega:runtime-data-loaded"));
  });
  const articles=page.locator("#newsArticles .newsroom-article");
  await expect(articles).toHaveCount(2);
  await expect(articles.first()).toContainText("Boletim sintético");
  await page.locator("#newsSearch").fill("edicao sintetica");
  await expect(articles).toHaveCount(1);
  await articles.locator("summary").click();
  await expect(articles).toContainText("<b>Texto literal</b>");
  await expect(articles.locator("b")).toHaveCount(0);
  await page.locator("#newsPublication").selectOption("vbn");
  await expect(articles).toHaveCount(0);
  await expect(page.locator("#newsArticles")).toContainText("Nenhuma matéria corresponde");
  await page.locator("#newsSearch").fill("");
  await expect(articles).toHaveCount(1);
  await page.locator("#newsCategory").selectOption("cidade");
  await expect(articles).toHaveCount(0);
  await expect(page.locator("#newsArticles")).not.toContainText("Segredo fictício");
});
