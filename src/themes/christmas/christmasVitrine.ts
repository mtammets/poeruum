import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createSantaDelivery } from './santaDelivery'
import { createChristmasCamera } from './christmasCamera'
import { batchChristmasMeshes } from './christmasBatching'
import { createChristmasMagic } from './christmasMagic'
import { createChristmasVillageLife } from './christmasVillageLife'
import { createChristmasWorkshop } from './christmasWorkshop'
import { christmasStoryTime } from './christmasStory'

export type VitrinePointer = { x: number; y: number }

const palette = {
  snow: '#f5f0e5', paper: '#e9e3d6', green: '#24534a', pine: '#37665b',
  red: '#a7473d', clay: '#c16c57', cream: '#d8bc8d', brass: '#bd9453', wood: '#77503e', ink: '#233f3d',
}

function grain(wood = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')!
  const pixels = context.createImageData(256, 256)
  let seed = 3918
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const value = 243 + (seed / 4294967296) * 12 + (wood ? Math.sin(x * .58 + Math.sin(y * .025) * 2) * 4 : 0)
    const offset = (y * 256 + x) * 4
    pixels.data[offset] = pixels.data[offset + 1] = pixels.data[offset + 2] = value
    pixels.data[offset + 3] = 255
  }
  context.putImageData(pixels, 0, 0)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(3, 3)
  return texture
}

function softDisc() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(.15, '#ffffffcc')
  gradient.addColorStop(.5, '#ffffff35')
  gradient.addColorStop(1, '#ffffff00')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(canvas)
}

function softSmoke() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const context = canvas.getContext('2d')!
  for (const [x, y, radius] of [[43, 53, 34], [57, 43, 30], [33, 37, 25], [61, 61, 24]]) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, '#ffffffb0')
    gradient.addColorStop(.4, '#ffffff75')
    gradient.addColorStop(1, '#ffffff00')
    context.fillStyle = gradient
    context.fillRect(0, 0, 96, 96)
  }
  return new T.CanvasTexture(canvas)
}

function starShape(radius: number, inner = .44) {
  const shape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5
    const r = i % 2 ? radius * inner : radius
    const x = Math.cos(angle) * r, y = Math.sin(angle) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return shape
}

