import { applyCors } from "./_lib/cors.js";
import { githubConfig, getHead, readTextFile, pagesRunStatus, workflowRunStatus, compareCommits, checkpointWorkflowProgress } from "./_lib/github.js";
import { parseDataAssignment } from "./_lib/data-files.js";


// The live production revision is authoritative; a successful old workflow
// does not mean that old revision is still the one being served.
export async function readCheckpointStatus(sha){
  const actual=String(process.env.VERCEL_GIT_COMMIT_SHA||"");
  const productionSha=process.env.VERCEL_ENV==="production"&&/^[a-f0-9]{40}$/i.test(actual)?actual:"";
  const result=await workflowRunStatus(sha,"Vercel production checkpoint").catch(()=>({status:"unavailable"}));
  const progress=result.run_id&&result.status!=="published"?await checkpointWorkflowProgress(result.run_id).catch(()=>({})):{};
  let relation=productionSha===sha?"exact":"unknown";
  if(productionSha&&productionSha!==sha&&["published","failed","skipped"].includes(result.status)){
    const diff=await compareCommits(sha,productionSha).catch(()=>null);
    if(diff?.status==="ahead"&&Number(diff.ahead_by)>0&&Number(diff.behind_by)===0)relation="superseded";
    else if(diff)relation="different";
  }
  return {...result,...progress,kind:"vercel",production_sha:productionSha,production_relation:relation};
}

const RUNTIME_FILES = {
  contentOverrides:["data/content-overrides.js","contentOverrides"],
  characterOverrides:["data/character-overrides.js","characterOverrides"],
  characterTaxonomy:["data/character-meta.js","characterTaxonomy"],
  characterMedia:["data/character-media.js","characterMedia"],
  mediaLibrary:["data/media-library.js","mediaLibrary"],
  graphOverride:["data/graph-overrides.js","graphOverride"],
  organizations:["data/organizations.js","organizations"],
  sessions:["data/sessions.js","sessions"],
  timeline:["data/timeline.js","timeline"]
};

// Only public runtime files, keyed by an immutable Git revision. Always check
// HEAD first; never cache authentication, private data, or mutable branch reads.
let runtimeSnapshot = null;

async function runtimePayload(knownSha){
  const head = await getHead();
  // A client may only revalidate the current public revision, never request historical data.
  if(typeof knownSha === "string" && /^[a-f0-9]{40}$/.test(knownSha) && knownSha === head){
    return {ok:true,sha:head,unchanged:true};
  }
  if(runtimeSnapshot && runtimeSnapshot.head === head) return runtimeSnapshot.promise;

  const entry = {head,promise:null};
  entry.promise = Promise.all(
    Object.entries(RUNTIME_FILES).map(async ([key,[path,property]])=>{
      const file = await readTextFile(path,head);
      return [key,parseDataAssignment(file.content,property)];
    })
  ).then(entries=>({ok:true,sha:head,data:Object.fromEntries(entries)}))
    .catch(error=>{
      if(runtimeSnapshot === entry) runtimeSnapshot = null;
      throw error;
    });
  runtimeSnapshot = entry;
  return entry.promise;
}

