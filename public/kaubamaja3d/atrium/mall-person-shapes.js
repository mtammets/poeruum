import * as T from '../vendor/three.module.min.js';

function profileGeometry(profile, segments = 24) {
  const points = new T.CatmullRomCurve3(profile.map(([radius, y, depth]) => new T.Vector3(radius, y, depth))).getPoints(32);
  const positions = [], indices = [];
  let height = profile[0][1];
  for (const p of points) {
    height = Math.max(height, p.y);
    for (let j = 0; j <= segments; j++) {
      const angle = j / segments * Math.PI * 2;
      positions.push(Math.max(0, p.x) * Math.cos(angle), height, Math.max(0, p.z) * Math.sin(angle));
    }
  }
  for (let i = 0; i < points.length - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * (segments + 1) + j, b = a + segments + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

const coatProfile = [
  [0, .735, 0], [.16, .735, .115], [.215, .755, .147], [.229, .82, .158],
  [.23, .98, .164], [.24, 1.14, .17], [.237, 1.23, .157], [.213, 1.29, .137],
  [.151, 1.335, .104], [.09, 1.36, .078], [0, 1.36, 0],
];

export function coatGeometry() {return profileGeometry(coatProfile);}

export function formalwearGeometry() {
  const profile = new T.CatmullRomCurve3(coatProfile.map(p => new T.Vector3(...p))).getPoints(32);
  const depth = (x, y) => {
    const index = Math.max(1, profile.findIndex(p => p.y >= y));
    const a = profile[index - 1], b = profile[index], t = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y || 1)));
    const width = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
    return z * Math.sqrt(Math.max(0, 1 - (x / Math.max(.001, width)) ** 2));
  };
  // Subdivide the fabric panels so they follow the rounded jacket surface.
  const panel = (outlines, offset) => {
    const positions = [], indices = [], vertices = new Map();
    const vertex = p => {
      const key = `${p.x.toFixed(7)},${p.y.toFixed(7)}`;
      if (!vertices.has(key)) {vertices.set(key, positions.length / 3); positions.push(p.x, p.y, depth(p.x, p.y) + offset);}
      return vertices.get(key);
    };
    const triangle = (a, b, c, level) => {
      if (!level) {indices.push(vertex(a), vertex(b), vertex(c)); return;}
      const ab = a.clone().lerp(b, .5), bc = b.clone().lerp(c, .5), ca = c.clone().lerp(a, .5);
      triangle(a, ab, ca, level - 1); triangle(ab, b, bc, level - 1);
      triangle(ca, bc, c, level - 1); triangle(ab, bc, ca, level - 1);
    };
    for (const outline of outlines) {
      const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
      const flat = new T.ShapeGeometry(shape), p = flat.attributes.position;
      for (let i = 0; i < flat.index.count; i += 3) triangle(
        new T.Vector3().fromBufferAttribute(p, flat.index.getX(i)),
        new T.Vector3().fromBufferAttribute(p, flat.index.getX(i + 1)),
        new T.Vector3().fromBufferAttribute(p, flat.index.getX(i + 2)), 3);
      flat.dispose();
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
  };
  const mirror = points => [-1, 1].map(side => points.map(([x, y]) => [x * side, y]));
  const bow = new T.Shape();
  bow.moveTo(0, -.018); bow.lineTo(-.104, -.049); bow.quadraticCurveTo(-.122, -.053, -.122, -.032);
  bow.lineTo(-.122, .032); bow.quadraticCurveTo(-.122, .053, -.104, .049); bow.lineTo(0, .018);
  bow.lineTo(.104, .049); bow.quadraticCurveTo(.122, .053, .122, .032);
  bow.lineTo(.122, -.032); bow.quadraticCurveTo(.122, -.053, .104, -.049); bow.closePath();
  return {
    shirt: panel([[[-.09, 1.335], [.09, 1.335], [.105, 1.28], [0, 1.025], [-.105, 1.28]]], .009),
    lapel: panel(mirror([[.07, 1.335], [.18, 1.285], [.135, 1.225], [.112, 1.24], [.158, 1.19], [.012, 1.025], [.085, 1.265]]), .017),
    collar: panel(mirror([[.008, 1.335], [.09, 1.335], [.102, 1.28], [.05, 1.25]]), .026),
    bow: new T.ExtrudeGeometry(bow, {depth: .026, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 2, steps: 1, curveSegments: 8}).translate(0, 0, -.013),
  };
}

