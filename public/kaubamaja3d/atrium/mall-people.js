import * as T from '../vendor/three.module.min.js';
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js';
import {gaitPhase,gaitMotion,actorFootPose} from './mall-gait.js';
import {visualPosition,visibleDevice} from './mall-leisure.js';
import {workPose} from './mall-work.js';
import {caretakerPose} from './mall-caretaker.js';
import {browsingGaze} from './mall-browsing.js';
import {staffPose} from './mall-staff.js';
export function createPeople(scene,max=256){
  const material=new T.MeshLambertMaterial({color:'#ffffff'});
  const geometry={ball:new T.SphereGeometry(1,12,8),limb:new T.CapsuleGeometry(.16,.3,3,8),box:new RoundedBoxGeometry(1,1,1,2,.15),smile:new T.TorusGeometry(.058,.012,4,9,Math.PI),cup:new T.CylinderGeometry(1,.93,1,12),cupHandle:new T.TorusGeometry(1,.23,6,12)};
  const counts={ball:22,limb:12,box:30,smile:1,cup:2,cupHandle:1},meshes={};
  for(const key of Object.keys(geometry)){const m=new T.InstancedMesh(geometry[key],material,max*counts[key]);m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;m.count=0;scene.add(m);meshes[key]=m;}
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;const ctx=shadowCanvas.getContext('2d');const gradient=ctx.createRadialGradient(32,32,1,32,32,30);gradient.addColorStop(0,'rgba(24,32,35,.29)');gradient.addColorStop(1,'rgba(24,32,35,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  const shadow=new T.InstancedMesh(new T.PlaneGeometry(1.7,1.7),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}),max);shadow.frustumCulled=false;scene.add(shadow);
  const root=new T.Object3D(),part=new T.Object3D(),matrix=new T.Matrix4(),colors=new Map();
  const colorFor=value=>{if(!colors.has(value))colors.set(value,new T.Color(value));return colors.get(value);};
  const coats=['#d16f4a','#617f95','#b69a48','#9880ac','#588b7a','#b97888','#465e79','#a78962'];
  const skins=['#e8b88c','#bd8358','#875435','#d4a074','#efc5a6'];
  function draw(actors,time){
    Object.values(meshes).forEach(m=>m.count=0);shadow.count=actors.length;
    function piece(key,x,y,z,sx,sy,sz,c,rx=0,rz=0){part.position.set(x,y,z);part.scale.set(sx,sy,sz);part.rotation.set(rx,0,rz);part.updateMatrix();matrix.multiplyMatrices(root.matrix,part.matrix);const m=meshes[key],i=m.count++;m.setMatrixAt(i,matrix);m.setColorAt(i,colorFor(c));}
    actors.forEach((a,index)=>{
      const gait=gaitPhase(a),walk=gaitMotion(a),swing=Math.cos(gait)*.45*walk,working=a.phase==='working',bob=Math.sin(gait)**2*.022*walk;
      const floor=a.floorHeight??(a.inside?.148:a.z>10.6?.01:.065),sit=a.sit||0,device=visibleDevice(a,time),held=device?.amount||0,work=workPose(a,time),cleaning=caretakerPose(a,time);
      const position=visualPosition(a),drop=Math.max(0,floor-.1075*a.scale+.72*a.scale-(a.seat?.height??.52)-.12)*sit,staff=staffPose(a,time);
      root.position.set(position.x,floor-.1075*a.scale+bob-drop,position.z);root.rotation.set(0,a.angle,0);root.scale.setScalar(a.scale);root.updateMatrix();
      const coat=a.caretaker?'#506b58':a.builder?'#e1aa32':a.staff==='barista'?'#ddd1b8':a.staff?'#647c77':coats[a.seed%coats.length],skin=skins[a.seed%skins.length],hair=a.seed%4===0?'#ab783f':a.seed%4===1?'#554232':'#2f3030';
      const breath=Math.sin(time*1.6+a.seed)*.008,gaze=browsingGaze(a,time);
      const mix=(x,y,n)=>x+(y-x)*n;
      const link=(x,y,z,xx,yy,zz,width,c)=>{const length=Math.hypot(xx-x,yy-y,zz-z);piece('limb',(x+xx)/2,(y+yy)/2,(z+zz)/2,width,length/.62,width,c,Math.atan2(zz-z,yy-y),-Math.asin((xx-x)/length));};
      const head=(key,x,y,z,sx,sy,sz,c,rx=0,rz=0)=>{const pitch=held*.34+(work?.amount||0)*.23+(cleaning?.amount||0)*.28+(gaze?.pitch||0)+(staff?.pitch||0),yaw=gaze?.yaw??(!a.moving&&!device&&!working&&!cleaning?Math.sin(time*.6+a.seed)*.16:0),dy=y-1.42;const yy=dy*Math.cos(pitch)-z*Math.sin(pitch),zz=dy*Math.sin(pitch)+z*Math.cos(pitch);piece(key,x*Math.cos(yaw)+zz*Math.sin(yaw),1.42+yy,zz*Math.cos(yaw)-x*Math.sin(yaw),sx,sy,sz,c,rx+pitch,rz);};
      piece('limb',0,1.04+breath,0,1.48,1.2,1.12,coat);
      head('ball',0,1.58+breath,.015,.29,.31,.27,skin);
      head('ball',0,1.77+breath,-.035,.295,.15,.265,hair);
      head('ball',-.2,1.71+breath,.11,.11,.17,.1,hair);
      if(a.seed%3===0)head('ball',.23,1.75,-.12,.13,.15,.14,hair);
      for(const side of [-1,1]){
        const foot=actorFootPose(a,side),lift=foot.lift-bob/a.scale;
        const armSwing=-swing*side;
        const handZ=Math.sin(armSwing)*-.34;
        const leg=a.caretaker?'#334640':a.seed%2?'#475965':'#78614a',fz=mix(foot.z,.47,sit),fy=.2+lift+drop/a.scale;
        const kneeY=mix(.48+lift*.5,.68,sit),kneeZ=mix(foot.z*.45,.45,sit);
        link(side*.13,.76,0,side*.13,kneeY,kneeZ,.68,leg);
        link(side*.13,kneeY,kneeZ,side*.13,fy+.08,fz,.65,leg);
        piece('box',side*.13,fy,fz+.06,.215,.16,.34,a.caretaker?'#32433e':'#eee8d7',foot.roll*(1-sit));
        piece('box',side*.13,fy-.07,fz+.07,.22,.045,.35,a.caretaker?'#22352e':'#d0c8b7',foot.roll*(1-sit));
        if(cleaning){
          const hand=side===1?cleaning.right:cleaning.left;
          link(side*.29,1.22,0,side*.35,1.02,hand.z*.4,.59,coat);
          link(side*.35,1.02,hand.z*.4,hand.x,hand.y,hand.z,.52,coat);
          piece('ball',hand.x,hand.y,hand.z,.085,.085,.085,'#32443c');
        }else if(staff){
          const hand=side===1?staff.right:staff.left;
          link(side*.29,1.22,0,side*.33,1.02,.16,.59,coat);link(side*.33,1.02,.16,hand.x,hand.y,hand.z,.52,coat);
          piece('ball',hand.x,hand.y,hand.z,.075,.075,.075,skin);
        }else if(work){
          const hand=side===1?work.right:work.left,elbow={x:side*.35,y:1.04,z:hand.z*.4};
          link(side*.29,1.22,0,elbow.x,elbow.y,elbow.z,.59,coat);link(elbow.x,elbow.y,elbow.z,hand.x,hand.y,hand.z,.52,coat);
          piece('ball',hand.x,hand.y,hand.z,.075,.075,.075,skin);
        }else if((a.transport==='up'||a.transport==='down')&&side===1){
          // A steady stance and one hand on the moving handrail during the ride.
          const hx=.79/a.scale,hy=(1.34+.1075*a.scale)/a.scale;
          link(.29,1.22,0,.43,1.13,.06,.6,coat);link(.43,1.13,.06,hx,hy,.1,.52,coat);
          piece('ball',hx,hy,.1,.075,.07,.075,skin);
        }else if(held>.01){
          const laptop=device.kind==='laptop',tap=(Math.sin(time*5+side*2+a.seed)>.45?.025:0)*held;
          const hx=mix(side*.31,side*(laptop?.19:device.kind==='tablet'?.22:.11),held),hy=mix(.78,laptop?.91:1.04,held),hz=mix(handZ,laptop?.43:.43,held);
          link(side*.29,1.22,0,side*.31,.94,.13*held,.59,coat);link(side*.31,.94,.13*held,hx,hy+tap,hz,.52,coat);
          piece('ball',hx,hy+tap,hz,.075,.075,.075,skin);
        }else if(side===1&&gaze?.think>.01){
          const amount=gaze.think,hx=mix(.31,.13,amount),hy=mix(.78,1.43,amount),hz=mix(handZ,.34,amount),ex=mix(.3,.38,amount),ey=mix(1,1.02,amount),ez=.16*amount;
          link(.29,1.22,0,ex,ey,ez,.59,coat);link(ex,ey,ez,hx,hy,hz,.52,coat);
          piece('ball',hx,hy,hz,.075,.09,.075,skin);
        }else{
          piece('limb',side*.29,1.04,Math.sin(armSwing)*-.15,.6,.85,.6,coat,armSwing,-side*.1);
          piece('ball',side*.31,.78,handZ,.075,.09,.075,skin);
        }
        head('ball',side*.275,1.57,.01,.055,.08,.05,skin);
        head('ball',side*.105,1.6,.247,.057,.066,.028,'#fff6e8');
        head('ball',side*.105,1.6,.272,.027,.039,.018,'#252b2b');
        head('box',side*.105,1.69,.251,.09,.022,.02,hair,0,side*.1);
        piece('box',side*.115,.96,.135,.1,.1,.028,a.builder?'#bc8b2f':coat);
      }
      head('ball',0,1.535,.29,.056,.055,.054,skin);
      head('smile',0,1.455,.264,1,1,1,'#945d49',0,Math.PI);
      piece('box',0,1.1,.177,.025,.38,.028,a.builder?'#fff5b4':'#e5dbc9');
      if(a.staff==='barista'){piece('box',0,.91,.18,.4,.52,.045,'#31584c');for(const side of[-1,1])piece('box',side*.17,1.23,.17,.055,.25,.03,'#31584c');}
      if(staff){
        piece('box',-.17,1.19,.19,.15,.075,.025,'#e3cf9b');
        if(staff.tray){
          piece('box',0,1.065,.51,.64,.035,.43,'#927654');
          for(const x of[-.16,.16]){piece('ball',x,1.12,.52,.09,.075,.09,'#f1e4c9');piece('box',x,1.21,.52,.12,.17,.12,'#e9dcc0');piece('box',x,1.3,.52,.09,.008,.09,'#71543b');}
        }else if(staff.clipboard){
          piece('box',-.03,1.035,.365,.36,.33,.045,'#9b7952',-.16);piece('box',-.03,1.045,.395,.29,.26,.008,'#e5dbc6',-.16);
        }
        if(staff.cup){
          const c=staff.cup,tilt=c.tilt||0;
          piece('cup',c.x,c.y,c.z,.09,.16,.09,'#f4f2e9',tilt);
          piece('cup',c.x,c.y+Math.cos(tilt)*.082,c.z+Math.sin(tilt)*.082,.074,.005,.074,c.fill>0?'#62452e':'#ac9e84',tilt);
          piece('cupHandle',c.x+.105,c.y,c.z,.045,.055,.045,'#f4f2e9',tilt);
        }
      }else if(cleaning){
        head('ball',0,1.86,-.025,.32,.17,.285,'#374f46');
        head('ball',0,2.01,-.025,.06,.06,.06,'#374f46');
        piece('box',0,1.35,.025,.43,.12,.33,'#b8a47a');
        piece('box',0,1.11,.18,.39,.055,.025,'#d5b66b');
        piece('box',0,.87,.15,.4,.045,.03,'#d5b66b');
        const b=cleaning.bottom,t=cleaning.top;
        link(b.x,b.y,b.z,t.x,t.y,t.z,.12,'#aa8554');
        piece('box',b.x,b.y,b.z,.76,.1,.19,'#59684f');
        for(let i=0;i<7;i++)piece('box',b.x+(i-3)*.1,b.y-.07,b.z,.085,.085,.17,'#b4ad83');
        if(cleaning.amount>.1){
          for(let i=0;i<3;i++){
            const phase=((time-(a.sweepStarted||0))*.6+i/3)%1,r=Math.sin(phase*Math.PI)*.035*cleaning.amount;
            piece('ball',b.x+(i-1)*.24+cleaning.sweep*.12,.13+phase*.06,b.z+.13+phase*.22,r,r*.5,r,'#dce8f2');
          }
        }
      }else if(a.builder){
        head('ball',0,1.87,-.015,.34,.17,.3,'#e5b542');head('box',0,1.8,.07,.68,.065,.56,'#e5b542');
        piece('box',0,1.12,.169,.18,.06,.028,'#fff7c0');
        for(const side of[-1,1])piece('box',side*.14,1.12,.133,.1,.06,.06,'#fff7c0');
        piece('box',0,.82,0,.43,.075,.32,'#73543a');
        for(const side of[-1,1])piece('box',side*.16,.79,.13,.15,.19,.09,'#94704b');
        if(work&&work.amount>.04){
          const h=work.right,amount=work.amount;
          if(work.task==='measure'){
            piece('box',h.x,h.y,h.z,.13*amount,.12*amount,.1*amount,'#d4ab37');
            const l=work.left,width=h.x-l.x;
            piece('box',(l.x+h.x)/2,h.y,h.z,width,.016,.045,'#e9d18c');
            for(let k=1;k<7;k++)piece('box',l.x+width*k/7,h.y+.009,h.z,.008,.004,.035,'#5e5542');
          }else if(work.task==='hammer'){
            const angle=work.rotation,tool=(y,w,height,d,c)=>piece('box',h.x,h.y+y*Math.cos(angle),h.z+y*Math.sin(angle),w*amount,height*amount,d*amount,c,angle);
            tool(.08,.045,.29,.05,'#88603c');tool(.24,.24,.085,.1,'#667575');
          }else{
            piece('box',h.x,h.y-.015,h.z,.067*amount,.15*amount,.067*amount,'#5a8290',0,work.rotation);
            piece('box',h.x,h.y-.15,h.z,.018*amount,.16*amount,.018*amount,'#b4bdb1');
          }
        }else if(!working){
          // Holstered against the belt, never hanging in front of the body.
          piece('box',.25,.71,.02,.04,.27,.045,'#88603c');piece('box',.25,.84,.02,.18,.075,.08,'#667575');
        }
      }else if(a.seed%4===0){head('ball',0,1.89,-.015,.32,.13,.285,'#708b81');head('box',0,1.81,.22,.42,.045,.26,'#708b81');}
      else if(a.seed%4===1){head('ball',0,1.88,-.03,.3,.12,.27,'#c7a355');head('ball',0,2.01,-.03,.055,.06,.055,'#c7a355');}
      if(!a.builder&&!a.caretaker&&!a.staff&&a.seed%3===1){piece('box',0,1.08,-.24,.32,.43,.16,'#a8694c');for(const side of[-1,1])piece('box',side*.15,1.16,.155,.04,.35,.04,'#8e5c46');}
      if(device){
        const amount=device.amount,screen='#708f91',shell='#273637';
        if(device.kind==='laptop'){
          piece('box',0,.86,.46,.68,.035,.47,'#8e9996');
          for(let row=0;row<4;row++)piece('box',0,.883,.37+row*.055,.51,.008,.027,shell);
          piece('box',0,.883,.29,.2,.008,.08,'#a5b0aa');
          const lid=amount*Math.PI/2,cy=.885+Math.sin(lid)*.2,cz=.69-Math.cos(lid)*.2,rx=Math.PI/2-lid;
          piece('box',0,cy,cz,.69,.4,.025,shell,rx);
          piece('box',0,cy+.003,cz-.017,.61,.32,.008,screen,rx);
          piece('box',-.12,cy+.06,cz-.025,.24,.14,.006,'#bdcec0',rx);
          for(let row=0;row<3;row++)piece('box',.16,cy+.08-row*.05,cz-.025,.16,.018,.006,'#d7dbc5',rx);
        }else{
          const tablet=device.kind==='tablet',width=tablet?.46:.19,height=tablet?.34:.32,y=.78+.32*amount,z=.3+.17*amount;
          piece('box',0,y,z,width,height,.035,shell,.35);
          piece('box',0,y+.011,z-.029,width-.035,height-.05,.008,screen,.35);
          piece('box',0,y-.05,z-.053,width*.65,.06,.008,'#c4d2bc',.35);
        }
      }
      part.position.set(position.x+Math.sin(a.angle)*.44*a.scale*sit,floor+.008,position.z+Math.cos(a.angle)*.44*a.scale*sit);part.rotation.set(-Math.PI/2,0,0);part.scale.setScalar(1);part.updateMatrix();shadow.setMatrixAt(index,part.matrix);
    });
    // Upload only the people in this camera, not the reserved capacity for
    // 256 visitors. Close-ups usually need only a few of those instances.
    for(const m of[shadow,...Object.values(meshes)]){
      if(!m.count)continue;
      m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceMatrix.needsUpdate=true;
      if(m.instanceColor){m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,m.count*3);m.instanceColor.needsUpdate=true;}
    }
  }
  return{draw,dispose(){for(const m of Object.values(meshes)){scene.remove(m);m.geometry.dispose();}scene.remove(shadow);shadow.geometry.dispose();shadow.material.map.dispose();shadow.material.dispose();material.dispose();}};
}
