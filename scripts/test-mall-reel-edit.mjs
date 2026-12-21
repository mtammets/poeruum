import assert from 'node:assert/strict'
import test from 'node:test'
import {EDIT_SHOTS,editClipAt,editPose} from './visuals/mall-reel-edit.mjs'
import {REEL,reelWorldTime} from './visuals/mall-reel.mjs'

test('the edit fills exactly 750 frames, with clean cuts and forward scene time',()=>{
  let end=0,worldEnd=REEL.worldStart
  for(const clip of EDIT_SHOTS){
    assert.equal(clip.start,end)
    for(const seconds of[clip.start,clip.end])assert(Math.abs(seconds*30-Math.round(seconds*30))<1e-8)
    assert.equal(editClipAt(clip.start),clip)
    assert.equal(editClipAt(clip.end-1/30),clip)
    assert(clip.worldStart>=worldEnd-1e-8,'native action time cannot run backwards at a cut')
    assert.equal(reelWorldTime(clip,clip.start),clip.worldStart)
    assert(Math.abs(reelWorldTime(clip,clip.end)-clip.worldStart-clip.end+clip.start)<1e-8)
    end=clip.end;worldEnd=clip.worldStart+clip.end-clip.start
  }
  assert.equal(end,25);assert.equal(REEL.seconds*REEL.fps,750);assert.equal(REEL.audio,false)
})

test('each camera is a deliberate moving rig, with no zoom, reversal, or whip pan',()=>{
  for(const clip of EDIT_SHOTS){
    let previous=editPose(clip.start,clip),direction
    for(let i=1;i<=120;i++){
      const step=(clip.end-clip.start)/120,p=editPose(clip.start+i*step,clip),delta=p.eye.map((v,k)=>v-previous.eye[k])
      const speed=Math.hypot(...delta)/step
      assert(speed>.1&&speed<7,`${clip.id}: controlled movement continues through the edit`)
      if(direction)assert(delta.reduce((sum,v,k)=>sum+v*direction[k],0)>0,`${clip.id}: no camera reversal`)
      direction=delta
      assert.equal(p.fov,clip.fov)
      const yaw=Math.atan2(Math.sin(p.yaw-previous.yaw),Math.cos(p.yaw-previous.yaw))
      assert(Math.abs(yaw)/step*180/Math.PI<20,`${clip.id}: no fast gimbal pan`)
      assert(Math.abs(p.pitch-previous.pitch)/step*180/Math.PI<15,`${clip.id}: no fast gimbal tilt`)
      previous=p
    }
  }
})

test('the visual story belongs to the mall and resolves the coffee action before the final hero',()=>{
  const architecture=EDIT_SHOTS.filter(c=>['architecture','retail'].includes(c.focus)).reduce((n,c)=>n+c.end-c.start,0)
  assert(architecture>=19,'the mall and its shops receive most of the running time')
  assert(EDIT_SHOTS.find(c=>c.id==='espresso').end-EDIT_SHOTS.find(c=>c.id==='espresso').start<=1.5)
  const coffee=EDIT_SHOTS.findIndex(c=>c.id==='espresso')
  assert.equal(EDIT_SHOTS[coffee+1].id,'human-moment')
  assert.equal(EDIT_SHOTS[0].space,'exterior')
  assert.equal(EDIT_SHOTS.at(-1).space,'exterior')
  assert.deepEqual(EDIT_SHOTS.filter(c=>c.overlay).map(c=>c.overlay),['logo'])
  assert.equal(Math.round((EDIT_SHOTS.at(-1).end-EDIT_SHOTS.at(-1).start)*30),108)
})
