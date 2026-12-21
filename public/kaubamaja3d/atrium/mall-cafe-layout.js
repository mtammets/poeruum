export const CAFE_FLOOR = 5.85;
export const ESCALATOR_SPEED = .72;
const visibleSteps = 21;
export const ESCALATOR_STEPS = visibleSteps + 2;
const ground = .065, bottom = 4.3, top = -8.3, spacing = (bottom - top) / visibleSteps;
export const ESCALATOR_STEP_DEPTH = spacing + .008;
const contains = (r, x, z, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mod = (n, d) => (n % d + d) % d;
const circulation=new WeakMap();
export function connectCafeCirculation(cafe,navigation){circulation.set(cafe,navigation);}

export function makeCafeLayout() {
  const tables = [-13, -8.5, -4].map((x, i) => ({id: 'cafe-table-' + i, x, z: -14, radius: .74}));
  const seats = tables.flatMap(t => [-1, 1].map(side => ({id: t.id + ':' + side, x: t.x, z: t.z + side * 2.35,
    hip: {x: t.x, z: t.z + side * 1.35}, angle: side > 0 ? Math.PI : 0, height: CAFE_FLOOR + .72, halfWidth: .49, halfDepth: .415, table: t.id})));
  return {
    floor: CAFE_FLOOR, bounds: {x0: -17.8, x1: -2.65, z0: -20, z1: -10.4},
    opening: {x0: 5.15, x1: 9.05, z0: top, z1: -6.8},
    landing: {x0: 5.15, x1: 9.05, z0: -10.4, z1: top},
    escalators: [{id: 'up', x: 6.1, direction: 1}, {id: 'down', x: 8.1, direction: -1}].map(e => ({...e, bottom, top,
      lower: {x: e.x, z: bottom + .8}, upper: {x: e.x, z: top - .8}})),
    footprint: {x0: 5.15, x1: 9.05, z0: top, z1: bottom},
    groundFootprint: {x0: 5.15, x1: 9.05, z0: -5.7, z1: bottom},
    stairSupports: [{x:7.1,z:-1.4},{x:7.1,z:-5.7}],
    // Keep the ceramic gallery clear; the former front post stood in its
    // display aisle. The rear supports remain outside the shop footprint.
    supports: [{x: -17.1, z: -18.7}, {x: -3.4, z: -18.7}],
    tables, seats, counter: {x0: -15.6, x1: -6.6, z0: -19.3, z1: -17.8},
    fixtures: [{x0: -5.8, x1: -2.9, z0: -19.9, z1: -19}],
    plants: [{x: -16.8, z: -11.4}, {x: -16.8, z: -18.1}, {x: -10.65, z: -10.9}, {x: -6.25, z: -10.9}],
    downWaiting: [[8.1,-10.65],[8.1,-12.1],[8.1,-13.55],[10.05,-13.55],[10.05,-12.1],[10.05,-10.65]]
  };
}

// The machine, cup and barista share one work position. +Z is the operator side.
export function coffeeStation(cafe) {
  const machine={x:(cafe.counter.x0+cafe.counter.x1)/2-.52,y:cafe.floor+1.415,z:cafe.counter.z0+.66};
  const outlets=group=>[-1,1].map(side=>({x:machine.x+group+side*.045,y:machine.y+.402,z:machine.z+.46}));
  return {machine,groups:[-.42,.42],
    outlets:outlets(.42),guestOutlets:outlets(-.42),
    cup:{x:machine.x+.42,y:machine.y+.265,z:machine.z+.46},
    service:{x:machine.x+.42,z:cafe.counter.z1+.58},
    control:{x:machine.x+.42,y:machine.y+.635,z:machine.z+.70},
    guestCup:{x:machine.x-.42,y:machine.y+.265,z:machine.z+.46},
    guestService:{x:machine.x-.42,z:cafe.counter.z1+.58},
    guestControl:{x:machine.x-.42,y:machine.y+.635,z:machine.z+.70},
    clearance:{x:machine.x+1.03,z:cafe.counter.z1+3},
    // Wait beyond the counter end, leaving the chair approaches and the
    // served customer's route through the gap between tables clear.
    queue:[{x:machine.x+1.03,z:cafe.counter.z1+.75},
      ...Array.from({length:5},(_,i)=>({x:cafe.counter.x1+5.8+i*1.45,z:cafe.counter.z1-1.4}))]};
}

export function blocksCafeGround(cafe, x, z, radius) {
  if(contains(cafe.groundFootprint,x,z,radius))return true;
  const reach=(.24+radius-1e-9)**2;
  for(const p of cafe.supports)if((x-p.x)**2+(z-p.z)**2<reach)return true;
  for(const p of cafe.stairSupports)if((x-p.x)**2+(z-p.z)**2<reach)return true;
  return false;
}

export function clearCafeGround(cafe, a, b, radius) {
  const r = cafe.groundFootprint;
  let low = 0, high = 1;
  for (const [axis, min, max] of [['x', r.x0 - radius, r.x1 + radius], ['z', r.z0 - radius, r.z1 + radius]]) {
    const delta = b[axis] - a[axis];
    if (Math.abs(delta) < 1e-10) {if (a[axis] <= min || a[axis] >= max) {high = -1; break;}}
    else {
      const t0 = (min - a[axis]) / delta, t1 = (max - a[axis]) / delta;
      low = Math.max(low, Math.min(t0, t1)); high = Math.min(high, Math.max(t0, t1));
    }
  }
  if (low <= high) return false;
  const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
  return ![...cafe.supports,...cafe.stairSupports].some(p => {
    const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length2)) : 0;
    return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) < radius + .24 - 1e-9;
  });
}

