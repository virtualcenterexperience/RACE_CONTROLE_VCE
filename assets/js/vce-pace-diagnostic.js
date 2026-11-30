/* VCE ESPORT — Diagnostic de rythme, analyse locale fondée sur mesures. */
(()=>{'use strict';
const host=document.getElementById('vce-pace-diagnostic');if(!host||!window.VCELapImportData)return;
const $=id=>host.querySelector('#'+id);
const fmt=s=>Number.isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')+'.'+String(Math.round((s%1)*1000)).padStart(3,'0'):'—';
const f=n=>Number.isFinite(n)?n.toFixed(3)+' s':'—';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const median=a=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?(s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2):null};
const spread=a=>{const m=median(a);return m===null?null:median(a.map(x=>Math.abs(x-m)))*1.4826};
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const state={reference:null,before:null,after:null,diagnostic:null};
host.innerHTML=`
 <span class="pace-kicker">VCE ESPORT · Avec coach</span><h2>DIAGNOSTIC DE RYTHME & PERFORMANCE</h2>
 <p>Pour un pilote régulier mais plus lent que la tête. Trouver la perte, travailler une cause, puis vérifier un gain <strong>répétable</strong>, pas seulement un meilleur tour.</p>
 <div class="pace-steps"><span class="active">1 · Mesure initiale</span><span>2 · Exercice ciblé</span><span>3 · Nouveau relais</span><span>4 · Validation</span></div>
 <div class="pace-row"><label>Écart actuel souhaité à analyser (secondes)<input id="paceGap" type="number" min="0" max="30" step=".001" value=".800"></label>
 <label>Écart cible (secondes)<input id="paceGoal" type="number" min="0" max="30" step=".001" value=".100"></label>
 <label>Conditions comparables ?<select id="paceConditions"><option value="">À vérifier : pneus, carburant, météo, setup</option><option value="yes">Oui, conditions comparables</option><option value="no">Non / conditions différentes</option></select></label></div>
 <p class="pace-help">La référence doit provenir d'un vrai tour comparable (même voiture, circuit et tracé). Les objectifs saisis ne remplacent jamais les temps mesurés.</p>
 <div class="pace-grid">
 <div class="pace-card"><label>Référence / pilote de tête<input id="paceRef" type="file" accept=".json,.csv,.gpx"></label><small id="paceRefInfo">Aucun fichier</small></div>
 <div class="pace-card"><label>Relais initial du pilote<input id="paceBefore" type="file" accept=".json,.csv,.gpx"></label><small id="paceBeforeInfo">Aucun fichier</small></div>
 <div class="pace-card"><label>Relais après correction<input id="paceAfter" type="file" accept=".json,.csv,.gpx"></label><small id="paceAfterInfo">Facultatif pour le diagnostic initial</small></div>
 </div>
 <div class="pace-row"><button type="button" class="primary" id="paceAnalyze">ANALYSER LE RYTHME</button><button type="button" id="paceReset">Réinitialiser les mesures</button></div>
 <p id="paceStatus" role="status" aria-live="polite"></p><div id="paceOutput"></div>
 <div class="pace-row"><button type="button" id="paceDebrief" disabled>AJOUTER LE RAPPORT AU DÉBRIEF</button><button type="button" id="paceCopy" disabled>Copier le rapport</button></div>
 <p class="pace-help">Les fichiers sont analysés localement dans le navigateur, sans envoi automatique de télémétrie au staff. Seul le rapport textuel ajouté au débrief peut être transmis avec la fiche normale, après envoi et validation du staff.</p>`;
const status=(msg,warning=false)=>{$('paceStatus').textContent=msg;$('paceStatus').className=warning?'pace-warning':'pace-good'};
const options=x=>x.sessions.flatMap((session,si)=>session.laps.map((lap,li)=>({session,lap,si,li}))).filter(x=>x.lap.valid!==false&&Number.isFinite(x.lap.time)&&x.lap.time>0);
const compatible=(a,b)=>{const mismatches=[];for(const k of ['game','car','track','layout'])if(a?.session?.[k]&&b?.session?.[k]&&norm(a.session[k])!==norm(b.session[k]))mismatches.push(k);return mismatches};
function metrics(dataset){if(!dataset)return null;const arr=options(dataset);const times=arr.map(x=>x.lap.time);return {count:times.length,best:times.length?Math.min(...times):null,median:median(times),spread:spread(times),lap:arr.find(x=>x.lap.time===Math.min(...times)),times}};
async function load(kind,el){const file=el.files?.[0];if(!file)return;try{if(file.size>75e6)throw Error('Fichier trop volumineux (limite 75 Mo).');const sessions=window.VCELapImportData.parse(await file.text(),file.name);state[kind]={filename:file.name,sessions};$(kind==='reference'?'paceRefInfo':kind==='before'?'paceBeforeInfo':'paceAfterInfo').textContent=file.name+' · '+options(state[kind]).length+' tour(s) valide(s) chronométré(s)';state.diagnostic=null;$('paceOutput').replaceChildren();$('paceDebrief').disabled=$('paceCopy').disabled=true;status('Fichier lu. Lancez une nouvelle analyse.')}catch(e){state[kind]=null;status('Import impossible : '+e.message,true)}}
$('paceRef').onchange=e=>load('reference',e.target);$('paceBefore').onchange=e=>load('before',e.target);$('paceAfter').onchange=e=>load('after',e.target);
function curve(lap){
 const pts=(lap?.points||[]).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.progress)&&p.progress>=0&&p.progress<=1).sort((a,b)=>a.progress-b.progress);
 const monotonic=[];let last=-1;for(const p of pts){if(p.progress>last+.00001&&(!monotonic.length||p.t>=monotonic[monotonic.length-1].t)){monotonic.push(p);last=p.progress}}
 if(monotonic.length<30||monotonic.at(-1).progress-monotonic[0].progress<.90)return null;
 return monotonic;
}
function interp(pts,x,key){if(!pts||x<pts[0].progress||x>pts.at(-1).progress)return null;let lo=0,hi=pts.length-1;while(hi-lo>1){let m=(hi+lo)>>1;if(pts[m].progress<x)lo=m;else hi=m}const a=pts[lo],b=pts[hi];if(!Number.isFinite(a[key])||!Number.isFinite(b[key]))return null;const dx=b.progress-a.progress;if(dx<=0)return null;return a[key]+(b[key]-a[key])*(x-a.progress)/dx}
function segments(ref,driver){
 const a=curve(ref),b=curve(driver);if(!a||!b)return null;
 const n=20,res=[];let covered=0;
 for(let i=0;i<n;i++){const x=i/n,y=(i+1)/n,ra=interp(a,x,'t'),rb=interp(b,x,'t'),rc=interp(a,y,'t'),rd=interp(b,y,'t');if([ra,rb,rc,rd].some(v=>v===null)){res.push({i,delta:null});continue}covered++;const delta=(rd-rb)-(rc-ra);const mid=(x+y)/2;res.push({i,delta,speed:interp(b,mid,'speed'),refSpeed:interp(a,mid,'speed'),brake:interp(b,mid,'brake'),refBrake:interp(a,mid,'brake'),throttle:interp(b,mid,'throttle'),refThrottle:interp(a,mid,'throttle'),steer:interp(b,mid,'steer'),refSteer:interp(a,mid,'steer')})}
 return covered>=16?res:null;
}
function repeatedSegments(referenceLap,dataset){
 const candidates=options(dataset).slice().sort((a,b)=>a.lap.time-b.lap.time).slice(0,5);
 const series=candidates.map(x=>segments(referenceLap,x.lap)).filter(Boolean);
 if(series.length<3)return {segments:segments(referenceLap,candidates[0]?.lap),support:series.length,robust:false};
 const fields=['delta','speed','refSpeed','brake','refBrake','throttle','refThrottle','steer','refSteer'];
 const result=series[0].map((r,i)=>{
  const row={i};
  for(const key of fields){const values=series.map(x=>x[i]?.[key]).filter(Number.isFinite);row[key]=values.length>=Math.ceil(series.length*.6)?median(values):null}
  return row
 });
 return {segments:result,support:series.length,robust:true};
}
function explanation(segment){
 const diagnosis=window.VCECoachingEvidence?.characterize(segment);
 if(!diagnosis)return {name:'Analyse indisponible',confidence:'non évalué',exercise:'Recueillir des traces comparables.',validation:'Non définie',indicators:[],missing:[],measures:[]};
 return diagnosis;
}
function report(){
 const ref=metrics(state.reference),before=metrics(state.before),after=metrics(state.after);
 if(!ref?.count||!before?.count){status('Importe au minimum des tours valides chronométrés pour la référence et le pilote.',true);return}
 const mismatches=[...new Set([...compatible(ref.lap,before.lap),...(after?.lap?compatible(before.lap,after.lap):[])])];
 if(mismatches.length){status('Comparaison bloquée : jeu/voiture/circuit/tracé incompatibles ('+mismatches.join(', ')+').',true);return}
 const warning=$('paceConditions').value!=='yes';
 const delta=before.median-ref.median,gain=after?.count?before.median-after.median:null,remaining=after?.count?after.median-ref.median:null;
 const target=Number($('paceGoal').value),goal=Number.isFinite(target)&&target>=0?target:.1;
 const repeated=repeatedSegments(ref.lap.lap,state.before),seg=repeated.segments,top=seg?.filter(x=>Number.isFinite(x.delta)&&x.delta>0).sort((a,b)=>b.delta-a.delta).slice(0,5)||[];
 const analysis=top.map(s=>({...s,diagnosis:explanation(s)}));
 const accepted=after?.count>=5&&before.count>=5&&ref.count>=5&&!warning&&remaining!==null&&remaining<=goal&&gain>0&&after.spread!==null&&before.spread!==null&&after.spread<=Math.max(before.spread*1.25,.04);
 let html='<h3>Résultat du diagnostic</h3>';
 html+='<div class="pace-grid"><div class="pace-card"><small>Référence médiane</small><b>'+fmt(ref.median)+'</b><small>'+ref.count+' tour(s)</small></div><div class="pace-card"><small>Rythme initial médian</small><b>'+fmt(before.median)+'</b><small>Écart mesuré : +'+f(delta)+'</small></div><div class="pace-card"><small>Après exercice</small><b>'+fmt(after?.median)+'</b><small>'+(gain===null?'Aucun re-test':'Gain médian : '+f(gain))+'</small></div></div>';
 if(warning)html+='<p class="pace-warning">Conditions comparables non confirmées : aucune conclusion causale ni validation de progression.</p>';
 if(before.count<5||ref.count<5)html+='<p class="pace-warning">Échantillon limité : privilégier au moins cinq tours chronométrés propres par relais (dix recommandés).</p>';
 html+='<p><strong>Dispersion robuste (MAD normalisée) :</strong> référence '+f(ref.spread)+' · initial '+f(before.spread)+' · après '+f(after?.spread)+'. Une dispersion faible ne prouve pas à elle seule une bonne technique.</p>';
 let paragraphs=['DIAGNOSTIC RYTHME VCE — mesures locales','Référence médiane : '+fmt(ref.median)+' ('+ref.count+' tours).','Pilote initial : '+fmt(before.median)+' ('+before.count+' tours). Écart : '+f(delta)+'.','Dispersion initiale : '+f(before.spread)+'.','Conditions comparables : '+(warning?'non confirmées':'déclarées comparables')+'.'];
 if(seg){html+='<h3>Zones prioritaires — 20 portions égales de distance normalisée</h3><p class="pace-help">'+(repeated.robust?'Écarts médians observés sur '+repeated.support+' tours rapides du pilote.':'Une seule comparaison exploitable : les indices techniques doivent être reproduits sur plusieurs tours.')+'</p><div class="pace-tablewrap"><table><thead><tr><th>Position sur le tour</th><th>Temps perdu</th><th>Indice à vérifier</th></tr></thead><tbody>';
 for(const s of analysis){
 const zone=(s.i*5)+'–'+((s.i+1)*5)+' %';
 const d=s.diagnosis;
 const why=d.indicators.map(x=>x.why).join(' / ')||'Preuves insuffisantes';
 html+='<tr><td>'+zone+'</td><td>+'+f(s.delta)+'</td><td><strong>'+esc(d.name)+'</strong><br>'+esc(d.confidence)+'<br>'+esc(why)+'</td></tr>';
 paragraphs.push('Zone '+zone+' : +'+f(s.delta)+' · '+d.name+' ('+d.confidence+'). Indices : '+why+'. Vérification : '+d.exercise);
}html+='</tbody></table></div><p class="pace-help">Les portions sont des distances normalisées, pas des numéros de virages. Une perte mesurée peut être causée dans la portion précédente. Une comparaison complète exige des données de progression et de temps suffisamment précises.</p>'}
 else{html+='<p class="pace-warning">Localisation automatique indisponible : il manque une progression de tour fiable avec horodatage sur les deux tours. Ne pas inventer de virage ou de cause.</p>';paragraphs.push('Zones de perte : non trouvées (progression/horodatage insuffisants).')}
 const suggestion=analysis[0];
 if(suggestion){
  const z=suggestion.i*5+'–'+(suggestion.i+1)*5+' %',d=suggestion.diagnosis;
  html+='<h3>Protocole prioritaire · '+z+'</h3><p><strong>Hypothèse :</strong> '+esc(d.name)+'. '+esc(d.confidence)+'.</p><p><strong>Test en piste :</strong> '+esc(d.exercise)+'</p><p><strong>Validation :</strong> '+esc(d.validation)+'</p>';
  if(d.missing?.length)html+='<p class="pace-warning">Canaux manquants : '+esc(d.missing.join(', '))+'. La cause ne peut pas être certifiée.</p>';
  paragraphs.push('Exercice prioritaire : '+d.exercise,'Critère de validation : '+d.validation);
 }
 if(after?.count){html+='<h3>Re-test et validation</h3><p>Écart restant : '+f(remaining)+' ; gain de rythme médian : '+f(gain)+'.</p><p class="'+(accepted?'pace-good':'pace-warning')+'">'+(accepted?'Objectif de rythme atteint sur cet échantillon, avec dispersion conservée. À reconfirmer sur un autre relais.':'Objectif non validé : vérifier le rythme, la dispersion, les conditions et le nombre de tours.')+'</p>';paragraphs.push('Après correction : '+fmt(after.median)+' ('+after.count+' tours). Gain : '+f(gain)+'. Écart restant : '+f(remaining)+'.','Validation : '+(accepted?'critères de premier relais remplis ; confirmation nécessaire':'non acquise')+'.')}else{html+='<p class="pace-warning">Pas de re-test : progrès non mesurable. Faire un nouveau relais après l’exercice.</p>';paragraphs.push('Re-test : non réalisé.')}
 paragraphs.push('Le staff doit confirmer les hypothèses, le contexte et toute validation officielle. Pas de points/XP automatiques.');
 const reportText=paragraphs.join('\n');state.diagnostic={report:reportText};$('paceOutput').innerHTML=html+'<h3>Rapport à transmettre au coach</h3><pre class="pace-report">'+esc(reportText)+'</pre>';
 $('paceDebrief').disabled=$('paceCopy').disabled=false;
 [...host.querySelectorAll('.pace-steps span')].forEach((el,i)=>el.classList.toggle('active',i===(after?.count?3:seg?1:0)));
 status('Diagnostic généré à partir des tours présents. '+(accepted?'Objectif provisoirement atteint.':'Progrès à poursuivre ou à confirmer.'));
}
$('paceAnalyze').onclick=report;
$('paceReset').onclick=()=>{for(const x of ['paceRef','paceBefore','paceAfter'])$(x).value='';for(const k of ['reference','before','after','diagnostic'])state[k]=null;for(const id of ['paceRefInfo','paceBeforeInfo','paceAfterInfo'])$(id).textContent='Aucun fichier';$('paceOutput').replaceChildren();$('paceDebrief').disabled=$('paceCopy').disabled=true;status('Mesures réinitialisées.')};
$('paceDebrief').onclick=()=>{if(!state.diagnostic)return;const field=document.getElementById('vceDebrief'),exercise=document.getElementById('vceExercise');if(!field){status('Fiche de suivi indisponible.',true);return}field.value=(field.value.trim()?field.value.trim()+'\n\n':'')+state.diagnostic.report;field.dispatchEvent(new Event('input',{bubbles:true}));if(exercise&&!exercise.value.trim()){exercise.value='Diagnostic rythme et performance · comparaison de relais, exercice ciblé, re-test';exercise.dispatchEvent(new Event('input',{bubbles:true}))}const mode=document.getElementById('vceMode');if(mode&&mode.value!=='rhythm'){mode.value='rhythm';mode.dispatchEvent(new Event('change',{bubbles:true}))}status('Rapport ajouté au débrief et mode Rythme sélectionné. Envoie ensuite la fiche au STAFF pour validation.')};
$('paceCopy').onclick=async()=>{if(!state.diagnostic)return;try{await navigator.clipboard.writeText(state.diagnostic.report);status('Rapport copié.')}catch{status('Copie indisponible : sélectionne le texte du rapport.',true)}};
})();