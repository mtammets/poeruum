import * as T from 'three'

type VillageCraft = {
  mesh: (geometry: T.BufferGeometry, material: T.Material | T.Material[], parent: T.Object3D, x?: number, y?: number, z?: number, shadow?: boolean) => T.Mesh
  makeMaterial: (color: string, wooden?: boolean) => T.MeshStandardMaterial
  snow: T.Material; paper: T.Material; wood: T.Material; dark: T.Material
  red: T.Material; green: T.Material; gold: T.Material; bulb: T.Material
}

const tau = Math.PI * 2
const ease = (value: number) => T.MathUtils.smootherstep(value, 0, 1)
const turn = (from: number, to: number, weight: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * weight

// The outer neighbourhood continues beyond the town centre. Its lower,
// muted buildings give the close-up scene a horizon without another platform.
export function createChristmasVillageLife(scene: T.Scene, stage: T.Group, craft: VillageCraft) {
  const { mesh, makeMaterial, snow, paper, wood, dark, red, green, gold, bulb } = craft
  const countryside = new T.Group()
  countryside.name = 'Snowy outer village'
  scene.add(countryside)
  const animated: T.Object3D[] = []
  const clay = makeMaterial('#b77866', true)
  const sage = makeMaterial('#78958a', true)
  const cream = makeMaterial('#c9b58e', true)
  const distantPine = makeMaterial('#6b9187')
  const distantSnow = makeMaterial('#e4e9e1')
  const ice = makeMaterial('#a9c9c7')
  const iceCentre = makeMaterial('#bcd4d0')
  const trackMaterial = makeMaterial('#d6ded7')
  const skin = makeMaterial('#dab58d', true)
  const mustard = makeMaterial('#bd924d', true)
  const orange = makeMaterial('#cc7640')

  // Shared small primitives, no new lights or transparent full-screen layers.
  const cube = new T.BoxGeometry(1, 1, 1)
  const sphere = new T.SphereGeometry(1, 12, 8)
  const cone = new T.ConeGeometry(1, 1, 8)
  const cylinder = new T.CylinderGeometry(1, 1, 1, 8)
  const block = (parent: T.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material) => {
    const object = mesh(cube, material, parent, x, y, z, false)
    object.scale.set(w, h, d)
    return object
  }
  const ball = (parent: T.Object3D, x: number, y: number, z: number, radius: number, material: T.Material) => {
    const object = mesh(sphere, material, parent, x, y, z, false)
    object.scale.setScalar(radius)
    return object
  }
  const tube = (parent: T.Object3D, points: T.Vector3[], radius: number, material: T.Material, closed = false) =>
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points, closed), points.length * 2, radius, 4, closed), material, parent, 0, 0, 0, false)

  const mounds = [
    [-12, -12.8, 6, 3.9, .7], [-4.6, -13.1, 5.2, 3.7, .8],
    [3.4, -12.7, 5, 3.5, .62], [10.5, -12, 5.8, 3.5, .82],
    [-7.3, -8.3, 4.2, 5.4, 1.24], [13.3, -6.9, 3.3, 3.5, .65],
  ]
  function snowHeight(x: number, z: number) {
    let height = .015
    for (const [cx, cz, rx, rz, rise] of mounds) {
      const radius = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2
      if (radius < 1) height += rise * (1 - radius) ** 2
    }
    return height
  }
  const terrain = new T.PlaneGeometry(42, 17, 100, 48)
  terrain.rotateX(-Math.PI / 2)
  terrain.translate(0, 0, -9)
  const terrainPoints = terrain.attributes.position
  for (let i = 0; i < terrainPoints.count; i++) terrainPoints.setY(i, snowHeight(terrainPoints.getX(i), terrainPoints.getZ(i)))
  terrain.computeVertexNormals()
  const rollingSnow = mesh(terrain, snow, countryside, 0, 0, 0, false)
  rollingSnow.name = 'Continuous snow hills'
  rollingSnow.receiveShadow = true

  function littleFir(x: number, z: number, height: number) {
    const tree = new T.Group()
    tree.position.set(x, snowHeight(x, z), z)
    countryside.add(tree)
    block(tree, .05, height * .32, .05, 0, height * .16, 0, wood)
    for (let level = 0; level < 3; level++) {
      const radius = height * (.27 - level * .065)
      const branch = mesh(cone, distantPine, tree, 0, height * (.34 + level * .24), 0, false)
      branch.scale.set(radius, height * .5, radius)
      const cap = mesh(cone, distantSnow, tree, 0, height * (.39 + level * .24), 0, false)
      cap.scale.set(radius * .77, height * .4, radius * .77)
    }
  }
  function cottage(x: number, z: number, width: number, height: number, material: T.Material, rotation: number) {
    const house = new T.Group()
    house.name = 'Distant village cottage'
    house.position.set(x, snowHeight(x, z) - .025, z)
    house.rotation.y = rotation
    countryside.add(house)
    const depth = width * .8
    block(house, width, height, depth, 0, height / 2, 0, material)
    const gable = new T.Shape()
    gable.moveTo(-width / 2, 0); gable.lineTo(0, width * .5); gable.lineTo(width / 2, 0); gable.closePath()
    mesh(new T.ExtrudeGeometry(gable, { depth, bevelEnabled: false }), material, house, 0, height, -depth / 2, false)
    for (const side of [-1, 1]) {
      const roof = block(house, width * .79, .085, depth + .2, side * width * .25, height + width * .25 + .04, 0, distantSnow)
      roof.rotation.z = -side * Math.PI / 4
    }
    const facade = depth / 2 + .025
    block(house, width * .2, height * .61, .035, width * .27, height * .305, facade, sage)
    for (const wx of [-width * .22, width * .21]) {
      block(house, width * .24, height * .33, .035, wx, height * .58, facade + .02, bulb)
      block(house, .021, height * .35, .038, wx, height * .58, facade + .041, paper)
      block(house, width * .26, .022, .042, wx, height * .58, facade + .044, paper)
    }
    block(house, width * .19, width * .21, .03, 0, height + width * .16, facade + .01, bulb)
    block(house, .11, .33, .14, -width * .24, height + width * .43, -.07, material)
    block(house, .16, .055, .18, -width * .24, height + width * .43 + .19, -.07, snow)
    // A soft snow bank beds each house into the hill instead of floating above it.
    const drift = ball(house, 0, -.05, .08, 1, distantSnow)
    drift.scale.set(width * .7, .12, depth * .78)
    if (width > .85) {
      const bulbs = Array.from({ length: 7 }, (_, i) => new T.Vector3((i / 6 - .5) * width * .9, height - .04 - Math.sin(i / 6 * Math.PI) * .09, facade + .055))
      tube(house, bulbs, .007, gold)
      bulbs.forEach(p => ball(house, p.x, p.y, p.z, .018, bulb))
    }
  }
  const homes = [
    [-13.1, -11.2, .95, .7, -.16], [-11.4, -13.7, .75, .62, .18],
    [-9.2, -12.5, .84, .75, -.12], [-6.6, -13, .78, .65, .15],
    [-4.5, -11.7, 1.02, .8, -.2], [-2.7, -13, .68, .69, .1],
    [-.9, -11.9, .85, .72, .18], [1.1, -13.4, .75, .6, -.15],
    [3.1, -11.7, .95, .82, -.28], [5.1, -13.2, .78, .68, .12],
    [7.2, -11.9, .95, .75, -.1], [9.5, -13, .77, .63, .22],
    [11.4, -10.6, 1.03, .81, -.28], [13.7, -12.9, .8, .68, .12],
  ]
  homes.forEach(([x, z, w, h, rotation], i) => cottage(x, z + 1.45, w * .76, h * .76, [clay, sage, cream][i % 3], rotation))
  for (let i = 0; i < 29; i++) {
    const x = -16.3 + i * 1.16
    const z = -12.7 + Math.sin(i * 2.4) * .9
    littleFir(x, z, .5 + (Math.sin(i * 4.7) + 1) * .23)
  }
  for (const [x, z, height] of [[-12.4, -8.6, 1.4], [-10.8, -9.5, 1.15], [-5.4, -10.2, 1.15], [-2, -10.3, .92], [1.9, -10.1, 1.05], [5.8, -9.5, 1.2], [10.3, -9.2, 1.4], [12.4, -8.2, 1.1]]) littleFir(x, z, height)

  function person(parent: T.Object3D, coat: T.Material, hat: T.Material, name: string) {
    const group = new T.Group()
    group.name = name
    parent.add(group)
    const body = mesh(cone, coat, group, 0, .34, 0, false)
    body.scale.set(.14, .29, .12)
    ball(group, 0, .565, 0, .092, skin)
    ball(group, 0, .555, .088, .027, skin)
    const cap = ball(group, 0, .635, -.005, .096, hat)
    cap.scale.y *= .7
    ball(group, 0, .717, 0, .035, paper)
    block(group, .205, .045, .18, 0, .495, .005, hat)
    const scarf = block(group, .065, .18, .025, .09, .421, -.07, hat)
    scarf.rotation.z = -.25
    const arms: T.Group[] = [], legs: T.Group[] = []
    for (const side of [-1, 1]) {
      const arm = new T.Group()
      arm.position.set(side * .115, .45, 0)
      group.add(arm)
      const sleeve = mesh(cylinder, coat, arm, 0, -.08, 0, false)
      sleeve.scale.set(.037, .16, .037)
      ball(arm, 0, -.17, 0, .041, hat)
      arms.push(arm)
      const leg = new T.Group()
      leg.position.set(side * .061, .225, 0)
      group.add(leg)
      block(leg, .068, .18, .075, 0, -.085, 0, dark)
      block(leg, .075, .05, .125, 0, -.176, .022, dark)
      legs.push(leg)
    }
    animated.push(group, ...arms, ...legs)
    return { group, arms, legs }
  }

  // A continuous downhill run and a separate footpath back up the same hill.
  const down = new T.CatmullRomCurve3([
    new T.Vector3(-7.25, 0, -8.2), new T.Vector3(-7.7, 0, -6.6),
    new T.Vector3(-8.5, 0, -4.8), new T.Vector3(-8.8, 0, -3.55),
  ])
  const up = new T.CatmullRomCurve3([
    down.getPoint(1), new T.Vector3(-9.35, 0, -4.55), new T.Vector3(-9.4, 0, -6.8),
    new T.Vector3(-8.9, 0, -8.7), down.getPoint(0),
  ])
  const heading = (path: T.CatmullRomCurve3, progress: number) => {
    const tangent = path.getTangentAt(progress)
    return Math.atan2(tangent.x, tangent.z)
  }
  for (const side of [-1, 1]) {
    const track = Array.from({ length: 45 }, (_, i) => {
      const p = down.getPointAt(i / 44)
      p.x += side * .14
      p.y = snowHeight(p.x, p.z) + .008
      return p
    })
    tube(countryside, track, .012, trackMaterial)
  }
  // Small footprints mark the climbing path, with no animated particle system.
  for (let i = 1; i < 34; i++) {
    const p = up.getPointAt(i / 34)
    p.x += (i % 2 ? 1 : -1) * .055
    const print = block(countryside, .04, .009, .09, p.x, snowHeight(p.x, p.z) + .008, p.z, trackMaterial)
    print.rotation.y = heading(up, i / 34)
  }
  const sledders = [red, green].map((coat, index) => {
    const rig = new T.Group()
    rig.name = `Sledding child ${index + 1}`
    rig.rotation.order = 'YXZ'
    countryside.add(rig)
    const sled = new T.Group()
    rig.add(sled)
    for (const side of [-1, 1]) {
      tube(sled, [new T.Vector3(side * .14, .045, -.32), new T.Vector3(side * .14, .045, .26), new T.Vector3(side * .14, .13, .37)], .017, gold)
      for (const z of [-.22, .21]) block(sled, .035, .12, .035, side * .14, .1, z, wood)
    }
    for (let i = 0; i < 3; i++) block(sled, .085, .045, .56, (i - 1) * .1, .17, -.02, wood)
    const child = person(rig, coat, index ? red : mustard, `Toboggan rider ${index + 1}`)
    const rope = tube(rig, [new T.Vector3(0, .17, .01), new T.Vector3(.05, .25, .08), new T.Vector3(.12, .27, .29)], .006, wood)
    animated.push(rig, sled, rope)
    return { rig, sled, child, rope, offset: index * 15 }
  })

  // Ice has a snow rim, engraved skate trails and two slow, counterposed skaters.
  const pond = new T.Group()
  pond.name = 'Village skating pond'
  pond.position.set(6.15, .025, -8.35)
  pond.scale.setScalar(.9)
  countryside.add(pond)
  for (const [rx, rz, y, material] of [[2.3, 1.48, .012, distantSnow], [2.08, 1.27, .021, ice], [1.94, 1.16, .025, iceCentre]] as const) {
    const outline = new T.Shape()
    for (let i = 0; i <= 56; i++) {
      const angle = i / 56 * tau
      const ripple = 1 + Math.sin(angle * 3) * .035
      const x = Math.cos(angle) * rx * ripple, z = Math.sin(angle) * rz * ripple
      if (!i) outline.moveTo(x, z); else outline.lineTo(x, z)
    }
    const surface = mesh(new T.ShapeGeometry(outline), material, pond, 0, y, 0, false)
    surface.rotation.x = -Math.PI / 2
  }
  for (const radius of [.64, .85]) {
    tube(pond, Array.from({ length: 32 }, (_, i) => new T.Vector3(Math.cos(i / 32 * tau) * 1.7 * radius, .055, Math.sin(i / 32 * tau) * radius)), .009, paper, true)
  }
  for (const x of [-2.3, 2.3]) {
    block(pond, .045, 1.3, .045, x, .65, -.55, wood)
    ball(pond, x, 1.31, -.55, .045, gold)
  }
  const festoon = Array.from({ length: 17 }, (_, i) => new T.Vector3((i / 16 - .5) * 4.6, 1.28 - Math.sin(i / 16 * Math.PI) * .28, -.55))
  tube(pond, festoon, .01, wood)
  festoon.forEach((p, i) => { if (i % 2 === 0) ball(pond, p.x, p.y, p.z, .032, bulb) })
  const skaters = [mustard, red].map((coat, i) => {
    const skater = person(pond, coat, i ? paper : green, `Village skater ${i + 1}`)
    for (const leg of skater.legs) block(leg, .025, .025, .16, 0, -.214, .015, gold)
    return skater
  })

  // One close activity is also readable in the portrait crop on the return leg.
  const snowmanCorner = new T.Group()
  snowmanCorner.position.set(3.9, .04, 3.95)
  snowmanCorner.rotation.y = -.25
  stage.add(snowmanCorner)
  ball(snowmanCorner, 0, .27, 0, .29, snow)
  ball(snowmanCorner, 0, .6, 0, .215, snow)
  ball(snowmanCorner, 0, .86, 0, .15, snow)
  for (const x of [-.052, .052]) ball(snowmanCorner, x, .89, .133, .015, dark)
  const carrot = mesh(cone, orange, snowmanCorner, 0, .855, .185, false)
  carrot.scale.set(.027, .14, .027)
  carrot.rotation.x = Math.PI / 2
  for (const y of [.53, .63]) ball(snowmanCorner, 0, y, .21, .019, dark)
  const scarf = mesh(cylinder, red, snowmanCorner, 0, .744, 0, false)
  scarf.scale.set(.169, .055, .169)
  block(snowmanCorner, .07, .19, .035, .09, .65, .19, red)
  const brim = mesh(cylinder, dark, snowmanCorner, 0, .989, 0, false)
  brim.scale.set(.195, .035, .195)
  const top = mesh(cylinder, dark, snowmanCorner, 0, 1.08, 0, false)
  top.scale.set(.125, .17, .125)
  for (const side of [-1, 1]) tube(snowmanCorner, [new T.Vector3(side * .17, .63, 0), new T.Vector3(side * .31, .76, .01), new T.Vector3(side * .4, .8, .03)], .014, wood)
  const builder = person(snowmanCorner, green, mustard, 'Child making a snowman')
  builder.group.position.set(-.58, 0, .13)
  builder.group.rotation.y = Math.PI / 2
  const snowball = ball(builder.arms[1], 0, -.205, 0, .075, snow)
  snowball.name = 'Snowman builder snowball'
  for (const [x, z, r] of [[-.8, -.16, .12], [.45, .17, .16], [.55, -.29, .09]]) ball(snowmanCorner, x, r * .55, z, r, snow)

  const pathPosition = new T.Vector3(), ahead = new T.Vector3(), behind = new T.Vector3()
  function update(time: number) {
    for (const { rig, sled, child, rope, offset } of sledders) {
      const cycle = ((time + offset) % 30 + 30) % 30
      const descending = cycle < 7
      const standing = cycle >= 7 && cycle < 9
      const climbing = cycle >= 9 && cycle < 27
      const path = descending || standing ? down : up
      const progress = descending ? ease(cycle / 7) : standing ? 1 : climbing ? ease((cycle - 9) / 18) : 1
      const upright = descending ? 0 : standing ? ease((cycle - 7) / 2) : climbing ? 1 : 1 - ease((cycle - 27) / 3)
      path.getPointAt(progress, pathPosition)
      let yaw = heading(path, progress)
      if (standing) yaw = turn(heading(down, 1), heading(up, 0), upright)
      if (cycle >= 27) yaw = turn(heading(up, 1), heading(down, 0), 1 - upright)
      rig.position.set(pathPosition.x, snowHeight(pathPosition.x, pathPosition.z) + .024, pathPosition.z)
      rig.rotation.y = yaw
      ahead.set(pathPosition.x + Math.sin(yaw) * .12, 0, pathPosition.z + Math.cos(yaw) * .12)
      behind.set(pathPosition.x - Math.sin(yaw) * .12, 0, pathPosition.z - Math.cos(yaw) * .12)
      rig.rotation.x = -Math.atan2(snowHeight(ahead.x, ahead.z) - snowHeight(behind.x, behind.z), .24) * (1 - upright * .4)
      child.group.position.set(0, .025, upright * .43)
      child.group.rotation.z = descending ? Math.sin(progress * Math.PI) * -.09 : 0
      sled.position.z = -upright * .32
      rope.visible = upright > .4
      const stride = climbing ? Math.sin((cycle - 9) * 5.4) * Math.sin(progress * Math.PI) : 0
      child.legs.forEach((leg, i) => { leg.rotation.x = -(1 - upright) * 1.24 + stride * (i ? -.5 : .5) })
      child.arms.forEach((arm, i) => {
        arm.rotation.x = -(1 - upright) * .8 + upright * (i ? .3 : stride * .35)
        arm.rotation.z = i ? -.12 : .12
      })
    }
    skaters.forEach((skater, i) => {
      const angle = time * .19 + i * Math.PI
      skater.group.position.set(Math.cos(angle) * 1.39, .095, Math.sin(angle) * .76)
      skater.group.rotation.set(0, Math.atan2(-Math.sin(angle) * 1.39, Math.cos(angle) * .76), .1)
      const push = Math.sin(time * 2.3 + i * Math.PI)
      skater.legs.forEach((leg, side) => {
        leg.rotation.x = push * (side ? -.23 : .23)
        leg.rotation.z = Math.max(0, push * (side ? 1 : -1)) * (side ? -.26 : .26)
      })
      skater.arms[0].rotation.set(-.18 + push * .1, 0, .48)
      skater.arms[1].rotation.set(.2 - push * .1, 0, -.48)
    })
    const pack = .5 - .5 * Math.cos(time * .65)
    builder.arms[0].rotation.x = -.45 - pack * .65
    builder.arms[1].rotation.x = -.55 - pack * .6
    builder.group.rotation.z = -.03 - pack * .055
  }
  update(0)
  return { animated, update }
}
