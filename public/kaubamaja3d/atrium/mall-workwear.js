import * as T from '../vendor/three.module.min.js';
import {TailoringSurface} from './mall-tailoring-surface.js';
import {coatGeometry} from './mall-person-shapes.js';
import {CARETAKER_BROOM as B} from './mall-caretaker.js';

export const WORKWEAR=Object.freeze({
  caretaker:{shirt:'#416951',trim:'#2c493b',trousers:'#34483c',boot:'#354238',sole:'#252e28',glove:'#32443c',cap:'#385847'},
  builder:{shirt:'#48524d',trim:'#343e38',trousers:'#41463e',boot:'#70563d',sole:'#302e28',glove:'#ad946c',vest:'#d6a64c',helmet:'#e6b955',leather:'#846348'},
  reflective:'#c8d1c0',metal:'#83918c',rubber:'#3d4841',stitch:'#a38f6d',
});

function merge(parts){
  const positions=[],indices=[];
  for(const g of parts){
    const offset=positions.length/3;positions.push(...g.attributes.position.array);
    if(g.index)for(const i of g.index.array)indices.push(i+offset);
    else for(let i=0;i<g.attributes.position.count;i++)indices.push(i+offset);
    g.dispose();
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function lathe(profile,segments=40){
  const points=new T.CatmullRomCurve3(profile.map(([r,y])=>new T.Vector3(r,y,0))).getPoints(36);
  let height=profile[0][1];
  return new T.LatheGeometry(points.map(p=>{height=Math.max(height,p.y);return new T.Vector2(Math.max(0,p.x),height);}),segments);
}
function tube(points,radius=.006){return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),32,radius,6,false);}

let templates;
export function workwearGeometry(){
  templates??=makeGeometry();
  return Object.fromEntries(Object.entries(templates).map(([name,g])=>[name,g.clone()]));
}

