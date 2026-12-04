import * as T from 'three'
import { santaDeliveryDuration, type DeliveryShop, type santaDeliveryPose } from './santaDelivery'
import { parcelTiming, personalDelivery } from './christmasStory'

type Pose = ReturnType<typeof santaDeliveryPose>

// Three small particle batches provide the magic without bloom passes or extra
// lights. The flight trail is sampled once; its fading and drift run on the GPU.
export function createChristmasMagic(scene: T.Scene, stage: T.Group, homes: readonly DeliveryShop[], poseAt: (time: number) => Pose,
  geometries: T.BufferGeometry[], materials: T.Material[]) {
  const uniforms = {
    uTime: { value: 0 }, uStoryTime: { value: 0 }, uPixelRatio: { value: 1 },
    uScale: { value: .82 }, uDensity: { value: 1 },
    uDuration: { value: santaDeliveryDuration },
    uCenter: { value: new T.Vector2() },
  }
  const fragmentShader = `varying float vOpacity; varying float vGold;
    void main() {
      vec2 p = (gl_PointCoord - .5) * 2.;
      float core = exp(-dot(p, p) * 7.);
      float rays = exp(-abs(p.x) * 26. - abs(p.y) * 3.)
        + exp(-abs(p.y) * 26. - abs(p.x) * 3.);
      float alpha = (core * .8 + rays * .32) * vOpacity;
      if (alpha < .008) discard;
      gl_FragColor = vec4(mix(vec3(1., .9, .65), vec3(1., .65, .25), vGold), alpha);
    }`
  const header = `uniform float uTime; uniform float uStoryTime; uniform float uPixelRatio;
    uniform float uScale; uniform float uDensity; uniform float uDuration; uniform vec2 uCenter; attribute float seed;
    varying float vOpacity; varying float vGold;`
  function points(geometry: T.BufferGeometry, vertexShader: string) {
    geometries.push(geometry)
    const material = new T.ShaderMaterial({ uniforms, vertexShader: header + vertexShader, fragmentShader,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })
    materials.push(material)
    const cloud = new T.Points(geometry, material)
    cloud.frustumCulled = false
    stage.add(cloud)
    return cloud
  }
  const seedAt = (index: number) => {
    let value = Math.imul(index + 1, 0x45d9f3b)
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296
  }
  // A translucent northern-light ribbon sits between the paper hills and trees.
  const veilGeometry = new T.PlaneGeometry(64, 2.4, 96, 1)
  geometries.push(veilGeometry)
  const veilMaterial = new T.ShaderMaterial({ uniforms, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: `uniform float uTime; varying vec2 vUv;
      void main() { vUv = uv; vec3 p = position;
        p.y += sin(p.x * .27 + uTime * .055) * .32 + sin(p.x * .51 - uTime * .035) * .12;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main() {
        float ribbon = exp(-pow((vUv.y - .48) * 4.7, 2.));
        float threads = .68 + .32 * sin(vUv.x * 115. + sin(vUv.x * 19. + uTime * .09) * 3.);
        float edges = smoothstep(0., .18, vUv.x) * (1. - smoothstep(.82, 1., vUv.x));
        vec3 color = mix(vec3(.32, .8, .66), vec3(.9, .68, .43), .5 + .5 * sin(vUv.x * 8. + uTime * .045));
        gl_FragColor = vec4(color, ribbon * threads * edges * .22);
      }`,
  })
  materials.push(veilMaterial)
  const veil = new T.Mesh(veilGeometry, veilMaterial)
  veil.position.set(-7, 1.45, -8.6)
  scene.add(veil)
  const ambientCount = 150
  const ambientPosition = new Float32Array(ambientCount * 3)
  const ambientSeed = new Float32Array(ambientCount)
  for (let i = 0; i < ambientCount; i++) {
    ambientPosition.set([(seedAt(i * 3) - .5) * 18, .35 + seedAt(i * 3 + 1) * 4.8, (seedAt(i * 3 + 2) - .5) * 12], i * 3)
    ambientSeed[i] = seedAt(i * 7)
  }
  const ambientGeometry = new T.BufferGeometry()
  ambientGeometry.setAttribute('position', new T.BufferAttribute(ambientPosition, 3))
  ambientGeometry.setAttribute('seed', new T.BufferAttribute(ambientSeed, 1))
  points(ambientGeometry, `void main() {
    vec3 p = position;
    p.x = mod(p.x - uCenter.x + 9., 18.) - 9. + uCenter.x;
    p.z = mod(p.z - uCenter.y + 6., 12.) - 6. + uCenter.y;
    p.x += sin(uTime * .15 + seed * 31.) * .16;
    p.y += sin(uTime * .23 + seed * 21.) * .12;
    float twinkle = pow(.5 + .5 * sin(uTime * (.55 + seed * .2) + seed * 47.), 5.);
    vOpacity = twinkle * .65; vGold = seed * .45;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    gl_PointSize = (3. + seed * 6.) * uPixelRatio;
  }`)

  const trailCount = 2560
  const trailPosition = new Float32Array(trailCount * 3)
  const trailOffset = new Float32Array(trailCount * 3)
  const births = new Float32Array(trailCount)
  const thrust = new Float32Array(trailCount)
  const trailSeed = new Float32Array(trailCount)
  const rotation = new T.Euler(), quaternion = new T.Quaternion(), offset = new T.Vector3()
  for (let i = 0; i < trailCount; i++) {
    const born = i / trailCount * santaDeliveryDuration
    const pose = poseAt(born)
    births[i] = born
    thrust[i] = pose.thrust
    trailSeed[i] = seedAt(i)
    trailPosition.set(pose.position.toArray(), i * 3)
    quaternion.setFromEuler(rotation.set(pose.bank, pose.heading, pose.pitch, 'YZX'))
    offset.set(-.94, .36, (i % 2 ? 1 : -1) * .27).applyQuaternion(quaternion)
    trailOffset.set(offset.toArray(), i * 3)
  }
  const trailGeometry = new T.BufferGeometry()
  trailGeometry.setAttribute('position', new T.BufferAttribute(trailPosition, 3))
  trailGeometry.setAttribute('offset', new T.BufferAttribute(trailOffset, 3))
  trailGeometry.setAttribute('birth', new T.BufferAttribute(births, 1))
  trailGeometry.setAttribute('thrust', new T.BufferAttribute(thrust, 1))
  trailGeometry.setAttribute('seed', new T.BufferAttribute(trailSeed, 1))
  points(trailGeometry, `attribute vec3 offset; attribute float birth; attribute float thrust;
    void main() {
      float age = mod(uStoryTime - birth + uDuration, uDuration);
      float life = clamp(1. - age / 3.2, 0., 1.);
      vec3 p = position + offset * uScale;
      p.x += sin(seed * 32. + age * 2.) * age * .035;
      p.z += cos(seed * 27. + age * 1.4) * age * .045;
      p.y += age * (.025 + seed * .04);
      vOpacity = life * life * thrust * step(seed, uDensity);
      vGold = .15 + (1. - life) * .65;
      gl_Position = vOpacity < .005 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(p, 1.);
      gl_PointSize = (4. + seed * 6.) * uPixelRatio;
    }`)

  const burstCount = 36 * homes.length
  const burstPosition = new Float32Array(burstCount * 3)
  const burstSeed = new Float32Array(burstCount)
  const burstBirth = new Float32Array(burstCount)
  const origin = new T.Vector3()
  homes.forEach((home, index) => {
    const handoff = index === personalDelivery.index
    origin.set(home.width * .29, handoff ? .65 : .22, home.depth / 2 + (handoff ? .4 : .85))
    home.group.localToWorld(origin)
    stage.worldToLocal(origin)
    for (let i = 0; i < 36; i++) {
      const particle = index * 36 + i
      burstPosition.set(origin.toArray(), particle * 3)
      burstSeed[particle] = seedAt(i * 5 + index)
      burstBirth[particle] = parcelTiming(index).impact
    }
  })
  const burstGeometry = new T.BufferGeometry()
  burstGeometry.setAttribute('position', new T.BufferAttribute(burstPosition, 3))
  burstGeometry.setAttribute('seed', new T.BufferAttribute(burstSeed, 1))
  burstGeometry.setAttribute('birth', new T.BufferAttribute(burstBirth, 1))
  points(burstGeometry, `attribute float birth;
    void main() {
      float age = mod(uStoryTime - birth + uDuration, uDuration);
      float progress = clamp(age / 2.4, 0., 1.);
      float angle = seed * 62.83 + age * .8;
      vec3 p = position + vec3(cos(angle) * .36 * progress, sin(progress * 3.14159) * (.2 + seed * .5), sin(angle) * .36 * progress);
      vOpacity = sin(progress * 3.14159) * step(seed, uDensity); vGold = seed * .6;
      gl_Position = vOpacity < .005 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(p, 1.);
      gl_PointSize = (3. + seed * 5.) * uPixelRatio;
    }`)

  return {
    update(time: number, storyTime: number, quality: number, pixelRatio: number, compact: boolean, centerX: number, centerZ: number) {
      uniforms.uTime.value = time
      uniforms.uStoryTime.value = storyTime % santaDeliveryDuration
      uniforms.uPixelRatio.value = pixelRatio
      uniforms.uScale.value = compact ? .72 : .82
      uniforms.uDensity.value = [1, .75, .45][quality]
      uniforms.uCenter.value.set(centerX, centerZ)
      ambientGeometry.setDrawRange(0, [150, 100, 64][quality])
    },
  }
}
