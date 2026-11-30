/* VCE Coaching Evidence Engine v1. Deterministic heuristics, not an AI model.
 * All comparisons are distance-aligned. Hypotheses are never presented as proven causes.
 */
(function(root){'use strict';
const numeric=x=>typeof x==='number'&&Number.isFinite(x);
const mean=x=>x.length?x.reduce((a,b)=>a+b,0)/x.length:null;
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const spec={
 early_brake:{name:'Freinage trop anticipé',test:'Tester un repère de freinage légèrement décalé, à freinage équivalent, sans compromettre la corde.',validation:'Le temps de la portion baisse et la vitesse à la corde reste contrôlée.'},
 long_brake:{name:'Frein conservé trop longtemps',test:'Comparer le relâchement du frein sur 6 passages, avec même vitesse initiale.',validation:'La vitesse à la corde et le temps de sortie s’améliorent sans sous-virage.'},
 rotation:{name:'Rotation / trajectoire potentiellement limitante',test:'Comparer le point de corde, le volant et la vitesse minimale sur 8 passages.',validation:'Gain confirmé par la télémétrie et le tour complet, sans glissement supplémentaire.'},
 late_throttle:{name:'Remise des gaz retardée',test:'Essayer 8 sorties avec ouverture du volant et accélération progressive.',validation:'Vitesse de sortie mesurée supérieure sans patinage ni erreur.'},
 traction:{name:'Traction ou motricité à vérifier',test:'Comparer 8 sorties avec modulation des gaz et même rapport, vérifier le TC si disponible.',validation:'Le temps diminue après la sortie et les corrections sont réduites.'},
 gearing:{name:'Choix de rapport à examiner',test:'Comparer à vitesse similaire deux rapports sur une zone, si la voiture et les règles le permettent.',validation:'La vitesse à un repère fixe augmente de façon reproductible.'},
 unclear:{name:'Cause non isolée',test:'Collecter vitesse, frein, gaz et volant synchronisés à la distance sur les deux tours.',validation:'Une hypothèse doit expliquer une différence reproductible avant modification technique.'}
};
const median=x=>{const a=x.filter(numeric).sort((a,b)=>a-b);return a.length?(a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2):null};
function characterize(seg){
 const reasons=[],checks=[],measures=[],indicators=[];
 function evidence(code,weight,why,need){indicators.push({code,weight,why,need})}
 const speedDiff=numeric(seg.speed)&&numeric(seg.refSpeed)?seg.speed-seg.refSpeed:null;
 const brakeDiff=numeric(seg.brake)&&numeric(seg.refBrake)?seg.brake-seg.refBrake:null;
 const throttleDiff=numeric(seg.throttle)&&numeric(seg.refThrottle)?seg.throttle-seg.refThrottle:null;
 const steerDiff=numeric(seg.steer)&&numeric(seg.refSteer)?Math.abs(seg.steer)-Math.abs(seg.refSteer):null;
 if(speedDiff!==null)measures.push('Vitesse à mi-portion : '+speedDiff.toFixed(1)+' km/h vs référence');
 else checks.push('Vitesse manquante');
 if(brakeDiff!==null)measures.push('Différence de frein : '+Math.round(brakeDiff*100)+' points %');
 else checks.push('Frein manquant');
 if(throttleDiff!==null)measures.push('Différence de gaz : '+Math.round(throttleDiff*100)+' points %');
 else checks.push('Gaz manquant');
 if(speedDiff!==null&&speedDiff<-2.5){
  if(brakeDiff!==null&&brakeDiff>.13)evidence('long_brake',2,'Le pilote freine davantage au même point de piste.','Contrôler le point de début et de fin de freinage');
  if(throttleDiff!==null&&throttleDiff<-.13)evidence('late_throttle',2,'Le pilote accélère moins au même point de piste.','Contrôler les trajectoires et l’adhérence en sortie');
  if(steerDiff!==null&&steerDiff>.08)evidence('rotation',1,'Angle de volant plus important avec vitesse inférieure.','Vérifier glissement, trajectoire et setup');
  if(throttleDiff!==null&&throttleDiff>.12)evidence('traction',1,'Gaz plus ouverts mais vitesse inférieure.','Vérifier motricité et vitesse à la sortie');
 }
 if(brakeDiff!==null&&brakeDiff>.16&&speedDiff!==null&&speedDiff>-2.5)evidence('early_brake',.5,'Frein plus présent, mais la perte n’est pas encore isolée.','Contrôler chronologie de freinage');
 indicators.sort((a,b)=>b.weight-a.weight);
 const best=indicators[0];
 if(!best||best.weight<1.5)return {key:'unclear',name:spec.unclear.name,confidence:'insuffisant',indicators,measures,missing:checks,exercise:spec.unclear.test,validation:spec.unclear.validation};
 return {key:best.code,name:spec[best.code].name,confidence:'hypothèse à vérifier',indicators,measures,missing:checks,exercise:spec[best.code].test,validation:spec[best.code].validation};
}
function assessPlateau(rows,ctx={}){
 const safe=(n,min,max)=>numeric(n)&&n>=min&&n<=max?n:null;
 const data=rows.filter(r=>safe(r.finish,1,10000)!==null&&safe(r.field,2,10000)!==null&&r.finish<=r.field);
 const count=data.length,missing=[];
 const stats={count,place:median(data.map(x=>x.finish)),percentile:median(data.map(x=>(x.finish-1)/(x.field-1))),top5:count?data.filter(x=>x.finish<=5).length/count:null,
 qual:median(data.map(x=>safe(x.qual,1,10000))),net:median(data.map(x=>safe(x.grid,1,10000)!==null?x.grid-x.finish:null)),
 early:median(data.map(x=>safe(x.grid,1,10000)!==null&&safe(x.p3,1,10000)!==null?x.grid-x.p3:null)),
 late:median(data.map(x=>safe(x.p3,1,10000)!==null?x.p3-x.finish:null)),
 pace:median(data.map(x=>safe(x.gap,0,20))),incidents:median(data.map(x=>safe(x.incidents,0,100))),
 overtakes:median(data.map(x=>safe(x.overtakes,0,100))),traffic:median(data.map(x=>safe(x.traffic,0,1000))),
 tireDrop:median(data.map(x=>safe(x.tireDrop,0,20))),pitLoss:median(data.map(x=>safe(x.pitLoss,0,300)))
 };
 const coverage={qual:data.filter(x=>safe(x.qual,1,10000)!==null).length,grid:data.filter(x=>safe(x.grid,1,10000)!==null).length,p3:data.filter(x=>safe(x.p3,1,10000)!==null).length,gap:data.filter(x=>safe(x.gap,0,20)!==null).length,incidents:data.filter(x=>safe(x.incidents,0,100)!==null).length,traffic:data.filter(x=>safe(x.traffic,0,1000)!==null).length,tireDrop:data.filter(x=>safe(x.tireDrop,0,20)!==null).length,pitLoss:data.filter(x=>safe(x.pitLoss,0,300)!==null).length};
 const suggestions=[];
 function push(key,weight,evidence,needed){suggestions.push({key,weight,evidence,needed,verified:false})}
 if(count<5)missing.push('Minimum de 5 courses comparables recommandé avant conclusion ('+count+' documentées).');
 if(ctx.comparable!==true)missing.push('Conditions et niveau des adversaires non confirmés comme comparables.');
 if(coverage.qual<3)missing.push('Qualifications de 3 courses au moins');
 if(coverage.p3<3)missing.push('Position après trois tours pour distinguer départ et rythme de course');
 if(coverage.gap<3&&!numeric(ctx.paceGap))missing.push('Écart au rythme du top 3 à partir de tours en air libre');
 if(stats.qual!==null&&coverage.qual>=3&&stats.qual>5)push('qualifying',1,'Qualification médiane P'+stats.qual+'. Il faut vérifier si le plateau est dense et les écarts réels.', 'Chronos de qualification comparables');
 if(numeric(ctx.qualGap)&&ctx.qualGap>=.3)push('qualifying',2,'Écart de qualification renseigné : '+ctx.qualGap.toFixed(3)+' s/tour.','Vérifier 3 séances de qualification');
 const effectiveGap=stats.pace!==null&&coverage.gap>=3?stats.pace:ctx.paceGap;
 if(numeric(effectiveGap)&&effectiveGap>=.25)push('pace',2,'Déficit de rythme renseigné : '+effectiveGap.toFixed(3)+' s/tour.', 'Référence comparable et données de relais');
 if(stats.early!==null&&coverage.p3>=3&&stats.early<-.5)push('starts',2,'Perte médiane dans les 3 premiers tours : '+(-stats.early).toFixed(1)+' places.','Replays ou traces du départ');
 if(stats.net!==null&&coverage.grid>=3&&stats.net<-.5&&coverage.p3<3)push('racecraft',.7,'Perte de positions entre grille et arrivée ; phase inconnue.','Positions à T3 pour localiser la perte');
 if(stats.late!==null&&coverage.p3>=3&&stats.late<-.5)push('racecraft',1.5,'Perte de places après le troisième tour : '+(-stats.late).toFixed(1)+'.','Replay trafic, usure et stratégie');
 if(stats.incidents!==null&&coverage.incidents>=3&&stats.incidents>=1)push('consistency',1.5,'Incidents médian : '+stats.incidents+'.','Nature et gravité des incidents');
 if(stats.traffic!==null&&coverage.traffic>=3&&stats.traffic>5)push('racecraft',1,'Temps perdu en trafic déclaré : '+stats.traffic.toFixed(1)+' s.','Comparer au rythme libre et aux dépassements possibles');
 if(stats.tireDrop!==null&&coverage.tireDrop>=3&&stats.tireDrop>=.35)push('strategy',1.5,'Dégradation déclarée : '+stats.tireDrop.toFixed(2)+' s/tour.','Même carburant, météo et mélange pneumatique');
 if(stats.pitLoss!==null&&coverage.pitLoss>=3&&stats.pitLoss>3)push('strategy',1,'Perte aux stands déclarée : '+stats.pitLoss.toFixed(1)+' s par course.','Perte calculée relativement aux autres concurrents');
 if(ctx.self&&spec[ctx.self]===undefined)push(ctx.self,.25,'Ressenti du pilote : '+ctx.self+'.','Confirmation par observation indépendante');
 const scores=new Map();
 for(const x of suggestions){const v=scores.get(x.key)||{key:x.key,weight:0,evidence:[],needed:[]};v.weight+=x.weight;v.evidence.push(x.evidence);v.needed.push(x.needed);scores.set(x.key,v)}
 const ordered=[...scores.values()].sort((a,b)=>b.weight-a.weight);
 const primary=ordered[0]||null;
 const confirmed=!!(primary&&count>=5&&ctx.comparable===true&&primary.weight>=1.5&&primary.evidence.some(x=>!x.startsWith('Ressenti')));
 return {stats,coverage,missing,ordered,primary:confirmed?primary:null,provisional:primary,confirmed};
}
root.VCECoachingEvidence={characterize,assessPlateau,median,norm,version:1};
})(window);