export function cafeWalkable(cafe, x, z, radius = .56) {
  if(circulation.has(cafe))return circulation.get(cafe).walkable(x,z,radius);
  const b = cafe.bounds;
  if (!contains({x0: b.x0 + radius, x1: b.x1 - radius, z0: b.z0 + radius, z1: b.z1 - radius}, x, z)) return false;
  if (contains(cafe.opening, x, z, radius) || contains(cafe.counter, x, z, radius) || (cafe.fixtures || []).some(f => contains(f, x, z, radius))) return false;
  if (cafe.tables.some(t => Math.hypot(x - t.x, z - t.z) < t.radius + radius)) return false;
  if (cafe.seats.some(s => Math.abs(x - s.hip.x) < (s.halfWidth ?? .4) + radius && Math.abs(z - s.hip.z) < (s.halfDepth ?? .37) + radius)) return false;
  return !cafe.plants.some(p => Math.hypot(x - p.x, z - p.z) < .43 + radius);
}

export function cafeRoute(cafe, start, goal, obstacles = []) {
  if(circulation.has(cafe))return circulation.get(cafe).route(start,goal,obstacles);
  const radius = start.radius ?? .56, free = p => cafeWalkable(cafe, p.x, p.z, radius) && !obstacles.some(b => distance(p, b) < radius + (b.radius ?? .56) + .045);
  const rectangles=[cafe.opening,cafe.counter,...(cafe.fixtures||[]),...cafe.seats.map(s=>({x0:s.hip.x-(s.halfWidth??.4),x1:s.hip.x+(s.halfWidth??.4),z0:s.hip.z-(s.halfDepth??.37),z1:s.hip.z+(s.halfDepth??.37)}))]
    .map(r=>({x0:r.x0-radius,x1:r.x1+radius,z0:r.z0-radius,z1:r.z1+radius}));
  const circles=[...cafe.tables.map(t=>({...t,radius:t.radius+radius})),...cafe.plants.map(p=>({...p,radius:.43+radius})),...obstacles.map(p=>({...p,radius:radius+(p.radius??.56)+.045}))];
  const clear = (a, b) => {
    if(!free(b))return false;
    const dx=b.x-a.x,dz=b.z-a.z,length2=dx*dx+dz*dz;
    // Test the whole segment: sparse samples can miss a padded chair corner.
    for(const r of rectangles){
      let low=0,high=1;
      for(const [axis,min,max] of[['x',r.x0,r.x1],['z',r.z0,r.z1]]){
        const delta=b[axis]-a[axis];
        if(Math.abs(delta)<1e-10){if(a[axis]<=min||a[axis]>=max){high=-1;break;}}
        else{const t0=(min-a[axis])/delta,t1=(max-a[axis])/delta;low=Math.max(low,Math.min(t0,t1));high=Math.min(high,Math.max(t0,t1));}
      }
      if(low<high-1e-10&&contains(r,a.x+dx*(low+high)/2,a.z+dz*(low+high)/2))return false;
    }
    for(const p of circles){const t=length2?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/length2)):0;if(Math.hypot(a.x+dx*t-p.x,a.z+dz*t-p.z)<p.radius-1e-10)return false;}
    return true;
  };
  if (!free(goal)) return [];
  if (clear(start, goal)) return [{...goal}];
  const step = .3, minX = cafe.bounds.x0, minZ = cafe.bounds.z0;
  const width = Math.ceil((cafe.bounds.x1 - minX) / step), height = Math.ceil((cafe.bounds.z1 - minZ) / step);
  const point = id => ({x: minX + id % width * step, z: minZ + Math.floor(id / width) * step});
  const open = new Uint8Array(width * height);
  for (let id = 0; id < open.length; id++) open[id] = Number(free(point(id)));
  function cell(p) {
    const x = Math.round((p.x - minX) / step), z = Math.round((p.z - minZ) / step), choices = [];
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, zz = z + dz, id = zz * width + xx;
      if (xx >= 0 && xx < width && zz >= 0 && zz < height && open[id]) choices.push(id);
    }
    choices.sort((a, b) => distance(p, point(a)) - distance(p, point(b)));
    return choices.find(id => clear(p, point(id))) ?? -1;
  }
  const first = cell(start), last = cell(goal);
  if (first < 0 || last < 0) return [];
  const previous = new Int32Array(open.length).fill(-2), queue = [first];
  previous[first] = -1;
  for (let head = 0; head < queue.length && previous[last] === -2; head++) {
    const id = queue[head], x = id % width, z = Math.floor(id / width);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const xx = x + dx, zz = z + dz, next = zz * width + xx;
      if (xx < 0 || xx >= width || zz < 0 || zz >= height || !open[next] || previous[next] !== -2) continue;
      if (!clear(point(id), point(next))) continue;
      previous[next] = id; queue.push(next);
    }
  }
  if (previous[last] === -2) return [];
  const raw = [{...goal}];
  for (let id = last; id !== -1; id = previous[id]) raw.push(point(id));
  raw.reverse();
  const path = []; let anchor = start, i = 0;
  while (i < raw.length) {
    let next = raw.length - 1;
    while (next > i && !clear(anchor, raw[next])) next--;
    path.push(raw[next]); anchor = raw[next]; i = next + 1;
  }
  return path;
}

