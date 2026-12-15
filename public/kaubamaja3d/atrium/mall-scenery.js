import {liftShot} from './mall-lift-shots.js';
import {cafeShot,escalatorShot} from './mall-cafe-shots.js';
const quietSeconds=12,prepareSeconds=5;
const scenic=(shot,duration=24,zoom=1.07)=>({...shot,role:'scenery',duration,motion:{zoom,seconds:duration-2}});
// Keep the lens close on portrait screens too; widening it reveals the edge
// of the finite set. Ultrawide screens retain the landscape horizontal frame.
const lens=(angle,aspect)=>Math.atan(Math.tan(angle*Math.PI/360)*Math.min(1,(16/9)/aspect))*360/Math.PI;

// Full-frame equivalent focal lengths on a 36 x 20.25 mm, 16:9 gate.
// Open the vertical gate on narrow screens to keep both portal columns visible;
// retain the vertical frame on ultrawide screens so the crest is never cropped.
const filmLens=(focalLength,aspect)=>2*Math.atan(20.25*Math.max(1,1.3/aspect)/(2*focalLength))*180/Math.PI;
function exteriorShot(layout,aspect,{id,eye,aim,focalLength,duration=24,zoom=1.025,overscan=1,motion}){
  // Eye Z is a distance in front of the entrance. Aim X composes the doorway
  // off centre in landscape and recentres it smoothly as the frame narrows.
  const composition=Math.max(0,Math.min(1,(aspect-.9)/.4)),x=aim[0]*composition;
  const shot=scenic({id:'scenery:'+id,x,z:layout.entrance.z,height:aim[1],
    offset:[eye[0]-x,eye[1]-aim[1],eye[2]],perspective:true,
    focalLength,overscan,fov:2*Math.atan(Math.tan(filmLens(focalLength,aspect)*Math.PI/360)*overscan)*180/Math.PI,space:'exterior'},duration,zoom);
  // Narrow frames retain the doorway while keeping the same motion character.
  const horizontal=Math.min(1,aspect/(16/9));
  shot.motion={...shot.motion,ease:.35,...motion,seconds:duration-1,pan:motion.pan.map(([x,y])=>[x*horizontal,y])};
  return shot;
}

function buildingOverview(layout,aspect){
  // The main door is the subject of this elevated establishing shot. A small
  // lateral offset gives the facade depth; the 35 mm view keeps its proportions
  // calm and uses the forecourt's approach lines to lead towards the entrance.
  const landscape=Math.max(0,Math.min(1,(aspect-.75)/.6));
  // Bring narrow-screen previews closer so their wider vertical gate never
  // reveals the foreground edge of the finite set. The door remains centred.
  return exteriorShot(layout,aspect,{id:'building',eye:[-4-4*landscape,5.8,22+5.4*landscape],
    aim:[0,2.8],focalLength:35,duration:26,overscan:1.26,motion:{name:'descending-drift',startZoom:1.18,zoom:1.48,pan:[[-.065,.045],[-.005,.012],[.055,-.035]]}});
}

export function facadeShot(layout,aspect=16/9){
  // Fit the complete upper LED surface on portrait screens as well. This one
  // higher establishing shot leaves the existing doorway compositions intact.
  const distance=36,vertical=Math.max(15.6,29/Math.max(.35,aspect));
  return scenic({id:'scenery:facade',x:0,z:layout.entrance.z,height:6,
    offset:[-5,1.2,distance],perspective:true,space:'exterior',
    fov:2*Math.atan(vertical/(2*distance))*180/Math.PI},26,1.025);
}

export function overviewShot(layout,aspect=16/9,side=1){
  return{id:'atrium:'+side,x:0,z:-3,height:4.8,offset:[side*9,6.1,18.5],perspective:true,fov:lens(56,aspect),role:'overview',motion:{zoom:1.035,seconds:11}};
}

