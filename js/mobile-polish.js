(function(){
"use strict";

window.TerraOmegaApp = window.TerraOmegaApp || {};

var MOBILE_QUERY = '(max-width: 900px)';

function isMobile(){
  return window.matchMedia && window.matchMedia(MOBILE_QUERY).matches;
}

function enhanceTables(root){
  if(!isMobile()) return;
  root = root || document;

  Array.from(root.querySelectorAll('table')).forEach(function(table){
    if(table.closest('.mobile-table-scroll')) return;

    var headers = table.querySelectorAll('thead tr:first-child th').length;
    if(headers < 4) return;

    var wrapper = document.createElement('div');
    wrapper.className = 'mobile-table-scroll';
    if(headers >= 6) wrapper.classList.add('very-wide');
    else wrapper.classList.add('wide');
    wrapper.setAttribute('role','region');
    wrapper.setAttribute('aria-label','Tabela com rolagem horizontal');

    table.parentNode.insertBefore(wrapper,table);
    wrapper.appendChild(table);
  });

  requestAnimationFrame(function(){
    Array.from(document.querySelectorAll('.mobile-table-scroll')).forEach(function(wrapper){
      wrapper.classList.toggle('is-scrollable',wrapper.scrollWidth > wrapper.clientWidth + 4);
    });
  });
}

function setupLightbox(){
  var lightbox = document.getElementById('lightbox');
  var image = document.getElementById('lightboxImg');
  if(!lightbox || !image) return;

  image.setAttribute('tabindex','0');
  image.setAttribute('role','button');
  image.setAttribute('aria-label','Toque para ampliar ou reduzir a imagem');

  function toggleZoom(event){
    if(!isMobile()) return;
    if(event) event.stopPropagation();

    lightbox.classList.toggle('mobile-zoomed');
    var zoomed = lightbox.classList.contains('mobile-zoomed');
    image.setAttribute('aria-pressed',zoomed ? 'true' : 'false');

    if(zoomed){
      requestAnimationFrame(function(){
        var left = Math.max(0,(lightbox.scrollWidth - lightbox.clientWidth) / 2);
        lightbox.scrollTo({top:0,left:left,behavior:'smooth'});
      });
    } else {
      lightbox.scrollTo({top:0,left:0,behavior:'smooth'});
    }
  }

  image.addEventListener('click',toggleZoom);
  image.addEventListener('keydown',function(event){
    if(event.key === 'Enter' || event.key === ' '){
      event.preventDefault();
      toggleZoom(event);
    }
  });

  document.querySelectorAll('.photo img').forEach(function(source){
    source.addEventListener('click',function(){
      lightbox.classList.remove('mobile-zoomed');
      image.setAttribute('aria-pressed','false');
      lightbox.scrollTop = 0;
      lightbox.scrollLeft = 0;
    });
  });

  var close = document.getElementById('lightboxClose');
  if(close){
    close.addEventListener('click',function(){
      lightbox.classList.remove('mobile-zoomed');
    });
  }
}

function markGraphScroll(){
  if(!isMobile()) return;
  document.querySelectorAll('.graph-wrap').forEach(function(node){
    if(node.classList.contains('graph-wrap-v2')){
      node.classList.remove('mobile-scroll-region');
      return;
    }
    node.classList.add('mobile-scroll-region');
  });
}

function apply(){
  if(!isMobile()) return;
  document.documentElement.classList.add('mobile-polish');
  enhanceTables(document);
  markGraphScroll();

  requestAnimationFrame(function(){
    Array.from(document.querySelectorAll('.mobile-table-scroll')).forEach(function(wrapper){
      wrapper.classList.toggle('is-scrollable',wrapper.scrollWidth > wrapper.clientWidth + 4);
    });
  });
}

document.addEventListener('DOMContentLoaded',function(){
  apply();
  setupLightbox();
});

[
  'terra-omega:runtime-data-loaded',
  'terra-omega:characters-rendered'
].forEach(function(name){
  document.addEventListener(name,function(){ enhanceTables(document); });
});

var resizeTimer = null;
var lastWidth = window.innerWidth;
var pendingResize = false;
function editingField(){
  var node=document.activeElement;
  return !!(node&&(node.isContentEditable||node.matches('input,textarea,select')));
}
function flushResize(){
  if(!pendingResize||editingField())return;
  pendingResize=false;
  apply();
}
window.addEventListener('resize',function(){
  var width=window.innerWidth;
  // Opening the keyboard changes height, not the responsive table layout.
  if(width===lastWidth)return;
  lastWidth=width;
  pendingResize=true;
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(flushResize,120);
},{passive:true});
document.addEventListener('focusout',function(){
  if(!pendingResize)return;
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(flushResize,150);
});

window.TerraOmegaApp.mobilePolish = {
  apply:apply,
  enhanceTables:enhanceTables
};

})();