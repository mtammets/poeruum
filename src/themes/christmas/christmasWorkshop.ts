import * as T from 'three'
import { santaLandingPhase, santaTakeoffPhase, type DeliveryShop } from './santaDelivery'
import { christmasWorkshopLocation } from './christmasLayout'

type WorkshopCraft = {
  mesh: (geometry: T.BufferGeometry, material: T.Material | T.Material[], parent: T.Object3D, x?: number, y?: number, z?: number, shadow?: boolean) => T.Mesh
  box: (parent: T.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material, shadow?: boolean) => T.Mesh
  sheet: (shape: T.Shape, depth: number, material: T.Material | T.Material[], parent: T.Object3D) => T.Mesh
  makeMaterial: (color: string, wooden?: boolean) => T.MeshStandardMaterial
  fir: (parent: T.Object3D, x: number, z: number, height: number, color: T.Material) => T.Group
  glow: (parent: T.Object3D, x: number, y: number, z: number, size: number, opacity: number) => T.Sprite
  lightPool: (parent: T.Object3D, x: number, z: number, width: number, depth: number, opacity?: number) => T.Mesh
  snow: T.Material; paper: T.Material; green: T.Material; red: T.Material
  wood: T.Material; gold: T.Material; dark: T.Material; bulb: T.Material
}

