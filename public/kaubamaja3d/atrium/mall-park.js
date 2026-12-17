import * as T from '../vendor/three.module.min.js';
import {makeWinterPark,parkBedPoint,parkRandom} from './mall-park-layout.js';
const tau=Math.PI*2;
const batch=()=>({positions:[],colors:[]});
function triangle(data,a,b,c,color){for(const p of[a,b,c]){data.positions.push(...p);data.colors.push(color.r,color.g,color.b);}}
function finish(root,name,data,material){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));g.setAttribute('color',new T.Float32BufferAttribute(data.colors,3));g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;Object.assign(mesh.userData,{kind:'exterior',ownedMaterial:true});root.add(mesh);return mesh;
}
function pathMesh(root,path,width,y,map,color,surfaceMaterial){
  const positions=[],uvs=[],indices=[];
  path.points.forEach((p,i)=>{
    const a=path.points[i===0&&path.closed?path.points.length-2:Math.max(0,i-1)],b=path.points[i===path.points.length-1&&path.closed?1:Math.min(path.points.length-1,i+1)],length=Math.hypot(b.x-a.x,b.z-a.z)||1,nx=-(b.z-a.z)/length,nz=(b.x-a.x)/length;
    for(const side of[-1,1]){positions.push(p.x+nx*width/2*side,y,p.z+nz*width/2*side);uvs.push((side+1)*width/2/2.4,p.distance/2.4);}
    if(i<path.points.length-1)indices.push(i*2,(i+1)*2+1,(i+1)*2,i*2,i*2+1,(i+1)*2+1);
  });
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();
  const mesh=new T.Mesh(g,surfaceMaterial(new T.MeshStandardMaterial({color,map,roughness:.92,envMapIntensity:.12,side:T.DoubleSide})));
  mesh.name='Winter park '+path.id;mesh.receiveShadow=true;Object.assign(mesh.userData,{kind:'exterior',ownedMaterial:true});root.add(mesh);
}

