import * as T from '../vendor/three.module.min.js';

function joinedFloors(floors){
  const rectangles=floors.map(f=>({x0:f.x-f.w/2+.07,x1:f.x+f.w/2-.07,z0:f.z-f.d/2+.07,z1:f.z+f.d/2-.07}));
  const xs=[...new Set(rectangles.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b);
  const zs=[...new Set(rectangles.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  const result=[];let previous=new Map();
  for(let j=0;j<zs.length-1;j++){
    const active=new Map(),z=(zs[j]+zs[j+1])/2;let first=null;
    for(let i=0;i<xs.length;i++){
      const x=(xs[i]+xs[i+1])/2,inside=i<xs.length-1&&rectangles.some(r=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1);
      if(inside&&first===null)first=xs[i];
      if(!inside&&first!==null){
        const key=first+':'+xs[i],old=previous.get(key),r=old||{x0:first,x1:xs[i],z0:zs[j],z1:zs[j+1]};
        r.z1=zs[j+1];if(!old)result.push(r);active.set(key,r);first=null;
      }
    }
    previous=active;
  }
  return result;
}

function porcelain(size=1024){
  const tile=size/4,color=document.createElement('canvas'),relief=document.createElement('canvas');
  color.width=color.height=relief.width=relief.height=size;
  const ctx=color.getContext('2d'),height=relief.getContext('2d');
  const pixels=ctx.createImageData(size,size),bumps=height.createImageData(size,size);
  const tones=[0,2,-2,3,-2,0,2,-3,2,-2,0,2,-3,2,3,0];
  const cloud=Array.from({length:size},(_,i)=>Math.sin(i*1024/size*.027)*.6+Math.sin(i*1024/size*.011)*1.1);
  let seed=391;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const at=(y*size+x)*4,joint=x%tile<size/512||y%tile<size/512;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const grain=(seed>>>24)/255*4-2;
    const shade=tones[Math.floor(y/tile)*4+Math.floor(x/tile)]+grain+cloud[x]+cloud[y];
    pixels.data[at]=(joint?52:65)+shade;pixels.data[at+1]=(joint?64:78)+shade;pixels.data[at+2]=(joint?55:69)+shade;pixels.data[at+3]=255;
    const level=joint?82:133+grain;
    bumps.data[at]=bumps.data[at+1]=bumps.data[at+2]=level;bumps.data[at+3]=255;
  }
  ctx.putImageData(pixels,0,0);height.putImageData(bumps,0,0);
  const map=new T.CanvasTexture(color),bumpMap=new T.CanvasTexture(relief);map.colorSpace=T.SRGBColorSpace;
  for(const texture of[map,bumpMap]){texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;}
  return{map,bumpMap};
}

export function buildCommonFloor(root,layout,textureSize=1024){
  return buildStoneFloor(root,joinedFloors(layout.floors),.055,'floor',null,textureSize);
}

// Both storeys use the same stone, slab size and world-aligned joints.
export function buildStoneFloor(root,rectangles,y,kind,sharedMaterial=null,textureSize=1024){
  const positions=[],normals=[],uvs=[],repeat=4.8; // Four 120 cm slabs per repeat.
  for(const r of rectangles){
    for(const [x,z] of[[r.x0,r.z0],[r.x0,r.z1],[r.x1,r.z1],[r.x0,r.z0],[r.x1,r.z1],[r.x1,r.z0]]){
      positions.push(x,y,z);normals.push(0,1,0);uvs.push(x/repeat,z/repeat);
    }
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  const material=sharedMaterial||new T.MeshStandardMaterial({...porcelain(textureSize),roughness:.34,metalness:.015,envMapIntensity:.5,bumpScale:.008});
  const floor=new T.Mesh(geometry,material);floor.receiveShadow=true;
  Object.assign(floor.userData,{kind,ownedMaterial:true});root.add(floor);return floor;
}
