import * as T from '../vendor/three.module.min.js';

// Branches, ornaments and wreaths join the cached architecture. Tree lights
// use one small animated point mesh over that background, without rebaking it.
export function createHoliday({add,box,cyl}){
  const profile=[[0,0],[.01,.8],[.1,1],[.3,.88],[.58,.62],[.82,.34],[1,0]];
  const fir=new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y-.5)),40),bead=new T.SphereGeometry(1,12,8),bulb=new T.SphereGeometry(1,6,4),cube=new T.BoxGeometry(1,1,1),ring=new T.TorusGeometry(1,.18,6,24);
  const vertices=fir.getAttribute('position');
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i),a=Math.atan2(x,z),scale=.96+.04*Math.cos(a*10);
    vertices.setXYZ(i,x*scale,vertices.getY(i),z*scale);
  }
  fir.computeVertexNormals();
  const shape=new T.Shape();
  for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.44:1,x=Math.cos(a)*r,y=Math.sin(a)*r;i?shape.lineTo(x,y):shape.moveTo(x,y);}shape.closePath();
  const star=new T.ExtrudeGeometry(shape,{depth:.12,bevelEnabled:true,bevelSize:.025,bevelThickness:.02,bevelSegments:1,steps:1});
  const red='#8d2934',gold='#c8a05b',green='#244c37',light='#ffe4ab';
  function bow(x,y,z,s=1,facing=1){
    for(const side of[-1,1]){
      add(bead,red,x+side*.13*s,y,z,.19*s,.11*s,.055*s,0,0,side*.3);
      add(cube,red,x+side*.075*s,y-.2*s,z,.09*s,.31*s,.035*s,0,0,side*.2);
    }add(bead,gold,x,y,z+.035*s*facing,.065*s,.07*s,.045*s);
  }
  function garland(x,y,z,width,facing=1){
    const count=Math.ceil(width/.18);
    for(let i=0;i<=count;i++){
      const t=i/count,px=x+(t-.5)*width,py=y-Math.sin(t*Math.PI)*.2;
      add(bead,i%3?green:'#386345',px,py,z,.15,.13,.12,0,0,Math.sin(i)*.45);
      if(i%3===0)add(bulb,light,px,py-.035,z+.11*facing,.037,.037,.037);
      if(i%11===5)add(bead,i%2?gold:red,px,py-.17,z+.03*facing,.09,.1,.09);
    }
    bow(x-width*.43,y-.03,z+.12*facing,.8,facing);bow(x+width*.43,y-.03,z+.12*facing,.8,facing);
  }
  function wreath(x,y,z,r=.43,facing=1){
    add(ring,green,x,y,z,r,r,r);
    for(let i=0;i<14;i++){const a=i*Math.PI*2/14;add(bead,i%3?green:'#386345',x+Math.cos(a)*r,y+Math.sin(a)*r,z,.11,.13,.1,0,0,a);
      if(i%2===0)add(bulb,light,x+Math.cos(a)*r,y+Math.sin(a)*r,z+.095*facing,.037,.037,.037);
    }bow(x,y-r*.87,z+.13*facing,1,facing);
  }
  function gift(x,z,w,h,d,color,angle){
    const part=(lx,y,lz,ww,hh,dd,c)=>box(x+Math.cos(angle)*lx+Math.sin(angle)*lz,y,z-Math.sin(angle)*lx+Math.cos(angle)*lz,ww,hh,dd,c,angle),base=.9;
    part(0,base+h/2,0,w,h,d,color);part(0,base+h+.01,0,w+.035,.08,d+.035,color);
    part(0,base+h+.055,0,.085,.025,d+.04,gold);part(0,base+h+.055,0,w+.04,.026,.085,gold);
    for(const side of[-1,1]){
      part(0,base+h/2,side*(d/2+.006),.085,h,.016,gold);
      part(side*(w/2+.006),base+h/2,0,.016,h,.085,gold);
      add(bead,gold,x+Math.cos(angle)*side*.11,base+h+.12,z-Math.sin(angle)*side*.11,.14,.065,.08,0,angle);
    }
  }
  function tree(x,z){
    cyl(x,1.35,z,.18,1.2,'walnut');
    const tiers=[{y:1.95,h:1.9,r:1.48},{y:2.7,h:1.9,r:1.3},{y:3.45,h:1.85,r:1.11},{y:4.15,h:1.75,r:.91},
      {y:4.85,h:1.65,r:.72},{y:5.51,h:1.5,r:.54},{y:6.1,h:1.3,r:.36},{y:6.64,h:1.05,r:.19}];
    function radiusAt(tier,y){
      const t=(y-tier.y+tier.h/2)/tier.h;if(t<0||t>1)return 0;
      for(let i=1;i<profile.length;i++)if(t<=profile[i][0]){
        const [a,ra]=profile[i-1],[b,rb]=profile[i];return tier.r*(ra+(rb-ra)*(t-a)/(b-a));
      }
      return 0;
    }
    for(const [j,t] of tiers.entries()){
      add(fir,['#224936','#2b543c','#315d43'][j%3],x,t.y,z,t.r,t.h,t.r,0,j*.37);
      const count=j<3?10:j<6?8:5;
      for(let i=0;i<count;i++){
        const a=i*Math.PI*2/count+j*.71,y=t.y-t.h/2+(.18+i%3*.1)*t.h,r=radiusAt(t,y)+.055;
        const px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r,size=(.08+i%3*.018)*(j<6?1:.7);
        add(bead,[gold,'#e6ce9a',red,gold,red][(i+j)%5],px,y,pz,size,size*1.12,size);
        cyl(px,y+size*1.12,pz,.025,.04,gold);
      }
    }
    const lights=[],wire=[];
    for(let i=0;i<336;i++){
      const t=i/335,y=1.24+t*5.68,a=t*Math.PI*11.6;
      const r=Math.max(...tiers.map(p=>radiusAt(p,y)))+.055;
      const point=new T.Vector3(x+Math.sin(a)*r,y,z+Math.cos(a)*r);wire.push(point);
      if(i%2===0)lights.push({x:point.x,y:point.y,z:point.z,phase:t*Math.PI*3});
    }
    const cord=new T.TubeGeometry(new T.CatmullRomCurve3(wire),336,.009,4,false);
    add(cord,'#6f7953',0,0,0);cord.dispose();
    cyl(x,7.12,z,.027,.42,gold);
    add(star,gold,x,7.43,z,.46,.46,.4,0,.4);
    add(star,light,x,7.43,z+.055,.38,.38,.1,0,.4);
    gift(x-1.75,z+.26,.72,.52,.62,red,.2);
    gift(x-1.13,z+.9,.52,.4,.48,'#e1c68e',-.12);
    gift(x+1.7,z+.2,.74,.64,.62,'#315544',-.25);
    gift(x+.95,z+.94,.61,.35,.47,red,.12);
    return lights;
  }
  return{tree,garland,wreath,dispose(){for(const geometry of[fir,bead,bulb,cube,ring,star])geometry.dispose();}};
}

