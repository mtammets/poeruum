import * as T from '../vendor/three.module.min.js';

// Small, merged dynamic objects: one draw for the gate and one for the cup.
// The counter and its visitor exclusion area retain their original outline.
function joined(parts){
 const position=[],normal=[],color=[];
 for(const [source,hex,x,y,z,rx=0,rz=0]of parts){
  const g=source.index?source.toNonIndexed():source,c=new T.Color(hex);g.rotateX(rx);g.rotateZ(rz);g.translate(x,y,z);
  position.push(...g.attributes.position.array);normal.push(...g.attributes.normal.array);
  for(let i=0;i<g.attributes.position.count;i++)color.push(c.r,c.g,c.b);
  g.dispose();if(g!==source)source.dispose();
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.computeBoundingSphere();return g;
}
export function createInfoMotion(stage,info){
 if(!info)return{update(){},dispose(){}};
 const r=info.counter,length=r.returnEnd-r.back-.15,material=new T.MeshLambertMaterial({vertexColors:true});
 const gate=new T.Mesh(joined([
  [new T.BoxGeometry(.13,1.38,length),'#483321',0,.80,length/2],
  [new T.BoxGeometry(.035,1.08,length-.18),'#19352e',.075,.85,length/2],
  [new T.BoxGeometry(.19,.075,length+.02),'#483321',0,1.51,length/2],
  [new T.BoxGeometry(.06,.05,.22),'#b5965d',.105,1.16,length-.205],
 ]),material);gate.name='Information desk staff gate';gate.position.set(r.x1-r.thickness/2,0,r.back+.075);
 const cup=new T.Mesh(joined([
  [new T.CylinderGeometry(.13,.11,.23,16,1,true),'#eee6d4',0,0,0],
  [new T.TorusGeometry(.119,.012,6,16),'#f4f2e9',0,.115,0,Math.PI/2],
  [new T.CylinderGeometry(.11,.11,.008,16),'#625443',0,.065,0],
  [new T.TorusGeometry(.065,.017,6,12),'#eee6d4',.145,0,0,0],
 ]),material);cup.name='Reception coffee cup';stage.life.add(gate,cup);
 return{update(){gate.rotation.y=-(info.staffGate?.open||0)*Math.PI/2;const coffee=info.coffee;
   cup.visible=!!coffee?.position&&['desk','front','cafe'].includes(coffee.owner);if(cup.visible)cup.position.set(coffee.position.x,coffee.position.y,coffee.position.z);
  },dispose(){stage.life.remove(gate,cup);gate.geometry.dispose();cup.geometry.dispose();material.dispose();}};
}