function makeGeometry(){
  const coat=coatGeometry(),material=new T.MeshBasicMaterial(),body=new TailoringSurface(coat,material),ray=new T.Raycaster();body.updateMatrixWorld(true);
  const radial=(angle,y,offset)=>{
    const x=Math.sin(angle),z=Math.cos(angle);ray.ray.origin.set(x,y,z);ray.ray.direction.set(-x,0,-z);
    return ray.intersectObject(body,false)[0].point.addScaledVector(new T.Vector3(x,0,z),offset);
  };
  const patch=(x0,x1,y0,y1,offset=.006)=>{
    const g=new T.PlaneGeometry(x1-x0,y1-y0,20,12),p=g.attributes.position;
    ray.ray.direction.set(0,0,-1);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)+(x0+x1)/2,y=p.getY(i)+(y0+y1)/2;ray.ray.origin.set(x,y,1);
      p.setXYZ(i,x,y,ray.intersectObject(body,false)[0].point.z+offset);
    }
    g.computeVertexNormals();return g;
  };
  const wrap=(y0,y1,start=()=>0,end=()=>Math.PI*2,offset=.005)=>{
    const positions=[],indices=[],rows=20,columns=64;
    for(let row=0;row<=rows;row++){
      const y=y0+(y1-y0)*row/rows,a=start(y),b=end(y);
      for(let col=0;col<=columns;col++)positions.push(...radial(a+(b-a)*col/columns,y,offset).toArray());
    }
    for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
      const a=row*(columns+1)+col,b=a+columns+1;indices.push(a,a+1,b,a+1,b+1,b);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g;
  };
  const opening=y=>.055+.50*Math.max(0,Math.min(1,(y-1.10)/.20))**2;
  const vest=wrap(.86,1.30,opening,y=>Math.PI*2-opening(y),.009);
  const vestTape=[wrap(.955,.988,()=>.07,()=>Math.PI*2-.07,.014)];
  for(const a of[.70,Math.PI-.65,Math.PI+.65,Math.PI*2-.70])vestTape.push(wrap(1.02,1.285,()=>a-.09,()=>a+.09,.014));
  const pockets=[],flaps=[];
  for(const side of[-1,1]){
    const x=side*.12;pockets.push(patch(x-.055,x+.055,.885,1.01,.009));flaps.push(patch(x-.058,x+.058,.989,1.013,.014));
  }
  const pieces={workVest:vest,vestReflective:merge(vestTape),
    jacketYoke:wrap(1.195,1.31,()=>0,()=>Math.PI*2,.004),jacketPockets:merge(pockets),
    jacketDetails:merge([...flaps,patch(-.005,.005,.83,1.31,.016)]),
    jacketReflective:merge([wrap(1.10,1.127),wrap(.854,.88)]),
    workBelt:wrap(.80,.86,()=>0,()=>Math.PI*2,.016)};
  body.dispose();coat.dispose();material.dispose();

  const cap=lathe([[.279,.13],[.291,.17],[.287,.24],[.24,.33],[.14,.38],[0,.395]]).scale(1,1,.94);
  const capRib=[lathe([[.289,.12],[.301,.132],[.302,.18],[.291,.195]]).scale(1,1,.94)];
  for(let i=0;i<44;i++){
    const a=i/44*Math.PI*2;capRib.push(tube([[.299*Math.sin(a),.133,.281*Math.cos(a)],[.303*Math.sin(a),.16,.285*Math.cos(a)],[.298*Math.sin(a),.188,.280*Math.cos(a)]],.0025));
  }
  const helmet=lathe([[.291,.15],[.308,.165],[.306,.23],[.269,.325],[.17,.392],[0,.419]],48).scale(1,1,.95);
  const visorPositions=[],visorIndices=[];
  for(let i=0;i<=40;i++)for(const outer of[false,true]){
    const a=-1.05+i/40*2.1,r=outer?.315+.075*Math.cos(a)**2:.292;
    visorPositions.push(Math.sin(a)*r,.154-(outer?.012:0),Math.cos(a)*r*.95);
    if(i<40&&outer){const n=i*2;visorIndices.push(n,n+1,n+2,n+1,n+3,n+2);}
  }
  const visor=new T.BufferGeometry();visor.setAttribute('position',new T.Float32BufferAttribute(visorPositions,3));visor.setIndex(visorIndices);visor.computeVertexNormals();
  const helmetMesh=new T.Mesh(helmet,new T.MeshBasicMaterial());helmetMesh.updateMatrixWorld(true);
  const ridges=[];ray.ray.direction.set(0,-1,0);
  for(const x of[-.075,.075]){
    const points=[];
    for(let i=0;i<=24;i++){
      const z=-.23+i/24*.46;ray.ray.origin.set(x,1,z);points.push([x,ray.intersectObject(helmetMesh,false)[0].point.y+.003,z]);
    }
    ridges.push(tube(points,.007));
  }
  helmetMesh.material.dispose();
  const underside=visor.clone().translate(0,-.008,0);
  for(let i=0;i<underside.index.count;i+=3){const a=underside.index.getX(i);underside.index.setX(i,underside.index.getX(i+2));underside.index.setX(i+2,a);}
  const rimPoints=Array.from({length:41},(_,i)=>{const a=-1.05+i/40*2.1,r=.315+.075*Math.cos(a)**2;return[Math.sin(a)*r,.138,Math.cos(a)*r*.95];});

  const bristles=[];
  for(let x=0;x<32;x++)for(let z=0;z<4;z++)bristles.push(new T.CylinderGeometry(.005,.008,B.bristleHeight,6).translate(-.3345+x/31*.669,B.bristleY,-.077+z/3*.154));
  const socket=new T.CylinderGeometry(.035,.045,.15,16).rotateX(-Math.PI/4).translate(0,.055,-.055);
  const hammerHead=[new T.CylinderGeometry(.039,.039,.14,20).rotateX(Math.PI/2).translate(0,.24,.01),
    new T.CylinderGeometry(.047,.047,.018,20).rotateX(Math.PI/2).translate(0,.24,.071)];
  for(const x of[-.022,.022])hammerHead.push(tube([[x,.24,-.035],[x,.247,-.075],[x,.232,-.12],[x,.204,-.145]],.013));
  return{...pieces,workCap:cap,workCapRib:merge(capRib),hardHat:merge([helmet,visor,underside,tube(rimPoints,.004)]),hardHatRidges:merge(ridges),
    hardHatLiner:lathe([[.285,.131],[.297,.14],[.298,.155],[.29,.165]]).scale(1,1,.95),
    workCollar:new T.TorusGeometry(1,.15,10,40).rotateX(Math.PI/2).scale(.108,.20,.09).translate(0,1.335,0),
    workCuff:new T.TorusGeometry(.062,.009,8,24).rotateX(Math.PI/2),
    sleeveReflective:new T.TorusGeometry(.088,.005,8,28).rotateX(Math.PI/2).scale(1,2.4,1),
    bootCuff:new T.TorusGeometry(.09,.007,8,32).rotateX(Math.PI/2).scale(1,1,.94).translate(0,.158,0),bootUpper:lathe([[.075,-.015],[.096,.015],[.096,.10],[.09,.165],[.078,.17]],28).scale(1,1,.94),
    toolPouch:lathe([[0,-.105],[.055,-.10],[.076,-.073],[.078,.045],[.07,.08]],28).scale(1,1,.59),
    pouchRim:new T.TorusGeometry(1,.075,8,32).rotateX(Math.PI/2).scale(.073,.10,.043).translate(0,.078,0),
    hammerHandle:lathe([[0,-.09],[.026,-.08],[.022,.03],[.017,.17],[.02,.24],[0,.25]],16),hammerMetal:merge(hammerHead),
    driverGrip:lathe([[0,-.07],[.027,-.064],[.031,-.04],[.027,.04],[.03,.06],[0,.075]],20),
    driverShaft:new T.CylinderGeometry(.007,.007,.135,10).translate(0,-.1375,0),
    tapeHousing:new T.CylinderGeometry(.066,.066,.057,24).rotateX(Math.PI/2),
    broomBristles:merge(bristles),broomSocket:socket};
}
