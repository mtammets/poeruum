import * as T from '../vendor/three.module.min.js';
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';

export function createCleaningRobot(scene) {
  const root = new T.Group();
  root.name = 'Cleaning robot';
  scene.add(root);
  const parts = [], transform = new T.Object3D();
  function part(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    transform.position.set(x, y, z);
    transform.rotation.set(rx, ry, rz);
    transform.scale.set(1, 1, 1);
    transform.updateMatrix();
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    g.applyMatrix4(transform.matrix);
    const c = new T.Color(color), colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const box = (w, h, d, radius = .08) => new RoundedBoxGeometry(w, h, d, 2, radius);
  const cylinder = (r, h) => new T.CylinderGeometry(r, r, h, 24);
  part(cylinder(.49, .15), '#283c38', 0, .18, 0);
  part(cylinder(.485, .12), '#c9cfbd', 0, .31, 0);
  part(box(.83, .67, .78, .14), '#f2f0df', 0, .67, -.025);
  part(box(.85, .19, .8, .075), '#487663', 0, .43, -.025);
  part(box(.63, .18, .055, .045), '#253d3c', 0, .78, .372);
  part(box(.39, .027, .035, .012), '#89c2b9', 0, .82, .405);
  for (const side of [-1, 1]) {
    part(cylinder(.145, .09), '#253532', side * .44, .145, -.1, 0, 0, Math.PI / 2);
    part(cylinder(.064, .095), '#94a59b', side * .445, .145, -.1, 0, 0, Math.PI / 2);
    part(new T.SphereGeometry(.042, 10, 6), '#101e22', side * .19, .74, .411);
    part(box(.021, .24, .32, .009), '#a4b4a5', side * .42, .65, -.025);
  }
  part(cylinder(.16, .055), '#496e60', 0, 1.025, -.06);
  part(cylinder(.13, .065), '#203637', 0, 1.08, -.06);
  part(cylinder(.15, .035), '#dadfcd', 0, 1.13, -.06);
  part(box(.29, .045, .12, .02), '#3a534a', 0, .995, -.24);
  part(box(.72, .07, .08, .03), '#283c38', 0, .12, -.46);
  const bodyGeometry = mergeGeometries(parts), bodyMaterial = new T.MeshLambertMaterial({vertexColors: true});
  for (const g of parts) g.dispose();
  const body = new T.Mesh(bodyGeometry, bodyMaterial);
  root.add(body);

  // Both rotating brushes share one draw call; the body is a single color batch.
  const brushParts = [];
  for (let i = 0; i < 6; i++) {
    const g = new T.BoxGeometry(.035, .035, .34);
    g.rotateY(i * Math.PI / 6);
    brushParts.push(g);
  }
  const brushGeometry = mergeGeometries(brushParts);
  for (const g of brushParts) g.dispose();
  const brushes = new T.InstancedMesh(brushGeometry, new T.MeshLambertMaterial({color: '#3e5a4b'}), 2);
  brushes.instanceMatrix.setUsage(T.DynamicDrawUsage);
  brushes.frustumCulled = false;
  root.add(brushes);
  const status = new T.Mesh(box(.26, .028, .016, .008), new T.MeshBasicMaterial({color: '#9fe0c6'}));
  status.position.set(0, .56, .38);
  root.add(status);

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d'), gradient = context.createRadialGradient(32, 32, 9, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(16,28,24,.35)');
  gradient.addColorStop(1, 'rgba(16,28,24,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const shadowTexture = new T.CanvasTexture(canvas);
  const shadow = new T.Mesh(new T.PlaneGeometry(1.55, 1.55), new T.MeshBasicMaterial({map: shadowTexture, transparent: true, depthWrite: false}));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .008;
  root.add(shadow);

  return {
    draw(actor) {
      root.visible = !!actor;
      if (!actor) return;
      root.position.set(actor.x, .065, actor.z);
      root.rotation.y = actor.angle;
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1;
        transform.position.set(side * .31, .035, .32);
        transform.rotation.set(0, actor.brushAngle * side, 0);
        transform.updateMatrix();
        brushes.setMatrixAt(i, transform.matrix);
      }
      brushes.instanceMatrix.needsUpdate = true;
      status.material.color.set(actor.phase === 'waiting' ? '#e5bb6e' : '#9fe0c6');
    },
    dispose() {
      root.removeFromParent();
      root.traverse(object => { if (object.isMesh) { object.geometry.dispose(); object.material.dispose(); } });
      shadowTexture.dispose();
    }
  };
}
