const key=p=>`${p.x.toFixed(5)}:${p.z.toFixed(5)}`;
const point=(wall,along)=>wall.axis==='x'?{x:along,z:wall.line}:{x:wall.line,z:along};

// Trace the actual joined building outline, including its concave wing corners.
// Local X follows the inside-facing surface, so one image continues around it.
export function interiorPanoramaLayout(upper){
  // Rectangle unions can leave sub-micron edges from floating-point rounding.
  const edges=upper.walls.filter(wall=>wall.end-wall.start>1e-5).map(wall=>{
    const direction=wall.axis==='x'?wall.nz:-wall.nx;
    return{wall,direction,a:point(wall,direction>0?wall.start:wall.end),b:point(wall,direction>0?wall.end:wall.start),length:wall.end-wall.start};
  });
  if(!edges.length)return{panes:[],edges:[],length:0};
  const starts=new Map(edges.map(edge=>[key(edge.a),edge]));
  let next=[...edges].sort((a,b)=>a.a.z-b.a.z||a.a.x-b.a.x)[0],length=0;
  const ordered=[],seen=new Set();
  while(next&&!seen.has(next)){
    seen.add(next);next.offset=length;length+=next.length;ordered.push(next);next=starts.get(key(next.b));
  }
  if(seen.size!==edges.length||next!==ordered[0])throw Error('Upper glass perimeter is not a single closed outline');
  const byWall=new Map(ordered.map(edge=>[edge.wall,edge]));
  // Keep the full perimeter coordinate system, but leave the raised cafe's
  // windows entirely clear. Its clerestory panes are outside this perimeter.
  const panes=upper.panes.filter(pane=>pane.width>0&&!pane.wall.raised&&byWall.has(pane.wall)).map(pane=>{
    const edge=byWall.get(pane.wall),along=pane.wall.axis==='x'?pane.x:pane.z,start=pane.wall.axis==='x'?edge.a.x:edge.a.z;
    const distance=edge.offset+(along-start)*edge.direction;
    return{x:pane.x+pane.wall.nx*.12,z:pane.z+pane.wall.nz*.12,y:pane.y,
      width:pane.width,height:pane.height,nx:pane.wall.nx,nz:pane.wall.nz,
      u0:(distance-pane.width/2)/length,u1:(distance+pane.width/2)/length};
  });
  return{panes,edges:ordered,length};
}
