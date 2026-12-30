import {mockJluEditor} from "./jlu-editor-helper.mjs";
import { test, expect } from "@playwright/test";

function watchRuntimeErrors(page){
  const errors=[];
  page.on("pageerror",error=>errors.push(String(error && error.message || error)));
  return errors;
}

async function expectImageLoaded(locator){
  await expect(locator).toHaveCount(1);
  await expect.poll(async()=>{
    return locator.evaluate(img=>Boolean(img.complete && img.naturalWidth>0 && img.naturalHeight>0));
  },{timeout:8000}).toBe(true);
}

async function expectNoPageErrors(errors){
  expect(errors,"Erros JavaScript não tratados no navegador").toEqual([]);
}

test("boot público permanece leve e navegável",async({page},testInfo)=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await expect(page.locator(".masthead")).toBeVisible();
  await expect(page.locator("#adminPanelBtn")).toBeVisible();

  await expect.poll(async()=>page.evaluate(()=>Boolean(
    window.TerraOmegaApp &&
    window.TerraOmegaApp.router &&
    window.TerraOmegaApp.adminLoader
  ))).toBe(true);

  expect(await page.locator("script[data-admin-module]").count()).toBe(0);

  if(testInfo.project.name==="mobile-chromium"){
    const overflow=await page.evaluate(()=>({
      viewport:window.innerWidth,
      width:document.documentElement.scrollWidth
    }));
    expect(overflow.width).toBeLessThanOrEqual(overflow.viewport+4);
  }

  await expectNoPageErrors(errors);
});

test("PWA registra, expõe manifesto e mantém o núcleo público offline",async({page},testInfo)=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  const manifest=await page.evaluate(async()=>{
    const response=await fetch("./manifest.webmanifest");
    return response.json();
  });

  expect(manifest.name).toContain("Terra Omega");
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("./#/capa");
  expect(manifest.icons.some(icon=>String(icon.sizes||"").includes("192x192"))).toBe(true);
  expect(manifest.icons.some(icon=>String(icon.purpose||"").includes("maskable"))).toBe(true);

  await expect.poll(()=>page.evaluate(async()=>{
    if(!("serviceWorker" in navigator))return false;
    await navigator.serviceWorker.ready;
    return Boolean(navigator.serviceWorker.controller);
  }),{timeout:12000}).toBe(true);

  if(testInfo.project.name==="mobile-chromium"){
    const label=await page.locator("#commandPaletteBtn").evaluate(node=>
      getComputedStyle(node,"::after").content
    );
    expect(label).toContain("Central");
    await page.locator("#commandPaletteBtn").click();
    await expect(page.locator("#commandPalette")).toHaveClass(/show/);
    await page.locator("#commandPaletteClose").click();
  }

  await page.context().setOffline(true);
  try{
    await page.reload({waitUntil:"domcontentloaded"});
    await expect(page.locator(".masthead")).toBeVisible();
    await expect(page.locator("#pwaNetworkStatus")).toBeVisible();
    await page.evaluate(()=>{location.hash="#/universo/relacoes";});
    await expect(page.locator("#graphSvg")).toBeVisible();
    await expect(page.locator("#graphPerspective")).toHaveValue("nuclei");
    await page.locator("#graphNucleusMobileSelect").selectOption("all");
    await expect(page.locator("#graphCanvasTitle")).toHaveText("Mapa por núcleos");
    const offline=await page.evaluate(()=>window.TerraOmegaApp.graph.getAuthorizedData());
    expect(offline.nodes.length).toBeGreaterThan(38);
    expect(offline.nodes.every(n=>n.visibility==="public")).toBe(true);
    expect(offline.edges.every(e=>e.visibility==="public")).toBe(true);
    await page.locator("#graphExplorer > summary").click();
    await page.locator("#graphPathFrom").selectOption("oliver");
    await page.locator("#graphPathTo").selectOption("bruce");
    await page.locator("#graphPathFind").click();
    await expect(page.locator("#graphPathStatus")).toContainText("2 vínculo(s)");
  }finally{
    await page.context().setOffline(false);
  }

  await expectNoPageErrors(errors);
});

test("todas as rotas principais e deep links essenciais permanecem navegáveis",async({page})=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await expect.poll(async()=>page.evaluate(()=>Boolean(window.TerraOmegaApp&&window.TerraOmegaApp.router))).toBe(true);

  const routes=[
    ["/capa","#tab-home.active"],
    ["/cidade/visao-geral","#sub-visao.active"],
    ["/cidade/distritos","#sub-distritos.active"],
    ["/cidade/historia","#sub-historia.active"],
    ["/cidade/cultura","#sub-cultura.active"],
    ["/cidade/eventos","#sub-eventos.active"],
    ["/mapas/visao-geral","#sub-mapa-detalhado.active"],
    ["/mapas/transporte","#sub-mapa-transporte.active"],
    ["/mapas/nacional","#sub-mapa-nacional.active"],
    ["/mapas/criminalidade","#sub-mapa-criminal.active"],
    ["/transporte/internas","#sub-dist-internas.active"],
    ["/transporte/cidades","#sub-cidades-externas.active"],
    ["/transporte/sistema","#sub-sistema-transporte.active"],
    ["/universo/visao-geral","#sub-universo-visao.active"],
    ["/universo/personagens","#sub-tz-personagens.active"],
    ["/universo/linha-do-tempo","#sub-tz-timeline.active"],
    ["/universo/equipes","#sub-tz-equipes.active"],
    ["/universo/relacoes","#sub-tz-relacoes.active"],
    ["/universo/sessoes","#sub-tz-sessoes.active"]
  ];

  for(const [route,selector] of routes){
    await page.evaluate(r=>window.TerraOmegaApp.router.go(r),route);
    await expect(page.locator(selector)).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.router.current())).toBe(route);
  }

  // Deep-link a currently visible event instead of a mutable canonical ID.
  await page.evaluate(()=>window.TerraOmegaApp.router.go("/universo/linha-do-tempo"));
  const timelineEvent=page.locator("#timelineData [data-timeline-id]:visible").first();
  await expect(timelineEvent).toBeVisible();
  const timelineId=await timelineEvent.getAttribute("data-timeline-id");
  expect(timelineId).toBeTruthy();
  const deepLinks=[
    "/personagens/mgann-morzz",
    "/sessoes/2026-09-27-dupla-improvavel",
    "/equipes/liga-da-justica",
    "/cidades/gotham-city",
    "/distritos/o-dique",
    "/linha-do-tempo/"+encodeURIComponent(timelineId)
  ];

  for(const route of deepLinks){
    await page.evaluate(r=>window.TerraOmegaApp.router.go(r),route);
    await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.router.current())).toBe(route);
  }

  await expect(page.locator("#timelineData [data-timeline-id="+JSON.stringify(timelineId)+"]")).toBeVisible();
  await expectNoPageErrors(errors);
});

test("Busca Global 2.0 encontra entidades e navega por Ctrl+K",async({page})=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await expect.poll(()=>page.evaluate(()=>Boolean(window.TerraOmegaApp&&window.TerraOmegaApp.commandPalette))).toBe(true);

  await page.keyboard.press("Control+K");
  await expect(page.locator("#commandPalette")).toHaveClass(/show/);
  await page.locator("#commandPaletteInput").fill("Gotham");
  await expect(page.locator("#commandPaletteResults .command-palette-result").first()).toContainText("Gotham");

  const count=await page.locator("#commandPaletteResults .command-palette-result").count();
  expect(count).toBeGreaterThan(0);

  await page.locator("#commandPaletteResults .command-palette-result").first().click();
  await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.router.current())).toContain("/cidades/gotham-city");

  await expectNoPageErrors(errors);
});

