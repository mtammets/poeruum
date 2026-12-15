/* global document */
import * as T from '/kaubamaja3d/vendor/three.module.min.js';

const clamp=n=>Math.max(0,Math.min(1,n)),ease=n=>1-(1-clamp(n))**3;

// Offline artwork only: the mall plays the resulting silent film. These rooms,
// shadows and cameras never become geometry in the visitor's mall scene.
export function createInteriorShops3D({brand}){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
  renderer.setSize(640,368);renderer.setPixelRatio(1);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  const material=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.65,...extra});
  const green=material('#184a35'),brass=material('#bc9d5a',{metalness:.65,roughness:.28}),cream=material('#e4dcc7'),walnut=material('#70543b');
  const glass=new T.MeshPhysicalMaterial({color:'#bee2d5',transparent:true,opacity:.085,roughness:.12,metalness:.15,depthWrite:false,side:T.DoubleSide});
  function mesh(parent,geometry,mat,x=0,y=0,z=0){const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);m.castShadow=!mat.transparent;m.receiveShadow=true;parent.add(m);return m;}
  const box=(p,w,h,d,x,y,z,m)=>mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z);
  const cylinder=(p,rt,rb,h,x,y,z,m)=>mesh(p,new T.CylinderGeometry(rt,rb,h,24),m,x,y,z);
  function textTexture(lines,{background='#123b2b',color='#f4edda',width=1024,height=256}={}){
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const c=canvas.getContext('2d');
    c.fillStyle=background;c.fillRect(0,0,width,height);c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
    const rows=lines.split('\n'),line=height/(rows.length+1),font=Math.min(line*.84,width/(Math.max(...rows.map(s=>s.length))*.66));c.font=`800 ${font}px Archivo`;
    rows.forEach((s,i)=>c.fillText(s,width/2,line*(i+1),width*.91));
    const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
  }
  function sign(parent,words,w,h,x,y,z,options){
    box(parent,w+.16,h+.16,.17,x,y,z-.11,brass);
    const m=new T.MeshBasicMaterial({map:textTexture(words,options)});return mesh(parent,new T.PlaneGeometry(w,h),m,x,y,z);
  }
  const tiles=document.createElement('canvas');tiles.width=tiles.height=512;const tc=tiles.getContext('2d');
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){tc.fillStyle=(x+y)%2?'#b4ae98':'#d0c8b3';tc.fillRect(x*64,y*64,64,64);tc.strokeStyle='#7e8370';tc.lineWidth=1.3;tc.strokeRect(x*64,y*64,64,64);}
  const floorTexture=new T.CanvasTexture(tiles);floorTexture.colorSpace=T.SRGBColorSpace;floorTexture.wrapS=floorTexture.wrapT=T.RepeatWrapping;floorTexture.repeat.set(2,2);floorTexture.anisotropy=8;
  const floor=material('#ffffff',{map:floorTexture,roughness:.38});
  function plant(parent,x,z,size=1){
    cylinder(parent,.28*size,.21*size,.5*size,x,.25*size,z,material('#bfae8a'));
    for(let i=0;i<9;i++){
      const a=i*2.4,py=(.6+i*.09)*size;
      const leaf=mesh(parent,new T.SphereGeometry(1,12,8),material(i%2?'#3e6e45':'#6d8a4c'),x+Math.cos(a)*size*.23,py,z+Math.sin(a)*size*.19);
      leaf.scale.set(size*.13,size*.38,size*.075);leaf.rotation.z=Math.sin(a)*.65;leaf.rotation.y=a;
    }
  }
  function vase(parent,x,y,z,size,color){
    const points=[[.26,0],[.36,.15],[.40,.38],[.32,.67],[.14,.86],[.14,1]].map(([r,h])=>new T.Vector2(r*size,h*size));
    mesh(parent,new T.LatheGeometry(points,32),material(color,{roughness:.3}),x,y,z);
  }
  function lamp(parent,x,z){
    cylinder(parent,.28,.34,.08,x,.04,z,brass);cylinder(parent,.035,.035,2.1,x,1.05,z,brass);
    cylinder(parent,.34,.56,.58,x,2.28,z,cream);
    const light=new T.PointLight('#ffe3b2',9,4,2);light.position.set(x,1.96,z);parent.add(light);
  }
  function chair(parent,x,z,turn=0){
    const g=new T.Group();g.position.set(x,0,z);g.rotation.y=turn;parent.add(g);
    for(const a of[-.36,.36])for(const b of[-.33,.33])cylinder(g,.035,.045,.58,a,.29,b,walnut);
    box(g,.95,.18,.9,0,.62,0,material('#b38468'));
    const back=box(g,.95,.76,.14,0,1.06,-.4,material('#b38468'));back.rotation.x=-.12;
    for(const a of[-.48,.48])box(g,.12,.16,.92,a,.88,0,walnut);
  }
  function outfit(parent,x,z,color){
    const shape=new T.Shape();shape.moveTo(-.12,.56);shape.lineTo(-.4,.4);shape.lineTo(-.53,.03);shape.lineTo(-.32,-.05);shape.lineTo(-.23,.20);shape.lineTo(-.28,-.75);shape.lineTo(.28,-.75);shape.lineTo(.23,.20);shape.lineTo(.32,-.05);shape.lineTo(.53,.03);shape.lineTo(.4,.4);shape.lineTo(.12,.56);shape.closePath();
    mesh(parent,new T.ExtrudeGeometry(shape,{depth:.10,bevelEnabled:true,bevelSize:.035,bevelThickness:.03,bevelSegments:2,steps:1}),material(color),x,2.0,z);
    cylinder(parent,.014,.014,.35,x,2.62,z+.05,brass);
  }
  function sceneFor(kind){
    const scene=new T.Scene();scene.background=new T.Color('#10291f');scene.add(new T.HemisphereLight('#edf4e5','#303c2a',1.45));
    const key=new T.DirectionalLight('#fff0d3',3.3);key.position.set(-4,8,7);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-9;key.shadow.camera.right=9;key.shadow.camera.top=9;key.shadow.camera.bottom=-5;key.shadow.normalBias=.018;scene.add(key);
    const warm=new T.PointLight('#ffdf9a',42,17,2);warm.position.set(1,4.6,-4.4);scene.add(warm);
    const cool=new T.PointLight('#c3eadb',16,11,2);cool.position.set(-4,3,-1.7);scene.add(cool);
    const camera=new T.PerspectiveCamera(49,640/368,.1,80);
    box(scene,22,.20,25,0,-.12,-6,floor);
    box(scene,10.2,5.7,.35,0,2.85,-8.4,cream);
    box(scene,.35,5.7,9,-5.1,2.85,-4.2,cream);box(scene,.35,5.7,9,5.1,2.85,-4.2,cream);
    box(scene,10.4,.2,9,0,5.65,-4.2,green);
    // Receding ceiling ribs and light wells establish a deep vanishing point.
    for(const z of[-1.3,-3.6,-5.9,-8]){
      box(scene,10.1,.10,.12,0,5.44,z,brass);
      box(scene,2.8,.04,.16,0,5.39,z,new T.MeshBasicMaterial({color:'#fff1ce'}));
    }
    for(const x of[-5,-1.75,1.75,5]){box(scene,.25,4.6,.45,x,2.3,.03,green);box(scene,.035,4.35,.49,x-.08,2.25,.04,brass);}
    box(scene,10.4,1.15,.62,0,5.02,0,green);box(scene,10.4,.07,.68,0,4.43,.04,brass);box(scene,10.4,.07,.68,0,5.59,.04,brass);
    sign(scene,['SINU LUGU','SINU STIIL','SINU IDEE','SINU POOD'][kind],8.4,.59,0,5.02,.34,{color:kind===3?brand.yellow:'#efe8d5'});
    for(const x of[-3.38,3.38]){
      mesh(scene,new T.PlaneGeometry(3.0,4.15),glass,x,2.2,.12);
      box(scene,3.05,.13,.5,x,.11,.08,green);
      const shine=mesh(scene,new T.PlaneGeometry(.035,3.65),new T.MeshBasicMaterial({color:'#f4fff5',transparent:true,opacity:.22,depthWrite:false}),x+.65,2.35,.14);shine.rotation.z=-.3;
    }
    const doors=[];
    for(const side of[-1,1]){
      const pivot=new T.Group();pivot.position.set(side*1.68,.04,.18);scene.add(pivot);doors.push({pivot,side});
      const cx=-side*.81;
      for(const x of[0,-side*1.62])box(pivot,.065,4.27,.14,x,2.135,0,brass);
      for(const y of[.06,4.21])box(pivot,1.64,.075,.14,cx,y,0,brass);
      mesh(pivot,new T.PlaneGeometry(1.54,4.1),glass,cx,2.13,.02);
      cylinder(pivot,.033,.033,.64,-side*1.4,1.95,.16,brass);
    }
    const props=new T.Group();scene.add(props);
    // Plinths and merchandise occupy different depths; their shadows stay physical.
    if(kind===0){
      for(const [x,z,h]of[[-3.0,-2.4,.75],[2.9,-4.0,1.2],[-1.8,-6.2,.9]]){
        cylinder(props,.76,.85,h,x,h/2,z,green);cylinder(props,.80,.80,.08,x,h+.04,z,cream);
        vase(props,x-.16,h+.08,z,.95,'#d7c6a6');vase(props,x+.38,h+.08,z+.12,.48,'#678e74');
      }
      for(const y of[1.2,2.4,3.6]){box(props,5,.12,.65,0,y,-7.9,walnut);for(let i=0;i<4;i++)vase(props,-1.65+i*1.1,y+.06,-7.8,.52+(i%2)*.14,i%2?'#e1d1b3':'#738a67');}
    }else if(kind===1){
      for(const z of[-3,-6.7]){
        for(const x of[-3.6,-.7])cylinder(props,.035,.035,3,x,1.5,z,brass);
        box(props,3.0,.07,.07,-2.15,3,z,brass);
        for(let i=0;i<3;i++)outfit(props,-3.1+i*.92,z,['#c1ad8e','#697d62','#ac795e'][i]);
      }
      box(props,2.8,.9,1.7,2.5,.45,-3.2,green);box(props,2.9,.12,1.8,2.5,.96,-3.2,cream);
      for(let i=0;i<3;i++)box(props,.68,.12,.72,1.65+i*.8,1.1,-3.2,material(['#c6bda8','#667f69','#ac795e'][i]));
    }else if(kind===2){
      box(props,6,.035,4.6,0,.015,-4.5,material('#ab8265'));
      chair(props,-2,-3.7,.28);chair(props,1.8,-5.1,-.38);
      cylinder(props,1.03,1.03,.12,.2,.75,-3.8,cream);cylinder(props,.16,.28,.71,.2,.36,-3.8,walnut);
      vase(props,.2,.82,-3.8,.62,'#72957b');lamp(props,3.2,-4.7);lamp(props,-3.3,-6.8);
      sign(props,'SINU\nIDEE',3.7,2.4,.7,3.1,-8.17,{width:768,height:512});
    }else{
      // An inviting empty shop: the viewer can imagine their own business here.
      sign(props,'SINU\nPOOD',5.5,3.2,0,2.9,-8.15,{color:brand.yellow,width:1024,height:640});
      box(props,3.5,.8,1.7,0,.4,-5.7,green);box(props,3.65,.1,1.82,0,.85,-5.7,cream);
      plant(props,-3.4,-5.7,2.0);plant(props,3.5,-3.6,1.6);
    }
    plant(props,-3.9,-1.7,1.25);plant(props,4,-6.9,1.4);
    const shutters=[];
    for(const side of[-1,1]){const g=new T.Group();scene.add(g);box(g,5.45,6.1,.3,0,2.9,.62,green);box(g,.05,5.7,.35,-side*2.58,2.9,.65,brass);shutters.push({g,side});}
    const buffer=document.createElement('canvas');buffer.width=640;buffer.height=368;
    return{scene,camera,doors,props,shutters,buffer};
  }
  const rooms=[0,1,2,3].map(sceneFor);
  return{render(t){
    for(let i=0;i<rooms.length;i++){
      const r=rooms[i],open=ease((t-.35-i*.17)/2.3),furnish=ease((t-2.6-i*.12)/2.4),door=ease((t-6-i*.15)/2.3),travel=ease((t-3.5)/9);
      for(const{g,side}of r.shutters)g.position.x=side*(2.70+open*6.4);
      r.props.position.z=-(1-furnish)*3.2;r.props.position.y=-(1-furnish)*.6;
      for(const{pivot,side}of r.doors)pivot.rotation.y=side*door*1.42;
      const sway=Math.sin((t/24)*Math.PI*1.2+i*.7)*.78;
      r.camera.position.set(sway,3.15-travel*.38,8.0-travel*1.8);r.camera.lookAt(-sway*.20,2.62,-3.6);
      renderer.render(r.scene,r.camera);r.buffer.getContext('2d').drawImage(renderer.domElement,0,0);
    }
    return rooms.map(r=>r.buffer);
  }};
}
