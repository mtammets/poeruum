import assert from 'node:assert/strict'
import test from 'node:test'
import {minimumJerkSpline} from './visuals/mall-reel-spline.mjs'
import {flightMotion,flightPose,FLIGHT_KEYS} from './visuals/mall-reel-flight.mjs'
import {REEL} from './visuals/mall-reel.mjs'

const close=(actual,expected,tolerance=1e-7)=>actual.forEach((v,i)=>assert(Math.abs(v-expected[i])<tolerance,`${v} differs from ${expected[i]}`))

test('a straight flight stays straight and keeps its speed through unevenly timed waypoints',()=>{
  const at=t=>[3+2*t,8-t,-2+4*t]
  const spline=minimumJerkSpline([0,.7,2.1,5,8].map(t=>[t,at(t)]))
  for(let t=0;t<=8;t+=.037){
    close(spline.sample(t),at(t))
    close(spline.sample(t,1),[2,-1,4])
    close(spline.sample(t,2),[0,0,0])
    close(spline.sample(t,3),[0,0,0])
  }
})

test('a curved flight reaches its marks without jumps in velocity, acceleration, jerk or snap',()=>{
  const points=[[0,[0,0]],[1.3,[2,3]],[3.1,[7,4]],[5.8,[9,0]],[8,[6,-3]]]
  const spline=minimumJerkSpline(points,{startVelocity:[1,.5],endVelocity:[-.7,-1]})
  for(const [t,p] of points)close(spline.sample(t),p)
  close(spline.sample(0,1),[1,.5]);close(spline.sample(8,1),[-.7,-1])
  close(spline.sample(0,2),[0,0]);close(spline.sample(8,2),[0,0])
  for(const [t] of points.slice(1,-1))for(let derivative=0;derivative<=4;derivative++)
    close(spline.sample(t-1e-7,derivative),spline.sample(t+1e-7,derivative),1e-4)
  assert.throws(()=>minimumJerkSpline([[0,[0]],[0,[1]]]),/Invalid timed/)
})

test('the 25-second drone route keeps a fixed lens and limits acceleration and gimbal turns',t=>{
  assert.equal(REEL.seconds,25);assert.equal(REEL.audio,false)
  const maxima={speed:0,acceleration:0,jerk:0,yawRate:0,pitchRate:0,yawAcceleration:0,pitchAcceleration:0}
  const limits={speed:8.3,acceleration:4,jerk:5.1,yawRate:36,pitchRate:20,yawAcceleration:36,pitchAcceleration:32}
  for(let frame=0;frame<=2500;frame++){
    const seconds=frame/100,p=flightPose(seconds),m=flightMotion(seconds),deg=180/Math.PI
    assert.equal(p.fov,72)
    assert([...p.eye,...p.aim,p.yaw,p.pitch].every(Number.isFinite))
    const values={speed:Math.hypot(...m.velocity),acceleration:Math.hypot(...m.acceleration),jerk:Math.hypot(...m.jerk),
      yawRate:Math.abs(m.angularVelocity[0])*deg,pitchRate:Math.abs(m.angularVelocity[1])*deg,
      yawAcceleration:Math.abs(m.angularAcceleration[0])*deg,pitchAcceleration:Math.abs(m.angularAcceleration[1])*deg}
    for(const key in maxima){maxima[key]=Math.max(maxima[key],values[key]);assert(values[key]<limits[key],`${key} exceeds its limit at ${seconds}s`)}
  }
  for(const [seconds] of FLIGHT_KEYS.slice(1,-1)){
    const before=flightMotion(seconds-1e-7),after=flightMotion(seconds+1e-7)
    for(const key of Object.keys(before))close(before[key],after[key],1e-4)
  }
  t.diagnostic(JSON.stringify(maxima))
})
