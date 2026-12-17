/* global FontFace, document */
import * as T from '/kaubamaja3d/vendor/three.module.min.js';
import {RoomEnvironment} from '/kaubamaja3d/vendor/RoomEnvironment.js';

export const HOLIDAY_GREETING={seconds:24,width:2560,height:604,fps:30,title:'Häid pühi!',subtitle:'Rõõmu igasse hetke.'};
const clamp=n=>Math.max(0,Math.min(1,n)),ease=n=>{n=clamp(n);return n*n*(3-2*n);};
const progress=(t,start,end)=>ease((t-start)/(end-start));

// Rendered offline at the facade's native aspect. The kiosk only decodes the
// finished film; none of this studio lighting or geometry runs on the Pi.
export async function createHolidayGreeting(output){
  const W=output.width,H=output.height,c=output.getContext('2d'),scale=W/2560;
  for(const [name,url,weight] of[
    ['Holiday Bodoni','/fonts/bodoni-moda/BodoniModa-Semibold.ttf','600'],
    ['Holiday Manrope','/kaubamaja3d/fonts/manrope.woff2','500 800']
  ]){const face=new FontFace(name,`url(${url})`,{weight});await face.load();document.fonts.add(face);}

  const canvas=document.createElement('canvas'),renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(W,H,false);renderer.setPixelRatio(1);renderer.setClearColor(0,0);renderer.localClippingEnabled=true;
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-3*W/H,3*W/H,3,-3,.1,80);
  camera.position.set(0,0,22);camera.lookAt(0,0,0);
  const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer),environment=pmrem.fromScene(room,.035);
  scene.environment=environment.texture;scene.environmentIntensity=1.1;room.dispose();pmrem.dispose();
  scene.add(new T.HemisphereLight('#fff0d3','#082b1c',2.2));
  const key=new T.DirectionalLight('#fff2d5',4.2);key.position.set(-8,8,12);scene.add(key);
  const rim=new T.DirectionalLight('#ffd994',3.4);rim.position.set(9,4,-3);scene.add(rim);
  const fill=new T.DirectionalLight('#a5d6bd',1.3);fill.position.set(-12,-2,7);scene.add(fill);
  const gold=new T.MeshPhysicalMaterial({color:'#e4bc70',metalness:.97,roughness:.22,clearcoat:.6,clearcoatRoughness:.18,envMapIntensity:1.55});
  const pearl=new T.MeshPhysicalMaterial({color:'#eee4d0',metalness:.3,roughness:.21,clearcoat:1,envMapIntensity:1.35});
  const green=new T.MeshPhysicalMaterial({color:'#123d2e',metalness:.65,roughness:.24,clearcoat:1,envMapIntensity:1.5});
  const burgundy=new T.MeshPhysicalMaterial({color:'#651b28',metalness:.62,roughness:.23,clearcoat:1,envMapIntensity:1.6});
  const darkGold=new T.MeshStandardMaterial({color:'#a4834a',metalness:.9,roughness:.28});
  const add=(parent,geometry,material,x=0,y=0,z=0)=>{const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;};
  function starGeometry(radius,depth=.13){
    const shape=new T.Shape();
    for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=radius*(i%2?.43:1);shape[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r);}
    shape.closePath();const geometry=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.035,bevelThickness:.045});
    geometry.translate(0,0,-depth/2);return geometry;
  }
  function ribbedSphere(radius,ribs=28){
    const geometry=new T.SphereGeometry(radius,144,72),p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),equator=Math.sqrt(Math.max(0,1-(y/radius)**2));
      const bump=1+.025*Math.cos(a*ribs)*equator**.8;p.setXYZ(i,x*bump,y,z*bump);
    }
    geometry.computeVertexNormals();return geometry;
  }
  function cap(parent,y,radius){
    add(parent,new T.CylinderGeometry(radius*.16,radius*.23,.16,40),darkGold,0,y+.04,0);
    const ring=add(parent,new T.TorusGeometry(radius*.115,.025,12,48),gold,0,y+.23,0);
    return ring;
  }

  const tree=new T.Group();tree.position.x=-8.45;scene.add(tree);
  class TreeSpiral extends T.Curve{
    getPoint(t,target=new T.Vector3()){
      const a=t*Math.PI*8.15-.6,r=1.62*(1-t)+.075;
      return target.set(Math.cos(a)*r,-2.24+t*4.12,Math.sin(a)*r);
    }
  }
  const path=new TreeSpiral(),section=new T.Shape();section.absellipse(0,0,.20,.027,0,Math.PI*2,false,0);
  const revealPlane=new T.Plane(new T.Vector3(0,-1,0),3),ribbonMaterial=gold.clone();ribbonMaterial.clippingPlanes=[revealPlane];
  add(tree,new T.ExtrudeGeometry(section,{steps:560,curveSegments:12,bevelEnabled:false,extrudePath:path}),ribbonMaterial);
  add(tree,new T.CylinderGeometry(.74,.87,.13,96),darkGold,0,-2.45,0);
  add(tree,new T.CylinderGeometry(.71,.74,.065,96),gold,0,-2.36,0);
  const stem=add(tree,new T.CylinderGeometry(.035,.035,.28,20),gold,0,1.96,0);
  const topper=add(tree,starGeometry(.39,.13),gold,0,2.25,0);
  const ornaments=[];
  for(let i=0;i<18;i++){
    const p=(i+.65)/20,point=path.getPoint(p),r=.105+(i%3)*.035;
    const ball=add(tree,new T.SphereGeometry(r,36,24),[green,pearl,gold][i%3],point.x*.82,point.y-.26,point.z*.82);
    const thread=add(tree,new T.CylinderGeometry(.007,.007,.21,6),gold,ball.position.x,ball.position.y+r+.08,ball.position.z);
    ornaments.push({ball,thread,y:point.y});
  }
  const reflection=tree.clone(true);reflection.scale.y=-1;reflection.position.y=-4.92;
  reflection.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.clippingPlanes=null;o.material.transparent=true;o.material.opacity=.13;o.material.depthWrite=false;}});
  scene.add(reflection);

  const pendants=[];
  function pendant(x,y,z,radius,material,ribbed,phase){
    const pivot=new T.Group();pivot.position.set(x,3.8,z);scene.add(pivot);
    const ornament=new T.Group();ornament.position.y=y-3.8;pivot.add(ornament);
    const body=add(ornament,ribbed?ribbedSphere(radius):new T.SphereGeometry(radius,96,64),material);
    cap(ornament,radius,radius);
    const length=3.8-y-radius-.26;
    add(pivot,new T.CylinderGeometry(.011,.011,length,8),gold,0,-length/2,0);
    pendants.push({pivot,body,phase});return ornament;
  }
  pendant(9.45,.15,.4,1.06,gold,true,.4);
  pendant(11.45,1.65,-.6,.8,burgundy,false,1.7);
  pendant(11.2,-1.6,1,.65,green,true,3.5);
  pendant(7.85,1.95,-.5,.32,pearl,false,2.6);
  const hangingStar=new T.Group();hangingStar.position.set(-11.25,1.65,-.3);scene.add(hangingStar);
  add(hangingStar,starGeometry(.47,.1),darkGold);add(hangingStar,new T.CylinderGeometry(.008,.008,2.6,8),gold,0,1.8,0);
  const littleStar=add(scene,starGeometry(.22,.08),gold,8.0,-1.7,1);

  const grain=document.createElement('canvas');grain.width=grain.height=256;const gc=grain.getContext('2d'),pixels=gc.createImageData(256,256);
  let seed=76216;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<pixels.data.length;i+=4){const n=130+random()*100;pixels.data[i]=n;pixels.data[i+1]=n;pixels.data[i+2]=n;pixels.data[i+3]=12;}gc.putImageData(pixels,0,0);
  const grainPattern=c.createPattern(grain,'repeat');
  const motes=Array.from({length:76},(_,i)=>({x:random(),y:random(),r:i<16?7+random()*20:1.3+random()*2.2,speed:.007+random()*.014,phase:random()*Math.PI*2,alpha:i<16?.035+random()*.055:.12+random()*.32}));
  function halo(x,y,r,color,alpha=1){
    c.save();c.globalAlpha*=alpha;const gradient=c.createRadialGradient(x,y,0,x,y,r);gradient.addColorStop(0,color);gradient.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=gradient;c.fillRect(x-r,y-r,r*2,r*2);c.restore();
  }
  function background(t){
    const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#061b15');bg.addColorStop(.45,'#0c2d22');bg.addColorStop(1,'#03110d');c.fillStyle=bg;c.fillRect(0,0,W,H);
    halo(W*.17,H*.38,H*.95,'rgba(74,114,80,.34)');halo(W*.94,H*.35,H*.9,'rgba(121,89,44,.20)');
    halo(W*.55,H*.4,W*.33,'rgba(40,76,51,.12)');
    c.save();c.globalAlpha=.22;c.fillStyle=grainPattern;c.fillRect(0,0,W,H);c.restore();
    const ground=c.createLinearGradient(0,H*.77,0,H);ground.addColorStop(0,'rgba(0,0,0,0)');ground.addColorStop(1,'rgba(2,10,7,.6)');c.fillStyle=ground;c.fillRect(0,0,W,H);
    c.save();c.translate(W*.168,H*.907);c.scale(1,.17);halo(0,0,210*scale,'rgba(0,0,0,.65)');c.restore();
    for(const m of motes){
      const x=((m.x+t*m.speed*.13)%1)*W,y=((m.y-t*m.speed+2)%1)*H;
      const safe=x>W*.30&&x<W*.81&&y>H*.29&&y<H*.74?.15:1;
      const alpha=m.alpha*safe*(.82+.18*Math.sin(t*.55+m.phase));
      if(m.r>6)halo(x,y,m.r*scale,'rgba(249,208,127,.8)',alpha);
      else{c.globalAlpha=alpha;c.fillStyle='#edcf91';c.beginPath();c.arc(x,y,m.r*scale,0,Math.PI*2);c.fill();c.globalAlpha=1;}
    }
  }
  function lightTrail(t){
    // A broad travelling arc gives the panorama a legible sweep without
    // moving or flashing the greeting itself.
    const p=clamp((t-1.2)/5.8),tail=.24;
    if(p<=0||p>=1)return;
    c.save();c.globalCompositeOperation='screen';c.lineCap='round';
    for(let layer=2;layer>=0;layer--){
      c.beginPath();for(let i=0;i<=100;i++){
        const u=Math.max(0,p-tail)+Math.min(p,tail)*i/100,x=(-.08+u*1.16)*W,y=(.85-.12*Math.sin(u*Math.PI)-.58*progress(u,.74,1))*H;
        c[i?'lineTo':'moveTo'](x,y);
      }
      c.strokeStyle=['rgba(255,235,184,.85)','rgba(238,183,75,.22)','rgba(222,164,54,.08)'][layer];c.lineWidth=[2.5,12,30][layer]*scale;c.shadowBlur=[0,12,26][layer]*scale;c.shadowColor='#e1b460';c.stroke();
    }
    const x=(-.08+p*1.16)*W,y=(.85-.12*Math.sin(p*Math.PI)-.58*progress(p,.74,1))*H;halo(x,y,38*scale,'rgba(255,213,128,.75)');c.restore();
  }
  function sparkle(x,y,size,alpha){
    c.save();c.translate(x,y);c.globalAlpha=alpha;c.fillStyle='#fff3d0';
    c.beginPath();c.moveTo(0,-size);c.quadraticCurveTo(size*.1,-size*.1,size,0);c.quadraticCurveTo(size*.1,size*.1,0,size);c.quadraticCurveTo(-size*.1,size*.1,-size,0);c.quadraticCurveTo(-size*.1,-size*.1,0,-size);c.fill();c.restore();
  }
  function tracked(text,x,y,size,spacing,color,alpha){
    c.save();c.font=`650 ${size*scale}px "Holiday Manrope"`;c.fillStyle=color;c.globalAlpha=alpha;c.textBaseline='middle';
    const letters=[...text],width=letters.reduce((sum,ch)=>sum+c.measureText(ch).width,0)+(letters.length-1)*spacing*scale;let at=x-width/2;
    for(const ch of letters){c.fillText(ch,at,y);at+=c.measureText(ch).width+spacing*scale;}c.restore();
  }
  function typography(t){
    const enter=progress(t,2.2,4.3),cx=W*.553;
    tracked('POERUUM SOOVIB',cx,H*.19,27,6.2,'#d7c18f',progress(t,1.8,3.3));
    c.save();c.globalAlpha=enter;c.font=`600 ${260*scale}px "Holiday Bodoni"`;c.textAlign='center';c.textBaseline='alphabetic';
    const title=HOLIDAY_GREETING.title,metrics=c.measureText(title),fit=Math.min(1,W*.50/metrics.width,H*.43/(metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent));
    const baseline=H*.46+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)*fit/2+(1-enter)*24*scale;
    c.translate(cx,baseline);c.scale(fit,fit);
    const goldInk=c.createLinearGradient(0,-200*scale,0,40*scale);goldInk.addColorStop(0,'#fff0cf');goldInk.addColorStop(.5,'#e8c686');goldInk.addColorStop(1,'#fff0c9');
    c.shadowColor='rgba(0,0,0,.35)';c.shadowBlur=18*scale;c.shadowOffsetY=6*scale;c.fillStyle=goldInk;c.fillText(title,0,0);
    c.shadowBlur=0;c.shadowOffsetY=0;c.lineWidth=5.5*scale;c.strokeStyle=goldInk;c.strokeText(title,0,0);c.restore();
    // The building crest overlaps the lower centre of this particular LED.
    // Keep the entire supporting line to its right, without shrinking it.
    c.save();c.globalAlpha=progress(t,3.6,5.2);c.font=`550 ${48*scale}px "Holiday Manrope"`;c.textBaseline='middle';c.textAlign='right';c.fillStyle='#e7e5d6';c.fillText(HOLIDAY_GREETING.subtitle,W*.79,H*.78);c.restore();
    const line=progress(t,4.1,6.8);c.save();c.globalAlpha=.5*line;c.strokeStyle='#c2a062';c.lineWidth=1.4*scale;
    c.beginPath();c.moveTo(W*.60-70*scale,H*.78);c.lineTo(W*.60-(70+75*line)*scale,H*.78);c.stroke();c.restore();
  }
  function frame(t){
    t=Math.max(0,Math.min(24,t));background(t);
    const growth=progress(t,.1,3.7);revealPlane.constant=-2.3+growth*4.75;
    tree.rotation.y=.18+t*.12;tree.position.y=Math.sin(t*.35)*.025;
    reflection.rotation.y=tree.rotation.y;reflection.visible=t>3.7;
    topper.visible=stem.visible=t>2.9;topper.scale.setScalar(progress(t,2.9,3.8));
    topper.rotation.y=-tree.rotation.y+.18+Math.sin(t*.4)*.22;
    for(const o of ornaments)o.ball.visible=o.thread.visible=o.y<revealPlane.constant-.06;
    for(const p of pendants){p.pivot.rotation.z=Math.sin(t*.65+p.phase)*.045;p.pivot.rotation.x=Math.sin(t*.37+p.phase)*.018;p.body.rotation.y=t*.13+p.phase;}
    hangingStar.rotation.y=Math.sin(t*.4)*.4;hangingStar.rotation.z=Math.sin(t*.55)*.04;
    littleStar.rotation.y=Math.sin(t*.4)*.35;littleStar.rotation.z=Math.sin(t*.6)*.15;
    renderer.render(scene,camera);
    c.save();c.globalCompositeOperation='screen';c.globalAlpha=.18;c.filter=`blur(${12*scale}px)`;c.drawImage(canvas,0,0);c.restore();
    c.drawImage(canvas,0,0);lightTrail(t);
    if(growth>0&&growth<1){const tip=path.getPoint(clamp((revealPlane.constant+2.24)/4.12)).applyMatrix4(tree.matrixWorld).project(camera);halo((tip.x*.5+.5)*W,(-tip.y*.5+.5)*H,25*scale,'rgba(255,214,129,.65)');}
    const point=new T.Vector3();topper.getWorldPosition(point);point.project(camera);const sx=(point.x*.5+.5)*W,sy=(-point.y*.5+.5)*H;
    const starLight=progress(t,3.05,4.1);halo(sx,sy,45*scale,'rgba(251,204,108,.36)',starLight);
    sparkle(sx+18*scale,sy-12*scale,10*scale,starLight*(.50+.13*Math.sin(t*.6)));
    typography(t);
    return output;
  }
  frame(8);
  return{frame,renderer,scene,camera,dispose(){scene.traverse(o=>{o.geometry?.dispose();if(o.material){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>m.dispose());}});environment.dispose();renderer.dispose();}};
}
