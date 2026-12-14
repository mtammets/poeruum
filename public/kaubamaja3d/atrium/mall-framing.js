const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
// A three-point path stays inside the cached image. Exterior shots spend more
// of the hold travelling; smoothing still keeps their starts and stops gentle.
export function motionFraming({zoom=1,seconds=8,startZoom=1,pan=null,ease=1}={},age=0){
  const t=clamp(age/seconds,0,1),p=t+(t*t*(3-2*t)-t)*ease,scale=startZoom+(zoom-startZoom)*p;
  const limit=Math.max(0,(1-1/scale)/2-.001),[a,b,c]=pan||[[0,0],[0,0],[0,0]];
  const axis=i=>(1-p)*(1-p)*a[i]+2*(1-p)*p*b[i]+p*p*c[i];
  return{zoom:scale,x:clamp(axis(0),-limit,limit),y:clamp(axis(1),-limit,limit)};
}
// A shot has one authored movement. Actor turns and path corrections never
// steer it. Pausing freezes the crop; a settled shot stays settled.
export function advanceFraming(previous,_point,{age,dt,...motion}){
  if(dt<=0)return previous;
  return motionFraming(motion,age);
}
// Match the cropped background exactly in the live people's projection. Moving
// this small window never asks the Pi to redraw its detailed architecture.
export function cropProjection(camera,crop){
  camera.zoom=crop.zoom;camera.updateProjectionMatrix();
  const matrix=camera.projectionMatrix.elements;
  if(camera.isPerspectiveCamera){matrix[8]+=crop.x*2*crop.zoom;matrix[9]+=crop.y*2*crop.zoom;}
  else{matrix[12]-=crop.x*2*crop.zoom;matrix[13]-=crop.y*2*crop.zoom;}
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
