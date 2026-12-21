import {EDIT_SHOTS,editPose} from './mall-reel-edit.mjs'

export const REEL = Object.freeze({ width:1080,height:1920,fps:30,seconds:25,
  shutterAngle:180,shutterSamples:8,worldStart:90,
  edition:'architectural-film-v21',output:'output/kaubamaja-instagram-v21',audio:false,
  title:'Poeruum KAUBAMAJA',seed:20261220,coverSecond:24 })

export function makeReelPlan(cinematicShot) {
  return EDIT_SHOTS.map((clip,index)=>{
    const p=editPose(clip.start,clip),duration=clip.end-clip.start
    return {...clip,index,continuous:false,
      reviewTimes:[...new Set([0,duration/2,...Array.from({length:Math.floor(duration/.5)},(_,i)=>(i+1)*.5).filter(t=>t<duration-1/30),duration-1/30])].sort((a,b)=>a-b),
      shot:cinematicShot({id:`reel-v21:${clip.id}`,fitted:true,duration,eye:p.eye,aim:p.aim,fov:p.fov,space:p.space},REEL.width/REEL.height)}
  })
}
export const reelClipAt=(plan,seconds)=>plan.find(clip=>seconds>=clip.start&&seconds<clip.end)||plan.at(-1)
export const reelWorldTime=(clip,seconds)=>clip.worldStart+(seconds-clip.start)
export {editPose,EDIT_SHOTS}
