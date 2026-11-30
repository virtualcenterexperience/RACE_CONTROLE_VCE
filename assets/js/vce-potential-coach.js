/* VCE — coaching avancé : plafond de performance. Données vérifiables, aucune décision automatisée sur le pilote. */
(() => {'use strict';
const host=document.getElementById('vce-potential');if(!host)return;
const $=id=>host.querySelector('#'+id);
const N=v=>Number.isFinite(Number(v))&&String(v??'').trim()!==''?Number(v):null;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const fmt=v=>v===null||!Number.isFinite(v)?'—':v.toFixed(2);
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const KEY='vce-potential-v1';
const HISTORY='vce-potential-history-v1';
const problemLabels={pace:'Rythme pur',qualifying:'Qualifications',starts:'Départs et premiers tours',racecraft:'Dépassements et trafic',consistency:'Régularité / erreurs',strategy:'Stratégie et gestion de course',unconfirmed:'Diagnostic incomplet'};
const drill={
pace:{title:'Comparer son rythme aux meilleurs',action:'10 tours propres avec conditions comparables ; comparer la médiane des tours en air libre et une référence ; analyser télémétrie freinage, rotation et vitesse de sortie.',kpi:'Écart médian à la référence et dispersion sur deux relais.',check:'Le gain médian est reproductible sur deux relais avec dispersion non dégradée.'},
qualifying:{title:'Simulation de qualification sous pression',action:'4 séries de 3 tours lancés, même carburant/pneus, circuit dégagé ; mesurer les premiers tours et le meilleur tour de chaque série.',kpi:'Écart médian en qualifications face à une référence équivalente et nombre de tours propres.',check:'Réduction mesurée et répétée de l’écart de qualification, sans hausse des tours invalides.'},
starts:{title:'Travail du départ et des trois premiers tours',action:'8 départs reproduits avec adversaires de niveau comparable ; étudier trajectoires, incidents et positions après T1, puis à la fin du troisième tour.',kpi:'Positions gagnées/perdues entre la grille et le troisième tour, incidents.',check:'Les départs de contrôle améliorent les positions nettes sans incident supplémentaire.'},
racecraft:{title:'Dépasser sans compromettre la course',action:'6 duels contrôlés de 5 tours en trafic avec adversaires comparables ; préparer le dépassement sur plusieurs virages et comparer pertes de temps et incidents.',kpi:'Tentatives, dépassements réussis, temps perdu en trafic et incidents.',check:'Meilleur taux de dépassements propres à difficulté comparable.'},
consistency:{title:'Stabiliser le relais',action:'2 relais de 10 tours en conditions fixes ; comparer temps médians, dispersion robuste et fréquence des erreurs significatives.',kpi:'Dispersion MAD, erreurs et rythme médian des tours valides.',check:'Dispersion réduite sans ralentissement de la médiane.'},
strategy:{title:'Décisions et gestion de course',action:'Simuler 3 scénarios de relais et arrêts ; comparer durées de pit, trafic, usure et choix stratégiques sans modifier les règles du championnat.',kpi:'Temps net perdu aux arrêts et en trafic, dégradation des tours, résultat des scénarios.',check:'Décision justifiée par des données comparables, confirmée sur répétition.'},
unconfirmed:{title:'Construire les preuves',action:'Collecter au moins cinq courses comparables et une référence de rythme ; compléter qualification, grille, arrivée, top 3, incidents et contexte.',kpi:'Taux de données complètes par course.',check:'Les données permettent d’écarter plusieurs hypothèses avant de prescrire un exercice.'}
};
let entries=[],reportText='',lastReport=null;
host.innerHTML=`
<div class="pot-kicker">VCE ESPORT · Driver Development</div><h2>DÉBLOQUER SON POTENTIEL</h2>
<p>Pour le pilote expérimenté qui termine souvent 6e–8e malgré des années de roulage. Analyser plusieurs courses et identifier le frein réel à la progression, sans attribuer automatiquement un « manque de talent ».</p>
<div class="pot-grid cols2">
 <label>Objectif principal<select id="potGoal"><option value="top5">Rentrer régulièrement dans le top 5</option><option value="podium">Viser le podium</option><option value="win">Se battre pour la victoire</option></select></label>
 <label>Expérience du pilote (années)<input id="potYears" type="number" min="0" max="40" step="1" value="5"></label>
 <label>Écart habituel à une référence en air libre (secondes / tour, facultatif)<input id="potPaceGap" type="number" min="0" max="30" step=".001" placeholder="Ex. 0.800"></label>
 <label>Écart en qualifications (secondes / tour, facultatif)<input id="potQualGap" type="number" min="0" max="30" step=".001" placeholder="Ex. 0.550"></label>
 <label>Conditions et niveau des adversaires<select id="potContext"><option value="">Comparabilité non confirmée</option><option value="yes">Plateau et conditions comparables</option><option value="no">Plateaux ou conditions différents</option></select></label>
 <label>Problème ressenti en course<select id="potSelf"><option value="">Aucun / inconnu</option><option value="pace">Rythme insuffisant</option><option value="qualifying">Qualifications</option><option value="starts">Départs</option><option value="racecraft">Dépassements</option><option value="consistency">Erreurs / irrégularité</option><option value="strategy">Stratégie / pneus</option></select></label>
</div>
<h3>Historique de compétition</h3><p>Une ligne = une course. Les résultats validés récupérés de Supabase sont identifiés, mais les positions de départ et de qualification ne sont pas inventées. Tu peux les compléter à partir d'un replay ou d'une feuille officielle.</p>
<div class="pot-actions"><button type="button" id="potImport">Importer mes résultats acceptés Supabase</button><button type="button" id="potAdd">Ajouter une course</button><button type="button" id="potSave">Enregistrer localement</button><button type="button" id="potClear">Effacer le brouillon local</button></div>
<p class="pot-status" id="potStatus" role="status" aria-live="polite"></p>
<div class="pot-table"><table><thead><tr><th>Épreuve / date</th><th>Qualif P</th><th>Grille P</th><th>Arrivée P</th><th>Partants</th><th>Top 3 : écart au tour (s)</th><th>Position T3</th><th>Dépassements</th><th>Trafic perdu (s)</th><th>Dégradation pneus (s/tour)</th><th>Perte pit (s)</th><th>Incidents</th><th>Remarque</th><th></th></tr></thead><tbody id="potRows"></tbody></table></div>
<p class="pot-note">Pour une comparaison valable : même voiture/circuit et plateau comparable, ou préciser l'écart de niveau. Un changement de position finale ne prouve pas à lui seul un gain de performance.</p>
<div class="pot-actions"><button class="pot-main" type="button" id="potAnalyze">ANALYSER LE PLAFOND DE PERFORMANCE</button></div>
<div id="potResults"></div>
<h3>Suivi longitudinal</h3><p>Enregistre chaque bilan après une nouvelle série de courses. Compare les positions relatives, les qualifications et l'écart de rythme à niveau d'opposition équivalent.</p>
<div class="pot-actions"><button type="button" id="potSnapshot" disabled>Enregistrer ce bilan comme point de contrôle</button><button type="button" id="potResetSnapshots">Effacer les points de contrôle de ce pilote</button></div>
<div id="potTimeline"></div>
<h3>Avancement du plan sur 4 semaines</h3><div id="potChecklist" class="pot-plan"></div>

<div class="pot-actions"><button type="button" id="potAddDebrief" disabled>AJOUTER LE PLAN AU DÉBRIEF</button><button type="button" id="potExport" disabled>Exporter le diagnostic JSON</button></div>
<details><summary>Comment fonctionne le diagnostic ?</summary><p>Le classement seul ne révèle pas la cause. Le moteur compare qualification, grille, arrivée, écart de rythme, erreurs et échantillon de courses. Il formule des hypothèses mesurables, classe les priorités selon les preuves disponibles et signale les données manquantes. La validation reste au coach et au staff.</p></details>
`;
const text=(msg,warning=false)=>{$('potStatus').textContent=msg;$('potStatus').className=warning?'pot-note':'pot-ok'};
const newRow=()=>({id:'manual-'+Date.now()+'-'+Math.random().toString(36).slice(2),event:'',date:'',qual:'',grid:'',finish:'',field:'',gap:'',p3:'',overtakes:'',traffic:'',tireDrop:'',pitLoss:'',incidents:'',notes:'',source:'manual'});
function renderRows(){const body=$('potRows');body.replaceChildren();for(const item of entries){
 const tr=document.createElement('tr');tr.dataset.id=item.id;
 const cells=[['event','text','Épreuve'],['qual','number',''],['grid','number',''],['finish','number',''],['field','number',''],['gap','number',''],['p3','number',''],['overtakes','number',''],['traffic','number',''],['tireDrop','number',''],['pitLoss','number',''],['incidents','number',''],['notes','text','Note']];
 for(const [key,type,placeholder] of cells){
  const td=document.createElement('td'),input=document.createElement('input');input.type=type;input.value=item[key]??'';input.placeholder=placeholder||'—';input.dataset.field=key;
  if(type==='number'){input.min=['gap','incidents','overtakes','traffic','tireDrop','pitLoss'].includes(key)?'0':'1';input.step=['gap','traffic','tireDrop','pitLoss'].includes(key)?'.001':'1'}
  if(key==='event'){const small=document.createElement('small');small.textContent=[item.date,item.source==='supabase'?'Supabase validé':'Saisie manuelle'].filter(Boolean).join(' · ');td.append(small)}
  input.addEventListener('change',()=>{item[key]=input.value;persist()});td.append(input);tr.append(td)
 }
 const td=document.createElement('td'),del=document.createElement('button');del.type='button';del.className='pot-rowbtn';del.textContent='×';del.title='Retirer la ligne';del.addEventListener('click',()=>{entries=entries.filter(x=>x!==item);renderRows();persist()});td.append(del);tr.append(td);body.append(tr)
}}
function pilotKey(){return norm(document.getElementById('vcePilot')?.value||'')||'unselected'}
function storageKey(){return KEY+':'+pilotKey()}
function persist(){try{localStorage.setItem(storageKey(),JSON.stringify({entries,settings:settings()}))}catch{}}
function settings(){return Object.fromEntries(['potGoal','potYears','potPaceGap','potQualGap','potContext','potSelf'].map(id=>[id,$(id).value]))}
function restore(){try{const data=JSON.parse(localStorage.getItem(storageKey())||'null');entries=Array.isArray(data?.entries)?data.entries.slice(0,100):[];for(const [id,value] of Object.entries(data?.settings||{}))if($(id))$(id).value=value}catch{entries=[]}renderRows();resetAnalysis();drawHistory();renderChecklist()}
function resetAnalysis(){reportText='';lastReport=null;$('potResults').replaceChildren();$('potAddDebrief').disabled=$('potExport').disabled=$('potSnapshot').disabled=true}
$('potAdd').onclick=()=>{entries.push(newRow());renderRows();persist();text('Course ajoutée. Complète ses informations.')};
$('potSave').onclick=()=>{persist();text('Brouillon enregistré uniquement sur ce navigateur pour le pilote sélectionné.')};
$('potClear').onclick=()=>{if(!confirm('Effacer les saisies locales de ce pilote ?'))return;localStorage.removeItem(storageKey());entries=[];renderRows();resetAnalysis();text('Brouillon local effacé.')};
for(const id of ['potGoal','potYears','potPaceGap','potQualGap','potContext','potSelf'])$(id).addEventListener('change',persist);
document.getElementById('vcePilot')?.addEventListener('change',()=>{restore();text('Dossier local chargé pour le pilote sélectionné.')});
const pilotSelect=document.getElementById('vcePilot');
let currentPilotKey=pilotKey();
if(pilotSelect)new MutationObserver(()=>{
 const next=pilotKey();if(next===currentPilotKey)return;currentPilotKey=next;restore();text('Dossier du pilote synchronisé : '+(pilotSelect.value||'profil en attente')+'.');
}).observe(pilotSelect,{childList:true});

$('potImport').onclick=async()=>{
 const btn=$('potImport');btn.disabled=true;try{
  if(!window.VCESupabase?.configured())throw Error('Supabase indisponible');
  const session=await window.VCESupabase.validSession();if(!session?.access_token)throw Error('Connecte-toi au profil pilote.');
  const slug=pilotKey();if(!slug||slug==='unselected')throw Error('Choisis un pilote dans la fiche de suivi.');
  const roster=await window.VCESupabase.read('pilotes');
  const match=(roster.items||[]).find(p=>norm(p.name)===slug);
  if(!match)throw Error('Profil actif non trouvé dans le roster Supabase.');
  if(!await window.VCESupabase.isStaff()){
   const cfg=window.VCE_SUPABASE;
   const response=await fetch(cfg.url+'/functions/v1/vce-telemetry',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(14000),headers:{apikey:cfg.key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'pilot_whoami'})});
   const who=await response.json();if(!response.ok||who.pilot_slug!==match.id)throw Error('La session ne correspond pas au pilote sélectionné.');
  }
  const accepted=await window.VCESupabase.acceptedRaceResults();
  let added=0;for(const r of accepted.filter(r=>r.pilot_slug===match.id)){
   const id='supabase-'+r.id;if(entries.some(x=>x.id===id))continue;
   entries.push({id,event:r.event_name||'Course',date:r.race_date||'',qual:'',grid:'',finish:String(r.finishing_position??''),field:String(r.starters??''),gap:'',p3:'',overtakes:'',traffic:'',tireDrop:'',pitLoss:'',incidents:'',notes:[r.track,r.car].filter(Boolean).join(' · '),source:'supabase'});added++;
  }
  entries.sort((a,b)=>String(b.date).localeCompare(String(a.date)));renderRows();persist();text(added+' résultat(s) validé(s) importé(s) ; complète qualification, grille et contexte.');
 }catch(e){text('Import impossible : '+e.message,true)}finally{btn.disabled=false}
};
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const med=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?(s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2):null};
const tile=(label,value,extra='')=>'<div class="pot-tile"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><small>'+esc(extra)+'</small></div>';
function analyze(){
 const rows=entries.filter(r=>{const p=N(r.finish),f=N(r.field);return p!==null&&f!==null&&Number.isInteger(p)&&Number.isInteger(f)&&p>=1&&f>=p&&f>=2});
 if(!rows.length){text('Aucune course exploitable : il faut une position d’arrivée et un nombre de partants cohérents.',true);return}
 const completed=rows.filter(r=>N(r.grid)!==null&&N(r.qual)!==null);
 const pos=rows.map(r=>N(r.finish)),qual=rows.filter(r=>N(r.qual)!==null).map(r=>N(r.qual)),gains=rows.filter(r=>N(r.grid)!==null).map(r=>N(r.grid)-N(r.finish));
 const normalized=rows.map(r=>(N(r.finish)-1)/(N(r.field)-1)),pctTop5=rows.filter(r=>N(r.finish)<=5).length/rows.length;
 const pace=N($('potPaceGap').value),qgap=N($('potQualGap').value),measuredGaps=rows.filter(r=>N(r.gap)!==null).map(r=>N(r.gap));
 const incidentRates=rows.filter(r=>N(r.incidents)!==null).map(r=>N(r.incidents)),context=$('potContext').value;
 const n=rows.length,missing=[];
 const evidence=window.VCECoachingEvidence?.assessPlateau(rows.map(r=>Object.fromEntries(['finish','field','qual','grid','p3','gap','overtakes','traffic','tireDrop','pitLoss','incidents'].map(k=>[k,N(r[k])]))),{comparable:context==='yes',paceGap:pace,qualGap:qgap,self:$('potSelf').value});
 if(evidence)missing.push(...evidence.missing);
 if(n<5)missing.push('Au moins cinq courses représentatives sont recommandées ('+n+' enregistrée(s)).');
 if(qual.length<3)missing.push('Peu de positions en qualifications : besoin de plusieurs qualifications documentées.');
 if(gains.length<3)missing.push('Positions de départ manquantes : les départs et positions gagnées/perdues ne peuvent pas être évalués.');
 if(measuredGaps.length<3&&pace===null)missing.push('Rythme en air libre face aux meilleurs non mesuré.');
 if(incidentRates.length<3)missing.push('Incidents de course insuffisamment documentés.');
 if(!context||context==='no')missing.push('Niveau des adversaires, circuit, pneus, météo ou setup non comparables / non confirmés.');
 const clues=[];
 function add(key,reason,weight,confidence){clues.push({key,reason,weight,confidence})}
 if(qual.length>=3&&med(qual)>5)add('qualifying','Qualification médiane P'+med(qual)+' : l’accès aux premières lignes est limité.',Math.min(3,med(qual)-4),qgap!==null?'moyenne':'faible');
 if(qgap!==null&&qgap>.3)add('qualifying','Écart renseigné aux qualifications : '+fmt(qgap)+' s/tour.',qgap>=.6?3:2,'moyenne');
 if(pace!==null&&pace>.25)add('pace','Écart habituel renseigné en air libre : '+fmt(pace)+' s/tour.',pace>=.6?3:2,'moyenne');
 if(measuredGaps.length>=3&&med(measuredGaps)>.25)add('pace','Écart médian renseigné face au top 3 : '+fmt(med(measuredGaps))+' s/tour.',med(measuredGaps)>=.6?3:2,'moyenne');
 if(gains.length>=3&&med(gains)<-0.5)add('starts','Le pilote perd en médiane '+fmt(-med(gains))+' place(s) entre la grille et l’arrivée : vérifier d’abord où elles se perdent.',2,'moyenne');
 if(incidentRates.length>=3&&mean(incidentRates)>=1)add('consistency','Incidents renseignés : '+fmt(mean(incidentRates))+' par course en moyenne.',2,'moyenne');
 const subjective=$('potSelf').value;
 if(subjective)add(subjective,'Difficulté déclarée par le pilote, encore à confirmer par les données.',.5,'faible');
 if(clues.length===0)clues.push({key:'unconfirmed',reason:'Les résultats ne mettent pas encore en évidence une limitation spécifique.',weight:0,confidence:'insuffisante'});
 const score=new Map();for(const c of clues){const x=score.get(c.key)||{key:c.key,weight:0,evidence:[]};x.weight+=c.weight;x.evidence.push(c.reason);score.set(c.key,x)}
 const ranked=[...score.values()].sort((a,b)=>b.weight-a.weight);
 const principal=evidence?.primary?.key||ranked[0].key,secondary=evidence?.ordered?.find(x=>x.key!==principal)?.key||ranked[1]?.key||null;
 const caution=n<5||context!=='yes';
 const confident=Boolean(evidence?.confirmed&&evidence?.primary);
 const priority=confident?principal:'unconfirmed';
 const goal=$('potGoal').selectedOptions[0].textContent;
 const seq=[priority,secondary,'consistency','racecraft'].filter((x,i,a)=>x&&a.indexOf(x)===i).slice(0,4);
 while(seq.length<4)seq.push(['qualifying','starts','strategy','pace'].find(x=>!seq.includes(x))||'unconfirmed');
 let html='<h3>Bilan de stagnation</h3><div class="pot-grid">'+tile('Courses documentées',String(n),'Objectif : ≥ 5')+tile('Position médiane','P'+fmt(med(pos)),'Top 5 : '+Math.round(pctTop5*100)+' % des courses')+tile('Place relative médiane',fmt(med(normalized)*100)+' %','0 % = vainqueur, 100 % = dernier')+'</div>';
 html+='<div class="pot-metrics"><span>Qualif médiane : '+(qual.length?'P'+fmt(med(qual)):'non trouvée')+'</span><span>Positions nettes : '+(gains.length?fmt(med(gains)):'non trouvées')+'</span><span>Écart rythme : '+(pace!==null?fmt(pace)+' s':'non trouvé')+'</span></div>';
 html+='<h3>Orientation du coaching</h3><p class="'+(confident?'pot-ok':'pot-note')+'">'+esc(confident?'Priorité étayée par plusieurs observations : '+problemLabels[principal]:'Diagnostic provisoire : données insuffisantes pour attribuer une cause dominante. Première priorité : compléter les preuves.')+'</p>';
 html+='<ul>'+((evidence?.ordered?.length?evidence.ordered:ranked).flatMap(x=>x.evidence.map(e=>'<li>'+esc(e)+'</li>'))).join('')+'</ul>';
 if(missing.length)html+='<h3>Données à compléter</h3><ul>'+missing.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>';
 html+='<h3>Plan de développement — 4 semaines</h3><div class="pot-plan">';
 const weekNames=['Mesurer et confirmer','Corriger une limitation','Réintégrer en course','Retester et décider'];
 const checks=[];
 seq.forEach((key,i)=>{const ex=drill[key];const textWeek=i===0?'Mesurer la situation initiale. '+ex.action:i===3?'Reproduire le test de départ puis comparer aux mesures initiales. '+ex.action:ex.action;
  html+='<div class="pot-week"><h4>Semaine '+(i+1)+' · '+esc(weekNames[i])+'</h4><strong>'+esc(ex.title)+'</strong><p>'+esc(textWeek)+'</p><p><b>Indicateur :</b> '+esc(ex.kpi)+'</p><p><b>Validation :</b> '+esc(ex.check)+'</p></div>';checks.push('S'+(i+1)+' '+ex.title+' : '+ex.kpi+' Validation : '+ex.check);
 });
 html+='</div><p class="pot-note">Un objectif de podium ou de victoire ne peut pas être garanti. Les exercices doivent être ajustés au plateau, aux conditions, et aux décisions du coach.</p>';
 const report=['VCE ESPORT — DÉBLOQUER SON POTENTIEL','Pilote : '+(document.getElementById('vcePilot')?.value||'Non renseigné'),'Expérience : '+$('potYears').value+' ans','Objectif : '+goal,'Courses étudiées : '+n,'Arrivée médiane : P'+fmt(med(pos)),'Top 5 : '+Math.round(pctTop5*100)+' %','Qualification médiane : '+(qual.length?'P'+fmt(med(qual)):'non trouvée'),'Positions nettes médianes : '+(gains.length?fmt(med(gains)):'non trouvées'),'Écart rythme : '+(pace!==null?fmt(pace)+' s':'non trouvé'),'Comparabilité déclarée : '+(context==='yes'?'oui':context==='no'?'non':'non vérifiée'),'Hypothèse principale : '+(confident?problemLabels[principal]:'non établie'),'Indices :',...(evidence?.ordered?.length?evidence.ordered:ranked).flatMap(x=>x.evidence.map(e=>'- '+e)),'Données manquantes :',...missing.map(e=>'- '+e),'PLAN 4 SEMAINES',...checks,'Contrôle staff obligatoire ; aucune attribution automatique de points ou de statut.'];
 reportText=report.join('\n');lastReport={created_at:new Date().toISOString(),pilot:document.getElementById('vcePilot')?.value||'',metrics:{n,median_finish:med(pos),median_qual:med(qual),median_positions:gains.length?med(gains):null,top5:pctTop5,relative_percentile:med(normalized),pace_gap:pace},flags:missing,priority:confident?principal:null,plan:seq,report:reportText};
 $('potResults').innerHTML=html+'<h3>Rapport pour le staff</h3><pre>'+esc(reportText)+'</pre>';
 $('potAddDebrief').disabled=$('potExport').disabled=$('potSnapshot').disabled=false;
 text(confident?'Diagnostic préparé. Le staff doit confirmer les hypothèses avant validation.':'Rapport préparé avec les limites des données. Complète les éléments manquants avant de conclure.',!confident);
}

