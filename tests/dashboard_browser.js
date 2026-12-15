const $=id=>document.getElementById(id);
function check(ok,msg){if(!ok)throw Error(msg)}
function change(id,value,type='change'){
  $(id).value=value;$(id).dispatchEvent(new Event(type,{bubbles:true}));
}
function page(slug){
  location.hash=slug;window.dispatchEvent(new Event('hashchange'));
  check(document.querySelector('nav [aria-current]').hash==='#'+slug,'navigation '+slug);
  check(document.documentElement.scrollWidth<=innerWidth+2,'débordement '+slug);
}
try{
  page('apercu');
  check(document.querySelectorAll('.metric').length===4,'indicateurs');
  check(document.querySelector('.ring strong').textContent==='579','alertes');
  document.querySelector('[data-seg=internet]').click();
  check($('segments').textContent.includes('Fibre'),'segment');
  change('contract','Two year');
  check(document.querySelector('.ring strong').textContent==='0','contrat 2 ans');
  change('threshold','0','input');
  check(document.querySelector('.ring strong').textContent==='336','seuil nul');
  $('reset').click();page('clients');
  change('group','miss');
  check($('list').textContent.includes('sur 81'),'départs manqués');
  document.querySelector('[data-client]').click();check($('modal').open,'profil');
  $('dismiss').click();document.querySelector('[data-move="1"]').click();
  check($('list').textContent.includes('21 à 40'),'pagination');
  change('search','absent','input');check($('export').disabled,'recherche vide');
  $('reset').click();page('performances');
  check($('view').textContent.includes('0,841'),'roc');
  document.querySelector('[data-curve=cal]').click();
  check($('view').textContent.includes('calibration idéale'),'calibration');
  page('simulation');
  check($('simResults').textContent.includes('73 départs'),'ciblage');
  change('model','2');check($('simResults').textContent.includes('78 départs'),'forêt');
  change('cap','0','input');check($('export').disabled,'budget nul');
  change('cap','200','input');check($('simResults').textContent.includes('141 départs'),'capacité');
  page('prediction');check($('result').textContent.includes('0,121'),'score individuel');
  $('individual').requestSubmit();page('suivi');
  check($('view').textContent.includes('Profil individuel'),'activité');
  $('purge').click();check(!$('purge'),'purge');
  document.body.dataset.test='ok';
}catch(e){document.body.dataset.test='erreur '+e.message}
