import {test,expect} from "@playwright/test";
test("Noticiário retirado: favoritos antigos abrem Eventos sem perder calendário",async({page})=>{
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("/#/cidade/noticiario",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#sub-eventos")).toBeVisible();
 await expect(page.locator("#annualEventsBody tr")).toHaveCount(5);
 await expect(page.locator("#annualEventsBody")).toContainText("Festival das Luzes Náuticas");
 await expect(page.locator("#sub-noticiario, [data-destination-sub='sub-noticiario']")).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>location.hash)).toBe("#/cidade/eventos");
 expect(errors).toEqual([]);
});
