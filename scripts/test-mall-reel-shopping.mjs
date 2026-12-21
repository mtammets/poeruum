import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {shoppingPose} from '../public/kaubamaja3d/atrium/mall-shopping-motion.js'
import {makeBuildingLayout} from '../public/kaubamaja3d/atrium/mall-building.js'
import {MallSimulation} from '../public/kaubamaja3d/atrium/mall-simulation.js'
import {initBrowsing} from '../public/kaubamaja3d/atrium/mall-browsing.js'
import {walkable} from '../public/kaubamaja3d/atrium/mall-layout.js'
import {createReelShopping} from './visuals/mall-reel-shopping.mjs'

const distance=(a,b)=>Math.hypot(a.x-b.x,(a.y??0)-(b.y??0),a.z-b.z)
const actor={id:'gesture',seed:8,x:0,z:0,angle:0,scale:1.455,floorHeight:.065,moving:false,gaitStanding:true,gaitWeight:0}

test('one shopping gesture raises and lowers continuously, with bounded arm reach and no loop',()=>{
  for(const kind of['indicate','consider'])for(const side of[-1,1]){
    const a={...actor,shoppingAction:{kind,side,startedAt:10,duration:3,target:{x:side*2,y:2.1,z:3}}}
    assert.equal(shoppingPose(a,9.9),null);assert.equal(shoppingPose(a,10),null)
    const rest={left:{x:-.31,y:.78,z:0},right:{x:.31,y:.78,z:0}}
    let previous=rest,maximum=0
    for(let i=1;i<=360;i++){
      const pose=shoppingPose(a,10+i/120)||rest
      maximum=Math.max(maximum,pose.amount??0)
      for(const [key,handSide] of[['left',-1],['right',1]]){
        const shoulder={x:handSide*.195,y:1.245,z:0}
        assert(distance(pose[key],shoulder)<.52,'a hand stays within the physical arm length')
        assert(distance(pose[key],previous[key])<.025,'no jump at pickup, withdrawal or pose release')
        if(pose[key+'Elbow']){
          assert(distance(pose[key+'Elbow'],shoulder)<.31)
          assert(distance(pose[key],pose[key+'Elbow'])<.32)
        }
      }
      previous=pose
    }
    assert(maximum>.99);assert.equal(shoppingPose(a,13.2),null)
  }
})

test('shopping gestures yield to walking, seats, transport and coffee interactions',()=>{
  const a={...actor,shoppingAction:{kind:'indicate',startedAt:0,duration:3,target:{x:0,y:2,z:3}}}
  for(const state of[{gaitWeight:1,moving:true},{sit:1},{transport:'up'},{staff:'barista'},{coffeeAction:{kind:'handoff'}}])
    assert.equal(shoppingPose({...a,...state},1.2),null)
  assert.equal(shoppingPose(actor,1.2),null,'unrelated visitors keep their normal animation')
})

function fixture(){
  const plan=JSON.parse(fs.readFileSync(new URL('../public/kaubamaja3d/atrium/building-plan.json',import.meta.url)))
  const titles={moreamoreceramics:'Moreamoreceramics',wuulik:'Wuulik','by-riiberg':'by riiberg käsitööesemed'}
  const stores=plan.rooms.filter(r=>r.storeId).map(room=>{
    const key=room.role||(/room-/.test(room.id)&&room.x<0&&room.z>0?'wuulik':room.x>0&&room.z>0?'by-riiberg':room.id)
    const count=key==='moreamoreceramics'?19:key==='wuulik'?2:1
    return{id:room.storeId,status:'open',slug:key,name:titles[key]||key,
      products:Array.from({length:count},(_,i)=>({id:room.storeId+':'+i,name:'Item '+i}))}
  })
  const layout=makeBuildingLayout(plan,stores),sim=new MallSimulation(layout)
  const shop=name=>layout.shops.find(s=>s.name.toLowerCase().includes(name))
  const assignments=[['film:shopper:1',shop('moreamore'),4,1.095],['film:shopper:2',shop('moreamore'),8,1.406],
    ['film:shopper:3',shop('wuulik'),0,1.556],['film:shopper:4',shop('riiberg'),0,1.993],['film:shopper:5',shop('wuulik'),1,2.115]]
  for(const [id,store,index,speed] of assignments){
    const frame=store.gallery[index],a={id,seed:index,scale:1.455,radius:.56,...frame.spot,floorHeight:.065,
      phase:'in_store',inside:store.id,targetShop:store,focusProduct:frame,goal:frame.spot,path:[],until:Infinity,
      intent:{storeId:store.id,product:frame.product.id},sit:0,walked:0,walkVelocity:0,gaitWeight:0,gaitStanding:true,moving:false}
    initBrowsing(a,90);a.walkSpeed=speed;sim.actors.set(id,a)
  }
  sim.time=90
  return{layout,sim,shopping:createReelShopping(sim,layout)}
}

test('shop scenes contain a browsing walk, a gesture, a change of position and real door exits at both capture rates',()=>{
  const finishes=[]
  for(const fps of[30,240]){
    const {layout,sim,shopping}=fixture(),samples=[]
    for(let frame=1;frame<=18*fps;frame++){
      const time=90+frame/fps,before=new Map(sim.people.map(a=>[a.id,{...a}]))
      shopping.advance(time);sim.advance(1/fps,time*1000)
      for(const a of sim.people){
        assert(distance(a,before.get(a.id))<=a.walkSpeed/fps+.00001,'all travel is native walking, without a position jump')
        assert(walkable(layout,a.x,a.z,a.radius),'a shopper never cuts through a wall or display plinth')
      }
      if(frame%(fps/10)===0)samples.push({time,actors:sim.people.map(a=>({id:a.id,x:a.x,z:a.z,inside:a.inside,moving:a.moving,pose:shoppingPose(a,time)}))})
    }
    const track=(id,start,end)=>samples.filter(s=>s.time>=start&&s.time<=end).map(s=>s.actors.find(a=>a.id===id))
    const browsing=track('film:shopper:1',94,96.5)
    assert(distance(browsing[0],browsing.at(-1))>2,'the ceramic shopper visibly changes position during the shot')
    assert(track('film:shopper:2',94,96.5).filter(a=>a.pose?.amount>.3).length>=15,'the companion makes a complete visible gesture')
    const changing=track('film:shopper:5',96.5,99)
    assert(distance(changing[0],changing.at(-1))>.8)
    assert(changing.some(a=>a.pose?.kind==='consider'&&a.pose.amount>.3),'the moving shopper settles and examines the display')
    for(const [id,start,end] of[['film:shopper:3',96.5,99],['film:shopper:4',104.8,106.7]]){
      const exit=track(id,start,end)
      assert(exit[0].inside,`${id} begins inside the shop`)
      assert(exit.some(a=>!a.inside),`${id} crosses the actual doorway during the shot`)
      assert(distance(exit[0],exit.at(-1))>2)
    }
    finishes.push(sim.people.map(a=>({id:a.id,x:a.x,z:a.z})))
  }
  for(const a of finishes[0])assert(distance(a,finishes[1].find(b=>b.id===a.id))<.08,'shutter subsampling does not change the shopping story')
})
