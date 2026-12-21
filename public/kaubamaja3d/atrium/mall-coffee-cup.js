import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';

// A continuous ceramic section: underside, outer wall, rolled lip, inner
// wall and inner floor. Front-side rendering also closes an empty cup.
export function coffeeCupGeometry(){
  const body=new T.LatheGeometry([[0,-.115],[.099,-.115],[.108,-.111],
    [.111,-.103],[.13,.105],[.131,.115],[.128,.123],[.121,.127],
    [.114,.122],[.111,.114],[.094,-.078],[.09,-.09],[0,-.09]]
    .map(p=>new T.Vector2(...p)),48);
  const handle=new T.TorusGeometry(.065,.017,12,40).translate(.145,0,0);
  const geometry=mergeGeometries([body,handle]);body.dispose();handle.dispose();
  return geometry;
}

export function coffeeSurface(fill){
  const amount=Math.max(0,Math.min(1,fill)),y=-.077+amount*.152;
  // Follow the tapered inner wall, with a tiny overlap to avoid a light gap.
  return {y,radius:.094+(y+.078)/.192*.017+.0003};
}

export function createCoffeeCups(stage,capacity,name){
  const meshes=[],object=new T.Object3D();
  const make=(geometry,color,roughness,suffix,count=capacity)=>{
    const material=new T.MeshStandardMaterial({color,roughness,metalness:0});
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.name=name+suffix;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.count=0;stage.life.add(mesh);meshes.push(mesh);return mesh;
  };
  const cup=make(coffeeCupGeometry(),'#eee6d4',.28,'');
  const coffee=make(new T.CircleGeometry(1,48).rotateX(-Math.PI/2),'#60351d',.25,' coffee');
  const crema=make(new T.RingGeometry(.96,1,48).rotateX(-Math.PI/2),'#81532f',.42,' crema');
  const streams=make(new T.CylinderGeometry(.8,1,1,10),'#8b4b22',.24,' streams',capacity*2);
  const ripples=make(new T.RingGeometry(.88,1,32).rotateX(-Math.PI/2),'#8a5f38',.35,' ripples',capacity*2);
  const place=(mesh,x,y,z,sx=1,sy=1,sz=1,angle=0,tilt=0)=>{
    object.position.set(x,y,z);object.scale.set(sx,sy,sz);object.rotation.set(tilt,angle,0,'YXZ');
    object.updateMatrix();mesh.setMatrixAt(mesh.count++,object.matrix);
  };
  return {
    update(cups,time=0){
      for(const mesh of meshes)mesh.count=0;
      for(const state of cups){
        const p=state.position;if(!p)continue;
        const angle=state.angle||0,tilt=state.tilt||0;
        place(cup,p.x,p.y,p.z,1,1,1,angle,tilt);
        const level=coffeeSurface(state.fill||0),surfaceY=p.y+level.y;
        if(state.fill>0){
          const x=p.x+level.y*Math.sin(tilt)*Math.sin(angle),y=p.y+level.y*Math.cos(tilt),z=p.z+level.y*Math.sin(tilt)*Math.cos(angle);
          place(coffee,x,y,z,level.radius,1,level.radius,angle,tilt);
          place(crema,x,y+.0003,z,level.radius,1,level.radius,angle,tilt);
        }
        if(!(state.flow>0))continue;
        for(const [index,outlet] of (state.outlets||[]).entries()){
          const top=outlet.y+.002,length=top-surfaceY;
          if(length<=0)continue;
          const radius=.0033*Math.sqrt(state.flow)*(1+.07*Math.sin(time*29+index*2));
          place(streams,outlet.x,surfaceY+length/2,outlet.z,radius,length,radius);
          if(state.fill>0){
            const ripple=.006+((time*2.7+index*.5)%1)*.012;
            place(ripples,outlet.x,surfaceY+.0006,outlet.z,ripple,1,ripple);
          }
        }
      }
      for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
    },
    dispose(){for(const mesh of meshes){stage.life.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}},
  };
}
