import {cinematicTour,cinemaSequence} from './mall-cinema.js';
const quietSeconds=3,prepareSeconds=5;
const scenic=(shot,duration=24,zoom=1.07)=>({...shot,role:'scenery',duration,motion:{zoom,seconds:duration-2}});
const lens=(angle,aspect)=>Math.atan(Math.tan(angle*Math.PI/360)*Math.min(1,(16/9)/aspect))*360/Math.PI;

export function facadeShot(layout,aspect=16/9){
  // Fit the complete upper LED surface on portrait screens as well. This one
  // higher establishing shot leaves the existing doorway compositions intact.
  const distance=36,vertical=Math.max(15.6,29/Math.max(.35,aspect));
  return scenic({id:'scenery:facade',x:0,z:layout.entrance.z,height:6,
    offset:[-5,1.2,distance],perspective:true,space:'exterior',
    fov:2*Math.atan(vertical/(2*distance))*180/Math.PI},26,1.025);
}

export function overviewShot(layout,aspect=16/9,side=1){
  // The recurring establishing/fallback camera is inside the front glazing.
  // Close coverage through the LED belongs only to the short scenic accent.
  return{id:'atrium:'+side,x:0,z:-5.6,height:4.6,offset:[side*8.4,5.2,14.2],perspective:true,fov:lens(64,aspect),role:'overview',motion:{startZoom:1.006,zoom:1.045,seconds:30,ease:0}};
}

// Idle coverage alternates architecture with open-shop fronts and interiors.
// Visitor activity can still take over immediately, including product details.
export function sceneryShots(layout,aspect=16/9){return cinematicTour(layout,aspect);}

// A scenic shot starts its hold only when its background is ready and visible.
// The activity director can cancel this sequence as soon as a person appears.
export class SceneryDirector{
  constructor(){this.cursor=0;this.quietSince=null;this.started=null;this.current=null;this.previous=null;this.plan=null;this.forced=false;this.bridges=0;}
  reset(stage,{forgetSequence=false}={}){
    if(this.quietSince!==null)stage.cancelPreload();
    this.quietSince=null;this.started=null;this.current=null;this.previous=null;this.plan=null;this.forced=false;
    if(forgetSequence)this.cursor=0;
  }
  resume(stage,time){
    this.quietSince=time;this.started=time;this.current={...stage.shot,duration:stage.shot.duration||6};
    this.previous=null;this.plan=null;this.forced=false;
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
    const sequence=shots.some(s=>s.cinema)?cinemaSequence(shots,Math.floor(this.cursor/shots.length)):shots;
    const planned=sequence[this.cursor%shots.length];
    const lead=planned.cinema?Math.max(prepareSeconds,(stage.preparationSeconds||3.2)*2+2):prepareSeconds;
    if(!this.forced&&time<due-lead)return false;
    this.plan=planned;stage.preload(this.plan,true);
    // Keep a cheap, already lit wide angle available when an expensive next
    // ride misses its deadline. Its source is shared with the opening view.
    if(this.current?.cinema&&!stage.hasShot?.(overview))stage.preload(overview);
    // Use spare preparation time in a wide shot to cover the short detail
    // after it. Cuts still wait for complete images and geometry.
    if(stage.hasShot?.(this.plan)){
      const nextCursor=this.cursor+1,next=shots.some(s=>s.cinema)?cinemaSequence(shots,Math.floor(nextCursor/shots.length)):shots;
      stage.preload(next[nextCursor%shots.length]);
    }
    if(!this.forced&&time<due)return false;
    if(!stage.commitShot(this.plan)){
      if(time<due||!this.current?.cinema&&!this.current?.bridge)return false;
      // Never park a moving camera at its endpoint while a new view bakes.
      // A prepared earlier ride can cover the wait; otherwise use the cached
      // overview with a continuous crop move. The pending chapter keeps its
      // cursor and preparation, so no shop disappears from the programme.
      const source=[this.previous,overview].find(s=>s&&!s.rare&&s.id!==stage.shot.id&&stage.hasShot?.(s));
      if(!source)return false;
      const id='scenery:bridge:'+(++this.bridges),bridge=source.cinema
        ?{...source,id,bridge:true,cinema:{...source.cinema,sourceId:source.cinema.sourceId||source.id,reverse:!source.cinema.reverse}}
        :{...source,id,bridge:true,sourceId:source.sourceId||source.id,sourceShot:source.sourceShot||source,duration:6,
          motion:{startZoom:1.012,zoom:1.055,seconds:24,ease:0}};
      if(!stage.commitShot(bridge))return false;
      this.previous=this.current;this.current=bridge;this.started=time;this.forced=false;return true;
    }
    this.previous=this.current;this.current=this.plan;this.started=time;this.cursor++;this.plan=null;this.forced=false;
    return true;
  }
  get state(){return{active:this.quietSince!==null,shot:this.current?.id||null,planned:this.plan?.id||null,started:this.started};}
}
