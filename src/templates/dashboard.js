(()=>{
'use strict';
const $=id=>document.getElementById(id);
const db=JSON.parse($('payload').textContent);
const data=db.rows.map(([id,contract,internet,tenure,actual,scores],i)=>({id,contract,internet,tenure,actual,scores,i}));
const glyphs={
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  chart:'M3 3v18h18M7 15l4-5 4 3 6-8',
  users:'M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a3.5 3.5 0 0 1 0 7M22 21v-2a5 5 0 0 0-4-5',
  spark:'M10 3c0 6 3 9 8 9-5 0-8 3-8 9 0-6-3-9-8-9 5 0 8-3 8-9ZM19 2v6m-3-3h6',
  sim:'M4 3h16v18H4zM8 7h8M8 12h.2M12 12h.2M16 12h.2M8 16h.2M12 16h.2M16 16h.2',
  pulse:'M2 12h5l3-9 4 18 3-9h5',exit:'M10 21H4V3h6M9 12h12m-5-5 5 5-5 5',
  target:'M21 12a9 9 0 1 1-9-9M16 12a4 4 0 1 1-4-4M12 12l9-9m-4 0v4h4',
  check:'M21 11v1a9 9 0 1 1-5-8M8 11l4 4 9-10',download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.7 2.45C12 12.5 12 13 12 14m0 3h.01'
};
const pages={
  apercu:['Vue d’ensemble','grid','Résiliations observées sur le jeu de test Telco'],
  performances:['Performances','chart','Comparaison des modèles sur les mêmes clients'],
  clients:['Clients','users','Profils historiques avec identifiants fictifs'],
  prediction:['Prédiction','spark','Régression logistique de référence calculée dans ce navigateur'],
  simulation:['Simulation','sim','Ciblage à nombre de contacts limité sur le test historique'],
  suivi:['Suivi du modèle','pulse','Contrôles de qualité et activité de la session locale']
};
const ico=k=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[k]}"/></svg>`;
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(v,n=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:n});
const dec=(v,n=3)=>Number.isFinite(v)?v.toFixed(n).replace('.',','):'N/D';
const pct=v=>Number.isFinite(v)?fmt(100*v,1)+' %':'N/D';
const money=v=>fmt(v,2)+' €';
const names={'Month-to-month':'Mensuel','One year':'1 an','Two year':'2 ans','Fiber optic':'Fibre optique','No':'Sans Internet'};
const label=v=>esc(Object.hasOwn(names,v)?names[v]:v);
const options=arr=>arr.map(([k,t])=>`<option value="${esc(k)}">${esc(t)}</option>`).join('');
const head=(t,s='',b='')=>`<div class="between head"><div><h2>${t}</h2>${s?`<p>${s}</p>`:''}</div>${b}</div>`;
const row=(l,r)=>`<div class="row"><span>${l}</span><span>${r}</span></div>`;
const to=(k,s)=>`<button class="link" data-to="${k}">${s} ›</button>`;
const colors=['#087858','#e99443','#7366ba'];
const dot=(i=0)=>`<i class="dot" style="background:${colors[i]||'#98aaa2'}"></i>`;
const badge=(s,w=false)=>`<span class="badge ${w?'warn':''}">${esc(s)}</span>`;
const card=(t,v,s,k)=>`<div class="metric"><div class="metricHead">${t}<span class="tile">${ico(k)}</span></div><b>${v}</b><p>${s}</p></div>`;
const table=(cols,lines,caption)=>`<div class="wrap" tabindex="0" role="region" aria-label="${esc(caption)}"><table><caption class="sr">${esc(caption)}</caption><thead><tr>${cols.map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${lines.map(line=>`<tr>${line.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const pills=(key,items,val)=>`<div class="pills">${items.map(([k,v])=>`<button data-${key}="${k}" aria-pressed="${k===val}">${v}</button>`).join('')}</div>`;
let view='apercu',rows=[],rank=[],seg='contract',curve='roc',q='',order='desc',group='all',page=0;
let cap=100,cost=2,offer=10,success=15,margin=120,session=[],batch=[];
const model=()=>+$('model').value, cut=()=>+$('threshold').value/100;
const total=list=>list.reduce((sum,r)=>sum+r.actual,0);
const sorted=(list,i)=>[...list].sort((a,b)=>b.scores[i]-a.scores[i]);
const score=r=>r.scores[model()], flag=r=>score(r)>=cut();
function stats(list,i=model()){
  const n=list.length,real=total(list),alerts=list.filter(r=>r.scores[i]>=cut()),k=alerts.length,tp=total(alerts);
  return {n,real,k,tp,fp:k-tp,tn:n-real-k+tp,fn:real-tp,precision:tp/k,recall:tp/real,rate:real/n};
}
function download(name,headers,values){
  const quote=v=>{
    let s=String(v??'');
    if(typeof v==='string'&&/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  const csv=[headers,...values].map(line=>line.map(quote).join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.download=name+'.csv';link.href=url;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
  $('status').textContent=`${values.length} lignes exportées.`;
}
function exportHistory(){
  const list=view==='clients'?filtered():view==='simulation'?rank.slice(0,cap):rank;
  download('telco-'+view,['client','contrat','internet','anciennete_mois','modele','score','seuil','alerte','depart_reel'],
    list.map(r=>[r.id,r.contract,r.internet,r.tenure,db.models[model()],score(r),cut(),+flag(r),r.actual]));
}
// Courbes mises à l'échelle de la sélection, sans lissage des observations.
function plot(series,n=0){
  const ticks=[0,.25,.5,.75,1],xs=n?[...new Set(ticks.map(t=>Math.round(t*n)))]:ticks;
  const path=pts=>pts.map(([x,y],i)=>`${i?'L':'M'}${(100*x).toFixed(3)},${(100-100*y).toFixed(3)}`).join('');
  return `<div class="plot">
    ${ticks.map(t=>`<span class="tick y" style="bottom:${t*100}%">${pct(t)}</span>`).join('')}
    ${xs.map(t=>`<span class="tick x" style="left:${100*t/(n||1)}%">${n?fmt(t):pct(t)}</span>`).join('')}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#20b882" stop-opacity=".24"/><stop offset="1" stop-color="#20b882" stop-opacity=".015"/></linearGradient></defs>
    ${ticks.map(t=>`<path vector-effect="non-scaling-stroke" stroke="#dbe5e0" stroke-dasharray="3 4" d="M0 ${100*t}H100"/>`).join('')}
    ${series.map(([pts,i])=>{
      const d=path(pts);
      return (n&&i===0?`<path fill="url(#wash)" d="${d} L100,100H0Z"/>`:'')+
       `<path vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke="${colors[i]||'#98aaa2'}" fill="none" stroke-width="${i<0?1.6:2.6}" ${i<0?'stroke-dasharray="6 6"':''} d="${d}"/>`;
    }).join('')}</svg></div>`;
}
function gains(initial){
  const out=$('gains'),n=rank.length,p=total(rank),hits=[0];
  if(!p){out.innerHTML='<p class="note">Aucun départ dans ce groupe. Le rappel ne peut pas être calculé.</p>';return}
  for(const r of rank)hits.push(hits.at(-1)+r.actual);
  out.innerHTML=plot([[hits.map((v,i)=>[i/n,v/p]),0],[[[0,0],[1,1]],-1]],n)+'<p class="axis">Nombre de clients ciblés</p>';
  const chart=out.querySelector('.plot'),pin=document.createElement('div');pin.className='pin';chart.append(pin);
  chart.tabIndex=0;chart.setAttribute('role','slider');chart.setAttribute('aria-label','Part des départs détectés selon le nombre de contacts');
  chart.setAttribute('aria-valuemin',0);chart.setAttribute('aria-valuemax',n);
  let k;
  function show(v){
    k=Math.max(0,Math.min(v,n));const x=k/n,y=hits[k]/p;
    pin.style.left=x*100+'%';
    pin.innerHTML=`<i style="bottom:${y*100}%"></i><span style="${x>.5?'right':'left'}:9px;${y>.6?'top':'bottom'}:${(y>.6?1-y:y)*100}%">${fmt(k)} contacts<br><b>${pct(y)}</b> des départs</span>`;
    chart.setAttribute('aria-valuenow',k);chart.setAttribute('aria-valuetext',`${k} contacts, ${hits[k]} départs sur ${p}`);
  }
  chart.onpointerdown=chart.onpointermove=e=>show(Math.round(n*(e.clientX-chart.getBoundingClientRect().left)/chart.clientWidth));
  chart.onpointerleave=()=>show(initial);
  chart.onkeydown=e=>{
    const v={ArrowLeft:k-1,ArrowRight:k+1,ArrowUp:k+1,ArrowDown:k-1,Home:0,End:n,PageUp:k+10,PageDown:k-10}[e.key];
    if(v!==undefined){e.preventDefault();show(v)}
  };
  show(initial);
}
const clientLink=r=>`<button class="link" data-client="${r.i}">${esc(r.id)}</button>`;
function overview(){
  const m=stats(rows),portion=m.k?100*m.precision:0;
  $('view').innerHTML=`<div class="stats">
    ${card('Clients analysés',fmt(m.n),`Sur ${fmt(data.length)} clients du test`,'users')}
    ${card('Départs observés',fmt(m.real),`<strong>${pct(m.rate)}</strong> de résiliation`,'exit')}
    ${card('Départs détectés',fmt(m.tp),`<strong>${pct(m.recall)}</strong> de rappel`,'target')}
    ${card('Précision',pct(m.precision),`${fmt(m.tp)} départs sur ${fmt(m.k)} alertes`,'check')}</div>
    <div class="split"><section class="panel">${head('Gains cumulés','Départs identifiés selon le nombre de clients ciblés',to('simulation','Simuler'))}
    <div class="legend"><span>${dot()}Ciblage par score</span><span>${dot(-1)}Ciblage aléatoire moyen</span></div><div id="gains"></div></section>
    <section class="panel">${head('Qualité des alertes','Au seuil de '+dec(cut(),2))}
    <div class="ring" style="background:${m.k?`conic-gradient(var(--green) ${portion}%,var(--amber) 0)`:'#e1e9e5'}"><div><strong>${fmt(m.k)}</strong><small>Alertes émises</small></div></div>
    ${row(dot()+'Départs détectés',`<b>${m.tp}</b> · ${pct(m.precision)}`)}${row(dot(1)+'Fausses alertes',`<b>${m.fp}</b> · ${pct(m.fp/m.k)}`)}</section></div>
    <div class="pair"><section class="panel" id="segments"></section>
    <section class="panel">${head('Clients prioritaires','Scores les plus élevés',to('clients','Voir tout'))}
    ${table(['Client','Contrat','Score'],rank.slice(0,5).map(r=>[clientLink(r),label(r.contract),badge(dec(score(r)),flag(r))]),'Scores prioritaires')}</section></div>`;
  gains(m.k);segments();
}
function segments(){
  const tenure=t=>t<=6?'0 à 6 mois':t<=12?'7 à 12 mois':t<=24?'13 à 24 mois':t<=48?'25 à 48 mois':'49 mois et plus';
  const get=r=>seg==='tenure'?tenure(r.tenure):r[seg];
  const keys=seg==='tenure'?[0,7,13,25,49].map(tenure):seg==='contract'?['Month-to-month','One year','Two year']:['Fiber optic','DSL','No'];
  $('segments').innerHTML=head('Taux de résiliation','Départs observés par segment',pills('seg',[['contract','Contrat'],['internet','Internet'],['tenure','Ancienneté']],seg))+
    [...new Set([...keys,...rows.map(get)])].map(key=>{
      const g=stats(rows.filter(r=>get(r)===key));
      return !g.n?'':row(`${label(key)} <small>(${g.real}/${g.n})</small>`,`<b>${pct(g.rate)}</b>`)+`<div class="track"><i style="width:${g.rate*100}%"></i></div>`;
    }).join('');
}

// Agréger les ex æquo avant le calcul des courbes et de l'aire ROC.
function curves(list,i){
  const ranked=sorted(list,i),p=total(list),neg=list.length-p;
  const roc=[[0,0]],pr=[[0,1]],cal=[],bins=Array.from({length:10},()=>[]);
  let tp=0,area=0,brier=0;
  for(let j=0;j<ranked.length;j++){
    const r=ranked[j],s=r.scores[i];
    tp+=r.actual;brier+=(s-r.actual)**2;
    bins[Math.min(9,Math.floor(s*10))].push(r);
    if(s===ranked[j+1]?.scores[i])continue;
    if(p)pr.push([tp/p,tp/(j+1)]);
    if(p&&neg){
      const x=(j+1-tp)/neg,y=tp/p,[prevX,prevY]=roc.at(-1);
      area+=(x-prevX)*(y+prevY)/2;roc.push([x,y]);
    }
  }
  for(const bin of bins)if(bin.length)cal.push([bin.reduce((a,r)=>a+r.scores[i],0)/bin.length,total(bin)/bin.length]);
  return {roc,pr,cal,auc:p&&neg?area:null,brier:brier/list.length,bins};
}
function performanceView(){
  const m=stats(rows), lines=db.models.map((_,i)=>curves(rows,i));
  const controls=pills('curve',[['roc','ROC'],['pr','Précision-rappel'],['cal','Calibration']],curve);
  const title={roc:'Rappel selon le taux de fausses alertes',pr:'Précision selon le rappel',cal:'Départs observés selon le score moyen'}[curve];
  const series=lines.map((l,i)=>[l[curve],i]);
  if(curve!=='pr')series.unshift([[[0,0],[1,1]],-1]);
  const ok=curve==='cal'||(m.real>0&&(curve==='pr'||m.real<m.n));
  const bins=lines[model()].bins,max=Math.max(...bins.map(b=>b.length));
  const variants={median:'Référence pondérée',zero_at_start:'Cumul nul au démarrage',new_customer:'Nouveau client',enriched:'Six variables ajoutées',unweighted:'Sans pondération',enriched_unweighted:'Six variables sans pondération',calibrated:'Référence calibrée',enriched_calibrated:'Six variables et calibration'};
  $('view').innerHTML=`<section class="panel">${head('Comparaison des modèles',`${fmt(rows.length)} clients au seuil de ${dec(cut(),2)}.`)}
    ${table(['Modèle','Alertes','Précision','Rappel','F1','ROC-AUC','Brier ↓'],db.models.map((name,i)=>{
      const s=stats(rows,i);
      return [dot(i)+esc(name),fmt(s.k),pct(s.precision),pct(s.recall),dec(2*s.tp/(2*s.tp+s.fp+s.fn)),dec(lines[i].auc),dec(lines[i].brier)];
    }),'Métriques sur les clients sélectionnés')}</section>
    <div class="split"><section class="panel">${head(title,'',controls)}
    <div class="legend">${db.models.map((name,i)=>`<span>${dot(i)}${esc(name)}</span>`).join('')}</div>
    ${ok?plot(series):'<p>La sélection ne contient pas les classes nécessaires à cette courbe.</p>'}
    <p>${{roc:'La diagonale représente un classement aléatoire.',pr:'Chaque point correspond à un seuil de classement.',cal:'La diagonale représente une calibration idéale. Certaines tranches de 0,10 contiennent peu de clients.'}[curve]}</p></section>
    <section class="panel">${head('Matrice de confusion',esc(db.models[model()]))}<div class="matrix">
    <div><strong>${fmt(m.tn)}</strong>Fidèles sans alerte</div><div><strong>${fmt(m.fp)}</strong>Fausses alertes</div>
    <div><strong>${fmt(m.fn)}</strong>Départs manqués</div><div><strong>${fmt(m.tp)}</strong>Départs détectés</div></div>
    <p class="space">Le seuil modifie les alertes et laisse le classement intact.</p></section></div>
    <section class="panel">${head('Distribution des scores','Nombre de clients par tranche de 0,10. Le trait indique le seuil.')}
    <div class="legend"><span>${dot()}Reste</span><span>${dot(1)}Part</span></div>
    <div class="hist">${bins.map((bin,i)=>{
      const hits=total(bin),rest=bin.length-hits;
      return `<div title="${rest} restent, ${hits} partent"><small>${bin.length}</small><i style="background:var(--amber);height:${hits/max*75}%"></i><i style="background:var(--green);height:${rest/max*75}%"></i><small>${dec(i/10,1)}</small><span class="sr">${rest} restent, ${hits} partent</span></div>`;
    }).join('')}<b style="left:${cut()*100}%"></b></div></section>
    ${db.variants.length?`<section class="panel">${head('Expériences V2',`Validation croisée sur ${fmt(db.variants[0].clients)} clients d’entraînement. Les filtres du test ne s’appliquent pas ici.`)}
    ${table(['Variante','Contacts','Départs ciblés','Rappel à 0,50','ROC-AUC','Brier ↓'],db.variants.map(r=>[esc(variants[r.variant]||r.variant),fmt(r.top_contacts),fmt(r.top_departures),pct(+r.recall_at_05),dec(+r.roc_auc,4),dec(+r.brier,4)]),'Variantes logistiques en validation croisée')}
    <p class="note">Un Brier plus faible indique une erreur quadratique moindre entre les scores et les départs observés. Les variantes V2 restent expérimentales.</p></section>`:''}`;
}
function filtered(){
  const list=rank.filter(r=>r.id.toLowerCase().includes(q.toLowerCase().trim())&&
    ({all:true,alert:flag(r),miss:!flag(r)&&r.actual,false:flag(r)&&!r.actual})[group]);
  return order==='asc'?list.reverse():list;
}
function clients(){
  $('view').innerHTML=`<section class="panel">${head('Profils du test','Ouvrir un client pour comparer ses trois scores.')}
    <div class="inline"><input type="search" id="search" placeholder="Rechercher un client" aria-label="Rechercher un client" value="${esc(q)}">
    <select id="group" aria-label="Décision">${options([['all','Toutes les décisions'],['alert','Alertes'],['miss','Départs manqués'],['false','Fausses alertes']])}</select>
    <select id="order" aria-label="Tri">${options([['desc','Score décroissant'],['asc','Score croissant']])}</select></div>
    <div id="list"></div></section>`;
  $('group').value=group;$('order').value=order;
  $('search').oninput=e=>{q=e.target.value;page=0;clientTable()};
  $('order').onchange=e=>{order=e.target.value;page=0;clientTable()};
  $('group').onchange=e=>{group=e.target.value;page=0;clientTable()};
  clientTable();
}
function clientTable(){
  const list=filtered(),size=20,start=page*size;
  $('export').disabled=!list.length;
  $('list').innerHTML=!list.length?'<div class="note">Aucun résultat avec ces critères. <button class="link" data-clear>Effacer la recherche</button></div>':
    table(['Client','Contrat','Internet','Ancienneté','Score','Décision','Départ réel'],list.slice(start,start+size).map(r=>
    [clientLink(r),label(r.contract),label(r.internet),r.tenure+' mois',dec(score(r)),badge(flag(r)?'Signalé':'Sous le seuil',flag(r)),r.actual?'Oui':'Non']),'Clients historiques')+
    `<div class="between space"><small>${start+1} à ${Math.min(list.length,start+size)} sur ${fmt(list.length)}</small>
    <div class="inline"><button data-move="-1" ${page?'':'disabled'}>Précédent</button><button data-move="1" ${start+size>=list.length?'disabled':''}>Suivant</button></div></div>`;
}
function simulation(){
  cap=Math.min(rows.length,Math.max(1,cap));
  $('view').innerHTML=`<div class="pair"><section class="panel">${head('Capacité de contact','Les clients sont classés par score décroissant.')}
    <label class="field">Nombre de contacts<input id="cap" type="number" value="${cap}" min="1" max="${rows.length}" required></label>
    <label class="field"><span class="sr">Capacité de contact</span><input id="capacity" type="range" min="1" max="${rows.length}" value="${cap}"></label>
    <div class="between"><small>1 client</small><small>${fmt(rows.length)} clients</small></div>
    <div id="simResults" class="space"></div></section>
    <section class="panel">${head('Hypothèses commerciales','Valeurs illustratives à adapter à la campagne.')}
    <div class="fields">
    ${[['cost','Coût par contact (€)',cost],['offer','Offre par client retenu (€)',offer],['success','Départs évités (%)',success],['margin','Marge préservée (€)',margin]].map(([k,t,v])=>`<label>${t}<input id="${k}" type="number" step="0.01" min="0" max="${k==='success'?100:1000000}" required value="${v}"></label>`).join('')}
    </div><div id="estimate" class="space"></div></section>
    </div><section class="panel" id="compareCap"></section>`;
  $('capacity').oninput=e=>{$('cap').value=e.target.value;simulate()};
  for(const key of ['cap','cost','offer','success','margin'])$(key).oninput=simulate;
  simulate();
}
function simulate(){
  const inputs=['cap','cost','offer','success','margin'].map($);
  const invalid=inputs.some(node=>!node.validity.valid);
  $('export').disabled=invalid;
  if(invalid){
    $('estimate').innerHTML='<p class="error">Vérifie les montants, le taux de 0 à 100 % et le nombre de contacts.</p>';
    $('simResults').replaceChildren();$('compareCap').hidden=true;return;
  }
  $('compareCap').hidden=false;
  [cap,cost,offer,success,margin]=inputs.map(node=>node.valueAsNumber);
  $('capacity').value=cap;
  const p=total(rows),hits=total(rank.slice(0,cap)),saved=hits*success/100;
  const spending=cap*cost+saved*offer,net=saved*margin-spending;
  $('simResults').innerHTML=`<h3>${fmt(hits)} départs parmi ${fmt(cap)} clients ciblés</h3>
    ${row('Précision',pct(hits/cap))}${row('Rappel',pct(hits/p))}
    ${row('Départs attendus par tirage aléatoire',fmt(cap*p/rows.length,1))}
    <div id="gains"></div>`;
  gains(cap);
  $('estimate').innerHTML=`<p>Marge nette estimée</p><b class="big">${money(net)}</b>
    ${row('Départs évités estimés',fmt(saved,2))}${row('Coût des contacts',money(cap*cost))}
    ${row('Coût des offres',money(saved*offer))}${row('Budget estimé',money(spending))}
    <div class="note">On suppose que ${pct(success/100)} des départs ciblés seraient évités et que seuls ces clients reçoivent l’offre. La marge nette déduit le budget de la marge préservée. Aucun effet de campagne n’a été mesuré.</div>`;
  $('compareCap').innerHTML=head('Comparaison à nombre de contacts égal',`Les ${fmt(cap)} premiers clients de chaque modèle.`)+
    table(['Modèle','Départs ciblés','Précision','Rappel','Ex æquo à la limite'],db.models.map((name,i)=>{
      const list=sorted(rows,i),h=total(list.slice(0,cap));
      return [esc(name),fmt(h),pct(h/cap),pct(h/p),list[cap-1].scores[i]===list[cap]?.scores[i]?'Oui':'Non'];
    }),'Ciblage à nombre de contacts égal')+'<p>À score égal, l’ordre du jeu de test départage les clients.</p>';
}

const fieldNames={
  customerID:'Identifiant',gender:'Sexe',SeniorCitizen:'Senior',Partner:'En couple',Dependents:'Personnes à charge',
  tenure:'Ancienneté (mois)',PhoneService:'Téléphone',MultipleLines:'Lignes multiples',InternetService:'Internet',
  OnlineSecurity:'Sécurité en ligne',OnlineBackup:'Sauvegarde en ligne',DeviceProtection:'Protection des appareils',
  TechSupport:'Assistance technique',StreamingTV:'TV en streaming',StreamingMovies:'Films en streaming',
  Contract:'Contrat',PaperlessBilling:'Facture électronique',PaymentMethod:'Mode de paiement',
  MonthlyCharges:'Frais mensuels',TotalCharges:'Frais cumulés'
};
const choices={'No':'Non','Yes':'Oui','Male':'Homme','Female':'Femme','No phone service':'Sans téléphone',
  'No internet service':'Sans Internet','Bank transfer (automatic)':'Virement automatique',
  'Credit card (automatic)':'Carte automatique','Electronic check':'Chèque électronique','Mailed check':'Chèque postal'};
function prediction(){
  $('view').innerHTML=`<div class="pair"><section class="panel">${head('Profil individuel','Exemple modifiable du jeu Telco.','<button id="sample" class="link">Autre exemple</button>')}
    <form id="individual"><div class="fields">${db.columns.map(k=>{
      const values=db.spec.categories[k];
      const list=values?Object.keys(values).map(v=>[v,k==='InternetService'&&v==='No'?'Sans Internet':choices[v]||names[v]||v]):k==='SeniorCitizen'?[[0,'Non'],[1,'Oui']]:null;
      const field=list?`<select name="${k}">${options(list)}</select>`:k==='customerID'?
        `<input name="${k}" required maxlength="80" autocomplete="off">`:
        `<input type="number" name="${k}" min="0" step="${k==='tenure'?'1':'any'}" ${k==='TotalCharges'?'placeholder="Médiane si vide"':'required'}>`;
      return `<label>${fieldNames[k]}${field}</label>`;
    }).join('')}</div>
    <button class="primary space" type="submit">${ico('spark')} Calculer le score</button></form>
    </section>
    <div><section class="panel" id="result" aria-live="polite"></section>
    <section class="panel space">${head('Importer un fichier CSV','Jusqu’à 5 000 clients et 5 Mo. Format Telco sans colonne Churn.')}
    <button class="link" id="exampleCSV">${ico('download')} Exemple CSV</button>
    <label class="field space">Choisir un fichier CSV<input id="import" type="file" accept=".csv,text/csv"></label>
    <div id="importStatus" role="status" class="space"></div></section>
    <div class="note">Le traitement reste dans ce navigateur. Les fichiers ne sont pas envoyés au serveur. Fermer ou recharger la page efface la session.</div></div></div><div id="batch"></div>`;
  const form=$('individual');
  let sample=0;
  function setExample(){
    const r=db.examples[sample];
    for(const k of db.columns)form.elements.namedItem(k).value=r[k]??'';
    individual(false);
  }
  function individual(save){
    try{
      const r=predictOne(Object.fromEntries(new FormData(form)));
      if(save)record([r],'Profil individuel');
      $('result').innerHTML=head('Score de résiliation',`${esc(r.id)} · Seuil de 0,50`)+
        `<b class="big">${dec(r.score)}</b><div class="track"><i style="width:${100*r.score}%"></i></div>
        ${badge(r.score>=.5?'Signalé':'Sous le seuil',r.score>=.5)}
        <p>Ce score classe les profils. Il ne représente pas une probabilité calibrée.</p>`+
        (r.imputed?'<p class="note">Frais cumulés absents, remplacés par la médiane d’entraînement.</p>':'');
      if(save)$('result').scrollIntoView({block:'nearest'});
    }catch(e){$('result').innerHTML=`<p class="error">${esc(e.message)}</p>`}
  }
  form.oninput=()=>{$('result').innerHTML=head('Score de résiliation')+'<p>Profil modifié. Recalcule le score pour actualiser le résultat.</p>'};
  form.onsubmit=e=>{e.preventDefault();individual(true)};
  $('sample').onclick=()=>{sample=(sample+1)%db.examples.length;setExample()};
  $('exampleCSV').onclick=()=>download('telco-exemple',db.columns,db.examples.map(r=>db.columns.map(k=>r[k])));
  $('import').onchange=importBatch;
  setExample();renderBatch();
}
// Les entrées invalides sont refusées avant le calcul. Seul le cumul peut être vide.
function predictOne(r){
  const id=String(r.customerID??'').trim();
  if(!id||id.length>80||/[\0-\x1f]/.test(id))throw Error('Identifiant absent ou invalide.');
  let z=db.spec.intercept,imputed=false;
  for(const [key,s] of Object.entries(db.spec.numeric)){
    const raw=String(r[key]??'').trim().replace(',','.');
    let value=Number(raw);
    if(!raw&&key==='TotalCharges'){value=s.fill;imputed=true}
    else if(!/^\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(value)||
      (key==='tenure'&&!Number.isSafeInteger(value))||(key==='SeniorCitizen'&&![0,1].includes(value)))throw Error(`${fieldNames[key]} invalide.`);
    z+=(value-s.mean)/s.scale*s.weight;
  }
  for(const [key,weights] of Object.entries(db.spec.categories)){
    const value=String(r[key]??'').trim();
    if(!Object.hasOwn(weights,value))throw Error(`Catégorie inconnue pour ${fieldNames[key]}. Utilise le format Telco.`);
    z+=weights[value];
  }
  if(!Number.isFinite(z))throw Error('Valeurs hors limites.');
  return {id,score:1/(1+Math.exp(-z)),imputed};
}
function parseCSV(input){
  const text=input.replace(/^\uFEFF/,'').trimEnd(),sep=text.split(/\r?\n/,1)[0].includes(';')?';':',';
  const lines=[];let fields=[],field='',quoted=false,closed=false;
  for(let i=0;i<=text.length;i++){
    const c=text[i];
    if(quoted){
      if(c===undefined)throw Error('Guillemet non fermé.');
      if(c==='"'&&text[i+1]==='"'){field+='"';i++}
      else if(c==='"'){quoted=false;closed=true}
      else field+=c;
    }else if(c===sep||c==='\r'||c==='\n'||c===undefined){
      fields.push(field.trim());field='';closed=false;
      if(fields.length>db.columns.length)throw Error('Trop de colonnes. Retire notamment la cible Churn.');
      if(c!==sep){
        if(fields.length>1||fields[0])lines.push(fields);
        if(lines.length>5001)throw Error('Maximum de 5 000 clients par fichier.');
        fields=[];if(c==='\r'&&text[i+1]==='\n')i++;
      }
    }else if(c==='"'&&!field&&!closed)quoted=true;
    else if(c==='"'||closed)throw Error('Guillemets CSV incorrects.');
    else field+=c;
  }
  const header=lines.shift()||[];
  if(header.length!==db.columns.length||!db.columns.every(k=>header.includes(k)))throw Error('Colonnes incompatibles. Reprends les en-têtes du fichier exemple, sans Churn.');
  if(!lines.length)throw Error('Le fichier ne contient aucun client.');
  const seen=new Set();
  return lines.map((values,i)=>{
    try{
      if(values.length!==header.length)throw Error('Nombre de colonnes incorrect.');
      const r=predictOne(Object.fromEntries(header.map((h,j)=>[h,values[j]])));
      if(seen.has(r.id))throw Error('Identifiant en double.');
      seen.add(r.id);return r;
    }catch(e){throw Error(`Client ${i+1} · ${e.message}`)}
  });
}
async function importBatch(e){
  const input=e.target,file=input.files[0];if(!file)return;
  const target=$('importStatus');input.disabled=true;batch=[];renderBatch();
  target.textContent='Vérification du fichier…';
  try{
    if(file.size>5000000)throw Error('Le fichier dépasse 5 Mo.');
    const list=parseCSV(await file.text());
    if(!target.isConnected)return;
    batch=list.sort((a,b)=>b.score-a.score);record(batch,'Import CSV');
    target.textContent=`${fmt(list.length)} clients traités. Résultats classés ci-dessous.`;
    renderBatch();$('batch').scrollIntoView({block:'start'});
  }catch(err){target.innerHTML=`<p class="error">${esc(err.message)}</p>`}
  finally{input.value='';input.disabled=false}
}
function record(list,source){
  session.unshift({time:new Date().toLocaleTimeString('fr-FR'),source,n:list.length,
    flags:list.filter(r=>r.score>=.5).length,missing:list.filter(r=>r.imputed).length,
    mean:list.reduce((sum,r)=>sum+r.score,0)/list.length});
  session=session.slice(0,20);
}
function renderBatch(){
  $('batch').hidden=!batch.length;
  if(!batch.length){$('batch').replaceChildren();return}
  $('batch').innerHTML=`<section class="panel">${head('Dernier fichier analysé',`${fmt(batch.length)} clients · ${fmt(batch.filter(r=>r.score>=.5).length)} alertes · Aperçu des ${Math.min(batch.length,10)} premiers`,
    `<button id="saveBatch">${ico('download')} Exporter les scores</button>`)}
    ${table(['Rang','Identifiant','Score','Décision','Frais imputés'],batch.slice(0,10).map((r,i)=>[i+1,esc(r.id),dec(r.score,4),badge(r.score>=.5?'Signalé':'Sous le seuil',r.score>=.5),r.imputed?'Oui':'Non']),'Aperçu des scores importés')}</section>`;
  $('saveBatch').onclick=()=>download('predictions-telco',['customerID','score_churn','a_examiner','rang_priorite','version_modele','frais_imputes'],
    batch.map((r,i)=>[r.id,r.score,r.score>=.5?1:0,i+1,db.version,r.imputed?1:0]));
}
function monitoring(){
  const [clean,changed,perf]=db.reports;
  function report(r,name){
    return `<section class="panel">${head(name,`${r.rows} clients de démonstration`,badge(r.alerts.length+' anomalie(s)',r.alerts.length))}
      ${row('Clients signalés',fmt(r.flagged_count))}${row('Score moyen',dec(r.mean_score))}
      ${row('Contrats inconnus',pct(r.quality.Contract.unknown_rate))}
      ${row('Frais cumulés manquants',pct(r.quality.TotalCharges.missing_rate))}
      <div class="note">${r.alerts.length?r.alerts.map(esc).join('<br>'):'Aucune anomalie de qualité signalée sur cet exemple.'}</div></section>`;
  }
  $('view').innerHTML=`<section class="panel">${head('Activité de cette session','Les 20 derniers calculs manuels et imports dans ce navigateur.',to('prediction','Analyser un profil'))}
      ${session.length?table(['Heure','Source','Clients','Alertes','Score moyen','Cumuls imputés'],session.map(b=>[esc(b.time),b.source,fmt(b.n),fmt(b.flags),dec(b.mean),fmt(b.missing)]),'Historique local'):'<p>Aucun calcul enregistré. Un exemple prérempli ne crée pas d’activité.</p>'}
      ${session.length?'<button class="link space" id="purge">Effacer les résultats de la session</button>':''}</section>
    <div class="pair">${report(clean,'Lot de référence')}${report(changed,'Lot volontairement altéré')}</div>
    <section class="panel">${head('Départs vérifiés après prédiction','Exercice de rapprochement sur le lot de référence historique.')}
    <div class="fields">${row('Départs réels',fmt(perf.observed_churn))}${row('Rappel',pct(perf.recall))}
    ${row('Fausses alertes',fmt(perf.confusion_matrix[0][1]))}${row('Précision',pct(perf.precision))}</div>
    <p class="note">Ces lots illustrent le contrôle qualité. Ils ne mesurent ni une activité de production ni les performances des imports. Il faut observer les départs avant de calculer le rappel.</p>
    <p>Version du modèle · ${esc(db.version)}</p></section>`;
  if($('purge'))$('purge').onclick=()=>{session=[];batch=[];monitoring()};
}

function modal(title,body){
  $('modalTitle').textContent=title;$('body').innerHTML=body;
  $('modal').showModal();$('dismiss').focus();
}
function help(){
  modal('Guide de lecture',`<p>Le jeu de test Telco regroupe ${fmt(data.length)} profils historiques. Chaque ligne associe un départ observé et trois scores. Les identifiants affichés sont fictifs.</p>
  <h3>Comment lire les chiffres ?</h3><p>Le rappel mesure la part des départs détectés. La précision mesure la part d’alertes suivies d’un départ. « N/D » indique un calcul impossible, par exemple la précision sans alerte.</p>
  <h3>Qui faut-il contacter ?</h3><p>Le seuil détermine les alertes dans les vues d’analyse. La simulation utilise le nombre de contacts et classe les profils par score décroissant. Les départs détectés ne sont pas des clients retenus.</p>
  <h3>Peut-on anticiper un départ ?</h3><p>Le seuil métier et la capacité à prévoir de futurs départs doivent être vérifiés sur une nouvelle période. Les faibles effectifs rendent certains taux fragiles.</p>
  <h3>Quelles données quittent l’appareil ?</h3><p>Le calcul est local. Le modèle individuel utilise la régression logistique historique au seuil de 0,50. Conserve les exports CSV dans un espace adapté.</p>`);
}
function showClient(r){
  modal(r.id,`<p>${label(r.contract)} · ${label(r.internet)} · ${r.tenure} mois d’ancienneté</p>
  <h3>Scores comparés</h3>${db.models.map((name,i)=>row(esc(name),dec(r.scores[i],4))).join('')}
  <div class="note">Au seuil de ${dec(cut(),2)}, le modèle sélectionné ${flag(r)?'signale':'ne signale pas'} ce client. Dans les données historiques, le client ${r.actual?'a résilié':'est resté'}.</div>`);
}
function reset(){
  $('model').value=db.models.indexOf('Régression logistique');
  $('contract').value='';$('internet').value='';$('threshold').value=50;
  q='';group='all';order='desc';page=0;cap=100;
  render();
}
function render(){
  const showFilters=!['prediction','suivi'].includes(view);
  $('title').textContent=pages[view][0];$('subtitle').textContent=pages[view][2];
  document.title=pages[view][0]+' | Telco';
  $('filters').hidden=!showFilters;$('thresholdBox').hidden=view==='simulation';
  $('value').textContent=dec(cut(),2);
  $('threshold').setAttribute('aria-valuetext',dec(cut(),2));
  $('export').hidden=!showFilters;$('launch').hidden=view==='simulation';
  $('export').innerHTML=ico('download')+(view==='simulation'?'Exporter la cible':'Exporter CSV');
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash==='#'+view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  rows=data.filter(r=>(!$('contract').value||r.contract===$('contract').value)&&(!$('internet').value||r.internet===$('internet').value));
  rank=sorted(rows,model());$('export').disabled=!rows.length;
  $('status').textContent=showFilters?`${rows.length} clients, ${stats(rows).k} alertes.`:pages[view][0];
  if(showFilters&&!rows.length){
    $('view').innerHTML='<div class="panel"><h2>Aucun client dans ce groupe</h2><p>Modifie le contrat ou l’accès Internet.</p><button class="space" data-reset>Réinitialiser les filtres</button></div>';
    return;
  }
  ({apercu:overview,performances:performanceView,clients,prediction,simulation,suivi:monitoring})[view]();
}
function drawer(open){
  document.body.classList.toggle('drawer',open);
  $('open').setAttribute('aria-expanded',String(open));$('veil').hidden=!open;
  $('main').inert=open;$('mobile').inert=open;
  if(open)$('close').focus();else $('open').focus();
}
function route(){
  const key=location.hash.slice(1);
  view=Object.hasOwn(pages,key)?key:'apercu';
  if(document.body.classList.contains('drawer'))drawer(false);
  $('view').classList.remove('enter');
  page=0;render();
  $('main').focus({preventScroll:true});window.scrollTo(0,0);
  void $('view').offsetWidth;
  $('view').classList.add('enter');
}
function navigate(key){
  if(location.hash==='#'+key)route();else location.hash=key;
}
function init(){
  $('nav').innerHTML=Object.entries(pages).map(([k,[title,glyph]],i)=>
    `${i===0?'<small>Analyse</small>':i===3?'<small>Outils</small>':''}
    <a href="#${k}">${ico(glyph)}${title}</a>`).join('');
  $('launch').insertAdjacentHTML('afterbegin',ico('spark'));
  document.querySelector('.end button').insertAdjacentHTML('afterbegin',ico('help'));
  $('model').innerHTML=options(db.models.map((m,i)=>[i,m]));$('model').value=db.models.indexOf('Régression logistique');
  for(const [key,title] of [['contract','Tous les contrats'],['internet','Tous les accès']]){
    $(key).innerHTML=options([['',title],...[...new Set(data.map(r=>r[key]))].sort().map(v=>[v,names[v]||v])]);
  }
  $('source').textContent='Telco Customer Churn · Calcul historique du '+new Date(db.date+'T12:00:00Z').toLocaleDateString('fr-FR',{dateStyle:'long',timeZone:'UTC'});
  for(const key of ['contract','model','internet','threshold'])$(key).addEventListener(key==='threshold'?'input':'change',()=>{page=0;render()});
  $('export').onclick=exportHistory;
  $('dismiss').onclick=()=>$('modal').close();
  $('open').onclick=()=>drawer(true);$('close').onclick=$('veil').onclick=()=>drawer(false);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open&&document.body.classList.contains('drawer'))drawer(false)});
  matchMedia('(max-width:1080px)').addEventListener('change',()=>{if(document.body.classList.contains('drawer'))drawer(false)});
  document.addEventListener('click',event=>{
    const button=event.target.closest('button,a');if(!button)return;
    const d=button.dataset;
    if(button.matches('nav a')&&button.hash===location.hash){event.preventDefault();route()}
    if('help' in d){if(document.body.classList.contains('drawer'))drawer(false);help()}
    if(d.to)navigate(d.to);
    if('reset' in d)reset();
    if('clear' in d){q='';group='all';page=0;clients();$('search').focus()}
    if(d.seg){seg=d.seg;segments();document.querySelector('[data-seg][aria-pressed=true]').focus({preventScroll:true})}
    if(d.curve){curve=d.curve;performanceView();document.querySelector('[data-curve][aria-pressed=true]').focus({preventScroll:true})}
    if(d.client!==undefined)showClient(data[+d.client]);
    if(d.move){page+=+d.move;clientTable();$('list').querySelector('.wrap').focus()}
  });
  window.addEventListener('hashchange',route);
  route();
}
try{init()}catch(error){
  $('subtitle').textContent='Chargement interrompu';
  $('view').innerHTML='<div class="error">Les données intégrées sont incompatibles. Régénère la page avec python -m src.dashboard.</div>';
  console.error(error);
}
})();
