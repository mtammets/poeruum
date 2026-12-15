import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';
import {glassMaterial} from './mall-glass.js';
import {LIFT_FLOORS} from './mall-lift-layout.js';

export function buildLiftShaft(lift, {box, glassPanel, picture, texture}) {
  if (!lift) return;
  const {x, z, footprint: r, height: h} = lift, top = LIFT_FLOORS[1] + h + .22;
  box(x, top + .04, z, 2.7, .1, 2.7, 'ink');
  for (const xx of [r.x0, r.x1]) for (const zz of [r.z0, r.z1]) {
    box(xx, top / 2, zz, .11, top, .11, 'ink');
    box(xx + (xx < x ? .057 : -.057), top / 2, zz, .018, top, .06, 'brass');
  }
  for (const y of [.05, LIFT_FLOORS[1] - .12, top]) {
    for (const zz of [r.z0, r.z1]) box(x, y, zz, 2.7, .12, .12, 'ink');
    for (const xx of [r.x0, r.x1]) box(xx, y, z, .12, .12, 2.6, 'ink');
  }
  for (const xx of [r.x0, r.x1]) glassPanel(xx, top / 2, z, 2.5, top - .12, Math.PI / 2, 'upper');
  glassPanel(x, top / 2, r.z1, 2.5, top - .12, 0, 'upper');
  // The door pockets are glazed too; neither landing is an open shaft.
  for (const side of [-1, 1]) glassPanel(x + side * 1.1, top / 2, r.z0, .35, top - .12, 0, 'upper');
  const label = texture((ctx, w, hh) => {
    ctx.fillStyle = '#19352e'; ctx.fillRect(0, 0, w, hh);
    ctx.fillStyle = '#ecdab4'; ctx.font = '500 52px Archivo'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('LIFT', w / 2, hh / 2);
  }, 256, 96);
  for (const floor of LIFT_FLOORS) {
    box(x, floor + h - .1, r.z0, 2.5, .28, .18, 'ink');
    box(x, floor + h + .05, r.z0 - .1, 2.35, .025, .025, 'brass');
    for (const side of [-1, 1]) box(x + side * .89, floor + h / 2, r.z0, .065, h, .16, 'brass');
    box(x, floor - .015, r.z0 - .03, 1.78, .06, .25, 'steel');
    box(x + 1.08, floor + 1.3, r.z0 - .1, .17, .36, .055, 'ink');
    box(x + 1.08, floor + 1.31, r.z0 - .134, .065, .065, .015, 'cream');
    picture(label, x, floor + h - .09, r.z0 - .101, .72, .27, Math.PI);
    box(x, floor + h - .1, r.z1, 1.15, .28, .09, 'ink');
    picture(label, x, floor + h - .09, r.z1 + .051, .72, .27);
  }
  const middleBottom = LIFT_FLOORS[0] + h + .07, middleTop = LIFT_FLOORS[1] - .18;
  glassPanel(x, (middleBottom + middleTop) / 2, r.z0, 1.72, middleTop - middleBottom, 0, 'upper');
}

// Four draw calls for the moving cabin and all telescopic doors. No real-time
// shadows, reflections, lights or offscreen renders are added to the Pi.
export function createLiftMotion(stage, lift) {
  if (!lift) return {update() {}, dispose() {}};
  const {x, z, height: h, footprint: r} = lift;
  function geometry(pieces) {
    const parts = pieces.map(([w, hh, d, xx, yy, zz, color]) => {
      const g = new T.BoxGeometry(w, hh, d).toNonIndexed(); g.translate(xx, yy, zz);
      const c = new T.Color(color), colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
      g.setAttribute('color', new T.BufferAttribute(colors, 3)); return g;
    });
    const merged = mergeGeometries(parts); parts.forEach(p => p.dispose()); return merged;
  }
  const pieces = [[2.34, .16, 2.32, 0, -.08, 0, '#34483e'], [2.26, .025, 2.24, 0, .012, 0, '#baae91'],
    [2.34, .12, 2.32, 0, h - .08, 0, '#19352e'], [2.08, .015, 2.06, 0, h - .15, 0, '#ffe4ab']];
  for (const side of [-1, 1]) {
    for (const zz of [-1.12, 1.12]) pieces.push([.05, h, .05, side * 1.13, h / 2, zz, '#b5965d']);
    pieces.push([.035, .045, 2.1, side * 1.08, 1.32, 0, '#b5965d']);
  }
  pieces.push([2.12, .045, .035, 0, 1.32, 1.08, '#b5965d']);
  const material = new T.MeshLambertMaterial({vertexColors: true});
  const cabin = new T.Mesh(geometry(pieces), material); cabin.name = 'Lift cabin';
  const panes = [];
  for (const [xx, zz, rotation] of [[-1.13, 0, Math.PI / 2], [1.13, 0, Math.PI / 2], [0, 1.13, 0]]) {
    const g = new T.PlaneGeometry(2.2, h - .18); g.rotateY(rotation); g.translate(xx, h / 2, zz); panes.push(g);
  }
  const cabinGlass = new T.Mesh(mergeGeometries(panes), glassMaterial({opacity: .025, reflection: .055}));
  panes.forEach(p => p.dispose()); cabinGlass.name = 'Lift cabin glazing';
  const leaf = lift.doorWidth / 4;
  const doorGeometry = geometry([[leaf, .045, .045, 0, .022, 0, '#b5965d'], [leaf, .045, .045, 0, h - .19, 0, '#b5965d'],
    ...[-1, 1].map(side => [.026, h - .17, .045, side * (leaf / 2 - .013), (h - .17) / 2, 0, '#19352e'])]);
  const frames = new T.InstancedMesh(doorGeometry, material, 12);
  const glassGeometry = new T.PlaneGeometry(leaf - .04, h - .23); glassGeometry.translate(0, (h - .17) / 2, 0);
  const glass = new T.InstancedMesh(glassGeometry, glassMaterial({opacity: .06, reflection: .06}), 12);
  for (const mesh of [frames, glass]) {mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.frustumCulled = false;}
  const meshes = [cabin, cabinGlass, frames, glass]; stage.life.add(...meshes);
  const object = new T.Object3D(); let last = '';
  function update(s) {
    const key = [s.y, s.door, s.floor].join(':'); if (key === last) return; last = key;
    cabin.position.set(x, s.y, z); cabinGlass.position.copy(cabin.position);
    let i = 0;
    for (const level of [0, 1, 2]) {
      const y = level === 2 ? s.y : LIFT_FLOORS[level], open = level === 2 || level === s.floor ? s.door : 0;
      for (const side of [-1, 1]) for (const panel of [0, 1]) {
        const closed = leaf * (panel + .5), opened = 1.075;
        object.position.set(x + side * (closed + (opened - closed) * open), y, (level === 2 ? z - 1.13 : r.z0 - .015) + panel * .05);
        object.updateMatrix(); frames.setMatrixAt(i, object.matrix); glass.setMatrixAt(i++, object.matrix);
      }
    }
    frames.instanceMatrix.needsUpdate = glass.instanceMatrix.needsUpdate = true;
  }
  update({y: LIFT_FLOORS[0], door: 0, floor: 0});
  return {update, dispose() {
    for (const mesh of meshes) {stage.life.remove(mesh); mesh.geometry.dispose();}
    material.dispose(); cabinGlass.material.dispose(); glass.material.dispose();
  }};
}
