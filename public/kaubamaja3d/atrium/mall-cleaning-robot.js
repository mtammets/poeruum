import {route, walkable, toLocal} from './mall-layout.js';
import {inRectangle} from './mall-corner-layout.js';

export const ROBOT_RADIUS = .64;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angleDifference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function robotWalkable(layout, x, z) {
  if (!walkable(layout, x, z, ROBOT_RADIUS)) return false;
  // The scrubber stays on the communal stone floor, clear of the entrance.
  if (!layout.floors.some(f => Math.abs(x - f.x) < f.w / 2 - ROBOT_RADIUS && Math.abs(z - f.z) < f.d / 2 - ROBOT_RADIUS)) return false;
  if (z > 7 && Math.abs(x) < 3) return false;
  return !layout.shops.some(s => {
    if(s.corner)return s.corner.rectangles.some(r=>inRectangle(r,x,z,ROBOT_RADIUS));
    const p = toLocal(s, x, z);
    return Math.abs(p.x) < s.width / 2 + ROBOT_RADIUS && p.z < ROBOT_RADIUS && p.z > -s.depth - ROBOT_RADIUS;
  });
}

function cleaningStops(layout) {
  const stops = [{x: -5.3, z: 5.6}, {x: -9, z: 3.8}];
  const wing = (id, before, after) => {
    const floor = layout.floors.find(f => f.kind === 'wing' && (id === 'north' ? f.z < -20 : id === 'west' ? f.x < -20 : f.x > 20));
    if (!floor) return;
    stops.push(before);
    if (id === 'north') {
      const end = floor.z - floor.d / 2 + 1.8;
      stops.push({x: -.8, z: end}, {x: .8, z: end});
    } else {
      const side = id === 'east' ? 1 : -1, end = floor.x + side * (floor.w / 2 - 1.8);
      stops.push({x: end, z: side * .75}, {x: end, z: -side * .75});
    }
    stops.push(after);
  };
  wing('west', {x: -10, z: -.75}, {x: -10, z: .75});
  stops.push({x: -9, z: -5.7}, {x: -5.3, z: -7.2});
  wing('north', {x: -.8, z: -8}, {x: .8, z: -8});
  stops.push({x: 5.3, z: -7.2}, {x: 9, z: -5.7});
  wing('east', {x: 10, z: .75}, {x: 10, z: -.75});
  if(layout.corner)stops.push({x:17.5,z:-5.5},{x:23.5,z:-8.5},{x:23.5,z:-2.5});
  stops.push({x: 9, z: 3.8}, {x: 5.3, z: 5.6});
  return stops.filter(p => robotWalkable(layout, p.x, p.z));
}

// Ambient equipment has no presence events, visitor count, footsteps or camera focus.
export class MallCleaningRobot {
  constructor() {
    this.time = 0;
    this.round = 0;
    this.completed = 0;
    this.index = 0;
    this.retryAt = 0;
    this.waited = 0;
    this.robot = {id: 'ambient:cleaning-robot', x: -5, z: 1.5, angle: 0,
      radius: ROBOT_RADIUS, moving: false, phase: 'idle', speed: 0, walked: 0, brushAngle: 0, path: []};
  }

  setLayout(layout) {
    this.layout = layout;
    this.stops = cleaningStops(layout);
    const a = this.robot;
    if (!robotWalkable(layout, a.x, a.z) && this.stops.length) Object.assign(a, this.stops[0]);
    this.index = 0;
    a.path = [];
    a.speed = 0;
    a.moving = false;
    a.phase = 'idle';
    this.retryAt = this.time;
    this.waited = 0;
  }