test("DC Wiki oferece Card, Grafo e Card + Grafo ao editor",async({page})=>{
  const errors=watchRuntimeErrors(page);

  await page.route("https://dc.fandom.com/api.php*",async route=>{
    const url=new URL(route.request().url());
    const action=url.searchParams.get("action");

    if(action==="opensearch"){
      return route.fulfill({
        status:200,
        contentType:"application/json",
        body:JSON.stringify([
          "Zatanna",
          ["Zatanna Zatara (Prime Earth)"],
          ["Zatanna Zatara, arqueiro do universo DC."],
          ["https://dc.fandom.com/wiki/Zatanna_Zatara_(Prime_Earth)"]
        ])
      });
    }

    if(action==="query"){
      return route.fulfill({
        status:200,
        contentType:"application/json",
        body:JSON.stringify({
          query:{
            pages:[{
              pageid:101,
              title:"Zatanna Zatara (Prime Earth)",
              thumbnail:{source:"https://static.wikia.nocookie.net/test/zatanna-thumb.jpg"},
              original:{source:"https://static.wikia.nocookie.net/test/zatanna-full.jpg"}
            }]
          }
        })
      });
    }

    if(action==="parse"){
      return route.fulfill({
        status:200,
        contentType:"application/json",
        body:JSON.stringify({parse:{title:"Zatanna Zatara (Prime Earth)",text:{"*":"<p>Zatanna Zatara</p>"}}})
      });
    }

    return route.fulfill({status:200,contentType:"application/json",body:"{}"});
  });

  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});

  await page.evaluate(async()=>{
    const app=window.TerraOmegaApp;
    app.backend.isConfigured=()=>true;
    app.backend.isAuthenticated=()=>true;
    app.backend.health=async()=>({
      ok:true,
      relations_graph_v3:true,
      graph_nuclei_v1:true,
      relations_entity_editor:true,
      media_library_v1:true,
      graph_independent_media:true,
      portrait_framing:true,
      visibility_system:"public-spoiler-master",
      secure_master_sections:true,
      secure_master_relations:true
    });
    await app.adminLoader.load();
    document.dispatchEvent(new CustomEvent("terra-omega:auth-changed",{detail:{authenticated:true}}));
  });

  await page.locator("#searchInput").fill("Zatanna");
  await page.locator('.search-tab[data-mode="fandom"]').click();
  await expect(page.locator("#searchPanel")).toHaveClass(/show/);

  const result=page.locator("#searchResults .search-result-item").first();
  await expect(result).toContainText("Zatanna Zatara");
  await expect(result.locator("[data-dc-import-title]")).toBeVisible();

  await result.locator("[data-dc-import-title]").click();
  await expect(page.locator("#dcImportPanel")).toHaveClass(/show/);
  await expect(page.locator("#dcImportName")).toHaveText("Zatanna Zatara");
  await expect(page.locator("#dcImportCardBtn")).toBeVisible();
  await expect(page.locator("#dcImportGraphBtn")).toBeVisible();
  await expect(page.locator("#dcImportBothBtn")).toBeVisible();

  await page.locator("#dcImportCardBtn").click();
  await expect(page.locator("#characterEditorPanel")).toHaveClass(/show/);
  await expect(page.locator("#characterEditorName")).toHaveValue("Zatanna Zatara");
  await expect(page.locator("#characterEditorTitle")).toContainText("Importar personagem da DC");
  await expect(page.locator(".character-editor-jumpnav")).toBeVisible();
  await expect(page.locator('[data-character-editor-jump="characterEditorPortraitSection"]')).toBeDisabled();
  await expect(page.locator('[data-character-editor-jump="characterEditorOrganizationSection"]')).toBeEnabled();
  await page.locator('[data-character-editor-jump="characterEditorOrganizationSection"]').click();
  await expect(page.locator("#characterEditorOrganizationSection")).toBeVisible();
  await expect(page.locator("#characterEditorBasicSection")).toBeHidden();
  await page.locator("#characterEditorTabBasic").click();
  await page.locator("#characterEditorCardCodename").fill("Teste de codinome");
  await expect(page.locator("#characterEditorPreviewCodename")).toHaveText("Teste de codinome");
  await expect(page.locator("#characterEditorDraftStatus")).toContainText("não salvas");
  await page.locator("#characterEditorTabSheet").click();
  const sections=page.locator("#characterEditorSections [data-character-section]");
  const count=await sections.count();
  await sections.first().locator('[data-ew-section-action="toggle"]').click();
  await expect(sections.first().locator(".character-section-content")).toBeHidden();
  await sections.first().locator('[data-ew-section-action="duplicate"]').click();
  await expect(sections).toHaveCount(count+1);
  await sections.nth(1).locator(".character-section-remove").click();
  await expect(sections).toHaveCount(count);
  await page.locator("#characterEditorTabBasic").click();
  await expect(page.locator("#characterEditorCardCodename")).toHaveValue("Teste de codinome");
  await page.locator("#characterEditorCancel").click();
  await expect(page.locator("#characterEditorPanel")).toHaveClass(/show/);
  await page.getByRole("button",{name:"Descartar e continuar",exact:true}).click();
  await expect(page.locator("#characterEditorPanel")).not.toHaveClass(/show/);

  await page.evaluate(()=>window.TerraOmegaApp.search.openImport("Zatanna Zatara (Prime Earth)"));
  await expect(page.locator("#dcImportPanel")).toHaveClass(/show/);
  await page.locator("#dcImportGraphBtn").click();

  await expect(page.locator("#graphEditorModal")).toHaveClass(/show/);
  await expect(page.locator("#graphEditorModal")).toHaveClass(/graph-editor-layout-mode/);
  await expect(page.locator("#graphLayoutSvg .ge-layout-node-label").filter({hasText:"Zatanna Zatara"})).toHaveCount(1);

  await page.evaluate(()=>window.TerraOmegaApp.graph.closeEditor());

  await page.evaluate(async()=>{
    const app=window.TerraOmegaApp;
    window.__dcImportRequests=[];
    app.backend.request=async(path,options)=>{
      window.__dcImportRequests.push({path,body:options&&options.body});
      if(path==="/api/character") return {ok:true,sha:"char-sha",status_url:""};
      if(path==="/api/media") return {ok:true,sha:"media-sha",media:{},status_url:""};
      throw new Error("Unexpected request: "+path);
    };
    app.runtimeData.refresh=async()=>({ok:true});
    if(app.privateContent) app.privateContent.reload=async()=>({});
    if(app.characters){
      app.characters.refresh=()=>{};
      app.characters.open=()=>{};
    }
    await app.search.openImport("Zatanna Zatara (Prime Earth)");
  });
  await expect(page.locator("#dcImportPanel")).toHaveClass(/show/);
  await page.locator("#dcImportBothBtn").click();
  await expect(page.locator("#characterEditorPanel")).toHaveClass(/show/);
  await page.locator("#characterEditorSave").click();

  await expect(page.locator("#graphEditorModal")).toHaveClass(/show/);
  await expect(page.locator("#graphLayoutSvg .ge-layout-node-label").filter({hasText:"Zatanna Zatara"})).toHaveCount(1);

  const importRequests=await page.evaluate(()=>window.__dcImportRequests);
  expect(importRequests.some(row=>row.path==="/api/character")).toBe(true);
  const mediaRequest=importRequests.find(row=>row.path==="/api/media");
  expect(mediaRequest).toBeTruthy();
  expect(mediaRequest.body.action).toBe("configure-source");
  expect(mediaRequest.body.provider).toBe("dc-fandom");
  expect(mediaRequest.body.wikiTitle).toBe("Zatanna Zatara (Prime Earth)");

  await page.evaluate(()=>window.TerraOmegaApp.graph.closeEditor());
  await expectNoPageErrors(errors);
});

test("Relações renderiza Armek com mídia independente e painel de inspeção",async({page})=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  const graph=page.locator("#graphSvg");
  await expect(graph).toBeVisible();

  await page.locator("#graphPerspective").selectOption("published");
  const armek=graph.locator('[data-node-id="armek"]');
  await expect(armek).toBeVisible();

  const portrait=armek.locator(".graph-node-portrait-frame img");
  await expectImageLoaded(portrait);

  await page.locator("#graphFitBtn").click();
  await armek.click();
  const inspector=page.locator("#graphInspector");
  await expect(inspector).toContainText("ARMEK");
  const inspectorImage=inspector.locator(".graph-inspector-independent img");
  await expectImageLoaded(inspectorImage);

  await expect(page.locator("#graphZoomRange")).toBeVisible();
  await expectNoPageErrors(errors);
});

test("editor conecta duas entidades diretamente pelo mapa",async({page})=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});

  const pair=await page.evaluate(async()=>{
    await window.TerraOmegaApp.adminLoader.load();
    const app=window.TerraOmegaApp;
    app.backend.isConfigured=()=>true;
    app.backend.isAuthenticated=()=>true;
    app.backend.health=async()=>({
      ok:true,
      relations_graph_v3:true,
      graph_nuclei_v1:true,
      relations_entity_editor:true,
      media_library_v1:true,
      graph_independent_media:true,
      visibility_system:"public-spoiler-master",
      secure_master_relations:true
    });
    window.__quickRelationRequests=[];
    app.backend.request=async(path,options)=>{
      window.__quickRelationRequests.push({path,body:options&&options.body});
      if(path==="/api/graph"){
        return {
          ok:true,
          sha:"quick-relation-test",
          graph:options.body.graph,
          publicGraph:options.body.graph,
          status_url:""
        };
      }
      throw new Error("Unexpected request "+path);
    };
    if(app.runtimeData) app.runtimeData.refresh=async()=>({ok:true});
    if(app.privateContent) app.privateContent.reload=async()=>null;
    document.dispatchEvent(new CustomEvent("terra-omega:auth-changed",{detail:{authenticated:true}}));

    app.graph.setPerspective("published");
    const data=app.graph.getData();
    const nodes=data.nodes.filter(n=>n.visibility==="public").slice(0,40);
    const quadrant=node=>data.quadrants.find(q=>
      node.x>=q.x&&node.x<=q.x+q.w&&node.y>=q.y&&node.y<=q.y+q.h
    )?.id || "";
    let fallback=null;
    for(let i=0;i<nodes.length;i++){
      for(let j=i+1;j<nodes.length;j++){
        const linked=data.edges.some(e=>
          (e.from===nodes[i].id&&e.to===nodes[j].id) ||
          (e.from===nodes[j].id&&e.to===nodes[i].id)
        );
        if(linked) continue;
        const pair={from:nodes[i].id,to:nodes[j].id,cross:!!(quadrant(nodes[i])&&quadrant(nodes[j])&&quadrant(nodes[i])!==quadrant(nodes[j]))};
        if(pair.cross) return pair;
        if(!fallback) fallback=pair;
      }
    }
    if(fallback) return fallback;
    throw new Error("Nenhum par desconectado disponível para teste.");
  });

  const from=page.locator('#graphSvg [data-node-id="'+pair.from+'"]');
  await from.click();
  await expect(page.locator("#graphInspectorConnect")).toBeVisible();
  await page.locator("#graphInspectorConnect").click();

  await expect(page.locator("#graphConnectBar")).toBeVisible();
  await expect(page.locator("#graphConnectPreview")).toHaveCount(1);

  const to=page.locator('#graphSvg [data-node-id="'+pair.to+'"]');
  await to.click();
  await expect(page.locator("#graphQuickRelationModal")).toHaveClass(/show/);
  await expect(page.locator("#graphQuickFromLabel")).not.toHaveText("—");
  await expect(page.locator("#graphQuickToLabel")).not.toHaveText("Escolha o destino");

  await page.locator("#graphQuickType").selectOption("other");
  await page.locator("#graphQuickLabel").fill("Teste UX");
  await page.locator("#graphQuickSave").click();

  await expect(page.locator("#graphQuickRelationModal")).not.toHaveClass(/show/);
  const requests=await page.evaluate(()=>window.__quickRelationRequests);
  const graphRequest=requests.find(row=>row.path==="/api/graph");
  expect(graphRequest).toBeTruthy();
  const created=graphRequest.body.graph.edges.find(edge=>edge.label==="Teste UX");
  expect(created).toBeTruthy();
  if(pair.cross){
    await expect(page.locator('#graphSvg [data-edge-id="'+created.id+'"]')).toHaveClass(/cross-nucleus/);
  }
  await expect(page.locator("#graphInspector")).toContainText("Teste UX");

  await expectNoPageErrors(errors);
});