export function createChristmasVitrine(canvas: HTMLCanvasElement, options: { facadeExport?: boolean } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-12, 12, 5, -5, .1, 100)
  const paper = grain()
  const timber = grain(true)
  const haloTexture = softDisc()
  const smokeTexture = softSmoke()
  const materials: T.Material[] = []
  const geometries: T.BufferGeometry[] = []
  const makeMaterial = (color: string, wooden = false) => {
    // Fine color grain keeps the crafted surface without per-pixel bump work.
    const material = new T.MeshStandardMaterial({ color, roughness: .88, map: wooden ? timber : paper })
    materials.push(material)
    return material
  }
  const snowMaterial = makeMaterial(palette.snow)
  const paperMaterial = makeMaterial(palette.paper)
  const greenMaterial = makeMaterial(palette.green)
  const pineMaterial = makeMaterial(palette.pine)
  const woodMaterial = makeMaterial(palette.wood, true)
  const goldMaterial = makeMaterial(palette.brass)
  goldMaterial.metalness = .28
  goldMaterial.roughness = .42
  const redMaterial = makeMaterial(palette.red)
  const darkMaterial = makeMaterial(palette.ink)
  const bulbMaterial = new T.MeshBasicMaterial({ color: '#ffe6ad', toneMapped: false })
  materials.push(bulbMaterial)
  const poolMaterial = new T.MeshBasicMaterial({ map: haloTexture, color: '#ffc978', transparent: true,
    opacity: .3, depthWrite: false, toneMapped: false })
  materials.push(poolMaterial)

  const mesh = (geometry: T.BufferGeometry, material: T.Material | T.Material[], parent: T.Object3D, x = 0, y = 0, z = 0, shadow = true) => {
    geometries.push(geometry)
    const object = new T.Mesh(geometry, material)
    object.position.set(x, y, z)
    object.castShadow = shadow
    object.receiveShadow = shadow
    parent.add(object)
    return object
  }
  const box = (parent: T.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material, shadow = true) =>
    mesh(Math.min(w, h, d) < .15 ? new T.BoxGeometry(w, h, d)
      : new RoundedBoxGeometry(w, h, d, 1, .025), material, parent, x, y, z, shadow)
  const instanced = (geometry: T.BufferGeometry, material: T.Material, parent: T.Object3D, count: number) => {
    geometries.push(geometry)
    const object = new T.InstancedMesh(geometry, material, count)
    parent.add(object)
    return object
  }
  const sheet = (shape: T.Shape, depth: number, material: T.Material | T.Material[], parent: T.Object3D) =>
    mesh(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 1, curveSegments: 28 }), material, parent)
  const glow = (parent: T.Object3D, x: number, y: number, z: number, size: number, opacity: number) => {
    const material = new T.SpriteMaterial({ map: haloTexture, color: '#ffd99b', transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })
    materials.push(material)
    const sprite = new T.Sprite(material)
    sprite.position.set(x, y, z)
    sprite.scale.setScalar(size)
    if (options.facadeExport) sprite.visible = false
    parent.add(sprite)
    return sprite
  }
  const lightPool = (parent: T.Object3D, x: number, z: number, width: number, depth: number, opacity?: number) => {
    const material = opacity === undefined ? poolMaterial : poolMaterial.clone()
    if (opacity !== undefined) { material.opacity = opacity; materials.push(material) }
    const pool = mesh(new T.PlaneGeometry(width, depth), material, parent, x, .065, z, false)
    pool.rotation.x = -Math.PI / 2
    if (options.facadeExport) pool.removeFromParent()
    return pool
  }

  scene.add(new T.HemisphereLight('#d9e8f2', '#7b939b', 1.9))
  const sun = new T.DirectionalLight('#ffe3bf', 2.2)
  sun.position.set(-5, 11, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.camera.left = -12; sun.shadow.camera.right = 12
  sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -8
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 35
  sun.shadow.normalBias = .035
  sun.shadow.bias = -.0001
  sun.shadow.radius = 3
  scene.add(sun)
  scene.add(sun.target)
  const fill = new T.DirectionalLight('#b7d2ef', 1.25)
  fill.position.set(6, 5, -5)
  scene.add(fill)

  const landscape = new T.Group()
  landscape.position.x = -6
  landscape.scale.x = 2.4
  scene.add(landscape)
  for (const [index, color] of ['#799da6', '#a8c0c3', '#d1ded8'].entries()) {
    const shape = new T.Shape()
    shape.moveTo(-15, -2)
    shape.lineTo(-15, 2.8 - index * .35)
    shape.bezierCurveTo(-10, 5.2 - index * .65, -7, 4.8, -3, 2.5 - index * .25)
    shape.bezierCurveTo(1, .9, 2, 4.6 - index * .25, 7, 3.6 - index * .4)
    shape.bezierCurveTo(10, 2.8, 12, 4.8, 15, 4)
    shape.lineTo(15, -2)
    shape.closePath()
    const hill = sheet(shape, .12, makeMaterial(color), landscape)
    hill.position.set(0, -1.6, -18 + index * 1.1)
  }

  const stage = new T.Group()
  stage.name = 'Stationary village centre'
  scene.add(stage)
  // Snow continues beyond the frame, so the village feels like a place to enter.
  const ground = mesh(new T.PlaneGeometry(90, 90), snowMaterial, stage, 0, -.025, 0, false)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  const rearDrift = mesh(new T.SphereGeometry(1, 48, 20), snowMaterial, stage, -3.4, -.1, -2.25)
  rearDrift.scale.set(4.5, .5, 1.6)
  const rightDrift = mesh(new T.SphereGeometry(1, 40, 16), snowMaterial, stage, 4.5, -.13, -2.1)
  rightDrift.scale.set(3, .46, 1.45)

  // A cut-paper path winds between the shop fronts.
  const path = new T.Shape()
  path.moveTo(-1.9, 16)
  path.bezierCurveTo(-3.2, 10, .2, 6, -1.9, 3.8)
  path.bezierCurveTo(-4.7, 2.5, -3.3, 1.2, -.8, .8)
  path.bezierCurveTo(1.6, .3, 3.5, -.6, 5.4, -1.7)
  path.lineTo(5.8, -1.5)
  path.bezierCurveTo(3.2, .4, 1.1, 1.2, -.2, 1.3)
  path.bezierCurveTo(-2.2, 1.8, -3.7, 2.4, -.6, 4)
  path.bezierCurveTo(1, 6, -1.8, 10, -.5, 16)
  path.closePath()
  const trail = mesh(new T.ShapeGeometry(path, 40), makeMaterial('#ded8ca'), stage, 0, .027, 0, false)
  trail.receiveShadow = true
  trail.rotation.x = -Math.PI / 2
  trail.scale.y = -1

  const swayingTrees: { group: T.Group; phase: number; rotation: number }[] = []
  function fir(parent: T.Object3D, x: number, z: number, height: number, color: T.Material, folded = false) {
    const group = new T.Group()
    group.position.set(x, 0, z)
    parent.add(group)
    mesh(new T.CylinderGeometry(.065, .085, height * .38, 7), woodMaterial, group, 0, height * .15, 0)
    if (!folded) {
      // Interlocking, die-cut sheets with visible cream paper edges, rather than cone primitives.
      const outline = new T.Shape()
      const profile = [[0, 1], [-.19, .67], [-.105, .67], [-.27, .39], [-.17, .39], [-.35, .1], [.35, .1], [.17, .39], [.27, .39], [.105, .67], [.19, .67]]
      profile.forEach(([px, py], i) => { if (i === 0) outline.moveTo(px * height, py * height); else outline.lineTo(px * height, py * height) })
      outline.closePath()
      for (let i = 0; i < 2; i++) {
        const foldedSheet = sheet(outline, .045, [color, paperMaterial], group)
        foldedSheet.position.z = -.022
        foldedSheet.rotation.y = Math.PI * i / 2 + .24
      }
      // Three thin snow rests accent the branch shoulders.
      for (const [wide, high] of [[.19, .67], [.27, .39], [.35, .1]]) {
        const shoulder = new T.Shape()
        shoulder.moveTo(-wide * height, high * height)
        shoulder.lineTo(-(wide - .07) * height, (high + .035) * height)
        shoulder.lineTo(-(wide - .075) * height, high * height)
        shoulder.closePath()
        const rest = sheet(shoulder, .056, snowMaterial, group)
        rest.position.z = -.027
        rest.rotation.y = .24
      }
      swayingTrees.push({ group, phase: x * 1.7 + z, rotation: Math.sin(x + z) * .025 })
      return group
    }
    const levels = folded ? 5 : 3
    for (let i = 0; i < levels; i++) {
      const p = i / levels
      const radius = height * (folded ? .29 : .25) * (1 - p * .78)
      const coneHeight = height * (folded ? .33 : .48)
      const cone = mesh(new T.ConeGeometry(radius, coneHeight, folded ? 8 : 5, 1), color, group, 0, height * (.26 + p * .66), 0)
      cone.rotation.y = Math.PI / 8 + i * .12
    }
    swayingTrees.push({ group, phase: x * 1.7 + z, rotation: Math.sin(x + z) * .025 })
    return group
  }

  const farForest = new T.Group()
  stage.add(farForest)
  for (const [x, z, h] of [[-7, -2, 2.5], [-6, -3.2, 3.4], [-4.7, -4.9, 2.7], [-.8, -6.2, 3.1], [.8, -6.3, 2.4], [4.9, -6.2, 1.9], [8.9, -3, 2.5]]) fir(farForest, x, z, h, pineMaterial)

  type Shop = { group: T.Group; door: T.Group; width: number; depth: number; glazing: T.MeshStandardMaterial; phase: number }
  const shops: Shop[] = []
  const chimneys: T.Object3D[] = []
  function shop(x: number, z: number, width: number, height: number, color: string, rotation = 0, stall = false) {
    const group = new T.Group()
    group.position.set(x, .05, z)
    group.rotation.y = rotation
    stage.add(group)
    const wall = makeMaterial(color, true)
    const roofMaterial = color === palette.red ? darkMaterial : redMaterial
    const depth = width * .78
    box(group, width, height, depth, 0, height / 2, 0, wall)
    const roofHeight = width * .66
    const front = new T.Shape()
    front.moveTo(-width / 2, 0); front.lineTo(0, roofHeight); front.lineTo(width / 2, 0); front.closePath()
    const gable = sheet(front, depth, wall, group)
    gable.position.set(0, height, -depth / 2)
    const slope = Math.atan2(roofHeight, width / 2)
    const roofLength = Math.hypot(width / 2, roofHeight) + .17
    for (const side of [-1, 1]) {
      const roof = box(group, roofLength, .12, depth + .32, side * width / 4, height + roofHeight / 2 + .03, 0, roofMaterial)
      roof.rotation.z = -side * slope
      const snow = box(group, roofLength + .015, .07, depth + .34, side * width / 4, height + roofHeight / 2 + .11, -.005, snowMaterial)
      snow.rotation.z = -side * slope
    }
    const glass = new T.MeshStandardMaterial({ color: '#f9d59a', emissive: '#ffb755', emissiveIntensity: .42, roughness: .6 })
    materials.push(glass)
    const face = depth / 2 + .025
    function window(xw: number, yw: number, w: number, h: number, parent: T.Object3D = group, surface = face) {
      box(parent, w + .1, h + .1, .09, xw, yw, surface, darkMaterial, false)
      box(parent, w, h, .05, xw, yw, surface + .06, glass, false)
      box(parent, .035, h, .055, xw, yw, surface + .1, paperMaterial, false)
      box(parent, w, .035, .055, xw, yw, surface + .1, paperMaterial, false)
      box(parent, w + .15, .055, .18, xw, yw - h / 2 - .05, surface + .06, snowMaterial, false)
    }
    window(-width * .2, height * .47, width * .43, height * .43)
    const doorWidth = width * .23
    box(group, doorWidth + .035, height * .65 + .025, .04, width * .29, height * .325, face, darkMaterial, false)
    const door = new T.Group()
    door.position.set(width * .29 - doorWidth / 2, 0, face + .04)
    group.add(door)
    box(door, doorWidth, height * .65, .075, doorWidth / 2, height * .325, 0, darkMaterial, false)
    window(doorWidth / 2, height * .44, width * .14, height * .24, door, .05)
    const wreath = mesh(new T.TorusGeometry(width * .074, width * .02, 5, 12), greenMaterial, door, doorWidth / 2, height * .18, .08, false)
    wreath.rotation.z = .3
    mesh(new T.SphereGeometry(.027, 6, 4), goldMaterial, door, doorWidth * .85, height * .3, .1, false)
    if (!stall) window(0, height + roofHeight * .26, width * .23, width * .32)
    // Every facade is finished so the travelling camera can look past corners.
    const back = new T.Group()
    back.rotation.y = Math.PI
    group.add(back)
    window(0, height * .48, width * .42, height * .4, back)
    if (!stall) window(0, height + roofHeight * .26, width * .23, width * .32, back)
    for (const side of [-1, 1]) {
      const facade = new T.Group()
      facade.rotation.y = side * Math.PI / 2
      group.add(facade)
      window(0, height * .48, depth * .4, height * .4, facade, width / 2 + .025)
    }
    for (let i = 0; i < 5; i++) box(group, width * .009, height * .93, .013, -width * .44 + i * width * .19, height * .49, face - .01, wall, false)
    const step = box(group, width * 1.02, .09, .3, 0, .045, face + .08, paperMaterial)
    step.receiveShadow = true
    if (stall) {
      for (let i = 0; i < 8; i++) {
        const awning = box(group, width / 8 + .004, .055, .47, -width * .5 + (i + .5) * width / 8, height * .8, face + .2, i % 2 ? snowMaterial : roofMaterial, false)
        awning.rotation.x = .18
      }
    } else {
      const chimney = new T.Group()
      chimney.position.set(-width * .28, height + roofHeight * .64, -depth * .2)
      box(chimney, .22, .62, .25, 0, .12, 0, wall)
      box(chimney, .28, .06, .3, 0, .43, 0, snowMaterial)
      group.add(chimney)
      chimneys.push(chimney)
    }
    const garlandPoints = Array.from({ length: 17 }, (_, i) => {
      const p = i / 16
      return new T.Vector3((p - .5) * width * .92, height - .04 - Math.sin(p * Math.PI) * .13, face + .16)
    })
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(garlandPoints), 20, .009, 3, false), goldMaterial, group, 0, 0, 0, false)
    for (let i = 0; i < garlandPoints.length; i += 2) {
      const p = garlandPoints[i]
      mesh(new T.SphereGeometry(.024, 6, 4), bulbMaterial, group, p.x, p.y, p.z, false)
    }
    glow(group, -width * .2, height * .47, face + .14, width * 1.5, .15)
    lightPool(group, -.1, face + .5, width * 1.7, 1.9)
    const building = { group, door, width, depth, glazing: glass, phase: shops.length * 1.35 }
    shops.push(building)
    return building
  }

  const westHome = shop(-4.8, 0, 1.55, 1.85, palette.red, -Math.PI / 2 + .1)
  const eastHome = shop(4.85, -.6, 1.65, 2.05, palette.green, Math.PI / 2 - .15)
  shop(-.9, -2.3, 1.25, 1.85, palette.cream, .04)
  shop(2.4, 1.9, 1.5, 1.12, palette.clay, -.3, true)
  shop(-3, -2.4, 1.6, 1.08, palette.green, .28, true)
  const rearWestHome = shop(-2.6, -3.45, 1.4, 1.7, palette.clay, -.22)
  const rearEastHome = shop(2.85, -3.55, 1.45, 1.85, palette.cream, .25)
  const destinations = [westHome, rearWestHome, rearEastHome, eastHome]
  const workshop = createChristmasWorkshop(stage, {
    mesh, box, sheet, makeMaterial, fir, glow, lightPool,
    snow: snowMaterial, paper: paperMaterial, green: greenMaterial, red: redMaterial,
    wood: woodMaterial, gold: goldMaterial, dark: darkMaterial, bulb: bulbMaterial,
  })
  chimneys.push(...workshop.chimneys)

  const mainTree = fir(stage, .4, .5, 4.75, greenMaterial, true)
  // The cut edges of the folded paper catch light on alternate faces.
  mainTree.children.forEach((child, i) => { if (child instanceof T.Mesh && i > 0) child.material = i % 2 ? greenMaterial : pineMaterial })
  const treeStar = sheet(starShape(.29), .075, goldMaterial, mainTree)
  treeStar.position.set(0, 4.63, -.037)
  const starGlow = glow(mainTree, 0, 4.64, .02, 1.25, .24)
  lightPool(stage, .4, .5, 4.2, 4.2)
  const fairyLights: { phase: number; halo: T.Sprite | null }[] = []
  const wirePoints: T.Vector3[] = []
  for (let i = 0; i < 150; i++) {
    const p = i / 149
    const angle = p * Math.PI * 2 * 4.2
    const radius = 1.21 * (1 - p) + .09
    wirePoints.push(new T.Vector3(Math.cos(angle) * radius, .75 + p * 3.58, Math.sin(angle) * radius))
  }
  mesh(new T.TubeGeometry(new T.CatmullRomCurve3(wirePoints), 150, .012, 4, false), goldMaterial, mainTree, 0, 0, 0, false)
  for (let i = 0; i < 52; i++) {
    const p = i / 51
    const point = wirePoints[Math.round(p * 149)]
    mesh(new T.SphereGeometry(.035, 6, 5), bulbMaterial, mainTree, point.x, point.y, point.z, false)
    const halo = i % 5 === 0 ? glow(mainTree, point.x, point.y, point.z, .35, .3) : null
    fairyLights.push({ phase: p, halo })
    if (i % 7 === 0) mesh(new T.SphereGeometry(.075, 10, 8), redMaterial, mainTree, point.x * .91, point.y - .1, point.z * .91, false)
  }

  function parcel(x: number, z: number, size: number, material: T.Material) {
    const group = new T.Group()
    group.position.set(x, .03, z)
    group.rotation.y = x * .3
    stage.add(group)
    box(group, size, size * .72, size * .8, 0, size * .36, 0, material)
    box(group, size * .13, size * .73, size * .81, 0, size * .36, 0, goldMaterial, false)
    box(group, size * 1.01, size * .73, size * .11, 0, size * .36, 0, goldMaterial, false)
    const bow = mesh(new T.TorusGeometry(size * .12, size * .025, 5, 14), goldMaterial, group, .07, size * .8, 0, false)
    bow.rotation.y = .3
  }
  parcel(-.4, 1.1, .42, redMaterial)
  parcel(.05, 1.42, .3, paperMaterial)
  parcel(1.25, .98, .4, makeMaterial(palette.cream))

  const foreground = new T.Group()
  stage.add(foreground)
  fir(foreground, -8.1, 3.8, 3.4, greenMaterial)
  fir(foreground, 10.8, 4.3, 2.9, greenMaterial)
  fir(foreground, -4.9, 3.8, 1.2, pineMaterial)
  fir(foreground, 5.3, 2.7, 1.55, pineMaterial)

  function lantern(x: number, z: number) {
    const group = new T.Group()
    group.position.set(x, .035, z)
    stage.add(group)
    mesh(new T.CylinderGeometry(.032, .046, .9, 8), darkMaterial, group, 0, .45, 0)
    box(group, .24, .28, .24, 0, 1.04, 0, bulbMaterial, false)
    for (const x of [-.125, .125]) for (const z of [-.125, .125]) box(group, .024, .3, .024, x, 1.04, z, darkMaterial, false)
    box(group, .31, .03, .31, 0, 1.18, 0, darkMaterial, false)
    const cover = mesh(new T.ConeGeometry(.24, .13, 4), darkMaterial, group, 0, 1.26, 0)
    // Align the square roof with the four frame posts, with a small overhang.
    cover.rotation.y = Math.PI / 4
    box(group, .31, .035, .31, 0, .88, 0, goldMaterial, false)
    glow(group, 0, 1.06, 0, 1.15, .26)
    lightPool(group, 0, 0, 2.4, 2.4)
  }
  lantern(-3.95, 1.52)
  lantern(3.9, 1.25)
  lantern(-3.85, -4.35)
  lantern(4, -4.45)

  // Suspended paper stars move like a small window-display mobile.
  const mobiles: { group: T.Group; phase: number }[] = []
  for (const [index, [x, y, z, size]] of [[-5.8, 5.2, -2.2, .48], [5.2, 5.8, -3, .33], [2.4, 6.3, -4, .2]].entries()) {
    const pivot = new T.Group()
    pivot.position.set(x, y + 3, z)
    scene.add(pivot)
    mesh(new T.CylinderGeometry(.008, .008, 3, 4), goldMaterial, pivot, 0, -1.5, 0, false)
    const star = sheet(starShape(size), .045, index === 1 ? paperMaterial : goldMaterial, pivot)
    star.position.set(0, -3, 0)
    mobiles.push({ group: pivot, phase: index * 2 })
  }

  // Two little wooden figures bring a quiet human scale to the village.
  const walkers: T.Group[] = []
  for (const color of [palette.red, palette.green]) {
    const person = new T.Group()
    mesh(new T.ConeGeometry(.085, .27, 8), makeMaterial(color), person, 0, .15, 0)
    mesh(new T.SphereGeometry(.069, 10, 8), makeMaterial('#d2ae87'), person, 0, .33, 0, false)
    mesh(new T.SphereGeometry(.075, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), paperMaterial, person, 0, .36, 0, false)
    mesh(new T.TorusGeometry(.065, .018, 4, 10), goldMaterial, person, 0, .265, 0, false).rotation.x = Math.PI / 2
    stage.add(person)
    walkers.push(person)
  }

  const delivery = createSantaDelivery(stage, workshop.source, destinations, {
    mesh, box, sheet, makeMaterial, instanced,
    red: redMaterial, white: snowMaterial, gold: goldMaterial,
    green: greenMaterial, wood: woodMaterial, dark: darkMaterial,
  })
  const cameraShot = createChristmasCamera(delivery.pose)
  let previousShot = ''
  const beforeMagic = new Set(scene.children)
  const magic = createChristmasMagic(scene, stage, destinations, delivery.pose, geometries, materials)
  if (options.facadeExport) for (const object of [...scene.children]) if (!beforeMagic.has(object)) object.removeFromParent()
  const beforeVillage = new Set([...scene.children, ...stage.children])
  const villageLife = createChristmasVillageLife(scene, stage, {
    mesh, makeMaterial, snow: snowMaterial, paper: paperMaterial, wood: woodMaterial,
    dark: darkMaterial, red: redMaterial, green: greenMaterial, gold: goldMaterial, bulb: bulbMaterial,
  })

  // A ribbon display needs a complete, stationary panorama. Continue the
  // existing village to both edges instead of following Santa into empty space.
  const facadeDecorations: T.Object3D[] = []
  if (options.facadeExport) {
    const before = new Set(stage.children)
    for (const [x, z, w, h, color] of [
      [-33.7, -.4, 1.8, 1.6, palette.cream],
      [-27.8, -.7, 1.65, 1.6, palette.clay], [-9.1, -2.7, 1.45, 1.3, palette.cream],
      [8.35, -1.6, 1.65, 1.7, palette.red], [12.4, -.4, 1.7, 1.55, palette.green],
      [18.5, -.4, 1.8, 1.75, palette.clay],
    ] as const) shop(x, z, w, h, color, 0)
    for (const [x, z, h] of [[-36, -.8, 3.1], [-32, -1.2, 2.5], [-30.5, -.8, 3.1], [-25.6, -1.4, 2.8], [-7.2, -2.1, 2.5], [6.8, -2.5, 2.8], [10.5, -1.2, 2.4], [15.2, -.8, 3.1], [17, -1.2, 2.5], [21, -.8, 3.1]]) fir(stage, x, z, h, greenMaterial)
    for (const x of [-29.2, -25, -10.7, -7.7, 7.2, 10.1, 14]) lantern(x, 1.35)
    for (const object of stage.children) if (!before.has(object)) facadeDecorations.push(object)
  }

  // A few working chimneys in both villages, with visible soft grey wisps.
  // Fewer sprites than the old all-chimney haze, and no new lights or shadows.
  const smokingChimneys = [chimneys[0], chimneys[1], chimneys[3], workshop.chimneys[0], workshop.chimneys[4]]
  const smoke = smokingChimneys.map((chimney, index) => ({
    chimney, position: new T.Vector3(), phase: index * 1.7,
    puffs: Array.from({ length: 8 }, (_, i) => {
      const material = new T.SpriteMaterial({ map: smokeTexture, color: '#a4afad', transparent: true,
        opacity: 0, depthWrite: false })
      materials.push(material)
      const sprite = new T.Sprite(material)
      sprite.name = 'Soft chimney smoke'
      scene.add(sprite)
      return { sprite, offset: i / 8 }
    }),
  }))

  // Snow occupies the same real depth as the scenery; flakes pass behind and in front of it.
  const snowCounts = [1200, 850, 520]
  const snowCount = snowCounts[0]
  const snowPositions = new Float32Array(snowCount * 3)
  const snowSeeds = new Float32Array(snowCount)
  let seed = 217
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (random() - .5) * (options.facadeExport ? 48 : 24)
    snowPositions[i * 3 + 1] = random() * 12
    snowPositions[i * 3 + 2] = (random() - .5) * 14
    snowSeeds[i] = random()
  }
  const snowGeometry = new T.BufferGeometry()
  snowGeometry.setAttribute('position', new T.BufferAttribute(snowPositions, 3))
  snowGeometry.setAttribute('seed', new T.BufferAttribute(snowSeeds, 1))
  geometries.push(snowGeometry)
  const snowShader = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() }, uWind: { value: 0 }, uCenter: { value: new T.Vector2() } },
    vertexShader: `attribute float seed; uniform float uTime; uniform float uPixelRatio; uniform float uWind; uniform vec2 uCenter; varying float opacity; varying float closeness;
      void main() { vec3 p = position;
        float snowWidth = ${options.facadeExport ? '48.' : '24.'};
        p.x = mod(p.x - uCenter.x + snowWidth * .5, snowWidth) - snowWidth * .5 + uCenter.x;
        p.z = mod(p.z - uCenter.y + 7., 14.) - 7. + uCenter.y;
        p.y = mod(p.y - uTime * (.32 + seed * .45) + 120., 12.) - .5;
        p.x += sin(uTime * .35 + seed * 32.) * .38 + uWind * seed * .5;
        p.z += cos(uTime * .22 + seed * 21.) * .18;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        closeness = 1. - smoothstep(3., 22., -mv.z);
        gl_PointSize = (1.5 + seed * 3.4) * (.8 + closeness * .45) * uPixelRatio;
        opacity = (.5 + seed * .42) * (.7 + closeness * .3);
      }`,
    fragmentShader: `varying float opacity; varying float closeness;
      void main() { float d = length(gl_PointCoord - .5); float a = (1. - smoothstep(.08, .5, d)) * opacity;
        gl_FragColor = vec4(mix(vec3(.88, .92, .91), vec3(1., 1., .98), closeness), a); }`,
  })
  materials.push(snowShader)
  const snowfall = new T.Points(snowGeometry, snowShader)
  snowfall.frustumCulled = false
  scene.add(snowfall)

  // The facade film reuses this story and its actors, with clear space around
  // them. Remove the continuous snowy backdrop before static mesh batching.
  // The normal Christmas homepage keeps its complete landscape unchanged.
  if (options.facadeExport) {
    for (const object of [landscape, ground, rearDrift, rightDrift, trail, farForest, foreground]) object.removeFromParent()
    for (const object of [...scene.children, ...stage.children]) {
      if (!beforeVillage.has(object) && !facadeDecorations.includes(object) && object !== snowfall && !smoke.some(s => s.puffs.some(p => p.sprite === object))) object.removeFromParent()
    }
    for (const mobile of mobiles) mobile.group.removeFromParent()
  }

  batchChristmasMeshes(scene, new Set<T.Object3D>([
    stage, ...shops.flatMap(shop => [shop.group, shop.door]),
    ...swayingTrees.map(tree => tree.group), treeStar,
    ...mobiles.map(mobile => mobile.group),
    ...walkers, ...delivery.animated, ...villageLife.animated, ...workshop.animated,
  ]), geometries)

  let mobile = false
  let aspect = 2.3
  let width = 1, height = 1
  let quality = window.matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4 ? 1 : 0
  let sampleTime = 0, sampleFrames = 0
  let sampleAfter = performance.now() + 1200
  let lastTime = 0
  let pulseAt = -100
  let disposed = false
  let shadowTime = -1
  const target = new T.Vector3()
  const cameraOffset = new T.Vector3()
  const facadeActorBounds = new T.Box3(), facadeCorner = new T.Vector3()
  let facadeFit: { left: number; right: number; top: number; bottom: number } | null = null
  function applyQuality() {
    // Preserve Retina edges at every tier. Adapt lighting/effects first; only
    // exceptionally large displays hit the six-megapixel viewport budget.
    const deviceRatio = window.devicePixelRatio || 1
    const pixelRatio = Math.min(deviceRatio, 3,
      Math.max(Math.min(deviceRatio, 1.5), Math.sqrt(6_000_000 / (width * height))))
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    renderer.shadowMap.enabled = quality < 2
    const shadowSize = quality === 0 ? 1536 : 768
    if (sun.shadow.mapSize.x !== shadowSize) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(shadowSize, shadowSize)
    }
    renderer.shadowMap.needsUpdate = true
    snowGeometry.setDrawRange(0, snowCounts[quality])
    snowShader.uniforms.uPixelRatio.value = pixelRatio
    canvas.dataset.quality = ['high', 'balanced', 'lite'][quality]
  }

  function recordFrame(milliseconds: number) {
    if (disposed || !milliseconds || performance.now() < sampleAfter || quality === 2) return
    sampleTime += Math.min(milliseconds, 250)
    sampleFrames++
    if (sampleTime < 1800 || sampleFrames < 12) return
    // Lower cost only after sustained missed frames, never during a single hiccup.
    // Keep the chosen tier for this visit so the picture cannot pump in and out.
    if (sampleTime / sampleFrames > 26) {
      quality++
      applyQuality()
      sampleAfter = performance.now() + 2000
    }
    sampleTime = 0
    sampleFrames = 0
  }

  function resize(nextWidth: number, nextHeight: number) {
    if (!nextWidth || !nextHeight || disposed) return
    width = nextWidth
    height = nextHeight
    aspect = width / height
    mobile = aspect < 1.1
    applyQuality()
  }

  function render(time: number, pointer: VitrinePointer, instant = false) {
    if (disposed) return
    lastTime = time
    const storyTime = christmasStoryTime(time)
    const storyPose = delivery.pose(storyTime)
    shops.forEach(({ group, glazing, phase }) => {
      const reveal = instant ? 1 : T.MathUtils.smoothstep(time, phase * .12, 1.8 + phase * .12)
      group.position.y = .05 - (1 - reveal) * .55
      group.scale.y = .88 + reveal * .12
      glazing.emissiveIntensity = .75 + Math.sin(time * .65 + phase) * .07 + Math.max(0, pointer.x * Math.sign(group.position.x)) * .15
    })
    swayingTrees.forEach(({ group, phase, rotation }) => { group.rotation.z = rotation + Math.sin(time * .48 + phase) * .008 })
    mobiles.forEach(({ group, phase }) => { group.rotation.z = Math.sin(time * .4 + phase) * .035 + pointer.x * -.018; group.rotation.y = Math.sin(time * .25 + phase) * .35 })
    treeStar.rotation.y = Math.sin(time * .3) * .3
    const wave = time - pulseAt
    fairyLights.forEach(({ phase, halo }) => {
      const shimmer = Math.max(0, 1 - Math.abs(wave * .55 - phase) * 9)
      if (halo) halo.material.opacity = .3 + shimmer * .45 + Math.sin(time * .7 + phase * 25) * .04
    })
    starGlow.material.opacity = .24 + Math.sin(time * .5) * .035 + Math.max(0, 1 - Math.abs(wave * .55 - 1) * 5) * .3
    for (const plume of smoke) {
      plume.chimney.getWorldPosition(plume.position)
      for (const { sprite, offset } of plume.puffs) {
        const p = (time / 9 + offset + plume.phase * .1) % 1
        sprite.position.copy(plume.position)
        sprite.position.x += .15 * p + .65 * p * p + Math.sin(p * 4 + plume.phase) * p * .15
        sprite.position.y += .51 + p * 2.1
        sprite.position.z += Math.sin(p * 3 + plume.phase) * p * .16
        sprite.scale.set(.23 + p * .95, .25 + p * .83, 1)
        sprite.material.rotation = plume.phase + p * .65
        sprite.material.opacity = .52 * T.MathUtils.smoothstep(p, 0, .08) * (1 - T.MathUtils.smoothstep(p, .22, 1))
      }
    }
    walkers.forEach((person, i) => {
      const t = time * .075 + i * 2.3
      person.position.set(-2.1 + Math.sin(t) * .45 + i * 5.7, .04 + Math.sin(time * 3 + i) * .006, 3.4 + Math.cos(t) * .25)
      person.rotation.y = Math.cos(t) * .5
    })
    delivery.update(storyTime, mobile, storyPose)
    villageLife.update(time)
    workshop.update(time, storyPose.phase)
    const shot = options.facadeExport
      ? { id: 'facade-panorama', x: -7.5, y: 3.33, z: 0, offsetX: 0, offsetY: 2.4, offsetZ: 28, viewHeight: 7.9 }
      : cameraShot(storyTime, aspect)
    magic.update(time, storyTime, quality, renderer.getPixelRatio(), mobile, shot.x, shot.z)
    target.set(shot.x, shot.y, shot.z)
    cameraOffset.set(shot.offsetX + pointer.x * .2, shot.offsetY + pointer.y * .12, shot.offsetZ)
    camera.position.copy(target).add(cameraOffset)
    camera.lookAt(target)
    const viewHeight = shot.viewHeight
    camera.left = -viewHeight * aspect / 2
    camera.right = viewHeight * aspect / 2
    camera.top = viewHeight / 2
    camera.bottom = -viewHeight / 2
    camera.updateProjectionMatrix()
    snowShader.uniforms.uTime.value = time
    snowShader.uniforms.uWind.value = pointer.x
    snowShader.uniforms.uCenter.value.set(shot.x, shot.z)
    const shadowTexel = 24 / sun.shadow.mapSize.x
    const shadowCenter = Math.round(shot.x / shadowTexel) * shadowTexel
    sun.position.x = shadowCenter - 5
    sun.target.position.x = shadowCenter
    if (time < 3 || instant || shot.id !== previousShot || Math.abs(time - shadowTime) >= 1 / 24) {
      renderer.shadowMap.needsUpdate = true
      shadowTime = time
    }
    previousShot = shot.id
    renderer.render(scene, camera)
    if (options.facadeExport) {
      facadeActorBounds.setFromObject(delivery.animated[0])
      facadeFit = { left: Infinity, right: -Infinity, top: -Infinity, bottom: Infinity }
      for (const x of [facadeActorBounds.min.x, facadeActorBounds.max.x])
        for (const y of [facadeActorBounds.min.y, facadeActorBounds.max.y])
          for (const z of [facadeActorBounds.min.z, facadeActorBounds.max.z]) {
            facadeCorner.set(x, y, z).project(camera)
            facadeFit.left = Math.min(facadeFit.left, facadeCorner.x); facadeFit.right = Math.max(facadeFit.right, facadeCorner.x)
            facadeFit.bottom = Math.min(facadeFit.bottom, facadeCorner.y); facadeFit.top = Math.max(facadeFit.top, facadeCorner.y)
          }
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    scene.traverse(object => { if (object instanceof T.InstancedMesh) object.dispose() })
    new Set(geometries).forEach(geometry => geometry.dispose())
    new Set(materials).forEach(material => material.dispose())
    paper.dispose(); timber.dispose(); haloTexture.dispose(); smokeTexture.dispose()
    sun.shadow.map?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  return { resize, render, dispose, recordFrame, pulse: () => { pulseAt = lastTime }, stats: () => ({
    calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    quality: ['high', 'balanced', 'lite'][quality], pixelRatio: renderer.getPixelRatio(), facadeFit,
  }) }
}
