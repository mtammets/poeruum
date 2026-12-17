import {glassMaterial} from './mall-glass.js';
import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';
import {CAFE_FLOOR, ESCALATOR_STEPS, ESCALATOR_STEP_DEPTH, escalatorStep} from './mall-cafe-layout.js';
import {cafeMaterials, cafeFloor} from './mall-cafe-materials.js';
import {buildEscalators} from './mall-escalators.js';

export function buildCafe(root, cafe, api) {
  const {texture}=api;let offsetX=0,offsetZ=0;
  const box=(x,y,z,...args)=>api.box(x+offsetX,y,z+offsetZ,...args),round=(x,y,z,...args)=>api.round(x+offsetX,y,z+offsetZ,...args),cyl=(x,y,z,...args)=>api.cyl(x+offsetX,y,z+offsetZ,...args),ball=(x,y,z,...args)=>api.ball(x+offsetX,y,z+offsetZ,...args);
  const add=(g,c,x,y,z,...args)=>api.add(g,c,x+offsetX,y,z+offsetZ,...args),picture=(tex,x,y,z,...args)=>api.picture(tex,x+offsetX,y,z+offsetZ,...args);
  const y = CAFE_FLOOR, cube = new T.BoxGeometry(1, 1, 1), glass = [], m = cafeMaterials(texture);
  function deck(x0, x1, z0, z1) {
    box((x0 + x1) / 2, y - .22, (z0 + z1) / 2, x1 - x0, .4, z1 - z0, 'ink');
    box((x0 + x1) / 2, y - .025, (z0 + z1) / 2, x1 - x0, .05, z1 - z0, 'wood');
  }
  deck(cafe.bounds.x0,cafe.bounds.x1,cafe.bounds.z0,cafe.bounds.z1);
  cafeFloor(root, m.floor, y,cafe.bounds);
  for (const p of cafe.supports) {
    round(p.x, (y - .45) / 2, p.z, .43, y - .45, .43, 'ink', .045);
    box(p.x + .23, (y - .45) / 2, p.z, .025, y - .65, .12, 'brass');
  }
  function pane(a, b, low, high) {
    const points = [a.x+offsetX,a.y+low,a.z+offsetZ,b.x+offsetX,b.y+low,b.z+offsetZ,b.x+offsetX,b.y+high,b.z+offsetZ,a.x+offsetX,a.y+low,a.z+offsetZ,b.x+offsetX,b.y+high,b.z+offsetZ,a.x+offsetX,a.y+high,a.z+offsetZ];
    const g = new T.BufferGeometry();g.setAttribute('position', new T.Float32BufferAttribute(points, 3));g.computeVertexNormals();glass.push(g);
  }
  function beam(a, b, width, color) {
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,length=Math.hypot(dx,dy,dz),object=new T.Object3D();
    object.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
    object.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,dy,dz).normalize());
    object.scale.set(width,length,width);object.updateMatrix();const g=cube.clone().applyMatrix4(object.matrix);add(g,color,0,0,0);g.dispose();
  }
  // Open fittings sit inside the building's continuous glass upper floor.
  // Match the centre's green metal and brass; keep the glazing visible behind.
  offsetX=(cafe.counter.x0+cafe.counter.x1)/2;
  offsetZ=cafe.counter.z0+15.1;
  for(const x of[-4.45,0,4.45]){
    box(x,y+1.9,-15.52,.065,2.9,.065,'ink');
    box(x+.045,y+1.9,-15.52,.018,2.9,.025,'brass');
  }
  box(0,y+3.36,-15.52,9,.085,.12,'ink');
  round(0,y+.52,-15.38,8.9,.95,.48,'ink',.03);
  for(const h of[1.9,2.65]){
    round(0,y+h,-15.36,8.8,.075,.46,m.wood,.02);
    box(0,y+h-.05,-15.11,8.5,.018,.025,'cream');
    for(const x of[-3.6,-2.8,-1.9,1.9,2.8,3.6]){
      cyl(x,y+h+.13,-15.32,.1,.2,'ivory');
      cyl(x+.25,y+h+.15,-15.32,.075,.25,'#776348');
    }
  }
  function sign(text,width,x,height,z,size=180,background='#19352e') {
    const map=texture((ctx,w,h)=>{ctx.fillStyle=background;ctx.fillRect(0,0,w,h);ctx.fillStyle='#ddc18a';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`500 ${h*.61}px Archivo`;ctx.fillText(text,w/2,h*.54);},1024,size);
    picture(map,x,height,z,width,width*size/1024);
  }
  round(0,y+3.08,-15.4,3.2,.52,.09,'ink',.025);
  box(0,y+3.36,-15.32,3.18,.025,.02,'brass');
  sign('KOHVIK',2.8,0,y+3.08,-15.34,150);

  offsetX=0;
  // Low cabinets and open brass shelves preserve the glass backdrop.
  for(const f of cafe.fixtures){
    const x=(f.x0+f.x1)/2,w=f.x1-f.x0;
    round(x,y+.54,-15.25,w,1.04,.8,'ink',.035);
    box(x,y+.13,-14.82,w-.22,.12,.02,'dark');
    for(let xx=f.x0+.18;xx<f.x1;xx+=.58){
      round(xx+.2,y+.6,-14.8,.48,.77,.045,m.wood,.012);
      box(xx+.2,y+.88,-14.76,.14,.018,.02,'brass');
    }
    round(x,y+1.09,-15.24,w+.08,.09,.87,m.wood,.025);
    for(const side of[-1,1])box(x+side*(w/2-.13),y+1.95,-15.4,.035,1.75,.035,'brass');
    for(const h of[1.9,2.8]){
      round(x,y+h,-15.35,w-.12,.06,.5,m.wood,.018);
      for(let i=0;i<6;i++){
        const xx=x-w*.36+i*.21;
        box(xx,y+h+.22+(i%3)*.035,-15.32,.14,.4+(i%3)*.07,.26,['#373d2e','#823e2f','#9a7e4c'][i%3],(i%3-1)*.025);
      }
      cyl(x+w*.29,y+h+.23,-15.32,.2,.39,'#9f7953');cyl(x+w*.29,y+h+.47,-15.32,.11,.14,'#9f7953');
    }
  }

  offsetX=(cafe.counter.x0+cafe.counter.x1)/2;
  // Deep green panelled bar and a restrained pale stone worktop.
  round(0,y+.61,-14.35,9,1.18,1.5,'ink',.07);round(0,y+.1,-14.4,8.6,.18,1.2,'dark',.03);
  for(const x of[-3.36,-1.12,1.12,3.36]){round(x,y+.66,-13.57,2.06,.92,.065,'#183b2c',.025);box(x,y+.2,-13.525,1.96,.018,.015,'brass');}
  round(0,y+1.33,-14.35,9.2,.17,1.65,m.stone,.06);box(0,y+1.23,-13.52,8.85,.025,.035,'cream');
  round(-1.6,y+1.73,-14.4,1.72,.69,.78,'#394d44',.1);
  round(-1.6,y+1.73,-13.98,1.53,.39,.07,'steel',.035);box(-1.6,y+1.52,-13.87,1.52,.045,.36,'dark');
  for(const x of[-2.05,-1.65,-1.25]){cyl(x,y+1.65,-13.89,.035,.18,'brass');cyl(x,y+1.48,-13.9,.09,.12,'ivory');}
  for(let i=0;i<5;i++)cyl(-2.2+i*.27,y+2.12,-14.4,.09,.12,'ivory');
  round(.35,y+1.7,-14.4,.48,.59,.54,'ink',.055);cyl(.35,y+2.12,-14.4,.19,.3,'#57412d');cyl(.35,y+2.29,-14.4,.2,.045,'brass');
  round(2.5,y+1.46,-14.3,2.1,.1,1.05,m.wood,.035);
  for(let i=0;i<5;i++){ball(1.75+i*.36,y+1.59,-14.13,.13,'#c49756',1,.55,.7);box(1.75+i*.36,y+1.68,-14.12,.025,.015,.17,'ivory',.35);}
  pane({x:1.45,y:y+1.5,z:-13.77},{x:3.55,y:y+1.5,z:-13.77},0,.55);box(2.5,y+2.08,-14.28,2.2,.045,1.1,'brass');

  offsetX=0;offsetZ=0;
  for(const t of cafe.tables){
    // Keep the rug centred on its table, with a clear timber border at every
    // deck edge. The eastern table has less room beside the escalator void.
    const rugWidth=Math.min(3.65,2*Math.min(t.x-cafe.bounds.x0,cafe.bounds.x1-t.x)-.5);
    const rugDepth=Math.min(4.62,2*Math.min(t.z-cafe.bounds.z0,cafe.bounds.z1-t.z)-.5);
    round(t.x,y+.028,t.z,rugWidth,.035,rugDepth,m.rug,.015);
    cyl(t.x,y+.085,t.z,.42,.12,'dark');cyl(t.x,y+.61,t.z,.1,1.05,'#6d624a');
    cyl(t.x,y+1.17,t.z,t.radius,.12,m.stone);cyl(t.x,y+1.1,t.z,t.radius-.025,.045,m.wood);
    for(const side of[-1,1]){
      cyl(t.x+side*.24,y+1.25,t.z+side*.23,.145,.025,'ivory');cyl(t.x+side*.24,y+1.33,t.z+side*.23,.08,.14,'#dfd0b4');
      cyl(t.x+side*.24,y+1.405,t.z+side*.23,.064,.006,'walnut');
      round(t.x+side*.26,y+1.245,t.z-side*.22,.28,.014,.21,m.linen,.005);
    }
    cyl(t.x,y+1.34,t.z,.09,.23,'#967254');
    for(let i=0;i<4;i++)ball(t.x+Math.sin(i*2.4)*.08,y+1.55,t.z+Math.cos(i*2.4)*.08,.055,'leaf',.7,2,.5);
    cyl(t.x+.38,y+1.31,t.z,.065,.15,'#bd9b63');cyl(t.x+.38,y+1.405,t.z,.045,.035,'cream');
  }
  for(const s of cafe.seats){
    const side=Math.cos(s.angle),x=s.hip.x,z=s.hip.z,color=side>0?m.cognac:m.moss;
    for(const dx of[-.35,.35])for(const dz of[-.29,.29])round(x+dx,y+.27,z+dz,.065,.52,.065,m.wood,.018);
    round(x,y+.58,z,.95,.18,.81,m.wood,.07);
    round(x,y+.705,z,.88,.13,.76,color,.064);
    round(x,y+1.13,z-side*.33,.98,.85,.19,color,.09);
    for(const dx of[-.435,.435]){
      round(x+dx,y+.82,z,.11,.43,.75,color,.05);
      round(x+dx,y+1.02,z,.13,.09,.77,m.wood,.04);
    }
  }
  const leaf=new T.SphereGeometry(1,10,7);
  for(const p of cafe.plants){
    cyl(p.x,y+.4,p.z,.42,.8,'#9b7958');cyl(p.x,y+.8,p.z,.4,.035,'walnut');
    for(let i=0;i<11;i++){
      const a=i*2.4,h=1.1+(i%4)*.18,dx=Math.sin(a)*.32,dz=Math.cos(a)*.32;
      beam({x:p.x,y:y+.7,z:p.z},{x:p.x+dx,y:y+h+.15,z:p.z+dz},.022,'#566444');
      add(leaf,i%2?'leaf':'green',p.x+dx,y+h+.22,p.z+dz,.17,.48,.075,Math.cos(a)*.55,a,Math.sin(a)*.55);
    }
  }
  leaf.dispose();
  glass.push(...buildEscalators(cafe,{add,box,round}));
  cube.dispose();
  const glassGeometry = mergeGeometries(glass);
  glass.forEach(g => g.dispose());
  return glassGeometry;
}