export function shoeGeometry() {
  const shape = profileGeometry([
    [0, -.5, 0], [.44, -.5, .45], [.49, -.40, .49], [.49, -.19, .5],
    [.46, .06, .48], [.37, .33, .39], [.19, .49, .24], [0, .53, 0],
  ]);
  const positions = shape.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i), z = positions.getZ(i);
    // A lower rounded toe and a fuller heel replace the rectangular block.
    positions.setXYZ(i, positions.getX(i) * (z < 0 ? .9 : 1), -.5 + (y + .5) * (1 - Math.max(0, z) * .4), z - Math.max(0, y) * .19);
  }
  shape.computeVertexNormals();
  return shape;
}

export function hairGeometry() {
  const positions = [], indices = [], sides = 28, rows = 14;
  for (let row = 0; row <= rows; row++) for (let j = 0; j <= sides; j++) {
    const angle = j / sides * Math.PI * 2, front = Math.sin(angle);
    const hairline = front > 0 ? .065 + .10 * front + .025 * Math.sin(angle * 3) : .065 + .15 * front;
    const theta = row / rows * Math.acos(hairline / .335);
    positions.push(.301 * Math.sin(theta) * Math.cos(angle), .335 * Math.cos(theta), .282 * Math.sin(theta) * Math.sin(angle));
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

export function smileGeometry(headGeometry) {
  const material = new T.MeshBasicMaterial(), face = new T.Mesh(headGeometry, material);
  face.scale.set(.29, .31, .27); face.updateMatrixWorld(true);
  const ray = new T.Raycaster(), positions = [], indices = [], segments = 32;
  ray.ray.direction.set(0, 0, -1);
  for (let i = 0; i <= segments; i++) {
    const angle = i / segments * Math.PI;
    for (const radius of [.049, .067]) {
      const x = Math.cos(angle) * radius, y = -.125 - Math.sin(angle) * radius;
      ray.ray.origin.set(x, y, 1);
      // Follow the rendered head's facets, with only enough clearance to
      // prevent z-fighting. A flat arc otherwise floats in front of the chin.
      const hit = ray.intersectObject(face, false)[0];
      positions.push(x, y, hit.point.z + .0015);
    }
    if (i < segments) {const a = i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);}
  }
  material.dispose();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}

export function clothingSection(a, b, c, t, point, tangent) {
  const second = t > .5, s = second ? t * 2 - 1 : t * 2, s2 = s * s, s3 = s2 * s;
  for (let k = 0; k < 3; k++) {
    const p0 = second ? a[k] : 2 * a[k] - b[k], p1 = second ? b[k] : a[k];
    const p2 = second ? c[k] : b[k], p3 = second ? 2 * c[k] - b[k] : c[k];
    const q = -p0 + p2, r = 2 * p0 - 5 * p1 + 4 * p2 - p3, z = -p0 + 3 * p1 - 3 * p2 + p3;
    point.setComponent(k, .5 * (2 * p1 + q * s + r * s2 + z * s3));
    tangent.setComponent(k, q + 2 * r * s + 3 * z * s2);
  }
}

const RINGS = 17, SIDES = 12, STRIDE = SIDES + 1;
const VERTICES = RINGS * STRIDE + 2;
const INDICES = (RINGS - 1) * SIDES * 6 + SIDES * 6;
const circle = Array.from({length: STRIDE}, (_, i) => [Math.cos(i / SIDES * Math.PI * 2), Math.sin(i / SIDES * Math.PI * 2)]);

// Each sleeve/trouser leg is one closed surface passing through all three joints.
// One pooled draw call serves the visible people; no per-frame mesh allocation.
export function createClothing(scene, maxPeople) {
  const capacity = maxPeople * 4;
  const geometry = new T.BufferGeometry();
  const positions = new Float32Array(capacity * VERTICES * 3);
  const normals = new Float32Array(positions.length), colors = new Float32Array(positions.length);
  const indices = new Uint32Array(capacity * INDICES);
  let cursor = 0;
  for (let part = 0; part < capacity; part++) {
    const base = part * VERTICES;
    for (let ring = 0; ring < RINGS - 1; ring++) for (let j = 0; j < SIDES; j++) {
      const a = base + ring * STRIDE + j, b = a + STRIDE;
      indices.set([a, a + 1, b, b, a + 1, b + 1], cursor); cursor += 6;
    }
    for (let j = 0; j < SIDES; j++) {
      const end = base + (RINGS - 1) * STRIDE;
      indices.set([base + RINGS * STRIDE, base + j + 1, base + j,
        base + RINGS * STRIDE + 1, end + j, end + j + 1], cursor); cursor += 6;
    }
  }
  for (const [name, array] of [['position', positions], ['normal', normals], ['color', colors]]) {
    geometry.setAttribute(name, new T.BufferAttribute(array, 3).setUsage(T.DynamicDrawUsage));
  }
  geometry.setIndex(new T.BufferAttribute(indices, 1)); geometry.setDrawRange(0, 0);
  geometry.boundingBox = new T.Box3(); geometry.boundingSphere = new T.Sphere();
  const material = new T.MeshLambertMaterial({vertexColors: true});
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Continuous sleeves and trousers'; mesh.frustumCulled = false;
  scene.add(mesh);
  const point = new T.Vector3(), tangent = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3();
  const normal = new T.Vector3(), world = new T.Vector3(), bounds = geometry.boundingBox;
  const axis = new T.Vector3(1, 0, 0);
  let count = 0;

  function vertex(index, x, y, z, nx, ny, nz, matrix, color) {
    const m = matrix.elements, offset = index * 3;
    positions[offset] = m[0] * x + m[4] * y + m[8] * z + m[12];
    positions[offset + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    positions[offset + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    normal.set(m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz, m[2] * nx + m[6] * ny + m[10] * nz).normalize();
    normal.toArray(normals, offset);
    colors[offset] = color.r; colors[offset + 1] = color.g; colors[offset + 2] = color.b;
    world.fromArray(positions, offset); bounds.expandByPoint(world);
  }

  return {
    begin() {count = 0; bounds.makeEmpty();},
    add(matrix, a, b, c, radii, color, roundShoulder = false, forearmColor = null, sleeveEnd = .5, reinforcement = null) {
      if (count >= capacity) throw new RangeError('Clothing capacity exceeded');
      const base = count++ * VERTICES;
      const split = Math.max(1, Math.min(RINGS - 3, Math.round(sleeveEnd * (RINGS - 2))));
      let frameReady = false;
      for (let ring = 0; ring < RINGS; ring++) {
        // Coincident rings keep the fabric edge sharp, without blending skin into the sleeve.
        const t = forearmColor ? (ring <= split ? ring / split * sleeveEnd : sleeveEnd + (ring - split - 1) / (RINGS - split - 2) * (1 - sleeveEnd)) : ring / (RINGS - 1);
        const half = t < .5 ? 0 : 1, s = (t - half * .5) * 2;
        const shoulder = roundShoulder ? Math.sqrt(1 - (1 - Math.min(1, t / .18)) ** 2) : 1;
        const baseRadius = radii[half] + (radii[half + 1] - radii[half]) * s * s * (3 - 2 * s);
        const radius = baseRadius * shoulder;
        clothingSection(a, b, c, t, point, tangent);
        const length = Math.max(.00001, tangent.length()); tangent.divideScalar(length);
        // Transport the cross section through the bend; switching reference
        // axes halfway around an elbow otherwise twists the sleeve into a notch.
        if (frameReady) u.addScaledVector(tangent, -u.dot(tangent));
        if (!frameReady || u.lengthSq() < .000001) {
          axis.set(Math.abs(tangent.x) > .95 ? 0 : 1, Math.abs(tangent.x) > .95 ? 1 : 0, 0);
          v.crossVectors(tangent, axis).normalize(); u.crossVectors(v, tangent);
        }
        u.normalize(); v.crossVectors(tangent, u).normalize(); frameReady = true;
        const shoulderSlope = roundShoulder && t > 0 && t < .18 ? (1 - t / .18) / (.18 * shoulder) : 0;
        const taper = ((radii[half + 1] - radii[half]) * 12 * s * (1 - s) * shoulder + baseRadius * shoulderSlope) / length;
        for (let j = 0; j <= SIDES; j++) {
          const [cos, sin] = circle[j], nx = u.x * cos + v.x * sin, ny = u.y * cos + v.y * sin, nz = u.z * cos + v.z * sin;
          const fabric = reinforcement && t >= .375 && t <= .625 && sin > .45 ? reinforcement : color;
          vertex(base + ring * STRIDE + j, point.x + radius * nx, point.y + radius * ny, point.z + radius * nz,
            nx - tangent.x * taper, ny - tangent.y * taper, nz - tangent.z * taper, matrix, forearmColor && ring > split ? forearmColor : fabric);
        }
        if (ring === 0 || ring === RINGS - 1) {
          const sign = ring === 0 ? -1 : 1;
          vertex(base + RINGS * STRIDE + (ring ? 1 : 0), point.x, point.y, point.z,
            tangent.x * sign, tangent.y * sign, tangent.z * sign, matrix, forearmColor && ring ? forearmColor : color);
        }
      }
    },
    finish() {
      geometry.setDrawRange(0, count * INDICES);
      for (const attribute of Object.values(geometry.attributes)) {
        attribute.clearUpdateRanges();
        if (count) {attribute.addUpdateRange(0, count * VERTICES * 3); attribute.needsUpdate = true;}
      }
      bounds.getBoundingSphere(geometry.boundingSphere);
      mesh.visible = count > 0;
    },
    dispose() {mesh.removeFromParent(); geometry.dispose(); material.dispose();},
  };
}
