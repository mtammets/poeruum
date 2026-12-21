/* global document */
import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';
import {smooth} from './mall-leisure.js';
import {coffeePose} from './mall-staff-coffee.js';
import {createCoffeeCups} from './mall-coffee-cup.js';
import {coffeeLocal,coffeeGrip} from './mall-coffee-motion.js';

const blend=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
export function readingMotion(a,time){
  if(a.phase!=='cafe_seated'||!a.cafeVisit?.reading||!a.intent.reading)return{cycle:0,away:0,reach:0,held:false,sip:0};
  const cycle=(time-a.leisureAt)%19;
  return{cycle,away:smooth((cycle-7)/.6)*(1-smooth((cycle-11.4)/.6)),
    reach:smooth((cycle-7.6)/.4)*(1-smooth((cycle-10.95)/.4)),held:cycle>=8&&cycle<10.95,
    sip:smooth((cycle-8.8)/.25)*(1-smooth((cycle-9.7)/.3))};
}
export const readingSip=(a,time)=>readingMotion(a,time).sip;
export function readingCup(a,motion){
  const table=coffeeLocal(a,a.cafeVisit.tableCup),high={...table,y:table.y+.16/a.scale};
  const mouth={x:.025,y:1.35,z:.345},t=motion.cycle;
  let position=table;
  if(t>=8&&t<8.35)position=blend(table,high,smooth((t-8)/.35));
  else if(t>=8.35&&t<9.05){const u=smooth((t-8.35)/.7);position=blend(high,mouth,u);position.y+=Math.sin(Math.PI*u)*.035;}
  else if(t>=9.05&&t<9.7)position=mouth;
  else if(t>=9.7&&t<10.4){const u=smooth((t-9.7)/.7);position=blend(mouth,high,u);position.y+=Math.sin(Math.PI*u)*.035;}
  else if(t>=10.4&&t<10.75)position=blend(high,table,smooth((t-10.4)/.35));
  return{...position,physical:true,worldAngle:a.angle,tilt:-.23*motion.sip,fill:1};
}
const paperGrip=(paper,side)=>({x:paper.x+side*.37,y:paper.y-.1*Math.cos(paper.tilt)-.025*Math.sin(paper.tilt),z:paper.z-.1*Math.sin(paper.tilt)+.025*Math.cos(paper.tilt)});
function elbow(hand,side){
  const shoulder={x:side*.195,y:1.245,z:0},axis=new T.Vector3(hand.x-shoulder.x,hand.y-shoulder.y,hand.z),length=axis.length();axis.normalize();
  const bend=new T.Vector3(side*.13,-.3,-.05);bend.addScaledVector(axis,-bend.dot(axis)).normalize().multiplyScalar(Math.sqrt(Math.max(0,.35**2-(length/2)**2)));
  return{x:(shoulder.x+hand.x)/2+bend.x,y:(shoulder.y+hand.y)/2+bend.y,z:hand.z/2+bend.z};
}
function arms(pose){return{...pose,leftElbow:elbow(pose.left,-1),rightElbow:elbow(pose.right,1)};}
export function cafeReadingPose(a,time){
  const visit=a.cafeVisit;if(!visit?.reading)return null;
  if(a.coffeeAction){
    const pose=coffeePose(a);if(!pose)return null;
    if(pose.cup&&a.coffeeAction.kind==='place'){
      pose.cup={...pose.cup,...blend({x:.22,y:1.1,z:.19},coffeeLocal(a,a.coffeeAction.target),smooth(a.coffeeAction.age/a.coffeeAction.duration))};
      pose.right=pose.cup.physical?coffeeGrip(a,pose.cup):{x:pose.cup.x+.137,y:pose.cup.y+.005,z:pose.cup.z};
    }
    return arms(pose);
  }
  if(a.leisure!=='newspaper')return null;
  const age=time-a.leisureAt,motion=readingMotion(a,time),closing=a.phase==='cafe_rising'?1-smooth((time-a.transitionAt)/.65):1;
  const amount=smooth(age/1.1)*closing;
  const pageTime=age%19,turn=motion.away===0&&pageTime>4&&pageTime<5.4?(pageTime-4)/1.4:0;
  // Lower the paper first, then rest it on the lap. Lifting the cup only
  // starts after its path is clear and the right hand has reached the handle.
  const lower=smooth(motion.away*2),lay=smooth((motion.away-.4)/.6);
  const paper={x:-.04*motion.away,y:1.04-.26*lower+.1*smooth((lay-.8)/.2),z:.25+.28*lay,tilt:.4+1.15*lay,amount,turn};
  const left=blend({x:-.30,y:.78,z:0},paperGrip(paper,-1),amount),rightGrip=paperGrip(paper,1);
  rightGrip.x-=Math.sin(turn*Math.PI)*.21;rightGrip.y+=Math.sin(turn*Math.PI)*.035;
  let right=blend({x:.30,y:.78,z:0},rightGrip,amount);
  let cup=null;
  if(visit.tableCup&&motion.reach>0){
    const held=readingCup(a,motion);
    right=blend(right,coffeeGrip(a,held),motion.reach);
    if(motion.held)cup=held;
  }
  return arms({amount,pitch:.2*amount*(1-motion.sip),paper,left,right,cup});
}

