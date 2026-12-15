// Attention belongs to a visible activity sequence. New events wait for a
// readable stopping point; a doorway or escalator is never a hand-off point.
export function activityOf(actor) {
  if(actor.liftTrip)return 'lift';
  if(actor.transport)return 'escalator';
  if(actor.cafeVisit&&actor.phase!=='to_cafe')return actor.moving?'walking':'leisure';
  if(actor.phase==='leaving'||actor.resumePhase==='leaving'&&actor.phase==='route_wait')return 'departure';
  if(actor.phase==='working')return 'building';
  if(actor.phase==='at_info')return 'inside';
  if(['settling','seated','rising','using_device','packing'].includes(actor.phase))return 'leisure';
  if(actor.phase==='in_store')return actor.focusProduct?'product':'inside';
  if(actor.inside)return 'inside';
  if(['entering','foyer','welcome'].includes(actor.phase))return 'arrival';
  return actor.moving?'walking':'browsing';
}
export function episodeOf(a){
  if(a.cafeVisit)return{kind:'cafe',key:'cafe:'+a.cafeVisit.seat?.id+':'+(a.cafeVisit.mode==='exit'?'return':'visit')};
  if(a.phase==='leaving'||a.resumePhase==='leaving'||a.inside&&a.intent&&a.intent.storeId!==a.inside)return{kind:'departure',key:'departure:'+a.inside};
  if(a.builder)return{kind:'work',key:'work:'+(a.inside||a.targetShop?.id)};
  if(a.infoVisit)return{kind:'info',key:'info'};
  const shop=a.intent?.storeId||a.targetShop?.id||a.inside;
  if(shop)return{kind:'shop',key:'shop:'+shop+':'+(a.intent?.product||a.focusProduct?.product?.id||'')};
  const activity=activityOf(a);
  return{kind:activity==='arrival'?'arrival':activity==='leisure'?'rest':'walk',key:activity==='leisure'?'rest:'+(a.seat?.id||a.leisure):activity==='arrival'?'arrival':'walk'};
}
const priorities={lift:58,escalator:58,product:62,inside:54,building:42,leisure:48,departure:60,arrival:62,walking:57,browsing:28};
const eventPriorities={inspect:18,enter_shop:20,exit_shop:20,building:10,arrival:18,leisure:12};
export class ActivityDirector {
  constructor(){this.subjectId=null;this.started=0;this.selected=new Map();this.events=new Map();this.observed=new Map();this.episodes=new Map();this.activity=null;this.productHold=null;this.reason='arrival';}
  reset(){this.subjectId=null;this.started=0;this.activity=null;this.productHold=null;}
  moment(event,time){if(event.actor&&eventPriorities[event.type])this.events.set(event.actor.id,{time,bonus:eventPriorities[event.type]});}
  record(a,time){
    const episode=episodeOf(a);let r=this.episodes.get(a.id);
    if(!r){r={seenAt:time,lastShown:-Infinity,shown:0};this.episodes.set(a.id,r);}
    if(r.key!==episode.key)Object.assign(r,episode,{since:time,coverage:-1,presented:false,presentedAt:null,finishedAt:null});
    const phase=activityOf(a)+':'+a.phase;
    if(r.phase!==phase){r.phase=phase;r.phaseSince=time;}
    return r;
  }
  focus(actor,time){
    if(this.subjectId!==actor.id){
      const previous=this.episodes.get(this.subjectId);if(previous)previous.lastShown=time;
      this.productHold=null;
    }
    this.subjectId=actor.id;this.started=time;this.selected.set(actor.id,time);
    const r=this.record(actor,time);r.lastShown=time;r.shown++;
    this.activity=activityOf(actor);
  }
  present(actor,time,shot){
    const r=this.record(actor,time);r.presentedAt=time;r.lastShown=time;r.presented=true;
    if(shot.role==='product')r.coverage=shot.coverage;
    if(shot.role==='product'&&shot.coverage===2||shot.role==='cafe'&&shot.coverage===1)r.finishedAt=time+4.5;
    if(shot.role==='info'&&shot.coverage===1)r.finishedAt=time+4.5;
  }
  holdProduct(actor,time){this.productHold={id:actor.id,storeId:actor.inside,productId:actor.focusProduct?.product?.id,until:time+18};}
  protected(a,r,time){
    const age=time-this.started,phaseAge=time-r.phaseSince;
    if(age<6)return true;
    const hold=this.productHold;
    if(hold?.id===a.id&&time<hold.until&&a.phase==='in_store'&&!a.moving&&a.inside===hold.storeId&&a.focusProduct?.product?.id===hold.productId)return true;
    const nearDoor=a.targetShop&&Math.hypot(a.x-a.targetShop.x,a.z-a.targetShop.z)<4;
    if(a.transport||['settling','rising','packing','cafe_settling','cafe_rising'].includes(a.phase))return age<100;
    if(a.moving&&(a.inside||nearDoor||a.phase==='entering'&&a.z<13.5))return age<80;
    if(a.phase==='cafe_seated'&&phaseAge<8)return true;
    if(r.finishedAt!==null)return time<r.finishedAt;
    if(a.phase==='in_store')return phaseAge<6||age<(r.presented?38:18);
    if(r.kind==='cafe'&&a.phase!=='cafe_seated')return age<90;
    if(a.phase==='cafe_seated')return phaseAge<8;
    if(r.kind==='shop'&&a.moving)return age<55;
    if(r.kind==='arrival')return age<22;
    if(a.moving)return age<24;
    return phaseAge<4||age<12;
  }
  choose(actors,time){
    const ids=new Set(actors.map(a=>a.id));
    for(const map of[this.events,this.selected,this.observed,this.episodes])for(const id of map.keys())if(!ids.has(id))map.delete(id);
    for(const a of actors){this.record(a,time);const key=activityOf(a)+':'+(a.focusProduct?.product?.id||'')+':'+(a.inside||'');if(this.observed.get(a.id)?.key!==key)this.observed.set(a.id,{key,since:time});}
    if(!actors.length){this.reset();return null;}
    const current=actors.find(a=>a.id===this.subjectId);
    if(current&&this.protected(current,this.episodes.get(current.id),time)){this.activity=activityOf(current);this.reason='finish-episode';return current;}
    // Once everyone has been introduced, a quiet unchanged scene need not
    // rotate through the same stationary people every twelve seconds.
    const fresh=actors.some(a=>a!==current&&(!this.episodes.get(a.id).shown||time-this.observed.get(a.id).since<12||time-(this.events.get(a.id)?.time??-Infinity)<12));
    if(current&&!current.moving&&!current.transport&&!fresh&&time-this.started<40){this.activity=activityOf(current);this.reason='quiet-action';return current;}
    const score=a=>{
      const r=this.episodes.get(a.id),event=this.events.get(a.id),recent=event?event.bonus*Math.max(0,1-(time-event.time)/12):0;
      const unseen=Number.isFinite(r.lastShown)?Math.min(44,Math.max(0,time-r.lastShown)*.6):52+Math.min(12,(time-r.seenAt)*.15);
      const stationary=!a.moving&&!a.transport,stale=stationary?Math.min(35,Math.max(0,time-this.observed.get(a.id).since-12)*.9):0;
      return priorities[activityOf(a)]+recent+unseen-stale-(a===current?14:0);
    };
    const ranked=[...actors].sort((a,b)=>score(b)-score(a)||this.episodes.get(a.id).lastShown-this.episodes.get(b.id).lastShown||String(a.id).localeCompare(String(b.id)));
    const subject=ranked[0];
    if(subject.id!==this.subjectId){this.reason=current?'episode-handoff':'arrival';this.focus(subject,time);}
    this.activity=activityOf(subject);return subject;
  }
  get state(){const r=this.episodes.get(this.subjectId);return{subjectId:this.subjectId,activity:this.activity,episode:r?.kind||null,episodeComplete:r?.finishedAt!==null&&r?.finishedAt!==undefined,reason:this.reason};}
}
