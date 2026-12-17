import * as T from '../vendor/three.module.min.js';
import {buildWinterPark} from './mall-park.js';
import {TOTEM_SIZE} from './totem-data.js';

const expand=(r,d)=>({x0:r.x0-d,x1:r.x1+d,z0:r.z0-d,z1:r.z1+d});
const contains=(r,x,z)=>x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1;
const snow='#dce8f2';

// The exterior shares the cached architecture pass with the warmly lit rooms.
// Cool its reflected light independently while retaining the lamps' emission.
export function eveningMaterial(material,warm=false){
  const tint=warm?'vec3(0.55, 0.53, 0.40)':'vec3(0.16, 0.25, 0.42)';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      `outgoingLight = (outgoingLight - totalEmissiveRadiance) * ${tint} + totalEmissiveRadiance;\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'mall-exterior-evening-v2'+(warm?'-warm':'');
  return material;
}

// Merge the overlapping aprons into one paved surface, including inside corners.
// These rectangles are only scenery; the visitor routes keep their own bounds.
function union(rectangles,holes=[]){
  const edges=[...rectangles,...holes];
  const xs=[...new Set(edges.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b);
  const zs=[...new Set(edges.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  const result=[];let previous=new Map();
  for(let j=0;j<zs.length-1;j++){
    const active=new Map(),z=(zs[j]+zs[j+1])/2;let first=null;
    for(let i=0;i<xs.length;i++){
      const x=(xs[i]+xs[i+1])/2;
      const filled=i<xs.length-1&&rectangles.some(r=>contains(r,x,z))&&!holes.some(r=>contains(r,x,z));
      if(filled&&first===null)first=xs[i];
      if(!filled&&first!==null){
        const key=first+':'+xs[i],old=previous.get(key);
        const rectangle=old||{x0:first,x1:xs[i],z0:zs[j],z1:zs[j+1]};
        rectangle.z1=zs[j+1];if(!old)result.push(rectangle);active.set(key,rectangle);first=null;
      }
    }
    previous=active;
  }
  return result;
}

function groundTexture(snowy=false){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  if(snowy){
    const pixels=ctx.createImageData(512,512);let seed=27;
    for(let i=0;i<pixels.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;const shade=(seed>>>24)/255*9-4;
      pixels.data[i]=219+shade;pixels.data[i+1]=231+shade;pixels.data[i+2]=241+shade;pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);
  }else{
    ctx.fillStyle='#6d797e';ctx.fillRect(0,0,512,512);
    const stones=['#8f999c','#929b9d','#8c979b','#939c9e','#91999b'];
    for(let row=0;row<4;row++)for(let col=-1;col<3;col++){
      const x=col*256+(row%2)*128,y=row*128;
      ctx.fillStyle=stones[(row*3+col+5)%stones.length];ctx.fillRect(x+2,y+2,252,124);
      ctx.fillStyle='rgba(255,255,255,.13)';ctx.fillRect(x+3,y+3,250,2);
      ctx.fillStyle='rgba(34,45,33,.08)';ctx.fillRect(x+3,y+123,250,2);
    }
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;return texture;
}

export function buildExterior(root,layout,{add,box,round}){
  const footprint=layout.shell.rectangles;
  const plaza={x0:-16,x1:16,z0:layout.entrance.z-.2,z1:27.2};
  const bounds={left:Math.min(...footprint.map(r=>r.x0))-9,right:Math.max(...footprint.map(r=>r.x1))+9,
    back:Math.min(...footprint.map(r=>r.z0))-9,front:Math.max(29,layout.front+7)};
  const site={x0:bounds.left,x1:bounds.right,z0:bounds.back,z1:bounds.front};
  const approach={...layout.approach,z1:Math.max(bounds.front,layout.approach.z1)};
  const bicycleBay={x0:12.5,x1:20.1,z0:16.5,z1:20.9};
  const terraces=[{x0:bounds.left+10,x1:-14,z0:13,z1:23.5},{x0:14,x1:bounds.right-10,z0:13,z1:23.5}];
  const paved=[...footprint.map(r=>expand(r,3.35)),plaza,approach,bicycleBay,...terraces];
  const obstacles=[];
  function obstacle(x,z,w,d,angle=0){
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle)),rx=(w*c+d*s)/2,rz=(w*s+d*c)/2;
    obstacles.push({x0:x-rx,x1:x+rx,z0:z-rz,z1:z+rz});
  }
  for(const t of layout.totems||[])if(t.outside)obstacle(t.x,t.z,TOTEM_SIZE.baseWidth,TOTEM_SIZE.baseDepth,t.angle);
  // Snow continues into the landscape; there is no raised rectangular site slab.

  function surface(rectangles,y,color,map=null,scale=3.2,holes=[]){
    const positions=[],uvs=[],normals=[];
    for(const r of union(rectangles,holes))for(const [x,z] of [[r.x0,r.z0],[r.x0,r.z1],[r.x1,r.z1],[r.x0,r.z0],[r.x1,r.z1],[r.x1,r.z0]]){
      positions.push(x,y,z);uvs.push(x/scale,z/scale);normals.push(0,1,0);
    }
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    const mesh=new T.Mesh(geometry,eveningMaterial(new T.MeshStandardMaterial({color,map,roughness:.85,envMapIntensity:.12})));
    mesh.receiveShadow=true;Object.assign(mesh.userData,{kind:'exterior',ownedMaterial:true});root.add(mesh);
  }
  surface(paved.map(r=>expand(r,.18)),-.02,'#7e919f');
  surface(paved,.012,'#ffffff',groundTexture());
  // A quiet stone runner follows the entrance axis and meets the park walk.
  surface([{x0:-3.2,x1:3.2,z0:layout.entrance.z+.3,z1:27.2}],.023,'#d7cdb7',groundTexture());
  for(const x of[-3.23,3.23])surface([{x0:x-.045,x1:x+.045,z0:layout.entrance.z+.3,z1:27.2}],.025,'#a8a796');
  // A narrow dark drainage strip separates the pale pavement from the walls.
  surface(footprint.map(r=>expand(r,.48)),.017,'#52616d');

  const foliage=new T.SphereGeometry(1,9,7),trunk=new T.CylinderGeometry(1,1,1,10),fir=new T.ConeGeometry(1,1,10);
  const leaf=(x,y,z,rx,ry,rz,color)=>add(foliage,color,x,y,z,rx,ry,rz);
  const pole=(x,y,z,r,h,color)=>add(trunk,color,x,y,z,r,h,r);
  const pools=[];let trees=0;
  function tree(x,z,height=4.2,seed=0){
    pole(x,height*.4,z,.105,height*.8,'#5b5148');
    for(let i=0;i<3;i++){
      const h=height*(.45-i*.045),r=height*(.31-i*.07),y=height*(.38+i*.19);
      add(fir,i%2?'#38564f':'#29463f',x,y,z,r,h,r,0,seed);
      add(fir,snow,x,y+h*.14+.035,z,r*.8,h*.74,r*.8,0,seed);
    }
    trees++;
  }
  function shrub(x,y,z,seed=0){
    leaf(x,y,z,.48,.38,.48,seed%3?'#344e45':'#4c6155');
    leaf(x,y+.27,z,.49,.18,.49,snow);
    leaf(x+.22,y+.33,z-.13,.31,.14,.34,snow);
  }
  function planter(x,z,angle=0){
    obstacle(x,z,3.7,1.85,angle);
    round(x,.2,z,3.7,.64,1.85,'#647264',.07,angle);
    round(x,.56,z,3.57,.14,1.7,snow,.06,angle);
    const dx=Math.cos(angle),dz=-Math.sin(angle);
    for(const side of[-1,1])shrub(x+dx*side*1.22,.81,z+dz*side*1.22,side);
    tree(x,z,4.2,angle);
  }
  function bench(x,z,angle=0){
    obstacle(x,z,2.25,.8,angle);
    const piece=(lx,y,lz,w,h,d,color)=>box(x+Math.cos(angle)*lx+Math.sin(angle)*lz,y,z-Math.sin(angle)*lx+Math.cos(angle)*lz,w,h,d,color,angle);
    for(const side of[-1,1]){
      piece(side*.82,.23,0,.1,.46,.61,'ink');piece(side*.82,.65,-.27,.065,.75,.065,'ink');
      piece(side*1.02,.66,0,.06,.055,.68,'ink');
    }
    for(let i=0;i<5;i++)piece(0,.49,-.26+i*.13,2.25,.075,.105,'#98764b');
    for(const y of[.75,.94])piece(0,y,-.29,2.25,.14,.065,'#98764b');
    piece(0,.555,0,2.2,.06,.58,snow);piece(0,1.035,-.29,2.24,.05,.12,snow);
  }
  function lamp(x,z,angle=0){
    obstacle(x,z,.35,.35);
    pole(x,1.65,z,.075,3.3,'ink');pole(x,.14,z,.16,.28,'ink');
    box(x,3.32,z,.76,.12,.38,'ink',angle);box(x,3.19,z,.63,.18,.27,'#ffe4ab',angle);
    round(x,3.42,z,.8,.1,.43,snow,.04,angle);
    pole(x,.52,z,.079,.13,'brass');
    pools.push({x,z,w:6.2,d:6.2});
  }
  function bin(x,z){
    obstacle(x,z,.6,.6);
    round(x,.48,z,.54,.96,.54,'ink',.07);box(x,.91,z+.28,.38,.15,.035,'dark');
    box(x,.78,z+.279,.4,.035,.025,'brass');
    round(x,.99,z,.55,.06,.55,snow,.025);
  }

  // Furnish the outer edge, leaving the circulation strip beside the wall clear.
  const stations=[];
  for(const wall of layout.shell.walls){
    const length=wall.end-wall.start;if(length<4)continue;
    const count=Math.max(1,Math.floor(length/10));
    for(let i=0;i<count;i++){
      const along=wall.start+length*(i+.5)/count;
      const wx=wall.axis==='x'?along:wall.line,wz=wall.axis==='x'?wall.line:along;
      const x=wx-wall.nx*4.45,z=wz-wall.nz*4.45;
      if(z>9&&Math.abs(x)<16)continue;
      if(!contains(expand(site,-2.1),x,z)||paved.some(r=>contains(expand(r,.8),x,z)))continue;
      if(stations.some(p=>Math.hypot(p.x-x,p.z-z)<7))continue;
      const angle=Math.atan2(wall.nx,wall.nz),dx=Math.cos(angle),dz=-Math.sin(angle);
      planter(x,z,angle);bench(wx-wall.nx*2.65,wz-wall.nz*2.65,angle);
      const lx=x+dx*2.75,lz=z+dz*2.75;
      if(!footprint.some(r=>contains(expand(r,1),lx,lz)))lamp(lx,lz,angle);
      stations.push({x,z});
    }
  }

  // Lighting belongs to the threshold and the promenade; the planted seat
  // edges below furnish the outer forecourt without blocking the entrance.
  for(const side of[-1,1]){
    lamp(side*13.8,13.2);lamp(side*18.6,20.8);bin(side*15.3,17.2);
    for(const z of[23.3,27]){
      obstacle(side*3.65,z,.25,.25);
      pole(side*3.65,.43,z,.1,.86,'ink');pole(side*3.65,.72,z,.108,.13,'#ffe4ab');
      pools.push({x:side*3.65,z,w:2.6,d:2.6});
    }
  }
  for(let i=0;i<4;i++){
    const x=14.9+i*.95,z=18;
    obstacle(x,z,.15,1.1);
    for(const dz of[-.48,.48])pole(x,.39,z+dz,.032,.78,'brass');
    box(x,.79,z,.065,.065,1.02,'brass');box(x,.84,z,.09,.04,1.05,snow);
  }
  const park=buildWinterPark(root,layout,{add,box,paved,obstacle,pools,surfaceMaterial:eveningMaterial,pavingTexture:groundTexture});
  // Soft, static pools of amber light are baked into the same cached views.
  // The doorway spill stays below the interior floor and its raised threshold.
  for(const x of[-2.8,0,2.8])pools.push({x,z:12.5,w:5.2,d:8});
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(255,199,112,.7)');gradient.addColorStop(.4,'rgba(255,186,88,.35)');gradient.addColorStop(1,'rgba(255,174,70,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const glow=new T.CanvasTexture(canvas);glow.colorSpace=T.SRGBColorSpace;
  const positions=[],uvs=[];
  for(const p of pools)for(const [u,v] of[[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
    positions.push(p.x+(u-.5)*p.w,.051,p.z+(v-.5)*p.d);uvs.push(u,v);
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  const lightPools=new T.Mesh(geometry,new T.MeshBasicMaterial({map:glow,transparent:true,opacity:.65,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  Object.assign(lightPools.userData,{kind:'exterior',ownedMaterial:true});root.add(lightPools);
  foliage.dispose();trunk.dispose();fir.dispose();
  return{...bounds,park,trees:trees+park.trees.length,seatingAreas:stations.length+park.seatingAreas,season:'winter',timeOfDay:'evening',navigation:{paved,obstacles}};
}
