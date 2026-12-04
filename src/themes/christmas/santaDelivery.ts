import * as T from 'three'
import { createSleighDynamics } from './santaFlightDynamics'
import { christmasWorkshopLocation } from './christmasLayout'
import { deliveryStops, santaDeliveryDuration, santaLandingPhase, santaTakeoffPhase, santaStorySeconds,
  personalDelivery, parcelTiming, loadingStart, loadingEnd } from './christmasStory'

export { deliveryStops, santaDeliveryDuration, santaLandingPhase, santaTakeoffPhase, santaStorySeconds } from './christmasStory'
export type DeliveryShop = { group: T.Group; door: T.Group; width: number; depth: number; glazing: T.MeshStandardMaterial; signHeight?: number; signScale?: number }

type Craft = {
  mesh: (geometry: T.BufferGeometry, material: T.Material | T.Material[], parent: T.Object3D, x?: number, y?: number, z?: number, shadow?: boolean) => T.Mesh
  box: (parent: T.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material, shadow?: boolean) => T.Mesh
  sheet: (shape: T.Shape, depth: number, material: T.Material | T.Material[], parent: T.Object3D) => T.Mesh
  makeMaterial: (color: string, wooden?: boolean) => T.MeshStandardMaterial
  instanced: (geometry: T.BufferGeometry, material: T.Material, parent: T.Object3D, count: number) => T.InstancedMesh
  red: T.Material; white: T.Material; gold: T.Material; green: T.Material; wood: T.Material; dark: T.Material
}

type FlightPath = {
  curve: T.CatmullRomCurve3
  travel: (from: number, to: number, progress: number) => number
  dynamics?: ReturnType<typeof createSleighDynamics>
}

const ease = (value: number) => {
  const t = T.MathUtils.clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}
const between = (time: number, start: number, end: number) => ease((time - start) / (end - start))

// Santa flies a complete circuit through the fixed village. The independently
// authored camera travels past the same neighbourhoods without following jolts.
export function createSantaFlightPath(source: { x: number; z: number }): FlightPath {
  const parked = new T.Vector3(source.x + .4, .13, source.z + christmasWorkshopLocation.apronDepth)
  const curve = new T.CatmullRomCurve3([
    parked, new T.Vector3(source.x + 5.4, 3.8, 5.1), new T.Vector3(-4.4, 3.15, 2.3),
    new T.Vector3(-6.3, 4.35, -1.1), new T.Vector3(-2.8, 3.15, -5.2),
    new T.Vector3(.15, 4.5, -6.8), new T.Vector3(3.6, 3.2, -5),
    new T.Vector3(8.3, 3.4, -1.7), new T.Vector3(7.1, .13, 1.4),
    new T.Vector3(-3, 4, 7.2), new T.Vector3(source.x - 2.5, 2.8, 5.7), new T.Vector3(source.x - 2, .6, 2.8),
  ], true, 'centripetal')
  // Distance-based timing prevents a short bend from suddenly speeding up.
  const samples = curve.points.length * 40
  const lengths = curve.getLengths(samples)
  const distanceAt = (at: number) => {
    const index = Math.min(samples - 1, Math.floor(at * samples))
    return T.MathUtils.lerp(lengths[index], lengths[index + 1], at * samples - index)
  }
  const travel = (from: number, to: number, progress: number) => {
    const distance = T.MathUtils.lerp(distanceAt(from), distanceAt(to), progress)
    let low = 0, high = samples
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2)
      if (lengths[middle] < distance) low = middle
      else high = middle
    }
    return (low + (distance - lengths[low]) / (lengths[high] - lengths[low])) / samples
  }
  return { curve, travel }
}

