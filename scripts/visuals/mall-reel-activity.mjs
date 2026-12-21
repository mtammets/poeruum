// Staged visitors for the local film export only. No live presence or analytics.
// Blocking happens before the first exposure. During the take every guest uses
// native routing, collision avoidance, individual gait and unscaled time.
import {createReelShopping} from './mall-reel-shopping.mjs'
export const REEL_ACTIVITY = Object.freeze({ warmupSeconds: 90, visitorCount: 20 })

export function createReelActivity(simulation, layout, epoch) {
  const shops = layout.shops.filter(shop => shop.status === 'open' && shop.gallery.length)
  const ceramics = shops.find(shop => shop.corner) || shops[0]
  const tenant = name => shops.find(shop => shop.name.toLowerCase().includes(name)) || shops[0]
  const shopping = (shop, product = 0) => ({ storeId: shop.id, productId: shop.gallery[product % shop.gallery.length].product.id })
  const cast = [
    { id: 'film:coffee:1', at: 0, reading: true, wardrobe: 0, purpose: 'Ajaleht ja kohv' },
    { id: 'film:shopper:1', at: 6, ...shopping(ceramics, 4), wardrobe: 10, purpose: 'Keraamika valimine' },
    { id: 'film:coffee:2', at: 38, reading: true, wardrobe: 1, purpose: 'Kohvi tellimine' },
    { id: 'film:gallery:1', at: 12, tour: true, wardrobe: 3, purpose: 'Ülakorruse galeriiring' },
    { id: 'film:shopper:2', at: 16, ...shopping(ceramics, 8), wardrobe: 5, purpose: 'Käsitöökeraamika vaatamine' },
    { id: 'film:coffee:3', at: 60, wardrobe: 2, device:'mobile', purpose: 'Telefonipaus aatriumis' },
    { id: 'film:shopper:3', at: 24, ...shopping(tenant('wuulik')), wardrobe: 11, purpose: 'Rõivapoe külastus' },
    { id: 'film:shopper:4', at: 28, ...shopping(tenant('riiberg')), wardrobe: 8, purpose: 'Käsitööesemete valimine' },
    { id: 'film:visitor:1', at: 30, wardrobe: 7, device: 'mobile', purpose: 'Vaateaknad ja telefonipaus' },
    { id: 'film:information', at: 34, support: true, wardrobe: 4, purpose: 'Küsimus infolauas' },
    { id: 'film:gallery:2', at: 38, tour: true, wardrobe: 6, purpose: 'Ülakorruse vaade' },
    { id: 'film:visitor:2', at: 42, wardrobe: 9, device: 'desktop', purpose: 'Jalutamine ja istumispaus' },
    { id: 'film:shopper:5', at: 44, ...shopping(tenant('wuulik'),1), wardrobe: 0, purpose: 'Rõivapoe külastus' },
    { id: 'film:visitor:3', at: 49, wardrobe: 10, purpose: 'Kaubamajaga tutvumine' },
    { id: 'film:gallery:3', at: 52, tour: true, via: 'lift', wardrobe: 7, purpose: 'Liftiga ülakorrusele' },
    { id: 'film:shopper:6', at: 55, ...shopping(tenant('argentum')), wardrobe: 3, purpose: 'Ehete vaatamine' },
    { id: 'film:visitor:4', at: 60, wardrobe: 5, purpose: 'Vaateakendega tutvumine' },
    { id: 'film:visitor:5', at: 67, wardrobe: 8, purpose: 'Rahulik jalutuskäik' },
    { id: 'film:visitor:6', at: 74, wardrobe: 11, purpose: 'Saabumine' },
    { id: 'film:visitor:7', at: 56, wardrobe: 6, purpose: 'Vaateakende vaatamine' },
  ]
  const blocking = [
    ['film:visitor:1',[-10,4],[-7,6.5]],
    ['film:visitor:2',[-8,8],[-6.5,6.5]],
    ['film:visitor:3',[10,4],[14,1]],
    ['film:visitor:4',[-7,-3],[-10,2]],
    ['film:visitor:5',[-14,-4],[-18,-8]],
    ['film:visitor:7',[-3,7],[-7,8]],
    ['film:coffee:3',[2,-7],[-1,-10.5]],
  ]
  const blocked = new Set()
  let coffeeBlocked = false
  const stamp = seconds => new Date(epoch + seconds * 1000).toISOString()
  const touring = new Set()
  const shoppingActions=createReelShopping(simulation,layout)
  let nextFeed = 0
  function advance(seconds) {
    if (seconds >= nextFeed) {
      nextFeed = Math.floor(seconds) + 1
      simulation.observe({ server_time: stamp(seconds), events: [], stores: [],
        visitors: cast.filter(guest => seconds >= guest.at).map(guest => ({
          id: guest.id, active: true, entered_at: stamp(guest.at), activity_at: stamp(guest.at),
          seen_at: stamp(seconds), store_id: guest.storeId || null, product_id: guest.productId || null,
          device_type: guest.device || null, support_active: guest.support === true,
          reading_active: guest.reading === true,
        })) })
    }
    cast.forEach(guest=>{const actor=simulation.actors.get(guest.id);if(actor)actor.wardrobeIndex=guest.wardrobe;})
    if(seconds>=80&&!coffeeBlocked){
      const actor=simulation.actors.get('film:coffee:2')
      if(actor?.cafeVisit){
        if(seconds>=REEL_ACTIVITY.warmupSeconds)throw Error('Coffee blocking must precede the take')
        Object.assign(actor,{x:16.8,z:-12.7,floorHeight:layout.cafe.floor,transport:null,path:[],walkVelocity:0,gaitWeight:0,moving:false,angle:-Math.PI/2})
        simulation.cafe.arrive(actor,1);coffeeBlocked=true
      }
    }
    if(seconds>=80)for(const [id,position,destination] of blocking){
      const actor=simulation.actors.get(id)
      if(!actor||blocked.has(id))continue
      if(seconds>=REEL_ACTIVITY.warmupSeconds)throw Error(`Film blocking must precede the take: ${id}`)
      Object.assign(actor,{x:position[0],z:position[1],sit:0,seat:null,leisure:null,phase:'browsing',path:[],inside:false,
        walkVelocity:0,gaitWeight:0,moving:false,angle:Math.atan2(destination[0]-position[0],destination[1]-position[1])})
      const goal={x:destination[0],z:destination[1]}
      actor.lookAt={x:destination[0]+1,z:destination[1]}
      simulation.send(actor,goal,'looking');blocked.add(id)
    }
    for (const guest of cast.filter(guest => guest.tour && !touring.has(guest.id))) {
      const actor = simulation.actors.get(guest.id)
      if (actor && actor.phase !== 'entering' && simulation.cafe.visit(actor, { tour: true, via: guest.via || 'escalator' })) touring.add(guest.id)
    }
    shoppingActions.advance(seconds)
  }
  return { advance, metadata: { ...REEL_ACTIVITY, source: 'Local film cast', nativeMovement: true, cast,blocking,
    coffeeBlocking:{at:80,position:[16.8,layout.cafe.floor,-12.7]},shoppingCues:shoppingActions.cues } }
}
