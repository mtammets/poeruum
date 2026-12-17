/* global document */
import * as T from '/kaubamaja3d/vendor/three.module.min.js';
import {RoundedBoxGeometry} from '/kaubamaja3d/vendor/RoundedBoxGeometry.js';
import {RoomEnvironment} from '/kaubamaja3d/vendor/RoomEnvironment.js';

// Production artwork is rendered once. The live mall loads only the resulting
// still atlases; none of these models, lights or shadow maps runs on the Pi.
export function createShowScenes(){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
 renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;
 const generator=new T.PMREMGenerator(renderer),environment=generator.fromScene(new RoomEnvironment(),.06).texture;
 const mat=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.6,envMapIntensity:.22,...options});
 const brass=mat('#ae8854',{metalness:.8,roughness:.25}),cream=mat('#f2e7d2'),oak=mat('#805735'),green=mat('#183b2c');
 function add(parent,geo,material,x=0,y=0,z=0,outline=false){const m=new T.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;m.userData.outline=outline;parent.add(m);return m;}
 function box(p,w,h,d,x,y,z,m,round=0,outline=false){return add(p,round?new RoundedBoxGeometry(w,h,d,4,Math.min(round,w/2,h/2,d/2)):new T.BoxGeometry(w,h,d),m,x,y,z,outline);}
 const cyl=(p,rt,rb,h,x,y,z,m)=>add(p,new T.CylinderGeometry(rt,rb,h,48),m,x,y,z);
 function stone(color){
  const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,512,512);
  let seed=341;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<14000;i++){ctx.fillStyle=i%2?'rgba(75,58,43,.035)':'rgba(255,255,255,.07)';ctx.fillRect(rnd()*512,rnd()*512,1+rnd()*3,.5+rnd()*2);}
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(2,2);return mat('#ffffff',{map:texture,roughness:.84});
 }
 // Dark architectural shells give the lit merchandise room to read on glass.
 // These are authored materials and lights, not a dimming filter on pale art.
 const basalt=stone('#303b34'),clay=stone('#453027'),floor=stone('#18241e');
 function arch(p,x,z,w,h,m,depth=.18){
  const s=new T.Shape(),r=w/2;s.moveTo(-r,0);s.lineTo(r,0);s.lineTo(r,h-r);s.absarc(0,h-r,r,0,Math.PI,false);s.lineTo(-r,0);
  return add(p,new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.045,bevelThickness:.045,bevelSegments:3,steps:1,curveSegments:48}),m,x,.05,z,true);
 }
 function vase(p,x,y,z,s,color,form=0){
  const profiles=[[[.21,0],[.4,.08],[.57,.38],[.52,.76],[.24,1.05],[.2,1.35]],[[.36,0],[.42,.08],[.31,.45],[.49,.72],[.4,1.12],[.22,1.32]],[[.22,0],[.25,.05],[.27,.85],[.38,1.05],[.34,1.15]]];
  return add(p,new T.LatheGeometry(profiles[form%3].map(([r,h])=>new T.Vector2(r*s,h*s)),64),mat(color,{roughness:.27,metalness:.05}),x,y,z);
 }
 function pendant(p,x,z,y=4.8){
  cyl(p,.014,.014,6-y,x,(6+y)/2,z,brass);cyl(p,.33,.72,.4,x,y,z,mat('#254e40',{metalness:.3}));
  cyl(p,.61,.61,.018,x,y-.205,z,mat('#fff2d6',{emissive:'#ffe4b2',emissiveIntensity:.7}));
 }
 function displayLight(p,x,y,z,tx,ty,tz,power,shadow=false){
  const light=new T.SpotLight('#ffe3b4',power,15,.9,.85,2);light.position.set(x,y,z);light.target.position.set(tx,ty,tz);
  light.castShadow=shadow;if(shadow){light.shadow.mapSize.set(1024,1024);light.shadow.normalBias=.025;light.shadow.bias=-.00015;}
  p.add(light,light.target);
 }
 function ceramic(p,x){
  arch(p,x,-6.9,5.9,5.5,clay);arch(p,x,-6.68,4.7,4.7,mat('#213d2e'));
  for(const [dx,z,h,scale,color,form]of[[-1.9,-2.4,.9,1.25,'#82a28a',1],[.5,-3.3,1.25,1.4,'#ead7ad',0],[2.25,-4.5,.65,1.0,'#c27b50',2]]){
   cyl(p,.85,.85,h,x+dx,h/2,z,basalt);vase(p,x+dx,h,z,scale,color,form);
  }
  for(const y of[1.7,3.25]){box(p,4.1,.14,.6,x,y,-6.30,oak,.04,true);for(let i=0;i<3;i++)vase(p,x-1.3+i*1.3,y+.08,-6.35,.67,['#a66546','#f1dfb8','#3d6556'][i],i);}
  pendant(p,x-2,-2.5);pendant(p,x+2,-4.8,5.15);
 }
 function dress(p,x,z,color,long){
  const profile=[[.22,0],[.36,.06],[.30,.36],[.23,.7],[.39,1.0],[.41,1.25],[.24,1.46],[.13,1.54]];
  const mesh=add(p,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48),mat(color,{roughness:.95}),x,1.1,z);
  if(long){const geo=new T.CylinderGeometry(.24,.63,1.1,48,8,true),a=geo.attributes.position;for(let i=0;i<a.count;i++){const angle=Math.atan2(a.getZ(i),a.getX(i)),r=1+.025*Math.sin(angle*12);a.setXYZ(i,a.getX(i)*r,a.getY(i),a.getZ(i)*r);}geo.computeVertexNormals();add(p,geo,mat(color),x,.95,z);}
  cyl(p,.025,.025,.65,x,2.95,z,brass);return mesh;
 }
 function fashion(p,x){
  arch(p,x,-6.9,6.8,5.8,mat('#40322a'));arch(p,x,-6.65,5.6,5.0,mat('#172c25'));
  for(const dx of[-2.65,2.65])cyl(p,.035,.035,3.4,x+dx,1.7,-3.6,brass);
  box(p,5.3,.07,.07,x,3.4,-3.6,brass,.02,true);
  for(let i=0;i<5;i++)dress(p,x-2+i,-3.6,['#3d5148','#b86d59','#e1d0ad','#6c413f','#e9dfc8'][i],i%2===0);
  box(p,3.6,.65,1.5,x,.325,-1.1,basalt,.22,true);
  for(let i=0;i<3;i++)box(p,.7,.14,.65,x-.95+i*.95,.72,-1.1,mat(['#364c43','#9b5b4b','#d3c09d'][i]),.07);
  box(p,.18,4.8,1.1,x-3.4,2.4,-4.9,brass,.035,true);box(p,.2,4.5,1.0,x-3.38,2.4,-4.9,mat('#9eaba5',{metalness:.92,roughness:.1}));pendant(p,x,-2,5.2);
 }
 function living(p,x){
  arch(p,x,-6.8,7.2,5.8,green);arch(p,x,-6.55,5.85,4.85,mat('#14271f'));
  for(let i=0;i<15;i++)box(p,.11,5.9,.12,x-4+i*.15,3,-6.4,oak,.02);
  box(p,5.2,.7,1.7,x,.65,-4.0,mat('#b97e51'),.3,true);box(p,5.15,1.25,.45,x,1.25,-4.65,mat('#c68f5b'),.22,true);
  for(const dx of[-2.4,2.4])box(p,.55,.95,1.9,x+dx,1.0,-4,mat('#b97e51'),.23);
  for(const dx of[-1.65,0,1.65])box(p,1.52,.18,1.45,x+dx,1.05,-3.85,mat('#d7a671'),.09);
  const rug=box(p,7,.035,4.8,x,.02,-3.2,mat('#3c362d'),.01);rug.castShadow=false;
  cyl(p,1.3,1.3,.13,x-.4,.82,-1.7,oak);cyl(p,.55,.7,.75,x-.4,.375,-1.7,basalt);vase(p,x-.4,.89,-1.7,.58,'#88a48b',2);
  cyl(p,.035,.035,2.8,x+3.1,1.4,-3,brass);cyl(p,.48,.8,.82,x+3.1,3.0,-3,cream);
  add(p,new T.TorusGeometry(1.05,.08,16,96),brass,x,3.45,-6.3);add(p,new T.CircleGeometry(.96,64),mat('#5d6b58',{metalness:.65,roughness:.24}),x,3.45,-6.25);
 }
 function renderRoom(aspect,kind,pixelWidth,pixelHeight){
  const w=Math.max(.35,aspect*6.3),scene=new T.Scene();scene.background=new T.Color('#1a352b');scene.environment=environment;
  scene.add(new T.HemisphereLight('#fff5df','#1d2821',.32));
  const sun=new T.DirectionalLight('#fff0d4',.85);sun.position.set(-5,9,7);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-w/2-3,right:w/2+3,top:10,bottom:-4,near:1,far:45});sun.shadow.normalBias=.018;sun.shadow.bias=-.0002;scene.add(sun);
  const fill=new T.DirectionalLight('#d5e6e0',.28);fill.position.set(6,4,8);scene.add(fill);
  const wall=mat(kind===1?'#29251f':kind===2?'#1a2c23':'#142a22');
  box(scene,w+1,.3,9,0,-.17,-3.8,floor);box(scene,w+1,.35,9,0,6.3,-3.8,wall,0,true);
  box(scene,w+1,6.4,.3,0,3.15,-7.2,wall,0,true);
  for(const x of[-w/2-.15,w/2+.15])box(scene,.3,6.4,9,x,3.15,-3.8,wall,0,true);
  const bays=aspect<1.3||kind===3?0:Math.max(1,Math.round(w/12)),span=w/Math.max(1,bays);
  for(let i=0;i<bays;i++){
   const x=(i+.5)*span-w/2;
   const group=new T.Group();group.position.x=x;group.scale.x=Math.min(1.3,span/9.2);scene.add(group);
   const variation=(kind+i)%3;
   (variation===0?ceramic:variation===1?fashion:living)(group,0);
   displayLight(group,-1.5,5.8,-.4,0,1.1,-3.6,100,true);
   displayLight(group,2,5.8,-4.5,0,2.7,-6.8,60);
   if(i>0)box(scene,.20,6.25,.65,x-span/2,3.125,-.15,wall,.04,true);
  }
  if(kind===3){
   const opening=Math.min(w*.82,18);arch(scene,0,-6.8,Math.min(opening,11.5),5.95,mat('#2a4535'));
   box(scene,opening,4.7,.12,0,2.4,-6.5,mat('#172820'),.15,true);
   for(const x of[-w*.38,w*.38]){box(scene,.22,6.1,3.1,x,3.05,-1.7,green,.04,true);box(scene,.12,5.7,.12,x,2.95,-.10,brass,.02);}
   box(scene,Math.min(w*.7,15),.13,1.8,0,.03,-5.7,basalt,.05,true);
   for(let x=-w/2+2;x<w/2;x+=4)box(scene,.024,.01,7.0,x,.004,-3.5,mat('#4b5140'));
   for(const z of[-2,-4,-6])box(scene,w,.01,.024,0,.004,z,mat('#4b5140'));
   displayLight(scene,0,5.8,-1,0,2.5,-6.6,80);
  }else if(!bays){for(let x=-w/2+.24;x<w/2;x+=.42)box(scene,.08,6.1,.11,x,3.05,-6.9,oak,.02);}
  // The frame is architectural, full height, without a separate signboard.
  box(scene,w,.14,.3,0,6.05,.0,brass,.02,true);
  for(const x of[-w/2+.07,w/2-.07])box(scene,.14,6.2,.4,x,3.1,.0,green,.02,true);
  const camera=new T.PerspectiveCamera(2*Math.atan(3.15/12)*180/Math.PI,aspect,.1,80);camera.position.set(0,3.15,12);camera.lookAt(0,3.15,0);camera.updateMatrixWorld();
  renderer.setSize(Math.max(2,pixelWidth*2),pixelHeight*2,false);renderer.render(scene,camera);
  const color=document.createElement('canvas');color.width=pixelWidth;color.height=pixelHeight;color.getContext('2d').drawImage(renderer.domElement,0,0,pixelWidth,pixelHeight);
  const depthMaterial=new T.ShaderMaterial({vertexShader:'varying float distanceToEye;void main(){vec4 p=modelViewMatrix*vec4(position,1.);distanceToEye=-p.z;gl_Position=projectionMatrix*p;}',fragmentShader:'varying float distanceToEye;void main(){float d=clamp((distanceToEye-11.)/10.,0.,1.);gl_FragColor=vec4(d,0.,0.,1.);}'});
  scene.overrideMaterial=depthMaterial;renderer.render(scene,camera);
  const detail=document.createElement('canvas');detail.width=pixelWidth;detail.height=pixelHeight;const d=detail.getContext('2d');d.drawImage(renderer.domElement,0,0,pixelWidth,pixelHeight);
  const paths=[],v=new T.Vector3();scene.updateMatrixWorld(true);
  scene.traverse(o=>{if(!o.isMesh||!o.userData.outline)return;const edges=new T.EdgesGeometry(o.geometry,38),a=edges.attributes.position;for(let i=0;i<a.count;i+=2){const pair=[];for(let j=0;j<2;j++){v.fromBufferAttribute(a,i+j).applyMatrix4(o.matrixWorld).project(camera);pair.push([(v.x+1)*pixelWidth/2,(1-v.y)*pixelHeight/2]);}paths.push(pair);}edges.dispose();});
  const total=paths.reduce((sum,[a,b])=>sum+Math.hypot(b[0]-a[0],b[1]-a[1]),0);let progress=0;
  d.lineWidth=Math.max(1.8,pixelHeight*.0065);d.lineJoin=d.lineCap='round';
  for(const[a,b]of paths){const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<.1)continue;const g=d.createLinearGradient(...a,...b);g.addColorStop(0,`rgb(100,255,${Math.round(255*progress/total)})`);progress+=length;g.addColorStop(1,`rgb(100,255,${Math.round(255*progress/total)})`);d.strokeStyle=g;d.beginPath();d.moveTo(...a);d.lineTo(...b);d.stroke();}
  scene.traverse(o=>{if(o.isMesh)o.geometry.dispose();});depthMaterial.dispose();return{color,detail};
 }
 return{renderRoom,dispose(){environment.dispose();generator.dispose();renderer.dispose();}};
}
