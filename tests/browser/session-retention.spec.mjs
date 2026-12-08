import {test,expect} from "@playwright/test";
test("Modo Sessão independente e preservação do rascunho",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.evaluate(async()=>{const a=window.TerraOmegaApp;await a.adminLoader.load();a.backend.isAuthenticated=()=>true;a.backend.isConfigured=()=>true;a.backend.request=async()=>({content:{characters:{},master:{goals:[],clues:[],npcStates:[]},graph:{nodes:[],edges:[]}},items:[]});sessionStorage.setItem("terraOmega_session_mode_v1",JSON.stringify({version:1,title:"Sessão de teste",visibility:"master",characters:[],npcs:[],goals:[],clues:[],log:[],table:{noteDraft:{text:"Nota anterior",type:"Nota"}}}));await a.sessionMode.open();});
 await expect(page.locator("#sessionModeTitleInput")).toHaveValue("Sessão de teste");
 await expect(page.locator("#sessionModeLogInput")).toHaveValue("Nota anterior");
 await page.locator("#sessionModeLogInput").fill("Nova anotação");
 await page.evaluate(()=>window.TerraOmegaApp.sessionMode.close());
 await page.evaluate(()=>window.TerraOmegaApp.sessionMode.open());
 await expect(page.locator("#sessionModeLogInput")).toHaveValue("Nova anotação");
 await page.locator("#sessionModeAddLog").click();
 await expect(page.locator("#sessionModeLog")).toContainText("Nova anotação");
 await expect(page.locator("#tableModePanel")).toHaveCount(0);
 expect(await page.evaluate(()=>typeof window.TerraOmegaApp.tableMode)).toBe("undefined");
});
