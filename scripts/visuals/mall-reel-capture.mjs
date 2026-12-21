/* global window, document, requestAnimationFrame */
import { createMallRenderer } from '/kaubamaja3d/atrium/mall-renderer.js'
import { makeBuildingLayout } from '/kaubamaja3d/atrium/mall-building.js'
import { buildInterior } from '/kaubamaja3d/atrium/mall-interior.js'
import { createLedRest } from '/kaubamaja3d/atrium/mall-led-rest.js'
import { MallSimulation } from '/kaubamaja3d/atrium/mall-simulation.js'
import { MallCaretaker } from '/kaubamaja3d/atrium/mall-caretaker.js'
import { MallStaff } from '/kaubamaja3d/atrium/mall-staff.js'
import { MallCleaningRobot } from '/kaubamaja3d/atrium/mall-cleaning-robot.js'
import { createCleaningRobot } from '/kaubamaja3d/atrium/mall-cleaning-robot-view.js'
import { createPeople } from '/kaubamaja3d/atrium/mall-people.js'
import { cinematicShot } from '/kaubamaja3d/atrium/mall-cinema.js'
import { exteriorLedView } from '/kaubamaja3d/atrium/mall-led-view.js'
import { ensurePoeruumFont, POERUUM_BRAND, POERUUM_LOGO_PATHS } from '/kaubamaja3d/atrium/poeruum-brand.js'
import { REEL, makeReelPlan, reelClipAt, reelWorldTime, editPose, EDIT_SHOTS } from './mall-reel.mjs'
import { visualPosition } from '/kaubamaja3d/atrium/mall-leisure.js'
import { gaitProfile, gaitPhase, actorFootPose } from '/kaubamaja3d/atrium/mall-gait.js'
import { readingMotion } from '/kaubamaja3d/atrium/mall-cafe-reading.js'
import { createReelLogo } from './mall-reel-logo.mjs'
import { createReelActivity, REEL_ACTIVITY } from './mall-reel-activity.mjs'
import { ShotVisibility } from '/kaubamaja3d/atrium/mall-visibility.js'
import { shopSignFaces } from '/kaubamaja3d/atrium/mall-shopfront.js'
import { shoppingPose } from '/kaubamaja3d/atrium/mall-shopping-motion.js'
import { Vector3 } from '/kaubamaja3d/vendor/three.module.min.js'

window.__mallReel = { ready: false }
const nextPaint = () => new Promise(resolve => requestAnimationFrame(resolve))
const snapshot = await fetch('/mall-reel-catalog.json').then(response => response.json())
const quality = {
  current: { pixels: REEL.width * REEL.height, cacheBytes: 192 * 1024 * 1024,
    antialias: true, posterWidth: 1536, artworkScale: 1, revision: 0 },
  reset() {}, observe() { return false }, failure() { throw Error('Export GPU allocation failed') },
}
const stage = createMallRenderer(document.getElementById('screen'), { quality })
const layout = makeBuildingLayout(snapshot.building, snapshot.stores), rest = createLedRest()
const doors = await buildInterior(stage, layout, rest)
const simulation = new MallSimulation(layout, () => {}, { cafe: true })
const caretaker = new MallCaretaker(), staff = new MallStaff({ lift: simulation.lift, cafe: simulation.cafe })
const robot = new MallCleaningRobot(), robotView = createCleaningRobot(stage.life), people = createPeople(stage.life)
caretaker.setLayout(layout); staff.setLayout(layout); robot.setLayout(layout)
simulation.ambientObstacles = [robot.actor, ...staff.actors, ...(layout.info ? [layout.info.attendant] : [])]
const activity = createReelActivity(simulation, layout, snapshot.epoch)
activity.advance(0)
for (let frame = 1; frame <= REEL_ACTIVITY.warmupSeconds * REEL.fps; frame++) advanceWorld(1 / REEL.fps, frame / REEL.fps)
doors.startProducts()
const loadedAt = performance.now()
while (true) {
  doors.prepareProducts(); doors.updateProducts(performance.now() / 1000)
  const images = doors.productImages
  if (!images.pending && images.applied === images.total && doors.panorama.ready) break
  if (performance.now() - loadedAt > 90000) throw Error(`Film assets did not load: ${JSON.stringify({ images, panorama: doors.panorama })}`)
  await nextPaint()
}
await ensurePoeruumFont(); await document.fonts.ready
if (doors.productImages.failed) throw Error(`${doors.productImages.failed} product photographs failed to load`)
const plan = makeReelPlan(cinematicShot)
const canvas = document.getElementById('output'); canvas.width = REEL.width; canvas.height = REEL.height
const ctx = canvas.getContext('2d', { alpha: false })
const roofArtwork = stage.life.getObjectByName('Exterior roof LED')?.material.uniforms
if (!roofArtwork?.artwork.value.image) throw Error('The original roof logo is unavailable')
const logo = createReelLogo({ artwork: roofArtwork.artwork.value.image, bounds: roofArtwork.brandBounds.value,
  brand: POERUUM_BRAND, paths: POERUUM_LOGO_PATHS, width: REEL.width, height: REEL.height })
