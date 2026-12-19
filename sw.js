"use strict";

const VERSION="terra-omega-pwa-v2.2.4-diagnostics-dec19";
const CORE_CACHE=VERSION+"-core";
const IMAGE_CACHE=VERSION+"-images";
const TRANSLATION_CACHE=VERSION+"-translation";
const CACHE_PREFIX="terra-omega-pwa-";
const LEGACY_CACHE_PREFIX="terra-z-pwa-";

const CORE_ASSETS=[
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./images/brand/oblivio-emblem.svg",
  "./terra-omega.css",
  "./css/comic-reader.css",
  "./css/jlu-sheet.css",
  "./js/jlu-sheet.js",
  "./data/jlu-sheet-schema.json",
  "./data/jlu-reference-index.json",
  "./data/jlu-effect-anchors.json",
  "./terra-omega.js",
  "./config.js",
  "./images/pwa/terra-omega-192.webp",
  "./images/pwa/terra-omega-512.svg",
  "./images/pwa/terra-omega-maskable.svg",
  "./data/comics.json",
  "./js/comic-reader.js",
  "./data/characters.js",
  "./data/character-overrides.js",
  "./data/character-meta.js",
  "./data/character-media.js",
  "./data/media-library.js",
  "./data/relations.js",
  "./data/graph-overrides.js",
  "./data/locations.js",
  "./data/events.js",
  "./data/timeline.js",
  "./data/cities.js",
  "./data/teams.js",
  "./data/organizations.js",
  "./data/sessions.js",
  "./data/visibility.js",
  "./data/content-overrides.js",
  "./js/backend-client.js",
  "./js/admin-loader.js",
  "./js/runtime-data.js",
  "./js/data-renderer.js",
  "./js/visibility.js",
  "./js/media.js",
  "./js/character-media.js",
  "./js/navigation.js",
  "./js/mobile-polish.js",
  "./js/search.js",
  "./js/command-palette.js",
  "./js/characters.js",
  "./js/home-protagonists.js",
  "./js/favorites.js",
  "./js/graph.js",
  "./js/character-filters.js",
  "./js/router.js",
  "./js/sessions.js",
  "./js/timeline-manager.js",
  "./js/world-links.js",
  "./js/pwa.js",
  "./vendor/bergamot/translator.js",
  "./vendor/bergamot/worker/translator-worker.js"
];

function scoped(path){
  return new URL(path,self.registration.scope).href;
}

function privateRequest(request,url){
  if(request.method!=="GET") return true;
  if(request.headers.has("authorization")) return true;
  let path=url.pathname.toLowerCase();
  try{path=decodeURIComponent(path);}catch{return true;}
  if(path.includes("/api/")) return true;
  if(path.includes("/data/private-")) return true;
  if(path.endsWith(".enc.json")) return true;
  return false;
}

function cacheable(response,allowOpaque=false){
  if(!response || (!response.ok && !(allowOpaque && response.type==="opaque"))) return false;
  const control=String(response.headers.get("cache-control")||"").toLowerCase();
  return !/(?:^|,)\s*(?:private|no-store)\s*(?:=|,|$)/.test(control);
}

async function putSafe(cache,request,response){
  if(cacheable(response)){
    try{await cache.put(request,response.clone());}catch(error){}
  }
  return response;
}

// Canonicalize only known public assets with cache-busting parameters.
function coreCacheKey(request){
  if(request.mode==="navigate")return request;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||privateRequest(request,url)||!url.search)return request;
  if([...url.searchParams.keys()].some(key=>!["v","bust","version","t"].includes(key)))return request;
  url.search="";
  return CORE_ASSETS.some(path=>scoped(path)===url.href)?url.href:request;
}

async function networkFirst(request,fallback){
  const cache=await caches.open(CORE_CACHE);
  const key=coreCacheKey(request);
  try{
    // Online navigation and public code must revalidate HTTP caches, even when the old worker still controls the page.
    const response=await fetch(request,{cache:"no-cache"});
    return putSafe(cache,key,response);
  }catch(error){
    const exact=await cache.match(key);
    if(exact) return exact;
    if(fallback){
      const saved=await cache.match(scoped(fallback),{ignoreSearch:true});
      if(saved) return saved;
    }
    throw error;
  }
}

