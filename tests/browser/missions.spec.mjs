import {test,expect} from "@playwright/test";

test("Missões abre vazia e não expõe ferramenta privada a visitantes",async({page})=>{
 await page.goto("/#/campanha/missoes",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#sub-missoes")).toBeVisible();
 await expect(page.locator("#missionStatus")).toHaveText("0 de 0 missões públicas");
 await expect(page.locator("#missionResults")).toContainText("Nenhuma missão pública foi registrada");
 await expect(page.locator("#missionMasterBtn")).toBeHidden();
 await expect(page.locator(".tabs-nav [data-area='campanha']")).toHaveAttribute("aria-current","true");
 await page.locator("#sub-missoes a[href='#/universo/sessoes']").click();
 await expect(page.locator("#sub-tz-sessoes")).toBeVisible();
 await page.locator("#sub-tz-sessoes a[href='#/campanha/missoes']").click();
 await expect(page.locator("#sub-missoes")).toBeVisible();
});

test("Missões filtra fixtures e calcula apenas progresso narrativo público",async({page})=>{
 const a={id:"synthetic",title:"Missão sintética",summary:"Teste",type:"main",status:"active",publication:"published",visibility:"public",objectives:[{title:"Objetivo público",completed:true,visibility:"public"},{title:"Outro objetivo",completed:false,visibility:"public"},{title:"Objetivo reservado",completed:true,visibility:"master"}],history:[{text:"Histórico público",visibility:"public"},{text:"Histórico privado",visibility:"master"}],reward:"Recompensa divulgada"};
 await page.route("**/data/missions.json",r=>r.fulfill({json:{schemaVersion:1,records:[a,{...a,id:"draft",title:"Rascunho sintético",publication:"draft"},{...a,id:"hidden",title:"Missão reservada",visibility:"master"},{...a,id:"second",title:"Missão secundária",type:"side",status:"completed"}]}}));
 await page.goto("/#/campanha/missoes",{waitUntil:"domcontentloaded"});
 const cards=page.locator("#missionResults .mission-card");
 await expect(cards).toHaveCount(2);
 await expect(page.locator("#missionResults")).not.toContainText("Objetivo reservado");
 await expect(page.locator("#missionResults")).not.toContainText("Histórico privado");
 await page.locator("#missionType").selectOption("main");
 await expect(cards).toHaveCount(1);
 await expect(cards.locator("progress")).toHaveAttribute("value","1");
 await expect(cards.locator("progress")).toHaveAttribute("max","2");
 await page.locator("#missionSearch").fill("missao sintetica");
 await expect(cards).toHaveCount(1);
 await page.locator("#missionState").selectOption("completed");
 await expect(cards).toHaveCount(0);
});
