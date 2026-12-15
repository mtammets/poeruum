import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout, walkable, route, clearPath} from '../public/kaubamaja3d/atrium/mall-layout.js';
import {upperWalkable, upperRoute} from '../public/kaubamaja3d/atrium/mall-upper-layout.js';
import {MallSimulation} from '../public/kaubamaja3d/atrium/mall-simulation.js';
import {visualPosition} from '../public/kaubamaja3d/atrium/mall-leisure.js';
import {sameLevel} from '../public/kaubamaja3d/atrium/mall-cafe-layout.js';

const now = Date.parse('2026-12-15T10:00:00Z'), stamp = new Date(now).toISOString();
const stores = Array.from({length: 14}, (_, i) => ({id: 's' + i, slug: ['urgits', 'argentum-estonicum', 'kruk-kruk', 'moreamoreceramics'][i] || 'store-' + i, status: 'open', products: []}));
const visitor = i => ({id: 'lift-guest-' + i, store_id: null, entered_at: stamp, activity_at: stamp, seen_at: stamp});
const snapshot = visitors => ({server_time: stamp, stores, visitors, events: []});
function run(sim, seconds, check = () => {}) {
  for (let i = 0; i < seconds * 30; i++) {sim.advance(1 / 30, now); if (check()) return;}
}
function until(sim, predicate, seconds = 240) {
  run(sim, seconds, predicate);
  assert.ok(predicate(), JSON.stringify({lift: sim.lift.state, actors: sim.people.map(a => ({id: a.id, phase: a.phase, x: a.x, z: a.z, trip: a.liftTrip}))}));
}
function setup(count = 1) {
  const sim = new MallSimulation(makeLayout(stores)), visitors = Array.from({length: count}, (_, i) => visitor(i));
  sim.observe(snapshot(visitors)); run(sim, 25); return {sim, visitors};
}

test('lift has an enclosed shaft, connected landings and retains both information desk passages', () => {
  const l = makeLayout(stores), lift = l.lift;
  assert.ok(lift);
  assert.equal(walkable(l, lift.x, lift.z), false);
  assert.equal(upperWalkable(l.upper, lift.x, lift.z), false);
  for (const x of [1.5, 10.5]) for (let z = -9; z >= -14.5; z -= .25) assert.ok(walkable(l, x, z, .64), `corridor ${x},${z}`);
  for (const p of [...lift.waiting, lift.threshold, lift.exit]) {
    assert.ok(route(l, l.spawn, p).length, JSON.stringify(p));
    assert.ok(upperRoute(l.upper, l.upper.handoff, p).length, JSON.stringify(p));
  }
  for (const p of [...l.info.places, ...l.info.queue, ...l.shops.map(s => s.inside), ...l.cafe.escalators.map(e => e.lower)]) assert.ok(route(l, lift.exit, p).length);
  for (const p of [...l.cafe.seats, ...l.upper.stops, ...l.cafe.escalators.map(e => e.upper)]) assert.ok(upperRoute(l.upper, lift.exit, p).length);
  const crossing = [{x: 9.2, z: -6.9}, {x: 13.2, z: -6.9}];
  assert.equal(clearPath(l, ...crossing), false);
  assert.ok(!l.upper.railings.some(r => r.z0 === lift.footprint.z0 && r.z0 === r.z1 && r.x0 < lift.x && r.x1 > lift.x), 'Railing across lift doorway');
});

test('a visitor walks in, rides, visits the cafe and returns continuously through interlocked doors', () => {
  const {sim} = setup(), a = sim.people[0], phases = new Set();
  assert.ok(sim.cafe.visit(a, {via: 'lift'}));
  let before = {...a};
  run(sim, 240, () => {
    phases.add(a.phase); const s = sim.lift.state;
    assert.ok(Math.hypot(a.x - before.x, a.z - before.z) < .09, 'Horizontal teleport');
    assert.ok(Math.abs((a.floorHeight ?? .065) - (before.floorHeight ?? .065)) < .07, 'Vertical teleport');
    if (s.phase === 'moving') assert.equal(s.door, 0);
    if (a.liftTrip?.mode === 'riding') {
      assert.equal(a.moving, false); assert.equal(a.x, sim.layout.lift.x); assert.equal(a.z, sim.layout.lift.z);
      assert.equal(a.floorHeight, s.y);
    } else if (['boarding', 'exiting'].includes(a.liftTrip?.mode)) {
      assert.equal(s.door, 1); assert.equal(s.phase, 'open');
    } else if ((a.floorHeight ?? 0) > 5) assert.ok(upperWalkable(sim.layout.upper, a.x, a.z));
    else assert.ok(walkable(sim.layout, a.x, a.z));
    before = {...a}; return !!a.lastCafe;
  });
  for (const phase of ['lift_board', 'lift_ride', 'lift_exit', 'cafe_seated', 'cafe_rising']) assert.ok(phases.has(phase), phase);
  assert.ok(a.lastCafe); assert.equal(a.transport, null); assert.equal(a.liftTrip, null);
});