export default async function handler(req,res){
  if(applyCors(req,res)) return;
  res.setHeader("Cache-Control","no-store, max-age=0");

  if(req.method !== "GET"){
    res.setHeader("Allow","GET, OPTIONS");
    return res.status(405).json({error:"method_not_allowed"});
  }


  if(String((req.query || {}).mode || "") === "status"){
    const sha=String((req.query || {}).sha || "");
    if(!/^[a-f0-9]{40}$/i.test(sha)){
      return res.status(400).json({error:"invalid_sha"});
    }

    try{
      const kind=String((req.query || {}).kind || "pages").toLowerCase();
      const result=kind === "vercel"
        ? await readCheckpointStatus(sha)
        : await pagesRunStatus(sha);
      return res.status(200).json({...result,kind});
    }catch(error){
      console.error(error);
      return res.status(200).json({status:"pending"});
    }
  }

  if(String((req.query || {}).runtime || "") === "1"){
    res.setHeader("Cache-Control","no-store, max-age=0");
    try {
      return res.status(200).json(await runtimePayload((req.query || {}).known_sha));
    } catch(error){
      console.error(error);
      return res.status(error.status || 500).json({
        error:error.code || "runtime_data_failed",
        message:"Falha ao carregar os dados atuais de Terra Omega."
      });
    }
  }

  const githubAppReady = !!(process.env.GITHUB_APP_ID && process.env.GITHUB_INSTALLATION_ID && process.env.GITHUB_PRIVATE_KEY);
  const tokenReady = !!process.env.GITHUB_TOKEN;
  const editorReady = !!(process.env.EDITOR_AUTH_SECRET && (process.env.EDITOR_PASSWORD_HASH || process.env.EDITOR_PASSWORD));
  const editorPasswordMode = process.env.EDITOR_PASSWORD_HASH ? "hash" : (process.env.EDITOR_PASSWORD ? "plaintext" : "none");
  const rawEditorHash = process.env.EDITOR_PASSWORD_HASH ? String(process.env.EDITOR_PASSWORD_HASH) : "";
  const normalizedEditorHash = rawEditorHash.trim().replace(/^["']|["']$/g,"");
  const editorHashFormat = normalizedEditorHash
    ? (/^[a-f0-9]{64}$/i.test(normalizedEditorHash) ? "valid" : "invalid")
    : "missing";
  const editorHashHadWrapping = !!rawEditorHash && rawEditorHash !== normalizedEditorHash;
  let masterContent = "missing";
  if(process.env.MASTER_CONTENT_JSON){
    try {
      JSON.parse(process.env.MASTER_CONTENT_JSON);
      masterContent = "ready";
    } catch {
      masterContent = "invalid";
    }
  }

  return res.status(200).json({
    ok:true,
    editor_auth:editorReady,
    editor_password_mode:editorPasswordMode,
    editor_password_hash_format:editorHashFormat,
    editor_password_hash_had_wrapping:editorHashHadWrapping,
    github_write:githubAppReady || tokenReady,
    github_mode:githubAppReady ? "app" : (tokenReady ? "token" : "none"),
    master_content:masterContent,
    private_character_profiles:true,
    private_character_encryption:editorReady ? "aes-256-gcm" : "unavailable",
    visibility_system:"public-spoiler-master",
    secure_master_sections:true,
    secure_master_relations:true,
    relations_graph_v3:true,
    graph_revision_v1:true,
    graph_limits:{nodes:600,edges:2400,nuclei:100,quadrants:100,memberships:100},
    relations_entity_editor:true,
    graph_nuclei_v1:true,
    portrait_framing:true,
    media_library_v1:true,
    graph_independent_media:true,
    organization_editor_v1:true,
    api_consolidation_v1:true,
    serverless_functions:10,
    development_branch:"dev",
    admin_lazy_loading:true,
    admin_foundation_v1:true,
    taxonomy_manager_v2:true,
    bulk_editor_v1:true,
    command_palette_v2:true,
    backup_export_v2:true,
    pwa_v1:true,
    wiki_translation_desktop:"browser-translator",
    wiki_translation_fallback:"bergamot-wasm",
    wiki_translation_cloud:false,
    wiki_translation_account_required:false,
    image_optimization:"webp-v1",
    secure_master_timeline:true,
    timeline_event_editor:true,
    history_restore:true,
    deployment_control:true,
    history_model:"git-content-checkpoints-v1",
    deployment_strategy:"github-actions-deploy-hook",
    production_update_from_site:true,
    vercel_connector_required:false,
    vercel_connector_role:"optional-diagnostics",
    deployment_commit:String(process.env.VERCEL_GIT_COMMIT_SHA || ""),
    deployment_env:String(process.env.VERCEL_ENV || ""),
    ...githubConfig()
  });
}