test("grafo oferece foco, tela cheia, ajuste e pan zoom expansível",async({page},testInfo)=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});

  const graph=page.locator("#graphSvg");
  await expect(graph).toBeVisible();

  const focusId=await page.evaluate(()=>{
    window.TerraOmegaApp.graph.setPerspective("published");
    const data=window.TerraOmegaApp.graph.getData();
    const visible=data.nodes.filter(n=>n.visibility==="public");
    return visible.find(node=>{
      const connected=new Set([node.id]);
      data.edges.forEach(edge=>{
        if(edge.from===node.id) connected.add(edge.to);
        if(edge.to===node.id) connected.add(edge.from);
      });
      return visible.some(other=>!connected.has(other.id));
    })?.id || visible[0]?.id;
  });
  expect(focusId).toBeTruthy();

  await graph.locator('[data-node-id="'+focusId+'"]').click();
  await expect(graph.locator(".graph-node-v2.focus-primary")).toHaveCount(1);
  await expect.poll(()=>graph.locator(".graph-node-v2.focus-muted").count()).toBeGreaterThan(0);
  await expect(page.locator("#graphFocusBtn")).toContainText("Rede completa");

  await page.locator("#graphFocusBtn").click();
  await expect(graph.locator(".graph-node-v2.focus-muted")).toHaveCount(0);
  await expect(page.locator("#graphFocusBtn")).toContainText("Foco");

  await page.locator("#graphZoomRange").evaluate(el=>{
    el.value="180";
    el.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.graph.getViewport().scale)).toBe(1.8);

  await page.locator("#graphFitBtn").click();
  await expect.poll(()=>page.evaluate(()=>window.TerraOmegaApp.graph.getViewport().scale)).toBe(1);

  if(testInfo.project.name.includes("mobile")){
    await expect(page.locator(".graph-wrap-v2")).not.toHaveClass(/mobile-scroll-region/);
    const normalHead=await page.locator(".graph-canvas-head").boundingBox();
    expect(normalHead).not.toBeNull();
    expect(normalHead.height).toBeLessThan(240);
  }

  await page.locator("#graphFullscreenBtn").click();
  await expect(page.locator("#graphRelationsLayout")).toHaveClass(/graph-fullscreen/);
  await expect(page.locator("#graphFullscreenBtn")).toHaveAttribute("aria-pressed","true");

  if(testInfo.project.name.includes("mobile")){
    await expect(page.locator("#graphRelationsLayout")).toHaveClass(/graph-inspector-collapsed/);
    const fullHead=await page.locator(".graph-canvas-head").boundingBox();
    expect(fullHead).not.toBeNull();
    expect(fullHead.height).toBeLessThan(190);
    await page.locator("#graphInspectorToggleBtn").click();
    await expect(page.locator("#graphRelationsLayout")).not.toHaveClass(/graph-inspector-collapsed/);
    await page.locator("#graphInspectorToggleBtn").click();
    await expect(page.locator("#graphRelationsLayout")).toHaveClass(/graph-inspector-collapsed/);
  }else{
    await page.locator("#graphInspectorToggleBtn").click();
    await expect(page.locator("#graphRelationsLayout")).toHaveClass(/graph-inspector-collapsed/);
  }

  await page.locator("#graphZoomRange").evaluate(el=>{
    el.value="150";
    el.dispatchEvent(new Event("input",{bubbles:true}));
  });
  const centerBefore=await page.evaluate(()=>window.TerraOmegaApp.graph.getViewport().center);

  await page.evaluate(()=>{
    const svg=document.getElementById("graphSvg");
    const target=svg.querySelector(".graph-grid-bg");
    const rect=svg.getBoundingClientRect();
    const sx=rect.left+rect.width*.5;
    const sy=rect.top+rect.height*.5;
    const fire=(type,x,y,buttons)=>target.dispatchEvent(new PointerEvent(type,{
      bubbles:true,cancelable:true,pointerId:88,pointerType:"touch",isPrimary:true,
      clientX:x,clientY:y,buttons
    }));
    fire("pointerdown",sx,sy,1);
    fire("pointermove",sx+90,sy+55,1);
    fire("pointerup",sx+90,sy+55,0);
  });

  const centerAfter=await page.evaluate(()=>window.TerraOmegaApp.graph.getViewport().center);
  expect(Math.abs(centerAfter.x-centerBefore.x)+Math.abs(centerAfter.y-centerBefore.y)).toBeGreaterThan(5);

  await page.locator("#graphFullscreenBtn").click();
  await expect(page.locator("#graphRelationsLayout")).not.toHaveClass(/graph-fullscreen/);

  await expectNoPageErrors(errors);
});

test("visitante pode mover nós localmente e restaurar o layout publicado",async({page},testInfo)=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});

  const graph=page.locator("#graphSvg");
  await expect(graph).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!!window.TerraOmegaApp?.graph&&!window.TerraOmegaApp?.runtimeData?.isLoading())).toBe(true);
  await page.locator("#graphPerspective").selectOption("published");
  const node=graph.locator('[data-node-id="oliver"]');
  await expect(node).toBeVisible();
  await expect(node.locator(".graph-node-drag-hit")).toHaveCSS("touch-action","none");

  const canonicalBefore=await page.evaluate(()=>{
    const n=window.TerraOmegaApp.graph.getData().nodes.find(row=>row.id==="oliver");
    return {x:n.x,y:n.y};
  });
  expect(await page.evaluate(()=>window.TerraOmegaApp.graph.getViewPositions())).toEqual({});

  await graph.scrollIntoViewIfNeeded();
  await expect(node).toBeVisible();

  if(testInfo.project.name.includes("mobile")){
    await page.evaluate(()=>{
      const svg=document.getElementById("graphSvg");
      const target=svg.querySelector('[data-node-id="oliver"]');
      const hit=target.querySelector(".graph-node-drag-hit");
      const p=svg.createSVGPoint();
      p.x=Number(hit.getAttribute("cx"));
      p.y=Number(hit.getAttribute("cy"));
      const client=p.matrixTransform(svg.getScreenCTM());
      const sx=client.x,sy=client.y;
      const fire=(type,x,y,buttons)=>target.dispatchEvent(new PointerEvent(type,{
        bubbles:true,cancelable:true,pointerId:41,pointerType:"touch",isPrimary:true,
        clientX:x,clientY:y,buttons
      }));
      fire("pointerdown",sx,sy,1);
      fire("pointermove",sx+35,sy+20,1);
      fire("pointermove",sx+70,sy+42,1);
      fire("pointerup",sx+70,sy+42,0);
    });
  }else{
    let box;
    await expect.poll(async()=>{box=await node.locator(".graph-node-drag-hit").boundingBox();return !!box&&box.width>0;}).toBe(true);
    const sx=box.x+box.width/2;
    const sy=box.y+box.height/2;
    await page.mouse.move(sx,sy);
    await page.mouse.down();
    await page.mouse.move(sx+70,sy+42,{steps:6});
    await page.mouse.up();
  }

  await expect.poll(()=>page.evaluate(()=>Object.keys(window.TerraOmegaApp.graph.getViewPositions()).length)).toBe(1);
  const moved=await page.evaluate(()=>window.TerraOmegaApp.graph.getViewPositions().oliver);
  expect(Math.abs(moved.x-canonicalBefore.x)+Math.abs(moved.y-canonicalBefore.y)).toBeGreaterThan(20);

  const canonicalAfterMove=await page.evaluate(()=>{
    const n=window.TerraOmegaApp.graph.getData().nodes.find(row=>row.id==="oliver");
    return {x:n.x,y:n.y};
  });
  expect(canonicalAfterMove).toEqual(canonicalBefore);

  const reset=page.locator("#graphViewResetBtn");
  await expect(reset).toBeEnabled();
  await reset.click();
  await expect.poll(()=>page.evaluate(()=>Object.keys(window.TerraOmegaApp.graph.getViewPositions()).length)).toBe(0);
  await expect(reset).toBeDisabled();

  await expectNoPageErrors(errors);
});

