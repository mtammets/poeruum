import test from 'node:test';
import assert from 'node:assert/strict';
import {cinematicTour,cinemaPose,cinemaSources} from '../public/kaubamaja3d/atrium/mall-cinema.js';
import {makeLayout,walkable} from '../public/kaubamaja3d/atrium/mall-layout.js';

const tenants=['urgits','argentum-estonicum','kruk-kruk','moreamoreceramics','wuulik','riiberg'];
const catalogue=n=>Array.from({length:n},(_,i)=>({id:'s'+i,slug:tenants[i]||'store-'+i,status:'open',products:[]}));

test('every open shop receives frontage and interior coverage, including each wing and the L-shaped boutique',()=>{
  for(const count of[6,14,24]){
    const stores=catalogue(count);stores.push({id:'vacant',status:'construction',products:[]});
    const layout=makeLayout(stores),shots=cinematicTour(layout),shops=shots.filter(s=>s.storeId);
    assert.equal(shops.length,count*2);
    for(const store of stores.filter(s=>s.status==='open')){
      const views=shops.filter(s=>s.storeId===store.id);
      assert.equal(views.length,2,store.slug);assert.equal(views.filter(s=>s.interior).length,1);
      assert.equal(views[0].interior,undefined);assert.equal(views[1].interior,true);
      for(const view of views)for(const source of cinemaSources(view)){
        assert.equal(source.storeId,store.id);assert.equal(source.interior,view.interior);
      }
    }
    assert.ok(!shops.some(s=>s.storeId==='vacant'));
  }
});

test('shop cameras stay within usable floor space for the full ride without crossing fixtures or shop walls',()=>{
  for(const count of[6,14,24]){
    const layout=makeLayout(catalogue(count));
    for(const shot of cinematicTour(layout).filter(s=>s.storeId))for(let i=0;i<=100;i++){
      const {eye:[x,y,z]}=cinemaPose(shot,shot.duration*i/100);
      assert.ok(walkable(layout,x,z,.18),shot.id+' at '+i+'%');
      assert.ok(y>=1.8&&y<=3.2,shot.id+' remains below the shop ceiling');
    }
  }
});

test('a shop follows the opening building view, with later chapters distributed through the film',()=>{
  const layout=makeLayout(catalogue(6)),shots=cinematicTour(layout);
  const base=cinematicTour({...layout,shops:layout.shops.map(s=>({...s,status:'construction'}))});
  assert.deepEqual(shots.filter(s=>!s.storeId),base);
  assert.equal(shots[0].id,'scenery:building');
  assert.equal(shots.findIndex(s=>s.storeId),1);
  assert.ok(shots[0].duration<=5.5,'the opening brings a shop into view promptly, including preparation');
  assert.ok(shots.filter(s=>s.storeId).every(s=>s.duration>=4&&s.duration<=4.5),'shop names and products retain readable holds');
  assert.equal(shots.at(-1).id,'scenery:facade');
  const starts=shots.flatMap((s,i)=>s.storeId&&!s.interior?[i]:[]);
  assert.equal(starts.length,6);
  for(let i=1;i<starts.length;i++)assert.ok(starts[i]-starts[i-1]>2,'architecture separates the shop chapters');
});
