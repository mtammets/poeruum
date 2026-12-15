import { LIFT_FLOORS } from './mall-lift-layout.js';

// Film lies 8 mm outside the glazing, recessed behind 55 mm frame faces.
// Clear openings are measured from the existing shaft; no architecture moves.
export function liftLedLayout(lift) {
  if (!lift) return { panels: [], height: 0, perimeter: 0 };
  const r = lift.footprint, width = r.x1-r.x0, depth = r.z1-r.z0;
  const height = LIFT_FLOORS[1]+lift.height+.22, perimeter = 2*(width+depth), inset = .075;
  const bands = [[.12, LIFT_FLOORS[1]-.19], [LIFT_FLOORS[1]-.05, height-.075]];
  // Counterclockwise traversal gives each face an outward normal and a
  // continuous horizontal coordinate for the sculpture around the corners.
  const faces = [
    { name:'back', a:[r.x1,r.z1+.008], b:[r.x0,r.z1+.008], length:width },
    { name:'left', a:[r.x0-.008,r.z1], b:[r.x0-.008,r.z0], length:depth },
    { name:'front', a:[r.x0,r.z0-.008], b:[r.x1,r.z0-.008], length:width },
    { name:'right', a:[r.x1+.008,r.z0], b:[r.x1+.008,r.z1], length:depth },
  ];
  const panels = []; let offset = 0;
  for (const face of faces) {
    const rects = face.name === 'front'
      ? bands.flatMap(([y0,y1]) => [[inset,.34,y0,y1],[width-.34,width-inset,y0,y1]])
        .concat([[.45,width-.45,LIFT_FLOORS[0]+lift.height+.075,LIFT_FLOORS[1]-.19]])
      : bands.map(([y0,y1]) => [inset,face.length-inset,y0,y1]);
    for (const [x0,x1,y0,y1] of rects) {
      const position = (x,y) => [face.a[0]+(face.b[0]-face.a[0])*x/face.length,y,face.a[1]+(face.b[1]-face.a[1])*x/face.length];
      panels.push({ face:face.name, corners:[position(x0,y0),position(x1,y0),position(x1,y1),position(x0,y1)],
        uv:[[offset+x0,y0],[offset+x1,y0],[offset+x1,y1],[offset+x0,y1]].map(([u,v])=>[u/perimeter,v/height]),
        faceUv:[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([u,v])=>[1-u/face.length,v/height]) });
    }
    offset += face.length;
  }
  return { panels, height, perimeter };
}
