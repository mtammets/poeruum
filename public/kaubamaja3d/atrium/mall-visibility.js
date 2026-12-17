import {roofCutaway} from './mall-upper-architecture.js';
import {Box3,Vector3,Raycaster} from '../vendor/three.module.min.js';
import {visualPosition} from './mall-leisure.js';

const size=new Vector3();
const axes=['x','y','z'];
function tree(items){
  if(!items.length)return null;
  const box=new Box3();for(const item of items)box.union(item.box);
  if(items.length<=6)return{box,items};
  box.getSize(size);const axis=size.x>=size.y&&size.x>=size.z?'x':size.y>=size.z?'y':'z';
  items.sort((a,b)=>a.box.min[axis]+a.box.max[axis]-b.box.min[axis]-b.box.max[axis]);
  const middle=items.length>>1;return{box,left:tree(items.slice(0,middle)),right:tree(items.slice(middle))};
}

function* triangleTree(geometry){
  const p=geometry.attributes.position,index=geometry.index,count=(index?.count??p.count)/3;
  if(count<=64)return null;
  const order=Uint32Array.from({length:count},(_,i)=>i),centres=new Float32Array(count*3),bounds=new Float32Array(count*6);
  let work=0;
  // Read each triangle's vertices once. Deeper tree nodes can union these
  // exact bounds instead of repeatedly walking all three vertices per axis.
  for(let i=0;i<count;i++){
    if(++work%256===0)yield;
    for(let axis=0;axis<3;axis++){
      const a=p.array[(index?index.getX(i*3):i*3)*3+axis],b=p.array[(index?index.getX(i*3+1):i*3+1)*3+axis],c=p.array[(index?index.getX(i*3+2):i*3+2)*3+axis];
      centres[i*3+axis]=(a+b+c)/3;bounds[i*6+axis]=Math.min(a,b,c);bounds[i*6+axis+3]=Math.max(a,b,c);
    }
  }
  function* build(start,end){
    const box=new Box3();
    for(let i=start;i<end;i++){
      if(++work%256===0)yield;
      const offset=order[i]*6;
      box.min.x=Math.min(box.min.x,bounds[offset]);box.min.y=Math.min(box.min.y,bounds[offset+1]);box.min.z=Math.min(box.min.z,bounds[offset+2]);
      box.max.x=Math.max(box.max.x,bounds[offset+3]);box.max.y=Math.max(box.max.y,bounds[offset+4]);box.max.z=Math.max(box.max.z,bounds[offset+5]);
    }
    if(end-start<=16)return{box,start,end};
    box.getSize(size);const axis=size.x>=size.y&&size.x>=size.z?0:size.y>=size.z?1:2;
    order.subarray(start,end).sort((a,b)=>centres[a*3+axis]-centres[b*3+axis]);
    const middle=(start+end)>>1,left=yield*build(start,middle),right=yield*build(middle,end);return{box,left,right};
  }
  return{root:yield*build(0,count),order};
}

