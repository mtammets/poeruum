import {liftHeight} from './mall-lift-layout.js';
import {escalatorHeight,ESCALATOR_SPEED} from './mall-cafe-layout.js';
import {PerspectiveCamera,OrthographicCamera,Vector3} from '../vendor/three.module.min.js';
import {motionFraming} from './mall-framing.js';
import {visualPosition} from './mall-leisure.js';
import {walkingSpeed,walkingStep} from './mall-walking.js';
const cameras=new Map(),point=new Vector3();
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function forecast(actor,seconds){
  if(actor.transport==='lift')return{...actor,floorHeight:actor.liftMotion?liftHeight(actor.liftMotion.from,actor.liftMotion.to,actor.liftMotion.elapsed+seconds):actor.floorHeight};
  if(actor.transport){const direction=actor.transport==='up'?1:-1,z=Math.max(-9.1,Math.min(5.1,actor.z-direction*seconds*ESCALATOR_SPEED));return{...actor,z,floorHeight:escalatorHeight(z)};}
  if(!actor.moving)return actor;
  const speed=walkingSpeed(actor);
  let x=actor.x,z=actor.z,left=seconds*speed,index=0;
  const path=actor.path||[];
  if(actor.walkVelocity===undefined||actor.phase==='lift_exit'){
    for(const next of path){const distance=Math.hypot(next.x-x,next.z-z);if(distance>left){x+=(next.x-x)*left/distance;z+=(next.z-z)*left/distance;left=0;break;}x=next.x;z=next.z;left-=distance;index++;}
  }else{
    // Predict the same acceleration and destination braking as the walker.
    // Staff and lift boarding retain their separately controlled motion.
    const predicted={...actor,path:[...path]};let remaining=seconds;
    while(remaining>0&&predicted.path.length){
      const next=predicted.path[0],distance=Math.hypot(next.x-predicted.x,next.z-predicted.z);
      if(distance<.025){predicted.path.shift();index++;continue;}
      const dt=Math.min(.025,remaining),step=Math.min(distance,walkingStep(predicted,dt));
      predicted.x+=(next.x-predicted.x)*step/distance;predicted.z+=(next.z-predicted.z)*step/distance;remaining-=dt;
    }
    x=predicted.x;z=predicted.z;left=remaining*speed;
  }
  if(actor.cafeVisit&&path.length&&index===path.length&&left>0){
    const up=actor.phase==='to_cafe'&&Math.abs(x-6.1)<.25&&Math.abs(z-5.1)<.25;
    const down=actor.phase==='cafe_walk'&&actor.cafeVisit.mode==='exit'&&Math.abs(x-8.1)<.25&&Math.abs(z+9.1)<.25;
    if(up||down){z=clamp(z+(up?-1:1)*left/speed*ESCALATOR_SPEED,-9.1,5.1);return{...actor,x,z,floorHeight:escalatorHeight(z),transport:up?'up':'down',moving:false,path:[]};}
  }
  return{...actor,x,z,path:path.slice(index)};
}
export function measureShot(shot,actor,aspect=16/9,crop=motionFraming(shot.motion,0)){
  actor={...actor,...visualPosition(actor)};
  const eye={x:shot.x+shot.offset[0],z:shot.z+shot.offset[2]};
  const key=[shot.interior||shot.perspective?'p':'o',aspect,shot.x,shot.z,shot.height,...shot.offset,shot.fov,shot.width].join(':');
  let camera=cameras.get(key);
  if(!camera){
    camera=shot.interior||shot.perspective?new PerspectiveCamera():new OrthographicCamera();
    camera.near=.08;camera.far=400;camera.zoom=1;
    if(camera.isPerspectiveCamera){camera.aspect=aspect;camera.fov=shot.fov||60;}
    else{camera.left=-shot.width/2;camera.right=shot.width/2;camera.top=shot.width/aspect/2;camera.bottom=-camera.top;}
    camera.position.set(eye.x,shot.height+shot.offset[1],eye.z);camera.lookAt(shot.x,shot.height,shot.z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    cameras.set(key,camera);if(cameras.size>128)cameras.delete(cameras.keys().next().value);
  }
  const height=(actor.scale||1.46)*2.1+.08,project=(x,y,z)=>{point.set(x,y,z).project(camera);return{x:(point.x-2*crop.x)*crop.zoom,y:(point.y-2*crop.y)*crop.zoom,z:point.z};};
  const floor=actor.floorHeight??0,center=project(actor.x,floor+height/2,actor.z),head=project(actor.x,floor+height,actor.z),feet=project(actor.x,floor+.07,actor.z);
  const length=Math.hypot(shot.offset[0],shot.offset[2]),rx=shot.offset[2]/length,rz=-shot.offset[0]/length;
  const left=project(actor.x-rx*.48,floor+height/2,actor.z-rz*.48),right=project(actor.x+rx*.48,floor+height/2,actor.z+rz*.48);
  const next=actor.path?.[0],dx=next?next.x-actor.x:Math.sin(actor.angle||0),dz=next?next.z-actor.z:Math.cos(actor.angle||0),d=Math.hypot(dx,dz)||1;
  const e=Math.hypot(eye.x-actor.x,eye.z-actor.z)||1,axis=((eye.z-actor.z)*dx-(eye.x-actor.x)*dz)/(e*d);
  const x=Math.max(Math.abs(left.x),Math.abs(right.x));
  const fullBody=center.z>=-1&&center.z<=1&&x<.91&&head.y<.91&&feet.y>-.91;
  const matchesProduct=!shot.productId||actor.phase==='in_store'&&!actor.moving&&actor.inside===shot.storeId&&actor.focusProduct?.product?.id===shot.productId;
  let required=[left,right,head,feet],focus=center;
  if(shot.framing==='medium'){
    const bottom=(actor.scale||1.46)*.83;
    required=[head,project(actor.x,floor+bottom,actor.z),...[-1,1].flatMap(side=>[bottom,height-.2].map(y=>project(actor.x+rx*.48*side,floor+y,actor.z+rz*.48*side)))];
    focus=project(actor.x,floor+(height+bottom)/2,actor.z);
  }else if(shot.framing==='product'&&shot.productFrame){
    const f=shot.productFrame,tx=Math.cos(f.rotation),tz=-Math.sin(f.rotation);
    required=[-1,1].flatMap(side=>[-1,1].map(up=>project(f.x+tx*f.width/2*side,f.y+f.height/2*up,f.z+tz*f.width/2*side)));
    focus=project(f.x,f.y,f.z);
  }
  const top=Math.max(...required.map(p=>p.y)),bottom=Math.min(...required.map(p=>p.y)),edge=Math.max(...required.map(p=>Math.abs(p.x)));
  const inDepth=required.every(p=>p.z>=-1&&p.z<=1);
  return{x:focus.x,y:focus.y,size:top-bottom,bodySize:Math.abs(head.y-feet.y),top,bottom,axis,eye,fullBody,
    fits:matchesProduct&&inDepth&&edge<.91&&top<.91&&bottom>-.91,
    comfortable:matchesProduct&&inDepth&&edge<.64&&top<.84&&bottom>-.84};
}
export function assessShot(stage,shot,actor,crop=motionFraming(shot.motion,0)){
  const frame=measureShot(shot,actor,stage.aspect,crop);
  const visibility=frame.fits&&stage.visibility?stage.visibility(shot,actor):{clear:frame.fits,visibleFraction:frame.fits?1:0};
  return{...frame,...visibility,safe:frame.fits&&visibility.clear};
}
export function coversPath(stage,shot,actor,seconds=3.8,crop=motionFraming(shot.motion,0)){
  return [0,.33,.67,1].every(t=>assessShot(stage,shot,forecast(actor,seconds*t),crop).safe);
}
// Passing a narrow foreground post is part of continuous action, not an
// instruction to cut. Reject sustained concealment and every framing loss.
export function holdsAction(stage,shot,actor,seconds=4.2,crop=motionFraming(shot.motion,0)){
  if(!actor.transport&&(!actor.moving||!actor.path?.length))return assessShot(stage,shot,actor,crop).safe;
  const steps=Math.max(2,Math.ceil(seconds/.45));let concealed=0;
  for(let i=0;i<=steps;i++){
    const view=assessShot(stage,shot,forecast(actor,seconds*i/steps),crop);
    if(!view.fits)return false;
    concealed=!view.clear?concealed+seconds/steps:0;
    if(concealed>1.2)return false;
  }
  return true;
}
export function reversesDirection(before,after,actor){return (actor.moving||actor.phase==='in_store'&&actor.focusProduct)&&Math.abs(before.axis)>.18&&Math.abs(after.axis)>.18&&before.axis*after.axis<0;}
export function angleChange(before,after,actor){
  const ax=before.eye.x-actor.x,az=before.eye.z-actor.z,bx=after.eye.x-actor.x,bz=after.eye.z-actor.z;
  return Math.acos(clamp((ax*bx+az*bz)/(Math.hypot(ax,az)*Math.hypot(bx,bz)),-1,1))*180/Math.PI;
}
export function editBeat(actor){
  if(actor.cafeVisit)return 'cafe:'+actor.id+':'+(actor.transport||actor.phase);
  if(['settling','seated','rising','using_device','packing'].includes(actor.phase))return'leisure:'+actor.id+':'+(actor.seat?.id||actor.leisure);
  const leaving=actor.phase==='leaving'||actor.resumePhase==='leaving'||actor.inside&&actor.intent.storeId!==actor.inside;
  if(actor.inside)return`${actor.inside}:${leaving?'return':actor.phase==='in_store'?'product:'+actor.focusProduct?.product.id:actor.phase==='working'?'work':'inside'}`;
  return leaving?'departure':['entering','foyer','welcome'].includes(actor.phase)?'arrival':'hall';
}
// An axial change of lens reuses the same background and depth. Its crop is
// fixed for the entire take. This gives a real size contrast without waiting
// for a second architecture render or jumping across the action line.
export function coverageShots(shots){
  return shots.flatMap(shot=>{
    if(!shot||shot.sourceId||shot.framing==='product'||shot.framing==='medium'||['product','scenery','entry-inside','entry-outside'].includes(shot.role))return[shot];
    const variant=(zoom,name,framing=shot.framing,pan=0)=>({...shot,id:shot.id+':'+name,sourceId:shot.id,sourceShot:shot,
      motion:{startZoom:zoom,zoom,seconds:1,pan:[[0,pan],[0,pan],[0,pan]]},framing,shotSize:framing==='medium'?'medium':'full',lens:name});
    return[shot,variant(1.65,'closer'),variant(2.65,'medium','medium',.07)];
  });
}
export function belongsToScene(shot,actor){
  if(shot.role==='scenery')return false;
  if(shot.storeId)return shot.storeId===actor.inside||!actor.inside&&shot.storeId===actor.targetShop?.id;
  if(actor.inside)return false;
  if(shot.role==='entry-outside')return actor.z>9&&Math.abs(actor.x)<4;
  if(shot.role==='entry-inside')return actor.z>4&&Math.abs(actor.x)<6;
  if(shot.role==='cafe')return (actor.floorHeight||0)>5;
  if(shot.role==='lift')return !!actor.liftTrip;
  if(shot.role==='escalator')return !!actor.cafeVisit&&!actor.liftTrip;
  return (actor.floorHeight||0)<4&&!actor.transport;
}
export function scaleContrast(before,after){
  const a=before.bodySize??before.size,b=after.bodySize??after.size;
  return Math.max(a/b,b/a);
}
export function neutralInsertCut(current,next){
  return next.framing==='product'&&!!next.productId&&current.storeId===next.storeId||current.framing==='product'&&next.framing==='medium'&&!!current.productId&&current.productId===next.productId;
}
function roomReset(current,next,before,actor){return !actor.moving&&!!actor.inside&&next.role==='context'&&next.storeId===actor.inside&&(!before.safe||current.role==='door');}
export function cutGrammar(current,next,before,after){
  // Looking at the object and returning to the face is a change of subject
// within the action. All other cuts must visibly change the person's scale;
// a different role name or a large angle alone does not justify a cut.
  const insert=current.framing==='product'||next.framing==='product';
  const contrast=scaleContrast(before,after);
  const legible=Math.max(before.bodySize??before.size,after.bodySize??after.size)>=.7;
  return{allowed:insert||contrast>=1.5,legible,contrast,motivation:insert?'look-object-reaction':contrast>=1.5?(after.bodySize>before.bodySize?'closer':'release'):'same-size'};
}
// The displayed subject and the proposed next subject are separate. A pending
// render never changes the visible story, sound focus, or cut timer.
export class ContinuityEditor{
  constructor(){this.subjectId=null;this.started=-10;this.plan=null;this.preview=null;this.history=[];this.sequence=0;this.coverage=new Map();this.obscuredSince=null;}
  reset({forgetCoverage=false}={}){this.subjectId=null;this.started=-10;this.plan=null;this.preview=null;this.obscuredSince=null;if(forgetCoverage)this.coverage.clear();}
  anticipate(stage,actor,shot){if(!shot)return;this.preview={subjectId:actor.id,shot};stage.preload(shot);}
  get age(){return this.now-this.started;}
  update(stage,actor,candidates,time,{force=false,onCut=()=>{}}={}){
    this.now=time;if(!actor)return false;
    const arriving=['entering','foyer','welcome'].includes(actor.phase);
    if(this.subjectId===actor.id&&!arriving)candidates=coverageShots(candidates);
    const same=this.subjectId===actor.id,current=stage.shot,beat=editBeat(actor),crop=stage.diagnostics.framing,desired=candidates[0];
    const before=assessShot(stage,current,actor,crop);
    if(before.clear||!same)this.obscuredSince=null;else this.obscuredSince??=time;
    const urgent=!same||!before.fits||this.obscuredSince!==null&&time-this.obscuredSince>1.2||current.aspect&&current.aspect!==stage.aspect;
    const leavingFrame=!holdsAction(stage,current,actor,1.3,crop);
    if(this.plan&&(this.plan.subjectId!==actor.id||!actor.moving&&(this.plan.shot.role!==desired?.role||this.plan.shot.coverage!==desired?.coverage||this.plan.shot.productId!==desired?.productId)||!candidates.some(s=>s.role===this.plan.shot.role&&s.coverage===this.plan.shot.coverage&&s.productId===this.plan.shot.productId&&s.storeId===this.plan.shot.storeId))){
      stage.cancelPreload();this.plan=null;
    }
    // Keep the release already being prepared while someone puts a device
    // away. Starting a different walking angle here used to discard that work.
    const preview=this.preview?.subjectId===actor.id&&this.preview.shot.role===desired?.role&&this.preview.shot.coverage===desired?.coverage?this.preview.shot:null;
    if(preview){candidates=[preview,...candidates];if(!this.plan&&assessShot(stage,preview,forecast(actor,2.8)).safe&&!reversesDirection(before,measureShot(preview,actor,stage.aspect),actor))this.plan={shot:preview,subjectId:actor.id,beat};}
    if(this.plan)stage.preload(this.plan.shot);
    const roleChanged=desired&&(desired.role!==current.role||desired.productId!==current.productId),coverageChanged=['building','product','cafe','escalator','lift','info'].includes(current.role)&&desired?.coverage!==current.coverage;
    const edgeDeparture=actor.phase==='leaving'&&actor.z>11.1&&desired?.role==='entry-outside';
    // Hold a readable piece of action. A walking station is replaced because
    // the visitor is leaving it, never merely because a grid coordinate changed.
    if(same&&!force&&!urgent&&!leavingFrame&&!roleChanged&&!coverageChanged&&current.role!=='product'){
      if(!this.plan&&!['leisure','building'].includes(current.role))this.prepare(stage,actor,candidates,beat,current,before,3.8);
      return false;
    }
    if(same&&!force&&!urgent&&!edgeDeparture&&(!leavingFrame&&this.age<(current.minHold??5.5)||this.age<5.5&&holdsAction(stage,current,actor,1.3,crop))){
      this.prepare(stage,actor,candidates,beat,current,before,2.2);return false;
    }
    const familiar=[...this.coverage.values()].filter(s=>s.role===desired?.role&&s.storeId===desired?.storeId&&s.productId===desired?.productId&&Math.hypot(s.x-actor.x,s.z-actor.z)<13&&s.coverage===desired?.coverage);
    const rescue=same&&(urgent||!holdsAction(stage,current,actor,1.3,crop))?(arriving?stage.readyShots||[]:coverageShots(stage.readyShots||[])).filter(s=>(!s.productId||s.productId===actor.focusProduct?.product?.id)&&belongsToScene(s,actor)):[];
    const options=[...(this.plan?[this.plan.shot]:[]),...candidates,...familiar,...rescue];
    const ranked=options.filter((s,i)=>s&&stage.hasShot(s)&&(!same||s.id!==current.id)&&options.findIndex(o=>o.id===s.id)===i).map(shot=>{
      const after=assessShot(stage,shot,actor),reversed=same&&!neutralInsertCut(current,shot)&&!roomReset(current,shot,before,actor)&&reversesDirection(before,after,actor);
      const grammar=cutGrammar(current,shot,before,after),sameSource=(shot.sourceId||shot.id)===(current.sourceId||current.id);
      const progress=shot.role===desired?.role&&shot.coverage===desired?.coverage&&shot.productId===desired?.productId;
      const motivated=!same||force||urgent||leavingFrame||progress;
      // The outside release deliberately ends with a walk out of frame. It
      // needs a readable start, not another five seconds of centred coverage.
      const release=edgeDeparture&&shot.role==='entry-outside',duration=release?1.3:5;
      return{shot,after,grammar,valid:motivated&&(!same||grammar.allowed)&&!reversed&&after.safe&&holdsAction(stage,shot,actor,duration),
        score:Math.abs(after.x-before.x)*.5+Math.abs(after.x)*.35+(shot.qualityPenalty||0)+(rescue.includes(shot)?4:0)+(release?-6:0)+(sameSource?-1:0)+(!grammar.legible&&!sameSource?1.5:0)+Math.abs(grammar.contrast-1.85)*.12};
    }).filter(o=>o.valid).sort((a,b)=>a.score-b.score);
    // Readiness alone is insufficient: use the person's *current* position and
    // direction to reject a stale doorway/close-up prepared a few seconds ago.
    // Establish the empty entrance while the new visitor is still beyond its
    // edge. Requiring a fully framed body here would cut in after the arrival.
    const edgeArrival=!same&&actor.phase==='entering'&&actor.z>26&&desired?.role==='entry-outside'&&stage.hasShot(desired);
    const ready=edgeArrival?{shot:desired,after:assessShot(stage,desired,actor),grammar:{contrast:1,motivation:'enter-frame'}}:ranked.find(o=>stage.hasShot(o.shot));
    if(ready){
      onCut({phase:'before',actor});
      if(!stage.commitShot(ready.shot))return false;
      const event={sequence:++this.sequence,time,held:time-this.started,from:current.id,to:ready.shot.id,fromSubject:this.subjectId,subject:actor.id,beat,moving:actor.moving,eyeline:!!(actor.phase==='in_store'&&actor.focusProduct),before,after:ready.after,shotSize:ready.shot.shotSize||'wide',axisReset:neutralInsertCut(current,ready.shot)||roomReset(current,ready.shot,before,actor),contrast:ready.grammar.contrast,motivation:!same?'new-subject':ready.grammar.motivation,reason:!same?'subject':roleChanged?'action':leavingFrame?'follow':'detail'};
      this.subjectId=actor.id;this.started=time;this.obscuredSince=null;this.plan=null;if(this.preview?.shot.id===ready.shot.id)this.preview=null;this.coverage.set(ready.shot.id,ready.shot);if(this.coverage.size>24)this.coverage.delete(this.coverage.keys().next().value);
      this.history.push(event);if(this.history.length>60)this.history.shift();onCut({phase:'after',actor,shot:ready.shot,event});return true;
    }
    if(this.plan&&stage.hasShot(this.plan.shot)&&!ranked.some(o=>o.shot.id===this.plan.shot.id)){
      const a=forecast(actor,2.4),next=assessShot(stage,this.plan.shot,a),prior=measureShot(current,a,stage.aspect,crop);
      if(!holdsAction(stage,this.plan.shot,a,3.4)||!neutralInsertCut(current,this.plan.shot)&&reversesDirection(prior,next,a)||!cutGrammar(current,this.plan.shot,prior,next).allowed)this.plan=null;
    }
    this.prepare(stage,actor,candidates,beat,current,before,2.4);return false;
  }
  prepare(stage,actor,candidates,beat,current,before,seconds){
    if(this.plan)return;
    const future=forecast(actor,Math.max(seconds,stage.preparationSeconds||0)),same=this.subjectId===actor.id;
    const futureBefore=measureShot(current,future,stage.aspect,stage.diagnostics.framing);
    const desired=candidates[0];
    const possible=candidates.filter(s=>s&&s.id!==current.id&&(actor.moving||s.role===desired?.role&&s.coverage===desired?.coverage&&s.productId===desired?.productId)).map(shot=>({shot,frame:measureShot(shot,future,stage.aspect)}))
      .filter(o=>o.frame.fits&&(!same||neutralInsertCut(current,o.shot)||roomReset(current,o.shot,before,actor)||!reversesDirection(before,o.frame,actor))&&(!same||cutGrammar(current,o.shot,futureBefore,o.frame).allowed))
      .sort((a,b)=>Math.abs(a.frame.x)+(a.shot.qualityPenalty||0)-Math.abs(b.frame.x)-(b.shot.qualityPenalty||0));
    const selected=possible.find(o=>assessShot(stage,o.shot,future).safe&&holdsAction(stage,o.shot,future,4.2));if(!selected)return;
    this.plan={shot:selected.shot,subjectId:actor.id,beat};stage.preload(selected.shot,true);
  }
  get state(){return{subjectId:this.subjectId,held:this.age,planned:this.plan?.shot.id||null,cuts:this.sequence};}
}
