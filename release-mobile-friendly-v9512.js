/* HLGB v95.13 — corrigir menu mobile travado sem alterar dados.
 * Só altera layout e navegação; nenhuma alteração em dados, salvamento ou Supabase.
 */
(function(){
'use strict';
const V='95.15',STYLE_ID='hlgbMobileFriendly9512Style';
if(window.HLGB_MOBILE_FRIENDLY_9512===V)return;
window.HLGB_MOBILE_FRIENDLY_9512=V;
const css=String.raw`
@media (max-width:700px) {
  html,body{max-width:100%;overflow-x:clip}
  #appShell{min-width:0!important;max-width:100vw!important;box-sizing:border-box}
  #appShell main{width:100%!important;min-width:0!important;max-width:100vw!important;box-sizing:border-box!important;margin-left:0!important;margin-right:0!important;padding:12px 12px calc(102px + env(safe-area-inset-bottom))!important}
  #appShell .page{box-sizing:border-box;min-width:0!important;max-width:100%!important;overflow-wrap:break-word}
  #appShell .page h1{font-size:clamp(20px,6vw,28px)!important;line-height:1.2}
  #appShell .page :is(.panel,.card,.toolbar,.field){min-width:0;max-width:100%;box-sizing:border-box}
  #appShell .page :is(.toolbar,.actions){display:flex;flex-wrap:wrap;gap:8px}
  /* v96.40: keep original actions and wide-table scroll, override legacy inline minimums on fields. */
  #appShell .page :is(.toolbar,.actions,.product-filter-box){min-width:0!important;max-width:100%!important;box-sizing:border-box}
  #appShell .page :is(.toolbar,.actions,.product-filter-box) > :not(table){min-width:0!important;max-width:100%!important;box-sizing:border-box}
  #appShell .page :is(.field,.search){min-width:0!important;max-width:100%!important;box-sizing:border-box}
  #appShell .page .toolbar > .field,#appShell .page .product-filter-box > .field{flex:1 1 min(100%,180px)}
  #appShell .page .field :is(input:not([type=checkbox]):not([type=radio]),select,textarea){width:100%;min-width:0!important}
  #appShell .page .toolbar > button,#appShell .page .actions > button,#appShell .page .product-filter-box > button{min-width:0!important;max-width:100%!important;overflow-wrap:anywhere;flex-shrink:1;box-sizing:border-box}
  #appShell .page .cards{grid-template-columns:repeat(2,minmax(0,1fr));min-width:0}
  #appShell .page .cards > *{min-width:0;overflow-wrap:anywhere}
  #appShell .page #payrollMonthButtons{min-width:0!important;max-width:100%;flex-wrap:wrap!important}
  #appShell .page #payrollMonthButtons > button{min-width:0!important;max-width:100%;flex:1 1 68px}
  #appShell .page :is(.order-matrix-wrap,.hlgb9189-table-wrap,.hlgb9228-grade-wrap,.hlgb9228-grade-editor){min-width:0;max-width:100%;overflow-x:auto}
  #modal.modal{box-sizing:border-box;padding:8px;align-items:center}
  #modal .modalbox{box-sizing:border-box;min-width:0;max-width:100%;max-height:calc(100dvh - 16px);padding:12px;overflow:auto}
  #modal .modalbox :is(.field,.grid,.toolbar,.actions){min-width:0!important;max-width:100%;box-sizing:border-box}
  #modal .modalbox :is(.toolbar,.actions){display:flex;flex-wrap:wrap;gap:8px}
  #modal .modalbox :is(.toolbar,.actions) > :not(table){min-width:0!important;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}
  #modal .modalbox :is(.toolbar,.actions) > .field{flex:1 1 min(100%,180px)}
  #modal .modalbox .field :is(input:not([type=checkbox]):not([type=radio]),select,textarea){width:100%;min-width:0!important}
  #modal .modalbox :is(.grid,.form-grid){grid-template-columns:minmax(0,1fr)!important}
  #modal .modalbox :is(input,select,textarea,button){min-width:0!important;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}
  #modal .modalbox :is(input,select,textarea){font-size:16px!important}
  #modal .modalbox button{white-space:normal;min-height:42px}
  #hlgbHubEditor9270 :is(input,select,textarea){font-size:16px!important;min-width:0!important;max-width:100%}
  #hlgbHubEditor9270 button{min-height:42px;white-space:normal}
  #hlgbHubEditor9270{max-height:calc(100dvh - 64px)!important;box-sizing:border-box!important}
  :is(#hlgbFullCutChecklist9820,#hlgbJointSimulation9837){box-sizing:border-box!important;max-width:calc(100vw - 20px)!important;max-height:calc(100dvh - 20px)!important;overscroll-behavior:contain;overflow:auto!important}
  :is(#hlgbFullCutChecklist9820,#hlgbJointSimulation9837) :is(fieldset,details,label,.toolbar){min-width:0!important;max-width:100%;box-sizing:border-box}
  :is(#hlgbFullCutChecklist9820,#hlgbJointSimulation9837) :is(input,select,textarea,button){max-width:100%!important;min-width:0!important;box-sizing:border-box;font-size:16px}
  :is(#hlgbFullCutChecklist9820,#hlgbJointSimulation9837) button{min-height:42px;white-space:normal;overflow-wrap:anywhere}
  #appShell .page fieldset{min-inline-size:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}
  #appShell .page fieldset > label{display:block;max-width:100%;min-width:0}

  #modal .modalbox table{display:block;min-width:0!important;width:100%!important;max-width:100%;overflow-x:auto}
  #modal .modalbox :is(th,td){min-width:74px;overflow-wrap:anywhere}
  #appShell .page :is(.panel,.card,.grid,.form-grid,.cards)>*{min-width:0;max-width:100%;box-sizing:border-box}
  #appShell .page :is(.panel,.card) :is(img,svg,canvas,video){max-width:100%;height:auto}
  #appShell .page .separation-row{grid-template-columns:repeat(2,minmax(0,1fr));min-width:0;max-width:100%;box-sizing:border-box}
  #appShell .page .separation-row :is(.sep-main-text,.sep-status,.sep-action){min-width:0;max-width:100%;overflow-wrap:anywhere}
  #appShell .page .separation-row .sep-action{grid-column:1/-1;grid-row:auto}
  @media(max-width:360px){#appShell .page .cards{grid-template-columns:minmax(0,1fr)}#appShell .page .separation-row{grid-template-columns:minmax(0,1fr)}}
  /* Account for both nav and assistant; don't hide controls or change their handlers. */
  #appShell main{padding-bottom:calc(164px + env(safe-area-inset-bottom))!important}
  #hlgbAssistantMobileFab9250{box-sizing:border-box;max-width:calc(100vw - 24px);min-width:0!important}

  #appShell .page :is(.grid,.form-grid){grid-template-columns:minmax(0,1fr)!important}
  #appShell .page :is(input,select,textarea){font-size:16px!important;max-width:100%!important;box-sizing:border-box}
  #appShell .page button{min-height:42px;max-width:100%;touch-action:manipulation;white-space:normal;overflow-wrap:anywhere;box-sizing:border-box}
  #appShell .page :is(details,summary,label,article){min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}
  #appShell .page .toolbar > label{flex:1 1 min(100%,180px)}
  #appShell .page label > :is(input:not([type=checkbox]):not([type=radio]),select,textarea){min-width:0!important;max-width:100%;box-sizing:border-box}
  #appShell .page .panel > details{max-width:100%;min-width:0}
  #hlgbMobileSheetLinks9513 .hlgb-mobile-no-results9513{padding:12px 6px;color:#66535d;overflow-wrap:anywhere}
  #appShell .page :is(table,.table){display:block;min-width:0!important;width:100%!important;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
  #appShell .page :is(table,.table) :is(th,td){white-space:normal;min-width:74px;vertical-align:top}
  #appShell .page #hlgbDgCards{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px!important}
  #appShell .page #hlgbDgCards .card{min-width:0!important;width:auto!important;padding:10px!important}
  #appShell .page #hlgbDgCards .card strong{font-size:23px;overflow-wrap:anywhere}
  #appShell .page #hlgbDgBody .hlgb-dg-actions{display:flex;flex-wrap:wrap;gap:6px}
  #appShell .page #hlgbDgBody .hlgb-dg-actions button{min-height:40px}
  /* Keep source nav available to existing permission-aware actions but outside layout.
     The mobile menu is an independent body-level sheet, immune to appShell stacking/clipping. */
  #appShell #nav{display:block!important;position:fixed!important;left:-110vw!important;top:0!important;bottom:0!important;width:280px!important;max-width:280px!important;transform:none!important;visibility:hidden!important;pointer-events:none!important;overflow:hidden!important}
  body.hlgb-mobile-nav-open9512 #appShell #nav{left:-110vw!important;transform:none!important;visibility:hidden!important;pointer-events:none!important}
  #hlgbMobileBackdrop9512,#hlgbMobileNavClose9512{display:none!important;pointer-events:none!important}
  #hlgbMobileNav9250{display:grid!important;position:fixed!important;left:8px!important;right:8px!important;bottom:calc(8px + env(safe-area-inset-bottom))!important;grid-template-columns:repeat(5,minmax(0,1fr))!important;z-index:12002!important;background:#fffffff5;border:1px solid #eadde4;border-radius:16px;padding:5px;box-shadow:0 8px 24px #0003}
  #hlgbMobileNav9250 button{min-width:0!important;min-height:50px!important;padding:5px 2px!important;font-size:11px!important;line-height:1.3!important;touch-action:manipulation}
  /* The fixed navigation must never cover a login or an editor's save/close controls. */
  body.hlgb-mobile-overlay-blocked9948 :is(#hlgbMobileNav9250,#hlgbAssistantMobileFab9250),
  body:has(#modal.show) :is(#hlgbMobileNav9250,#hlgbAssistantMobileFab9250){display:none!important;pointer-events:none!important}
  body.hlgb-mobile-overlay-blocked9948 #hlgbMobileSheet9513,
  body:has(#modal.show) #hlgbMobileSheet9513{display:none!important;pointer-events:none!important}
  #appShell .page .hlgb-team-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))!important;min-width:0}
  #appShell .page .hlgb-team-card{min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}
  #appShell .page .hlgb-team-line{flex-wrap:wrap;min-width:0}
  #appShell .page .hlgb-team-line > *{min-width:0;max-width:100%;overflow-wrap:anywhere}
  #modal .hlgb-assistant-modal{box-sizing:border-box!important;max-height:calc(100dvh - 8px)!important;max-width:100%!important;overflow:auto!important;overscroll-behavior:contain}
  #modal .hlgb-assistant-input{grid-template-columns:minmax(0,1fr) auto!important;min-width:0}
  #modal .hlgb-assistant-input > *{min-width:0;max-width:100%;box-sizing:border-box}
  #modal :is(.hlgb-assistant-examples,.hlgb-assistant-quick9250,#hlgbAssistantVoiceControls){grid-template-columns:repeat(2,minmax(0,1fr))!important}
  #modal #hlgbEvidenceQuery9655 :is(input,select,textarea,button){max-width:100%!important;min-width:0!important;box-sizing:border-box}
  @media (max-width:360px){#modal .hlgb-assistant-input{grid-template-columns:minmax(0,1fr)!important}}

  #hlgbMobileMenu9512[aria-expanded="true"]{background:#f3dbe5!important}
  #hlgbMobileSheet9513{display:none;position:fixed!important;inset:0!important;z-index:2147483000!important;box-sizing:border-box!important;padding:calc(8px + env(safe-area-inset-top)) 8px calc(8px + env(safe-area-inset-bottom))!important;background:rgba(19,11,21,.62)!important;align-items:flex-end;justify-content:center;pointer-events:auto}
  body.hlgb-mobile-sheet-open9513 #hlgbMobileSheet9513{display:flex!important}
  body.hlgb-mobile-sheet-open9513{overflow:hidden!important}
  #hlgbMobileSheetPanel9513{display:flex;flex-direction:column;width:100%;max-width:560px;max-height:90dvh;min-height:140px;background:#fff;color:#30232c;border-radius:22px 22px 16px 16px;box-sizing:border-box;overflow:hidden;box-shadow:0 15px 55px #0006}
  #hlgbMobileSheetHeader9513{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;background:#f7eff4;flex:0 0 auto}
  #hlgbMobileSheetHeader9513 strong{font-size:19px}
  #hlgbMobileSheetClose9513{font-size:15px;min-height:44px;min-width:86px;padding:9px 12px;border-radius:12px;border:1px solid #a87991;background:#fff;color:#57293f;font-weight:700;touch-action:manipulation}
  #hlgbMobileSheetSearch9513{display:block;margin:12px 14px 4px;width:calc(100% - 28px);min-height:46px;border:1px solid #bca5b1;border-radius:12px;padding:9px 12px;box-sizing:border-box;font-size:16px}
  #hlgbMobileSheetLinks9513{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:8px 14px 20px}
  #hlgbMobileSheetLinks9513 .hlgb-mobile-section9513{font-size:12px;line-height:1.4;text-transform:uppercase;letter-spacing:.05em;color:#815e70;font-weight:700;margin:15px 0 6px}
  #hlgbMobileSheetLinks9513 .hlgb-mobile-link9513{display:block;width:100%;min-height:48px;text-align:left;background:#fff;color:#34232c;border:1px solid #eee0e7;border-radius:12px;margin:5px 0;padding:10px 12px;font-size:15px;font-weight:600;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation}
  #hlgbMobileSheetLinks9513 .hlgb-mobile-link9513:active{background:#f2e3eb}
  #hlgbMobileSheetLinks9513 .hlgb-mobile-link9513[aria-current="page"]{border-color:#a87991;background:#f7eff4;font-weight:800}
  @media (max-width:360px){#hlgbMobileSheetHeader9513{gap:6px;padding:10px 12px}#hlgbMobileSheetHeader9513 strong{font-size:17px}#hlgbMobileNav9250 button{font-size:10px!important}}
  @media (max-height:440px){#hlgbMobileSheetPanel9513{max-height:calc(100dvh - 18px);min-height:0}#hlgbMobileSheetHeader9513{padding:6px 12px}#hlgbMobileSheetSearch9513{margin-top:4px;min-height:40px}}
  #hlgbMobileSheetLinks9513 .hlgb-mobile-link9513[hidden],#hlgbMobileSheetLinks9513 .hlgb-mobile-section9513[hidden]{display:none!important}
  #hlgbMobileSheetLinks9513 .hlgb-mobile-message9513{padding:20px 8px;font-size:14px;color:#66535d}

}
@media (min-width:701px){
 #hlgbMobileSheet9513,#hlgbMobileMenu9512{display:none!important}
}
@media (prefers-reduced-motion:reduce){#hlgbMobileSheetPanel9513{transition:none!important}}

`;
function style(){
 if(document.getElementById(STYLE_ID))return;
 const st=document.createElement('style');st.id=STYLE_ID;st.textContent=css;
 (document.head||document.documentElement).appendChild(st);
}
function escText9513(v){return String(v??'').replace(/\s+/g,' ').trim()}
let navObserver9853=null,navRefreshPending9853=false;
function stopNavObserver9853(){navObserver9853?.disconnect();navObserver9853=null;navRefreshPending9853=false}
function close(restoreFocus=false){
 stopNavObserver9853();
 const wasOpen=document.body?.classList.contains('hlgb-mobile-sheet-open9513');
 document.body?.classList.remove('hlgb-mobile-sheet-open9513','hlgb-mobile-nav-open9512');
 const menu=document.getElementById('hlgbMobileMenu9512');
 menu?.setAttribute('aria-expanded','false');
 const sheet=document.getElementById('hlgbMobileSheet9513');
 sheet?.setAttribute('aria-hidden','true');
 if(restoreFocus===true&&wasOpen&&menu?.isConnected)menu.focus({preventScroll:true});
}
function normalizeMenu9513(v){return escText9513(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR')}
function matchesMenuQuery9513(text,query){const hay=normalizeMenu9513(text);return normalizeMenu9513(query).split(' ').filter(Boolean).every(word=>hay.includes(word))}
function sourceLabel9513(btn){
 const text=escText9513(btn.getAttribute('aria-label')||btn.textContent||btn.innerText);
 return text.slice(0,100);
}
function directPage10008(node){
 const raw=escText9513(node?.getAttribute('data-page')||'');
 const call=(node?.getAttribute('onclick')||'').match(/^\s*page\(\s*['"]([A-Za-z][A-Za-z0-9_-]*)['"]\s*,\s*this\s*\)\s*;?\s*$/);
 return /^[A-Za-z][A-Za-z0-9_-]*$/.test(raw)?raw:call?.[1]||'';
}
function permittedPage10008(id){try{return !!id&&window.__HLGB_AUTH_READY===true&&typeof window.canOpenPage==='function'&&window.canOpenPage(id)===true}catch(_){return false}}
function isLink9513(node){
 if(!node||node.disabled||node.matches(':disabled')||node.closest('[inert]')||node.id==='hlgbMobileNavClose9512')return false;
 if(node.closest('.nav-group-title'))return false;
 if(node.getAttribute('aria-hidden')==='true'||node.hidden||node.style?.display==='none'||node.getAttribute('aria-disabled')==='true')return false;
 const id=directPage10008(node),authorized=permittedPage10008(id);
 if(id&&typeof window.canOpenPage==='function'&&window.__HLGB_AUTH_READY===true&&!authorized)return false;
 const nav=document.getElementById('nav');for(let p=node;p&&p!==nav;p=p.parentElement){
  if(p.hidden||p.getAttribute('aria-hidden')==='true'||p.style?.display==='none')return false;
  if(window.getComputedStyle?.(p)?.display==='none'){
   // Only bypass the canonical collapsed submenu's CSS, never a permission flag or unknown hidden ancestor.
   const collapsed=p!==node&&p.matches('.nav-submenu')&&p.parentElement?.matches('.nav-group')&&!p.parentElement.classList.contains('open')&&authorized;
   if(!collapsed)return false;
  }
 }
 return node.matches('button,a')&&!!sourceLabel9513(node);
}
function groupToggle9514(source){
 const group=source.closest('.nav-group');if(!group)return false;
 // Only recognize a real group control with a controlled submenu, not a
 // page action. Hidden descendants remain governed by the source nav.
 const controlId=source.getAttribute('aria-controls');
 if(controlId){const target=document.getElementById(controlId);if(target&&group.contains(target)&&target.querySelector('button,a'))return true}
 const sibling=source.nextElementSibling;
 return source.parentElement===group&&!!sibling?.querySelector('button,a');
}
function renderLinks9513(){
 const root=document.getElementById('hlgbMobileSheetLinks9513');
 if(!root)return;
 root.replaceChildren();
 const nav=document.getElementById('nav');
 const sources=nav?[...nav.querySelectorAll('button,a')].filter(isLink9513):[];
 const groups=new Map(),sections=[];
 for(const source of sources){
  const grp=source.closest('.nav-group');
  const raw=grp?.querySelector('.nav-group-title')?.textContent||'Acesso rápido';
  const label=escText9513(raw).slice(0,90)||'Outras áreas';
  const key=grp||'root';
  if(!groups.has(key)){const section={name:label,items:[]};groups.set(key,section);sections.push(section)}
  groups.get(key).items.push({source,label:sourceLabel9513(source)});
 }
 for(const section of sections){
  const title=document.createElement('div');
  title.className='hlgb-mobile-section9513';title.textContent=section.name;root.appendChild(title);
  for(const item of section.items){
   const b=document.createElement('button');b.type='button';b.className='hlgb-mobile-link9513';
   b.textContent=item.label;b.setAttribute('data-hlgb-mobile-text9513',(section.name+' '+item.label).toLowerCase());
   if(item.source.getAttribute('aria-current')==='page'||item.source.classList.contains('active'))b.setAttribute('aria-current','page');
   const groupControl=groupToggle9514(item.source);if(groupControl)b.setAttribute('aria-expanded',item.source.getAttribute('aria-expanded')==='true'||!!item.source.nextElementSibling&&[...item.source.nextElementSibling.querySelectorAll('button,a')].some(isLink9513)?'true':'false');
   b.addEventListener('click',()=>{
    if(!item.source.isConnected||!document.getElementById('nav')?.contains(item.source)||!isLink9513(item.source)||window.__HLGB_AUTH_READY===false){renderLinks9513();filterLinks9513(document.getElementById('hlgbMobileSheetSearch9513')?.value||'');return}
    if(groupControl){
     const query=document.getElementById('hlgbMobileSheetSearch9513')?.value||'';
     try{item.source.click()}catch(e){console.warn('[HLGB mobile v95.14] group action',e);return}
     if(window.__HLGB_AUTH_READY===false){close();return}
     renderLinks9513();filterLinks9513(query);
     const again=[...root.querySelectorAll('.hlgb-mobile-link9513')].find(x=>!x.hidden&&x.textContent===item.label&&x.hasAttribute('aria-expanded'));again?.focus({preventScroll:true});return;
    }
    close();
    try{item.source.click()}catch(e){console.warn('[HLGB mobile v95.14] menu action',e)}
   });
   root.appendChild(b);
  }
 }
 if(!sources.length){
  const warning=document.createElement('div');warning.className='hlgb-mobile-message9513';
  warning.textContent='O menu ainda não terminou de carregar. Feche e abra novamente depois do login.';
  root.appendChild(warning);
 }
}
function filterLinks9513(value){
 const root=document.getElementById('hlgbMobileSheetLinks9513');if(!root)return;
 const query=normalizeMenu9513(value);root.querySelector('.hlgb-mobile-no-results9513')?.remove();
 let segment=null,visible=0;
 for(const node of root.children){
  if(node.classList.contains('hlgb-mobile-section9513')){segment={header:node,count:0};node.hidden=false;continue}
  if(!node.classList.contains('hlgb-mobile-link9513'))continue;
  const match=matchesMenuQuery9513(node.getAttribute('data-hlgb-mobile-text9513'),query);
  node.hidden=!match;if(match){visible++;if(segment)segment.count++}
 }
 for(const node of root.querySelectorAll('.hlgb-mobile-section9513')){
  let sibling=node.nextElementSibling,any=false;
  while(sibling&&!sibling.classList.contains('hlgb-mobile-section9513')){
   if(sibling.classList.contains('hlgb-mobile-link9513')&&!sibling.hidden){any=true;break}
   sibling=sibling.nextElementSibling;
  }
  node.hidden=!any;
 }
 if(query&&!visible){const m=document.createElement('div');m.className='hlgb-mobile-no-results9513';m.setAttribute('role','status');m.textContent='Nenhuma área encontrada. Tente outro termo.';root.appendChild(m)}
}
function observeNav9853(){
 stopNavObserver9853();
 const nav=document.getElementById('nav');
 if(!nav||typeof MutationObserver!=='function')return;
 const observer=new MutationObserver(()=>{
  if(navRefreshPending9853)return;
  navRefreshPending9853=true;
  queueMicrotask(()=>{
   if(navObserver9853!==observer)return;
   navRefreshPending9853=false;
   if(!document.body?.classList.contains('hlgb-mobile-sheet-open9513'))return;
   if(window.__HLGB_AUTH_READY===false){close();return}
   const root=document.getElementById('hlgbMobileSheetLinks9513'),search=document.getElementById('hlgbMobileSheetSearch9513');
   const active=document.activeElement,hadLinkFocus=!!root?.contains(active),scroll=root?.scrollTop||0;
   const previous=hadLinkFocus?active.getAttribute('data-hlgb-mobile-text9513'):null;
   renderLinks9513();filterLinks9513(search?.value||'');
   if(root)root.scrollTop=scroll;
   if(hadLinkFocus){
    const matches=[...root.querySelectorAll('.hlgb-mobile-link9513')].filter(el=>!el.hidden&&el.getAttribute('data-hlgb-mobile-text9513')===previous);
    (matches.length===1?matches[0]:search)?.focus({preventScroll:true});
   }
  });
 });
 navObserver9853=observer;
 observer.observe(nav,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden','disabled','aria-disabled','aria-hidden','aria-current','aria-expanded','aria-label','aria-controls']});
}
function open(){
 if(updateOverlay9948()||!window.matchMedia?.('(max-width:700px)').matches)return;
 install();
 renderLinks9513();
 const search=document.getElementById('hlgbMobileSheetSearch9513');
 if(search)search.value='';
 filterLinks9513('');
 document.body?.classList.remove('hlgb-mobile-nav-open9512');
 document.body?.classList.add('hlgb-mobile-sheet-open9513');
 document.getElementById('hlgbMobileMenu9512')?.setAttribute('aria-expanded','true');
 document.getElementById('hlgbMobileSheet9513')?.setAttribute('aria-hidden','false');
 document.getElementById('hlgbMobileSheetClose9513')?.focus({preventScroll:true});
 observeNav9853();
}
function toggle(){
 if(document.body?.classList.contains('hlgb-mobile-sheet-open9513'))close(true);
 else open();
}
let overlayObserver9948=null,overlayTargets9948=[],overlayReplacementObserver9968=null;
const overlayIds10007=['loginScreen','modal','hlgbHubEditor9270','hlgbFullCutChecklist9820','hlgbJointSimulation9837'];
const overlayNodes10007=()=>overlayIds10007.map(id=>document.getElementById(id)).filter(Boolean);
function updateOverlay9948(){
 const shown=node=>!!node&&window.getComputedStyle(node).display!=='none'&&window.getComputedStyle(node).visibility!=='hidden'&&!node.hidden;
 const blocked=window.__HLGB_AUTH_READY===false||overlayNodes10007().some(shown);
 document.body?.classList.toggle('hlgb-mobile-overlay-blocked9948',blocked);
 if(blocked&&document.body?.classList.contains('hlgb-mobile-sheet-open9513'))close(false);
 return blocked;
}
function observeOverlay9948(){
 if(typeof MutationObserver!=='function')return;
 // The modal can be replaced rather than have its class changed. Observe only child-list changes; the identity comparison avoids style recalculation for unrelated changes.
 if(!overlayReplacementObserver9968&&document.body){overlayReplacementObserver9968=new MutationObserver(()=>{const next=overlayNodes10007();if(next.length!==overlayTargets9948.length||next.some((node,i)=>node!==overlayTargets9948[i])){observeOverlay9948();updateOverlay9948()}});overlayReplacementObserver9968.observe(document.body,{childList:true,subtree:true})}
 const targets=overlayNodes10007();
 if(targets.length===overlayTargets9948.length&&targets.every((node,i)=>node===overlayTargets9948[i]))return;
 overlayObserver9948?.disconnect();overlayTargets9948=targets;overlayObserver9948=new MutationObserver(updateOverlay9948);
 for(const node of targets)overlayObserver9948.observe(node,{attributes:true,attributeFilter:['class','style','hidden','aria-hidden']});
}
function install(){
 style();if(!document.body)return;
 observeOverlay9948();updateOverlay9948();
 // Remove only obsolete menu decoration, never a business record or pending WAL.
 document.getElementById('hlgbMobileBackdrop9512')?.remove();
 document.getElementById('hlgbMobileNavClose9512')?.remove();
 if(!document.getElementById('hlgbMobileSheet9513')){
  const sheet=document.createElement('div');sheet.id='hlgbMobileSheet9513';
  sheet.setAttribute('role','presentation');sheet.setAttribute('aria-hidden','true');
  sheet.innerHTML='<div id="hlgbMobileSheetPanel9513" role="dialog" aria-modal="true" aria-label="Menu do HLGB">'+
    '<div id="hlgbMobileSheetHeader9513"><strong>Menu do HLGB</strong>'+
    '<button type="button" id="hlgbMobileSheetClose9513" aria-label="Fechar menu">✕ Fechar</button></div>'+
    '<input id="hlgbMobileSheetSearch9513" type="search" autocomplete="off" placeholder="Buscar uma área..." aria-label="Buscar área do sistema">'+
    '<div id="hlgbMobileSheetLinks9513"></div></div>';
  sheet.addEventListener('click',e=>{if(e.target===sheet)close(true)});
  sheet.querySelector('#hlgbMobileSheetClose9513').addEventListener('click',()=>close(true));
  sheet.querySelector('#hlgbMobileSheetSearch9513').addEventListener('input',e=>filterLinks9513(e.target.value));
  document.body.appendChild(sheet);
 }
 const bottom=document.getElementById('hlgbMobileNav9250');
 if(bottom&&!document.getElementById('hlgbMobileMenu9512')){
  const btn=document.createElement('button');btn.id='hlgbMobileMenu9512';btn.type='button';
  btn.innerHTML='☰<br>Menu';btn.setAttribute('aria-label','Abrir menu completo');
  btn.setAttribute('aria-controls','hlgbMobileSheetPanel9513');btn.setAttribute('aria-expanded','false');
  btn.addEventListener('click',toggle);bottom.appendChild(btn);
 }
}
document.addEventListener('keydown',e=>{
 if(!document.body?.classList.contains('hlgb-mobile-sheet-open9513'))return;
 if(e.key==='Escape'){e.preventDefault();close(true);return}
 if(e.key!=='Tab')return;
 const panel=document.getElementById('hlgbMobileSheetPanel9513');if(!panel)return;
 const nodes=[...panel.querySelectorAll('button,input,a[href]')].filter(x=>!x.disabled&&!x.hidden&&x.getClientRects().length);
 if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1],active=document.activeElement;
 if(e.shiftKey&&(active===first||!panel.contains(active))){e.preventDefault();last.focus()}
 else if(!e.shiftKey&&(active===last||!panel.contains(active))){e.preventDefault();first.focus()}
});
window.addEventListener?.('resize',()=>{if(window.innerWidth>700)close()});
window.addEventListener?.('hlgb:authenticated',()=>{close();updateOverlay9948();setTimeout(install,100)});
window.addEventListener?.('hlgb:logout',()=>{close();updateOverlay9948();document.getElementById('hlgbMobileSheetLinks9513')?.replaceChildren();const search=document.getElementById('hlgbMobileSheetSearch9513');if(search)search.value=''});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
setTimeout(install,800);setTimeout(install,2600);setTimeout(install,6000);
window.hlgbMobileFriendly9512={version:V,install,open,close,matchesMenuQuery:matchesMenuQuery9513,updateOverlay:updateOverlay9948};
console.info('[HLGB] v'+V+' menu mobile independente do appShell; nenhuma operação de negócio alterada');
})();