import {minimumJerkSpline} from './mall-reel-spline.mjs'

// One broad arc through the foyer and up beside the lift, continuing towards
// the cafe. A small climbing arc leaves the machine without reversing in place.
// A fixed lens and a stabilised horizon keep the scale of the building coherent.
export const FLIGHT_KEYS = [
  [0,[18,10,28],[0,4,-4],72],
  [1.8,[7,5.6,20.5],[0,3,7],72],
  [3.5,[.7,2.85,13],[1,2.7,1],72],
  [4.1,[.65,2.8,10.6],[3,2.6,-7],72],
  [5.5,[4.4,3.2,6.3],[6.6,2.4,-12.3],72],
  [7.2,[9.2,3.6,4.6],[6.7,2.2,-12.4],72],
  [8.6,[11.8,4.2,.2],[8.5,3.4,-9.5],72],
  [10.1,[12.05,6,-3],[11.2,6,-6.9],72],
  [11.6,[11.7,8.1,-4.2],[11.2,7,-6.9],72],
  [13.2,[8.3,9,-5.7],[-5,7.8,-14],72],
  [15,[1.6,9.5,-10],[-10,7.8,-16],72],
  [17,[-7.5,9.2,-15],[-12.04,7.53,-18.18],72],
  [18.4,[-10.3,9,-17.5],[-12.04,7.53,-18.18],72],
  [19.4,[-10.8,9,-17.5],[-12.04,7.53,-18.18],72],
  [20.4,[-10.6,9.3,-16],[-12.04,7.53,-18.18],72],
  [21.5,[-8.4,9.5,-12.5],[-10,7.8,-16],72],
  [23,[-4,9.7,-7],[-7,6,-14],72],
  [25,[1,10,-3],[-5,5.6,-12],72],
]

const position=minimumJerkSpline(FLIGHT_KEYS.map(([t,eye])=>[t,eye]),
  {startVelocity:[-5.8,-2.2,-3.5],endVelocity:[2.4,.2,1.8]})
let previousYaw
const optics=minimumJerkSpline(FLIGHT_KEYS.map(([t,eye,aim])=>{
  const d=aim.map((v,i)=>v-eye[i]);let yaw=Math.atan2(d[0],d[2])
  if(previousYaw!==undefined)yaw=previousYaw+Math.atan2(Math.sin(yaw-previousYaw),Math.cos(yaw-previousYaw))
  previousYaw=yaw
  return [t,[yaw,Math.asin(d[1]/Math.hypot(...d))]]
}))
export function flightPose(seconds) {
  const eye=position.sample(seconds),[yaw,pitch]=optics.sample(seconds)
  const aim=[eye[0]+10*Math.sin(yaw)*Math.cos(pitch),eye[1]+10*Math.sin(pitch),eye[2]+10*Math.cos(yaw)*Math.cos(pitch)]
  return {eye,aim,fov:72,yaw,pitch,space:eye[2]>10.6?'exterior':'interior'}
}
export function flightMotion(seconds) {
  return {velocity:position.sample(seconds,1),acceleration:position.sample(seconds,2),jerk:position.sample(seconds,3),
    angularVelocity:optics.sample(seconds,1),angularAcceleration:optics.sample(seconds,2),angularJerk:optics.sample(seconds,3)}
}
