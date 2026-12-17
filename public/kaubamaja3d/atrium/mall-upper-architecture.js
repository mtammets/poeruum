import {joinedRectangles} from './mall-upper-layout.js';
import {shopFootprint} from './mall-shell.js';
import {CAFE_FLOOR} from './mall-cafe-layout.js';
import {UPPER_TOP} from './mall-upper-level.js';
import {cafeAtriumHeight} from './mall-cafe-atrium.js';
import {roofStructure,ROOF_SECTION} from './mall-roof-layout.js';

export const roofCutaway=shot=>shot.space!=='exterior'&&shot.height+shot.offset[1]>UPPER_TOP;
export const roofLayout=roofStructure;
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
export function buildMallRoof(layout,{box,glassPanel}){
  const roof=roofLayout(layout),section=ROOF_SECTION;
  // One shared plan owns the structural members, glazing and LED apertures.
  for(const p of roof.panes)glassPanel((p.x0+p.x1)/2,roof.glassHeight,(p.z0+p.z1)/2,p.x1-p.x0,p.z1-p.z0,0,'upper',Math.PI/2);
  for(const r of roof.frames)box((r.x0+r.x1)/2,roof.height+section.topLift-r.depth/2,(r.z0+r.z1)/2,r.x1-r.x0,r.depth,r.z1-r.z0,'ink');
  const a=roof.atrium;if(!a)return roof;
  const slope=(a.height-a.frontHeight)/(a.z1-a.z0),tilt=Math.atan(slope),stretch=Math.hypot(1,slope);
  for(const p of a.panes){
    const z=(p.z0+p.z1)/2;
    glassPanel((p.x0+p.x1)/2,cafeAtriumHeight(layout.cafe,z)+section.glassLift,z,p.x1-p.x0,(p.z1-p.z0)*stretch,0,'upper',Math.PI/2+tilt);
  }
  // Rafters meet the same axes as the flat roof at the eaves. The front
  // header belongs to the flat roof, so there is no second overlapping bar.
  for(const [i,axis] of a.xAxes.entries()){
    const edge=i===0||i===a.xAxes.length-1,depth=edge||axis.primary?section.primaryDepth:section.secondaryDepth;
    const width=edge?section.edgeWidth:axis.primary?section.primaryWidth:section.secondaryWidth;
    const z=(a.z0+a.z1)/2,y=cafeAtriumHeight(layout.cafe,z)+section.topLift-depth*stretch/2;
    box(axis.value,y,z,width,depth,(a.z1-a.z0)*stretch,'ink',0,tilt);
  }
  // Cross members stop at the rafters; each intersection has one owner.
  for(let j=0;j<a.zAxes.length-1;j++){
    const z=a.zAxes[j].value,depth=j===0?section.primaryDepth:section.secondaryDepth,width=j===0?section.edgeWidth:.075;
    for(let i=0;i<a.xAxes.length-1;i++){
      const half=k=>(k===0||k===a.xAxes.length-1?section.edgeWidth:a.xAxes[k].primary?section.primaryWidth:section.secondaryWidth)/2;
      const x0=a.xAxes[i].value+half(i),x1=a.xAxes[i+1].value-half(i+1);
      box((x0+x1)/2,cafeAtriumHeight(layout.cafe,z)+section.topLift-depth*stretch/2,z,x1-x0,depth,width*stretch,'ink',0,tilt);
    }
  }
  return roof;
}
