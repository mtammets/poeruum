export function liftShot(lift, compact = false) {
  return {id: 'scenery:lift', x: lift.x, z: lift.z, height: 4.65, offset: [8.5, 2, 6],
    perspective: true, fov: compact ? 76 : 62, role: 'scenery', duration: 22, motion: {zoom: 1.025, seconds: 20}};
}

export function liftActivityShots(lift, compact = false) {
  return [{...liftShot(lift, compact), id: 'activity:lift', role: 'lift', coverage: 0, establishing: true, minHold: 6}];
}
