import {joinedRectangles} from './mall-upper-layout.js';
import {CAFE_FLOOR} from './mall-cafe-layout.js';
import {CAFE_ATRIUM_FRONT,CAFE_ATRIUM_TOP,cafeAtriumBounds} from './mall-cafe-atrium.js';

export const ROOF_SECTION=Object.freeze({height:CAFE_FLOOR+5.6,glassLift:.13,topLift:.17,
  primaryWidth:.18,primaryDepth:.32,secondaryWidth:.06,secondaryDepth:.14,edgeWidth:.24,gasket:.008});
const cache=new WeakMap(),eps=1e-7,snap=v=>Math.round(v*1e7)/1e7;
const inside=(r,x,z)=>x>r.x0+eps&&x<r.x1-eps&&z>r.z0+eps&&z<r.z1-eps;

export function mergeRoofEdges(edges){
  // Sort snapped coordinates so numerically equal wall lines cannot reorder
  // overlapping intervals and discard a section of a long wing's perimeter.
  const sorted=edges.map(e=>({...e,line:snap(e.line),start:snap(e.start),end:snap(e.end)})).filter(e=>e.end-e.start>eps).sort((a,b)=>a.axis.localeCompare(b.axis)||a.line-b.line||Number(!!a.raised)-Number(!!b.raised)||a.start-b.start),result=[];
  for(const e of sorted){
    const last=result.at(-1);
    if(last&&last.axis===e.axis&&Math.abs(last.line-e.line)<eps&&last.nx===e.nx&&last.nz===e.nz&&!!last.raised===!!e.raised&&e.start<=last.end+eps){last.start=Math.min(last.start,e.start);last.end=Math.max(last.end,e.end);}
    else result.push(e);
  }
  return result;
}