test("editor visual do grafo auto-organiza e permite arrastar, adicionar e remover",async({page},testInfo)=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});

  await page.evaluate(async()=>{
    await window.TerraOmegaApp.adminLoader.load();
    window.TerraOmegaApp.backend.isConfigured=()=>true;
    window.TerraOmegaApp.backend.isAuthenticated=()=>true;
    window.TerraOmegaApp.backend.health=async()=>({
      ok:true,
      relations_graph_v3:true,
      graph_nuclei_v1:true,
      relations_entity_editor:true,
      media_library_v1:true,
      graph_independent_media:true,
      visibility_system:"public-spoiler-master",
      secure_master_relations:true
    });
    document.dispatchEvent(new CustomEvent("terra-omega:auth-changed",{detail:{authenticated:true}}));
    await window.TerraOmegaApp.graph.openLayout();
  });

  await expect(page.locator("#graphEditorModal")).toHaveClass(/show/);
  await expect(page.locator("#graphEditorModal")).toHaveClass(/graph-editor-layout-mode/);
  const layout=page.locator("#graphLayoutSvg");
  await expect(layout).toBeVisible();
  await expect.poll(()=>layout.locator("[data-layout-node-id]").count()).toBeGreaterThan(10);
  await expect(layout.locator(".ge-layout-hit").first()).toHaveCSS("touch-action","none");

  await page.locator("#graphAutoArrangeBtn").click();
  const arranged=await page.evaluate(()=>{
    const graph=window.TerraOmegaApp.graph.getData();
    const registered=graph.nuclei.filter(n=>graph.nodes.some(node=>(node.nuclei||[]).includes(n.id)));
    const groupIds=registered.map(n=>n.id);
    if(graph.nodes.some(node=>!(node.nuclei||[]).some(id=>groupIds.includes(id))))groupIds.push("__other");
    if(!groupIds.length)groupIds.push("__all");
    const zones=Array.from(document.querySelectorAll("#graphLayoutSvg .ge-layout-zone rect")).map((rect,i)=>({id:groupIds[i],x:Number(rect.getAttribute("x")),y:Number(rect.getAttribute("y")),w:Number(rect.getAttribute("width")),h:Number(rect.getAttribute("height"))}));
    const positions=graph.nodes.map(node=>{
      const n=document.querySelector('#graphLayoutSvg [data-layout-node-id="'+CSS.escape(node.id)+'"]');
      const m=String(n?.getAttribute("transform")||"").match(/translate\(([-\d.]+)\s+([-\d.]+)\)/);
      const expected=(node.nuclei||[]).find(id=>groupIds.includes(id))|| (groupIds.includes("__other")?"__other":"__all");
      const zone=zones.find(z=>z.id===expected);
      const x=Number(m?.[1]),y=Number(m?.[2]);
      return {id:node.id,expected,inside:!!(m&&zone&&x>=zone.x&&x<=zone.x+zone.w&&y>=zone.y&&y<=zone.y+zone.h)};
    });
    return {zones:zones.length,groups:groupIds.length,positions};
  });
  expect(arranged.zones).toBe(arranged.groups);
  expect(arranged.positions.length).toBeGreaterThan(10);
  expect(arranged.positions.filter(p=>!p.inside),"Cada entidade deve ficar dentro de seu núcleo atual").toEqual([]);

  const movable=layout.locator('[data-layout-node-id="oliver"]');
  const before=await movable.getAttribute("transform");
  const hit=movable.locator(".ge-layout-hit");
  // Center the actual SVG hit circle in the scrollable canvas. Playwright's
  // generic scrollIntoViewIfNeeded can leave it underneath a sticky header.
  await hit.evaluate(circle=>circle.scrollIntoView({block:"center",inline:"center",behavior:"instant"}));
  const readPointer=()=>hit.evaluate(circle=>{
    const p=circle.ownerSVGElement.createSVGPoint();
    p.x=Number(circle.getAttribute("cx"));p.y=Number(circle.getAttribute("cy"));
    const client=p.matrixTransform(circle.getScreenCTM());
    const target=document.elementFromPoint(client.x,client.y);
    const canvas=circle.closest(".ge-layout-canvas").getBoundingClientRect();
    return {sx:client.x,sy:client.y,
      inside:!!target?.closest("#graphLayoutSvg"),
      node:target?.closest("[data-layout-node-id]")?.getAttribute("data-layout-node-id")||null,
      target:target?.tagName||null,id:target?.id||null,cls:target?.getAttribute("class")||null,
      viewport:[innerWidth,innerHeight],canvas:[canvas.x,canvas.y,canvas.width,canvas.height]};
  });
  let pointer=await readPointer();
  if(!testInfo.project.name.includes("mobile")){
    // Recompute coordinates on every attempt: font/layout/scroll adjustments
    // may move the SVG after auto-arrange. Do not force a click through overlays.
    await expect.poll(async()=>{
      pointer=await readPointer();
      return pointer.inside ? "ready" : JSON.stringify(pointer);
    },{message:"O centro do nó precisa estar visível e receber eventos reais"}).toBe("ready");
  }
  const {sx,sy}=pointer;
  if(testInfo.project.name.includes("mobile")){
    await page.evaluate(({sx,sy})=>{
      const target=document.querySelector('#graphLayoutSvg [data-layout-node-id="oliver"]');
      const fire=(type,x,y,buttons)=>target.dispatchEvent(new PointerEvent(type,{
        bubbles:true,cancelable:true,pointerId:52,pointerType:"touch",isPrimary:true,
        clientX:x,clientY:y,buttons
      }));
      fire("pointerdown",sx,sy,1);
      fire("pointermove",sx+28,sy+18,1);
      fire("pointermove",sx+55,sy+35,1);
      fire("pointerup",sx+55,sy+35,0);
    },{sx,sy});
  }else{
    await page.mouse.move(sx,sy);
    await page.mouse.down();
    await expect(movable,"Oliver deve ser selecionado no pointerdown").toHaveClass(/selected/);
    await page.mouse.move(sx+55,sy+35,{steps:5});
    await page.mouse.up();
  }
  await expect(movable,"O nó de Oliver deve ser selecionado pelo ponteiro real, mesmo com áreas de hit sobrepostas").toHaveClass(/selected/);
  await expect.poll(()=>movable.getAttribute("transform"),{message:"O arraste deve deslocar o nó de Oliver"}).not.toBe(before);

  await expect(page.locator("#geLayoutConnectSelected")).toBeEnabled();
  await page.locator("#geLayoutConnectSelected").click();
  await expect(page.locator("#graphQuickRelationModal")).toHaveClass(/show/);
  await expect(page.locator("#graphQuickPickBtn")).toBeVisible();
  await page.locator("#graphQuickCancel").click();
  await expect(page.locator("#graphQuickRelationModal")).not.toHaveClass(/show/);

  const countBefore=await layout.locator("[data-layout-node-id]").count();
  await page.locator("#graphEditorAdd").click();
  await expect(layout.locator("[data-layout-node-id]")).toHaveCount(countBefore+1);
  await page.locator("#geLayoutDeleteSelected").click();
  await expect(page.locator("#confirmModal")).toHaveClass(/show/);
  await page.locator("#confirmOk").click();
  await expect(layout.locator("[data-layout-node-id]")).toHaveCount(countBefore);

  await page.evaluate(()=>window.TerraOmegaApp.graph.closeEditor());
  await expectNoPageErrors(errors);
});

test("ficha pública abre sem quebrar o layout",async({page})=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/universo/personagens",{waitUntil:"domcontentloaded"});
  const cards=page.locator("#sub-tz-personagens .card-grid .card");
  await expect.poll(()=>cards.count()).toBeGreaterThan(0);

  const mgann=cards.filter({hasText:"M'gann"}).first();
  await expect(mgann).toBeVisible();
  await mgann.click();

  await expect(page.locator("#fichaModal")).toHaveClass(/show/);
  await expect(page.locator("#fichaHeader h2")).toContainText("M'gann");
  await expect(page.locator("#fichaBody .ficha-section").first()).toBeVisible();
  await expect(page.locator("#fichaGraphBtn")).toBeVisible();

  await expectNoPageErrors(errors);
});

test("Administração é carregada somente quando solicitada",async({page})=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  expect(await page.locator("script[data-admin-module]").count()).toBe(0);

  await page.locator("#adminPanelBtn").click();

  await expect(page.locator('script[data-admin-module="js/admin-panel.js"]')).toHaveCount(1);
  await expect(page.locator("#adminPanel")).toHaveClass(/show/);
  await expect(page.locator("#adminLoggedOut")).toBeVisible();

  const loaded=await page.evaluate(()=>Boolean(
    window.TerraOmegaApp &&
    window.TerraOmegaApp.adminLoader &&
    window.TerraOmegaApp.adminLoader.isLoaded()
  ));
  expect(loaded).toBe(false);
  await expect(page.locator("script[data-admin-module]")).toHaveCount(1);
  await page.evaluate(()=>window.TerraOmegaApp.adminLoader.load());
  expect(await page.evaluate(()=>window.TerraOmegaApp.adminLoader.isLoaded())).toBe(true);
  await expect(page.locator('script[data-admin-module="js/admin-panel.js"]')).toHaveCount(1);

  await expectNoPageErrors(errors);
});


test("Administração avançada renderiza Taxonomias, Lote e Conteúdo Mestre",async({page})=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});

  await page.evaluate(async()=>{
    await window.TerraOmegaApp.adminLoader.load();
    if(!document.querySelector("#timelineData [data-edit-id]"))throw Error("Campos editáveis da cronologia ausentes antes da baseline");
    if(Object.keys(window.TerraOmegaApp.editor.getPendingChanges()).length)throw Error("Falsas alterações pendentes ao inicializar editor");

    const sampleMaster={
      version:1,
      notes:[{id:"note-1",title:"Preparação",body:"Revisar os contatos de Vanguard Bay antes da próxima sessão.",tags:["sessão"],updatedAt:"2026-10-01T21:00:00.000Z"}],
      revelations:[{id:"rev-1",title:"Contato oculto",body:"A identidade do contato ainda não foi revelada.",trigger:"Quando o grupo chegar ao centro cívico",status:"planned",characters:[],updatedAt:"2026-10-01T21:00:00.000Z"}],
      goals:[{id:"goal-1",title:"Encontrar o telepata",owner:"Grupo",body:"Avançar a investigação sem revelar a origem da missão.",status:"active",characters:["Tristan Queen","Riot"],updatedAt:"2026-10-01T21:00:00.000Z"}],
      clues:[{id:"clue-1",title:"Celular hackeado",body:"O aparelho ainda contém uma pista útil.",truth:"true",status:"hidden",characters:["Tristan Queen"],locations:["Downtown"],updatedAt:"2026-10-01T21:00:00.000Z"}],
      npcStates:[{id:"npc-1",name:"Senhorita C",state:"Aguardando novo contato",location:"Downtown",intention:"Testar a dupla",status:"active",notes:"Não revelar a identidade ainda.",updatedAt:"2026-10-01T21:00:00.000Z"}],
      timelineEvents:[]
    };

    window.TerraOmegaApp.backend.isConfigured=()=>true;
    window.TerraOmegaApp.backend.isAuthenticated=()=>true;
    window.TerraOmegaApp.backend.health=async()=>({
      ok:true,
      taxonomy_manager_v2:true,
      bulk_editor_v1:true,
            command_palette_v2:true,
            backup_export_v2:true,

    });
    window.TerraOmegaApp.backend.request=async(path)=>{
      if(String(path).startsWith("/api/master")){
        return {content:{characters:{},master:sampleMaster,graph:{nodes:[],edges:[]}}};
      }
      if(String(path).startsWith("/api/publish")){
        return {ok:true,history:[],head:"",production_sha:""};
      }
      return {ok:true};
    };

    document.dispatchEvent(new CustomEvent("terra-omega:auth-changed",{detail:{authenticated:true}}));
  });

  await page.evaluate(()=>window.TerraOmegaApp.adminPanel.open());
  await expect(page.locator("#adminLoggedIn")).toBeVisible();
  await expect(page.locator(".admin-quick-actions")).toHaveCount(0);
  await expect(page.locator("#adminPanel [data-admin-module]")).toHaveCount(14);
  await expect(page.locator("#adminPanel [data-admin-action=checkpoint]")).toHaveCount(1);
  await expect(page.locator("#adminCheckpointDirect")).toBeVisible();
  await expect(page.locator("#adminCheckpointDirect")).toBeDisabled();
  await expect(page.locator("#adminSmartPublishTitle")).toBeVisible();
  await expect(page.locator("#adminSmartPublishState")).toHaveText("Não confirmado");
  await page.evaluate(async()=>{
    const app=window.TerraOmegaApp;
    const head="a".repeat(40),production="b".repeat(40);
    app.runtimeData.getSha=()=>head;
    const health=app.backend.health;
    app.backend.health=async()=>({...await health(),deployment_strategy:"github-actions-deploy-hook"});
    const request=app.backend.request;
    window.__checkpointPosts=[];
    app.backend.request=async(path,...args)=>{
      if(String(path)==="/api/publish"&&args[0]?.method==="POST"){
        window.__checkpointPosts.push(args[0].body);
        return {sha:head,reuse_reason:"already-live"};
      }
      return String(path).startsWith("/api/publish")
        ?{ok:true,history:[],head_sha:head,production_sha:production,sync:{state:"development",ahead_by:1},publication_scope:"dynamic"}
        :request(path,...args);
    };
    await app.adminPanel.loadDashboard();
  });
  await expect(page.locator("#adminSmartPublishState")).toHaveText("Ativo");
  await expect(page.locator("#adminEditorialCard strong")).toHaveText("Revisão carregada");
  await expect(page.locator("#adminSmartScopeCard strong")).toHaveText("Dados dinâmicos salvos");
  await expect(page.locator("#adminCheckpointDirect")).toBeEnabled();
  await page.locator("#adminCheckpointDirect").click();
  await expect.poll(()=>page.evaluate(()=>window.__checkpointPosts.length)).toBe(1);
  expect(await page.evaluate(()=>window.__checkpointPosts[0])).toMatchObject({action:"deploy-checkpoint",expected_head:"a".repeat(40)});
  await expect(page.locator("#historyManagerPanel")).not.toHaveClass(/show/);
  await expect(page.locator("#adminDashboardRefresh")).toBeEnabled();
  await page.evaluate(async()=>{
    const app=window.TerraOmegaApp,request=app.backend.request;
    app.backend.request=async(path,...args)=>String(path).startsWith("/api/publish")
      ?{ok:true,history:[],head_sha:"a".repeat(40),production_sha:"a".repeat(40),sync:{state:"synced",ahead_by:0},publication_scope:"synced"}
      :request(path,...args);
    await app.adminPanel.loadDashboard();
  });
  await expect(page.locator("#adminSmartScopeCard strong")).toHaveText("Sem alterações pendentes");
  await expect(page.locator("#adminCheckpointDirect")).toBeDisabled();

  await expect(page.locator("#adminPanel [data-admin-action=publish]")).toBeHidden();
  await expect.poll(()=>page.evaluate(()=>Object.keys(window.TerraOmegaApp.editor.getPendingChanges()).length)).toBe(0);
  // A genuine text edit must still be detected and reveal the publish action.
  await page.evaluate(()=>{
    const field=document.querySelector("#timelineData [data-edit-id]");
    const original=field.innerHTML;
    field.textContent="Alteração de teste";
    window.TerraOmegaApp.editor.refreshPending();
    if(window.TerraOmegaApp.editor.getPendingChanges()[field.dataset.editId]===undefined)throw Error("Edição real não detectada");
    field.innerHTML=original;
    window.TerraOmegaApp.editor.refreshPending();
  });
  await expect(page.locator("#adminPanel [data-admin-action=publish]")).toBeHidden();
  await expect(page.locator("#adminPanel details[data-admin-module]")).toHaveCount(0);
  await expect(page.locator('#adminPanel [data-admin-action="characters"]')).toBeVisible();
  await expect(page.locator('#adminPanel [data-admin-module="history"]')).toBeVisible();
  await expect(page.locator('#adminPanel [data-admin-action="static-vault-migrate"]')).toHaveCount(0);
  await page.evaluate(()=>window.TerraOmegaApp.adminPanel.close());

  await page.evaluate(()=>window.TerraOmegaApp.taxonomyManager.open());
  await expect(page.locator("#taxonomyManagerPanel")).toHaveClass(/show/);
  await expect(page.locator("#taxonomyManagerTabs .taxonomy-kind-tab")).toHaveCount(4);
  await expect(page.locator("#taxonomyManagerList .taxonomy-manager-row").first()).toBeVisible();
  await page.evaluate(()=>window.TerraOmegaApp.taxonomyManager.close());

  await page.evaluate(async()=>window.TerraOmegaApp.bulkEditor.open());
  await expect(page.locator("#bulkEditorPanel")).toHaveClass(/show/);
  await expect.poll(()=>page.locator("#bulkEditorCharacters .bulk-character-row").count()).toBeGreaterThan(0);
  await expect(page.locator("#bulkEditorApply")).toBeVisible();
  await page.evaluate(()=>window.TerraOmegaApp.bulkEditor.close());

  await page.evaluate(async()=>window.TerraOmegaApp.masterWorkspace.open("goals"));
  await expect(page.locator("#masterWorkspacePanel")).toHaveClass(/show/);
  await expect(page.locator("#masterWorkspaceOverview button")).toHaveCount(4);
  await expect(page.locator("#masterWorkspaceList .master-item-card").first()).toBeVisible();
  await page.evaluate(()=>window.TerraOmegaApp.masterWorkspace.close());

  await expectNoPageErrors(errors);
});


