import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';
import {smooth,visualPosition} from './mall-leisure.js';
import {coffeePose} from './mall-staff-coffee.js';

const blend=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
export function readingSip(a,time){
  if(a.phase!=='cafe_seated'||!a.cafeVisit?.reading||!a.intent.reading)return 0;
  const age=time-a.leisureAt,cycle=age%19;
  return smooth((cycle-8)/1.3)*(1-smooth((cycle-11.5)/1.4));
}
function localPoint(a,p){
  const position=visualPosition(a),c=Math.cos(a.angle),s=Math.sin(a.angle),scale=a.scale,floor=a.floorHeight||0;
  const drop=Math.max(0,floor-.1075*scale+.72*scale-(a.seat?.height??.52)-.12)*(a.sit||0);
  const dx=p.x-position.x,dz=p.z-position.z;
  return{x:(dx*c-dz*s)/scale,y:(p.y-floor+.1075*scale+drop)/scale,z:(dx*s+dz*c)/scale};
}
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
    if(pose.cup&&a.coffeeAction.kind==='place')pose.cup={...pose.cup,...blend({x:.22,y:1.1,z:.19},localPoint(a,a.coffeeAction.target),smooth(a.coffeeAction.age/a.coffeeAction.duration))};
    if(pose.cup)pose.right={x:pose.cup.x+.137,y:pose.cup.y+.005,z:pose.cup.z};
    return arms(pose);
  }
  if(a.leisure!=='newspaper')return null;
  const age=time-a.leisureAt,sip=readingSip(a,time),closing=a.phase==='cafe_rising'?1-smooth((time-a.transitionAt)/.65):1;
  const amount=smooth(age/1.1)*closing;
  const pageTime=age%14,turn=sip===0&&pageTime>4&&pageTime<5.4?(pageTime-4)/1.4:0;
  const paper={x:-sip*.055,y:1.055-sip*.06,z:.45,tilt:.48,amount,turn};
  const left=blend({x:-.30,y:.78,z:0},{x:paper.x-.37,y:paper.y-.065,z:paper.z-.03},amount);
  let right=blend({x:.30,y:.78,z:0},{x:paper.x+.37-Math.sin(turn*Math.PI)*.21,y:paper.y-.065+Math.sin(turn*Math.PI)*.035,z:paper.z-.03},amount);
  let cup=null;
  if(sip>0&&visit.tableCup){
    cup={...blend(localPoint(a,visit.tableCup),{x:.11,y:1.46,z:.36},sip),tilt:-.25*sip,fill:1};
    right={x:cup.x+.137,y:cup.y+.005,z:cup.z};
  }
  return arms({amount,pitch:.2*amount,paper,left,right,cup});
}

export function newspaperGeometry(side){
  const geometry=new T.PlaneGeometry(.4,.49,10,6);geometry.translate(side*.2,0,0);
  const p=geometry.attributes.position,uv=geometry.attributes.uv;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i);p.setZ(i,Math.sin(Math.abs(x)/.4*Math.PI)*.018+Math.abs(x)*.025);
    uv.setX(i,x/.8+.5);
  }
  geometry.computeVertexNormals();return geometry;
}
export function newspaperMaterial(){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=512;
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
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshLambertMaterial({map,side:T.DoubleSide});
}

export function createCafeCups(stage){
  const parts=[];
  function part(geometry,color,x=0,y=0,z=0,rx=0){
    const g=geometry.toNonIndexed();geometry.dispose();g.rotateX(rx);g.translate(x,y,z);
    const c=new T.Color(color),colors=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)c.toArray(colors,i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(g);
  }
  part(new T.CylinderGeometry(.13,.11,.23,20,1,true),'#eee6d4');
  part(new T.TorusGeometry(.119,.012,8,24),'#f4f2e9',0,.115,0,Math.PI/2);
  part(new T.CylinderGeometry(.11,.11,.008,20),'#765139',0,.065);
  part(new T.TorusGeometry(.065,.017,8,16),'#eee6d4',.145);
  const geometry=mergeGeometries(parts);parts.forEach(p=>p.dispose());
  const material=new T.MeshLambertMaterial({vertexColors:true}),mesh=new T.InstancedMesh(geometry,material,7),object=new T.Object3D();
  mesh.name='Cafe reader cups';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.count=0;stage.life.add(mesh);
  return{update(cafe,time){
    mesh.count=0;
    const add=(position,angle=0)=>{if(!position)return;object.position.set(position.x,position.y,position.z);object.rotation.y=angle;object.updateMatrix();mesh.setMatrixAt(mesh.count++,object.matrix);};
    const brewing=cafe.orders?.cup;if(brewing?.owner==='machine')add(brewing.position);
    for(const [seatId,cup]of cafe.cups){
      const actor=cafe.sim.actors.get(cup.owner);
      if(actor?.cafeVisit?.seat?.id===seatId&&readingSip(actor,time)>0)continue;
      const seat=cafe.sim.layout.cafe.seats.find(s=>s.id===seatId);if(seat)add(cup.position,seat.angle);
    }
    mesh.instanceMatrix.needsUpdate=true;
  },dispose(){stage.life.remove(mesh);geometry.dispose();material.dispose();}};
}
