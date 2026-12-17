/* global Path2D */
import {createInteriorStories} from './interior-stories.mjs';
import {gentle} from './interior-story-layout.mjs';
const clamp=n=>Math.max(0,Math.min(1,n));
const out=n=>1-(1-clamp(n))**4;

// Original Poeruum artwork with calm type and architectural storefront stories.
// The canvas is the real unwrapped building perimeter, not a row of ad cards.
export function createInteriorBrand(canvas,{perimeter,segments,brand,paths}){
  const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height,unit=W/perimeter;
  const palette={...brand,black:'#06130e'};
  const zones=[];
  for(const s of segments){
    const previous=zones.at(-1);
    if(previous&&previous.axis===s.axis&&Math.abs(previous.line-s.line)<.00001&&previous.direction===s.direction){previous.length+=s.length;continue;}
    zones.push({...s});
  }
  const marks=paths.map(d=>new Path2D(d));
  function rect(x,y,w,h,color,r=0){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
  function frame(x,y,w,h,color,thickness=3,r=0){c.strokeStyle=color;c.lineWidth=thickness;c.beginPath();c.roundRect(x,y,w,h,r);c.stroke();}
  function logo(x,y,size,progress=1,angle=0){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(size/40,size/40);
    // A restrained extruded edge, with the original brand face left intact.
    for(let d=3;d>0;d-=.5)rect(-19+d,-19+d,38,38,'#123b28',11);
    rect(-19,-19,38,38,brand.green,11);
    c.translate(-20,-20);c.strokeStyle=brand.yellow;c.lineWidth=3;c.lineCap='round';c.lineJoin='round';
    c.setLineDash([150*clamp(progress),150]);for(const p of marks)c.stroke(p);c.restore();
  }
  function type(text,x,y,width,height,{progress=1,leave=0,color=brand.paper,outline=false}={}){
    c.save();c.font='800 140px Archivo';c.textBaseline='alphabetic';c.textAlign='left';
    const m=c.measureText(text),natural=m.actualBoundingBoxLeft+m.actualBoundingBoxRight;
    const cap=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent,scale=Math.min(width/natural,height/cap);
    const enter=gentle(progress),exit=gentle(leave);
    // One uniform scale preserves the font. Whole-word easing has no bounce,
    // character collisions, horizontal squeezing or sudden moving extrusions.
    c.globalAlpha*=enter*(1-exit);
    c.translate(x-natural*scale/2+m.actualBoundingBoxLeft*scale,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*scale/2+(1-enter)*height*.12-exit*height*.08);
    c.scale(scale,scale);
    if(outline){c.strokeStyle=color;c.lineWidth=1.6;c.strokeText(text,0,0);}
    else{c.fillStyle=color;c.fillText(text,0,0);}
    c.restore();
  }
  function address(x,y,width,alpha=1){c.save();c.globalAlpha*=alpha;type('POERUUM.EE',x,y,width,H*.105,{color:brand.paper});c.restore();}
  function portals(x,y,span,time){
    const phase=clamp(time/1.5),p=gentle(phase),size=H*.7+p*Math.min(span,H*2.5);
    c.save();c.globalAlpha*=.18*Math.sin(phase*Math.PI)**2;
    frame(x-size/2,y-size/2,size,size,brand.green,H*.02,size*.23);c.restore();
  }
  function zone(s,time,index,poster){
    const x0=s.offset*unit,width=s.length*unit,x=x0+width/2;
    c.save();c.beginPath();c.rect(x0+3,0,width-6,H);c.clip();
    if(s.length<11){
      if(s.length>4.5){
        const t=(time+index*.12)%24,turn=out((t-10)/.7)-out((t-11)/.7);
        logo(x,H*.48,Math.min(width*.62,H*.66)*(1+turn*.28),poster?1:out((t%12)/.9),turn*.10);
        if(width>140)address(x,H*.91,width*.8,.85);
      }
      c.restore();return;
    }
    const front=s.axis==='x'&&s.line===10.6,footerX=x+(front?width*.28:width*.08),markX=x-width*.28;
    const usable=width*.90,delay=(index%3)*.10,t=Math.max(0,time-delay);
    if(poster){
      type('RUUM ON SINU',x,H*.41,usable,H*.48,{color:brand.paper});
      address(footerX,H*.83,width*.45);logo(markX,H*.82,H*.21);c.restore();return;
    }
    if(t<5.4){
      const enter=clamp(t/1.6),leave=clamp((t-4.4)/1);
      // The complete word settles gently and holds its natural proportions.
      type('RUUM',x,H*.44,usable,H*.60,{progress:enter,leave});
      type('ON SINU',footerX,H*.87,usable*.4,H*.12,{progress:clamp((t-.75)/.7),leave,color:brand.yellow});
      if(t<1.6)portals(x,H*.5,width,t);
    }else if(t<10.6){
      const enter=clamp((t-5.4)/1.5),leave=clamp((t-9.6)/1);
      type('ON SINU',x,H*.43,usable,H*.58,{progress:enter,leave});
      address(footerX,H*.86,usable*.43,clamp((t-6.1)/.5)*(1-leave));
    }else if(t<12.1){
      const p=(t-10.6)/1.5;portals(x,H*.5,width,p*1.5);
      c.save();c.globalAlpha*=Math.sin(p*Math.PI)**2;logo(front?markX:x,H*.48,H*.72,1);c.restore();
    }else if(t<17.5){
      const enter=clamp((t-12.1)/1.5),leave=clamp((t-16.5)/1);
      type('AVA OMA',x,H*.43,usable,H*.58,{progress:enter,leave});
      address(footerX,H*.86,usable*.43,clamp((t-12.9)/.5)*(1-leave));
    }else if(t<19.1){
      const p=(t-17.5)/1.6;
      c.save();c.globalAlpha*=Math.sin(p*Math.PI)**2;
      logo(front?markX:x,H*.48,H*.72,1);c.restore();
      portals(x,H*.5,width,p*1.5);
    }else{
      const enter=clamp((t-19.1)/1.1),leave=clamp((t-22.8)/1.2);
      type('POERUUM.EE',x,H*.44,usable,H*.47,{progress:enter,leave});
      const lift=out(enter),size=H*.22*(1-leave);if(size>0)logo(markX,H*.82,size,lift);
    }
    c.restore();
  }
  const stories=createInteriorStories(canvas,{brand,perimeter,zones,draw:{rect,frame,type,address,logo}});
  return{zones,frame(seconds,{poster=false}={}){
    const cycle=((seconds%72)+72)%72,time=cycle%24;
    rect(0,0,W,H,palette.black);
    if(!poster&&cycle>=48){stories.city(time);return;}
    if(!poster&&cycle>=24){stories.street(time);return;}
    // A common sweep crosses real building corners between the main acts.
    const sweepWindows=[[0,1.3],[5.0,1.2],[11.3,.8],[17.6,1.3],[23.3,.7]];
    for(const[start,duration]of sweepWindows){
      const p=(time-start)/duration;if(p<0||p>1)continue;
      c.save();c.globalAlpha*=Math.sin(p*Math.PI)**2*.30;
      const head=gentle(p)*W,tail=Math.max(0,head-W*.11);
      rect(tail,H*.965,head-tail,H*.035,brand.yellow);
      const g=c.createLinearGradient(tail,0,head,0);g.addColorStop(0,'#06130e');g.addColorStop(1,brand.green);rect(tail,0,head-tail,H,g);c.restore();
    }
    zones.forEach((s,i)=>zone(s,time,i,poster));
  }};
}
