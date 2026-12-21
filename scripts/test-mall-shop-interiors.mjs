import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout,toLocal,walkable} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {galleryWalls,shopGallery,FRAME_EDGE,FRAME_DEPTH,FRAME_CLEARANCE,WALL_SKIM,GALLERY_CENTER} from '../public/kaubamaja3d/atrium/mall-gallery-layout.js';
import {buildFacade} from '../public/kaubamaja3d/atrium/mall-facade.js';
import {buildFinishedWall,buildProductFrame,SHOP_FINISH} from '../public/kaubamaja3d/atrium/mall-shop-fitout.js';
import {productLabelSize} from '../public/kaubamaja3d/atrium/mall-product-labels.js';

const products=n=>Array.from({length:n},(_,i)=>({id:'p'+i}));
const near=(a,b)=>Math.abs(a-b)<1e-7;
function audit(shop){
  const frames=shopGallery(shop),walls=new Map(galleryWalls(shop).map(w=>[w.id,w]));
  assert.deepEqual(frames.map(f=>f.product.id),shop.products.map(p=>p.id),'no product missing or duplicated');
  for(const f of frames){
    const w=walls.get(f.wall),nx=Math.sin(w.rotation),nz=Math.cos(w.rotation);
    const along=(f.localX-w.x)*nz-(f.localZ-w.z)*nx;
    assert.ok(Math.abs(along)+(f.width+2*FRAME_EDGE)/2<=w.length/2+1e-6,'frame crosses a wall end');
    const depth=(f.localX-w.x)*nx+(f.localZ-w.z)*nz;
    assert.ok(near(depth-FRAME_DEPTH,w.thickness/2+WALL_SKIM+FRAME_CLEARANCE),'frame mounted against its finished wall');
    assert.ok(f.y-f.height/2-FRAME_EDGE>.6&&f.y+f.height/2+FRAME_EDGE<4.5,'frame clears floor and cornice');
    const label=productLabelSize(f.width),bottom=f.y-f.height/2-FRAME_EDGE-label.gap-label.height;
    assert.ok(bottom>SHOP_FINISH.skirtingTop+.2,'caption meets the floor trim');
    for(const lower of frames.filter(g=>g.wall===f.wall&&g.y<f.y)){
      assert.ok(bottom-lower.y-lower.height/2-FRAME_EDGE>=.239999,'caption overlaps the photograph below');
    }
    const local=toLocal(shop,f.x,f.z);assert.ok(near(local.x,f.localX)&&near(local.z,f.localZ));
    const neighbors=frames.filter(g=>g!==f&&g.wall===f.wall&&near(g.y,f.y));
    for(const g of neighbors)assert.ok(Math.hypot(g.x-f.x,g.z-f.z)-(f.width+g.width)/2-2*FRAME_EDGE>=.239999,'frames overlap or lose their common gap');
  }
  for(const w of walls.values()){
    const wallFrames=frames.filter(f=>f.wall===w.id),ys=[...new Set(wallFrames.map(f=>f.y))];
    for(const y of ys){
      const row=wallFrames.filter(f=>near(f.y,y)),along=row.map(f=>(f.localX-w.x)*Math.cos(w.rotation)-(f.localZ-w.z)*Math.sin(w.rotation));
      assert.ok(near(Math.min(...along)+Math.max(...along),0),'partial row is not centered');
    }
  }
  return frames;
}

test('one to eighty products fit fixed rooms and the L-shaped boutique without overlaps, floating mounts or off-center rows',()=>{
  for(const corner of[false,true])for(const count of Array.from({length:81},(_,i)=>i)){
    const layout=makeLayout([{id:'s',slug:corner?'moreamoreceramics':'ordinary',status:'open',products:products(count)}]);
    const shop=layout.shops[0];if(!corner)shop.depth=5.1;
    for(const angle of corner?[0]:[0,Math.PI/2,-Math.PI/2,Math.PI]){
      shop.angle=angle;
      for(const f of audit(shop)){
        // The fixed room's navigation bounds are evaluated in local space.
        const p=toLocal(shop,f.spot.x,f.spot.z);
        if(!corner)assert.ok(Math.abs(p.x)<2.54&&p.z> -shop.depth+.76&&p.z<-.65,'visitor cannot reach the photograph');
        else assert.ok(walkable(layout,f.spot.x,f.spot.z),'corner browsing spot is blocked');
      }
    }
  }
});

