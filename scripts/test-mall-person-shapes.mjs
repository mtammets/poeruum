import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';
import {coatGeometry, shoeGeometry, hairGeometry, createClothing} from '../public/kaubamaja3d/atrium/mall-person-shapes.js';

const matrix = new T.Matrix4().compose(new T.Vector3(7, 5.85, -12), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), .7), new T.Vector3(1.45, 1.45, 1.45));
const color = new T.Color('#617f95');
const close = (a, b, tolerance = .00001) => assert(Math.abs(a - b) < tolerance, `${a} != ${b}`);

test('rounded body, hair and shoe geometry remains finite and preserves the shoe contact plane', () => {
  for (const make of [coatGeometry, shoeGeometry, hairGeometry]) {
    const geometry = make();
    for (const attribute of Object.values(geometry.attributes)) assert(attribute.array.every(Number.isFinite));
    assert(geometry.index.array.every(index => index < geometry.attributes.position.count));
    geometry.computeBoundingBox();
    assert(!geometry.boundingBox.isEmpty());
    if (make === shoeGeometry) close(geometry.boundingBox.min.y, -.5);
    geometry.dispose();
  }
});

test('standing, walking, seated and bent arm surfaces keep their joints and continuous cross sections', () => {
  const scene = new T.Scene(), clothing = createClothing(scene, 1);
  const poses = [
    [[.13, .79, 0], [.13, .48, 0], [.13, .245, 0]],
    [[.13, .79, 0], [.13, .52, .13], [.13, .345, .29]],
    [[.13, .79, 0], [.13, .68, .45], [.13, .3, .47]],
    [[.195, 1.245, 0], [.33, 1.02, .16], [.13, 1.07, .38]],
  ];
  for (const [a, b, c] of poses) {
    clothing.begin(); clothing.add(matrix, a, b, c, [.106, .094, .076], color); clothing.finish();
    const geometry = scene.children[0].geometry, positions = geometry.attributes.position, normals = geometry.attributes.normal;
    const used = Math.max(...geometry.index.array.slice(0, geometry.drawRange.count)) + 1;
    assert(positions.array.slice(0, used * 3).every(Number.isFinite));
    assert(normals.array.slice(0, used * 3).every(Number.isFinite));
    const point = new T.Vector3(), normal = new T.Vector3();
    for (let i = 0; i < used; i++) {
      point.fromBufferAttribute(positions, i);
      assert(geometry.boundingBox.containsPoint(point), 'posed geometry has current bounds');
      normal.fromBufferAttribute(normals, i); close(normal.length(), 1);
    }
    // Both capped endpoints follow the original joints after translation,
    // rotation and person scale, including the upper floor.
    for (const [joint, offset] of [[a, used - 2], [c, used - 1]]) {
      const expected = new T.Vector3(...joint).applyMatrix4(matrix);
      assert(new T.Vector3().fromBufferAttribute(positions, offset).distanceTo(expected) < .00001);
    }
    // A cross section on either side of the middle joint stays full-width;
    // it must not taper to the disconnected capsule ends it replaces.
    const inverse = matrix.clone().invert();
    let aroundJoint = 0;
    for (let i = 0; i < used - 2; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(inverse);
      const distance = point.distanceTo(new T.Vector3(...b));
      if (distance < .11) {assert(distance > .075); aroundJoint++;}
    }
    assert(aroundJoint >= 12);
  }
  clothing.dispose(); assert.equal(scene.children.length, 0);
});

test('the crowd reuses one mesh, uploads only active people and clears departed actors', () => {
  const scene = new T.Scene(), clothing = createClothing(scene, 24);
  const a = [.195, 1.245, 0], b = [.31, 1.035, .02], c = [.31, .81, 0];
  function draw(count) {
    clothing.begin();
    for (let i = 0; i < count; i++) clothing.add(matrix, a, b, c, [.106, .084, .061], color, true);
    clothing.finish();
  }
  draw(96);
  assert.equal(scene.children.length, 1);
  const mesh = scene.children[0], geometry = mesh.geometry, fullCount = geometry.drawRange.count;
  draw(4);
  assert.equal(mesh.geometry, geometry);
  assert.equal(geometry.drawRange.count, fullCount / 24);
  for (const attribute of Object.values(geometry.attributes)) {
    assert.equal(attribute.updateRanges.length, 1);
    assert.equal(attribute.updateRanges[0].count, attribute.array.length / 24);
  }
  draw(0);
  assert.equal(mesh.visible, false); assert.equal(geometry.drawRange.count, 0);
  assert(geometry.boundingBox.isEmpty());
  draw(4); assert.equal(mesh.visible, true);
  assert.throws(() => draw(97), RangeError);
  clothing.dispose();
});