test("Registro de sessão e Backup independentes",async({page})=>{
  const errors=watchRuntimeErrors(page);

  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});

  await page.evaluate(async()=>{
    await window.TerraOmegaApp.adminLoader.load();

    const sampleMaster={
      version:1,
      notes:[{id:"n1",title:"Nota",body:"Segredo de teste",tags:["teste"],updatedAt:"2026-10-02T12:00:00.000Z"}],
      revelations:[],
      goals:[{id:"g1",title:"Investigar Vanguard",owner:"Grupo",body:"Objetivo ativo",status:"active",characters:[],updatedAt:"2026-10-02T12:00:00.000Z"}],
      clues:[{id:"c1",title:"Pista do Dique",body:"Uma pista oculta",truth:"true",status:"hidden",characters:[],locations:["O Dique"],updatedAt:"2026-10-02T12:00:00.000Z"}],
      npcStates:[{id:"npc1",name:"Senhorita C",state:"Ativa",location:"Downtown",intention:"Observar",status:"active",notes:"",updatedAt:"2026-10-02T12:00:00.000Z"}],
      timelineEvents:[]
    };

    window.TerraOmegaApp.backend.isConfigured=()=>true;
    window.TerraOmegaApp.backend.isAuthenticated=()=>true;
    window.TerraOmegaApp.backend.health=async()=>({
      ok:true,
      visibility_system:"public-spoiler-master",
      taxonomy_manager_v2:true,
      bulk_editor_v1:true,
            command_palette_v2:true,
            backup_export_v2:true
    });
    window.TerraOmegaApp.backend.request=async(path,options)=>{
      if(String(path).startsWith("/api/master")){
        return {content:{characters:{},master:sampleMaster,graph:{nodes:[],edges:[]}}};
      }
      if(String(path).startsWith("/api/publish")&&options&&options.body&&options.body.action==="export-backup"){
        return {ok:true,backup:{
          schema:"terra-z-backup-v2",
          head_sha:"0123456789012345678901234567890123456789",
          files:{
            "data/sessions.js":"public",
            "data/private-character-data.enc.json":"encrypted",
            "data/private-sessions.enc.json":"encrypted"
          },
          media_manifest:[]
        }};
      }
      return {ok:true};
    };

    document.dispatchEvent(new CustomEvent("terra-omega:auth-changed",{detail:{authenticated:true}}));
    await window.TerraOmegaApp.privateContent.load();
  });

  for(const id of ["tableModePanel","sessionModePanel","presentationModal","masterQuickPanel"])await expect(page.locator("#"+id)).toHaveCount(0);
  await page.evaluate(()=>window.TerraOmegaApp.sessionEditor.open(""));
  await expect(page.locator("#sessionEditorPanel")).toHaveClass(/show/);
  await page.locator("#sessionTitle").fill("Sessão de teste");
  await page.locator("#sessionTab-narrative").click();
  await page.locator("#sessionSummary").fill("O grupo entrou no Dique.");
  await expect(page.locator("#sessionSaveBtn")).toBeEnabled();
  await page.evaluate(()=>window.TerraOmegaApp.sessionEditor.close());

  await page.evaluate(()=>window.TerraOmegaApp.backupExport.open());
  await expect(page.locator("#backupExportPanel")).toHaveClass(/show/);
  await expect(page.locator("#backupExportComplete")).toBeEnabled();
  await expect(page.locator("#backupExportHtmlPublic")).toBeVisible();
  await expect(page.locator("#backupExportHtmlMaster")).toBeVisible();

  const hasDraftApi=await page.evaluate(()=>typeof window.TerraOmegaApp.sessionEditor.openDraft==="function");
  expect(hasDraftApi).toBe(true);

  await page.evaluate(()=>window.TerraOmegaApp.backupExport.close());
  await expectNoPageErrors(errors);
});


test("Ficha JLU nativa: PDF, cálculos e regras",async({page},testInfo)=>{
  test.setTimeout(90000);
  const errors=watchRuntimeErrors(page);
  await mockJluEditor(page);
  await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#sub-capa-ficha")).toHaveClass(/active/);
  await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:45000});
  await page.locator('[data-jlu-page="2"]').click();
  const field=name=>page.locator('#jluSheetPageHost [name="'+name+'"]');
  await expect(field("HERO NAME")).toBeVisible({timeout:30000});
  await field("HERO NAME").fill("Herói de Teste");
  await field("Attribute Base 2").fill("6");
  await expect.poll(async()=>field("Attack Total").evaluate(n=>n.value??n.textContent)).toBe("7");
  await expect(page.locator("#jluSheetBudget")).toContainText("10 PAX gastos");
  await field("Attribute Base 2").fill("9");
  await expect(page.locator("#jluSheetWarnings")).toContainText("ultrapassa o limite");
  await page.locator('[data-jlu-page="3"]').click();
  await expect(field("Powers Line 1")).toBeVisible({timeout:30000});
  await field("Powers Line 1").fill("hidrocinese grau 2");
  await expect(page.locator("#jluReferenceContext")).toContainText("Hidrocinese");
  await page.locator("#jluReferenceContext").click();
  const dialog=page.locator("#jluReferenceDialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-availability="current"]')).toHaveCount(5);
  await expect(dialog.locator('[data-availability="future"]')).toHaveCount(5);
  await expect(dialog).toContainText("Escudo Torrencial");
  await dialog.locator("[data-ref-close]").click();
  if(testInfo.project.name.includes("mobile")){
    await expect(page.locator("#jluSheetMobileEditBtn")).toBeVisible();
    await page.locator("#jluSheetMobileEditBtn").click();
    await expect(page.locator("#jluSheetMobileEditor")).toHaveClass(/open/);
  }
  await expectNoPageErrors(errors);
});

test("Busca global JLU consulta o catálogo sem abrir a ficha",async({page})=>{
  await page.route("https://dc.fandom.com/api.php?**",async route=>{await route.fulfill({json:["metahuman",["Metahuman"],[""],["https://dc.fandom.com/wiki/Metahuman"]]});});
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await page.locator("#searchInput").fill("metahuman");
  await page.locator("#searchPanel").waitFor({state:"visible"});
  await page.locator('[data-mode="jlu"]').click();
  await expect(page.locator("#searchResults")).toContainText("Metahumano");
  await page.locator("#searchResults").getByRole("button",{name:"Metahumano",exact:true}).click();
  await expect(page.locator("#jluGlobalBookDialog")).toContainText("p. 57");
  await expect(page.locator("#jluGlobalBookDialog")).toContainText("KIT DE PODERES DO METAHUMANO");
  await page.locator("#jluGlobalBookDialog").getByRole("button",{name:"Fechar ×"}).click();
  await page.locator("#searchInput").fill("Hidrocinese Grau 2");
  await expect(page.locator("#searchResults")).toContainText("Hidrocinese");
  await page.locator("#searchResults").getByRole("button",{name:"Hidrocinese",exact:true}).click();
  await expect(page.locator("#jluGlobalBookDialog select")).toHaveValue("2");
  await expect(page.locator("#jluGlobalBookDialog [data-availability=current]")).toHaveCount(5);
  await expect(page.locator("#jluGlobalBookDialog [data-availability=future]")).toHaveCount(5);
  await page.locator("#jluGlobalBookDialog").getByRole("button",{name:"Fechar ×"}).click();
  await page.locator("#searchInput").fill("PAX");
  await expect(page.locator("#searchResults")).toContainText("Pontos de Ascensão");
  expect(await page.locator("script[data-jlu-sheet]").count()).toBe(0);
});

