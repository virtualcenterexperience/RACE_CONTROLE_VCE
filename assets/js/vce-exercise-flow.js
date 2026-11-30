/* VCE DRIVER ACADEMY — interactive cinematic exercise walkthrough.
   Presentation layer only. Does not forge training validation or XP. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const tr=(fr,en)=>document.documentElement.lang==='en'?en:fr;
const node=(tag,text='',cls='')=>{const x=document.createElement(tag);x.className=cls;x.textContent=text;return x};
let active=null,step=0,game='',lastId='';
function dataFor(id){
 try{if(typeof exercises!=='undefined'&&Array.isArray(exercises))return exercises.find(x=>x.id===id)||null}catch(e){}
 return null;
}
function stage(){
 if(!$('vce-exercise-flow'))return;
 const root=$('vce-exercise-flow'),exercise=active;
 if(!exercise)return;
 root.replaceChildren();
 const top=node('div','','vce-flow-head');
 top.append(node('small','VCE / DRIVER ACADEMY · '+tr('ÉTAPE ','STEP ')+(step+1)+' / 5'));
 const bar=node('div','','vce-flow-progress');
 for(let i=0;i<5;i++){const seg=node('i');if(i<=step)seg.classList.add('done');bar.append(seg)}
 top.append(bar);root.append(top);
 const d=exercise.details||window.VCEExerciseQuality?.build(exercise)||null;
 const steps=[
  {title:tr('Objectif précis et repères','Objective and reference points'),body:exercise.solution||exercise.exercice,points:d?.points_a_travailler||[]},
  {title:tr('Comprendre les erreurs','Understand frequent mistakes'),body:exercise.exercice,points:d?.erreurs_a_eviter||[]},
  {title:tr('Exécution guidée','Guided execution'),body:'Appliquer une seule modification technique à la fois, puis réaliser un nouveau passage.',points:d?.procedure_detaillee||exercise.procedure||[]},
  {title:tr('Mesurer et comparer','Measure and compare'),body:'Comparer des passages valides avec les mêmes conditions. Une mesure absente ne doit pas être inventée.',points:d?.mesures_de_progression||[exercise.variable_a_analyser||'Temps au tour et régularité']},
  {title:tr('Valider et faire le débrief','Validate and debrief'),body:exercise.question_suivi||'Qu’est-ce qui a changé et quelles preuves le confirment ?',points:d?.criteres_reussite||[exercise.validation||'Validation par le staff']}
 ];
 const item=steps[step];
 const card=node('article','','vce-flow-scene');
 const h=node('h3',item.title);card.append(h);
 const schematic=document.createElementNS('http://www.w3.org/2000/svg','svg');
 schematic.setAttribute('viewBox','0 0 600 170');schematic.setAttribute('aria-label',tr('Schéma pédagogique générique de trajectoire','Illustrative generic racing-line schematic'));
 schematic.classList.add('vce-flow-graphic');
 const track=document.createElementNS('http://www.w3.org/2000/svg','path');
 track.setAttribute('d','M18 150 C180 150 218 127 240 86 S314 18 373 48 S486 135 590 35');
 track.setAttribute('stroke','#506781');track.setAttribute('stroke-width','22');track.setAttribute('fill','none');
 const line=track.cloneNode();line.setAttribute('stroke','#4ec7e9');line.setAttribute('stroke-width','4');line.setAttribute('stroke-dasharray','17 11');line.classList.add('vce-flow-line');
 schematic.append(track,line);card.append(schematic);
 card.append(node('p',item.body));
 if(item.points?.length){
  const list=node('ol','','vce-flow-steps-detail');
  item.points.forEach(point=>list.append(node('li',point)));
  card.append(list);
 }
 if(step===4){
  const section=node('section','','vce-flow-record');
  const label=node('label','Relevé de séance facultatif — uniquement à ta demande');
  const input=node('textarea','','vce-flow-observations');
  input.placeholder='Observation réelle : ressenti, nombre de passages propres, valeur mesurée ou donnée indisponible…';
  input.rows=3;input.maxLength=1800;
  label.append(input);section.append(label);
  const save=node('button','Enregistrer ce relevé ponctuel');save.type='button';
  const notice=node('p','Aucun relevé automatique ; cette note reste sur cet appareil.');
  save.onclick=()=>{
   const value=input.value.trim();
   if(value.length<12){notice.textContent='Décris au moins une observation concrète (12 caractères minimum).';return}
   const key='vce_exercise_manual_records_v1';
   let records=[];try{records=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(records))records=[]}catch{}
   records.push({id:exercise.id,title:exercise.title,game,at:new Date().toISOString(),observations:value});
   try{localStorage.setItem(key,JSON.stringify(records.slice(-100)));notice.textContent='Relevé ponctuel enregistré localement. Aucune validation ni point attribué automatiquement.'}
   catch{notice.textContent='Stockage local indisponible : copie ton observation avant de quitter.'}
  };
  section.append(save,notice);card.append(section);
 }

 if(step===0){
  const lab=node('label',tr('Jeu utilisé : ','Selected game: '));
  const select=document.createElement('select');select.id='vce-flow-game';for(const name of ['Assetto Corsa','Assetto Corsa Competizione','Le Mans Ultimate','rFactor 2','Assetto Corsa Rally','EA SPORTS WRC','DiRT Rally 2.0','Richard Burns Rally'])select.append(new Option(name,name));
  select.value=game||'Assetto Corsa';select.onchange=()=>{game=select.value};lab.append(select);card.append(lab);
 }
 card.append(node('small',tr('Schéma d’illustration, pas la trajectoire mesurée d’un circuit réel.','Illustrative diagram, not the measured racing line of a real circuit.')));
 root.append(card);
 const controls=node('div','','vce-flow-actions');
 const back=node('button',tr('← Précédent','← Previous'));back.disabled=step===0;back.onclick=()=>{step--;stage()};
 const next=node('button',step===4?tr('✓ Terminer','✓ Finish'):tr('Continuer →','Continue →'));next.onclick=()=>{if(step===0)game=$('vce-flow-game')?.value||game;if(step===4){root.append(node('p',tr('Séquence terminée. Une validation STAFF reste nécessaire pour attribuer des points.','Walkthrough completed. STAFF approval is still required to award points.')));next.disabled=true}else{step++;stage()}};
 controls.append(back,next);root.append(controls);
}
function start(id){
 const chosen=dataFor(id);if(!chosen)return;
 active=chosen;step=0;
 const root=$('modalBody');if(!root)return;
 let panel=$('vce-exercise-flow');if(!panel){panel=node('section','','vce-exercise-flow');panel.id='vce-exercise-flow';root.append(panel)}
 stage();
 panel.scrollIntoView({block:'nearest',behavior:'smooth'});
}
function init(){
 const cards=$('cards'),modal=$('modalBody');if(!cards||!modal)return;
 cards.addEventListener('click',e=>{
  const btn=e.target.closest('[data-id]');if(!btn)return;
  const id=btn.dataset.id;if(id)requestAnimationFrame(()=>start(id));
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();