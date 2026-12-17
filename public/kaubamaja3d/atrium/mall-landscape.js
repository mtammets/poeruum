import {distanceToParkPath} from './mall-park-layout.js';
import * as T from '../vendor/three.module.min.js';
import {eveningMaterial} from './mall-exterior.js';
import {makeNordicLandscape} from './mall-landscape-layout.js';

const tau=Math.PI*2;
function batch(){
  const positions=[],colors=[];
  return{positions,colors,triangle(a,b,c,color){for(const p of[a,b,c]){positions.push(...p);colors.push(color.r,color.g,color.b);}}};
}
function addMesh(root,name,data,material){
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(data.colors,3));geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);mesh.name=name;Object.assign(mesh.userData,{kind:'landscape',ownedMaterial:true});root.add(mesh);return mesh;
}
function fir(data,tree,foliage,snow,trunk=true){
  const {x,z,height:h,seed}=tree,segments=8,tiers=trunk?4:3,rotation=seed*tau;
  if(trunk){
    const color=new T.Color('#655b52'),r=h*.012;
    for(let i=0;i<segments;i++){
      const a=i*tau/segments,b=(i+1)*tau/segments,p=[x+Math.cos(a)*r,-.15,z+Math.sin(a)*r],q=[x+Math.cos(b)*r,-.15,z+Math.sin(b)*r];
      const u=[p[0],h*.8,p[2]],v=[q[0],h*.8,q[2]];data.triangle(p,u,q,color);data.triangle(q,u,v,color);
    }
  }
  for(let tier=0;tier<tiers;tier++){
    const f=tier/(tiers-1),base=h*(.12+f*.67),height=h*(.40-f*.19),radius=h*(.20-f*.15),top=[x,base+height,z];
    const rim=i=>{const a=rotation+i*tau/segments,r=radius*(.91+.09*Math.sin(i*2.3+tier+seed*21));return[x+Math.cos(a)*r,base,z+Math.sin(a)*r];};
    const cap=(p,i)=>{const t=.47+.04*Math.sin(i*2.3+tier+seed*21);return[p[0]+(x-p[0])*t,p[1]+height*t,p[2]+(z-p[2])*t];};
    for(let i=0;i<segments;i++){
      const a=rim(i),b=rim((i+1)%segments),shade=.86+.14*Math.cos(rotation+(i+.5)*tau/segments+1.1);
      data.triangle(a,top,b,foliage.clone().multiplyScalar(shade));
      data.triangle(cap(a,i),[x,top[1]+.025,z],cap(b,(i+1)%segments),snow.clone().multiplyScalar(shade));
    }
  }
}
function skyTexture(){
  const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1024;
  const c=canvas.getContext('2d'),g=c.createLinearGradient(0,0,0,1024);
  // The actual dusk sky stays luminous above the glass while the LED ceiling
  // rests. A near-black zenith made each advertising pause look like a blackout.
  for(const [stop,color] of[[0,'#3b415b'],[.30,'#494b66'],[.40,'#59506c'],[.455,'#51435d'],[.49,'#775163'],[.53,'#54475b'],[.65,'#25344a'],[1,'#0e1929']])g.addColorStop(stop,color);
  c.fillStyle=g;c.fillRect(0,0,2048,1024);
  // Both layers have a fixed world direction and are baked once; neither is
  // driven by the display clock, the camera, or the advertisement's opacity.
  const sunX=2048*(.5+Math.atan2(-.28,-.96)/tau),sunY=472;
  for(const wrap of[-2048,0,2048]){
    c.save();c.translate(sunX+wrap,355);c.scale(3.8,1);
    const glow=c.createRadialGradient(0,0,0,0,0,235);
    glow.addColorStop(0,'rgba(169,111,147,.24)');glow.addColorStop(.55,'rgba(142,104,144,.12)');glow.addColorStop(1,'rgba(122,76,115,0)');
    c.fillStyle=glow;c.fillRect(-235,-235,470,470);c.restore();
  }
  // Wrap the western glow across the panorama seam without a vertical edge.
  for(const wrap of[-2048,0,2048]){
    c.save();c.translate(sunX+wrap,sunY);c.scale(3.8,1);
    const glow=c.createRadialGradient(0,0,0,0,0,78);
    glow.addColorStop(0,'rgba(204,126,153,.85)');glow.addColorStop(.32,'rgba(179,103,139,.60)');glow.addColorStop(1,'rgba(122,76,115,0)');
    c.fillStyle=glow;c.fillRect(-78,-78,156,156);c.restore();
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.mapping=T.EquirectangularReflectionMapping;
  texture.name='Nordic winter sky';return texture;
}

export function buildNordicLandscape(stage,layout){
  const config=makeNordicLandscape(layout),root=stage.staticRoot,{center}=config,sky=skyTexture();
  stage.architecture.background=sky;
  const ground=batch(),radius=config.mountains.at(-1).radius*1.16,near=new T.Color('#42546a'),far=new T.Color('#444d63');
  for(let i=0;i<160;i++){
    const a=i*tau/160,b=(i+1)*tau/160,p=[center.x+Math.cos(a)*radius,-.18,center.z+Math.sin(a)*radius],q=[center.x+Math.cos(b)*radius,-.18,center.z+Math.sin(b)*radius];
    ground.triangle([center.x,-.18,center.z],p,q,near.clone().lerp(far,.15+.12*Math.sin(a+1)));
  }
  addMesh(root,'Nordic snow landscape',ground,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  // A continuous snow surface takes the place of the rectangular raised site.
  // Low drifts flatten well before every walkway, wall and entry threshold.
  const terrain=batch(),reach=Math.max(config.site.x1-config.site.x0,config.site.z1-config.site.z0)/2+58;
  const warmSnow=new T.Color('#91a6b8'),paths=layout.exterior?.park?.paths||[],segments=128,rings=30;
  const rectDistance=(r,x,z)=>Math.hypot(Math.max(r.x0-x,0,x-r.x1),Math.max(r.z0-z,0,z-r.z1));
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const vertex=(ring,i)=>{
    const a=i*tau/segments,r=reach*ring/rings,x=center.x+Math.cos(a)*r,z=center.z+Math.sin(a)*r;
    let clearance=Math.min(...config.footprint.map(b=>rectDistance(b,x,z)),...config.paving.map(b=>rectDistance(b,x,z)));
    for(const path of paths)clearance=Math.min(clearance,distanceToParkPath(path,x,z)-path.width/2);
    const drift=smooth((clearance-2.7)/5)*(.22+.16*Math.sin(x*.17+z*.08)**2),fade=smooth((ring/rings-.42)/.58);
    const y=(-.055+drift)*(1-fade)-.18*fade;
    const edgeColor=near.clone().lerp(far,.15+.12*Math.sin(a+1));
    const color=warmSnow.clone().lerp(edgeColor,smooth((ring/rings-.18)/.82)).multiplyScalar(1-.025*Math.sin(x*.14)*Math.cos(z*.13));
    return{p:[x,y,z],color};
  };
  const rows=Array.from({length:rings+1},(_,r)=>Array.from({length:segments+1},(_,i)=>vertex(r,i)));
  for(let r=0;r<rings;r++)for(let i=0;i<segments;i++){
    const a=rows[r][i],b=rows[r+1][i],c=rows[r+1][i+1],d=rows[r][i+1];
    for(const v of[a,b,c,a,c,d]){terrain.positions.push(...v.p);terrain.colors.push(v.color.r,v.color.g,v.color.b);}
  }
  addMesh(root,'Continuous winter park snow',terrain,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));

  for(const [index,mountain] of config.mountains.entries()){
    const data=batch(),segments=192,base=new T.Color(mountain.color),snow=new T.Color(mountain.snow);
    const section=i=>{
      const a=i*tau/segments,wave=.70+.21*Math.sin(a*3+mountain.seed)+.12*Math.sin(a*7+mountain.seed*2)+.055*Math.cos(a*13-mountain.seed);
      const r=mountain.radius+Math.sin(a*5+mountain.seed)*5,h=mountain.height*wave;
      return{a,points:[[r*.84,-.35],[r*.94,h*.38],[r,h],[r*1.055,h*.57],[r*1.13,-1]].map(([d,y])=>[center.x+Math.cos(a)*d,y,center.z+Math.sin(a)*d])};
    };
    for(let i=0;i<segments;i++){
      const a=section(i),b=section(i+1);
      for(let j=0;j<a.points.length-1;j++){
        const color=base.clone().lerp(snow,j===1?.72:j===2?.90:.12).multiplyScalar(.96+.04*Math.cos(a.a*9+mountain.seed));
        data.triangle(a.points[j],a.points[j+1],b.points[j],color);
        data.triangle(b.points[j],a.points[j+1],b.points[j+1],color.clone().multiplyScalar(.985));
      }
    }
    addMesh(root,'Nordic mountain ridge '+index,data,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  }
  for(let row=1;row>=0;row--){
    const trees=batch(),color=new T.Color(row?'#37425a':'#26364b'),snow=new T.Color(row?'#404a61':'#34465d');
    for(const tree of config.forests.filter(t=>t.row===row))fir(trees,tree,color,snow,false);
    addMesh(root,'Nordic distant forest '+row,trees,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  }
  const trees=batch();for(const tree of config.trees)fir(trees,tree,new T.Color('#304c45'),new T.Color('#64768a'));
  const nearTrees=addMesh(root,'Nordic tall spruces',trees,eveningMaterial(new T.MeshStandardMaterial({vertexColors:true,roughness:.96,envMapIntensity:.12,side:T.DoubleSide})));
  nearTrees.castShadow=false;nearTrees.receiveShadow=true;
  return{config,dispose(){sky.dispose();},get state(){return{trees:config.trees.length,forests:config.forests.length,mountainLayers:config.mountains.length,park:layout.exterior?.park?{trees:layout.exterior.park.trees.length,beds:layout.exterior.park.beds.length,paths:layout.exterior.park.paths.length,lamps:layout.exterior.park.lamps.length,seatingAreas:layout.exterior.park.seatingAreas}:null,ground:'continuous-snow',sky:'nordic-winter',timeOfDay:'dusk',horizon:'rose',tallestTree:Math.max(...config.trees.map(t=>t.height))};}};
}