test("Livro JLU: conhecimentos, traços e limitações",async({page})=>{
 await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
 await page.locator("#searchInput").fill("Investigação");
 await page.locator("#searchPanel").waitFor({state:"visible"});
 await page.locator('[data-mode="jlu"]').click();
 await page.locator("#searchResults").getByRole("button",{name:"Investigação",exact:true}).click();
 await expect(page.locator("#jluGlobalBookDialog")).toContainText("4 PAX");
 await expect(page.locator("#jluGlobalBookDialog")).toContainText("Lupa na Mão");
 await page.locator("#jluGlobalBookDialog").getByRole("button",{name:"Fechar ×"}).click();
 await page.locator("#searchInput").fill("Bilionário");
 await page.locator("#searchResults").getByRole("button",{name:"Bilionário",exact:true}).click();
 await expect(page.locator("#jluGlobalBookDialog")).toContainText("12 PAX");
 await page.locator("#jluGlobalBookDialog").getByRole("button",{name:"Fechar ×"}).click();
 await page.locator("#searchInput").fill("Fobia");
 await page.locator("#searchResults").getByRole("button",{name:"Fobia",exact:true}).click();
 await expect(page.locator("#jluGlobalBookDialog")).toContainText("Limitação");
});

test("Tier JLU: seleção nativa e orçamento E–S",async({page})=>{
  test.setTimeout(90000);
  await mockJluEditor(page);
  await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
  await page.locator('[data-jlu-page="2"]').click();
  const f=name=>page.locator('#jluSheetPageHost [name="'+name+'"]');
  await expect(f("Tier")).toHaveCount(6,{timeout:45000});
  await f("KNOWLEDGE 1").fill("Investigação");
  await f("KNOWLEDGE 2").fill("Acrobacia");
  for(const [tier,pax,resolve,def,atk,die] of [["E",20,9,12,0,"D6"],["D",40,12,15,1,"D6"],["C",60,15,18,2,"D6"],["B",100,20,21,3,"D8"],["A",150,30,25,4,"D8"],["S",250,50,30,5,"D12"]]){
    const selected=f("Tier").filter({hasNot:page.locator("span")}).and(page.locator('[data-jlu-option="'+tier+'"]'));
    await selected.click();
    await expect(selected).toBeChecked();
    await expect(f("Tier").and(page.locator(":checked"))).toHaveCount(1);
    for(const [key,value] of [["PAX TOTAL",pax],["PAX AVAILABLE",pax-8],["Resolve Base",resolve],["Attack Base",atk],["Defense Base",def]])await expect.poll(()=>f(key).evaluate(n=>n.value??n.textContent)).toBe(String(value));
    await expect(f("Damage Dice").and(page.locator('[data-jlu-option="'+die+'"]'))).toBeChecked();
  }
});

test("JLU: custos automáticos, assistente e revisão",async({page})=>{
  test.setTimeout(90000);
  await mockJluEditor(page);
  await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:45000});
  const f=name=>page.locator('#jluSheetPageHost [name="'+name+'"]');
  await f("TRAIT 1").fill("Bilionário");
  await f("TRAIT 2").fill("Mentor");
  await f("KNOWLEDGE 1").fill("Investigação");
  await expect(page.locator("#jluSheetBudget")).toContainText("22 PAX gastos");
  await f("TRAIT COST 1").fill("0");
  await expect(page.locator("#jluSheetBudget")).toContainText("10 PAX gastos");
  await page.locator("#jluReviewOpen").click();
  await expect(page.locator("#jluReviewDialog")).toContainText("Bilionário: custo base 12 PAX");
  await page.locator("#jluReviewDialog").getByRole("button",{name:"Fechar ×"}).click();
  if(!(await page.locator("#jluAdvancedTools").evaluate(d=>d.open)))await page.locator("#jluAdvancedTools summary").click();
  await page.locator("#jluWizardOpen").click();
  await expect(page.locator("#jluWizardDialog")).toContainText("1 de 7");
  await page.locator("#jluWizardDialog").getByRole("button",{name:"Próximo"}).click();
  await expect(page.locator("#jluWizardDialog")).toContainText("2 de 7");
  await page.locator("#jluWizardDialog").getByRole("button",{name:"Fechar ×"}).click();

});

test("JLU: persistência do retrato, exportação e reimportação do PDF",async({page},testInfo)=>{
  test.setTimeout(150000);
  page.on("dialog",d=>d.accept());
  await mockJluEditor(page);
  await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
  const field=name=>page.locator('#jluSheetPageHost [name="'+name+'"]');
  await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:45000});
  await page.locator('[data-jlu-page="2"]').click();
  await field("HERO NAME").fill("Guardião de Teste");
  await field("Origin").fill("Atlante");
  await field("Archetype").fill("O Anti-Herói");
  await field("Tier").and(page.locator('[data-jlu-option="B"]')).click();
  await field("Attribute Base 2").fill("6");
  await field("TRAIT 1").fill("Bilionário");
  await field("Damage Dice").and(page.locator('[data-jlu-option="D12"]')).click();
  await field("Damage Stat").and(page.locator('[data-jlu-option="2"]')).click();
  await field("Tired").check();
  await expect(page.locator("#jluSheetBudget")).toContainText("22 PAX gastos");
  const image=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=120;c.height=180;const x=c.getContext("2d");x.fillStyle="#ad2525";x.fillRect(12,18,96,144);return c.toDataURL("image/png").split(",")[1];});
  await page.locator("#jluSheetArtInput").setInputFiles({name:"portrait.png",mimeType:"image/png",buffer:Buffer.from(image,"base64")});
  const art=page.locator("#jluArtEditor");
  await expect(art).toBeVisible();
  await art.locator("[data-art-mode]").selectOption("fill");
  await art.locator("[data-art-zoom]").fill("120");
  await art.locator("[data-art-apply]").click();
  await expect(art).not.toBeVisible({timeout:45000});
  await expect(page.locator("#jluSheetStatus")).toContainText("IndexedDB",{timeout:15000});
  await page.reload({waitUntil:"domcontentloaded"});
  await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:45000});
  await page.locator('[data-jlu-page="2"]').click();
  await expect(field("HERO NAME")).toHaveValue("Guardião de Teste");
  await expect(field("Tier").and(page.locator('[data-jlu-option="B"]'))).toBeChecked();
  await expect(field("Damage Dice").and(page.locator('[data-jlu-option="D12"]'))).toBeChecked();
  await expect(field("Damage Stat").and(page.locator('[data-jlu-option="2"]'))).toBeChecked();
  await expect(field("Tired")).toBeChecked();
  await expect(field("TRAIT COST 1")).toHaveValue("12");
  if(!(await page.locator("#jluManageTools").evaluate(d=>d.open)))await page.locator("#jluManageTools summary").click();
  await page.locator("#jluSheetAdjustArtBtn").click();
  await expect(art.locator("[data-art-mode]")).toHaveValue("fill");
  await expect(art.locator("[data-art-zoom]")).toHaveValue("120");
  await art.locator("[data-art-cancel]").first().click();
  const downloadPromise=page.waitForEvent("download",{timeout:45000});
  await page.locator("#jluSheetPrintBtn").click();
  const download=await downloadPromise;
  const pdfPath=testInfo.outputPath("roundtrip.pdf");
  await download.saveAs(pdfPath);
  const {readFile}=await import("node:fs/promises");
  const bytes=await readFile(pdfPath);
  expect(bytes.subarray(0,5).toString()).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(5000000);
  const cover=await page.evaluate(async encoded=>{
    const lib=await import("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm"),{PDFName,PDFNumber,PDFDict,PDFArray,PDFDocument}=lib;
    const doc=await PDFDocument.load(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))),form=doc.getForm();
    const flags=name=>form.getField(name).acroField.dict.lookup(PDFName.of("F"),PDFNumber).asNumber();
    const title=Array.from({length:17},(_,i)=>form.getTextField("nm"+i).getText()||"").join("");
    const props=doc.catalog.lookup(PDFName.of("OCProperties"),PDFDict),config=props.lookup(PDFName.of("D"),PDFDict),groups=props.lookup(PDFName.of("OCGs"),PDFArray),off=config.lookup(PDFName.of("OFF"),PDFArray);
    const hidden=new Set(Array.from({length:off.size()},(_,i)=>String(off.get(i))));
    const layers=Array.from({length:groups.size()},(_,i)=>groups.get(i)).map(ref=>({name:doc.context.lookup(ref,PDFDict).get(PDFName.of("Name")).decodeText(),hidden:hidden.has(String(ref))}));
    return {title,tier:form.getRadioGroup("Tier").getSelected(),dotB:flags("tierDot_B"),dotD:flags("tierDot_D"),glowB:flags("tierGlow_B"),shadow:form.getTextField("nms0").getText(),anti:layers.find(x=>x.name==="Anti-Hero")?.hidden,enraged:layers.find(x=>x.name==="Enraged")?.hidden,appearance:form.getField("nm0").acroField.dict.has(PDFName.of("AP"))};
  },bytes.toString("base64"));
  expect(cover).toEqual({title:"GUARDIÃO DE TESTE",tier:"B",dotB:4,dotD:6,glowB:4,shadow:"G",anti:false,enraged:true,appearance:true});
  await page.locator("#jluSheetImportInput").setInputFiles(pdfPath);
  await expect(page.locator("#jluSheetSelect option")).toHaveCount(2,{timeout:45000});
  await page.locator('[data-jlu-page="2"]').click();
  await expect(field("HERO NAME")).toHaveValue("Guardião de Teste");
  await expect(field("Tier").and(page.locator('[data-jlu-option="B"]'))).toBeChecked();
  await expect(field("Damage Dice").and(page.locator('[data-jlu-option="D12"]'))).toBeChecked();
  await expect(field("Damage Stat").and(page.locator('[data-jlu-option="2"]'))).toBeChecked();
  await expect(field("Tired")).toBeChecked();
  await expect(field("Attribute Base 2")).toHaveValue("6");
  await expect(field("TRAIT COST 1")).toHaveValue("12");
  await expect(page.locator("#jluSheetBudget")).toContainText("22 PAX gastos");
});