export function newspaperGeometry(side){
  const geometry=new T.PlaneGeometry(.4,.49,10,6);geometry.translate(side*.2,0,0);
  const p=geometry.attributes.position,uv=geometry.attributes.uv;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i);p.setZ(i,Math.sin(Math.abs(x)/.4*Math.PI)*.018+Math.abs(x)*.025);
    uv.setX(i,x/.8+.5);
  }
  geometry.computeVertexNormals();
  // Two printed faces, each with its own reading direction. DoubleSide on a
  // single printed plane makes the outside of an open newspaper a mirror.
  const back=geometry.clone(),backUV=back.attributes.uv,index=back.index;
  for(let i=0;i<uv.count;i++){
    backUV.setXY(i,1-uv.getX(i),uv.getY(i)*.5);
    uv.setY(i,uv.getY(i)*.5+.5);
  }
  for(let i=0;i<index.count;i+=3){const b=index.getX(i+1);index.setX(i+1,index.getX(i+2));index.setX(i+2,b);}
  back.computeVertexNormals();
  const printed=mergeGeometries([geometry,back]);geometry.dispose();back.dispose();return printed;
}
export function newspaperMaterial(){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=1024;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#eee6cf';ctx.fillRect(0,0,768,512);
  ctx.fillStyle='#37443b';ctx.textAlign='center';ctx.font='700 54px Georgia';ctx.fillText('POERUUM',384,65);
  ctx.fillRect(30,83,708,3);ctx.font='16px Georgia';ctx.fillText('LOOD  ·  KOHV  ·  HOROSKOOP',384,108);
  for(const [x,title]of[[32,'Poeruumi lood'],[407,'Tänane horoskoop']]){
    ctx.textAlign='left';ctx.font='700 27px Georgia';ctx.fillText(title,x,155);
    if(x===32){ctx.fillStyle='#839484';ctx.fillRect(x,174,327,104);ctx.fillStyle='#b9bca1';ctx.fillRect(x+12,186,105,80);ctx.fillStyle='#37443b';}
    for(let col=0;col<2;col++)for(let row=0;row<(x===32?18:32);row++){
      const top=x===32?294:178,width=145-((row*13+col*7)%29);
      ctx.globalAlpha=.7;ctx.fillRect(x+col*171,top+row*10,width,2);ctx.globalAlpha=1;
    }
  }
  ctx.translate(0,512);ctx.fillStyle='#eee6cf';ctx.fillRect(0,0,768,512);
  ctx.fillStyle='#37443b';ctx.textAlign='center';ctx.font='700 54px Georgia';ctx.fillText('POERUUM',384,65);
  ctx.fillRect(30,83,708,3);ctx.font='16px Georgia';ctx.fillText('INIMESED  ·  DISAIN  ·  KAUBAMAJA',384,108);
  for(const [x,title]of[[32,'Kohtumispaik'],[407,'Disain ja käsitöö']]){
    ctx.textAlign='left';ctx.font='700 27px Georgia';ctx.fillText(title,x,155);
    if(x===407){ctx.fillStyle='#839484';ctx.fillRect(x,174,327,104);ctx.fillStyle='#37443b';}
    for(let col=0;col<2;col++)for(let row=0;row<(x===407?18:32);row++){
      ctx.globalAlpha=.7;ctx.fillRect(x+col*171,(x===407?294:178)+row*10,145-((row*11+col*7)%29),2);ctx.globalAlpha=1;
    }
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshLambertMaterial({map,side:T.FrontSide});
}

export function createCafeCups(stage){
  const cups=createCoffeeCups(stage,7,'Cafe reader cups');
  return{update(cafe,time){
    const visible=[],brewing=cafe.orders?.cup;if(brewing?.owner==='machine')visible.push(brewing);
    for(const [seatId,cup]of cafe.cups){
      const actor=cafe.sim.actors.get(cup.owner);
      if(actor?.cafeVisit?.seat?.id===seatId&&readingMotion(actor,time).held)continue;
      const seat=cafe.sim.layout.cafe.seats.find(s=>s.id===seatId);if(seat)visible.push({...cup,fill:1,angle:seat.angle});
    }
    cups.update(visible,time);
  },dispose(){cups.dispose();}};
}
