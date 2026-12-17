import * as T from '../vendor/three.module.min.js';
import {escalatorHeight} from './mall-cafe-layout.js';

const steel=new T.MeshStandardMaterial({color:'#899692',metalness:.65,roughness:.36,envMapIntensity:.5});
const rubber=new T.MeshStandardMaterial({color:'#151c1b',metalness:0,roughness:.78});
const skirt=new T.MeshStandardMaterial({color:'#586560',metalness:.5,roughness:.42});
const railTop=1.34,railReturn=.1,railRadius=(railTop-railReturn)/2;

// Side-elevation profiles use z as their horizontal coordinate. The two
// quadratic transitions meet the incline tangentially; each newel is a true
// semicircle, shared by the glass outline and the endless rubber handrail.
function balustrade(e,inset=0){
  const lower=e.bottom-.18,upper=e.top+.18;
  const start=e.bottom-1.1,end=e.top+1.1,blend=.42;
  const low=escalatorHeight(e.bottom),high=escalatorHeight(e.top),slope=(high-low)/(start-end);
  const top=railTop+inset,bottom=railReturn-inset,radius=railRadius+inset;
  const shape=new T.Shape();
  shape.moveTo(lower,low+top);
  shape.lineTo(start+blend,low+top);
  shape.quadraticCurveTo(start,low+top,start-blend,low+top+slope*blend);
  shape.lineTo(end+blend,high+top-slope*blend);
  shape.quadraticCurveTo(end,high+top,end-blend,high+top);
  shape.lineTo(upper,high+top);
  shape.absarc(upper,high+(railTop+railReturn)/2,radius,Math.PI/2,Math.PI*1.5,false);
  shape.lineTo(end-blend,high+bottom);
  shape.quadraticCurveTo(end,high+bottom,end+blend,high+bottom-slope*blend);
  shape.lineTo(start-blend,low+bottom+slope*blend);
  shape.quadraticCurveTo(start,low+bottom,start+blend,low+bottom);
  shape.lineTo(lower,low+bottom);
  shape.absarc(lower,low+(railTop+railReturn)/2,radius,-Math.PI/2,Math.PI/2,false);
  shape.closePath();
  return shape;
}

function casing(e,top,bottom){
  const stations=[e.bottom+.6,e.bottom-1.1,e.top+1.1,e.top-.6],shape=new T.Shape();
  stations.forEach((z,i)=>shape[i?'lineTo':'moveTo'](z,escalatorHeight(z)+top));
  for(const z of stations.slice().reverse())shape.lineTo(z,escalatorHeight(z)+bottom);
  shape.closePath();return shape;
}

export function buildEscalators(cafe,{add,box,round}){
  const glass=[];
  function solid(shape,x,width,material,bevel=0){
    const geometry=new T.ExtrudeGeometry(shape,{depth:width,steps:1,curveSegments:18,
      bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2});
    geometry.rotateY(-Math.PI/2).translate(x+width/2,0,0);
    add(geometry,material,0,0,0);geometry.dispose();
  }
  for(const e of cafe.escalators){
    // A continuous full-width soffit sits below even the lowest corner of a
    // moving riser. The overlapping skirts and end caps close every side.
    solid(casing(e,-.54,-.64),e.x,1.78,steel);
    for(const side of[-1,1]){
      const x=e.x+side*.79;
      solid(casing(e,.23,-.64),x,.18,steel);
      solid(casing(e,.255,.21),x,.22,skirt);
      const belt=balustrade(e,.032);
      belt.holes.push(new T.Path(balustrade(e,-.032).getPoints(18).reverse()));
      solid(belt,x,.13,rubber,.012);
      // The concealed return run remains inside the solid skirt, while the
      // rounded glazing follows the visible handrail right around each end.
      const pane=new T.ShapeGeometry(balustrade(e,-.075),18).toNonIndexed();
      pane.rotateY(-Math.PI/2).translate(x,0,0);pane.deleteAttribute('uv');glass.push(pane);
      for(const [z,outward] of[[e.bottom,1],[e.top,-1]]){
        round(x,escalatorHeight(z)+.19,z+outward*.12,.24,.31,.36,skirt,.045);
      }
    }
    for(const [z,outward] of[[e.bottom,1],[e.top,-1]]){
      const height=escalatorHeight(z),centre=z+outward*.3;
      box(e.x,height-.315,z+outward*.57,1.78,.65,.06,steel);
      box(e.x,height-.035,centre,1.4,.1,.6,steel);
      for(let x=-.6;x<=.6;x+=.1)box(e.x+x,height+.019,centre,.018,.01,.55,skirt);
      box(e.x,height+.017,z+outward*.025,1.39,.018,.07,'brass');
      // Fine comb teeth bridge the fixed landing to the moving tread grooves.
      for(let x=-.61;x<=.61;x+=.08)box(e.x+x,height+.019,z-outward*.018,.022,.018,.095,'brass');
    }
  }
  for(const {x,z} of cafe.stairSupports){
    const height=escalatorHeight(z)-.74;
    box(x,height/2,z,.3,height,.35,'ink');
    box(x,height+.05,z,3.6,.1,.4,steel);
  }
  return glass;
}
