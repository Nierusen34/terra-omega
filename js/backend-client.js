(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};

var SESSION_KEY = 'terraOmega_editor_session';
var expiryTimer=null,authEpoch=0;

function config(){
  return (window.TerraOmegaConfig && window.TerraOmegaConfig.publishing) || {};
}

function baseUrl(){
  return String(config().apiBase || '').replace(/\/+$/,'');
}

function isConfigured(){
  return !!(config().enabled && baseUrl());
}

function tokenExpiry(token){
  try{var raw=token.split('.')[0].replace(/-/g,'+').replace(/_/g,'/');var payload=JSON.parse(atob(raw));return Number(payload.exp)*1000||0;}catch(e){return 0;}
}
function getToken(){
  try {
    var token=sessionStorage.getItem(SESSION_KEY)||'';
    if(token&&tokenExpiry(token)<=Date.now()){setToken('');return '';}
    return token;
  }catch(e){return '';}
}

function isAuthenticated(){
  return !!getToken();
}

function setToken(token){
  authEpoch++;
  clearTimeout(expiryTimer);expiryTimer=null;
  if(token&&tokenExpiry(token)<=Date.now())token='';
  try {
    if(token) sessionStorage.setItem(SESSION_KEY, token);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch(e){}
  if(token)expiryTimer=setTimeout(function(){setToken('');},Math.max(0,tokenExpiry(token)-Date.now()));
  document.dispatchEvent(new CustomEvent('terra-omega:auth-changed'));
}

function endpoint(path){
  if(/^https?:\/\//i.test(path)) return path;
  return baseUrl() + (path.charAt(0) === '/' ? path : '/' + path);
}

async function request(path, options, requireAuth){
  if(requireAuth === undefined) requireAuth = true;
  if(!isConfigured()) throw new Error('Backend de publicação ainda não configurado.');

  options = options || {};
  var headers = Object.assign({'Accept':'application/json'}, options.headers || {});

  if(options.body && typeof options.body !== 'string'){
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }

  if(requireAuth){
    var token = getToken();
    if(!token) throw new Error('Faça login como editor para continuar.');
    headers['Authorization'] = 'Bearer ' + token;
  }

  var epoch=authEpoch;
  var response = await fetch(endpoint(path), Object.assign({}, options, {headers:headers}));
  var result = await response.json().catch(function(){ return {}; });

  if(requireAuth&&(epoch!==authEpoch||!getToken()))throw new Error('Sessão de editor encerrada.');
  if(response.status === 401){
    if(requireAuth)setToken('');
    var unauthorized = new Error(result.message || 'Sessão de editor expirada.');
    unauthorized.status = 401;
    throw unauthorized;
  }
  if(!response.ok){
    var error = new Error(result.message || ('Erro HTTP ' + response.status));
    error.status = response.status;
    error.payload = result;
    throw error;
  }

  return result;
}

async function login(password){
  var result = await request('/api/login',{
    method:'POST',
    body:{password:password}
  },false);
  if(!result.token) throw new Error('O servidor não retornou uma sessão válida.');
  setToken(result.token);
  return result;
}

function logout(){
  setToken('');
}

// Share only simultaneous public health checks.
var healthPending=null;
function health(){
  if(healthPending)return healthPending;
  var pending=request('/api/health',{method:'GET'},false).finally(function(){
    if(healthPending===pending)healthPending=null;
  });
  healthPending=pending;
  return pending;
}

async function publicJson(url,options){
  var response = await fetch(endpoint(url),Object.assign({},options||{},{headers:{'Accept':'application/json'}}));
  var result = await response.json().catch(function(){ return {}; });
  if(!response.ok) throw new Error(result.message || ('Erro HTTP ' + response.status));
  return result;
}

var initial=getToken();
if(initial)expiryTimer=setTimeout(function(){setToken('');},Math.max(0,tokenExpiry(initial)-Date.now()));
window.addEventListener('focus',function(){getToken();});
window.TerraOmegaApp.backend = {
  isConfigured:isConfigured,
  isAuthenticated:isAuthenticated,
  login:login,
  logout:logout,
  request:request,
  health:health,
  publicJson:publicJson,
  endpoint:endpoint
};

})();
