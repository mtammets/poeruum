import {forecast} from './mall-editing.js';
import {cinemaEndTime} from './mall-cinema.js';
import {arrivalViews,storyCandidates,storyAssessment,storyCoverage,storyPlace,storyCut} from './mall-story-shots.js';

const arriving=a=>['entering','foyer','welcome'].includes(a.phase);
const intent=a=>[a.intent?.storeId||'',a.intent?.product||'',!!a.intent?.reading].join(':');
const action=a=>[intent(a),a.departed?'departure':a.phase==='in_store'?'inside':a.cafeVisit?'cafe':'walk',
  a.phase==='in_store'?a.focusProduct?.product?.id||'':''].join(':');
const sourceId=s=>s?.cinema?.sourceId||s?.sourceId||s?.id;
// Rebuilding a resized view can reset the renderer's travel clock while its
// retained image stays visible. That must not reset the editor's hold clock.
const editAge=(stage,time,cutAt)=>Math.max(stage.shotAge||0,time-cutAt);
export const storyCutDeadline=shot=>{
  const end=shot.cinema?cinemaEndTime(shot)-.35:shot.motion?.seconds?shot.motion.seconds-.35:Infinity;
  return Math.min(shot.duration??(Number.isFinite(end)?end:6),end);
};

// One editor owns both the architecture film and the visitor's short scenes.
// It edits events, rather than indefinitely attaching the camera to a person.
export class MallStoryDirector{
  constructor(){
    this.records=new Map();this.episode=null;this.plan=null;this.subjectId=null;
    this.nextAt=0;this.lastShot=null;this.cutAt=0;this.sequence=0;this.releaseCursor=0;
    this.history=[];this.mode='tour';this.bridgeCount=0;this.now=0;this.previous=null;
  }
  reset(stage,time=0,{forget=false}={}){
    stage.cancelPreload();this.episode=null;this.plan=null;this.subjectId=null;this.nextAt=time;
    this.lastShot=null;this.cutAt=time;this.mode='tour';this.previous=null;if(forget)this.records.clear();
  }
  resize(stage){
    // Recompose the next rig for the new aspect, keeping the story and its
    // clock. Fullscreen and mobile browser chrome must not replay an arrival.
    stage.cancelPreload();this.plan=null;
    if(this.episode)this.episode.releasing=false;
  }
  observe(actors,time,wallTime){
    const ids=new Set(actors.map(a=>a.id));
    for(const id of this.records.keys())if(!ids.has(id))this.records.delete(id);
    for(const a of actors){
      let r=this.records.get(a.id);
      if(!r){r={seenAt:time,lastShown:-Infinity,coveredKey:null,arrivalShown:false,
        fresh:arriving(a)&&wallTime-(a.intent?.entered??0)<15000};this.records.set(a.id,r);}
      const key=action(a);if(key!==r.key){r.key=key;r.changedAt=time;}
    }
  }
  begin(stage,scenery,actor,time,kind){
    this.previous=scenery.previous||this.previous;
    scenery.reset(stage);stage.cancelPreload();this.plan=null;
    this.episode={subjectId:actor.id,kind,key:action(actor),intent:intent(actor),selectedAt:time,
      started:null,cuts:0,used:new Set(),beat:'establish',releasing:false};
    this.mode=kind;this.subjectId=actor.id;
    if(kind==='arrival')this.records.get(actor.id).arrivalShown=true;
  }
  commit(stage,shot,time,{actor=null,beat='scenery',bridge=false,continuity=null}={}){
    const previous=stage.shot;
    if(!stage.commitShot(shot))return false;
    this.previous=previous;this.cutAt=time;this.lastShot=shot.id;
    this.history.push({sequence:++this.sequence,time,shot:shot.id,subjectId:actor?.id||null,beat,
      cinema:!!shot.cinema,exterior:shot.space==='exterior',bridge,continuity});
    if(this.history.length>100)this.history.shift();
    return true;
  }
  bridge(stage,overview,arrival,time,actor){
    const age=editAge(stage,time,this.cutAt);
    if(time-this.cutAt<.2||age<storyCutDeadline(stage.shot))return;
    const options=[this.previous,overview,arrival].filter(s=>s&&!s.rare&&s.framing!=='product'
      &&(!actor?.inside||!s.storeId||s.storeId===actor.inside)&&stage.hasShot(s))
      .filter(s=>!actor||s===overview||s===arrival||storyCut(stage,stage.shot,s,actor,{age}).allowed
        &&storyCoverage(stage,s,actor,{seconds:2.6}));
    const source=options.find(s=>sourceId(s)!==sourceId(stage.shot))||options[0];if(!source)return;
    const id='story:bridge:'+(++this.bridgeCount),shot=source.cinema
      ?{...source,id,bridge:true,cinema:{...source.cinema,sourceId:sourceId(source)}}
      :{...source,id,sourceId:sourceId(source),sourceShot:source.sourceShot||source,bridge:true,duration:6,
        motion:{startZoom:1.006,zoom:1.035,seconds:14,ease:0}};
    this.commit(stage,shot,time,{beat:'transition',bridge:true});
  }
  finish(stage,scenery,time){
    const e=this.episode,r=this.records.get(e?.subjectId);
    if(r){if(e.presentedKey)r.coveredKey=e.presentedKey;r.lastShown=time;}
    this.episode=null;this.plan=null;this.subjectId=null;this.mode='tour';this.nextAt=time+9;
    scenery.resume(stage,time);
  }
  release(stage,scenery,tour,overview,arrival,actor,time){
    const e=this.episode;this.mode='release';
    if(!e.releasing){
      e.releasing=true;this.plan=null;stage.cancelPreload();
      const ids=actor?.cafeVisit||actor?.floorHeight>5
        ?['scenery:drone-cafe-west','scenery:drone-cafe-rear','scenery:drone-west-parallel']
        :['scenery:drone-building-close','scenery:drone-east-arc','scenery:drone-west-parallel','scenery:building'];
      const options=ids.map(id=>tour.find(s=>s.id===id)).filter(Boolean);
      const shot=options[this.releaseCursor++%options.length]||tour.find(s=>s.space==='exterior'&&!s.rare);
      if(shot)this.plan={shot,beat:'release',created:time};
    }
    if(!this.plan){this.finish(stage,scenery,time);return;}
    stage.preload(this.plan.shot,true);
    if(editAge(stage,time,this.cutAt)>=storyCutDeadline(stage.shot)&&this.commit(stage,this.plan.shot,time,{beat:'release'})){this.finish(stage,scenery,time);return;}
  }
  findPlan(stage,layout,actor,time){
    const e=this.episode,preparation=Math.min(7,(stage.preparationSeconds||2)*2+.3);
    const age=editAge(stage,time,this.cutAt),remaining=e.cuts?Math.max(0,storyCutDeadline(stage.shot)-age):0;
    const delay=Math.max(remaining,preparation);
    const beat=e.beat;
    if(e.kind==='arrival'&&e.cuts===0)return{shot:arrivalViews(layout,stage.aspect).wide,beat:'arrival',created:time};
    const currentId=stage.shot.cinema?.sourceId||stage.shot.id;
    const candidates=[...storyCandidates(layout,forecast(actor,delay),stage.aspect,beat),
      ...storyCandidates(layout,actor,stage.aspect,beat)]
      .filter((s,i,all)=>s&&(s.cinema?.sourceId||s.id)!==currentId&&!e.used.has(s.id)&&all.findIndex(v=>v.id===s.id)===i);
    const options=[];
    for(const shot of candidates){
      const ready=stage.hasShot(shot),lead=ready?remaining:delay;
      if(!storyCoverage(stage,shot,actor,{delay:lead,seconds:Math.min(3.5,shot.duration||6)}))continue;
      const continuity=storyCut(stage,stage.shot,shot,actor,{age,delay:lead});
      if(!continuity.allowed)continue;
      options.push({shot,beat,created:time,score:continuity.shift*.6+Math.abs(Math.min(4,continuity.contrast)-1.8)*.1+(ready?0:.3)});
    }
    if(options.length)return options.sort((a,b)=>a.score-b.score)[0];
    const place=e.kind!=='arrival'&&beat==='establish'&&storyPlace(layout,actor,stage.aspect);
    if(place&&place.id!==currentId)return{shot:place,beat:'place',created:time};
    return null;
  }
  update(stage,context){
    const active=this.edit(stage,context);
    if(active&&stage.shot.cinema&&!stage.hasShot(context.overview))stage.preload(context.overview);
    // This guard owns every waiting branch, including the first visitor shot
    // while the outgoing architectural ride is still on screen.
    if(active)this.bridge(stage,context.overview,arrivalViews(context.layout,stage.aspect).wide,context.time,
      context.actors.find(a=>a.id===this.subjectId));
    return active;
  }
  edit(stage,{layout,actors,waiting=[],time,wallTime=Date.now(),scenery,tour,overview,force=false}){
    this.now=time;
    if(this.lastShot!==stage.shot.id){this.lastShot=stage.shot.id;this.cutAt=time;}
    const arrival=arrivalViews(layout,stage.aspect);
    stage.reserveShot?.(arrival.wide);
    const people=[...actors.filter(a=>!a.builder),...waiting.filter(v=>!v.builder).map(v=>({id:v.id,
      ...layout.spawn,phase:'entering',scale:1.46,intent:v,queued:true,moving:false}))];
    this.observe(people,time,wallTime);
    // Refill the reserved entrance after resize/photo invalidation as well.
    // It owns one colour/depth target, never a third cinematic proxy on phones.
    if(!stage.hasShot(arrival.wide)){stage.preload(arrival.wide,true);return true;}
    if(this.episode?.kind==='arrival'&&stage.shot.role==='entry-outside'){
      for(const a of people)if(arriving(a)&&!a.queued&&storyAssessment(stage,stage.shot,a,stage.diagnostics?.cinema?.age||0).safe)this.records.get(a.id).arrivalShown=true;
    }
    const urgent=people.filter(a=>{
      const r=this.records.get(a.id);return r.fresh&&!r.arrivalShown&&arriving(a)&&time-r.seenAt<24;
    }).sort((a,b)=>this.records.get(a.id).seenAt-this.records.get(b.id).seenAt)[0];
    if(urgent&&time-this.cutAt>=2.4&&(!this.episode||this.episode.kind!=='arrival'||time-(this.episode.started??this.episode.selectedAt)>10)){
      if(this.episode){const r=this.records.get(this.subjectId);if(r)r.lastShown=time;}
      this.begin(stage,scenery,urgent,time,'arrival');
    }
    if(!this.episode){
      if(time>=this.nextAt&&time-this.cutAt>=3){
        const eligible=people.filter(a=>!a.queued&&!a.departed&&a.phase!=='leaving').filter(a=>{
          const r=this.records.get(a.id);return r.key!==r.coveredKey||time-r.lastShown>75;
        }).sort((a,b)=>{
          const score=a=>{const r=this.records.get(a.id);return(r.key!==r.coveredKey?30:0)+(a.phase==='in_store'?18:0)+Math.min(60,time-r.lastShown);};
          return score(b)-score(a)||this.records.get(a.id).seenAt-this.records.get(b.id).seenAt;
        });
        if(eligible[0])this.begin(stage,scenery,eligible[0],time,'visit');
      }
      if(!this.episode){this.mode='tour';return false;}
    }
    const e=this.episode,actor=people.find(a=>a.id===e.subjectId);
    // Once the object has been shown, finish that look with one reaction.
    // A long walk or a resize must not spend the episode's budget halfway
    // through this pair. The grace is bounded; it never restarts the episode.
    const completingReaction=e.beat==='reaction'&&e.detailAt!==undefined&&time-e.detailAt<14;
    const expired=time-(e.started??e.selectedAt)>(e.kind==='arrival'?24:22)||e.cuts>=(e.kind==='arrival'?3:4);
    if(!actor||e.releasing||expired&&!completingReaction){
      this.release(stage,scenery,tour,overview,arrival.wide,actor,time);return true;
    }
    if(e.key!==action(actor)){
      e.key=action(actor);
      const anticipated=this.plan?.shot.productId&&this.plan.shot.productId===actor.focusProduct?.product.id&&actor.phase==='in_store';
      e.beat=anticipated?this.plan.beat:'establish';if(!anticipated){this.plan=null;stage.cancelPreload();}
    }
    if(this.plan&&time-this.plan.created>12){this.plan=null;stage.cancelPreload();}
    this.plan??=this.findPlan(stage,layout,actor,time);
    if(!this.plan){
      if(!completingReaction&&(e.cuts?editAge(stage,time,this.cutAt)>=Math.max(2,storyCutDeadline(stage.shot)-(stage.preparationSeconds||2)*2):time-e.selectedAt>6))this.release(stage,scenery,tour,overview,arrival.wide,actor,time);
      return true;
    }
    stage.preload(this.plan.shot,true);
    const held=time-this.cutAt,age=editAge(stage,time,this.cutAt);
    const unsafe=e.cuts>0&&!actor.queued&&held>=3&&!storyCoverage(stage,stage.shot,actor,{age,seconds:1});
    const due=(e.cuts===0&&!stage.shot.bridge||stage.shot.bridge&&held>=2.4)||force&&held>=3||age>=storyCutDeadline(stage.shot)||unsafe;
    if(due&&stage.hasShot(this.plan.shot)){
      const firstArrival=e.kind==='arrival'&&e.cuts===0;
      const continuity=storyCut(stage,stage.shot,this.plan.shot,actor,{age});
      if(firstArrival||this.plan.beat==='place'||continuity.allowed&&storyCoverage(stage,this.plan.shot,actor,{seconds:3.5})){
        const plan=this.plan;
        if(this.commit(stage,plan.shot,time,{actor,beat:plan.beat,continuity})){
          e.started??=time;e.cuts++;e.used.add(plan.shot.id);this.plan=null;if(plan.beat!=='place')e.presentedKey=e.key;
          if(plan.beat==='detail')e.detailAt=time;
          const product=actor.phase==='in_store'&&!actor.moving&&actor.focusProduct;
          e.beat=plan.beat==='place'?'establish':product?(plan.beat==='detail'?'reaction':plan.beat==='reaction'?'release':'detail'):'action';
          if(e.beat==='release')e.cuts=4;
          const r=this.records.get(actor.id);r.lastShown=time;
        }
      }else{this.plan=null;stage.cancelPreload();}
    }
    return true;
  }
  get state(){return{mode:this.mode,subjectId:this.subjectId,episode:this.episode?.kind||null,
    beat:this.episode?.beat||null,held:this.now-this.cutAt,planned:this.plan?.shot.id||null,
    cuts:this.sequence};}
}
