// Conservative broad phase: the original geometry tests still decide whether
// a point is blocked. Arrays retain source order, including overlapping shops.
export function rectangleIndex(items,bounds,padding=0,cellSize=4){
  const columns=new Map(),empty=[];
  for(const item of items)for(const r of bounds(item)){
    const x0=Math.floor((r.x0-padding)/cellSize),x1=Math.floor((r.x1+padding)/cellSize);
    const z0=Math.floor((r.z0-padding)/cellSize),z1=Math.floor((r.z1+padding)/cellSize);
    for(let x=x0;x<=x1;x++){
      if(!columns.has(x))columns.set(x,new Map());const rows=columns.get(x);
      for(let z=z0;z<=z1;z++){if(!rows.has(z))rows.set(z,[]);const cell=rows.get(z);if(cell.at(-1)!==item)cell.push(item);}
    }
  }
  return(x,z)=>columns.get(Math.floor(x/cellSize))?.get(Math.floor(z/cellSize))||empty;
}