  plan(goal, visitors = []) {
    // A person can approach a waiting robot. Keep the route's starting point
    // outside the extra comfort margin so the robot can still move away.
    const obstacles = visitors.map(p => {
      const radius = p.radius ?? .56, margin = Math.min(.35, Math.max(0, distance(this.robot, p) - ROBOT_RADIUS - radius - .08));
      return {x: p.x, z: p.z, radius: radius + margin};
    });
    const path = route(this.layout, this.robot, goal, obstacles);
    let from = this.robot;
    for (const to of path) {
      const samples = Math.max(1, Math.ceil(distance(from, to) / .1));
      for (let i = 1; i <= samples; i++) {
        if (!robotWalkable(this.layout, from.x + (to.x - from.x) * i / samples, from.z + (to.z - from.z) * i / samples)) return [];
      }
      from = to;
    }
    return path;
  }

  nextStop(visitors) {
    const a = this.robot;
    for (let i = 0; i < this.stops.length; i++) {
      const goal = this.stops[this.index];
      this.index = (this.index + 1) % this.stops.length;
      if (!this.index) this.round++;
      if (distance(a, goal) < .1) continue;
      const path = this.plan(goal, visitors);
      if (path.length) {
        this.goal = goal;
        a.path = path;
        a.phase = 'cleaning';
        return;
      }
    }
    a.phase = 'waiting';
    this.retryAt = this.time + 3;
  }

  advance(dt, visitors = []) {
    visitors=visitors.filter(p=>(p.floorHeight??0)<1);
    let remaining = Math.min(Math.max(dt, 0), .2);
    while (remaining > 0) {
      const step = Math.min(remaining, .025);
      this.step(step, visitors);
      remaining -= step;
    }
  }

  step(dt, visitors) {
    this.time += dt;
    const a = this.robot;
    a.moving = false;
    if (!this.layout || !this.stops.length) return;
    if (!a.path.length) {
      a.speed = 0;
      if (this.time >= this.retryAt) this.nextStop(visitors);
      return;
    }
    const next = a.path[0], d = distance(a, next);
    if (d < .015) {
      a.path.shift();
      if (!a.path.length) this.completed++;
      return;
    }
    const heading = Math.atan2(next.x - a.x, next.z - a.z), turn = angleDifference(heading, a.angle);
    a.angle += Math.max(-dt * 1.35, Math.min(dt * 1.35, turn));
    // Stop before a person, then look for a clear detour at most once in three seconds.
    const reach = Math.min(d, .8), ahead = {x: a.x + Math.sin(heading) * reach, z: a.z + Math.cos(heading) * reach};
    const blocked = visitors.some(p => distance(p, ahead) < a.radius + (p.radius ?? .56) + .25);
    if (blocked) {
      a.phase = 'waiting';
      a.speed = 0;
      this.waited += dt;
      if (this.waited >= 2 && this.time >= this.retryAt) {
        const detour = this.plan(this.goal, visitors);
        if (detour.length) a.path = detour;
        else if (this.waited >= 5) this.nextStop(visitors);
        this.retryAt = this.time + 3;
      }
      return;
    }
    this.waited = 0;
    a.phase = 'cleaning';
    if (Math.abs(turn) > .06) { a.speed = 0; return; }
    a.speed = Math.min(.68, a.speed + dt * .55, Math.sqrt(1.1 * d));
    const length = Math.min(d, a.speed * dt), x = a.x + (next.x - a.x) / d * length, z = a.z + (next.z - a.z) / d * length;
    if (!robotWalkable(this.layout, x, z) || visitors.some(p => Math.hypot(x - p.x, z - p.z) < a.radius + (p.radius ?? .56) + .045)) {
      a.speed = 0;
      a.phase = 'waiting';
      return;
    }
    a.x = x;
    a.z = z;
    a.walked += length;
    a.brushAngle = (a.brushAngle + dt * 5) % (Math.PI * 2);
    a.moving = length > 0;
  }

  get actor() { return this.robot; }
  get state() {
    const a = this.robot;
    return {phase: a.phase, x: a.x, z: a.z, angle: a.angle, moving: a.moving, speed: a.speed,
      distance: a.walked, brushAngle: a.brushAngle, round: this.round, completed: this.completed};
  }
}