test('the current six shops share one eye-level row and the ceramic gallery uses both solid walls',()=>{
  const counts=[1,1,1,21,2,1],roles=['urgits','argentum-estonicum','kruk-kruk','moreamoreceramics'];
  const layout=makeLayout(counts.map((n,i)=>({id:'s'+i,slug:roles[i],status:'open',products:products(n)})));
  assert.equal(layout.shops.flatMap(s=>s.gallery).length,27);
  for(const s of layout.shops)for(const f of audit(s))assert.equal(f.y,GALLERY_CENTER);
  assert.deepEqual(layout.shops[3].gallery.reduce((a,f)=>(a[f.wall]=(a[f.wall]||0)+1,a),{}),{rear:11,west:10});
  assert.ok(layout.shops[3].gallery.at(-1).spot.z>-10,'gallery continues to the end of the second arm');
});

test('adding products to the nineteen-product corner gallery keeps one row while readable frames still fit',()=>{
  for(const count of[19,20,21,22]){
    const shop=makeLayout([{id:'s',slug:'moreamoreceramics',status:'open',products:products(count)}]).shops[0];
    const frames=audit(shop);
    assert.equal(new Set(frames.map(f=>f.y)).size,1);
    assert.equal(frames[0].y,GALLERY_CENTER);
    assert.ok(frames.every(f=>f.width>=.9));
    assert.equal(new Set(frames.map(f=>f.product.id)).size,count);
  }
});

test('exterior cladding cannot penetrate the neighboring shop interiors, including the 22 cm separations',()=>{
  const layout=makeLayout(Array.from({length:14},(_,i)=>({id:'s'+i,slug:['urgits','argentum-estonicum','kruk-kruk','moreamoreceramics'][i],status:'open',products:products(i===3?19:1)})));
  const boxes=[];
  buildFacade(layout,{band(){},box(x,y,z,w,h,d,c,ry=0){if(y+h/2>.4&&y-h/2<4.4)boxes.push({x,y,z,w,h,d,c,ry});}});
  for(const shop of layout.shops)for(const b of boxes){
    const corners=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([u,v])=>({x:b.x+u*b.w/2*Math.cos(b.ry)+v*b.d/2*Math.sin(b.ry),z:b.z-u*b.w/2*Math.sin(b.ry)+v*b.d/2*Math.cos(b.ry)}));
    const points=shop.corner?corners:corners.map(p=>toLocal(shop,p.x,p.z));
    const rooms=shop.corner?shop.corner.rectangles.map(r=>({x0:r.x0+.12,x1:r.x1-.12,z0:r.z0+.12,z1:r.z1-.12})):[{x0:-3.09,x1:3.09,z0:-shop.depth+.11,z1:-.27}];
    for(const r of rooms){
      const dx=Math.min(r.x1,Math.max(...points.map(p=>p.x)))-Math.max(r.x0,Math.min(...points.map(p=>p.x)));
      const dz=Math.min(r.z1,Math.max(...points.map(p=>p.z)))-Math.max(r.z0,Math.min(...points.map(p=>p.z)));
      assert.ok(dx<.001||dz<.001,`${shop.slug||shop.id}: foreign facade ${JSON.stringify(b)}`);
    }
  }
});

test('wall finishes meet the floor and ceiling, and the print is separated from its mounting back',()=>{
  const materials={wall:'wall',trim:'trim',cornice:'cornice',frame:'frame',backing:'backing'},boxes=[];
  const box=(x,y,z,w,h,d,c)=>boxes.push({x,y,z,w,h,d,c});
  buildFinishedWall({x:0,z:-5.18,length:6.5,normal:[0,1],trimStart:.172,trimEnd:.172},{box,materials});
  const base=boxes.find(b=>b.c==='trim');assert.ok(near(base.y-base.h/2,SHOP_FINISH.floor));
  assert.ok(boxes.some(b=>b.c==='cornice'&&near(b.y+b.h/2,SHOP_FINISH.ceiling)));
  const f=shopGallery({x:0,z:0,angle:0,depth:5.18,products:products(1)})[0];
  boxes.length=0;buildProductFrame(f,{box,materials});
  const back=boxes.find(b=>b.c==='backing');assert.ok(back.z+back.d/2<f.localZ-.03,'print intersects its backing');
  assert.equal(boxes.filter(b=>b.c==='frame').length,4);
});