function santaFlightGuide(time: number, path: FlightPath) {
  const phase = ((time % santaDeliveryDuration) + santaDeliveryDuration) % santaDeliveryDuration
  let at = 0
  let travelProgress = 0
  let activity: 'loading' | 'flying' | 'delivering' | 'returning' = 'loading'
  let previousAt = 0, previousDeparture = santaTakeoffPhase
  for (const stop of deliveryStops) {
    if (phase < previousDeparture) break
    if (phase < stop.arrival) {
      travelProgress = T.MathUtils.smootherstep(phase, previousDeparture, stop.arrival)
      at = path.travel(previousAt, stop.at, travelProgress)
      activity = 'flying'
      break
    }
    at = stop.at
    activity = 'delivering'
    if (phase < stop.departure) break
    previousAt = stop.at
    previousDeparture = stop.departure
  }
  if (phase >= deliveryStops[3].departure && phase < santaLandingPhase) {
    travelProgress = T.MathUtils.smootherstep(phase, deliveryStops[3].departure, santaLandingPhase)
    at = path.travel(deliveryStops[3].at, 1, travelProgress)
    activity = 'returning'
  } else if (phase >= santaLandingPhase) {
    at = 1
    activity = 'loading'
  }
  const position = path.curve.getPoint(at)
  position.y = Math.max(.13, position.y)
  const ahead = path.curve.getPoint((at + .032) % 1)
  const behind = path.curve.getPoint((at - .032 + 1) % 1)
  const tangent = ahead.clone().sub(behind).normalize()
  let heading = Math.atan2(-tangent.z, tangent.x)
  // Santa turns towards each doorstep while hovering, giving the close-ups a
  // readable silhouette before he banks back into the direction of travel.
  for (const stop of deliveryStops) {
    const welcome = between(phase, stop.arrival - .6, stop.arrival + .3)
      * (1 - between(phase, stop.departure - .25, stop.departure + .6))
    const greetingHeading = stop.kind === 'hand' ? -Math.PI / 2 : Math.PI + .22
    const turn = Math.atan2(Math.sin(greetingHeading - heading), Math.cos(greetingHeading - heading))
    heading += (stop.kind === 'hand' ? turn : T.MathUtils.clamp(turn, -.3, .3)) * welcome
  }
  const cruising = activity === 'flying' || activity === 'returning'
  const attitude = cruising ? Math.sin(travelProgress * Math.PI) : 0
  const pitch = T.MathUtils.clamp(Math.atan2(tangent.y, Math.hypot(tangent.x, tangent.z)) * .7, -.3, .34) * attitude
  const onDoorstep = between(phase, deliveryStops[3].arrival - .15, deliveryStops[3].arrival + .35)
    * (1 - between(phase, deliveryStops[3].departure - .3, deliveryStops[3].departure + .2))
  const flying = phase >= santaTakeoffPhase && phase < santaLandingPhase && onDoorstep < .95
  const lift = between(phase, santaTakeoffPhase, santaTakeoffPhase + .6)
    * (1 - between(phase, santaLandingPhase - .7, santaLandingPhase)) * (1 - onDoorstep)
  position.y += Math.sin(santaStorySeconds(phase) * 1.4) * .028 * lift

  return { phase, position, heading, pitch, thrust: attitude, flying, activity, onDoorstep }
}

export function santaDeliveryPose(time: number, source: { x: number; z: number }, path = createSantaFlightPath(source)) {
  path.dynamics ??= createSleighDynamics(t => santaFlightGuide(t, path), santaDeliveryDuration)
  const guide = santaFlightGuide(time, path)
  const dynamics = path.dynamics.sample(time)
  guide.position.x += Math.sin(guide.heading) * dynamics.side
  guide.position.z += Math.cos(guide.heading) * dynamics.side
  guide.position.y = Math.max(.13, guide.position.y + dynamics.heave)
  return { ...guide, ...dynamics }
}

