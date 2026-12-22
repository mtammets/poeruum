import * as T from '../vendor/three.module.min.js';
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js';
import {gaitPhase,gaitMotion,gaitProfile,gaitSwing,actorFootPose} from './mall-gait.js';
import {visualPosition,visibleDevice} from './mall-leisure.js';
import {workPose} from './mall-work.js';
import {caretakerPose,CARETAKER_BROOM} from './mall-caretaker.js';
import {browsingGaze} from './mall-browsing.js';
import {staffPose} from './mall-staff.js';
import {baristaGeometry,BARISTA_COLORS as B} from './mall-barista.js';
import {cafeReadingPose,newspaperGeometry,newspaperMaterial} from './mall-cafe-reading.js';
import {staffUniformGeometry,staffPrintMaterial,STAFF_UNIFORM as U} from './mall-staff-uniform.js';
import {workwearGeometry,WORKWEAR} from './mall-workwear.js';
import {coatGeometry,shoeGeometry,hairGeometry,smileGeometry,formalwearGeometry,createClothing,clothingSection} from './mall-person-shapes.js';
import {visitorAppearance} from './mall-visitor-appearance.js';
import {visitorWardrobeGeometry,VISITOR_MESH_COUNTS,drawVisitorWardrobe} from './mall-visitor-wardrobe.js';
import {createCoffeeCups} from './mall-coffee-cup.js';
import {shoppingPose} from './mall-shopping-motion.js';
import {finishPreparation,finishPreparationAsync} from './mall-preparation.js';
export function createPeople(scene,max=256){return finishPreparation(peopleSteps(scene,max));}
export function createPeopleAsync(scene,max=256){return finishPreparationAsync(peopleSteps(scene,max));}
function* peopleSteps(scene,max){
  const material=new T.MeshLambertMaterial({color:'#ffffff'});
  const ball=new T.SphereGeometry(1,20,14);
  const geometry={};
  for(const factory of[formalwearGeometry,baristaGeometry,staffUniformGeometry,workwearGeometry,visitorWardrobeGeometry]){Object.assign(geometry,factory());yield;}
  Object.assign(geometry,{ball,handle:new T.CylinderGeometry(1,1,1,12),grip:new T.TorusGeometry(.04,.023,12,24).rotateX(Math.PI/2),coat:coatGeometry(),shoe:shoeGeometry(),hair:hairGeometry(),box:new RoundedBoxGeometry(1,1,1,2,.15),smile:smileGeometry(ball),cupHandle:new T.TorusGeometry(1,.23,8,16)});yield;
  const counts={workVest:1,vestReflective:1,jacketYoke:1,jacketPockets:1,jacketDetails:1,jacketReflective:1,workBelt:1,workCap:1,workCapRib:1,hardHat:1,hardHatRidges:1,hardHatLiner:1,workCollar:1,workCuff:2,sleeveReflective:2,bootCuff:2,bootUpper:2,toolPouch:2,pouchRim:2,hammerHandle:1,hammerMetal:1,driverGrip:1,driverShaft:1,tapeHousing:1,broomBristles:1,broomSocket:1,uniformShirt:1,uniformPrint:1,uniformBackPrint:1,uniformNeck:1,uniformHem:1,uniformCuff:2,apron:1,apronPocket:1,apronStraps:1,apronStitch:1,baristaHair:1,rolledCuff:2,saucer:1,coffee:1,latte:1,shirt:1,lapel:1,collar:1,bow:1,ball:24,handle:1,grip:2,coat:1,shoe:4,hair:1,box:30,smile:1,cup:2,cupHandle:1},meshes={};
  Object.assign(counts,VISITOR_MESH_COUNTS);
  Object.assign(geometry,{newspaperLeft:newspaperGeometry(-1),newspaperRight:newspaperGeometry(1),newspaperTurn:newspaperGeometry(1)});
  Object.assign(counts,{newspaperLeft:1,newspaperRight:1,newspaperTurn:1});
  for(const key of Object.keys(geometry)){const m=new T.InstancedMesh(geometry[key],material,max*counts[key]);m.name='People '+key;m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;m.count=0;scene.add(m);meshes[key]=m;yield;}
  let printMaterial,paperMaterial;
  function prepare(){
    // Staff and newspaper readers can enter a later camera for the first time.
    // Create their materials and instance-color shader variants before the
    // renderer compiles the scene, rather than during that visible frame.
    printMaterial??=staffPrintMaterial();paperMaterial??=newspaperMaterial();
    meshes.uniformPrint.material=meshes.uniformBackPrint.material=printMaterial;
    for(const key of['newspaperLeft','newspaperRight','newspaperTurn'])meshes[key].material=paperMaterial;
    const white=new T.Color('#ffffff');
    for(const mesh of Object.values(meshes))if(!mesh.instanceColor)mesh.setColorAt(0,white);
  }
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;const ctx=shadowCanvas.getContext('2d');const gradient=ctx.createRadialGradient(32,32,1,32,32,30);gradient.addColorStop(0,'rgba(24,32,35,.29)');gradient.addColorStop(1,'rgba(24,32,35,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  const shadow=new T.InstancedMesh(new T.PlaneGeometry(1.7,1.7),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}),max);shadow.frustumCulled=false;scene.add(shadow);
  const root=new T.Object3D(),part=new T.Object3D(),matrix=new T.Matrix4(),colors=new Map();
  const broomOrientation=new T.Quaternion(),broomPoint=new T.Vector3();
  const torsoRoot=new T.Matrix4(),torso=new T.Object3D(),hipPivot=new T.Matrix4().makeTranslation(0,-.78,0);
  const gripBasis=new T.Matrix4(),gripRotation=new T.Quaternion(),gripX=new T.Vector3(),gripY=new T.Vector3(),gripZ=new T.Vector3();
  let pieceRoot=root.matrix;
  const colorFor=value=>{if(!colors.has(value))colors.set(value,new T.Color(value));return colors.get(value);};
  const skins=['#e8b88c','#bd8358','#875435','#d4a074','#efc5a6'];
  const clothing=createClothing(scene,max);
  const physicalCups=createCoffeeCups({life:scene},max,'People held coffee'),cupPosition=new T.Vector3();
  function draw(actors,time){
    const heldCups=[];
    Object.values(meshes).forEach(m=>m.count=0);shadow.count=actors.length;clothing.begin();
    function piece(key,x,y,z,sx,sy,sz,c,rx=0,rz=0,ry=0,quaternion=null){part.position.set(x,y,z);part.scale.set(sx,sy,sz);if(quaternion)part.quaternion.copy(quaternion);else part.rotation.set(rx,ry,rz,'YXZ');part.updateMatrix();matrix.multiplyMatrices(pieceRoot,part.matrix);const m=meshes[key],i=m.count++;m.setMatrixAt(i,matrix);m.setColorAt(i,colorFor(c));}
    const bodyPiece=(...args)=>{pieceRoot=torsoRoot;piece(...args);pieceRoot=root.matrix;};
    actors.forEach((a,index)=>{
      const profile=gaitProfile(a),gait=gaitPhase(a),walk=gaitMotion(a),swing=gaitSwing(a),working=a.phase==='working',bob=Math.sin(gait)**2*profile.bob*walk;
      const floor=a.floorHeight??(a.inside?.148:a.z>10.6?.01:.065),sit=a.sit||0,device=visibleDevice(a,time),held=device?.amount||0,work=workPose(a,time),cleaning=caretakerPose(a,time);
      const position=visualPosition(a),drop=Math.max(0,floor-.1075*a.scale+.72*a.scale-(a.seat?.height??.52)-.12)*sit,staff=staffPose(a,time)||cafeReadingPose(a,time),shopping=shoppingPose(a,time);
      root.position.set(position.x,floor-.1075*a.scale+bob-drop,position.z);root.rotation.set(0,a.angle,0);root.scale.setScalar(a.scale);root.updateMatrix();pieceRoot=root.matrix;
      if(cleaning){
        const body=cleaning.body;
        torso.position.set(0,.78+body.y,body.z);torso.rotation.set(body.pitch,0,0);torso.updateMatrix();
        torsoRoot.multiplyMatrices(root.matrix,torso.matrix).multiply(hipPivot);
      }else torsoRoot.copy(root.matrix);
      const look=visitorAppearance(a),suited=a.outfit==='suit',barista=a.staff==='barista',uniform=a.staff==='floor'||a.staff==='gallery',trade=a.caretaker||a.builder,W=a.caretaker?WORKWEAR.caretaker:WORKWEAR.builder;
      if(uniform&&!printMaterial){printMaterial=staffPrintMaterial();meshes.uniformPrint.material=meshes.uniformBackPrint.material=printMaterial;}
      const coat=look?.outer??(suited?'#29374c':trade?W.shirt:barista?B.shirt:uniform?U.shirt:'#647c77'),skin=skins[a.seed%skins.length],hair=look?.hair??(a.seed%4===0?'#ab783f':a.seed%4===1?'#554232':'#2f3030');
      const breath=Math.sin(time*1.6+a.seed)*.008,gaze=browsingGaze(a,time);
      const mix=(x,y,n)=>x+(y-x)*n;
      const link=(x,y,z,xx,yy,zz,width,c)=>{const length=Math.hypot(xx-x,yy-y,zz-z);piece('handle',(x+xx)/2,(y+yy)/2,(z+zz)/2,width,length,width,c,Math.atan2(zz-z,yy-y),-Math.asin((xx-x)/length));};
      const head=(key,x,y,z,sx,sy,sz,c,rx=0,rz=0)=>{const pitch=held*.34+(work?.pitch||0)+(cleaning?.headPitch||0)+(gaze?.pitch||0)+(staff?.pitch||0)+(shopping?.pitch||0),idleYaw=gaze?.yaw??(!a.moving&&!device&&!working&&!cleaning?Math.sin(time*.6+a.seed)*.16:0),yaw=staff?.cup||staff?.paper||a.coffeeAction?.handoff?0:shopping?idleYaw*(1-shopping.amount)+shopping.yaw:idleYaw,dy=y-1.42;const yy=dy*Math.cos(pitch)-z*Math.sin(pitch),zz=dy*Math.sin(pitch)+z*Math.cos(pitch);bodyPiece(key,x*Math.cos(yaw)+zz*Math.sin(yaw),1.42+yy,zz*Math.cos(yaw)-x*Math.sin(yaw),sx,sy,sz,c,rx+pitch,rz,yaw);};
      const leg=look?.trousers??(suited?'#29374c':barista?B.trousers:uniform?U.trousers:trade?W.trousers:a.seed%2?'#475965':'#78614a');
      bodyPiece('ball',0,.78,0,.21,uniform||trade?.09:.115,uniform||trade?.105:.14,leg);
      bodyPiece('ball',0,1.345+breath,0,.105,.12,.1,skin);
      const coatFold=look?.kind==='coat'?1-.18*sit:1;
      bodyPiece(look?.kind==='coat'?'visitorCoat':uniform||a.builder?'uniformShirt':'coat',0,breath+1.34*(1-coatFold),0,1,coatFold,1,coat);
      head('ball',0,1.58+breath,.015,.29,.31,.27,skin);
      head(barista?'baristaHair':look?.hairStyle==='bob'?'visitorHairBob':'hair',0,1.58+breath,.015,1,1,1,hair);
      if(look?.hairStyle==='bun')head('ball',.13,1.77,-.21,.105,.115,.105,hair);
      else if(!look&&!trade&&a.seed%3===0)head('ball',.18,1.78,-.18,.12,.13,.12,hair);
      for(const side of [-1,1]){
        const foot=actorFootPose(a,side),lift=foot.lift-bob/a.scale;
        const armSwing=-swing*side;
        const handZ=Math.sin(armSwing)*-.34;
        const stance=cleaning&&cleaning.amount>0?cleaning.feet[side]:null;
        const fz=stance?.z??mix(foot.z,.47,sit),fy=stance?.y??(.2+lift+drop/a.scale),fx=stance?.x??side*mix(profile.stance,.13,Math.max(sit,a.transport?1:0));
        const kneeY=mix(.48+lift*.55,.68,sit),kneeZ=mix(foot.z*.45+foot.lift*.85,.45,sit);
        const hip=stance?[stance.hip.x,stance.hip.y,stance.hip.z]:[side*.125,.79,0],knee=stance?[stance.knee.x,stance.knee.y,stance.knee.z]:[side*.13,kneeY,kneeZ],ankle=[fx,fy+.045,fz];
        clothing.add(root.matrix,hip,knee,ankle,[.106,.094,.076],colorFor(leg),false,null,.5,trade?colorFor(W.trim):null);
        piece('shoe',fx,fy-(look?.014:.003),fz+.06,look?.22:.23,look?.12:.14,look?.36:.37,look?.shoe??(suited?'#25272c':barista?B.shoe:uniform?U.shoe:trade?W.boot:'#eee8d7'),foot.roll*(1-sit));
        piece('shoe',fx,fy-(look?.079:.071),fz+.06,look?.226:.234,look?.028:.043,look?.366:.375,look?.sole??(suited?'#15181d':barista?B.sole:uniform?U.sole:trade?W.sole:'#d0c8b7'),foot.roll*(1-sit));
        if(trade){
          gripY.set(knee[0]-ankle[0],knee[1]-ankle[1],knee[2]-ankle[2]).normalize();
          gripRotation.setFromUnitVectors(gripX.set(0,1,0),gripY);
          broomPoint.set(...ankle).addScaledVector(gripY,-.045);
          piece('bootUpper',broomPoint.x,broomPoint.y,broomPoint.z,1,1,1,W.boot,0,0,0,gripRotation);
          piece('bootCuff',broomPoint.x,broomPoint.y,broomPoint.z,1,1,1,W.trim,0,0,0,gripRotation);
        }
        let hand,elbow,glove=!!a.builder;
        if(cleaning){
          hand=side===1?cleaning.rightPalm:cleaning.leftPalm;
          elbow=side===1?cleaning.rightElbow:cleaning.leftElbow;glove=true;
        }else if(staff){
          hand=side===1?staff.right:staff.left;elbow=(side===1?staff.rightElbow:staff.leftElbow)||{x:side*.33,y:1.02,z:.16};
        }else if(work){
          hand=side===1?work.right:work.left;elbow=(side===1?work.rightElbow:work.leftElbow)||{x:side*.35,y:1.04,z:hand.z*.4};
        }else if(shopping){
          hand=side===1?shopping.right:shopping.left;elbow=side===1?shopping.rightElbow:shopping.leftElbow;
        }else if((a.transport==='up'||a.transport==='down')&&side===1){
          // A steady stance and one hand on the moving handrail during the ride.
          const hx=.79/a.scale,hy=(1.34+.1075*a.scale)/a.scale;
          hand={x:hx,y:hy,z:.1};elbow={x:.43,y:1.13,z:.06};
        }else if(held>.01){
          const laptop=device.kind==='laptop',tap=(Math.sin(time*5+side*2+a.seed)>.45?.025:0)*held;
          const hx=mix(side*.31,side*(laptop?.19:device.kind==='tablet'?.22:.11),held),hy=mix(.78,laptop?.91:1.04,held),hz=mix(handZ,laptop?.43:.43,held);
          hand={x:hx,y:hy+tap,z:hz};elbow={x:side*.31,y:.94,z:.13*held};
        }else if(side===1&&gaze?.think>.01){
          const amount=gaze.think,hx=mix(.31,.13,amount),hy=mix(.78,1.43,amount),hz=mix(handZ,.34,amount),ex=mix(.3,.38,amount),ey=mix(1,1.02,amount),ez=.16*amount;
          hand={x:hx,y:hy,z:hz};elbow={x:ex,y:ey,z:ez};
        }else{
          hand={x:side*.31,y:.78,z:handZ};elbow={x:side*.31,y:1.035,z:handZ*.48+profile.elbow};
        }
        const wrist={x:hand.x+(elbow.x-hand.x)*.12,y:hand.y+(elbow.y-hand.y)*.12,z:hand.z+(elbow.z-hand.z)*.12};
        const shoulder=cleaning?(side===1?cleaning.rightShoulder:cleaning.leftShoulder):{x:side*.195,y:1.245+breath,z:0};
        const upper=[shoulder.x,shoulder.y,shoulder.z],bend=[elbow.x,elbow.y,elbow.z],lower=[wrist.x,wrist.y,wrist.z];
        clothing.add(root.matrix,upper,bend,lower,[.106,.084,.061],colorFor(coat),true,barista||uniform?colorFor(skin):null,uniform?U.sleeveEnd:.5);
        if(trade){
          clothingSection(upper,bend,lower,.97,broomPoint,gripY);
          gripRotation.setFromUnitVectors(gripX.set(0,1,0),gripY.normalize());
          piece('workCuff',broomPoint.x,broomPoint.y,broomPoint.z,1,1,1,W.trim,0,0,0,gripRotation);
          if(a.caretaker){
            clothingSection(upper,bend,lower,.375,broomPoint,gripY);
            gripRotation.setFromUnitVectors(gripX.set(0,1,0),gripY.normalize());
            piece('sleeveReflective',broomPoint.x,broomPoint.y,broomPoint.z,1,1,1,WORKWEAR.reflective,0,0,0,gripRotation);
          }
        }
        if(uniform){
          clothingSection(upper,bend,lower,U.sleeveEnd,broomPoint,gripY);
          gripRotation.setFromUnitVectors(gripX.set(0,1,0),gripY.normalize());
          piece('uniformCuff',broomPoint.x,broomPoint.y,broomPoint.z,1,1,1,U.rib,0,0,0,gripRotation);
        }
        if(barista){
          gripY.set(wrist.x-shoulder.x,wrist.y-shoulder.y,wrist.z-shoulder.z).normalize();
          gripRotation.setFromUnitVectors(gripX.set(0,1,0),gripY);
          piece('rolledCuff',elbow.x,elbow.y,elbow.z,1,1.25,1,'#dfd5bf',0,0,0,gripRotation);
        }
        const handColor=glove?W.glove:skin,gripping=cleaning&&(side===1||cleaning.grasp>.99);
        if(shopping?.pointingSide===side){
          const direction=shopping.pointDirection,length=.035+.11*shopping.amount;
          piece('ball',hand.x,hand.y-.013,hand.z,.059,.072,.05,handColor);
          link(hand.x,hand.y,hand.z,hand.x+direction.x*length,hand.y+direction.y*length,hand.z+direction.z*length,.019,handColor);
          piece('ball',hand.x-side*.039,hand.y+.015,hand.z+.024,.028,.039,.028,handColor);
        }else if(barista&&staff?.cup){
          const supporting=side===-1&&staff.supportingSaucer;
          piece('ball',hand.x,hand.y,hand.z,.057,supporting?.034:.052,supporting?.074:.047,skin);
          if(supporting)piece('ball',hand.x-.05,hand.y+.018,hand.z+.025,.018,.02,.034,skin);
          else piece('ball',hand.x-side*.035,hand.y+.022,hand.z+.025,.024,.036,.027,skin,0,-side*.3);
        }else if(uniform&&staff?.tablet){
          piece('ball',hand.x,hand.y,hand.z,.053,.043,.049,skin);
          piece('ball',hand.x-side*.043,hand.y+.027,hand.z-.022,.022,.025,.033,skin);
        }else if(gripping){
          const grip=side===1?cleaning.right:cleaning.left,radial=side===1?cleaning.rightRadial:cleaning.leftRadial;
          gripX.set(radial.x,radial.y,radial.z);gripY.set(cleaning.direction.x,cleaning.direction.y,cleaning.direction.z);
          gripZ.crossVectors(gripX,gripY).normalize();gripBasis.makeBasis(gripX,gripY,gripZ);gripRotation.setFromRotationMatrix(gripBasis);
          // A closed mitten wraps around the shaft; palm faces the wrist.
          piece('grip',grip.x,grip.y,grip.z,1,1.8,1,handColor,0,0,0,gripRotation);
          piece('ball',hand.x,hand.y,hand.z,.039,.056,.052,handColor,0,0,0,gripRotation);
          const thumb=side===1?-.044:.044;
          broomPoint.copy(gripX).multiplyScalar(.036).addScaledVector(gripY,thumb).addScaledVector(gripZ,side*.025);
          piece('ball',grip.x+broomPoint.x,grip.y+broomPoint.y,grip.z+broomPoint.z,.031,.045,.028,handColor,0,0,0,gripRotation);
        }else if(a.builder&&work?.amount>.04){
          if(side===1&&work.task!=='measure'){
            const angle=work.task==='hammer'?work.rotation:0;
            gripY.set(0,Math.cos(angle),Math.sin(angle));gripX.set(elbow.x-hand.x,elbow.y-hand.y,elbow.z-hand.z);
            gripX.addScaledVector(gripY,-gripX.dot(gripY)).normalize();gripZ.crossVectors(gripX,gripY).normalize();
            gripBasis.makeBasis(gripX,gripY,gripZ);gripRotation.setFromRotationMatrix(gripBasis);
            piece('grip',hand.x,hand.y,hand.z,1.1,1.35,1.1,handColor,0,0,0,gripRotation);
            broomPoint.copy(gripX).multiplyScalar(.037);
            piece('ball',hand.x+broomPoint.x,hand.y+broomPoint.y,hand.z+broomPoint.z,.037,.052,.049,handColor,0,0,0,gripRotation);
            broomPoint.addScaledVector(gripY,.045).addScaledVector(gripZ,.024);
            piece('ball',hand.x+broomPoint.x,hand.y+broomPoint.y,hand.z+broomPoint.z,.026,.037,.026,handColor,0,0,0,gripRotation);
          }else{
            const supporting=side===-1&&work.task!=='measure';
            piece('ball',hand.x,hand.y,hand.z,.053,supporting?.033:.052,.048,handColor);
            piece('ball',hand.x-side*.035,hand.y+.022,hand.z+.025,.024,.03,.027,handColor);
          }
        }else{
          const handTilt=Math.atan2(hand.z-elbow.z,elbow.y-hand.y);
          piece('ball',hand.x,hand.y-.013,hand.z,.066,.087,.052,handColor,handTilt);
          piece('ball',hand.x-side*.043,hand.y+.016,hand.z+.025,.031,.048,.031,handColor,handTilt,-side*.3);
        }
        head('ball',side*.275,1.57,.01,.055,.08,.05,skin);
        head('ball',side*.105,1.6,.247,.057,.066,.028,'#fff6e8');
        head('ball',side*.105,1.6,.272,.027,.039,.018,'#252b2b');
        head('box',side*.105,1.69,.251,.09,.022,.02,hair,0,side*.1);
        if(suited){
          bodyPiece('box',side*.125,.92+breath,.151,.12,.018,.012,'#3b4b62');
          const forearm=new T.Vector3(hand.x-elbow.x,hand.y-elbow.y,hand.z-elbow.z).normalize();
          gripRotation.setFromUnitVectors(gripY.set(0,1,0),forearm);
          piece('ball',wrist.x,wrist.y,wrist.z,.063,.022,.063,'#f4f2ec',0,0,0,gripRotation);
        }else if(look){
          gripY.set(wrist.x-elbow.x,wrist.y-elbow.y,wrist.z-elbow.z).normalize();
          gripRotation.setFromUnitVectors(gripX.set(0,1,0),gripY);
          piece('ball',wrist.x,wrist.y,wrist.z,.063,.018,.063,look.kind==='blazer'?look.inner:look.trim,0,0,0,gripRotation);
        }
      }
      head('ball',0,1.535,.29,.056,.055,.054,skin);
      head('smile',0,1.58+breath,.015,1,1,1,'#945d49');
      if(suited){
        bodyPiece('shirt',0,breath,0,1,1,1,'#f4f2ec');
        bodyPiece('lapel',0,breath,0,1,1,1,'#3b4b62');
        bodyPiece('ball',0,1.333+breath,0,.113,.065,.106,'#f4f2ec');
        bodyPiece('collar',0,breath,0,1,1,1,'#ffffff');
        bodyPiece('bow',0,1.28+breath,.182,1,1,1,'#202229');
        bodyPiece('box',0,1.28+breath,.19,.046,.06,.04,'#292c33');
        for(const y of[.985,.88])bodyPiece('ball',0,y+breath,.174,.014,.014,.006,'#171e29');
      }
      if(look)drawVisitorWardrobe({look,breath,sit,bodyPiece});
      if(trade)bodyPiece('workCollar',0,breath,0,1,1,1,W.trim);
      if(uniform){
        bodyPiece('uniformNeck',0,breath,0,1,1,1,U.rib);
        bodyPiece('uniformHem',0,breath,0,1,1,1,U.rib);
        bodyPiece('uniformPrint',0,breath,0,1,1,1,'#ffffff');
        bodyPiece('uniformBackPrint',0,breath,0,1,1,1,'#ffffff');
      }
      if(barista){
        bodyPiece('apron',0,breath,0,1,1,1,B.apron);
        bodyPiece('apronPocket',0,breath,0,1,1,1,B.pocket);
        bodyPiece('apronStraps',0,breath,0,1,1,1,B.strap);
        bodyPiece('apronStitch',0,breath,0,1,1,1,B.stitch);
        bodyPiece('collar',0,breath,0,1,1,1,'#f8f2e7');
        bodyPiece('bow',0,1+breath,-.189,.5,.5,.55,B.apron,0,0,Math.PI);
        for(const side of[-1,1])bodyPiece('ball',side*.106,1.237+breath,.176,.013,.013,.006,'#c8a572');
        bodyPiece('box',-.077,1.16+breath,.183,.059,.023,.009,B.strap);
      }
      if(staff){
        if(a.staff&&!suited&&!barista&&!uniform)piece('box',-.17,1.19,.19,.15,.075,.025,'#e3cf9b');
        if(staff.paper){
          if(!paperMaterial){paperMaterial=newspaperMaterial();for(const key of['newspaperLeft','newspaperRight','newspaperTurn'])meshes[key].material=paperMaterial;}
          const p=staff.paper;
          for(const [key,angle]of[['newspaperLeft',0],['newspaperRight',0],...(p.turn>0?[['newspaperTurn',-Math.PI*p.turn]]:[])])
            piece(key,p.x,p.y,p.z,p.amount,p.amount,p.amount,'#ffffff',p.tilt,0,angle);
        }
        if(staff.tablet){
          const t=staff.tablet;
          const tabletPart=(x,y,z,sx,sy,sz,color)=>piece('box',t.x+x,t.y+y*Math.cos(t.tilt)-z*Math.sin(t.tilt),t.z+y*Math.sin(t.tilt)+z*Math.cos(t.tilt),sx,sy,sz,color,t.tilt);
          tabletPart(0,0,0,.35,.23,.028,'#293b34');
          tabletPart(0,0,-.017,.31,.19,.006,'#c7d9ca');
          tabletPart(-.045,.061,-.021,.18,.012,.003,'#436d55');
          for(let row=0;row<3;row++){
            tabletPart(-.115,.025-row*.04,-.021,.018,.018,.003,'#789965');
            tabletPart(.02,.025-row*.04,-.021,.19,.009,.003,'#718f7e');
          }
        }
        if(staff.clipboard){
          piece('box',-.03,1.035,.365,.36,.33,.045,'#9b7952',-.16);piece('box',-.03,1.045,.395,.29,.26,.008,'#e5dbc6',-.16);
        }
        if(staff.cup?.physical){
          const c=staff.cup;cupPosition.set(c.x,c.y,c.z).applyMatrix4(root.matrix);
          heldCups.push({position:{x:cupPosition.x,y:cupPosition.y,z:cupPosition.z},angle:c.worldAngle??a.angle,tilt:c.tilt||0,fill:c.fill});
        }else if(staff.cup){
          const c=staff.cup,tilt=c.tilt||0;
          const cupPart=(key,x,y,z,sx,sy,sz,color)=>piece(key,c.x+x,c.y+y*Math.cos(tilt)-z*Math.sin(tilt),c.z+y*Math.sin(tilt)+z*Math.cos(tilt),sx,sy,sz,color,tilt);
          cupPart('cup',0,0,0,.09,.16,.09,'#f4f2e9');
          if(c.fill>0)cupPart('coffee',0,.063,0,.074,1,.074,'#765139');
          cupPart('cupHandle',.105,0,0,.045,.055,.045,'#f4f2e9');
          if(c.saucer)cupPart('saucer',0,-.082,0,1,1,1,'#f4f2e9');
          if(c.latte&&c.fill>0)cupPart('latte',0,.0645,0,1,1,1,'#e9dcc0');
        }
      }else if(cleaning){
        head('workCap',0,1.58+breath,.015,1,1,1,W.cap);
        head('workCapRib',0,1.58+breath,.015,1,1,1,W.trim);
        bodyPiece('jacketYoke',0,breath,0,1,1,1,W.trim);
        bodyPiece('jacketPockets',0,breath,0,1,1,1,'#3b5f4b');
        bodyPiece('jacketDetails',0,breath,0,1,1,1,'#82927b');
        bodyPiece('jacketReflective',0,breath,0,1,1,1,WORKWEAR.reflective);
        const b=cleaning.bottom,t=cleaning.top;
        link(b.x,b.y,b.z,t.x,t.y,t.z,CARETAKER_BROOM.shaftRadius,'#aa8554');
        broomOrientation.set(cleaning.rotation.x,cleaning.rotation.y,cleaning.rotation.z,cleaning.rotation.w);
        const brushPiece=(x,y,z,width,height,depth,color)=>{
          broomPoint.set(x,y,z).applyQuaternion(broomOrientation);
          piece('box',b.x+broomPoint.x,b.y+broomPoint.y,b.z+broomPoint.z,width,height,depth,color,0,0,0,broomOrientation);
        };
        brushPiece(0,0,0,CARETAKER_BROOM.headWidth,CARETAKER_BROOM.headHeight,CARETAKER_BROOM.headDepth,'#59684f');
        piece('broomBristles',b.x,b.y,b.z,1,1,1,'#b4ad83',0,0,0,broomOrientation);
        piece('broomSocket',b.x,b.y,b.z,1,1,1,'#536347',0,0,0,broomOrientation);
        if(cleaning.push>.1){
          for(let i=0;i<3;i++){
            const phase=((time-(a.sweepStarted||0))*.6+i/3)%1,r=Math.sin(phase*Math.PI)*.035*cleaning.push;
            piece('ball',b.x+(i-1)*.24,.13+phase*.06,b.z+.13+phase*.22,r,r*.5,r,'#dce8f2');
          }
        }
      }else if(a.builder){
        head('hardHat',0,1.58+breath,.015,1,1,1,W.helmet);
        head('hardHatRidges',0,1.58+breath,.015,1,1,1,'#edc567');
        head('hardHatLiner',0,1.58+breath,.015,1,1,1,W.trim);
        bodyPiece('workVest',0,breath,0,1,1,1,W.vest);
        bodyPiece('vestReflective',0,breath,0,1,1,1,WORKWEAR.reflective);
        bodyPiece('workBelt',0,breath,0,1,1,1,'#604c38');
        bodyPiece('box',0,.83+breath,.181,.045,.047,.018,WORKWEAR.metal);
        for(const side of[-1,1]){
          bodyPiece('toolPouch',side*.23,.735+breath,.075,1,1,1,W.leather,0,0,side*.85);
          bodyPiece('pouchRim',side*.23,.735+breath,.075,1,1,1,WORKWEAR.stitch,0,0,side*.85);
        }
        if(!work||work.amount<=.04||work.task!=='hammer'){
          bodyPiece('hammerHandle',.285,.66+breath,-.04,1,1,1,'#a37d4f');bodyPiece('hammerMetal',.285,.66+breath,-.04,1,1,1,WORKWEAR.metal);
        }
        if(!work||work.amount<=.04||work.task!=='assemble'){
          bodyPiece('driverGrip',-.24,.88+breath,.08,.8,.8,.8,WORKWEAR.rubber);bodyPiece('driverShaft',-.24,.88+breath,.08,.8,.8,.8,WORKWEAR.metal);
        }
        if(!work||work.amount<=.04||work.task!=='measure')bodyPiece('tapeHousing',-.235,.75+breath,.112,1,1,1,W.vest,0,0,-.85);
        if(work&&work.amount>.04){
          const h=work.right,amount=work.amount;
          if(work.task==='measure'){
            piece('tapeHousing',h.x,h.y+.015,h.z+.04,amount,amount,amount,W.vest);
            piece('ball',h.x,h.y+.015,h.z+.071,.046*amount,.046*amount,.005,WORKWEAR.rubber);
            const l=work.left,width=h.x-.05*amount-l.x;
            piece('box',l.x+width/2,h.y+.015,h.z+.04,width,.005,.033,'#e9d18c');
            piece('box',l.x,h.y,h.z+.04,.012,.035,.038,WORKWEAR.metal);
            for(let k=1;k<10;k++)piece('box',l.x+width*k/10,h.y+.018,h.z+.04,.005,.002,.023,'#5e5542');
          }else if(work.task==='hammer'){
            piece('hammerHandle',h.x,h.y,h.z,amount,amount,amount,'#a37d4f',work.rotation);
            piece('hammerMetal',h.x,h.y,h.z,amount,amount,amount,WORKWEAR.metal,work.rotation);
          }else{
            piece('driverGrip',h.x,h.y,h.z,amount,amount,amount,WORKWEAR.rubber,0,0,work.rotation);
            piece('driverShaft',h.x,h.y,h.z,amount,amount,amount,WORKWEAR.metal,0,0,work.rotation);
          }
        }
      }else if(!look&&a.seed%4===0){head('ball',0,1.89,-.015,.32,.13,.285,'#708b81');head('box',0,1.81,.22,.42,.045,.26,'#708b81');}
      else if(!look&&a.seed%4===1){head('ball',0,1.88,-.03,.3,.12,.27,'#c7a355');head('ball',0,2.01,-.03,.055,.06,.055,'#c7a355');}
      if(!look&&!a.builder&&!a.caretaker&&!a.staff&&a.seed%3===1){piece('box',0,1.08,-.24,.32,.43,.16,'#a8694c');for(const side of[-1,1])piece('box',side*.15,1.16,.155,.04,.35,.04,'#8e5c46');}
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
    clothing.finish();
    physicalCups.update(heldCups,time);
    // Upload only the people in this camera, not the reserved capacity for
    // 256 visitors. Close-ups usually need only a few of those instances.
    for(const m of[shadow,...Object.values(meshes)]){
      if(!m.count)continue;
      m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceMatrix.needsUpdate=true;
      if(m.instanceColor){m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,m.count*3);m.instanceColor.needsUpdate=true;}
    }
  }
  return{draw,prepare,dispose(){clothing.dispose();physicalCups.dispose();for(const m of Object.values(meshes)){scene.remove(m);m.dispose();m.geometry.dispose();}scene.remove(shadow);shadow.dispose();shadow.geometry.dispose();shadow.material.map.dispose();shadow.material.dispose();printMaterial?.dispose();paperMaterial?.map.dispose();paperMaterial?.dispose();material.dispose();}};
}
