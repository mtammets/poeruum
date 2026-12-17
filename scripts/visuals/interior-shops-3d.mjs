/* global document */
import * as T from '/kaubamaja3d/vendor/three.module.min.js';
import {streetFrame} from './interior-story-layout.mjs';

// Offline art only. No added shop geometry, lights or shadows run in the mall.
export function createInteriorShops3D({brand}){
  const W=960,H=552,renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
  renderer.setSize(W,H);renderer.setPixelRatio(1);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
  const material=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.72,...extra});
  const brass=material('#ac9264',{metalness:.35,roughness:.45}),cream=material('#efe1c9'),oak=material('#986e45');
  const glass=new T.MeshPhysicalMaterial({color:'#d6e5dc',transparent:true,opacity:.035,roughness:.24,depthWrite:false,side:T.DoubleSide});
  function mesh(parent,geometry,mat,x=0,y=0,z=0){const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);m.castShadow=!mat.transparent;m.receiveShadow=true;parent.add(m);return m;}
  const box=(p,w,h,d,x,y,z,m)=>mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z);
  const cylinder=(p,rt,rb,h,x,y,z,m)=>mesh(p,new T.CylinderGeometry(rt,rb,h,32),m,x,y,z);
  const palettes=[
    {name:'KERAAMIKA',frame:'#33594b',wall:'#dfb08e',back:'#be8062',floor:'#d2b798',accent:'#355f80'},
    {name:'MOOD',frame:'#643d45',wall:'#ead8c7',back:'#b49086',floor:'#b18b67',accent:'#ad5a49'},
    {name:'KODU',frame:'#8c6844',wall:'#d7d9c2',back:'#6e8976',floor:'#bdab8d',accent:'#bb774c'},
    {name:'SINU POOD',frame:brand.green,wall:'#e8e4d3',back:'#b9c9b2',floor:'#d7c8ac',accent:'#57816a'},
  ];
  function sign(parent,words,w,h,x,y,z,color){
    // Texture and sign have the same aspect ratio, with no text compression.
    const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=Math.round(1536*h/w);
    const c=canvas.getContext('2d');let size=canvas.height*.90;
    c.font=`700 ${size}px Archivo`;size*=Math.min(1,canvas.width*.88/c.measureText(words).width);c.font=`700 ${size}px Archivo`;
    const m=c.measureText(words);c.textAlign='center';c.textBaseline='alphabetic';c.fillStyle=color;
    c.fillText(words,canvas.width/2,(canvas.height+m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return mesh(parent,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}),x,y,z);
  }
  function plant(parent,x,z,size=1){
    cylinder(parent,.28*size,.23*size,.55*size,x,.275*size,z,material('#b99872'));
    const leafMat=material('#3d7050');
    for(let i=0;i<7;i++){
      const a=i*2.4,leaf=mesh(parent,new T.SphereGeometry(1,16,12),leafMat,x+Math.cos(a)*size*.20,(.70+i*.09)*size,z+Math.sin(a)*size*.15);
      leaf.scale.set(size*.17,size*.40,size*.085);leaf.rotation.z=Math.sin(a)*.5;leaf.rotation.y=a;
    }
  }
  function vase(parent,x,y,z,size,color,round=false){
    const profile=round?[[.25,0],[.5,.15],[.55,.5],[.4,.85],[.22,1],[.22,1.08]]:[[.28,0],[.36,.1],[.38,.50],[.29,.82],[.18,.96],[.18,1.12]];
    mesh(parent,new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r*size,h*size)),40),material(color,{roughness:.32}),x,y,z);
  }
  function chair(parent,x,z,turn,color){
    const g=new T.Group();g.position.set(x,0,z);g.rotation.y=turn;parent.add(g);
    for(const a of[-.48,.48])for(const b of[-.4,.4])cylinder(g,.05,.06,.65,a,.325,b,oak);
    box(g,1.3,.24,1.2,0,.72,0,material(color));const back=box(g,1.3,1.05,.24,0,1.32,-.5,material(color));back.rotation.x=-.14;
    for(const x of[-.68,.68])box(g,.14,.16,1.2,x,1.12,0,oak);
  }
  function outfit(parent,x,z,color,long=false){
    const shape=new T.Shape(),bottom=long?-1.1:-.75;
    shape.moveTo(-.12,.56);shape.lineTo(-.4,.4);shape.lineTo(-.57,.0);shape.lineTo(-.34,-.1);shape.lineTo(-.23,.20);shape.lineTo(-.36,bottom);shape.lineTo(.36,bottom);shape.lineTo(.23,.20);shape.lineTo(.34,-.1);shape.lineTo(.57,0);shape.lineTo(.4,.4);shape.lineTo(.12,.56);shape.closePath();
    mesh(parent,new T.ExtrudeGeometry(shape,{depth:.13,bevelEnabled:true,bevelSize:.04,bevelThickness:.04,bevelSegments:3,steps:1}),material(color),x,2.4,z);
    cylinder(parent,.022,.022,.5,x,3.15,z+.04,brass);
  }
  function arch(parent,x,y,z,w,h,mat){
    const shape=new T.Shape(),r=w/2;shape.moveTo(-r,0);shape.lineTo(r,0);shape.lineTo(r,h-r);shape.absarc(0,h-r,r,0,Math.PI,false);shape.lineTo(-r,0);
    return mesh(parent,new T.ShapeGeometry(shape,48),mat,x,y,z);
  }
  function sceneFor(kind){
    const p=palettes[kind],frame=material(p.frame),wall=material(p.wall),floor=material(p.floor,{roughness:.78});
    const scene=new T.Scene();scene.background=new T.Color('#06130e');scene.add(new T.HemisphereLight('#f5eee0','#494b40',1.8));
    const key=new T.DirectionalLight('#fff0d4',2.4);key.position.set(-5,9,10);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.autoUpdate=false;key.shadow.needsUpdate=true;key.shadow.camera.left=-8;key.shadow.camera.right=8;key.shadow.camera.top=9;key.shadow.camera.bottom=-5;key.shadow.normalBias=.025;key.shadow.bias=-.0002;scene.add(key);
    const fill=new T.DirectionalLight('#e7ede5',.7);fill.position.set(6,5,4);scene.add(fill);
    const warm=new T.PointLight('#ffe3b5',16,15,2);warm.position.set(0,4.7,-3.3);scene.add(warm);
    const camera=new T.PerspectiveCamera(43,W/H,.1,80);
    box(scene,11,.16,10,0,-.1,-3.8,floor);
    box(scene,10.2,5.7,.3,0,2.85,-7.3,material(p.back));
    box(scene,.24,5.7,7.4,-5.05,2.85,-3.65,wall);box(scene,.24,5.7,7.4,5.05,2.85,-3.65,wall);
    box(scene,10.3,.18,7.4,0,5.66,-3.65,wall);
    // Broad, fixed seams replace the small high-contrast checkerboard floor.
    const seam=material(new T.Color(p.floor).multiplyScalar(.90));
    for(const z of[-1.5,-4,-6.5])box(scene,10,.012,.025,0,.001,z,seam);
    if(kind===1||kind===2)for(const x of[-3.4,-1.7,0,1.7,3.4])box(scene,.022,.012,7.2,x,.005,-3.5,seam);
    box(scene,10.5,.95,.5,0,5.08,0,frame);box(scene,10.5,.055,.55,0,4.60,.025,brass);
    for(const x of[-5.08,5.08])box(scene,.24,4.6,.5,x,2.3,.04,frame);
    sign(scene,p.name,9.3,.81,0,5.08,.27,kind===3?brand.yellow:'#f3eddf');
    box(scene,10.5,.14,.64,0,.02,.1,frame);
    const doorX=kind===1?-3.8:3.8,join=kind===1?-2.65:2.65;
    box(scene,.12,4.6,.3,join,2.3,.1,frame);
    const paneX=kind===1?1.18:-1.18;
    mesh(scene,new T.PlaneGeometry(7.55,4.3),glass,paneX,2.27,.14);
    const pivot=new T.Group();pivot.position.set(doorX-1.10,.08,.2);scene.add(pivot);
    for(const x of[0,2.2])box(pivot,.08,4.3,.13,x,2.15,0,frame);
    for(const y of[.02,4.28])box(pivot,2.2,.08,.13,1.1,y,0,frame);
    mesh(pivot,new T.PlaneGeometry(2.12,4.2),glass,1.1,2.15,.015);cylinder(pivot,.045,.045,.62,1.97,1.95,.13,brass);
    pivot.traverse(obj=>{if(obj.isMesh)obj.castShadow=false;});
    const props=new T.Group();scene.add(props);
    if(kind===0){
      arch(props,-1.35,.2,-7.10,5.0,4.9,material('#efd5b5'));
      for(const [x,z,h,size,color]of[[-2.8,-1.7,1.1,1.30,p.accent],[-.2,-2.5,.65,1.05,'#c67a54'],[2,-4.8,1.45,.8,'#ebd1a1']]){
        cylinder(props,.85,.85,h,x,h/2,z,material('#d4ad85'));cylinder(props,.88,.88,.10,x,h+.05,z,cream);vase(props,x,h+.10,z,size,color,true);
      }
      for(const y of[1.7,3.1]){box(props,4,.12,.65,-1.35,y,-6.8,oak);vase(props,-2.35,y+.06,-6.75,.72,'#3f6b83');vase(props,-.35,y+.06,-6.75,.85,'#d9b27b');}
    }else if(kind===1){
      arch(props,1.4,.3,-7.1,3.8,4.9,material('#f0e2d3'));
      for(const x of[-1.5,3.5])cylinder(props,.055,.055,3.6,x,1.8,-3.1,brass);
      box(props,5.05,.09,.09,1,3.6,-3.1,brass);
      for(let i=0;i<4;i++)outfit(props,-.9+i*1.15,-3.1,['#bd6e53','#d5ba95','#3f5b50','#74464d'][i],i%2===0);
      box(props,4.3,.75,1.5,1.1,.375,-1.2,material('#a47760'));box(props,4.4,.12,1.6,1.1,.81,-1.2,cream);
      for(let i=0;i<3;i++)box(props,.85,.20,.8,-.25+i*1.35,1.0,-1.2,material(['#eee0ca','#b35e45','#405f51'][i]));
    }else if(kind===2){
      box(props,6.6,.03,4.5,-.4,.015,-3.7,material('#b68a65'));
      chair(props,-2.35,-2.2,.18,'#c67b4c');chair(props,.25,-4.4,-.25,'#e1cf9f');
      cylinder(props,1.0,1.0,.13,-.3,.82,-2.1,oak);cylinder(props,.35,.45,.75,-.3,.375,-2.1,oak);vase(props,-.3,.90,-2.1,.60,'#4c7467');
      cylinder(props,.045,.045,2.5,2.5,1.25,-3.7,brass);cylinder(props,.6,.85,.8,2.5,2.85,-3.7,cream);
      box(props,3.8,2.6,.12,-1.3,3.4,-7.1,material('#cbb58a'));mesh(props,new T.CircleGeometry(.80,48),material('#af6a45'),-1.4,3.5,-7.02);
    }else{
      arch(props,0,.15,-7.10,5.7,5.1,material('#d4deca'));
      box(props,3.5,.95,1.5,-.7,.475,-4.8,frame);box(props,3.65,.12,1.65,-.7,1.01,-4.8,cream);
      plant(props,-3.2,-3.3,1.9);plant(props,2.6,-5.8,1.8);
    }
    if(kind!==3)plant(props,kind===1?-3.7:4,-5.6,1.6);
    // Stable architectural paths line up with the completed 3D façade.
    const outlines=[],loop=points=>{for(let i=1;i<points.length;i++)outlines.push([points[i-1],points[i]]);};
    const rect=(x0,y0,x1,y1,z)=>loop([[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],[x0,y0,z]]);
    rect(-5.2,.02,5.2,5.55,.28);rect(-5.05,4.6,5.05,5.55,.3);rect(-4.9,.12,4.9,4.5,.2);
    loop([[join,.12,.25],[join,4.5,.25]]);rect(doorX-1.1,.12,doorX+1.1,4.4,.26);
    rect(-4.9,.10,4.9,5.5,-7.1);
    for(const x of[-4.9,4.9])for(const y of[.1,4.5])loop([[x,y,.2],[x,y,-7.1]]);
    props.updateMatrixWorld(true);
    props.traverse(obj=>{
      const p=obj.geometry?.parameters;if(obj.geometry?.type!=='BoxGeometry'||p.width<1.2||p.height<.3)return;
      const edges=new T.EdgesGeometry(obj.geometry),a=edges.attributes.position;
      for(let i=0;i<a.count;i+=2)outlines.push([new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(obj.matrixWorld).toArray(),new T.Vector3().fromBufferAttribute(a,i+1).applyMatrix4(obj.matrixWorld).toArray()]);edges.dispose();
    });
    const buffer=document.createElement('canvas');buffer.width=W;buffer.height=H;
    return{scene,camera,pivot,buffer,outlines};
  }
  const rooms=[0,1,2,3].map(sceneFor),project=new T.Vector3();
  return{render(t){
    const f=streetFrame(t);
    for(const r of rooms){
      r.pivot.rotation.y=f.door*.72;
      r.camera.position.set(.13*f.camera,2.82,8.65-f.camera*.16);r.camera.lookAt(0,2.78,-3.5);r.camera.updateMatrixWorld();
      const c=r.buffer.getContext('2d');c.fillStyle='#06130e';c.fillRect(0,0,W,H);
      if(f.material>0){renderer.render(r.scene,r.camera);c.globalAlpha=f.material;c.drawImage(renderer.domElement,0,0);c.globalAlpha=1;}
      if(f.material<1){
        const segments=r.outlines.map(pair=>pair.map(p=>{project.set(...p).project(r.camera);return[(project.x+1)*W/2,(1-project.y)*H/2];}));
        let remaining=segments.reduce((n,[a,b])=>n+Math.hypot(b[0]-a[0],b[1]-a[1]),0)*f.sketch;
        c.save();c.globalAlpha=1-f.material;c.strokeStyle='#d8c8a9';c.lineWidth=2.8;c.lineCap='round';c.lineJoin='round';c.beginPath();
        for(const[a,b]of segments){const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(remaining<=0)break;const progress=Math.min(1,remaining/Math.max(.001,length));c.moveTo(...a);c.lineTo(a[0]+(b[0]-a[0])*progress,a[1]+(b[1]-a[1])*progress);remaining-=length;}
        c.stroke();c.restore();
      }
    }
    return rooms.map(r=>r.buffer);
  }};
}