export function createSantaDelivery(parent: T.Object3D, source: DeliveryShop, destinations: readonly DeliveryShop[], craft: Craft) {
  const { mesh, box, sheet, makeMaterial, instanced, red, white, gold, green, wood, dark } = craft
  const skin = makeMaterial('#d7ad87')
  const deerMaterial = makeMaterial('#97704f', true)
  const antlerMaterial = makeMaterial('#d0b591', true)
  const bagMaterial = makeMaterial('#b9a17c', true)
  const lime = makeMaterial('#e5f25a')
  const group = new T.Group()
  group.name = 'Santa delivery sleigh'
  parent.add(group)

  const line = (points: number[][], thickness: number, material: T.Material, into: T.Object3D, smooth = true) => {
    const vectors = points.map(([x, y, z]) => new T.Vector3(x, y, z))
    const path = smooth ? new T.CatmullRomCurve3(vectors) : new T.CurvePath<T.Vector3>()
    if (path instanceof T.CurvePath) for (let i = 1; i < vectors.length; i++) path.add(new T.LineCurve3(vectors[i - 1], vectors[i]))
    return mesh(new T.TubeGeometry(path, Math.max(12, points.length * 5), thickness, 5, false), material, into, 0, 0, 0, false)
  }
  const ball = (into: T.Object3D, radius: number, x: number, y: number, z: number, material: T.Material, scale?: [number, number, number]) => {
    const object = mesh(new T.SphereGeometry(radius, 12, 8), material, into, x, y, z, false)
    if (scale) object.scale.set(...scale)
    return object
  }

  // The existing Poeruum shopping-bag mark, modelled as a small sign with no lettering.
  const sign = new T.Group()
  sign.position.set(0, source.signHeight ?? source.width * .66 * .38 + .78, source.depth / 2 + .12)
  sign.scale.setScalar(source.signScale ?? 1)
  source.group.add(sign)
  const border = new T.Shape()
  const half = .235, corner = .07
  border.moveTo(-half + corner, -half)
  border.lineTo(half - corner, -half)
  border.quadraticCurveTo(half, -half, half, -half + corner)
  border.lineTo(half, half - corner)
  border.quadraticCurveTo(half, half, half - corner, half)
  border.lineTo(-half + corner, half)
  border.quadraticCurveTo(-half, half, -half, half - corner)
  border.lineTo(-half, -half + corner)
  border.quadraticCurveTo(-half, -half, -half + corner, -half)
  const plaque = sheet(border, .035, green, sign)
  plaque.castShadow = false
  const logoPoint = (x: number, y: number) => [(x - 20) / 40 * .47, (20 - y) / 40 * .47, .052]
  line([[10, 16.5], [30, 16.5], [28.3, 31.5], [11.7, 31.5], [10, 16.5]].map(([x, y]) => logoPoint(x, y)), .013, lime, sign, false)
  line([[14.8, 18], [14.8, 14], [16.4, 10.5], [20, 9], [23.6, 10.5], [25.2, 14], [25.2, 18]].map(([x, y]) => logoPoint(x, y)), .012, lime, sign)
  line([logoPoint(15.5, 22.2), logoPoint(24.5, 22.2)], .012, lime, sign, false)

  // Curled brass runners and two individually cut red side panels.
  for (const z of [-.35, .35]) {
    line([[-.95, .15, z], [-.65, .12, z], [.65, .12, z], [.95, .21, z], [1.05, .4, z], [.94, .48, z]], .035, gold, group)
    for (const x of [-.6, .55]) box(group, .045, .18, .045, x, .25, z, gold, false)
  }
  box(group, 1.65, .12, .65, -.02, .38, 0, wood, false)
  const side = new T.Shape()
  side.moveTo(-.9, .34)
  side.lineTo(-.88, .8)
  side.quadraticCurveTo(-.82, 1.02, -.68, .87)
  side.bezierCurveTo(-.52, .64, .18, .51, .55, .63)
  side.quadraticCurveTo(.83, .67, .92, .91)
  side.quadraticCurveTo(1.04, .85, .87, .53)
  side.lineTo(.73, .34)
  side.closePath()
  for (const z of [-.36, .3]) {
    const panel = sheet(side, .065, red, group)
    panel.position.z = z
    panel.castShadow = false
    line([[-.85, .81, z + .07], [-.69, .85, z + .07], [-.42, .65, z + .07], [.18, .59, z + .07], [.63, .67, z + .07], [.91, .87, z + .07]], .019, gold, group)
  }
  const sleighMark = sign.clone(true)
  sleighMark.position.set(-.36, .53, .38)
  sleighMark.scale.setScalar(.58)
  group.add(sleighMark)
  const reverseMark = sleighMark.clone(true)
  reverseMark.position.z = -.38
  reverseMark.rotation.y = Math.PI
  group.add(reverseMark)
  box(group, .46, .14, .56, .05, .57, 0, red, false)
  const sack = ball(group, 1, -.62, .8, -.02, bagMaterial, [.32, .43, .29])
  mesh(new T.TorusGeometry(.09, .025, 5, 12), gold, group, -.6, 1.19, -.02, false).rotation.x = Math.PI / 2

  // A carved wooden Santa: white beard, bent hat, mittens, boots and a waving arm.
  const santa = new T.Group()
  santa.name = 'Santa counterbalancing the sleigh'
  santa.position.set(.13, .52, 0)
  group.add(santa)
  // The coat keeps its width below the belt, so its sewn-on fur hem meets
  // fabric all the way around instead of floating around a tapered body.
  const coatProfile = new T.SplineCurve([
    new T.Vector2(0, .09), new T.Vector2(.18, .09), new T.Vector2(.235, .105),
    new T.Vector2(.25, .18), new T.Vector2(.255, .28), new T.Vector2(.26, .39),
    new T.Vector2(.23, .55), new T.Vector2(.17, .66), new T.Vector2(.09, .71), new T.Vector2(0, .73),
  ])
  const coat = mesh(new T.LatheGeometry(coatProfile.getPoints(28), 24), red, santa, 0, 0, 0, false)
  coat.name = 'Santa coat with a flared lower edge'
  coat.scale.z = 1.04
  mesh(new T.TorusGeometry(.245, .035, 6, 18), dark, santa, 0, .25, 0, false).rotation.x = Math.PI / 2
  box(santa, .038, .09, .1, .278, .25, .02, gold, false)
  const hem = mesh(new T.CylinderGeometry(.248, .245, .085, 24), white, santa, 0, .115, 0, false)
  hem.scale.z = 1.04
  const tuftGeometry = new T.SphereGeometry(1, 8, 6)
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2
    const tuft = mesh(tuftGeometry, white, santa, Math.cos(angle) * .244,
      .115 + Math.sin(i * 2.7) * .005, Math.sin(angle) * .254, false)
    tuft.scale.set(.027, .045 + Math.sin(i * 1.9) * .004, .043)
    tuft.rotation.y = -angle
  }
  const santaLegs = [-.13, .13].map(z => {
    const leg = new T.Group()
    leg.position.set(-.01, .1, z)
    santa.add(leg)
    ball(leg, 1, 0, -.11, 0, red, [.08, .14, .085])
    ball(leg, 1, .065, -.23, 0, dark, [.15, .075, .095])
    return leg
  })
  ball(santa, .19, .015, .8, 0, skin)
  // Soft white curls wrap around the nape and temples below the hat. Leave
  // the face (+X) open, including the eyes and the moustache silhouette.
  const hair = new T.Group()
  hair.name = 'Santa white hair and sideburns'
  santa.add(hair)
  ball(hair, 1, -.095, .79, 0, white, [.14, .17, .205])
  for (let i = 0; i < 9; i++) {
    const angle = Math.PI * .36 + i / 8 * Math.PI * 1.28
    ball(hair, 1, .015 + Math.cos(angle) * .17, .81 + Math.sin(i * 1.7) * .015,
      Math.sin(angle) * .18, white, [.068, .09, .065])
  }
  for (const side of [-1, 1]) {
    ball(hair, 1, .075, .755, side * .17, white, [.075, .125, .06])
    ball(hair, 1, .176, .886, side * .094, white, [.035, .018, .055])
  }
  ball(santa, 1, .145, .62, 0, white, [.15, .235, .2])
  ball(santa, .056, .215, .79, 0, skin)
  for (const z of [-.065, .065]) {
    ball(santa, 1, .19, .73, z, white, [.065, .035, .077])
    ball(santa, .014, .18, .855, z * 1.55, dark)
  }
  mesh(new T.TorusGeometry(.186, .045, 6, 18), white, santa, .006, .93, 0, false).rotation.x = Math.PI / 2
  const hat = mesh(new T.ConeGeometry(.19, .36, 12), red, santa, -.012, 1.085, 0, false)
  hat.rotation.z = .24
  const tip = mesh(new T.ConeGeometry(.082, .2, 10), red, santa, -.09, 1.23, 0, false)
  tip.rotation.z = 1.05
  ball(santa, .067, -.178, 1.28, 0, white)
  const waveArm = new T.Group()
  waveArm.position.set(.015, .59, .25)
  santa.add(waveArm)
  line([[0, 0, 0], [.12, -.08, .03], [.27, -.02, .015]], .075, red, waveArm)
  ball(waveArm, .079, .29, -.01, .015, white)
  const reinArm = new T.Group()
  reinArm.position.set(.015, .58, -.24)
  santa.add(reinArm)
  line([[0, 0, 0], [.125, -.13, -.03], [.325, -.12, .04]], .073, red, reinArm)
  ball(reinArm, .075, .335, -.12, .04, white)

  // One small wooden reindeer with forked antlers and independently articulated legs.
  const deer = new T.Group()
  deer.name = 'Reindeer steering into the turn'
  deer.position.set(2.1, 0, 0)
  group.add(deer)
  ball(deer, 1, 0, .82, 0, deerMaterial, [.38, .23, .19])
  const neck = ball(deer, 1, .28, 1.05, 0, deerMaterial, [.12, .32, .13])
  neck.rotation.z = -.35
  ball(deer, 1, .42, 1.31, 0, deerMaterial, [.2, .14, .13])
  ball(deer, 1, .57, 1.275, 0, dark, [.085, .065, .08])
  for (const z of [-.105, .105]) {
    ball(deer, .018, .46, 1.36, z, dark)
    const ear = mesh(new T.ConeGeometry(.06, .2, 5), deerMaterial, deer, .25, 1.45, z * 1.2, false)
    ear.rotation.z = .45
    line([[.31, 1.43, z], [.24, 1.65, z * 1.2], [.1, 1.82, z * 1.5], [.05, 1.93, z * 1.6]], .025, antlerMaterial, deer)
    line([[.24, 1.65, z * 1.2], [.34, 1.78, z * 1.5], [.33, 1.87, z * 1.8]], .022, antlerMaterial, deer)
    line([[.14, 1.77, z * 1.4], [-.02, 1.8, z * 1.7]], .02, antlerMaterial, deer)
  }
  const legs: { pivot: T.Group; phase: number }[] = []
  for (const x of [-.25, .24]) for (const z of [-.135, .135]) {
    const pivot = new T.Group()
    pivot.position.set(x, .72, z)
    deer.add(pivot)
    line([[0, 0, 0], [.045, -.27, 0], [-.03, -.53, 0]], .035, deerMaterial, pivot, false)
    box(pivot, .1, .065, .075, 0, -.55, 0, dark, false)
    legs.push({ pivot, phase: (x > 0 ? Math.PI : 0) + (z > 0 ? .8 : 0) })
  }
  const tail = mesh(new T.ConeGeometry(.065, .18, 6), white, deer, -.38, .89, 0, false)
  tail.rotation.z = .8
  line([[.32, 1.03, -.16], [.3, .86, -.2], [.25, .79, 0], [.3, .86, .2], [.32, 1.03, .16]], .024, red, deer)
  // Both reins bend between the moving hands and harness. Twenty reusable
  // segments share a single draw call; no geometry is rebuilt during flight.
  const reins = instanced(new T.CylinderGeometry(.012, .012, 1, 5), gold, group, 20)
  reins.name = 'Flexible sleigh reins'
  reins.frustumCulled = false
  reins.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const reinStart = new T.Vector3(), reinEnd = new T.Vector3(), segmentStart = new T.Vector3(), segmentEnd = new T.Vector3()
  const segmentMiddle = new T.Vector3(), segmentDirection = new T.Vector3(), segmentScale = new T.Vector3(1, 1, 1)
  const segmentRotation = new T.Quaternion(), segmentMatrix = new T.Matrix4(), upAxis = new T.Vector3(0, 1, 0)
  const reinPoint = (p: number, sag: number, into: T.Vector3) => {
    into.lerpVectors(reinStart, reinEnd, p)
    into.y -= Math.sin(p * Math.PI) * sag
  }

  const residents = destinations.map((home, index) => {
    const person = new T.Group()
    person.name = `Resident collecting gift ${index + 1}`
    person.visible = false
    home.group.add(person)
    const coat = index % 2 ? green : red
    mesh(new T.CylinderGeometry(.1, .155, .31, 8), coat, person, 0, .35, 0, false)
    ball(person, .105, 0, .61, 0, skin)
    ball(person, .025, 0, .61, .104, skin)
    for (const x of [-.035, .035]) ball(person, .01, x, .63, .096, dark)
    mesh(new T.TorusGeometry(.098, .026, 5, 12), white, person, 0, .51, 0, false).rotation.x = Math.PI / 2
    mesh(new T.ConeGeometry(.12, .17, 8), coat, person, 0, .77, 0, false)
    mesh(new T.TorusGeometry(.105, .02, 5, 12), white, person, 0, .69, 0, false).rotation.x = Math.PI / 2
    ball(person, .035, 0, .865, 0, white)
    const arms: T.Group[] = [], feet: T.Group[] = []
    for (const side of [-1, 1]) {
      const arm = new T.Group()
      arm.position.set(side * .14, .46, 0)
      person.add(arm)
      box(arm, .075, .18, .08, 0, -.085, 0, coat, false)
      ball(arm, .045, 0, -.19, .015, white)
      arms.push(arm)
      const leg = new T.Group()
      leg.position.set(side * .065, .21, 0)
      person.add(leg)
      box(leg, .075, .18, .08, 0, -.085, 0, dark, false)
      box(leg, .085, .065, .14, 0, -.18, .025, dark, false)
      feet.push(leg)
    }
    return { person, home, arms, feet, ...parcelTiming(index) }
  })

  const cargoAnchors = [
    new T.Vector3(-.76, 1.0, .18), new T.Vector3(-.62, 1.14, -.13),
    new T.Vector3(-.68, 1.3, .14), new T.Vector3(-.83, .95, -.15),
  ]
  const presents = [white, green, red, bagMaterial].map((material, index) => {
    const present = new T.Group()
    present.name = `Poeruum delivery gift ${index + 1}`
    const size = .28
    box(present, size, size * .82, size, 0, 0, 0, material, false)
    box(present, size * .15, size * .84, size * 1.01, 0, 0, 0, gold, false)
    box(present, size * 1.01, size * .84, size * .15, 0, 0, 0, gold, false)
    const bow = mesh(new T.TorusGeometry(.046, .012, 5, 12), gold, present, 0, size * .49, 0, false)
    bow.rotation.y = Math.PI / 5
    parent.add(present)
    return present
  })
  const targetPoint = new T.Vector3()
  const cargoPoint = new T.Vector3()
  const sourcePoint = new T.Vector3()
  const startPoint = new T.Vector3()
  const handPoint = new T.Vector3()
  const rotation = new T.Euler()
  const originRotation = new T.Quaternion()
  const santaHand = new T.Vector3(), santaFoot = new T.Vector3(), doorstep = new T.Vector3()
  const dismount = new T.Vector3(6.25, .05, 1.5)
  const standingPosition = new T.Vector3(), parkedRein = new T.Vector3()
  const standingRotation = new T.Quaternion(), inverseSleigh = new T.Quaternion(), parentRotation = new T.Quaternion()
  const handHome = destinations[personalDelivery.index]
  const turnTowards = (from: number, to: number, p: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * p

  const route = createSantaFlightPath(source.group.position)
  const poseAt = (time: number) => santaDeliveryPose(time, source.group.position, route)

  function update(time: number, compact: boolean, pose = poseAt(time)) {
    const scale = compact ? .72 : .82
    group.position.copy(pose.position)
    group.rotation.set(pose.bank, pose.heading, pose.pitch, 'YZX')
    group.scale.setScalar(scale)
    parent.updateWorldMatrix(true, false)
    group.updateMatrixWorld(true)
    const { phase, flying } = pose
    const flightWeight = between(phase, santaTakeoffPhase, santaTakeoffPhase + .6)
      * (1 - between(phase, santaLandingPhase - .7, santaLandingPhase)) * (1 - pose.onDoorstep)
    let waving = Math.max(1 - between(phase, 2.6, santaTakeoffPhase), between(phase, santaLandingPhase, santaLandingPhase + .6))
    for (const stop of deliveryStops) if (stop.kind === 'drop') waving = Math.max(waving,
      between(phase, stop.arrival, stop.arrival + .2) * (1 - between(phase, stop.departure - .5, stop.departure)))
    santa.position.set(.13, .52, 0)
    santa.rotation.z = -pose.pitch * .48 + Math.sin(time * 1.8) * (flying ? .018 : .01)
    santa.rotation.x = -pose.bank * .65
    santa.rotation.y = pose.steering * .18
    waveArm.rotation.z = T.MathUtils.lerp(.05 - pose.pitch * .2, .7 + Math.sin(time * 3.5) * .35, waving)
    waveArm.rotation.x = pose.steering * -.32 * (1 - waving)
    reinArm.rotation.set(-pose.steering * .3, 0, -pose.pitch * .22)
    // Santa is the same articulated character in the sleigh and on foot. Map
    // his walking path into the sleigh's local space, with continuous boarding.
    const visit = personalDelivery
    const offSleigh = between(phase, visit.exitStart, visit.exitEnd) * (1 - between(phase, visit.returnEnd, visit.boardEnd))
    const walkOut = between(phase, visit.exitEnd, visit.walkEnd)
    const walkBack = between(phase, visit.returnStart, visit.returnEnd)
    const walking = Math.sin(walkOut * Math.PI) * (1 - walkBack) + Math.sin(walkBack * Math.PI)
    const hasGift = between(phase, visit.pickupStart, visit.exitStart) * (1 - between(phase, visit.giveEnd, visit.giveEnd + .2))
    santaLegs.forEach((leg, i) => { leg.rotation.z = T.MathUtils.lerp(.82, Math.sin(time * 9 + i * Math.PI) * .48 * walking, offSleigh) })
    if (offSleigh > 0) {
      doorstep.set(handHome.width * .29, 0, handHome.depth / 2 + .82)
      handHome.group.localToWorld(doorstep); parent.worldToLocal(doorstep)
      santaFoot.lerpVectors(dismount, doorstep, walkOut * (1 - walkBack))
      standingPosition.copy(santaFoot)
      standingPosition.y += .205 * scale + Math.abs(Math.sin(time * 9)) * .018 * walking
      standingPosition.y += Math.sin(offSleigh * Math.PI) * .12
      parent.localToWorld(standingPosition); group.worldToLocal(standingPosition)
      santa.position.lerp(standingPosition, offSleigh)
      const walkHeading = Math.atan2(-(doorstep.z - dismount.z), doorstep.x - dismount.x)
      const facingDoor = turnTowards(walkHeading, handHome.group.rotation.y + Math.PI / 2, between(phase, visit.walkEnd - .4, visit.walkEnd))
      const heading = turnTowards(facingDoor, walkHeading + Math.PI, between(phase, visit.returnStart - .25, visit.returnStart + .25))
      parent.getWorldQuaternion(parentRotation)
      standingRotation.setFromAxisAngle(upAxis, heading).premultiply(parentRotation)
      group.getWorldQuaternion(inverseSleigh).invert()
      standingRotation.premultiply(inverseSleigh)
      santa.quaternion.slerp(standingRotation, offSleigh)
    }
    waveArm.rotation.z = T.MathUtils.lerp(waveArm.rotation.z, -.12, hasGift)
    waveArm.rotation.x *= 1 - offSleigh
    reinArm.rotation.z = T.MathUtils.lerp(reinArm.rotation.z, .1, hasGift)
    reinArm.rotation.x *= 1 - offSleigh
    // Free arms hang from the shoulders and counter-swing the leg on the same
    // side. While carrying, both mittens stay around the parcel with a small
    // shared bounce instead of swinging through it.
    const freeHands = offSleigh * (1 - hasGift)
    const armStride = Math.sin(time * 9) * .42 * walking
    waveArm.rotation.z = T.MathUtils.lerp(waveArm.rotation.z, -1.32 + armStride, freeHands)
    reinArm.rotation.z = T.MathUtils.lerp(reinArm.rotation.z, -1.17 - armStride, freeHands)
    const carryingBounce = Math.sin(time * 18) * .025 * walking * offSleigh * hasGift
    waveArm.rotation.z += carryingBounce
    reinArm.rotation.z += carryingBounce
    const reaching = between(phase, visit.giveStart - .15, visit.giveStart + .2) * (1 - between(phase, visit.giveEnd, visit.giveEnd + .2))
    waveArm.position.x = reinArm.position.x = .015 + reaching * .09
    const goodbye = between(phase, visit.giveEnd + .1, visit.giveEnd + .25) * (1 - between(phase, visit.returnStart, visit.returnStart + .2))
    waveArm.rotation.z = T.MathUtils.lerp(waveArm.rotation.z, .95 + Math.sin(time * 10) * .22, goodbye)
    sack.rotation.set(-pose.bank * .22, 0, -pose.pitch * .25)
    const gallop = .22 + pose.drive * .24
    legs.forEach(({ pivot, phase: step }) => { pivot.rotation.z = T.MathUtils.lerp(.06, .12 + Math.sin(pose.stride + step) * gallop, flightWeight) })
    deer.rotation.set(-pose.bank * .65, pose.steering, -pose.pitch * .35 + Math.sin(pose.stride) * .03 * flightWeight, 'YZX')
    deer.position.set(Math.cos(pose.steering) * 2.1, Math.sin(pose.stride * 2) * .035 * pose.drive, -Math.sin(pose.steering) * 2.1)
    for (let side = 0; side < 2; side++) {
      const arm = side ? waveArm : reinArm
      reinStart.set(side ? .29 : .335, side ? -.01 : -.12, side ? .015 : .04)
        .applyQuaternion(arm.quaternion).add(arm.position).applyQuaternion(santa.quaternion).add(santa.position)
      parkedRein.set(.55, .78, side ? .2 : -.2)
      reinStart.lerp(parkedRein, between(phase, visit.pickupStart, visit.exitStart) * (1 - between(phase, visit.returnEnd, visit.boardEnd)))
      reinEnd.set(.3, 1.02, side ? .18 : -.18).applyQuaternion(deer.quaternion).add(deer.position)
      const sag = .16 - pose.drive * .1
      for (let segment = 0; segment < 10; segment++) {
        reinPoint(segment / 10, sag, segmentStart)
        reinPoint((segment + 1) / 10, sag, segmentEnd)
        segmentDirection.subVectors(segmentEnd, segmentStart)
        segmentScale.y = segmentDirection.length()
        segmentRotation.setFromUnitVectors(upAxis, segmentDirection.normalize())
        segmentMiddle.copy(segmentStart).add(segmentEnd).multiplyScalar(.5)
        segmentMatrix.compose(segmentMiddle, segmentRotation, segmentScale)
        reins.setMatrixAt(side * 10 + segment, segmentMatrix)
      }
    }
    reins.instanceMatrix.needsUpdate = true

    residents.forEach(({ person, home, arms, feet, start, outEnd, liftEnd, backStart, backEnd, finish }, index) => {
      const out = between(phase, start + .15, outEnd)
      const back = between(phase, backStart, backEnd)
      const walking = (phase < outEnd ? Math.sin(out * Math.PI) : 0)
        + (phase >= backStart ? Math.sin(back * Math.PI) : 0)
      const carrying = between(phase, outEnd, liftEnd)
      person.visible = phase >= start + .15 && phase < finish
      person.position.set(home.width * .29, Math.abs(Math.sin(time * 8)) * .012 * walking,
        home.depth / 2 - .16 + (index === visit.index ? .41 : .83) * out * (1 - back))
      person.rotation.y = between(phase, backStart - .2, backStart) * Math.PI
      arms.forEach((arm, i) => { arm.rotation.x = T.MathUtils.lerp(Math.sin(time * 8 + i * Math.PI) * .3 * walking, -1.08, carrying) })
      feet.forEach((foot, i) => { foot.rotation.x = Math.sin(time * 8 + i * Math.PI) * .45 * walking })
      home.door.rotation.y = -1.35 * between(phase, start, start + .35) * (1 - between(phase, backEnd, finish + .25))
    })

    presents.forEach((present, index) => {
      const loadStart = loadingStart(index), loadEnd = loadingEnd(index)
      const { release: deliveryStart, impact: deliveryEnd } = parcelTiming(index)
      const handedOver = index === visit.index
      const destination = destinations[index]
      sourcePoint.set(-.33 + index * .22, .17, source.depth / 2 + .37)
      source.group.localToWorld(sourcePoint)
      parent.worldToLocal(sourcePoint)
      cargoPoint.copy(cargoAnchors[index])
      group.localToWorld(cargoPoint)
      parent.worldToLocal(cargoPoint)
      targetPoint.set(destination.width * .29, .04, destination.depth / 2 + .85)
      destination.group.localToWorld(targetPoint)
      parent.worldToLocal(targetPoint)
      let giftScale: number
      if (phase < loadStart) {
        present.position.copy(sourcePoint)
        giftScale = between(phase, 0, .35)
      } else if (phase < loadEnd) {
        const p = between(phase, loadStart, loadEnd)
        present.position.lerpVectors(sourcePoint, cargoPoint, p)
        present.position.y += Math.sin(p * Math.PI) * .6
        giftScale = T.MathUtils.lerp(1, scale, p)
      } else if (phase < deliveryStart) {
        present.position.copy(cargoPoint)
        giftScale = scale
      } else if (handedOver && phase < deliveryEnd) {
        santaHand.set(.41, .5, 0)
        santa.localToWorld(santaHand); parent.worldToLocal(santaHand)
        present.position.lerpVectors(cargoPoint, santaHand, between(phase, visit.pickupStart, visit.exitStart))
        present.position.y += Math.sin(between(phase, visit.pickupStart, visit.exitStart) * Math.PI) * .14
        handPoint.set(0, .37, .25)
        residents[index].person.localToWorld(handPoint); parent.worldToLocal(handPoint)
        present.position.lerp(handPoint, between(phase, visit.giveStart, visit.giveEnd))
        giftScale = T.MathUtils.lerp(scale, 1, between(phase, visit.giveStart, visit.giveEnd))
      } else if (phase < deliveryEnd) {
        const p = T.MathUtils.clamp((phase - deliveryStart) / (deliveryEnd - deliveryStart), 0, 1)
        const start = poseAt(santaStorySeconds(deliveryStart))
        originRotation.setFromEuler(rotation.set(start.bank, start.heading, start.pitch, 'YZX'))
        startPoint.copy(cargoAnchors[index]).multiplyScalar(scale).applyQuaternion(originRotation).add(start.position)
        present.position.lerpVectors(startPoint, targetPoint, p)
        present.position.y = T.MathUtils.lerp(startPoint.y, targetPoint.y, p * p)
        giftScale = T.MathUtils.lerp(scale, 1, p)
      } else {
        const resident = residents[index]
        handPoint.set(0, .37, .25)
        resident.person.localToWorld(handPoint)
        parent.worldToLocal(handPoint)
        const pickup = handedOver ? 1 : between(phase, resident.outEnd, resident.liftEnd)
        present.position.lerpVectors(targetPoint, handPoint, pickup)
        const settle = T.MathUtils.clamp((phase - deliveryEnd) / .22, 0, 1)
        if (!handedOver) present.position.y += Math.sin(settle * Math.PI) * .035 * (1 - pickup)
        giftScale = 1 - between(phase, resident.backEnd - .12, resident.backEnd + .18)
        const welcome = Math.max(0, 1 - (phase - deliveryEnd) / 2.4)
        destination.glazing.emissiveIntensity += Math.sin(welcome * Math.PI) * .75
      }
      present.scale.setScalar(giftScale)
      if (!handedOver && phase >= deliveryEnd && phase < deliveryEnd + .15) present.scale.y *= .84 + .16 * between(phase, deliveryEnd, deliveryEnd + .15)
      const aboard = phase >= loadEnd && phase < deliveryStart
      present.rotation.set(aboard ? pose.bank : 0, aboard ? pose.heading : index * .4 + Math.sin(time * .7) * .08, aboard ? pose.pitch : 0, 'YZX')
      if (!handedOver && phase >= deliveryStart && phase < deliveryEnd) {
        standingRotation.copy(present.quaternion)
        present.quaternion.copy(originRotation).slerp(standingRotation, between(phase, deliveryStart, deliveryEnd))
      } else if (handedOver && phase >= deliveryStart && phase < deliveryEnd) {
        santa.getWorldQuaternion(present.quaternion)
        parent.getWorldQuaternion(parentRotation).invert()
        present.quaternion.premultiply(parentRotation)
        originRotation.setFromAxisAngle(upAxis, destination.group.rotation.y)
        present.quaternion.slerp(originRotation, between(phase, visit.giveStart, visit.giveEnd))
      } else if (phase >= residents[index].outEnd) present.rotation.y = destination.group.rotation.y + residents[index].person.rotation.y
    })
  }

  return { pose: poseAt, update, animated: [group, santa, ...santaLegs, waveArm, reinArm, sack, deer, ...legs.map(leg => leg.pivot), ...presents,
    ...residents.flatMap(resident => [resident.person, ...resident.arms, ...resident.feet]) ] }
}
