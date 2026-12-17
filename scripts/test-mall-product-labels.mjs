import test from 'node:test';
import assert from 'node:assert/strict';
import {productLabelContent} from '../public/kaubamaja3d/atrium/mall-product-labels.js';
import {sceneSignature,refreshCatalogMetadata} from '../public/kaubamaja3d/atrium/mall-catalog.js';
import {makeLayout} from '../public/kaubamaja3d/atrium/mall-layout.js';
const text=value=>value.replace(/\s/g,' ');

test('captions use the real euro price, valid discount and zero without inventing a missing price',()=>{
  assert.equal(text(productLabelContent({price:19.9}).price),'19,90 €');
  assert.equal(text(productLabelContent({price:0}).price),'0,00 €');
  const sale=productLabelContent({name:'  Käsitsi\n tehtud tass ',price:35,salePrice:29.5});
  assert.equal(sale.name,'Käsitsi tehtud tass');assert.equal(text(sale.price),'29,50 €');assert.equal(text(sale.previousPrice),'35,00 €');
  for(const price of[undefined,null,'',false,NaN,Infinity,-1,'35']){
    assert.equal(productLabelContent({price,salePrice:0}).price,'Hind lisamisel');
    assert.equal(productLabelContent({price,salePrice:0}).previousPrice,null);
  }
  for(const salePrice of[undefined,null,-1,35,36,Infinity])assert.equal(productLabelContent({price:35,salePrice}).previousPrice,null);
});

test('updated names and prices reach existing gallery objects without rebuilding the building',()=>{
  const stores=[{id:'shop',status:'open',name:'Pood',products:[{id:'p',name:'Tass',image:'tass.jpg',price:35,salePrice:29}]}];
  const layout=makeLayout(stores),frame=layout.shops[0].gallery[0],next=structuredClone(stores);
  Object.assign(next[0].products[0],{name:'Sinine tass',price:39,salePrice:30});
  assert.equal(sceneSignature(stores),sceneSignature(next));
  refreshCatalogMetadata(layout,next);
  assert.equal(layout.shops[0].gallery[0],frame);assert.deepEqual(frame.product,next[0].products[0]);
  delete next[0].products[0].salePrice;delete next[0].products[0].price;refreshCatalogMetadata(layout,next);
  assert.equal(frame.product.price,null);assert.equal(frame.product.salePrice,null);
  assert.equal(productLabelContent(frame.product).price,'Hind lisamisel');
});