export function createCafeMotion(stage, cafe, glassGeometry) {
  const parts = [];
  function piece(w, h, d, x, y, z, color) {
    const geometry = new T.BoxGeometry(w, h, d).toNonIndexed(); geometry.translate(x, y, z);
    const c = new T.Color(color), attr = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < attr.length; i += 3) c.toArray(attr, i);
    geometry.setAttribute('color', new T.BufferAttribute(attr, 3)); parts.push(geometry);
  }
  piece(1.37, .35, ESCALATOR_STEP_DEPTH, 0, -.175, 0, '#89958b');
  for (let x = -.61; x <= .61; x += .08) piece(.025, .009, .56, x, .005, 0, '#34423d');
  piece(1.36, .012, .04, 0, .01, .28, '#c6a755');
  const geometry = mergeGeometries(parts); parts.forEach(g => g.dispose());
  // Clip the moving treads exactly at the fixed landing covers. Their full
  // geometry keeps moving underneath; neither scaling nor fading is needed.
  const {bottom,top}=cafe.escalators[0];
  const material=new T.MeshLambertMaterial({vertexColors:true,clippingPlanes:[
    new T.Plane(new T.Vector3(0,0,-1),bottom),new T.Plane(new T.Vector3(0,0,1),-top)
  ]});
  const steps = new T.InstancedMesh(geometry, material, ESCALATOR_STEPS * cafe.escalators.length);
  steps.name = 'Escalator steps'; steps.instanceMatrix.setUsage(T.DynamicDrawUsage); steps.frustumCulled = false;
  const glazing = new T.Mesh(glassGeometry, glassMaterial({color:'#c4dfd5',opacity:.11,reflection:.09}));
  glazing.name = 'Cafe and escalator glass';
  stage.life.add(steps, glazing);
  const object = new T.Object3D(); let lastTime = 0;
  function update(time) {
    lastTime = time;
    for (let lane = 0; lane < cafe.escalators.length; lane++) for (let i = 0; i < ESCALATOR_STEPS; i++) {
      const e = cafe.escalators[lane], p = escalatorStep(i, time, e.direction);
      object.position.set(e.x, p.y, p.z); object.updateMatrix(); steps.setMatrixAt(lane * ESCALATOR_STEPS + i, object.matrix);
    }
    steps.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {update, get state() {return {floor: cafe.floor, tables: cafe.tables.length, seats: cafe.seats.length, escalators: 2, steps: steps.count, time: lastTime};},
    dispose() {for (const mesh of [steps, glazing]) {stage.life.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose();}}};
}