export function createHolidayGlow(stage,lights){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(lights.flatMap(p=>[p.x,p.y,p.z]),3));
  geometry.setAttribute('phase',new T.Float32BufferAttribute(lights.map(p=>p.phase),1));
  const uniforms={time:{value:0},viewportHeight:{value:1}};
  const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`attribute float phase;uniform float time;uniform float viewportHeight;varying float glow;
      void main(){
        vec4 viewPosition=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*viewPosition;
        glow=.72+.28*(.5+.5*sin(time*.55+phase));
        gl_PointSize=clamp(.17*viewportHeight*projectionMatrix[1][1]/gl_Position.w,2.0,48.0);
      }`,
    fragmentShader:`varying float glow;
      void main(){
        float radius=length(gl_PointCoord-.5)*2.0;if(radius>1.0)discard;
        float core=1.0-smoothstep(.08,.27,radius);
        float halo=exp(-radius*radius*4.5)*(1.0-smoothstep(.8,1.0,radius));
        vec3 color=mix(vec3(1.0,.65,.25),vec3(1.0,.94,.77),core);
        gl_FragColor=vec4(color,glow*(core*.86+halo*.32));
      }`
  });
  const points=new T.Points(geometry,material),size=new T.Vector2();points.renderOrder=2;stage.life.add(points);
  function update(time){uniforms.time.value=time;stage.renderer.getDrawingBufferSize(size);uniforms.viewportHeight.value=size.y;}
  update(0);
  return{update,dispose(){stage.life.remove(points);geometry.dispose();material.dispose();},get state(){return{bulbs:lights.length,time:uniforms.time.value,period:Math.PI*2/.55};}};
}
