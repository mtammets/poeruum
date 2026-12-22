import * as T from '../vendor/three.module.min.js';
import {roofCutaway} from './mall-upper-architecture.js';

// Store generated vertices in compact typed chunks. Ordinary JS arrays plus
// flat/spread copies held several copies of a large camera mesh at once.
class NumericChunks{
  constructor(Type){this.Type=Type;this.chunks=[];this.length=0;}
  push(...values){for(const value of values){const offset=this.length%4096;if(!offset)this.chunks.push(new this.Type(4096));this.chunks.at(-1)[offset]=value;this.length++;}}
  copyTo(target,offset=0){for(let i=0;i<this.chunks.length;i++)target.set(this.chunks[i].subarray(0,Math.min(4096,this.length-i*4096)),offset+i*4096);this.chunks.length=0;}
  finish(){const result=new this.Type(this.length);this.copyTo(result);return result;}
}

// A conservative screen-space depth bound drops small triangles wholly hidden
// in both source views. Large / clipped triangles are retained. The padded max
// depth prevents rails, leaves and newly revealed edges from being culled.
function potentiallyVisible(points,source){
  const sample=source.depth;if(!sample)return true;
  const m=source.vp.elements;let x0=1,y0=1,x1=0,y1=0,nearest=400;
  for(const p of points){
    const w=m[3]*p.x+m[7]*p.y+m[11]*p.z+m[15];if(w<=.08)return true;
    const x=((m[0]*p.x+m[4]*p.y+m[8]*p.z+m[12])/w+1)*.5,y=((m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13])/w+1)*.5;
    if(x<0||x>1||y<0||y>1)return true;
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);nearest=Math.min(nearest,w);
  }
  x0=Math.max(0,Math.floor(x0*sample.width)-1);x1=Math.min(sample.width-1,Math.ceil(x1*sample.width)+1);
  y0=Math.max(0,Math.floor(y0*sample.height)-1);y1=Math.min(sample.height-1,Math.ceil(y1*sample.height)+1);
  if((x1-x0+1)*(y1-y0+1)>64)return true;
  const threshold=nearest-Math.max(.25,nearest*.015);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(sample.data[(y*sample.width+x)*4]>=threshold)return true;
  return false;
}

