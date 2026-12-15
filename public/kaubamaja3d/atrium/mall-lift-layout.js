import {CAFE_FLOOR} from './mall-cafe-layout.js';

export const LIFT_FLOORS = [.065, CAFE_FLOOR];
export const LIFT_TRAVEL_SECONDS = 7;
export const LIFT_DOOR_SECONDS = 1.15;

// A short bridge joins the rear gallery. The shaft stays forward of the
// information desk frontage, preserving both of its public passages.
export function makeLiftLayout(layout) {
  if (!layout.info || !layout.corner) return null;
  return {
    x: 11.2, z: -6.9, height: 3.45,
    footprint: {x0: 9.9, x1: 12.5, z0: -8.2, z1: -5.6},
    landing: {x0: 9.9, x1: 12.5, z0: -11.2, z1: -8.2},
    threshold: {x: 11.2, z: -9.3},
    exit: {x: 10.6, z: -11.8},
    waiting: [0, 1].map(i => ({x: 12.1, z: -12.5 - i * 1.7})),
    doorWidth: 1.7,
  };
}

export function blocksLift(lift, x, z, radius = .56) {
  if (!lift) return false;
  const r = lift.footprint;
  return x > r.x0 - radius && x < r.x1 + radius && z > r.z0 - radius && z < r.z1 + radius;
}

export function liftHeight(from, to, elapsed) {
  const t = Math.max(0, Math.min(1, elapsed / LIFT_TRAVEL_SECONDS));
  return LIFT_FLOORS[from] + (LIFT_FLOORS[to] - LIFT_FLOORS[from]) * t * t * (3 - 2 * t);
}
