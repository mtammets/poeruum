import {joinedRectangles} from './mall-upper-layout.js';
import {shopFootprint} from './mall-shell.js';
import {CAFE_FLOOR} from './mall-cafe-layout.js';
import {UPPER_TOP} from './mall-upper-level.js';

export const roofCutaway=shot=>shot.space!=='exterior'&&shot.height+shot.offset[1]>UPPER_TOP;
export function roofLayout(layout){
  const skylight={x0:-12.65,x1:12.65,z0:-19.4,z1:10.6},shell=layout.upper.shell.rectangles;
  const openings=[skylight,layout.cafe.bounds,...layout.upper.voids];
  for(const w of layout.wings)openings.push(w.id==='north'?{x0:-5.2,x1:5.2,z0:-w.end,z1:-19.4}:
    w.id==='east'?{x0:12.65,x1:w.end,z0:-5.2,z1:5.2}:{x0:-w.end,x1:-12.65,z0:-5.2,z1:5.2});
  const clipped=outer=>openings.map(r=>({x0:Math.max(outer.x0,r.x0),x1:Math.min(outer.x1,r.x1),z0:Math.max(outer.z0,r.z0),z1:Math.min(outer.z1,r.z1)})).filter(r=>r.x1>r.x0&&r.z1>r.z0);
  const skylights=joinedRectangles(shell.flatMap(clipped));
  return{height:UPPER_TOP,skylight,skylights,opaque:joinedRectangles(shell,skylights)};
}
export function buildShopCeilings(layout,{box}){
  const ceilings=joinedRectangles(layout.shops.flatMap(shopFootprint));
  // Seal the wall heads to the gallery slab, including both arms of corner
  // shops. These permanent ceilings never participate in the roof cutaway.
  for(const r of ceilings){
    const x=(r.x0+r.x1)/2,z=(r.z0+r.z1)/2,w=r.x1-r.x0,d=r.z1-r.z0;
    box(x,5.36,z,w,.32,d,'ink');
    box(x,5.195,z,w,.02,d,'ivory');
  }
  return ceilings;
}
export function buildUpperGallery(layout,{box,round,cyl,ball,glassPanel,floor}){
  const y=CAFE_FLOOR,level=layout.upper,decks=joinedRectangles(level.decks,[layout.cafe.bounds]);
  for(const r of decks){
    const x=(r.x0+r.x1)/2,z=(r.z0+r.z1)/2,w=r.x1-r.x0,d=r.z1-r.z0;
    box(x,y-.22,z,w,.4,d,'ink');box(x,y-.025,z,w,.05,d,'stone');
  }
  // Clip the finish to the existing decks, preserving every atrium and stair opening.
  floor(decks,y+.002);
  for(const r of level.railings){
    const length=Math.hypot(r.x1-r.x0,r.z1-r.z0),x=(r.x0+r.x1)/2,z=(r.z0+r.z1)/2,angle=r.x0===r.x1?Math.PI/2:0;
    glassPanel(x,y+.76,z,length,1.19,angle,'upper');
    box(x,y+.13,z,length,.045,.045,'brass',angle);round(x,y+1.39,z,length,.095,.095,'wood',.025,angle);
    for(let i=0,n=Math.ceil(length/3.2);i<=n;i++)box(r.x0+(r.x1-r.x0)*i/n,y+.72,r.z0+(r.z1-r.z0)*i/n,.045,1.4,.045,'ink');
    box(x,y-.15,z,length,.12,.07,'ink',angle);box(x,y-.09,z,length,.018,.08,'brass',angle);
  }
  for(const b of level.benches){
    round(b.x,y+.55,b.z,b.w,.17,b.d,'wood',.06,b.angle);
    for(const side of[-1,1])box(b.x+(b.angle?0:side*.54),y+.26,b.z+(b.angle?side*.54:0),.09,.5,.4,'ink',b.angle);
    round(b.x+(b.angle?-.27:0),y+.93,b.z+(b.angle?0:-.27),b.w,.67,.12,'#325643',.04,b.angle);
  }
  for(const p of level.plants){
    cyl(p.x,y+.4,p.z,.42,.8,'ink');cyl(p.x,y+.79,p.z,.44,.045,'brass');cyl(p.x,y+1.13,p.z,.045,.8,'wood');
    for(let i=0;i<7;i++)ball(p.x+Math.sin(i*2.4)*.26,y+1.3+(i%3)*.22,p.z+Math.cos(i*2.4)*.26,.3,i%2?'leaf':'green',.8,1.6,.8);
  }
}
export function buildMallRoof(layout,{box,roofBox=box,glassPanel}){
  const roof=roofLayout(layout),y=roof.height;
  for(const r of roof.opaque){
    const x=(r.x0+r.x1)/2,z=(r.z0+r.z1)/2,w=r.x1-r.x0,d=r.z1-r.z0;
    roofBox(x,y+.09,z,w,.24,d,'#c7c9bc');roofBox(x,y+.23,z,w,.04,d,'#526158');
    // Ceiling strips follow each wing rather than adding a forest of fixtures.
    if(w>3&&d>3)roofBox(x,y-.045,z,Math.max(.14,w-1.6),.025,.11,'cream');
  }
  // A glazed atrium roof, divided into structural bays, brings daylight into
  // both floors. It shares the cheap glass overlay with the curtain wall.
  for(const s of roof.skylights){
    const nx=Math.max(1,Math.ceil((s.x1-s.x0)/4.8)),nz=Math.max(1,Math.ceil((s.z1-s.z0)/4.8)),dx=(s.x1-s.x0)/nx,dz=(s.z1-s.z0)/nz;
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)glassPanel(s.x0+(i+.5)*dx,y+.13,s.z0+(j+.5)*dz,dx-.05,dz-.05,0,'upper',Math.PI/2);
    for(let i=0;i<=nx;i++)box(s.x0+i*dx,y+.12,(s.z0+s.z1)/2,.05,.13,s.z1-s.z0,'ink');
    for(let j=0;j<=nz;j++)box((s.x0+s.x1)/2,y+.12,s.z0+j*dz,s.x1-s.x0,.13,.05,'ink');
  }
  for(const w of layout.upper.shell.walls){
    const along=(w.start+w.end)/2,length=w.end-w.start,angle=w.axis==='x'?0:Math.PI/2;
    const front=w.axis==='x'&&w.line===layout.entrance.z;
    box(w.axis==='x'?along:w.line,y+.25,w.axis==='x'?w.line:along,length,front?.06:.18,front?.1:.2,'ink',angle);
  }
  return roof;
}