// Quiet coverage belongs to the whole building. A particular shop or product
// only becomes a subject when a visitor's activity takes the camera there.
// Colour and depth follow the same slow path, keeping live screens and people
// attached to the architecture without redrawing the building on every frame.
export function sceneryShots(layout,aspect=16/9){
  const fov=value=>lens(value,aspect);
  const tree=scenic({id:'scenery:tree',x:layout.garden.x,z:layout.garden.z,height:3.4,offset:[7,1.5,10],perspective:true,fov:fov(48)},24,1.045);
  // Three exterior setups stay on the same side of the entrance axis: establish
  // the plaza, approach at eye level, then hold a tighter view through the doors.
  const entrance=exteriorShot(layout,aspect,{id:'entrance',eye:[-3,1.8,17.4],aim:[-.2,3.4],focalLength:40,duration:26,overscan:1.25,motion:{name:'doorway-push',startZoom:1.08,zoom:1.30,pan:[[.022,-.016],[.012,0],[-.004,.012]]}});
  const atrium=scenic({...overviewShot(layout,aspect,-1),id:'scenery:atrium'},26,1.055);
  const forecourt=exteriorShot(layout,aspect,{id:'forecourt',eye:[-10.4,2.7,15.2],aim:[1,2.7],focalLength:28,overscan:1.3,motion:{name:'plaza-glide',startZoom:1.28,zoom:1.27,pan:[[-.09,-.018],[0,.04],[.09,-.012]]}});
  const reverse=scenic({id:'scenery:atrium:reverse',x:0,z:2,height:2.8,offset:[-10.4,2.1,-10],perspective:true,fov:fov(52)},22,1.045);
  // Low planting leads into the frame while the bench and bin stay to the edge;
  // the entrance has breathing room through the complete push.
  const frontage=exteriorShot(layout,aspect,{id:'frontage',eye:[-8,1.55,16.4],aim:[1,2.9],focalLength:35,overscan:1.25,motion:{name:'low-diagonal',startZoom:1.14,zoom:1.38,pan:[[.05,-.03],[.01,-.006],[-.045,.028]]}});
  return[tree,cafeShot(aspect<1.5),facadeShot(layout,aspect),forecourt,atrium,escalatorShot(aspect<1.5),frontage,reverse,...(layout.lift?[liftShot(layout.lift,aspect<1.5)]:[]),entrance,buildingOverview(layout,aspect)];
}

// A scenic shot starts its hold only when its background is ready and visible.
// The activity director can cancel this sequence as soon as a person appears.
export class SceneryDirector{
  constructor(){this.cursor=0;this.quietSince=null;this.started=null;this.current=null;this.plan=null;this.forced=false;}
  reset(stage,{forgetSequence=false}={}){
    if(this.quietSince!==null)stage.cancelPreload();
    this.quietSince=null;this.started=null;this.current=null;this.plan=null;this.forced=false;
    if(forgetSequence)this.cursor=0;
  }
  update(stage,shots,overview,time,{force=false}={}){
    if(!shots.length)return false;
    if(this.quietSince===null){stage.cancelPreload();this.quietSince=time;}
    this.forced||=force;
    // Let the last visitor leave, then establish the room before a closer view.
    if(!this.current&&stage.shot.id!==overview.id){
      stage.preload(overview,true);
      if(!stage.commitShot(overview))return false;
    }
    const due=this.current?this.started+this.current.duration:this.quietSince+quietSeconds;
    if(!this.forced&&time<due-prepareSeconds)return false;
    this.plan=shots[this.cursor%shots.length];stage.preload(this.plan,true);
    if((!this.forced&&time<due)||!stage.commitShot(this.plan))return false;
    this.current=this.plan;this.started=time;this.cursor++;this.plan=null;this.forced=false;
    return true;
  }
  get state(){return{active:this.quietSince!==null,shot:this.current?.id||null,planned:this.plan?.id||null,started:this.started};}
}
