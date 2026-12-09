import { chromium } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";

const base=new URL(process.env.AUDIT_BASE_URL||"https://terra-omega-rpg.vercel.app/").href;
const targets=(process.env.AUDIT_ROUTE||"/capa,/capa/ficha,/universo/relacoes").split(",").map(x=>x.trim()).filter(Boolean);
const mobile=process.env.AUDIT_DEVICE==="mobile";
const out="test-results/site-audit/"+(mobile?"mobile":"desktop");
await mkdir(out,{recursive:true});
const router=await readFile("js/router.js","utf8");
const routes=[...router.matchAll(/\{route:'([^']+)',tab:'([^']+)',sub:'([^']+)',title:'([^']+)'\}/g)].map(m=>({route:m[1],tab:m[2],sub:m[3],title:m[4]}));
if(routes.length!==22)throw Error("Inventário de rotas divergente do índice atual");
if(targets.length>3||targets.some(t=>!routes.some(r=>r.route===t)))throw Error("Selecione de uma a três rotas de captura válidas");
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:1000},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:"reduce",serviceWorkers:"block"});
// Fresh anonymous context; never allow POST, DELETE, or other writes in production.
await context.route("**/*",r=>["GET","HEAD","OPTIONS"].includes(r.request().method())?r.continue():r.abort("blockedbyclient"));
const page=await context.newPage();
const reports=[];
let errors=[],failed=[];
page.on("pageerror",e=>errors.push(String(e.message)));
page.on("response",r=>{if(r.status()>=400&&r.url().startsWith(base))failed.push({url:r.url().split("?")[0],status:r.status()});});
page.on("requestfailed",r=>{if(r.url().startsWith(base)&&r.failure()?.errorText!=="net::ERR_ABORTED")failed.push({url:r.url().split("?")[0],error:r.failure()?.errorText});});
try{
 for(const r of routes){
  errors=[];failed=[];
  const start=Date.now(),slug=r.route.slice(1).replaceAll("/","-")||"home";
  const report={...r,device:mobile?"mobile":"desktop"};
  try{
   // Hash navigation reuses the document: clear resource timings before each route.
   await page.evaluate(()=>performance.clearResourceTimings());
   await page.goto(base+"#"+r.route,{waitUntil:"domcontentloaded",timeout:30000});
   await page.locator("#"+r.sub+".active").waitFor({state:"visible",timeout:20000});
   if(r.route==="/capa/ficha"){
    await page.locator("#jluPublicGalleryOpen").waitFor({state:"visible",timeout:30000});
    await page.waitForFunction(()=>/ficha\(s\) oficial\(is\) publicada\(s\)|Nenhuma ficha publicada|Biblioteca oficial indisponível/.test(document.getElementById("jluSharedStatus")?.textContent||""),null,{timeout:30000});
    const status=await page.locator("#jluSharedStatus").textContent();
    if(status.includes("indisponível"))throw Error("Biblioteca oficial indisponível");
    if(await page.locator("#jluSheetPageHost .pdfViewer .page").count())throw Error("PDF carregado antes da escolha pública");
    report.jluOfficialCount=await page.locator("#jluSharedSelect option[value^='jlu-']").count();
    if(report.jluOfficialCount){
      await page.locator("#jluPublicGalleryOpen").click();
      await page.locator("#jluPublicGallery .jlu-public-card").first().getByRole("button",{name:"Abrir ficha oficial"}).click();
      await page.locator("#jluSheetPageHost .pdfViewer .page").first().waitFor({state:"visible",timeout:60000});
      report.jluOfficialRead=true;
    }
   }
   await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(600);
   report.metrics=await page.evaluate(sub=>{
    const root=document.getElementById(sub);
    const visible=n=>!!(n.getClientRects().length&&getComputedStyle(n).visibility!=="hidden"&&getComputedStyle(n).display!=="none");
    const controls=[...document.querySelectorAll("button,a[href],input,select,textarea,[role=button]")].filter(visible).map(n=>({id:n.id||null,tag:n.tagName,label:(n.getAttribute("aria-label")||n.title||n.textContent||n.placeholder||"").trim().slice(0,100),disabled:!!n.disabled,section:root.contains(n)?"page":"navigation"}));
    const broken=[...root.querySelectorAll("img")].filter(n=>visible(n)&&n.complete&&n.naturalWidth===0&&n.getAttribute("src")).map(n=>(n.getAttribute("src")||"").slice(0,180));
    const entries=performance.getEntriesByType("resource");
    return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),controls,brokenImages:broken,resources:entries.length,resourceTransferBytes:entries.reduce((sum,e)=>sum+(e.transferSize||0),0),resourceEncodedBytes:entries.reduce((sum,e)=>sum+(e.encodedBodySize||0),0),resourceSizeUnavailable:entries.filter(e=>!e.transferSize&&!e.encodedBodySize).length};
   },r.sub);
   // Keep evidence before interaction, even if an interaction fails.
   await page.screenshot({path:out+"/"+slug+".jpg",type:"jpeg",quality:72,animations:"disabled",timeout:15000});
   if(targets.includes(r.route)){
    // Public screenshot, encoded in short lines so it can be inspected via workflow logs.
    const focus=r.route==="/capa/ficha"&&report.jluOfficialRead?"#jluSheetPageHost":r.route==="/universo/relacoes"?"#graphSvg":null;
    if(focus){const target=page.locator(focus).first();if(await target.count()){await target.scrollIntoViewIfNeeded({timeout:8000});await page.waitForTimeout(500);}}
    const preview=await page.screenshot({type:"jpeg",quality:38,animations:"disabled"});
    if(focus)await page.evaluate(()=>window.scrollTo(0,0));
    const encoded=preview.toString("base64");
    for(let i=0;i<encoded.length;i+=2400)console.log("AUDIT_IMAGE_PART "+slug+" "+String(i/2400).padStart(4,"0")+" "+encoded.slice(i,i+2400));
    console.log("AUDIT_IMAGE_END "+slug+" "+encoded.length);
   }
   // Click the real navigation controls, not hidden/offscreen drawer items.
   report.safeChecks=[];
   if(mobile){
    await page.locator("#menuBtn").click({timeout:8000});
    await page.locator("#"+r.tab+" .sidebar.open").waitFor({state:"visible"});
    report.safeChecks.push("mobile drawer opened");
   }
   const hasAreas=await page.locator("html").evaluate(n=>n.classList.contains("area-navigation-ready"));
   if(hasAreas){
    const labels=await page.locator(".tabs-nav .area-nav-btn").evaluateAll(nodes=>nodes.map(n=>n.getAttribute("data-area")));
    if(labels.join(",")!=="campanha,cidade,atlas,universo")throw Error("Barra de áreas incompleta");
   }
   const contextReady=hasAreas&&await page.locator("#"+r.tab+" .mobile-area-group.context-active").count()===1;
   const subButton=hasAreas&&(mobile||contextReady)
     ?page.locator("#"+r.tab+' .mobile-area-link[data-destination-tab="'+r.tab+'"][data-destination-sub="'+r.sub+'"]')
     :page.locator("#"+r.tab+' .sidebar-item[data-sub="'+r.sub+'"]');
   await subButton.click({timeout:8000});
   await page.locator("#"+r.sub+".active").waitFor({state:"visible"});
   await page.waitForFunction(expected=>window.TerraOmegaApp?.router?.current()===expected,r.route,{timeout:8000});
   report.safeChecks.push("subpage click and route verified");
   if(mobile){await page.locator("#drawerOverlay").waitFor({state:"hidden",timeout:8000});report.safeChecks.push("mobile drawer closed");}
   report.ok=true;
  }catch(e){report.ok=false;report.error=String(e.message).slice(0,1200);try{await page.screenshot({path:out+"/"+slug+"-failure.jpg",type:"jpeg",quality:65,timeout:5000});}catch{}}
  report.elapsedMs=Date.now()-start;report.pageErrors=[...new Set(errors)];report.failedRequests=failed;
  reports.push(report);
  console.log("AUDIT_ROUTE "+JSON.stringify({route:r.route,ok:report.ok,ms:report.elapsedMs,controls:report.metrics?.controls.length,overflow:report.metrics?.overflow,broken:report.metrics?.brokenImages.length,resources:report.metrics?.resources,transferBytes:report.metrics?.resourceTransferBytes,encodedBytes:report.metrics?.resourceEncodedBytes,jluOfficialCount:report.jluOfficialCount,jluOfficialRead:report.jluOfficialRead,errors:report.pageErrors,failed:report.failedRequests,error:report.error}));
 }
}finally{
 await writeFile(out+"/report.json",JSON.stringify({base,device:mobile?"mobile":"desktop",reports},null,2));
 await browser.close();
}
console.log("AUDIT_SUMMARY "+JSON.stringify({routes:reports.length,failed:reports.filter(x=>!x.ok).length,withPageErrors:reports.filter(x=>x.pageErrors.length).length,withOverflow:reports.filter(x=>x.metrics?.overflow>4).length,controls:reports.reduce((sum,x)=>sum+(x.metrics?.controls.length||0),0)}));
if(reports.some(x=>!x.ok||x.pageErrors.length||x.metrics?.brokenImages.length||x.metrics?.overflow>4||x.failedRequests.length))process.exitCode=1;