let lastTime = 0, lastWorldTime = REEL_ACTIVITY.warmupSeconds, lastVideoTime = -1
doors.setPlayback(true); rest.setPlayback(true)

function pose(t) {
  const clip = reelClipAt(plan, t), p = editPose(t)
  // Keep the original renderer unstarted: setShot then only sets the projection.
  // Draw the complete geometry for every exported frame, bypassing web caches.
  const shot = { ...clip.shot, id: `${clip.shot.id}:${t}`, x: p.aim[0], height: p.aim[1], z: p.aim[2],
    offset: p.eye.map((value, i) => value - p.aim[i]), fov: p.fov, space:p.space }
  delete shot.cinema
  stage.setShot(shot)
}
function advanceWorld(dt, worldTime) {
  activity.advance(worldTime)
  simulation.advance(dt, snapshot.epoch + worldTime * 1000)
  caretaker.advance(dt, simulation.people)
  staff.advance(dt, simulation.people, [robot.actor])
  robot.advance(dt, [...simulation.people, ...staff.actors])
}
function advance(dt, worldTime) {
  advanceWorld(dt, worldTime)
  rest.update(dt, { interior: !exteriorLedView(stage.shot) })
  doors.update(simulation, dt, worldTime)
}
async function seekVideos(t) {
  for (const video of window.__mallReelVideos || []) {
    if (!video.src) continue
    if (video.readyState < 2) await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Facade video did not load')), 20000)
      video.addEventListener('loadeddata', () => { clearTimeout(timer); resolve() }, { once: true })
      video.addEventListener('error', () => { clearTimeout(timer); reject(Error('Facade video failed')) }, { once: true })
    })
    const target = t % video.duration
    if (Math.abs(video.currentTime - target) > .0001) await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Facade video seek timed out')), 10000)
      video.addEventListener('seeked', () => { clearTimeout(timer); resolve() }, { once: true })
      video.currentTime = target
    })
  }
  lastVideoTime = t
}
async function expose(t) {
  if (t < lastTime - .00001) throw Error('Export time must advance monotonically; reload before replay')
  const clip = reelClipAt(plan, t)
  pose(t)
  const worldTime = reelWorldTime(clip, t)
  if (worldTime < lastWorldTime - .00001) throw Error('Scene time cannot move backwards at a cut')
  for (let cursor = lastWorldTime; cursor < worldTime - .000001;) {
    const dt = Math.min(1 / REEL.fps, worldTime - cursor); cursor += dt; advance(dt, cursor)
  }
  lastTime = t; lastWorldTime = worldTime
  doors.update(simulation, 0, worldTime)
  const mediaTime = Math.floor((worldTime - REEL_ACTIVITY.warmupSeconds) * REEL.fps) / REEL.fps
  if (lastVideoTime !== mediaTime) await seekVideos(mediaTime)
  doors.update(simulation, 0, worldTime)
  people.draw([...simulation.people, caretaker.actor, layout.info?.attendant, ...staff.actors].filter(Boolean), worldTime)
  robotView.draw(robot.actor)
  stage.life.traverse(object => {
    for (const uniform of Object.values(object.material?.uniforms || {})) if (uniform.value?.isVideoTexture) uniform.value.needsUpdate = true
  })
  stage.renderer.setRenderTarget(null); stage.renderer.setViewport(0, 0, REEL.width, REEL.height); stage.renderer.clear()
  stage.renderer.render(stage.architecture, stage.camera); stage.renderer.render(stage.life, stage.camera)
  const error = stage.renderer.getContext().getError()
  if (error) throw Error(`WebGL error ${error} at ${t.toFixed(3)}s`)
}
async function render(t, samples=1) {
  const clip=reelClipAt(plan,t),exposure=REEL.shutterAngle/360/REEL.fps
  // Integrate real camera and actor motion over a short shutter opening.
  // No optical-flow interpolation, repeated poses or artificial slow motion.
  for(let sample=0;sample<samples;sample++){
    const moment=samples===1?t:Math.min(clip.end-.000001,t+(sample+.5)/samples*exposure)
    await expose(moment)
    ctx.globalAlpha=1/(sample+1)
    ctx.drawImage(stage.renderer.domElement,0,0,REEL.width,REEL.height)
  }
  ctx.globalAlpha=1
  if(clip.overlay==='logo')logo.draw(ctx,t-clip.start)
  return canvas.toDataURL('image/png').split(',')[1]
}
window.__mallReel = { ready: true, render, plan,
  async inspectFlight() {
    const solids=new ShotVisibility(),geometries=[]
    stage.staticRoot.updateMatrixWorld(true)
    stage.staticRoot.traverse(object=>{
      if(!object.isMesh||Array.isArray(object.material))return
      const geometry=object.geometry.clone().applyMatrix4(object.matrixWorld)
      geometries.push(geometry);solids.add(geometry,object.material,object.userData)
    })
    await solids.prepareAsync(nextPaint)
    const collisions=[],offsets=[[0,0,0],[.12,0,0],[-.12,0,0],[0,.12,0],[0,-.12,0],[0,0,.12],[0,0,-.12]]
    for(const clip of EDIT_SHOTS)for(let frame=1;frame<=Math.round((clip.end-clip.start)*60);frame++){
      const t=clip.start+frame/60,a=editPose(t-1/60,clip).eye,b=editPose(t,clip).eye
      const direction=new Vector3(...b).sub(new Vector3(...a)),length=direction.length();direction.normalize()
      for(const offset of offsets){
        solids.ray.ray.origin.set(...a.map((v,i)=>v+offset[i]));solids.ray.ray.direction.copy(direction)
        solids.ray.near=0;solids.ray.far=length
        if(solids.blocked(solids.root)){collisions.push({clip:clip.id,seconds:t,eye:b,offset});break}
      }
    }
    geometries.forEach(geometry=>geometry.dispose())
    return {radius:.12,samples:REEL.seconds*60,shots:EDIT_SHOTS.length,cutsSkipped:true,collisions}
  },
  observe() {
    const eye = stage.camera.position.toArray()
    const actors = [...simulation.people, caretaker.actor, layout.info?.attendant, ...staff.actors].filter(Boolean)
    const nearest = actors.map(actor => ({ id: actor.id, x: actor.x, z: actor.z,
      distance: Math.hypot(eye[0] - actor.x, eye[1] - ((actor.floorHeight ?? .065) + 1.2), eye[2] - actor.z) }))
      .sort((a, b) => a.distance - b.distance)[0]
    return { eye,panorama:doors.panorama,shops:layout.shops.filter(s=>s.status==='open').map(s=>({id:s.id,name:s.name,faces:shopSignFaces(s).map(face=>({...face,screen:stage.project(face.x,4.82,face.z).toArray(),facingCamera:Math.sin(face.angle)*(eye[0]-face.x)+Math.cos(face.angle)*(eye[2]-face.z)}))})),clip:reelClipAt(plan,lastTime).id,worldTime:lastWorldTime, lift:{...simulation.lift.state}, entryOpen:simulation.entryOpen, nearestActor: nearest, activity: actors.map(actor => ({
      id: actor.id, x: actor.x, z: actor.z, floor: actor.floorHeight ?? .065,
      angle:actor.angle, speed:actor.walkSpeed ?? actor.speed, wardrobe:actor.wardrobeIndex,
      gait:{...gaitProfile(actor),currentPhase:gaitPhase(actor),standing:actor.gaitStanding,feet:[actorFootPose(actor,-1),actorFootPose(actor,1)]},
      coffeeAction:actor.coffeeAction?{kind:actor.coffeeAction.kind,age:actor.coffeeAction.age,handoffAge:actor.coffeeAction.handoff?.age}:null,
      shopping:shoppingPose(actor,lastWorldTime),inside:actor.inside,goal:actor.goal,walked:actor.walked,
      reading:readingMotion(actor,lastWorldTime),leisureAt:actor.leisureAt,
      moving: actor.moving, phase: actor.phase, transport: actor.transport, leisure:actor.leisure,
      facingCamera:(Math.sin(actor.angle)*(eye[0]-actor.x)+Math.cos(actor.angle)*(eye[2]-actor.z))/Math.max(.001,Math.hypot(eye[0]-actor.x,eye[2]-actor.z)),
      screen: stage.project(visualPosition(actor).x, (actor.floorHeight ?? .065) + 1.2, visualPosition(actor).z).toArray(),
      visibility:stage.visibility(stage.shot,actor),
    })), coffee: staff.orders?.phase,
      extraction: staff.orders?.cup ? {fill:staff.orders.cup.fill,flow:staff.orders.cup.flow,owner:staff.orders.cup.owner} : null }
  },
  metadata: { ...REEL, images: doors.productImages, shops: layout.shops.map(s => ({ id: s.id, name: s.name, products: s.gallery.length })),
    bounds: { left: layout.left, right: layout.right, back: layout.back, entrance: layout.entrance.z },
    renderer: `Full geometry; native portrait camera; MSAA; ${REEL.shutterSamples} temporal samples over a ${REEL.shutterAngle}-degree shutter`,
    exposure: stage.renderer.toneMappingExposure, outro: logo.metadata, activity: activity.metadata,edit:EDIT_SHOTS,
    branding: 'Original logo artwork animated transparently over moving mall footage' },
}