// Keep the original small architectural pieces for CPU visibility queries.
// Rendering still uses merged batches. The spatial tree avoids raycasting an
// entire building-wide material batch for each proposed camera.
export class ShotVisibility{
  constructor(){this.items=[];this.root=null;this.cache=new Map();this.triangles=new WeakMap();this.ray=new Raycaster();this.end=new Vector3();this.a=new Vector3();this.b=new Vector3();this.c=new Vector3();this.hit=new Vector3();}
  add(geometry,material,meta={}){
    if(material.transparent&&material.opacity<.85||material.alphaTest>0)return;
    geometry.computeBoundingBox();const box=geometry.boundingBox.clone();box.getSize(size);
    if(box.max.y<.2||Math.max(size.x,size.y,size.z)<.22)return;
    this.items.push({box,geometry,kind:meta.kind});this.root=null;this.cache.clear();
  }
  intersects(box){
    const {origin,direction}=this.ray.ray;let near=this.ray.near,far=this.ray.far;
    for(const axis of axes){
      const d=direction[axis],p=origin[axis];
      if(Math.abs(d)<1e-12){if(p<box.min[axis]||p>box.max[axis])return false;continue;}
      const a=(box.min[axis]-p)/d,b=(box.max[axis]-p)/d;
      near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));if(near>far)return false;
    }
    return true;
  }
  hitsGeometry(geometry){
    // Visibility only needs the first obstruction. Mesh.raycast builds every
    // hit, UV and normal even when the first triangle already hides the person.
    const p=geometry.attributes.position,index=geometry.index,count=(index?.count??p.count)/3,triangles=this.triangles.get(geometry);
    return triangles?this.hitsTriangles(triangles.root,p,index,triangles.order):this.hitsRange(p,index,null,0,count);
  }
  hitsTriangles(node,p,index,order){
    if(!this.intersects(node.box))return false;
    if(node.left)return this.hitsTriangles(node.left,p,index,order)||this.hitsTriangles(node.right,p,index,order);
    return this.hitsRange(p,index,order,node.start,node.end);
  }
  hitsRange(p,index,order,start,end){
    for(let triangle=start;triangle<end;triangle++){
      const i=(order?order[triangle]:triangle)*3;
      this.a.fromBufferAttribute(p,index?index.getX(i):i);this.b.fromBufferAttribute(p,index?index.getX(i+1):i+1);this.c.fromBufferAttribute(p,index?index.getX(i+2):i+2);
      if(this.ray.ray.intersectTriangle(this.a,this.b,this.c,false,this.hit)){
        const distance=this.hit.distanceTo(this.ray.ray.origin);if(distance>this.ray.near&&distance<this.ray.far)return true;
      }
    }
    return false;
  }
  blocked(node){
    if(!node||!this.intersects(node.box))return false;
    if(node.items){for(const item of node.items){
      if(item.kind==='roof'&&this.cutaway||!this.intersects(item.box))continue;
      if(this.hitsGeometry(item.geometry))return true;
    }return false;}
    return this.blocked(node.left)||this.blocked(node.right);
  }
  clearRay(eye,target){
    this.ray.ray.origin.set(eye.x,eye.y,eye.z);this.end.set(target.x,target.y,target.z);
    this.ray.far=this.ray.ray.origin.distanceTo(this.end)-.13;this.ray.near=.06;
    this.ray.ray.direction.copy(this.end).sub(this.ray.ray.origin).normalize();
    return !this.blocked(this.root);
  }
  *preparation(){if(!this.root){
    const items=this.items,root=tree([...items]);yield;
    // Rounded columns and furnishings contain hundreds of triangles. Refine
    // their bounds once while loading so a grazing ray checks only its small
    // intersected part, with the original triangle test as the final decision.
    for(const item of items){
      if(items!==this.items)return;
      if(!this.triangles.has(item.geometry))this.triangles.set(item.geometry,yield*triangleTree(item.geometry));
      yield;
    }
    if(items===this.items)this.root=root;
  }}
  prepare(){if(!this.root)for(const step of this.preparation())void step;}
  async prepareAsync(pause){
    const items=this.items;let started=performance.now();
    for(const step of this.preparation()){
      void step;
      if(performance.now()-started>4){await pause();if(items!==this.items)return;started=performance.now();}
    }
  }
  check(shot,actor){
    this.cutaway=roofCutaway(shot);
    this.prepare();
    const p=visualPosition(actor),scale=actor.scale||1.46,floor=actor.floorHeight??(actor.inside?.148:actor.z>10.6?.01:.065);
    const drop=Math.max(0,floor-.1075*scale+.72*scale-(actor.seat?.height??.52)-.12)*(actor.sit||0);
    const eye={x:shot.x+shot.offset[0],y:shot.height+shot.offset[1],z:shot.z+shot.offset[2]};
    const key=[shot.sourceId||shot.id,Math.round(p.x*10),Math.round(p.z*10),Math.round((floor-drop)*10),Math.round(scale*100),shot.framing==='product'?'product':'person'].join(':');
    if(this.cache.has(key))return this.cache.get(key);
    const dx=p.x-eye.x,dz=p.z-eye.z,length=Math.hypot(dx,dz)||1,rx=dz/length,rz=-dx/length;
    let points;
    if(shot.framing==='product'&&shot.productFrame){
      const f=shot.productFrame,tx=Math.cos(f.rotation),tz=-Math.sin(f.rotation);
      points=[{x:f.x,y:f.y,z:f.z},...[-1,1].flatMap(side=>[-1,1].map(up=>({x:f.x+tx*f.width*.35*side,y:f.y+f.height*.35*up,z:f.z+tz*f.width*.35*side})))];
    }else{
      const y=floor-drop-.1075*scale;
      points=[{x:p.x,y:y+1.61*scale,z:p.z},...[-1,1].map(side=>({x:p.x+rx*.2*side,y:y+1.61*scale,z:p.z+rz*.2*side})),
        ...[-1,1].map(side=>({x:p.x+rx*.27*side,y:y+1.05*scale,z:p.z+rz*.27*side}))];
    }
    const rays=points.map(target=>this.clearRay(shot.interior||shot.perspective?eye:{x:target.x+shot.offset[0],y:target.y+shot.offset[1],z:target.z+shot.offset[2]},target)),count=rays.filter(Boolean).length;
    const result={clear:rays[0]&&count>=4,visibleFraction:count/points.length};
    this.cache.set(key,result);if(this.cache.size>2400)this.cache.delete(this.cache.keys().next().value);
    return result;
  }
  clear(){this.items=[];this.root=null;this.cache.clear();this.triangles=new WeakMap();}
}
