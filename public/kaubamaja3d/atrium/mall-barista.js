import * as T from '../vendor/three.module.min.js';
import {TailoringSurface} from './mall-tailoring-surface.js';
import {coatGeometry,hairGeometry} from './mall-person-shapes.js';

export const BARISTA_COLORS=Object.freeze({shirt:'#eee6d4',apron:'#355b51',pocket:'#40665a',strap:'#a47a50',stitch:'#91a38a',trousers:'#343c3b',shoe:'#3b332e',sole:'#252723'});

function merge(parts){
  const positions=[],indices=[];
  for(const geometry of parts){
    const offset=positions.length/3,attribute=geometry.attributes.position;
    positions.push(...attribute.array);
    if(geometry.index)for(const index of geometry.index.array)indices.push(index+offset);
    else for(let i=0;i<attribute.count;i++)indices.push(offset+i);
    geometry.dispose();
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

// Soft, thin bands wrap over the shoulders and around the waist.
function band(points,width,closed=false){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed),segments=64;
  const geometry=new T.TubeGeometry(curve,segments,width/2,8,closed),position=geometry.attributes.position;
  const center=new T.Vector3(),normal=new T.Vector3(),delta=new T.Vector3();
  for(let i=0;i<=segments;i++){
    curve.getPointAt(i/segments,center);
    normal.set(center.x/.24,Math.max(0,center.y-1.28)*14,center.z/.17).normalize();
    for(let j=0;j<=8;j++){
      const index=i*9+j;delta.fromBufferAttribute(position,index).sub(center);
      delta.addScaledVector(normal,-delta.dot(normal)*.76).add(center);position.setXYZ(index,delta.x,delta.y,delta.z);
    }
  }
  geometry.computeVertexNormals();return geometry;
}

function clothPanel(y0,y1,widthAt,depthAt,thickness=.006){
  const positions=[],indices=[],rows=28,columns=24,stride=columns+1,count=(rows+1)*stride;
  for(const back of[false,true])for(let row=0;row<=rows;row++){
    const y=y0+(y1-y0)*row/rows,width=widthAt(y);
    for(let col=0;col<=columns;col++){
      const u=col/columns*2-1,x=u*width;
      positions.push(x,y,depthAt(x,y,u)-(back?thickness:0));
    }
  }
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const a=row*stride+col,b=a+stride;
    indices.push(a,a+1,b,a+1,b+1,b,a+count,b+count,a+1+count,a+1+count,b+count,b+1+count);
  }
  const border=[...Array.from({length:stride},(_,i)=>i),...Array.from({length:rows},(_,i)=>(i+1)*stride+columns),
    ...Array.from({length:columns},(_,i)=>rows*stride+columns-i-1),...Array.from({length:rows-1},(_,i)=>(rows-i-1)*stride)];
  for(let i=0;i<border.length;i++){const a=border[i],b=border[(i+1)%border.length];indices.push(a,a+count,b,b,a+count,b+count);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

let templates;
export function baristaGeometry(){
  // Preview tiles share the expensive fitted pattern, but own their meshes.
  templates??=makeBaristaGeometry();
  return Object.fromEntries(Object.entries(templates).map(([name,geometry])=>[name,geometry.clone()]));
}

function makeBaristaGeometry(){
  const coat=coatGeometry(),material=new T.MeshBasicMaterial(),shirt=new TailoringSurface(coat,material),ray=new T.Raycaster();
  shirt.updateMatrixWorld(true);ray.ray.direction.set(0,0,-1);
  const surface=(x,y)=>{ray.ray.origin.set(x,y,1);return ray.intersectObject(shirt,false)[0]?.point.z??.055;};
  const profile=[[.60,.205],[.625,.228],[.75,.235],[.84,.218],[.98,.219],[1.08,.182],[1.20,.13],[1.25,.126]];
  const widthAt=y=>{
    const index=Math.max(1,profile.findIndex(p=>p[0]>=y)),a=profile[index-1],b=profile[index];
    const t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));return a[1]+(b[1]-a[1])*t;
  };
  const apronSurface=(x,y,u=x/widthAt(y))=>{
    if(y>=.82)return surface(x,y)+.015;
    const t=Math.min(1,(.82-y)/.22),blend=t*t*(3-2*t);
    const hanging=.234-.035*u*u+.004*Math.cos(u*Math.PI*3);
    return (surface(x,.82)+.015)*(1-blend)+hanging*blend;
  };
  const apron=clothPanel(.60,1.25,widthAt,apronSurface);
  const pocket=clothPanel(.765,.995,y=>.131-.014*Math.exp(-(((y-.765)/.018)**2)),(x,y)=>apronSurface(x,y)+.009,.004);
  const straps=[-1,1].map(side=>band([[side*.106,1.245,.164],[side*.151,1.30,.109],[side*.151,1.355,.015],
    [side*.151,1.30,-.108],[side*.07,1.18,-.178],[-side*.161,1.0,-.142]],.035));
  const belt=band(Array.from({length:16},(_,i)=>{const a=i/16*Math.PI*2;return[.236*Math.sin(a),1.0,.179*Math.cos(a)];}),.038,true);
  const ties=[-1,1].map(side=>band([[side*.012,.998,-.186],[side*.055,.91,-.194],[side*.04,.81,-.19]],.027));
  const seams=[];
  for(const y of[.785,.978]){
    const points=Array.from({length:20},(_,i)=>{const x=-.114+i/19*.228;return new T.Vector3(x,y,apronSurface(x,y)+.014);});
    seams.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),32,.0016,5,false));
  }
  for(const side of[-1,1]){
    const points=Array.from({length:20},(_,i)=>{const y=.788+i/19*.19,x=side*.116;return new T.Vector3(x,y,apronSurface(x,y)+.014);});
    seams.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),32,.0016,5,false));
  }
  shirt.dispose();coat.dispose();material.dispose();
  const hair=hairGeometry(),hp=hair.attributes.position;
  for(let i=0;i<hp.count;i++){
    const x=hp.getX(i),y=hp.getY(i),z=hp.getZ(i),front=Math.max(0,z/.282);
    const sweep=Math.exp(-(((x+.08)/.22)**2))*front;
    hp.setXYZ(i,x,y+.065*sweep,z+.025*sweep);
  }
  hair.computeVertexNormals();
  const cup=new T.LatheGeometry([[0,-.077],[.04,-.077],[.056,-.071],[.072,-.05],[.085,.015],[.09,.065],[.088,.08],
    [.077,.08],[.075,.064],[.069,.008],[.05,-.048],[0,-.052]].map(p=>new T.Vector2(...p)),32).scale(1/.09,1/.16,1/.09);
  const saucer=new T.LatheGeometry([[0,-.008],[.08,-.008],[.127,-.003],[.15,.008],[.151,.016],[.14,.02],[.105,.007],[.055,.005],[0,.005]].map(p=>new T.Vector2(...p)),40);
  const heart=new T.Shape();heart.moveTo(0,-.033);heart.bezierCurveTo(-.06,.002,-.033,.044,0,.022);heart.bezierCurveTo(.033,.044,.06,.002,0,-.033);
  return{apron:merge([apron,belt,...ties]),apronPocket:pocket,apronStraps:merge(straps),apronStitch:merge(seams),baristaHair:hair,
    rolledCuff:new T.TorusGeometry(.084,.018,10,24).rotateX(Math.PI/2),cup,saucer,
    coffee:new T.CircleGeometry(1,40).rotateX(-Math.PI/2),latte:new T.ShapeGeometry(heart,16).rotateX(-Math.PI/2)};
}
