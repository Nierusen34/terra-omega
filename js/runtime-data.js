(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};

var currentSha = '';
var loadingPromise = null;
var requestSerial = 0;
var appliedSerial = 0;
var lastCheckAt = 0;
var REVALIDATE_MS = 60000;

function backend(){
  return window.TerraOmegaApp && window.TerraOmegaApp.backend;
}

function applyData(result){
  if(!result || !result.data) return result;

  window.TerraOmegaData = window.TerraOmegaData || {};
  Object.keys(result.data).forEach(function(key){
    window.TerraOmegaData[key] = result.data[key];
  });

  currentSha = result.sha || currentSha;

  document.dispatchEvent(new CustomEvent('terra-omega:runtime-data-loaded',{
    detail:{
      sha:currentSha,
      data:result.data
    }
  }));

  return result;
}

async function refresh(options){
  options = options || {};
  var b = backend();
  if(!b || !b.isConfigured()) return null;

  if(loadingPromise && !options.force) return loadingPromise;

  var serial = ++requestSerial;
  var suffix = options.bust
    ? ('?v=' + encodeURIComponent(options.bust))
    : ('?t=' + Date.now());

  var separator = suffix.charAt(0) === '?' ? '&' : '?';
  // Forced refreshes must reapply all data, even if the revision is unchanged.
  var known = !options.force && /^[a-f0-9]{40}$/.test(currentSha) ? '&known_sha='+encodeURIComponent(currentSha) : '';
  var promise = b.request('/api/health?runtime=1' + separator + suffix.replace(/^\?/,'') + known,{method:'GET',cache:'no-store'},false)
    .then(function(result){
      if(serial < appliedSerial) return result;
      if(result && result.unchanged===true){
        // A late revalidation must never mark a different local revision current.
        if(result.sha!==currentSha) return null;
        appliedSerial=serial;
        lastCheckAt=Date.now();
        return result;
      }
      if(!result || !result.data || !/^[a-f0-9]{40}$/.test(result.sha||'')) return null;
      appliedSerial = serial;
      lastCheckAt=Date.now();
      return applyData(result);
    })
    .catch(function(error){
      if(!options.silent) console.error('Terra Omega runtime data:',error);
      return null;
    })
    .finally(function(){
      if(loadingPromise === promise) loadingPromise = null;
    });

  loadingPromise = promise;
  return promise;
}

function mediaUrl(path,sha){
  var b = backend();
  var raw = String(path || '');
  if(!raw || !b || !b.isConfigured()) return raw;
  if(!/^images\/(?:characters|library)\/[a-z0-9._-]+\.(png|jpe?g|webp)$/i.test(raw)) return raw;

  var url = b.endpoint('/api/media?path=' + encodeURIComponent(raw));
  var version = sha || currentSha;
  if(version) url += '&v=' + encodeURIComponent(version);
  return url;
}

window.TerraOmegaApp.runtimeData = {
  refresh:refresh,
  mediaUrl:mediaUrl,
  getSha:function(){ return currentSha; },
  isLoading:function(){ return !!loadingPromise; }
};

function revalidateOnReturn(){
  if(document.hidden || Date.now()-lastCheckAt<REVALIDATE_MS) return;
  refresh({silent:true});
}
window.addEventListener('focus',revalidateOnReturn);
window.addEventListener('online',revalidateOnReturn);
document.addEventListener('visibilitychange',revalidateOnReturn);
refresh({silent:true});

})();