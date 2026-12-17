import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {joinedRectangles} from '../public/kaubamaja3d/atrium/mall-upper-layout.js';
import {buildMallRoof,roofLayout} from '../public/kaubamaja3d/atrium/mall-upper-architecture.js';
import {buildUpperLevel,UPPER_TOP} from '../public/kaubamaja3d/atrium/mall-upper-level.js';
import {cafeAtriumBounds,cafeAtriumHeight} from '../public/kaubamaja3d/atrium/mall-cafe-atrium.js';
import {ceilingLayout} from '../public/kaubamaja3d/atrium/mall-ceiling-layout.js';
import {makeNordicLandscape,snowPosition} from '../public/kaubamaja3d/atrium/mall-landscape-layout.js';

const layout=n=>makeLayout(Array.from({length:n},(_,i)=>({id:'s'+i,status:'open',products:[]})));
const area=rs=>rs.reduce((sum,r)=>sum+(r.x1-r.x0)*(r.z1-r.z0),0);
const overlap=(a,b)=>Math.max(0,Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0))*Math.max(0,Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0));

test('sloping cafe roof joins the original roofline and replaces its low glass and LED',()=>{
  for(const n of[0,6,14,24,60]){
    const l=layout(n),roof=roofLayout(l),a=roof.atrium,ceiling=ceilingLayout(l);
    assert.equal(cafeAtriumHeight(l.cafe,a.z1),UPPER_TOP);
    assert.ok(a.height-UPPER_TOP<=3.81,'rear rise stays subordinate to the existing building');
    assert.ok(a.height-l.cafe.floor>9,'rear windows retain generous height');
    assert.ok(roof.skylights.every(r=>overlap(r,a)===0),'no old roof crosses the open cafe');
    assert.ok(ceiling.panes.every(r=>overlap(r,a)===0),'no LED floats below the new roof');
    assert.ok(Math.abs(area(roof.skylights)+area([a])-area(joinedRectangles(l.upper.shell.rectangles)))<1e-6);
    const panes=[];buildMallRoof(l,{box(){},glassPanel(...p){panes.push(p);}});
    const sloping=panes.filter(p=>Math.abs(p[7]-Math.PI/2)>.001);assert.equal(sloping.length,(a.xAxes.length-1)*3);
    for(const [x,y,z,w,h,,kind,rx] of sloping){
      assert.equal(kind,'upper');assert.ok(x-w/2>a.x0&&x+w/2<a.x1);
      for(const side of[-1,1]){
        const zz=z+Math.sin(rx)*h/2*side,yy=y+Math.cos(rx)*h/2*side;
        assert.ok(zz>a.z0&&zz<a.z1);
        assert.ok(Math.abs(yy-cafeAtriumHeight(l.cafe,zz)-.13)<1e-7,'glass follows the roof pitch');
      }
    }
  }
});

test('tapered side glazing meets the sloped frame and never closes a ground-level circulation route',()=>{
  for(const n of[0,14,24]){
    const l=layout(n),panes=[];
    buildUpperLevel(l,{box(){},glassPanel(...p){panes.push(p);}});
    const tapered=panes.filter(p=>p[8]);assert.ok(tapered.length>0);
    for(const p of tapered){
      const points=p[8];assert.equal(points.length,4);
      assert.ok(points.flat().every(Number.isFinite));
      assert.ok(points.every(v=>v[1]>5.4));
      for(const v of points.slice(2))assert.ok(Math.abs(v[1]-(cafeAtriumHeight(l.cafe,v[2])-.11))<1e-7);
      assert.equal(points[0][1],points[1][1]);
      assert.ok(points[2][1]>=points[1][1]&&points[3][1]>=points[0][1]);
    }
  }
});

test('wind-blown overhead snow remains above the raised roof including at its edge',()=>{
  for(const n of[0,14,24]){
    const l=layout(n),a=cafeAtriumBounds(l.cafe),{snow}=makeNordicLandscape(l);let checked=0;
    for(const flake of snow.overhead)for(let time=0;time<240;time+=3){
      const p=snowPosition(snow,flake,time);
      if(p.x>=a.x0&&p.x<=a.x1&&p.z>=a.z0&&p.z<=a.z1){
        assert.ok(p.y>cafeAtriumHeight(l.cafe,p.z)+.13,'a flake entered the cafe');checked++;
      }
    }
    assert.ok(checked>0);
  }
});
