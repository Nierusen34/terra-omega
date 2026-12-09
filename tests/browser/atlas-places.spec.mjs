import {test,expect} from "@playwright/test";
test("Catálogo independente retirado: locais continuam disponíveis em Distritos",async({page})=>{
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("/#/atlas/pontos-de-interesse",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#sub-distritos")).toBeVisible();
 await expect(page.locator("#districtsData [data-location-name]").first()).toBeAttached();
 await expect(page.locator("#sub-atlas-locais, [data-destination-sub='sub-atlas-locais']")).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>location.hash)).toBe("#/cidade/distritos");
 await expect(page.locator("script[src$='js/atlas-places.js'],script[src$='js/news.js'],script[src$='data/news.js']")).toHaveCount(0);
 expect(errors).toEqual([]);
});
