import * as T from '../vendor/three.module.min.js';
import {coffeeStation} from './mall-cafe-layout.js';

// A two-group cafe machine: raised brew heads, open cup clearance, a drained
// grate and a steam wand beside the pitcher. All parts join the cached cafe
// architecture; no additional objects are rebuilt during animation.
export function buildCoffeeStation(cafe, api) {
  const station=coffeeStation(cafe),origin=station.machine;
  const add=(g,c,x=0,y=0,z=0,...rest)=>api.add(g,c,origin.x+x,origin.y+y,origin.z+z,...rest);
  const round=(x,y,z,...rest)=>api.round(origin.x+x,origin.y+y,origin.z+z,...rest);
  const box=(x,y,z,...rest)=>api.box(origin.x+x,origin.y+y,origin.z+z,...rest);
  const cyl=(x,y,z,...rest)=>api.cyl(origin.x+x,origin.y+y,origin.z+z,...rest);
  const ball=(x,y,z,...rest)=>api.ball(origin.x+x,origin.y+y,origin.z+z,...rest);
  const make=(color,roughness,metalness=0,extra={})=>{
    const material=new T.MeshStandardMaterial({color,roughness,metalness,envMapIntensity:.65,...extra});
    material.userData.cafeOwned=true;return material;
  };
  const enamel=make('#284d43',.3,.15),steel=make('#c7d2ce',.28,.65),rubber=make('#202825',.8);
  const ceramic=make('#f2ebdd',.24),glass=make('#c6bba0',.18,.05,{transparent:true,opacity:.32,depthWrite:false});
  const geometries=[];
  const own=g=>{geometries.push(g);return g;};
  const cylinder=own(new T.CylinderGeometry(1,1,1,20));
  const ring=own(new T.TorusGeometry(1,.12,8,24));
  const curve=(points,radius,color)=>{
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const geometry=new T.TubeGeometry(path,24,radius,8,false);
    add(geometry,color);geometry.dispose();
  };
  function rod(a,b,radius,color) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b),axis=end.clone().sub(start);
    const geometry=cylinder.clone().scale(radius,axis.length(),radius);
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    geometry.translate(...start.add(end).multiplyScalar(.5).toArray());
    add(geometry,color);geometry.dispose();
  }
  const lathe=points=>own(new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),28));

  // Thin, continuous side cheeks wrap the boiler and overhanging brew fascia.
  const side=new T.Shape();
  side.moveTo(.49,.12);side.lineTo(-.57,.12);side.quadraticCurveTo(-.65,.12,-.64,.21);
  side.lineTo(-.59,.66);side.quadraticCurveTo(-.59,.84,-.39,.84);
  side.lineTo(.32,.84);side.quadraticCurveTo(.49,.84,.49,.66);side.closePath();
  const cheek=own(new T.ExtrudeGeometry(side,{depth:.07,steps:1,curveSegments:8,bevelEnabled:true,bevelSegments:3,bevelSize:.014,bevelThickness:.014}));
  cheek.translate(0,0,-.035);cheek.rotateY(Math.PI/2);
  for(const x of[-1.01,1.01])add(cheek,enamel,x);
  for(const x of[-.83,.83])for(const z of[-.33,.42])cyl(x,.033,z,.075,.066,rubber);
  round(0,.09,.04,2.1,.10,1.14,rubber,.035);
  round(0,.46,-.255,1.96,.73,.49,enamel,.09);
  round(0,.70,.04,1.98,.28,1.09,enamel,.065);
  round(0,.38,.012,1.87,.42,.028,steel,.025);
  round(0,.697,.596,1.88,.225,.028,steel,.025);
  box(0,.811,.614,1.83,.012,.014,'brass');

  // A shallow pan below a real open grate, with a bright removable front lip.
  round(0,.123,.325,1.89,.044,.61,rubber,.025);
  for(const z of[.037,.613])round(0,.147,z,1.9,.025,.025,steel,.008);
  for(const x of[-.936,.936])round(x,.147,.325,.025,.025,.6,steel,.008);
  for(let i=0;i<25;i++)box(-.9+i*.075,.147,.325,.015,.008,.55,steel);
  round(0,.112,.643,1.89,.068,.025,steel,.016);

  const basket=lathe([[0,0],[.064,0],[.112,.035],[.123,.067],[.139,.074],[.139,.089],[0,.089]]);
  for(const x of station.groups){
    cyl(x,.565,.46,.153,.07,steel);
    cyl(x,.521,.46,.125,.025,rubber);
    add(basket,steel,x,.427,.46);
    rod([x,.48,.54],[x,.48,.67],.027,steel);
    rod([x,.48,.65],[x+.035,.465,.88],.044,'walnut');
    ball(x+.035,.465,.88,.044,'walnut');
    // Two outlets end above the cup rim, not through the cup or tray.
    rod([x,.436,.46],[x,.416,.46],.017,steel);
    const outlets=x<0?station.guestOutlets:station.outlets;
    for(const [index,direction] of [-1,1].entries()){
      const end=outlets[index];
      curve([[x,.418,.46],[x+direction*.035,.418,.46],[end.x-origin.x,end.y-origin.y,end.z-origin.z]],.012,steel);
    }
    round(x,.714,.618,.31,.069,.018,rubber,.012);
    for(const dx of[-.046,.046]){
      // Small unlit segment displays remain readable without glowing labels.
      for(const dy of[-.021,.021])box(x+dx,.714+dy,.629,.028,.004,.003,'#93b7a4');
      for(const sx of[-.015,.015])box(x+dx+sx,.714,.629,.004,.039,.003,'#93b7a4');
    }
    for(const dx of[-.09,0,.09]){
      add(cylinder,rubber,x+dx,.635,.625,.034,.018,.034,Math.PI/2);
      add(cylinder,ceramic,x+dx,.635,.637,.023,.012,.023,Math.PI/2);
    }
  }

  // Central pressure gauge, steam valves and bent wands on both sides.
  add(cylinder,rubber,0,.686,.621,.097,.025,.097,Math.PI/2);
  add(cylinder,ceramic,0,.686,.638,.082,.012,.082,Math.PI/2);
  add(ring,steel,0,.686,.647,.088,.088,.088);
  for(let i=0;i<9;i++){
    const angle=-Math.PI*.75+i*Math.PI*1.5/8;
    const a=[Math.sin(angle)*.062,.686+Math.cos(angle)*.062,.648];
    const b=[Math.sin(angle)*.073,.686+Math.cos(angle)*.073,.648];rod(a,b,.0025,rubber);
  }
  rod([0,.686,.65],[.037,.722,.65],.004,'#7c3e2d');ball(0,.686,.651,.009,rubber);
  for(const direction of[-1,1]){
    const x=direction*.84;
    add(cylinder,steel,x,.708,.627,.083,.05,.083,Math.PI/2);
    add(cylinder,rubber,x,.708,.668,.071,.061,.071,Math.PI/2);
    box(x,.73,.702,.012,.026,.004,ceramic);
    ball(x,.559,.577,.049,steel);
    curve([[x,.559,.577],[direction*1.03,.49,.64],[direction*1.13,.32,.61],[direction*1.18,.18,.55]],.018,steel);
    rod([direction*1.045,.463,.635],[direction*1.08,.40,.625],.029,rubber);
    cyl(direction*1.18,.177,.55,.026,.045,steel);
  }

  // Ventilated warmer with a retaining rail and inverted, handled cups.
  round(0,.853,-.035,1.89,.025,.86,steel,.025);
  for(let i=0;i<14;i++)box(-.78+i*.12,.868,-.15,.016,.005,.46,rubber);
  for(const x of[-.9,.9])for(const z of[-.41,.33])cyl(x,.916,z,.014,.1,steel);
  rod([-.9,.963,-.41],[.9,.963,-.41],.016,steel);
  for(const x of[-.9,.9])rod([x,.963,-.41],[x,.963,.33],.016,steel);
  const cup=lathe([[0,.005],[.069,.005],[.085,.025],[.108,.145],[.108,.17],[.09,.17],[.087,.15],[.066,.03],[0,.03]]);
  cup.rotateX(Math.PI);cup.translate(0,.17,0);
  const handle=own(new T.TorusGeometry(.056,.014,8,20));
  for(const x of[-.65,-.23,.19,.61]){
    add(cup,ceramic,x,.87,-.085);
    add(handle,ceramic,x+.123,.956,-.085);
  }
  // Rear ventilation is recessed into the casing, never a floating panel.
  for(let i=0;i<13;i++)round(-.72+i*.12,.42,-.503,.032,.24,.009,rubber,.004);
  box(0,.665,-.505,1.62,.015,.01,'brass');

  // Grinder: beans inside a tapered hopper, adjustment collar, dosing chute
  // and a fork beneath it. The adjacent tamper has its own rubber mat.
  const gx=-1.66,gz=-.02;
  round(gx,.047,gz+.09,.53,.094,.63,rubber,.035);
  round(gx,.338,gz-.035,.40,.51,.43,enamel,.085);
  cyl(gx,.595,gz-.035,.223,.09,rubber);
  for(let i=0;i<18;i++){
    const angle=i*Math.PI/9;
    ball(gx+Math.cos(angle)*.221,.595,gz-.035+Math.sin(angle)*.221,.014,steel,.65,1.6,.65);
  }
  const hopper=lathe([[.09,0],[.12,.06],[.24,.27],[.24,.34],[.224,.34],[.224,.275],[.104,.065],[.076,.01]]);
  add(hopper,glass,gx,.641,gz-.035);
  const beans=lathe([[0,0],[.105,0],[.195,.19],[0,.19]]);
  add(beans,'walnut',gx,.672,gz-.035);
  for(let i=0;i<28;i++){
    const angle=i*2.399,r=.17*Math.sqrt((i+.5)/28);
    ball(gx+Math.sin(angle)*r,.864+(i%3)*.008,gz-.035+Math.cos(angle)*r,.03,i%2?'walnut':'#6d4a31',.72,.55,1.25);
  }
  cyl(gx,.997,gz-.035,.249,.035,rubber);cyl(gx,1.025,gz-.035,.055,.025,steel);
  round(gx,.455,gz+.222,.145,.12,.19,steel,.022);
  box(gx,.392,gz+.298,.099,.009,.05,rubber);
  rod([gx,.27,gz+.18],[gx,.27,gz+.32],.018,steel);
  rod([gx-.065,.27,gz+.29],[gx+.065,.27,gz+.29],.014,steel);
  for(const dx of[-.065,.065])rod([gx+dx,.27,gz+.29],[gx+dx,.27,gz+.4],.014,steel);
  round(gx,.09,gz+.29,.35,.025,.23,steel,.025);
  const tx=-2.24,tz=.34;
  round(tx,.012,tz,.4,.024,.52,rubber,.03);
  cyl(tx,.045,tz,.085,.043,steel);cyl(tx,.102,tz,.032,.075,steel);
  ball(tx,.168,tz,.075,'walnut',.9,.95,.9);

  // Open milk pitcher with a pulled pouring lip and a separate loop handle.
  const jug=lathe([[0,0],[.112,0],[.127,.025],[.146,.23],[.138,.244],[.127,.23],[.108,.03],[0,.03]]);
  const positions=jug.attributes.position;
  for(let i=0;i<positions.count;i++){
    const height=positions.getY(i),z=positions.getZ(i),x=positions.getX(i);
    if(height>.16&&z>.07){const pull=Math.max(0,1-Math.abs(x)/.10)*(height-.16)/.084;positions.setZ(i,z+.042*pull);positions.setY(i,height+.017*pull);}
  }
  jug.computeVertexNormals();add(jug,steel,1.18,.005,.55);
  curve([[1.30,.211,.55],[1.405,.19,.55],[1.405,.09,.55],[1.30,.056,.55]],.016,steel);
  for(const geometry of geometries)geometry.dispose();
}
