import * as T from '../vendor/three.module.min.js';
import {infoCounterOutline} from './mall-info-layout.js';

export function buildInfoDesk(info,walls,{add,box,round,cyl,picture,texture}){
  if(!info)return;
  // An open public service area: its outside walls close the building, while
  // the atrium and both adjoining passages have no storefront or glazing.
  for(const w of walls.filter(w=>w.shopId===info.id)){
    const length=w.end-w.start,x=w.axis==='x'?(w.start+w.end)/2:w.line,z=w.axis==='x'?w.line:(w.start+w.end)/2,angle=w.axis==='x'?0:Math.PI/2;
    box(x,2.65,z,length,5.15,.22,'#8e8067',angle);
    box(x+w.nx*.15,.35,z+w.nz*.15,length,.42,.06,'walnut',angle);
    box(x+w.nx*.18,4.87,z+w.nz*.18,length,.2,.24,'walnut',angle);
    box(x+w.nx*.27,4.73,z+w.nz*.27,length-.2,.045,.12,'cream',angle);
  }
  // Recessed timber and a quiet illuminated sign tie the desk to the mall.
  round(6,2.9,-15.08,6.1,3.55,.16,'ink',.07);
  for(let x=3.12;x<9;x+=.24)box(x,2.9,-14.97,.055,3.25,.04,'walnut');
  const sign=texture((ctx,w,h)=>{ctx.fillStyle='#f4d8a1';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='650 135px Archivo,Arial';ctx.letterSpacing='12px';ctx.fillText('INFO',w/2,h/2);},1024,256);
  picture(sign,6,3.55,-14.91,3.55,.89);
  const r=info.counter;
  function band(y,height,color,inset=0,bevel=.015){
    const points=infoCounterOutline(r,inset),shape=new T.Shape();
    shape.moveTo(points[0].x,-points[0].z);for(const p of points.slice(1))shape.lineTo(p.x,-p.z);shape.closePath();
    const geometry=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,steps:1});
    add(geometry,color,0,y,0,1,1,1,-Math.PI/2);geometry.dispose();
  }
  // Continuous curved joinery is baked into the existing static scene batches.
  band(.10,.19,'walnut',.10);
  band(.30,.025,'brass',.035,.005);
  band(.34,1.13,'ink',.035,.025);
  band(1.48,.055,'walnut',.035,.01);
  band(1.555,.125,'#d4c8ad',0,.02);

  // A closed side gate joins the shorter return to the back wall. It defines
  // the staff entrance without adding a wall across either public passage.
  const gateX=r.x1-r.thickness/2,gateZ=(r.back+r.returnEnd)/2;
  round(gateX,.80,gateZ,.13,1.38,r.returnEnd-r.back-.15,'walnut',.025);
  round(gateX+.075,.85,gateZ,.035,1.08,r.returnEnd-r.back-.33,'ink',.012);
  round(gateX,1.51,gateZ,.19,.075,r.returnEnd-r.back-.13,'walnut',.018);
  round(gateX,.89,r.back+.055,.20,1.66,.15,'ink',.02);
  box(gateX+.105,1.16,r.returnEnd-.28,.06,.05,.22,'brass');

  // The monitor stays on a lower worktop, leaving the attendant's face clear.
  round(6,1.29,-12.13,3.4,.12,.7,'walnut',.05);
  round(6.85,1.38,-12.08,.65,.055,.4,'dark',.03);
  box(6.85,1.58,-12.16,.055,.35,.055,'steel');
  round(6.85,1.79,-12.19,.78,.49,.055,'ink',.025);
  box(6.85,1.79,-12.226,.67,.38,.012,'#41594f');
  cyl(4.15,1.735,-11.48,.17,.045,'brass');cyl(4.15,1.96,-11.48,.025,.42,'brass');cyl(4.15,2.2,-11.48,.24,.14,'cream');
  round(7.25,1.735,-11.22,.42,.035,.3,'ivory',.015);
}