export function escalatorHeight(z) {
  const amount = Math.max(0, Math.min(1, (bottom - 1.1 - z) / (bottom - top - 2.2)));
  return ground + (CAFE_FLOOR - ground) * amount;
}

export function escalatorStep(index, time, direction = 1) {
  // A full tread travels beyond each comb plate before it is recycled.
  // The visible pitch and phase still match the rider's supporting tread.
  const z = bottom + spacing - mod(index * spacing + time * ESCALATOR_SPEED * direction, spacing * ESCALATOR_STEPS);
  return {z, y: escalatorHeight(z)};
}

export function escalatorSurface(z, time, direction) {
  if (z > bottom || z < top) return escalatorHeight(z);
  const phase = mod(time * ESCALATOR_SPEED * direction, spacing);
  const centre = bottom - (Math.round((bottom - z - phase) / spacing) * spacing + phase);
  return escalatorHeight(centre);
}

export const sameLevel = (a, b) => Math.abs((a.floorHeight ?? ground) - (b.floorHeight ?? ground)) < 2.8;

export function cafeViewClear(cafe, eye, target) {
  const steps = Math.ceil(Math.hypot(eye.x - target.x, eye.y - target.y, eye.z - target.z) / .1);
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0, x = eye.x + (target.x - eye.x) * t, y = eye.y + (target.y - eye.y) * t, z = eye.z + (target.z - eye.z) * t;
    if (contains(cafe.bounds, x, z) && !contains(cafe.opening, x, z) && y > CAFE_FLOOR - .43 && y < CAFE_FLOOR + .03) return false;
    if (contains(cafe.landing, x, z) && y > CAFE_FLOOR - .43 && y < CAFE_FLOOR + .03) return false;
    if (contains(cafe.footprint, x, z) && y > escalatorHeight(z) - .55 && y < escalatorHeight(z) + .1) return false;
    if (y < CAFE_FLOOR && cafe.supports.some(p => Math.hypot(x - p.x, z - p.z) < .24)) return false;
  }
  return true;
}
