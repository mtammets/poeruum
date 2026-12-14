import * as T from '../vendor/three.module.min.js';

// Small procedural maps keep the cafe self-contained and are used only in
// cached architecture. Furniture and the floor share a restrained palette.
export function cafeMaterials(texture) {
  let seed = 1279;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function grain(ctx, w, h, opacity = .09) {
    for (let i = 0; i < w * h / 8; i++) {
      ctx.fillStyle = `rgba(${random() > .5 ? '255,245,219' : '48,31,20'},${random() * opacity})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1);
    }
  }
  const timber = texture((ctx, w, h) => {
    ctx.fillStyle = '#956b45'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      const y = random() * h;
      ctx.strokeStyle = `rgba(48,26,13,${.025 + random() * .1})`; ctx.lineWidth = .4 + random();
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * .3, y - 10, w * .6, y + 13, w, y + 2); ctx.stroke();
    }
    grain(ctx, w, h);
  }, 512, 256);
  const oak = texture((ctx, w, h) => {
    ctx.fillStyle = '#65513c'; ctx.fillRect(0, 0, w, h);
    const tones = ['#a8845e', '#af8d66', '#a17d56', '#b08c64', '#a9855e'];
    for (let row = 0; row < 8; row++) for (let col = -1; col < 3; col++) {
      const x = col * 512 + (row % 2) * 256, y = row * 128;
      ctx.fillStyle = tones[(row * 3 + col + 6) % tones.length]; ctx.fillRect(x + 1, y + 1, 510, 126);
      for (let i = 0; i < 42; i++) {
        const yy = y + 3 + random() * 122;
        ctx.strokeStyle = `rgba(62,37,19,${.025 + random() * .07})`; ctx.lineWidth = .4 + random() * .8;
        ctx.beginPath(); ctx.moveTo(x + 2, yy); ctx.bezierCurveTo(x + 180, yy + 5, x + 350, yy - 8, x + 510, yy); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,235,199,.13)'; ctx.fillRect(x + 2, y + 2, 508, 1);
    }
    grain(ctx, w, h, .07);
  }, 1024, 1024);
  const cloth = texture((ctx, w, h) => {
    ctx.fillStyle = '#e9e3d6'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = 'rgba(89,76,53,.08)'; ctx.fillRect(i, 0, 1, h);
      ctx.fillStyle = 'rgba(255,255,255,.24)'; ctx.fillRect(0, i, w, 1);
    }
    grain(ctx, w, h, .09);
  }, 256, 256);
  const stone = texture((ctx, w, h) => {
    ctx.fillStyle = '#dbcbb1'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 100; i++) {
      ctx.fillStyle = `rgba(109,86,57,${random() * .055})`; ctx.fillRect(0, random() * h, w, 1 + random() * 5);
    }
    grain(ctx, w, h, .12);
  }, 512, 256);
  const rug = texture((ctx, w, h) => {
    ctx.fillStyle = '#354036'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9b6b42'; ctx.lineWidth = 12; ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#b3905c'; ctx.lineWidth = 3; ctx.strokeRect(25, 25, w - 50, h - 50);
    for (let i = 0; i < w; i += 3) {
      ctx.fillStyle = 'rgba(205,186,149,.09)'; ctx.fillRect(i, 0, 1, h);
      ctx.fillStyle = 'rgba(71,56,35,.09)'; ctx.fillRect(0, i, w, 1);
    }
    grain(ctx, w, h, .16);
  }, 512, 512);
  function make(map, color, roughness, worldScale) {
    if (map) {map.wrapS = map.wrapT = T.RepeatWrapping; map.anisotropy = 4;}
    const m = new T.MeshStandardMaterial({map, color, roughness, metalness: 0, envMapIntensity: .25});
    m.userData = {cafeOwned: true, worldScale}; return m;
  }
  return {
    floor: make(oak, '#826449', .76), wood: make(timber, '#735035', .67, [2.4, 1.2]),
    stone: make(stone, '#c8b99a', .48, [2, 1]),
    moss: make(cloth, '#17392d', .96), cognac: make(cloth, '#7d2f29', .9),
    linen: make(cloth, '#f3ddba', .9), rug: make(rug, '#ffffff', 1)
  };
}

export function cafeFloor(root, material, y, bounds) {
  const positions = [], uvs = [], normals = [];
  for (const {x0,x1,z0,z1} of [bounds]) {
    for (const [x, z] of [[x0,z0],[x0,z1],[x1,z1],[x0,z0],[x1,z1],[x1,z0]]) {
      positions.push(x, y + .008, z); normals.push(0, 1, 0); uvs.push(x / 4.8, z / 2.4);
    }
  }
  const g = new T.BufferGeometry();g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  const mesh = new T.Mesh(g, material);mesh.receiveShadow = true;
  Object.assign(mesh.userData, {kind: 'cafe', ownedMaterial: true});root.add(mesh);
}
