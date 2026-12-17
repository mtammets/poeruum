// A shot name can survive a resize while its lens or position changes. A lit
// background is reusable only with the camera that actually photographed it.
// Crop animation is deliberately separate: color, depth and live objects all
// receive that same crop after the background has been selected.
export function cameraViewKey(shot,aspect){
  const perspective=!!(shot.interior||shot.perspective);
  return JSON.stringify([perspective,shot.x,shot.height,shot.z,shot.offset,
    perspective?(shot.fov||60):shot.width,shot.space==='exterior',aspect]);
}

export function backgroundKey(shot){
  const source=shot.sourceShot||shot;
  return(source.sourceId||source.id)+'|'+cameraViewKey(source);
}

// Reversed passes share the original anchors; a changed lens or camera path
// needs its own geometry and source photographs even when the name is reused.
export function cinemaKey(shot){
  const c=shot.cinema;
  return(c.sourceId||shot.id)+'|'+JSON.stringify([shot.fov,shot.space==='exterior',
    c.eyes,c.aims,!!c.stationary,c.overscan||1.18]);
}