export function buildWinterPark(root,layout,{add,box,paved,obstacle,pools,surfaceMaterial,pavingTexture}){
  const plan=makeWinterPark(layout,paved),pathMap=pavingTexture(),stone=batch(),soil=batch(),foliage=batch(),grasses=batch(),lights=batch();
  const grey=new T.Color('#93958c'),edge=new T.Color('#67726b'),earth=new T.Color('#81776c'),leaf=new T.Color('#304f46'),snow=new T.Color('#c6d6e1'),amber=new T.Color('#e6bb79');
  const sphere=new T.SphereGeometry(1,8,6),rod=new T.CylinderGeometry(.72,1,1,6),rock=new T.DodecahedronGeometry(1,0),spark=new T.OctahedronGeometry(1,0);
  const up=new T.Vector3(0,1,0),direction=new T.Vector3(),rotation=new T.Euler(),quaternion=new T.Quaternion();
  const beam=(a,b,r,color)=>{direction.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const length=direction.length();quaternion.setFromUnitVectors(up,direction.normalize());rotation.setFromQuaternion(quaternion);add(rod,color,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,length,r,rotation.x,rotation.y,rotation.z);};
  for(const [i,path]of plan.paths.entries()){
    const y=.022+i*.002;
    pathMesh(root,path,path.width+.34,y,null,'#7c847d',surfaceMaterial);
    pathMesh(root,path,path.width,y+.003,pathMap,path.id==='arrival-walk'?'#d7cdb7':'#d5d9d4',surfaceMaterial);
  }
  for(const bed of plan.beds){
    obstacle(bed.x,bed.z,bed.rx*2+1.4,bed.rz*2+1.4,bed.angle);
    const n=64;
    for(let i=0;i<n;i++){
      const a=parkBedPoint(bed,i*tau/n),b=parkBedPoint(bed,(i+1)*tau/n),ai=parkBedPoint(bed,i*tau/n,.94),bi=parkBedPoint(bed,(i+1)*tau/n,.94);
      triangle(stone,[a.x,-.04,a.z],[a.x,.34,a.z],[b.x,.34,b.z],edge);triangle(stone,[a.x,-.04,a.z],[b.x,.34,b.z],[b.x,-.04,b.z],edge);
      triangle(stone,[a.x,.35,a.z],[ai.x,.35,ai.z],[bi.x,.35,bi.z],grey);triangle(stone,[a.x,.35,a.z],[bi.x,.35,bi.z],[b.x,.35,b.z],grey);
      triangle(soil,[bed.x,.23,bed.z],[bi.x,.23,bi.z],[ai.x,.23,ai.z],earth.clone().multiplyScalar(.92+.08*Math.sin(i*.7)));
    }
    // Broken patches settle among the plants, leaving the stone edge readable.
    for(let i=0;i<5;i++){const p=parkBedPoint(bed,i*2.399,.56);add(sphere,'#c6d6e1',p.x,.21,p.z,bed.rx*.23,.09,bed.rz*.24,0,i);}
    for(let i=0;i<2;i++){const p=parkBedPoint(bed,.6+i*2.4,.37);add(rock,'#808b89',p.x,.30,p.z,.8,.38,.55,0,i*.8);add(sphere,'#c6d6e1',p.x,.55,p.z,.63,.1,.4);}
    if(bed.seat){
      const from=-2.65,to=-.5,count=Math.ceil((bed.rx+bed.rz)*.5*(to-from)/.17);
      for(let i=0;i<=count;i++){
        const t=from+(to-from)*i/count,p=parkBedPoint(bed,t,1.025),next=parkBedPoint(bed,t+.001,1.025),angle=Math.atan2(-(next.z-p.z),next.x-p.x);
        box(p.x,.49,p.z,.13,.085,.65,'#a1875d',angle);
        if(i%7===0)box(p.x,.405,p.z,.08,.09,.55,'ink',angle);
        if(i<count){const q=parkBedPoint(bed,from+(to-from)*(i+1)/count,1.025);triangle(lights,[p.x,.29,p.z],[q.x,.29,q.z],[q.x,.315,q.z],amber);triangle(lights,[p.x,.29,p.z],[q.x,.315,q.z],[p.x,.315,p.z],amber);}
      }
      pools.push({x:bed.x,z:bed.z-bed.rz-.5,w:bed.rx*2+1,d:3.6});
    }
  }
  function spruce(t){
    const {x,z,height:h,seed}=t,segments=12;
    beam([x,.1,z],[x,h*.87,z],h*.018,'#6a5a46');
    for(let j=0;j<6;j++){
      const f=j/5,base=h*(.12+f*.68),top=[x+Math.sin(j+seed)*.06,base+h*(.33-f*.17),z],radius=h*(.205-f*.162);
      const rim=i=>{const a=i*tau/segments+seed*3,r=radius*(.86+.14*Math.sin(i*2.17+j*1.7+seed*23));return[x+Math.cos(a)*r,base+.1*Math.sin(i*1.7+seed),z+Math.sin(a)*r];};
      for(let i=0;i<segments;i++){
        const a=rim(i),b=rim(i+1),shade=.83+.17*Math.cos(i*tau/segments+seed),c=leaf.clone().multiplyScalar(shade);
        triangle(foliage,a,top,b,c);
        if((i+j)%5!==0){const edge=p=>p.map((v,k)=>v+(top[k]-v)*(.32+.1*Math.sin(i+j)));const cap=[top[0],top[1]+.025,top[2]];triangle(foliage,edge(a),cap,edge(b),snow.clone().multiplyScalar(shade));}
      }
    }
  }
  function birch(t){
    const {x,z,height:h,seed}=t;
    beam([x,.1,z],[x+.11,h*.58,z-.07],.11,'#c7c4b8');beam([x+.11,h*.58,z-.07],[x-.08,h,z+.1],.07,'#b7b9b1');
    for(let i=0;i<7;i++){
      const a=i*2.399+seed*7,y=h*(.43+i*.065),reach=h*(.17+.035*parkRandom(i,14)),end=[x+Math.cos(a)*reach,y+h*.17,z+Math.sin(a)*reach];
      beam([x+.06,y,z],end,.042-i*.003,'#a5a89d');
      for(const side of[-1,1]){
        const angle=a+side*.6,tip=[end[0]+Math.cos(angle)*h*.11,end[1]+h*.095,end[2]+Math.sin(angle)*h*.11];beam(end,tip,.017,'#9b9f96');
        beam(tip,[tip[0]+Math.cos(angle+.6)*h*.065,tip[1]+h*.055,tip[2]+Math.sin(angle+.6)*h*.065],.008,'#93998f');
      }
    }
    for(let j=0;j<6;j++)box(x+.09,.65+j*.39,z+.075,.12,.028,.045,'#6d7770',seed+j*.6);
    if(t.bed==='west-forecourt')for(let j=0;j<30;j++){const a=j*.84,y=.7+j*.07;add(spark,'#ffe4ab',x+Math.cos(a)*.14,y,z+Math.sin(a)*.14,.026,.026,.026);}
  }
  for(const tree of plan.trees){
    if(tree.kind==='birch')birch(tree);else spruce(tree);
    add(sphere,'#bfcfdb',tree.x,-.03,tree.z,.78,.15,.65);
  }
  for(const shrub of plan.shrubs){
    const {x,z,size:s,seed}=shrub;
    for(let j=0;j<3;j++){const a=j*2.399+seed,dx=Math.cos(a)*s*.23,dz=Math.sin(a)*s*.23;add(sphere,j%2?'#4b5a4b':'#3e5548',x+dx,.35,z+dz,s*.68,s*.38,s*.61);add(sphere,'#c6d6e1',x+dx,.35+s*.29,z+dz,s*.65,s*.19,s*.58);}
  }
  const straw=new T.Color('#b6a281'),frost=new T.Color('#cbd1c7');
  for(const g of plan.grasses)for(let j=0;j<11;j++){
    const a=j*2.399+g.seed*5,r=.08+.2*parkRandom(j,18),x=g.x+Math.cos(a)*r,z=g.z+Math.sin(a)*r,h=g.height*(.65+.35*parkRandom(j,22));
    const mid=[x+Math.cos(a)*.13,.23+h*.6,z+Math.sin(a)*.13],tip=[x+Math.cos(a)*.35,.23+h,z+Math.sin(a)*.35],dx=Math.sin(a)*.018,dz=-Math.cos(a)*.018;
    triangle(grasses,[x-dx,.23,z-dz],[mid[0]-dx,mid[1],mid[2]-dz],[mid[0]+dx,mid[1],mid[2]+dz],straw);
    triangle(grasses,[x-dx,.23,z-dz],[mid[0]+dx,mid[1],mid[2]+dz],[x+dx,.23,z+dz],straw);
    triangle(grasses,[mid[0]-dx,mid[1],mid[2]-dz],tip,[mid[0]+dx,mid[1],mid[2]+dz],j%3?straw:frost);
  }
  for(const l of plan.lamps){
    box(l.x,l.height/2,l.z,.15,l.height,.15,'ink',l.angle);box(l.x,l.height-.07,l.z,.19,.075,.19,'#ffe4ab',l.angle);box(l.x,l.height+.015,l.z,.23,.09,.23,'ink',l.angle);
    obstacle(l.x,l.z,.25,.25);pools.push({x:l.x,z:l.z,w:3.2,d:3.2});
  }
  const matte=()=>surfaceMaterial(new T.MeshStandardMaterial({vertexColors:true,roughness:.94,envMapIntensity:.13,side:T.DoubleSide}));
  finish(root,'Winter garden stone edges',stone,matte());finish(root,'Winter garden planting soil',soil,matte());
  finish(root,'Winter park spruces',foliage,matte()).castShadow=true;
  finish(root,'Winter ornamental grasses',grasses,matte());
  finish(root,'Warm recessed seat lighting',lights,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}));
  for(const g of[sphere,rod,rock,spark])g.dispose();
  return plan;
}