test('shop selection during lift travel completes a safe descent before entering the shop', () => {
  const {sim, visitors} = setup(), a = sim.people[0];
  sim.cafe.visit(a, {via: 'lift', tour: true});
  until(sim, () => a.transport === 'lift' && a.floorHeight > 1 && a.floorHeight < 4);
  const position = [a.x, a.z, a.floorHeight];
  sim.observe(snapshot([{...visitors[0], store_id: 's3', activity_at: new Date(now + 10000).toISOString()}]));
  assert.deepEqual([a.x, a.z, a.floorHeight], position);
  let down = false;
  until(sim, () => {down ||= a.liftTrip?.to === 0; return a.phase === 'in_store';});
  assert.ok(down); assert.equal(a.inside, 's3'); assert.equal(a.floorHeight, undefined);
});

test('cancelling a waiting call removes it and a catalogue refresh preserves an occupied cabin', () => {
  const {sim, visitors} = setup(), a = sim.people[0];
  sim.cafe.visit(a, {via: 'lift'});
  sim.observe(snapshot([{...visitors[0], store_id: 's2', activity_at: new Date(now + 1000).toISOString()}]));
  assert.equal(a.liftTrip, null); assert.equal(a.cafeVisit, null);
  until(sim, () => a.phase === 'in_store');
  const second = setup(), b = second.sim.people[0]; second.sim.cafe.visit(b, {via: 'lift'});
  until(second.sim, () => b.liftTrip?.mode === 'riding' && b.floorHeight > 2);
  const before = [b.x, b.z, b.floorHeight, {...second.sim.lift.state}];
  second.sim.setLayout(makeLayout(stores, second.sim.layout.shops));
  assert.deepEqual([b.x, b.z, b.floorHeight, {...second.sim.lift.state}], before);
  until(second.sim, () => !!b.lastCafe);
});

test('mixed lift and escalator traffic shares both floors without overlapping or leaving people behind', () => {
  const {sim} = setup(6), finished = new Set(), rides = new Set();
  for (const a of sim.people) assert.ok(sim.cafe.visit(a, {via: 'lift'}));
  assert.equal(sim.people.filter(a => a.liftTrip).length, 2, 'The rest use escalators instead of overfilling the lift landing');
  run(sim, 450, () => {
    for (const a of sim.people) {if (a.transport) rides.add(a.transport); if (a.lastCafe) finished.add(a.id);}
    for (let i = 0; i < sim.people.length; i++) for (let j = i + 1; j < sim.people.length; j++) {
      const a = sim.people[i], b = sim.people[j];
      if (sameLevel(a, b)) assert.ok(Math.hypot(visualPosition(a).x - visualPosition(b).x, visualPosition(a).z - visualPosition(b).z) >= a.radius + b.radius + .04, `${a.phase} overlaps ${b.phase}`);
    }
    return finished.size === 6;
  });
  assert.deepEqual([...rides].sort(), ['down', 'lift', 'up']);
  assert.equal(finished.size, 6, JSON.stringify(sim.people.map(a => ({phase: a.phase, trip: a.liftTrip, x: a.x, z: a.z}))));
});

test('a gallery visitor keeps their lift return and leaves through the real entrance', () => {
  const {sim, visitors} = setup(), a = sim.people[0];
  sim.cafe.visit(a, {via: 'lift', tour: true});
  until(sim, () => !!a.upperVisit);
  assert.equal(a.upperVisit.visit.via, 'lift');
  sim.observe(snapshot([{...visitors[0], active: false}]));
  let descended = false;
  until(sim, () => {descended ||= a.liftTrip?.from === 1; return sim.people.length === 0;});
  assert.ok(descended); assert.ok(a.z > 17.8); assert.equal(sim.lift.state.passenger, null);
});