// Only the 16 fixed official PDF parts; the assembled PDF is SHA-256 checked.
function originalPdfPart(url){
  if(url.origin!==self.location.origin||url.search)return false;
  return Array.from({length:16},(_,i)=>scoped("./data/jlu-original/part-"+String(i).padStart(2,"0")+".b64")).includes(url.href);
}
async function originalPdfCache(request){
  const cache=await caches.open(CORE_CACHE);
  if(request.cache!=="reload"&&request.cache!=="no-cache"&&request.cache!=="no-store"){
    const hit=await cache.match(request);
    if(cacheable(hit))return hit;
  }
  const response=await fetch(request);
  return putSafe(cache,request,response);
}

async function imageCacheFirst(request){
  const cache=await caches.open(IMAGE_CACHE);
  const hit=await cache.match(request);
  if(hit) return hit;
  const response=await fetch(request);
  await putSafe(cache,request,response);
  const keys=await cache.keys();
  if(keys.length>80){
    await Promise.all(keys.slice(0,keys.length-80).map(key=>cache.delete(key)));
  }
  return response;
}

async function comicImageCacheFirst(request){
  return imageCacheFirst(request);
}

function translationAsset(url){
  const host=String(url.hostname || "").toLowerCase();
  return host==="bergamot.s3.amazonaws.com" ||
    host==="cdn.jsdelivr.net" ||
    host==="storage.googleapis.com";
}

async function translationCacheFirst(request){
  const cache=await caches.open(TRANSLATION_CACHE);
  const hit=await cache.match(request);
  if(hit) return hit;

  const response=await fetch(request);
  if(cacheable(response,true)){
    try{await cache.put(request,response.clone());}catch(error){}
  }
  return response;
}

self.addEventListener("install",event=>{
  event.waitUntil(
    caches.open(CORE_CACHE).then(cache=>cache.addAll(CORE_ASSETS.map(path=>new Request(scoped(path),{cache:"reload"}))))
  );
});

self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    // Preserve already downloaded optional PDF parts when upgrading the core.
    const next=await caches.open(CORE_CACHE);
    for(const old of names.filter(n=>n.startsWith(CACHE_PREFIX)&&n.endsWith("-core")&&n!==CORE_CACHE)){
      const previous=await caches.open(old);
      for(let i=0;i<16;i++){
        const url=scoped("./data/jlu-original/part-"+String(i).padStart(2,"0")+".b64");
        if(await next.match(url,{ignoreSearch:true}))continue;
        const saved=await previous.match(url,{ignoreSearch:true});
        if(saved)try{await next.put(url,saved);}catch(e){}
      }
    }
    await Promise.all(
      names.filter(name=>(name.startsWith(CACHE_PREFIX)||name.startsWith(LEGACY_CACHE_PREFIX))&&name!==CORE_CACHE&&name!==IMAGE_CACHE&&name!==TRANSLATION_CACHE)
        .map(name=>caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("message",event=>{
  if(event.data && event.data.type==="SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch",event=>{
  const request=event.request;
  const url=new URL(request.url);

  if(privateRequest(request,url)) return;

  if(request.mode==="navigate"){
    event.respondWith(networkFirst(request,"./index.html"));
    return;
  }

  if(url.origin!==self.location.origin){
    if(translationAsset(url)){
      event.respondWith(translationCacheFirst(request));
    }
    return;
  }

  if(originalPdfPart(url)){
    event.respondWith(originalPdfCache(request));
    return;
  }

  if(request.destination==="image"){
    if(/^\/images\/comics\//i.test(url.pathname)){
      event.respondWith(comicImageCacheFirst(request));
    }else{
      event.respondWith(imageCacheFirst(request));
    }
    return;
  }

  if(
    /\/data\/jlu-original\/part-\d+\.b64$/.test(url.pathname) || /\/data\/jlu-(?:reference-index|effect-anchors)\.json$/.test(url.pathname) ||
    /\/data\/comics\.json$/i.test(url.pathname) ||
    request.destination==="script" ||
    request.destination==="style" ||
    /\/data\/jlu-sheet-schema\.json$/.test(url.pathname) ||
    request.destination==="manifest" ||
    /\/(?:data|js)\/.+\.js$/i.test(url.pathname) ||
    /\.(?:css|js|webmanifest)$/i.test(url.pathname)
  ){
    event.respondWith(networkFirst(request));
  }
});