function readHistory(){try{return JSON.parse(localStorage.getItem(HISTORY+':'+pilotKey())||'[]').filter(x=>x&&x.metrics).slice(-30)}catch{return []}}
function drawHistory(){
 const list=readHistory(),timeline=$('potTimeline');timeline.replaceChildren();
 if(!list.length){const p=document.createElement('p');p.textContent='Aucun bilan historique enregistré pour ce pilote.';timeline.append(p);return}
 const tab=document.createElement('div');tab.className='pot-table';const table=document.createElement('table');table.style.minWidth='580px';
 const h=document.createElement('thead');h.innerHTML='<tr><th>Date du bilan</th><th>Courses</th><th>Arrivée médiane</th><th>Position relative</th><th>Écart rythme</th></tr>';table.append(h);
 const body=document.createElement('tbody');for(const snap of list){const tr=document.createElement('tr');for(const value of [new Date(snap.created_at).toLocaleDateString('fr-FR'),snap.metrics.n,'P'+fmt(snap.metrics.median_finish),fmt(snap.metrics.relative_percentile*100)+' %',snap.metrics.pace_gap===null?'—':fmt(snap.metrics.pace_gap)+' s']){const td=document.createElement('td');td.textContent=value;tr.append(td)}body.append(tr)}
 table.append(body);tab.append(table);timeline.append(tab);
 if(list.length>1){
  const first=list[0],last=list.at(-1),delta=(last.metrics.relative_percentile-first.metrics.relative_percentile)*100;
  const p=document.createElement('p');p.textContent='Différence de position relative : '+(delta>0?'+':'')+fmt(delta)+' points de pourcentage depuis le premier bilan. '+(last.metrics.relative_percentile<first.metrics.relative_percentile?'Une valeur plus faible est meilleure. ':'')+'Comparer uniquement des plateaux de difficulté équivalente.';
  timeline.append(p)
 }
}
function checklistKey(){return HISTORY+':checks:'+pilotKey()}
function renderChecklist(){
 const root=$('potChecklist');root.replaceChildren();let checked={};try{checked=JSON.parse(localStorage.getItem(checklistKey())||'{}')}catch{}
 for(let i=1;i<=4;i++){const div=document.createElement('label');div.className='pot-week';div.style.display='flex';div.style.flexDirection='row';div.style.alignItems='center';div.style.gap='12px';
  const c=document.createElement('input');c.type='checkbox';c.style.width='auto';c.checked=checked[i]===true;
  c.addEventListener('change',()=>{checked[i]=c.checked;localStorage.setItem(checklistKey(),JSON.stringify(checked))});
  const span=document.createElement('span');span.textContent='Semaine '+i+' : '+['Diagnostic et références','Exercices ciblés','Mise en situation en course','Retest et débrief staff'][i-1]+' (validation manuelle du suivi)';
  div.append(c,span);root.append(div)
 }
}
$('potSnapshot').onclick=()=>{
 if(!lastReport)return;
 const list=readHistory();const snap={...lastReport,settings:settings()};
 if(list.some(x=>x.created_at===snap.created_at)){text('Ce bilan est déjà enregistré.',true);return}
 list.push(snap);try{localStorage.setItem(HISTORY+':'+pilotKey(),JSON.stringify(list.slice(-30)));drawHistory();text('Bilan conservé localement pour ce pilote. Recommence après une nouvelle série de courses.')}catch{ text('Impossible de sauvegarder les points de contrôle.',true)}
};
$('potResetSnapshots').onclick=()=>{if(!confirm('Supprimer tout l’historique local des bilans de ce pilote ?'))return;localStorage.removeItem(HISTORY+':'+pilotKey());drawHistory();text('Historique local effacé.')};

$('potAnalyze').onclick=analyze;
$('potAddDebrief').onclick=()=>{if(!reportText)return;const field=document.getElementById('vceDebrief'),exercise=document.getElementById('vceExercise');if(!field||!exercise){text('Fiche de suivi indisponible.',true);return}field.value=(field.value.trim()?field.value.trim()+'\n\n':'')+reportText;field.dispatchEvent(new Event('input',{bubbles:true}));if(!exercise.value.trim()){exercise.value='Débloquer son potentiel · programme de développement sur 4 semaines';exercise.dispatchEvent(new Event('input',{bubbles:true}))}text('Plan ajouté à la fiche de suivi. Complète les autres champs puis envoie au staff.')};
$('potExport').onclick=()=>{if(!lastReport)return;const blob=new Blob([JSON.stringify(lastReport,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='vce-diagnostic-potentiel.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
restore();text('Commence par cinq courses représentatives, ou importe les résultats officiels.');
})();