function outline(rectangles){
  const xs=[...new Set(rectangles.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b),zs=[...new Set(rectangles.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
  const occupied=(x,z)=>rectangles.some(r=>inside(r,x,z)),edges=[];
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2;if(!occupied(x,z))continue;
    for(const [axis,line,start,end,px,pz,nx,nz] of[
      ['x',zs[j],xs[i],xs[i+1],x,zs[j]-.0001,0,1],['x',zs[j+1],xs[i],xs[i+1],x,zs[j+1]+.0001,0,-1],
      ['z',xs[i],zs[j],zs[j+1],xs[i]-.0001,z,1,0],['z',xs[i+1],zs[j],zs[j+1],xs[i+1]+.0001,z,-1,0]]){
      if(!occupied(px,pz))edges.push({axis,line,start,end,nx,nz});
    }
  }
  return mergeRoofEdges(edges);
}

function spans(rectangles,axis,line){
  const intervals=rectangles.filter(r=>axis==='x'?line>=r.z0-eps&&line<=r.z1+eps:line>=r.x0-eps&&line<=r.x1+eps)
    .map(r=>axis==='x'?[r.x0,r.x1]:[r.z0,r.z1]).sort((a,b)=>a[0]-b[0]),result=[];
  for(const [start,end]of intervals){const last=result.at(-1);if(last&&start<=last.end+eps)last.end=Math.max(last.end,end);else result.push({axis,line,start,end});}
  return result;
}

function axes(bounds){
  // The entrance's four structural posts fix the central bays. These axes
  // continue through the roof; a footprint partition never starts a new grid.
  const x=[-18.2,-12.5,-4.25,4.25,12.5,18.2].map(value=>({value,primary:true}));
  for(let i=0;i<5;i++)x.push({value:(x[i].value+x[i+1].value)/2,primary:false});
  for(const side of[-1,1])for(let i=1;side*(18.2+i*4.25)>bounds.x0&&side*(18.2+i*4.25)<bounds.x1;i++)x.push({value:side*(18.2+i*4.25),primary:i%2===0});
  const z=[];
  for(let i=0;10.6-i*4.2>bounds.z0;i++)z.push({value:snap(10.6-i*4.2),primary:i%2===0||i===5});
  const finish=(list,min,max)=>[{value:min,primary:true},...list.filter(a=>a.value>min+.7&&a.value<max-.7),{value:max,primary:true}]
    .sort((a,b)=>a.value-b.value).filter((a,i,all)=>i===0||Math.abs(a.value-all[i-1].value)>eps);
  return{x:finish(x,bounds.x0,bounds.x1),z:finish(z,bounds.z0,bounds.z1)};
}

function footprint(member,width){
  return member.axis==='x'?{x0:member.start,x1:member.end,z0:member.line-width/2,z1:member.line+width/2}:
    {x0:member.line-width/2,x1:member.line+width/2,z0:member.start,z1:member.end};
}
const bayAt=(list,value)=>Math.max(0,Math.min(list.length-2,list.findIndex((a,i)=>i<list.length-1&&value>=a.value-eps&&value<=list[i+1].value+eps)));

export function roofStructure(layout){
  if(cache.has(layout))return cache.get(layout);
  const shell=layout.upper.shell.rectangles,atrium=layout.cafe?{...cafeAtriumBounds(layout.cafe),height:CAFE_ATRIUM_TOP,frontHeight:CAFE_ATRIUM_FRONT,glassHeight:CAFE_ATRIUM_TOP+ROOF_SECTION.glassLift}:null;
  const skylights=joinedRectangles(shell,atrium?[atrium]:[]),bounds={x0:Math.min(...shell.map(r=>r.x0)),x1:Math.max(...shell.map(r=>r.x1)),z0:Math.min(...shell.map(r=>r.z0)),z1:Math.max(...shell.map(r=>r.z1))};
  const grid=axes(bounds),edges=outline(skylights),members=edges.map(e=>({...e,kind:'edge',width:ROOF_SECTION.edgeWidth}));
  for(const axis of['x','z'])for(const a of grid[axis==='x'?'z':'x'])for(const span of spans(skylights,axis,a.value)){
    members.push({...span,kind:a.primary?'primary':'secondary',width:a.primary?ROOF_SECTION.primaryWidth:ROOF_SECTION.secondaryWidth});
  }
  const primary=joinedRectangles(members.filter(m=>m.kind!=='secondary').map(m=>footprint(m,m.width)));
  const secondary=joinedRectangles(members.filter(m=>m.kind==='secondary').map(m=>footprint(m,m.width)),primary);
  // Union each tier before making solids. Crossings, coincident eaves and tiny
  // footprint steps become one member instead of doubled coplanar faces.
  const frames=[...primary.map(r=>({...r,kind:'primary',depth:ROOF_SECTION.primaryDepth})),...secondary.map(r=>({...r,kind:'secondary',depth:ROOF_SECTION.secondaryDepth}))];
  const exclusions=members.map(m=>footprint({...m,start:m.start-ROOF_SECTION.gasket,end:m.end+ROOF_SECTION.gasket},m.width+2*ROOF_SECTION.gasket));
  const panels=joinedRectangles(skylights,exclusions),panes=panels.map(p=>{
    const ix=bayAt(grid.x,(p.x0+p.x1)/2),iz=bayAt(grid.z,(p.z0+p.z1)/2);
    return{...p,bayId:ix+':'+iz,bay:{x0:grid.x[ix].value,x1:grid.x[ix+1].value,z0:grid.z[iz].value,z1:grid.z[iz+1].value}};
  });
  if(atrium){
    atrium.xAxes=[{value:atrium.x0,primary:true},...grid.x.filter(a=>a.value>atrium.x0+.7&&a.value<atrium.x1-.7),{value:atrium.x1,primary:true}];
    atrium.zAxes=Array.from({length:4},(_,i)=>({value:snap(atrium.z0+(atrium.z1-atrium.z0)*i/3),primary:i===0||i===3}));
    atrium.panes=[];
    for(let i=0;i<atrium.xAxes.length-1;i++)for(let j=0;j<atrium.zAxes.length-1;j++){
      const [a,b]=atrium.xAxes.slice(i,i+2),[c,d]=atrium.zAxes.slice(j,j+2);
      const wx=k=>k===0||k===atrium.xAxes.length-1?ROOF_SECTION.edgeWidth:atrium.xAxes[k].primary?ROOF_SECTION.primaryWidth:ROOF_SECTION.secondaryWidth;
      const wz=k=>k===0||k===atrium.zAxes.length-1?ROOF_SECTION.edgeWidth:.075;
      atrium.panes.push({x0:a.value+wx(i)/2+ROOF_SECTION.gasket,x1:b.value-wx(i+1)/2-ROOF_SECTION.gasket,z0:c.value+wz(j)/2+ROOF_SECTION.gasket,z1:d.value-wz(j+1)/2-ROOF_SECTION.gasket});
    }
  }
  const plan={height:ROOF_SECTION.height,glassHeight:ROOF_SECTION.height+ROOF_SECTION.glassLift,frameBottom:ROOF_SECTION.height+ROOF_SECTION.topLift-ROOF_SECTION.primaryDepth,
    skylights,panes,atrium,frames,members,edges,grid,bounds,opaque:[]};
  cache.set(layout,plan);return plan;
}

export function roofWallDivisions(layout,wall){
  const roof=roofStructure(layout),list=wall.raised&&roof.atrium?roof.atrium[wall.axis==='x'?'xAxes':'zAxes']:roof.grid[wall.axis==='x'?'x':'z'];
  const front=wall.axis==='x'&&Math.abs(wall.line-layout.entrance.z)<eps;
  return[{value:wall.start,primary:true},...list.filter(a=>(!front||a.primary)&&a.value>wall.start+.4&&a.value<wall.end-.4),{value:wall.end,primary:true}];
}