// Build only triangles covered by the source cameras. Work is yielded in small
// batches so preparing the next move does not block the current film or radio.
export function* geometryFor(root,sources){
  const positions=new NumericChunks(Float32Array),colors=new NumericChunks(Float32Array),anchors=[new NumericChunks(Float32Array),new NumericChunks(Float32Array)],buckets=Array.from({length:200},()=>new NumericChunks(Uint32Array)),alpha=new NumericChunks(Uint32Array),objects=[];
  root.traverse(o=>{if(o.isMesh&&o.material?.depthWrite!==false&&!Array.isArray(o.material)&&!(o.userData.kind==='roof'&&roofCutaway(sources[0].shot))){
    if(!o.isInstancedMesh){o.geometry.computeBoundingBox();const bounds=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);if(!sources.some(s=>s.frustum.intersectsBox(bounds)))return;}
    objects.push(o);
  }});
  const points=[new T.Vector3(),new T.Vector3(),new T.Vector3()],edge=new T.Vector3(),normal=new T.Vector3(),eye=new T.Vector3(),matrix=new T.Matrix4(),color=new T.Color(),vertexColor=new T.Color(),ids=[0,0,0];
  let work=0;
  for(const o of objects){
    const p=o.geometry.attributes.position,index=o.geometry.index,vc=o.geometry.attributes.color,m=o.material;
    if(!p)continue;
    color.copy(m.userData.cinemaColor);const linear=color.clone();color.convertLinearToSRGB();
    const count=o.isInstancedMesh?o.count:1;
    for(let n=0;n<count;n++){
      const vertices=new Map();
      if(o.isInstancedMesh){o.getMatrixAt(n,matrix);matrix.premultiply(o.matrixWorld);}else matrix.copy(o.matrixWorld);
      for(let j=0;j<(index?.count||p.count);j+=3){
        if(++work%256===0)yield;
        for(let k=0;k<3;k++){ids[k]=index?index.getX(j+k):j+k;points[k].fromBufferAttribute(p,ids[k]).applyMatrix4(matrix);}
        if(!sources.some(s=>s.frustum.planes.every(plane=>points.some(v=>plane.distanceToPoint(v)>=0))))continue;
        normal.subVectors(points[1],points[0]).cross(edge.subVectors(points[2],points[0]));
        if(m.side!==T.DoubleSide&&!sources.some(s=>normal.dot(eye.subVectors(s.eye,points[0]))*(m.side===T.BackSide?-1:1)>=0))continue;
        if(!sources.some(s=>potentiallyVisible(points,s)))continue;
        for(let k=0;k<3;k++){
          const v=points[k],i=ids[k],e=sources[0].vp.elements;
          const depth=e[3]*(points[0].x+points[1].x+points[2].x)/3+e[7]*(points[0].y+points[1].y+points[2].y)/3+e[11]*(points[0].z+points[1].z+points[2].z)/3+e[15];
          const vertexKey=v.x+','+v.y+','+v.z+(vc?','+vc.getX(i)+','+vc.getY(i)+','+vc.getZ(i):'');
          let vertex=vertices.get(vertexKey),fresh=vertex===undefined;
          if(fresh){vertex=positions.length/3;vertices.set(vertexKey,vertex);}
          (m.transparent||m.alphaTest>0?alpha:buckets[Math.max(0,Math.min(199,Math.floor(depth/2)))]).push(vertex);
          if(!fresh)continue;
          positions.push(v.x,v.y,v.z);
          for(let a=0;a<sources.length;a++){const m=sources[a].vp.elements;anchors[a].push(m[0]*v.x+m[4]*v.y+m[8]*v.z+m[12],m[1]*v.x+m[5]*v.y+m[9]*v.z+m[13],m[2]*v.x+m[6]*v.y+m[10]*v.z+m[14],m[3]*v.x+m[7]*v.y+m[11]*v.z+m[15]);}
          if(vc){vertexColor.fromBufferAttribute(vc,i).multiply(linear).convertLinearToSRGB();colors.push(vertexColor.r,vertexColor.g,vertexColor.b);}else colors.push(color.r,color.g,color.b);
        }
      }
    }
  }
  const opaqueCount=buckets.reduce((sum,bucket)=>sum+bucket.length,0),geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions.finish(),3));yield;
  geometry.setAttribute('color',new T.BufferAttribute(colors.finish(),3));yield;
  geometry.setAttribute('anchor0',new T.BufferAttribute(anchors[0].finish(),4));yield;
  geometry.setAttribute('anchor1',sources.length>1?new T.BufferAttribute(anchors[1].finish(),4):geometry.attributes.anchor0);yield;
  const indices=new (positions.length/3>65535?Uint32Array:Uint16Array)(opaqueCount+alpha.length);let offset=0;
  for(const bucket of buckets){bucket.copyTo(indices,offset);offset+=bucket.length;}
  alpha.copyTo(indices,offset);geometry.setIndex(new T.BufferAttribute(indices,1));geometry.addGroup(0,opaqueCount,0);if(alpha.length)geometry.addGroup(opaqueCount,alpha.length,1);
  return geometry;
}


// The same conservative builder remains available on the main thread if a
// browser cannot start a worker. Normal playback transfers its result buffers.
if(typeof self!=='undefined'&&typeof document==='undefined'){
  let root=null;
  self.onmessage=({data})=>{
    if(data.type==='scene'){
      const objects=data.objects.map(o=>{
        const geometry=new T.BufferGeometry();for(const [name,a]of Object.entries(o.attributes))geometry.setAttribute(name,new T.BufferAttribute(a.array,a.itemSize,a.normalized));
        if(o.index)geometry.setIndex(new T.BufferAttribute(o.index,1));
        const material={...o.material,userData:{cinemaColor:new T.Color().fromArray(o.color)}};
        return{isMesh:true,geometry,material,userData:{kind:o.kind},matrixWorld:new T.Matrix4().fromArray(o.matrix),isInstancedMesh:!!o.instances,count:o.count,
          getMatrixAt(i,m){m.fromArray(o.instances,i*16);}};
      });root={traverse(fn){objects.forEach(fn);}};return;
    }
    if(data.type!=='build'||!root)return;
    try{
      const sources=data.sources.map(s=>{const vp=new T.Matrix4().fromArray(s.vp);return{...s,vp,eye:new T.Vector3().fromArray(s.eye),frustum:new T.Frustum().setFromProjectionMatrix(vp)};});
      const iterator=geometryFor(root,sources);let result;do{result=iterator.next();}while(!result.done);
      const geometry=result.value,attributes={};for(const [name,a]of Object.entries(geometry.attributes))attributes[name]={array:a.array,itemSize:a.itemSize};
      const buffers=[...new Set([...Object.values(attributes).map(a=>a.array.buffer),geometry.index.array.buffer])];
      self.postMessage({token:data.token,attributes,index:geometry.index.array,groups:geometry.groups},buffers);
    }catch(error){self.postMessage({token:data.token,error:error.message});}
  };
}