export function createChristmasWorkshop(parent: T.Group, craft: WorkshopCraft) {
  const { mesh, box, sheet, makeMaterial, fir, glow, lightPool, snow, paper, green, red, wood, gold, dark, bulb } = craft
  const group = new T.Group()
  group.name = 'Poeruum workshop in the elf village'
  group.position.set(christmasWorkshopLocation.x, .05, christmasWorkshopLocation.z)
  parent.add(group)
  const animated: T.Object3D[] = []
  const chimneys: T.Object3D[] = []
  const cream = makeMaterial('#d6bd8b', true)
  const skin = makeMaterial('#d8b18a', true)
  const clay = makeMaterial('#bc6b56', true)
  const walls = makeMaterial('#2f6150', true)
  const glass = makeMaterial('#ffe1a0')
  glass.emissive.set('#ffb75a')
  glass.emissiveIntensity = .65
  const roomGlass = makeMaterial('#ffdea0')
  roomGlass.transparent = true
  roomGlass.opacity = .08
  roomGlass.depthWrite = false
  roomGlass.emissive.set('#ffd187')
  roomGlass.emissiveIntensity = .3
  const interiorWall = makeMaterial('#c89c64', true)
  interiorWall.emissive.set('#efa951')
  interiorWall.emissiveIntensity = .45
  const interiorTrim = makeMaterial('#865c3a', true)
  interiorTrim.emissive.set('#d69651')
  interiorTrim.emissiveIntensity = .12
  const sphere = new T.SphereGeometry(1, 12, 8)
  const ball = (into: T.Object3D, x: number, y: number, z: number, radius: number, material: T.Material) => {
    const object = mesh(sphere, material, into, x, y, z, false)
    object.scale.setScalar(radius)
    return object
  }
  const line = (into: T.Object3D, points: number[][], radius: number, material: T.Material) =>
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p as [number, number, number]))), points.length * 5, radius, 4, false), material, into, 0, 0, 0, false)

  function window(into: T.Object3D, x: number, y: number, z: number, w: number, h: number, seeInside = false) {
    if (seeInside) {
      for (const side of [-1, 1]) {
        box(into, .06, h + .12, .09, x + side * (w + .06) / 2, y, z, paper, false)
        box(into, w + .12, .06, .09, x, y + side * (h + .06) / 2, z, paper, false)
      }
      mesh(new T.PlaneGeometry(w, h), roomGlass, into, x, y, z + .07, false)
    } else {
      box(into, w + .12, h + .12, .09, x, y, z, paper, false)
      box(into, w, h, .04, x, y, z + .07, glass, false)
    }
    box(into, .045, h, .055, x, y, z + .1, green, false)
    box(into, w, .04, .055, x, y, z + .1, green, false)
    box(into, w + .19, .065, .18, x, y - h / 2 - .07, z + .08, snow, false)
  }
  type Opening = { x: number; y: number; w: number; h: number }
  function house(into: T.Object3D, x: number, z: number, w: number, h: number, depth: number, material: T.Material, openings: Opening[] = []) {
    const building = new T.Group()
    building.position.set(x, 0, z)
    into.add(building)
    if (openings.length) {
      // Real front openings let the moving elves disappear behind the wall
      // piers. Thin stationary wall pieces are merged by the scene batcher.
      box(building, w, h, .1, 0, h / 2, -depth / 2 + .05, material)
      for (const side of [-1, 1]) box(building, .1, h, depth, side * (w / 2 - .05), h / 2, 0, material)
      box(building, w - .22, .08, depth - .22, 0, .04, 0, interiorTrim, false)
      const xs = [...new Set([-w / 2, w / 2, ...openings.flatMap(o => [o.x - o.w / 2, o.x + o.w / 2])])].sort((a, b) => a - b)
      const ys = [...new Set([0, h, ...openings.flatMap(o => [o.y - o.h / 2, o.y + o.h / 2])])].sort((a, b) => a - b)
      for (let xi = 0; xi < xs.length - 1; xi++) for (let yi = 0; yi < ys.length - 1; yi++) {
        const cx = (xs[xi] + xs[xi + 1]) / 2, cy = (ys[yi] + ys[yi + 1]) / 2
        if (openings.some(o => Math.abs(cx - o.x) < o.w / 2 && Math.abs(cy - o.y) < o.h / 2)) continue
        box(building, xs[xi + 1] - xs[xi], ys[yi + 1] - ys[yi], .1, cx, cy, depth / 2 - .05, material)
      }
      box(building, w - .2, h - .1, .06, 0, h / 2, depth / 2 - .6, interiorWall, false)
    } else box(building, w, h, depth, 0, h / 2, 0, material)
    const gable = new T.Shape()
    gable.moveTo(-w / 2, 0); gable.lineTo(0, w * .51); gable.lineTo(w / 2, 0); gable.closePath()
    const roofFace = sheet(gable, depth, material, building)
    roofFace.position.set(0, h, -depth / 2)
    const slope = Math.atan2(w * .51, w / 2)
    for (const side of [-1, 1]) {
      const roof = box(building, w * .76 + .2, .12, depth + .34, side * w * .25, h + w * .255 + .025, 0, red)
      roof.rotation.z = -side * slope
      const cap = box(building, w * .76 + .22, .075, depth + .37, side * w * .25, h + w * .255 + .12, 0, snow)
      cap.rotation.z = -side * slope
    }
    if (!openings.length) for (let i = 0; i < 7; i++) box(building, .013, h * .95, .014, -w * .44 + i * w * .147, h * .5, depth / 2 + .008, material, false)
    const chimney = new T.Group()
    chimney.position.set(-w * .28, h + w * .43, -.25)
    box(chimney, .23, .6, .28, 0, .13, 0, clay)
    box(chimney, .3, .075, .35, 0, .46, 0, snow)
    building.add(chimney)
    chimneys.push(chimney)
    return building
  }
  const width = 3.4, height = 2.45, depth = 2.65
  const mainOpenings = [{ x: 0, y: .85, w: 1.02, h: 1.7 }, ...[-1.12, 1.12].flatMap(x => [
    { x, y: .95, w: .62, h: 1.25 }, { x, y: 2.06, w: .6, h: .4 },
  ])]
  const main = house(group, 0, 0, width, height, depth, walls, mainOpenings)
  main.name = 'Large Poeruum gift workshop'
  const face = depth / 2 + .04
  for (const x of [-1.12, 1.12]) {
    window(main, x, .95, face, .62, 1.25, true)
    window(main, x, 2.06, face, .6, .4, true)
    glow(main, x, .95, face + .12, 1.1, .07)
  }
  // The textless bag mark is added by the delivery model above these doors.
  for (const side of [-1, 1]) box(main, .07, 1.75, .12, side * .545, .875, face, paper, false)
  box(main, 1.16, .07, .12, 0, 1.735, face, paper, false)
  const doors = [-1, 1].map(side => {
    const door = new T.Group()
    door.position.set(side * .5, 0, face + .06)
    main.add(door)
    box(door, .5, 1.68, .075, -side * .25, .84, 0, green, false)
    window(door, -side * .25, 1.1, .04, .29, .75)
    ball(door, -side * .43, .69, .1, .033, gold)
    animated.push(door)
    return door
  })
  box(main, 1.3, .09, .65, 0, .045, face + .22, paper)
  const doorwayGlow = glow(main, 0, .8, face + .08, 1.9, 0)
  doorwayGlow.name = 'Warm light through open workshop doors'
  const doorwaySpill = lightPool(main, 0, face + 1.5, 2.7, 3.8, 0)
  doorwaySpill.name = 'Workshop doorway light on snow'
  const spillPositions = doorwaySpill.geometry.getAttribute('position')
  for (let i = 0; i < spillPositions.count; i++) spillPositions.setX(i, Math.sign(spillPositions.getX(i)) * (spillPositions.getY(i) > 0 ? .5 : 1.6))
  spillPositions.needsUpdate = true
  doorwaySpill.geometry.computeBoundingSphere()
  animated.push(doorwaySpill)
  const trim = Array.from({ length: 19 }, (_, i) => [(i / 18 - .5) * 3.22, 2.42 - Math.sin(i / 18 * Math.PI) * .19, face + .15])
  line(main, trim, .013, gold)
  trim.forEach((p, i) => { if (i % 2 === 0) ball(main, p[0], p[1], p[2], .036, bulb) })
  mesh(new T.TorusGeometry(.23, .065, 6, 20), green, main, 0, 1.99, face + .11, false)
  box(main, .11, .13, .08, 0, 1.79, face + .16, red, false)
  const wings: T.Group[] = []
  for (const side of [-1, 1]) {
    const wing = house(group, side * 2.36, .12, 1.45, 1.3, 2.2, side < 0 ? cream : walls, [{ x: 0, y: .75, w: 1.08, h: .73 }])
    wings.push(wing)
    window(wing, 0, .75, 1.13, 1.08, .73, true)
    for (const corner of [-.61, .61]) box(wing, .075, 1.3, .08, corner, .65, 1.16, paper, false)
  }
  lightPool(group, 0, 2.25, 6, 4.3)

  // The surrounding small houses make this an elf settlement, not another shop
  // on the residential square. Trees and a winding lane separate the villages.
  for (const [i, [x, z, w, h]] of [[-4.8, -2.3, 1.35, 1.18], [-2.4, -4.6, 1.2, 1.1], [1.3, -4.8, 1.35, 1.28], [4.1, -2.6, 1.25, 1.1]].entries()) {
    const cottage = house(group, x, z, w, h, w * .85, i % 2 ? clay : cream)
    cottage.name = 'Elf village cottage'
    window(cottage, -.22, h * .57, w * .425 + .04, .43, .54)
    box(cottage, .29, .77, .05, w * .3, .385, w * .425 + .06, green, false)
    window(cottage, 0, h + w * .2, w * .425 + .04, .28, .3)
    lightPool(cottage, 0, w * .45 + .4, 1.9, 1.6)
  }
  for (const [x, z, h] of [[-6.5, -2.8, 3], [-4.6, -5.3, 2.7], [-.3, -6.2, 2.9], [3.7, -5.4, 2.8], [5.7, -2.7, 2.7], [-4.9, 2.2, 1.6], [4.9, 1.9, 1.4]]) fir(group, x, z, h, green)
  for (const [x, z, w, d] of [[-5, -2, 2.3, 1.4], [4.3, -3.3, 2.6, 1.6], [-.6, -5, 3.1, 1.2]]) {
    const drift = ball(group, x, -.07, z, 1, snow)
    drift.scale.set(w, .34, d)
  }
  const road = new T.Shape()
  road.moveTo(-1.1, 3.2)
  road.bezierCurveTo(3.2, 6.5, 5, 5.7, 8, 3.7)
  road.bezierCurveTo(10, 2.5, 11.6, 2.5, 13, 3.7)
  road.lineTo(13.45, 3.35)
  road.bezierCurveTo(11.9, 1.7, 9.5, 1.9, 7.7, 3.1)
  road.bezierCurveTo(4.5, 5.2, 3, 5.5, -.8, 2.7)
  road.closePath()
  const lane = mesh(new T.ShapeGeometry(road, 32), makeMaterial('#ded8ca'), group, 0, -.018, 0, false)
  lane.rotation.x = -Math.PI / 2
  lane.scale.y = -1
  for (const [x, z, h] of [[7.2, -.8, 2.2], [9, -.1, 1.7], [10.5, 3.8, 1.4]]) fir(group, x, z, h, green)

  function parcel(into: T.Object3D, x: number, y: number, z: number, size: number, material: T.Material) {
    const gift = new T.Group()
    gift.position.set(x, y, z)
    into.add(gift)
    box(gift, size, size * .8, size * .8, 0, size * .4, 0, material, false)
    box(gift, size * .15, size * .81, size * .81, 0, size * .4, 0, gold, false)
    box(gift, size * 1.01, size * .81, size * .13, 0, size * .4, 0, gold, false)
    return gift
  }
  // Outside packing bench and parcels waiting under the lit workshop windows.
  const bench = new T.Group()
  bench.position.set(2.45, 0, 2.12)
  group.add(bench)
  box(bench, 1.4, .085, .65, 0, .56, 0, wood, false)
  for (const x of [-.55, .55]) for (const z of [-.22, .22]) box(bench, .06, .55, .06, x, .275, z, green, false)
  parcel(bench, -.33, .61, 0, .25, cream)
  parcel(bench, .22, .61, .02, .29, red)
  for (let i = 0; i < 5; i++) parcel(group, -2.9 + (i % 3) * .43, i > 2 ? .3 : 0, 1.9, .34, i % 2 ? red : cream)

  function elf(name: string, coat: T.Material, cap: T.Material, into: T.Object3D = group) {
    const person = new T.Group()
    person.name = name
    into.add(person)
    mesh(new T.ConeGeometry(.15, .31, 8), coat, person, 0, .32, 0, false)
    ball(person, 0, .55, 0, .1, skin)
    ball(person, 0, .535, .092, .03, skin)
    for (const side of [-1, 1]) ball(person, side * .032, .57, .091, .009, dark)
    for (const side of [-1, 1]) {
      const ear = mesh(new T.ConeGeometry(.035, .12, 5), skin, person, side * .11, .56, 0, false)
      ear.rotation.z = -side * .95
    }
    const hat = mesh(new T.ConeGeometry(.115, .31, 9), cap, person, .025, .75, 0, false)
    hat.rotation.z = -.16
    ball(person, .049, .91, 0, .033, paper)
    box(person, .245, .055, .185, 0, .45, .012, cap, false)
    box(person, .25, .05, .2, 0, .28, 0, dark, false)
    const arms: T.Group[] = [], legs: T.Group[] = []
    for (const side of [-1, 1]) {
      const arm = new T.Group()
      arm.position.set(side * .125, .43, 0)
      person.add(arm)
      mesh(new T.CylinderGeometry(.036, .04, .19, 7), coat, arm, 0, -.085, 0, false)
      ball(arm, 0, -.19, 0, .042, skin)
      arms.push(arm)
      const leg = new T.Group()
      leg.position.set(side * .064, .2, 0)
      person.add(leg)
      box(leg, .068, .16, .075, 0, -.07, 0, cap, false)
      box(leg, .08, .055, .145, 0, -.15, .03, dark, false)
      legs.push(leg)
    }
    animated.push(person, ...arms, ...legs)
    return { person, arms, legs }
  }
  const packer = elf('Elf wrapping presents', green, red)
  packer.person.position.set(2.45, 0, 2.62)
  packer.person.rotation.y = Math.PI
  const carrier = elf('Elf carrying presents to the sleigh', red, green)
  const carried = parcel(carrier.person, 0, .27, .23, .25, cream)
  animated.push(carried)
  const greeter = elf('Elf waving beside the workshop', green, red)
  greeter.person.position.set(-2.45, 0, 2.65)
  // Four small working figures live behind the actual facade openings. The
  // window frames and wall piers naturally mask their movement across rooms.
  const insideCarrier = elf('Elf carrying parcels behind workshop windows', red, green, main)
  insideCarrier.person.scale.setScalar(.85)
  parcel(insideCarrier.person, 0, .29, .23, .23, cream)
  const insidePacker = elf('Elf wrapping behind the tall workshop window', green, red, main)
  insidePacker.person.position.set(1.12, .24, face - .29)
  insidePacker.person.scale.setScalar(.94)
  box(main, .52, .065, .24, 1.12, .5, face - .17, interiorTrim, false)
  const indoorGift = parcel(main, 1.12, .535, face - .17, .18, red)
  animated.push(indoorGift)
  for (const x of [-1.12, 1.12]) {
    box(main, .57, .045, .25, x, 1.91, face - .22, interiorTrim, false)
    parcel(main, x - .13, 1.94, face - .22, .15, red)
    parcel(main, x + .1, 1.94, face - .22, .18, cream)
  }
  box(main, .83, .055, .23, 0, .4, face - .48, interiorTrim, false)
  for (let i = 0; i < 3; i++) parcel(main, -.27 + i * .27, .43, face - .47, .2, i % 2 ? red : cream)
  const wingCarrier = elf('Elf moving parcels behind the left window', green, red, wings[0])
  wingCarrier.person.scale.setScalar(.72)
  parcel(wingCarrier.person, 0, .28, .23, .24, red)
  const wingPacker = elf('Elf tying ribbons behind the right window', red, green, wings[1])
  wingPacker.person.position.set(.1, .24, .81)
  wingPacker.person.scale.setScalar(.72)
  box(wings[1], .85, .055, .25, 0, .48, .98, interiorTrim, false)
  parcel(wings[1], -.19, .51, .97, .2, cream)
  const ribbonGift = parcel(wings[1], .17, .51, .97, .19, red)
  animated.push(ribbonGift)
  for (const wing of wings) {
    box(wing, 1.18, .04, .19, 0, 1.035, .66, interiorTrim, false)
    for (const x of [-.38, .36]) parcel(wing, x, 1.06, .66, .13, x < 0 ? cream : red)
  }
  const source: DeliveryShop = { group, door: doors[0], width, depth, glazing: glass, signHeight: 3.18, signScale: 1.85 }
  const point = new T.Vector3(), tangent = new T.Vector3()
  const route = new T.CatmullRomCurve3([
    new T.Vector3(2.05, 0, 2.8), new T.Vector3(.55, 0, 2.25),
    new T.Vector3(-.6, 0, 1.92), new T.Vector3(.65, 0, 1.7),
  ], true)
  function update(time: number, phase: number) {
    const depart = T.MathUtils.smootherstep(phase, santaTakeoffPhase - .6, santaTakeoffPhase + .2)
    const welcome = T.MathUtils.smootherstep(phase, santaLandingPhase - 1.5, santaLandingPhase + .5)
    const opening = 1 - depart + welcome
    doors.forEach((door, i) => { door.rotation.y = (i ? 1 : -1) * opening * 1.08 })
    doorwayGlow.material.opacity = opening * .17
    const spillMaterial = doorwaySpill.material as T.MeshBasicMaterial
    spillMaterial.opacity = opening * .72
    doorwaySpill.scale.set(.18 + opening * .82, .65 + opening * .35, 1)
    doorwaySpill.visible = opening > .001
    glass.emissiveIntensity = .65 + Math.sin(time * .65) * .045
    packer.arms.forEach((arm, i) => { arm.rotation.x = -1.05 + Math.sin(time * 4.8 + i * 1.4) * .23 })
    packer.person.rotation.x = .08 + Math.sin(time * 2.4) * .035
    const p = ((time / 6.5) % 1 + 1) % 1
    route.getPointAt(p, point); route.getTangentAt(p, tangent)
    carrier.person.position.copy(point)
    carrier.person.position.y = Math.abs(Math.sin(time * 7)) * .018
    carrier.person.rotation.y = Math.atan2(tangent.x, tangent.z)
    carrier.arms.forEach(arm => { arm.rotation.x = -1.1 })
    carrier.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(time * 7 + i * Math.PI) * .45 })
    const cargo = (1 - T.MathUtils.smootherstep(p, .49, .55)) * T.MathUtils.smootherstep(p, 0, .06)
    carried.scale.setScalar(cargo)
    carried.visible = cargo > .001
    if (p > .55) carrier.arms.forEach((arm, i) => { arm.rotation.x = Math.sin(time * 7 + i * Math.PI) * .28 })
    greeter.arms[0].rotation.z = .1
    greeter.arms[1].rotation.set(-.3, 0, -2.25 + Math.sin(time * 2.3) * .2)
    const insideStride = time * 1.15
    insideCarrier.person.position.set(Math.sin(insideStride) * 1.24, .23 + Math.abs(Math.sin(time * 8)) * .012, face - .3)
    insideCarrier.person.rotation.y = Math.atan2(Math.cos(insideStride) * .7, .45)
    insideCarrier.arms.forEach(arm => { arm.rotation.x = -1.12 })
    insideCarrier.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(time * 8 + i * Math.PI) * .4 * Math.abs(Math.cos(insideStride)) })
    insidePacker.arms.forEach((arm, i) => { arm.rotation.x = -1.1 + Math.sin(time * 5 + i * 1.4) * .34 })
    insidePacker.person.rotation.x = .055 + Math.sin(time * 2.5) * .045
    indoorGift.rotation.y = Math.sin(time * 2.5) * .18
    const wingStride = time * 1.4 + 1.8
    wingCarrier.person.position.set(Math.sin(wingStride) * .32, .24 + Math.abs(Math.sin(time * 7.5)) * .01, .82)
    wingCarrier.person.rotation.y = Math.atan2(Math.cos(wingStride) * .5, .6)
    wingCarrier.arms.forEach(arm => { arm.rotation.x = -1.05 })
    wingCarrier.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(time * 7.5 + i * Math.PI) * .35 * Math.abs(Math.cos(wingStride)) })
    wingPacker.arms.forEach((arm, i) => { arm.rotation.x = -1.05 + Math.sin(time * 4.7 + i * 1.5) * .32 })
    wingPacker.person.rotation.z = Math.sin(time * 2.35) * .045
    ribbonGift.rotation.y = Math.sin(time * 2.35) * .2
  }
  update(0, 0)
  return { source, animated, chimneys, update }
}
