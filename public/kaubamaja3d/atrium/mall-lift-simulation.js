import {sameLevel} from './mall-cafe-layout.js';
import {LIFT_FLOORS, LIFT_TRAVEL_SECONDS, LIFT_DOOR_SECONDS, liftHeight} from './mall-lift-layout.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A single cabin serves requests in arrival order. Boarding is an ordinary
// walk through an open, stationary door; vertical motion never changes x/z.
export class MallLift {
  constructor(simulation) {
    this.sim = simulation;
    this.ticket = 0;
    this.staff = new Map();
    this.state = {phase: 'idle', floor: 0, target: 0, y: LIFT_FLOORS[0], door: 0, elapsed: 0, passenger: null};
  }
  // Ambient staff share the cabin and its queue, without entering visitor
  // analytics, the visitor actor map or the camera director.
  registerStaff(actor, callbacks) { this.staff.set(actor.id, {actor, ...callbacks}); }
  get passengers() { return [...this.sim.people, ...[...this.staff.values()].map(s => s.actor)]; }
  request(a, from) {
    if (!this.available(from) || a.liftTrip) return false;
    a.liftTrip = {from, to: 1 - from, ticket: this.ticket++, mode: 'approach', queueKey: null};
    return true;
  }
  available(from) {
    return !!this.sim.layout.lift && this.passengers.filter(a => a.liftTrip?.from === from && a.liftTrip.mode === 'approach').length < this.sim.layout.lift.waiting.length;
  }
  cancel(a) {
    if (a.liftTrip?.mode !== 'approach') return false;
    a.liftTrip = null;
    return true;
  }
  prepare() {
    const lift = this.sim.layout.lift;
    if (!lift) return;
    for (const floor of [0, 1]) {
      const queue = this.passengers.filter(a => a.liftTrip?.mode === 'approach' && a.liftTrip.from === floor)
        .sort((a, b) => Number(!!b.liftTrip.readyStaff) - Number(!!a.liftTrip.readyStaff) || a.liftTrip.ticket - b.liftTrip.ticket);
      // An ambient worker already waiting may use an idle landing while the
      // guest holding its reservation is still far away. Never swap people
      // who are approaching each other on the landing.
      if (queue[0] && distance(queue[0], lift.waiting[0]) > 4) {
        const waitingStaff = queue.findIndex((a, i) => i > 0 && this.staff.has(a.id) && !a.path.length && distance(a, lift.waiting[i]) < .08);
        if (waitingStaff > 0) {const [ready] = queue.splice(waitingStaff, 1); ready.liftTrip.readyStaff = true; queue.unshift(ready);}
      }
      queue.forEach((a, i) => {
        const goal = lift.waiting[i], key = floor + ':' + i;
        if (a.liftTrip.queueKey === key && a.goal?.x === goal.x && a.goal?.z === goal.z) return;
        a.liftTrip.queueKey = key;
        if (this.staff.has(a.id)) this.staff.get(a.id).walk(a, goal, floor);
        else if (floor === 0) this.sim.send(a, goal, 'to_cafe');
        else this.sim.cafe.walk(a, goal);
      });
    }
  }
  advance(dt) {
    const s = this.state, lift = this.sim.layout.lift;
    if (!lift) return;
    const passenger = this.sim.actors.get(s.passenger) || this.staff.get(s.passenger)?.actor;
    if (s.phase === 'moving') {
      s.elapsed = Math.min(LIFT_TRAVEL_SECONDS, s.elapsed + dt);
      s.y = liftHeight(s.floor, s.target, s.elapsed);
      if (passenger) {
        passenger.floorHeight = s.y;
        passenger.liftMotion = {from: s.floor, to: s.target, elapsed: s.elapsed};
      }
      if (s.elapsed === LIFT_TRAVEL_SECONDS) {
        s.floor = s.target; s.phase = 'opening';
        if (passenger) passenger.liftMotion = null;
      }
      return;
    }
    if (s.phase === 'opening') {
      s.door = Math.min(1, s.door + dt / LIFT_DOOR_SECONDS);
      if (s.door === 1) {
        s.phase = 'open';
        if (passenger?.liftTrip?.mode === 'riding') {
          passenger.liftTrip.mode = 'exiting';
          passenger.path = [{...lift.threshold}, {...lift.exit}];
          passenger.phase = 'lift_exit';
        }
      }
      return;
    }
    if (s.phase === 'closing') {
      s.door = Math.max(0, s.door - dt / LIFT_DOOR_SECONDS);
      if (s.door === 0) {s.phase = s.floor === s.target ? 'idle' : 'moving'; s.elapsed = 0;}
      return;
    }
    if (passenger) return; // Hold the door until the person has cleared it.
    const next = this.passengers.filter(a => a.liftTrip?.mode === 'approach' && distance(a, lift.waiting[0]) < .08)
      .sort((a, b) => a.liftTrip.ticket - b.liftTrip.ticket)[0];
    if (!next) {
      if (s.phase === 'open') {s.target = s.floor; s.phase = 'closing';}
      return;
    }
    const trip = next.liftTrip;
    if (s.floor !== trip.from) {s.target = trip.from; s.phase = 'closing'; return;}
    if (s.phase === 'idle') {s.phase = 'opening'; return;}
    if (s.phase === 'open') {
      s.passenger = next.id;
      trip.mode = 'boarding'; next.transport = 'lift'; next.phase = 'lift_board';
      next.floorHeight = LIFT_FLOORS[s.floor];
      next.path = [{...lift.threshold}, {x: lift.x, z: lift.z}];
    }
  }
  step(a, dt, actors) {
    const trip = a.liftTrip;
    if (!trip) return false;
    if (trip.mode === 'approach') return a.path.length === 0 && distance(a, a.goal) < .08;
    const s = this.state;
    a.moving = false;
    if (trip.mode === 'riding') {a.floorHeight = s.y; return true;}
    // Both the cabin and the landing doors must be completely open.
    if (s.phase !== 'open' || s.door !== 1 || s.passenger !== a.id) return true;
    const next = a.path[0];
    if (next) {
      const d = distance(a, next), length = Math.min(d, dt * 1.25);
      if (d < .005) {a.path.shift(); return true;}
      const x = a.x + (next.x - a.x) / d * length, z = a.z + (next.z - a.z) / d * length;
      if (actors.some(b => b !== a && sameLevel(a, b) && distance({x, z}, b) < a.radius + b.radius + .045)) return true;
      const angle = Math.atan2(next.x - a.x, next.z - a.z);
      a.x = x; a.z = z; a.moving = true; a.walked += length;
      const turn = Math.atan2(Math.sin(angle - a.angle), Math.cos(angle - a.angle)) * Math.min(1, dt * 7);
      a.angle += this.staff.has(a.id) ? Math.max(-dt * 2.7, Math.min(dt * 2.7, turn)) : turn;
      return true;
    }
    if (trip.mode === 'boarding') {
      trip.mode = 'riding'; a.phase = 'lift_ride'; s.target = trip.to; s.phase = 'closing';
    } else {
      s.passenger = null;
      a.liftTrip = null; a.transport = null; a.liftMotion = null;
      if (this.staff.has(a.id)) this.staff.get(a.id).arrive(a, trip.to);
      else this.sim.cafe.arrive(a, trip.to);
    }
    return true;
  }
}