test("JLU: rascunho administrativo e catálogo reabrem offline após carregamento inicial",async({page})=>{
  test.setTimeout(120000);
  // Install the editor simulation before the first document load; hash navigation
  // does not rerun addInitScript. Keep the offline recovery assertions unchanged.
  await mockJluEditor(page);
  await page.goto("/#/capa",{waitUntil:"domcontentloaded"});
  await expect.poll(()=>page.evaluate(async()=>{await navigator.serviceWorker.ready;return Boolean(navigator.serviceWorker.controller);}),{timeout:30000}).toBe(true);
  expect(await page.evaluate(()=>window.TerraOmegaApp.backend.isAuthenticated())).toBe(true);
  await page.goto("/#/capa/ficha",{waitUntil:"domcontentloaded"});
  const field=page.locator('#jluSheetPageHost [name="HERO NAME"]');
  await expect(field).toBeVisible({timeout:45000});
  await field.fill("Herói offline");
  await expect(page.locator("#jluSheetStatus")).toContainText("IndexedDB",{timeout:15000});
  await page.locator("#jluReferenceOpen").click();
  await expect(page.locator("#jluReferenceDialog")).toBeVisible();
  await page.locator("#jluReferenceDialog [data-ref-close]").click();
  await page.context().setOffline(true);
  try{
    await page.reload({waitUntil:"domcontentloaded"});
    await expect(page.locator("#jluSheetPageHost .pdfViewer .page")).toHaveCount(3,{timeout:45000});
    await expect(field).toHaveValue("Herói offline");
    await page.locator("#jluReferenceOpen").click();
    await expect(page.locator("#jluReferenceDialog")).toBeVisible();
    await page.locator("#jluReferenceDialog [data-ref-query]").fill("Hidrocinese");
    await expect(page.locator("#jluReferenceDialog [data-ref-results]")).toContainText("Hidrocinese");
  }finally{await page.context().setOffline(false);}
});


test("grafo sincroniza cadastro público sem inventar relações nem expor fichas restritas",async({page})=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#graphSvg")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!!window.TerraOmegaApp?.graph&&!window.TerraOmegaApp?.runtimeData?.isLoading())).toBe(true);
  const initial=await page.evaluate(()=>{
    const app=window.TerraOmegaApp,data=window.TerraOmegaData,g=app.graph.getData();
    const publicNames=Object.entries(data.characterOverrides||{}).filter(([name,p])=>p?.created&&!p.deleted&&!p.privateRuntime&&(!data.characterTaxonomy.characters[name]?.visibility||data.characterTaxonomy.characters[name].visibility==="public")).map(([name])=>name);
    return {covered:publicNames.every(name=>g.nodes.some(n=>n.kind==="character"&&n.ref===name)),edges:g.edges.map(e=>e.id),unique:new Set(g.nodes.map(n=>n.id)).size===g.nodes.length};
  });
  expect(initial.covered).toBe(true);expect(initial.unique).toBe(true);
  const id=await page.evaluate(()=>{
    const d=window.TerraOmegaData,a=window.TerraOmegaApp;
    for(const [name,level] of [["Teste Grafo Público","public"],["Teste Grafo Mestre","master"],["Teste Grafo Spoiler","spoiler"]]){
      d.characterOverrides[name]={created:true,card:{codename:""},sections:[],privateRuntime:level==="master"};
      d.characterTaxonomy.characters[name]={visibility:level,nuclei:["bloody-mary"]};
    }
    document.dispatchEvent(new CustomEvent("terra-omega:characters-rendered"));
    a.graph.setNucleus("bloody-mary");
    return a.graph.getData().nodes.find(n=>n.ref==="Teste Grafo Público")?.id;
  });
  expect(id).toBeTruthy();
  await expect(page.locator('#graphSvg [data-node-id="'+id+'"]')).toHaveCount(1);
  const after=await page.evaluate(()=>{
    const g=window.TerraOmegaApp.graph.getData();
    return {edges:g.edges.map(e=>e.id),restricted:g.nodes.some(n=>["Teste Grafo Mestre","Teste Grafo Spoiler"].includes(n.ref))};
  });
  expect(after.edges).toEqual(initial.edges);expect(after.restricted).toBe(false);
  await page.evaluate(()=>{
    window.TerraOmegaData.characterOverrides["Teste Grafo Público"]={deleted:true};
    document.dispatchEvent(new CustomEvent("terra-omega:characters-rendered"));
  });
  await expect(page.locator('#graphSvg [data-node-id="'+id+'"]')).toHaveCount(0);
  await expectNoPageErrors(errors);
});


test("Grafo 3.0 alterna perspectivas sem alterar coordenadas ou relações publicadas",async({page})=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#graphSvg")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!!window.TerraOmegaApp?.graph&&!window.TerraOmegaApp?.runtimeData?.isLoading())).toBe(true);
  const initial=await page.evaluate(()=>window.TerraOmegaApp.graph.getData());
  const select=page.locator("#graphPerspective");
  await expect(select).toHaveValue("nuclei");
  await page.locator("#graphNucleusMobileSelect").selectOption("all");
  await expect(page.locator("#graphCanvasTitle")).toHaveText("Mapa por núcleos");
  const clustered=await page.evaluate(()=>window.TerraOmegaApp.graph.getPerspectiveView());
  expect(clustered.nodes.length).toBe(initial.nodes.filter(n=>n.visibility==="public").length);
  expect(clustered.quadrants.length).toBeGreaterThan(5);
  expect(new Set(clustered.nodes.map(n=>n.x+","+n.y)).size).toBe(clustered.nodes.length);
  await select.selectOption("general");
  const general=await page.evaluate(()=>window.TerraOmegaApp.graph.getPerspectiveView());
  expect(general.nodes.map(n=>n.id).sort()).toEqual(clustered.nodes.map(n=>n.id).sort());
  expect(general.edges.map(e=>e.id).sort()).toEqual(clustered.edges.map(e=>e.id).sort());
  expect(general.quadrants.some(q=>q.id==="isolated")).toBe(true);
  await select.selectOption("individual");
  await expect(page.locator("#graphIndividualRoot")).toBeVisible();
  await page.locator("#graphIndividualRoot").selectOption("oliver");
  const individual=await page.evaluate(()=>window.TerraOmegaApp.graph.getPerspectiveView());
  expect(individual.nodes.find(n=>n.id==="oliver")).toMatchObject({x:0,y:0});
  expect(individual.edges.length).toBeGreaterThan(0);
  expect(individual.edges.every(e=>e.from==="oliver"||e.to==="oliver")).toBe(true);
  expect(individual.nodes.length).toBe(new Set(["oliver",...individual.edges.flatMap(e=>[e.from,e.to])]).size);
  await select.selectOption("published");
  expect(await page.evaluate(()=>window.TerraOmegaApp.graph.getData())).toEqual(initial);
  await expect(page.locator("#graphIndividualRoot")).toBeHidden();
  const dimensions=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth}));
  expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport+4);
  await expectNoPageErrors(errors);
});


test("Grafo 3.0 explora caminhos, profundidade, lista e limites de visibilidade",async({page})=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#graphSvg")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!!window.TerraOmegaApp?.graph&&!window.TerraOmegaApp?.runtimeData?.isLoading())).toBe(true);
  await page.locator("#graphExplorer > summary").click();
  await expect(page.locator("#graphEntityList button").first()).toBeVisible();
  const fixture=await page.evaluate(()=>{
    const d=window.TerraOmegaData,g=window.TerraOmegaApp.graph.getData();
    const isolated=g.nodes.find(n=>n.visibility==="public"&&!g.edges.some(e=>e.from===n.id||e.to===n.id));
    if(!isolated)throw Error("Fixture exige entidade isolada");
    d.graphOverride=JSON.parse(JSON.stringify(g));
    d.graphOverride.edges.push({id:"test-hidden-shortcut",from:"oliver",to:isolated.id,type:"ally",label:"Vínculo fictício de teste",visibility:"spoiler",directed:true,strength:3});
    document.dispatchEvent(new CustomEvent("terra-omega:runtime-data-loaded"));
    return {isolated:isolated.id};
  });
  const from=page.locator("#graphPathFrom"),to=page.locator("#graphPathTo");
  await from.selectOption("oliver");
  await to.selectOption("bruce");
  await page.locator("#graphPathFind").click();
  await expect(page.locator("#graphPathStatus")).toContainText("2 vínculo(s)");
  await expect(page.locator("#graphSvg .graph-edge-group.path-relevant")).toHaveCount(2);
  await expect(page.locator("#graphPathResult button")).toHaveCount(3);
  await page.locator("#graphPathClear").click();
  await expect(page.locator("#graphSvg .path-relevant")).toHaveCount(0);
  await to.selectOption(fixture.isolated);
  await page.locator("#graphPathFind").click();
  await expect(page.locator("#graphPathStatus")).toContainText("Nenhum caminho registrado");
  await page.locator("#spoilerToggle").click();
  await expect(page.locator("#graphPathStatus")).toContainText("1 vínculo(s)");
  await expect(page.locator("#graphSvg .graph-edge-group.path-relevant")).toHaveCount(1);
  await page.locator("#spoilerToggle").click();
  await expect(page.locator("#graphPathStatus")).toContainText("Nenhum caminho registrado");
  await expect(page.locator("#graphSvg [data-edge-id=test-hidden-shortcut]")).toHaveCount(0);
  await page.locator("#graphPerspective").selectOption("individual");
  await page.locator("#graphIndividualRoot").selectOption("oliver");
  await page.locator("#graphExploreDepth").selectOption("1");
  const direct=await page.locator("#graphSvg [data-node-id]").count();
  await page.locator("#graphExploreDepth").selectOption("2");
  expect(await page.locator("#graphSvg [data-node-id]").count()).toBeGreaterThan(direct);
  await page.locator("#graphExploreDepth").selectOption("3");
  expect(await page.locator("#graphSvg [data-node-id]").count()).toBeGreaterThan(direct);
  await page.locator("#graphPerspective").selectOption("general");
  await page.locator("#graphSearch").fill("Oliver");
  const list=page.locator("#graphEntityList [data-graph-explore-node=oliver]");
  await expect(list).toBeVisible();await list.click();
  await expect(page.locator("#graphInspector")).toContainText("OLIVER");
  await expectNoPageErrors(errors);
});


