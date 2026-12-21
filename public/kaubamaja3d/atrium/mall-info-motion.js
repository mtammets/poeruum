import * as T from '../vendor/three.module.min.js';
import {createCoffeeCups} from './mall-coffee-cup.js';

// Small, merged dynamic objects, with a separate fill level for the cup.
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
 const cups=createCoffeeCups(stage,1,'Reception coffee cup');stage.life.add(gate);
 return{update(time=0){gate.rotation.y=-(info.staffGate?.open||0)*Math.PI/2;const coffee=info.coffee;
   cups.update(coffee?.position&&['desk','front','cafe'].includes(coffee.owner)?[coffee]:[],time);
  },dispose(){stage.life.remove(gate);gate.geometry.dispose();cups.dispose();material.dispose();}};
}
