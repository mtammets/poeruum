import {finishPreparation} from './mall-preparation.js';
// Static clearance belongs to a layout, not to an animation frame. Keep the
// checked edges and search storage with that grid; people only mask cells.
const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const opposite=[1,0,3,2,7,6,5,4];
export function prepareGrid(grid,clear=null){return finishPreparation(prepareGridSteps(grid,clear));}
export function* prepareGridSteps(grid,clear=null){
  if(grid.edges)return grid;
  const {width,height,free,point}=grid,n=free.length,edges=new Uint8Array(n);
  for(let id=0;id<n;id++){
    if(id%128===0)yield;
    if(!free[id])continue;
    const x=id%width,z=Math.floor(id/width);
    for(const k of[0,2,4,6]){
      const [dx,dz]=directions[k],xx=x+dx,zz=z+dz,next=zz*width+xx;
      if(xx<0||xx>=width||zz<0||zz>=height||!free[next])continue;
      if(dx&&dz&&(!free[z*width+xx]||!free[zz*width+x]))continue;
      if(clear&&!clear(point(id),point(next)))continue;
      edges[id]|=1<<k;edges[next]|=1<<opposite[k];
    }
  }
  const regions=new Int32Array(n),queue=new Int32Array(n);let region=0;
  for(let start=0;start<n;start++){
    if(!free[start]||regions[start])continue;
    region++;let head=0,tail=1;queue[0]=start;regions[start]=region;
    while(head<tail){if(head%128===0)yield;const id=queue[head++];for(let k=0;k<8;k++)if(edges[id]&(1<<k)){
      const [dx,dz]=directions[k],next=id+dx+dz*width;
      if(!regions[next]){regions[next]=region;queue[tail++]=next;}
    }}
  }
  Object.assign(grid,{edges,regions,search:{cost:new Float64Array(n),previous:new Int32Array(n),seen:new Uint32Array(n),closed:new Uint32Array(n),generation:0}});
  return grid;
}

export function searchGrid(grid,start,end,blocked=null,limit=grid.free.length){
  const {width,edges,regions,search:s}=grid;
  if(start<0||end<0||regions[start]!==regions[end]||!regions[start])return [];
  if(++s.generation>=0xffffffff){s.seen.fill(0);s.closed.fill(0);s.generation=1;}
  const generation=s.generation,heap=[],endX=end%width,endZ=Math.floor(end/width);
  function push(id,score){let i=heap.length;const item={id,score};heap.push(item);while(i){const parent=(i-1)>>1;if(heap[parent].score<=score)break;heap[i]=heap[parent];i=parent;}heap[i]=item;}
  function pop(){const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let child=i*2+1;if(child+1<heap.length&&heap[child+1].score<heap[child].score)child++;if(heap[child].score>=last.score)break;heap[i]=heap[child];i=child;}heap[i]=last;}return first.id;}
  s.cost[start]=0;s.seen[start]=generation;s.previous[start]=-1;push(start,0);let iterations=0;
  while(heap.length&&iterations++<limit){
    const id=pop();if(s.closed[id]===generation)continue;s.closed[id]=generation;
    if(id===end){const path=[];for(let p=end;p!==-1;p=s.previous[p])path.push(p);return path.reverse();}
    const x=id%width,z=Math.floor(id/width);
    for(let k=0;k<8;k++){
      if(!(edges[id]&(1<<k)))continue;
      const [dx,dz]=directions[k],next=id+dx+dz*width;
      if(s.closed[next]===generation||blocked?.[next]||dx&&dz&&(blocked?.[id+dx]||blocked?.[id+dz*width]))continue;
      const value=s.cost[id]+(dx&&dz?Math.SQRT2:1);
      if(s.seen[next]===generation&&value>=s.cost[next])continue;
      s.seen[next]=generation;s.cost[next]=value;s.previous[next]=id;
      const hx=Math.abs(x+dx-endX),hz=Math.abs(z+dz-endZ);
      push(next,value+Math.max(hx,hz)+(Math.SQRT2-1)*Math.min(hx,hz));
    }
  }
  return [];
}