test("Grafo 3.0 carrega revisão autenticada, preserva rascunho em conflito e encerra editor no logout",async({page})=>{
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#graphSvg")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!window.TerraOmegaApp.runtimeData.isLoading())).toBe(true);
  await page.evaluate(async()=>{
    const app=window.TerraOmegaApp;
    await app.adminLoader.load();
    let authenticated=true;
    app.backend.isConfigured=()=>true;
    app.backend.isAuthenticated=()=>authenticated;
    app.backend.health=async()=>({ok:true,relations_graph_v3:true,graph_nuclei_v1:true,relations_entity_editor:true,media_library_v1:true,graph_independent_media:true,visibility_system:"public-spoiler-master",secure_master_relations:true,graph_revision_v1:true});
    const base=app.graph.getData();
    window.__graphRevisionCalls=[];
    app.backend.request=async(path,options)=>{
      if(path==="/api/graph"){
        window.__graphRevisionCalls.push({method:options.method,body:options.body});
        if(options.method==="GET")return {ok:true,graph:base,revision:"synthetic-revision-1"};
        throw Object.assign(new Error("O grafo mudou. Seu rascunho não foi salvo."),{status:409});
      }
      if(String(path).startsWith("/api/master"))return {content:{characters:{},graph:{nodes:[],edges:[]}}};
      return {ok:true};
    };
    window.__graphLogout=()=>{authenticated=false;document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));};
    document.dispatchEvent(new CustomEvent("terra-omega:auth-changed"));
    await app.graph.openLayout();
  });
  await expect(page.locator("#graphEditorModal")).toHaveClass(/show/);
  await page.locator("#graphEditorAdd").click();
  const count=await page.locator("#graphLayoutSvg [data-layout-node-id]").count();
  await page.locator("#graphSaveBtn").click();
  await expect.poll(()=>page.evaluate(()=>window.__graphRevisionCalls.some(r=>r.method==="POST"))).toBe(true);
  const sent=await page.evaluate(()=>window.__graphRevisionCalls.find(r=>r.method==="POST").body);
  expect(sent.revision).toBe("synthetic-revision-1");
  expect(sent.graph.nodes.length).toBe(count);
  expect(sent.removedPrivateIds).toEqual([]);
  await expect(page.locator("#graphEditorModal")).toHaveClass(/show/);
  await expect(page.locator("#graphLayoutSvg [data-layout-node-id]")).toHaveCount(count);
  await page.evaluate(()=>window.__graphLogout());
  await expect(page.locator("#graphEditorModal")).not.toHaveClass(/show/);
});


test("Grafo abre compacto e permite escolher núcleo e buscar fora dele sem zoom manual",async({page})=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#graphSvg")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!window.TerraOmegaApp.runtimeData.isLoading())).toBe(true);
  await expect(page.locator("#graphPerspective")).toHaveValue("nuclei");
  await expect(page.locator("#graphAdvancedOptions")).not.toHaveAttribute("open","");
  const nucleus=page.locator("#graphNucleusMobileSelect");
  await expect(nucleus).toBeVisible();
  await nucleus.selectOption("queen");
  await expect(page.locator("#graphCanvasTitle")).toHaveText("Família Queen");
  const measure=await page.evaluate(()=>{
    const g=window.TerraOmegaApp.graph,view=g.getPerspectiveView(),source=g.getData();
    const svg=document.getElementById("graphSvg"),rect=svg.getBoundingClientRect();
    const hits=[...svg.querySelectorAll(".graph-node-drag-hit")].map(n=>n.getBoundingClientRect());
    return {count:view.nodes.length,expected:source.nodes.filter(n=>n.visibility==="public"&&(n.nuclei||[]).includes("queen")).length,
      minDiameter:Math.min(...hits.map(r=>r.width)),allInside:hits.every(r=>r.left>=rect.left-3&&r.right<=rect.right+3&&r.top>=rect.top-3&&r.bottom<=rect.bottom+3)};
  });
  expect(measure.count).toBe(measure.expected);
  expect(measure.count).toBeGreaterThan(4);
  expect(measure.minDiameter).toBeGreaterThan(38);
  expect(measure.allInside).toBe(true);
  await page.locator("#graphSearch").fill("Armek");
  await expect(page.locator("#graphCanvasTitle")).toHaveText("Resultados da busca");
  await expect(page.locator('#graphSvg [data-node-id="armek"]')).toBeVisible();
  await page.locator("#graphSearch").fill("");
  await expect(nucleus).toHaveValue("queen");
  await expect(page.locator("#graphCanvasTitle")).toHaveText("Família Queen");
  await expectNoPageErrors(errors);
});

test("Grafo preserva vínculos canônicos confirmados, direção e visibilidade",async({page})=>{
  const errors=watchRuntimeErrors(page);
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  await expect.poll(()=>page.evaluate(()=>!!window.TerraOmegaApp?.graph&&!window.TerraOmegaApp?.runtimeData?.isLoading())).toBe(true);
  const report=await page.evaluate(()=>{
    const raw=window.TerraOmegaApp.graph.getData(),safe=window.TerraOmegaApp.graph.getAuthorizedData();
    const find=(from,to)=>{const a=raw.nodes.find(n=>n.ref===from),b=raw.nodes.find(n=>n.ref===to);return raw.edges.find(e=>e.from===a?.id&&e.to===b?.id);};
    const m=raw.nodes.find(n=>n.ref==="Misha Barqi"),alden=raw.nodes.find(n=>n.ref==="Alden Mitchell");
    const rivalry=find("Augusto Salvatierras","Matheus Silva");
    return {misha:!!m&&!raw.nodes.some(n=>n.ref==="Misha Balik"),aldenIsolated:!!alden&&!raw.edges.some(e=>e.from===alden.id||e.to===alden.id),
      hank:find("Hank Philbin","Tristan Queen"),george:find("George Gandenzio Toombs","Riot"),
      mystery:find("Personagem Misteriosa","Millie Reed"),rivalry,hiddenRivalry:!safe.edges.some(e=>e.id===rivalry?.id)};
  });
  expect(report.misha).toBe(true);expect(report.aldenIsolated).toBe(true);
  expect(report.hank).toMatchObject({label:"segurança do prédio",directed:true});
  expect(report.george).toMatchObject({label:"respeito mútuo",directed:false});
  expect(report.mystery).toMatchObject({directed:true});
  expect(report.rivalry).toMatchObject({visibility:"spoiler",type:"rivalry"});
  expect(report.hiddenRivalry).toBe(true);
  await expectNoPageErrors(errors);
});

test("Grafo por núcleo usa leitura em camadas e mantém todos os vínculos consultáveis",async({page})=>{
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#graphSvg")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!!window.TerraOmegaApp?.graph&&!window.TerraOmegaApp?.runtimeData?.isLoading())).toBe(true);
  await page.locator("#graphNucleusMobileSelect").selectOption("queen");
  const svg=page.locator("#graphSvg"),edge=svg.locator('[data-edge-id="oliver-tristan"]');
  await expect(svg.locator(".graph-edge-label")).toHaveCount(0);
  await expect(edge.locator(".graph-edge-line")).toHaveAttribute("marker-end","url(#graph-arrow-family)");
  await expect(svg.locator(".graph-node-kind").filter({hasText:/^Personagem$/})).toHaveCount(0);
  const toggle=page.locator("#graphDetailedLabels");
  await toggle.click();await expect(toggle).toHaveAttribute("aria-pressed","true");
  await expect.poll(()=>svg.locator(".graph-edge-label").count()).toBeGreaterThan(0);
  await toggle.click();await expect(svg.locator(".graph-edge-label")).toHaveCount(0);
  await svg.locator('[data-node-id="tristan"]').press("Enter");
  await expect(page.locator("#graphInspector")).toContainText("amigos de infância");
  await expect(page.locator("#graphInspector")).toContainText("Mentor");
  await expect.poll(()=>svg.locator(".graph-context-muted").count()).toBeGreaterThan(0);
  await svg.locator('[data-node-id="tristan"]').press("Enter");
  await expect(svg.locator(".graph-edge-label")).toHaveCount(0);
  await edge.press("Enter");await expect(edge.locator(".graph-edge-label text")).toHaveText("pai");
  await edge.press("Enter");await expect(svg.locator(".graph-edge-label")).toHaveCount(0);
  await page.locator('#graphLegend [data-graph-legend="family"]').click();
  await expect(svg.locator('[data-edge-id="canon-tristan-queen-lian-harper"]')).toHaveCount(0);
  await page.locator('#graphLegend [data-graph-legend="all"]').click();
  await expect(svg.locator('[data-edge-id="canon-tristan-queen-lian-harper"]')).toHaveCount(1);
});

test("Novas relações de Vanguard Bay preservam vínculos confirmados e isolamento intencional",async({page})=>{
  await page.goto("/#/universo/relacoes",{waitUntil:"domcontentloaded"});
  await expect.poll(()=>page.evaluate(()=>!!window.TerraOmegaApp?.graph&&!window.TerraOmegaApp?.runtimeData?.isLoading())).toBe(true);
  const check=await page.evaluate(()=>{
    const app=window.TerraOmegaApp.graph,raw=app.getData(),safe=app.getAuthorizedData();
    const lookup=name=>raw.nodes.find(n=>n.ref===name)?.id;
    const edge=(a,b)=>raw.edges.find(e=>e.from===lookup(a)&&e.to===lookup(b));
    const isolated=raw.nodes.filter(n=>n.kind==="character"&&!raw.edges.some(e=>e.from===n.id||e.to===n.id)).map(n=>n.ref).sort();
    return {isolated,count:raw.edges.length,scientists:edge("Dr. Kenji Tanaka","Dr. Ahron Nax"),mentor:edge("Oliver Queen","Roy Harper"),school:edge("Lucia Ortega","Brigitte Oliveira"),dislike:edge("Marcos Jimenez","Sofia Navarro"),dislikeHidden:!safe.edges.some(e=>e.id===edge("Marcos Jimenez","Sofia Navarro")?.id)};
  });
  expect(check.isolated).toEqual(["Alden Mitchell","Pops Carter"]);
  expect(check.count).toBeGreaterThanOrEqual(144);
  expect(check.scientists).toMatchObject({type:"rivalry",directed:false});
  expect(check.mentor).toMatchObject({type:"mentor",directed:true});
  expect(check.school).toMatchObject({label:"ex-colegas de escola",type:"other"});
  expect(check.dislike).toMatchObject({directed:true,visibility:"spoiler"});
  expect(check.dislikeHidden).toBe(true);
});
