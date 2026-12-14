import {FootfallTracker,footstepGain} from './mall-gait.js';
import {workPose} from './mall-work.js';
// Footsteps use quiet local foley samples at the animation's actual contacts.
export function createAudio(stage){
  let ctx=null,master=null,bus=null,stepSend=null,noise=null,meter=null,samples=null,muted=false,steps=0,effects=0,lastWork=-1,stepAt=-100,stepStrength=0,accentAt=-100,room=null,loading=null,walkerId=null,walkerSince=0;
  const tracker=new FootfallTracker(),cooldowns=new Map(),workContacts=new Map(),reflections=[],recentSteps=[],footsteps={concrete:[],wood:[]};
  const activity=()=>ctx?Math.max(stepStrength*Math.exp(-Math.max(0,ctx.currentTime-stepAt-.08)/.25),Math.exp(-Math.max(0,ctx.currentTime-accentAt-.2)/.65)):0;
  async function loadFootsteps(){
    const jobs=['concrete','wood'].flatMap(material=>Array.from({length:5},(_,i)=>({material,url:new URL(`./audio/footsteps/footstep_${material}_${String(i).padStart(3,'0')}.ogg`,import.meta.url)})));
    const results=await Promise.allSettled(jobs.map(async job=>{
      const response=await fetch(job.url,{cache:'force-cache'});if(!response.ok)throw Error('Footstep unavailable');
      const raw=await ctx.decodeAudioData(await response.arrayBuffer()),mono=new Float32Array(raw.length);
      for(let channel=0;channel<raw.numberOfChannels;channel++){const data=raw.getChannelData(channel);for(let i=0;i<mono.length;i++)mono[i]+=data[i]/raw.numberOfChannels;}
      let peak=0;for(const value of mono)peak=Math.max(peak,Math.abs(value));if(peak<.0001)throw Error('Empty footstep');
      let start=0,end=mono.length-1;while(start<end&&Math.abs(mono[start])<peak*.02)start++;while(end>start&&Math.abs(mono[end])<peak*.006)end--;
      start=Math.max(0,start-Math.round(raw.sampleRate*.006));end=Math.min(mono.length,end+Math.round(raw.sampleRate*.045));
      const buffer=ctx.createBuffer(1,Math.max(1,end-start),raw.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=mono[i+start]*(.65/peak);
      return{material:job.material,buffer};
    }));
    for(const result of results)if(result.status==='fulfilled')footsteps[result.value.material].push(result.value.buffer);
  }
  async function activate(){
    if(!ctx){
      ctx=new AudioContext();master=ctx.createGain();master.gain.value=muted?0:.38;bus=ctx.createGain();bus.connect(master);
      stepSend=ctx.createGain();stepSend.gain.value=.08;stepSend.connect(bus);
      const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-10;limiter.ratio.value=4;limiter.attack.value=.004;limiter.release.value=.15;
      meter=ctx.createAnalyser();meter.fftSize=512;samples=new Float32Array(512);master.connect(limiter);limiter.connect(meter);meter.connect(ctx.destination);
      for(const [i,seconds] of [.073,.137,.191].entries()){
        const delay=ctx.createDelay(.3),damp=ctx.createBiquadFilter(),feedback=ctx.createGain(),wet=ctx.createGain(),pan=ctx.createStereoPanner();
        delay.delayTime.value=seconds;damp.type='lowpass';damp.frequency.value=2200;feedback.gain.value=.45;wet.gain.value=.16;pan.pan.value=[-.65,.7,-.2][i];
        bus.connect(delay);delay.connect(damp);damp.connect(feedback);feedback.connect(delay);damp.connect(wet);wet.connect(pan);pan.connect(master);reflections.push(wet);
      }
      noise=ctx.createBuffer(1,ctx.sampleRate*.6,ctx.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      loading=loadFootsteps();
    }if(ctx.state==='suspended')await ctx.resume();await loading;
  }
  function position(actor){
    if(!actor)return{pan:0,level:1};
    const shot=stage.shot;if(shot.interior&&actor.inside!==shot.storeId)return null;
    const floor=actor.floorHeight??0,p=stage.project(actor.x,floor+1.5,actor.z),top=stage.project(actor.x,floor+3,actor.z),foot=stage.project(actor.x,floor,actor.z);
    if(p.z< -1||p.z>1||Math.abs(p.x)>1.05||Math.abs(p.y)>1.05)return null;
    const screenFraction=Math.abs(top.y-foot.y)/2;
    return{pan:Math.max(-.8,Math.min(.8,p.x)),level:Math.max(.45,Math.min(1.15,screenFraction*5))*(actor.inside&&!shot.interior?.3:1),screenFraction,footstepLevel:footstepGain(screenFraction,!!shot.interior,!!actor.inside&&!shot.interior)};
  }
  function footstep(contact,location){
    const {actor,index,side,phase,contactPhase}=contact,t=ctx.currentTime;
    if(ctx.state!=='running'||muted||t-stepAt<.26||location.footstepLevel<.008)return;
    const material=actor.inside||actor.floorHeight>5?'wood':'concrete',bank=footsteps[material];if(!bank.length)return;
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    source.buffer=bank[Math.abs(Math.trunc(actor.seed)+index)%bank.length];source.playbackRate.value=1+(index%3-1)*.015;
    filter.type='lowpass';filter.frequency.value=stage.shot.interior?1500:950;filter.Q.value=.55;
    const duration=source.buffer.duration/source.playbackRate.value,level=.11*location.footstepLevel*(.94+(index%3)*.03);
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level,t+.006);gain.gain.setValueAtTime(level,t+Math.max(.007,duration-.018));gain.gain.linearRampToValueAtTime(0,t+duration);
    pan.pan.value=location.pan;source.connect(filter);filter.connect(gain);gain.connect(pan);
    // Keep the sole contact dry and close. A loud repeated echo made each old
    // step sound like several impacts; only a trace reaches the shared room.
    pan.connect(master);pan.connect(stepSend);source.start(t);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};
    stepAt=t;stepStrength=.18*location.footstepLevel;steps++;effects++;
    recentSteps.push({at:t,actor:actor.id,side,phase,contactPhase,level,material,screenFraction:location.screenFraction});if(recentSteps.length>24)recentSteps.shift();
  }
  function effect(kind,actor){
    if(!ctx||ctx.state!=='running'||muted)return;const location=position(actor);if(!location)return;
    const t=ctx.currentTime,gate=cooldowns.get(kind)||0;if(t<gate)return;cooldowns.set(kind,t+(kind==='work'?.55:1.6));
    accentAt=t;
    const gain=ctx.createGain(),panner=ctx.createStereoPanner();panner.pan.value=location.pan;gain.connect(panner);panner.connect(bus);
    const duration=kind==='door'?.48:kind==='arrival'?.38:.13;
    const level=(kind==='door'?.27:kind==='arrival'?.09:.16)*location.level;
    gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(level,t+.006);gain.gain.exponentialRampToValueAtTime(.001,t+duration);
    let source,filter;
    if(kind==='arrival'){source=ctx.createOscillator();source.type='sine';source.frequency.setValueAtTime(660,t);source.frequency.setValueAtTime(880,t+.16);source.connect(gain);}
    else{
      source=ctx.createBufferSource();source.buffer=noise;source.playbackRate.value=1+((steps%5)-2)*.035;
      filter=ctx.createBiquadFilter();filter.type=kind==='door'?'lowpass':'bandpass';filter.frequency.value=kind==='door'?2200:kind==='work'?1700:1100;filter.Q.value=.65;source.connect(filter);filter.connect(gain);
    }
    if(kind==='work'){
      const heel=ctx.createOscillator(),weight=ctx.createGain();heel.frequency.setValueAtTime(260,t);heel.frequency.exponentialRampToValueAtTime(170,t+.06);
      weight.gain.setValueAtTime(.001,t);weight.gain.exponentialRampToValueAtTime(.075*location.level,t+.004);weight.gain.exponentialRampToValueAtTime(.001,t+.085);
      heel.connect(weight);weight.connect(panner);heel.start(t);heel.stop(t+.09);heel.onended=()=>{heel.disconnect();weight.disconnect();};
    }
    source.start(t);source.stop(t+duration);source.onended=()=>{source.disconnect();filter?.disconnect();gain.disconnect();panner.disconnect();};effects++;
  }
  function update(actors,time,focusId){
    const contacts=tracker.update(actors);if(!ctx||muted)return;
    const nextRoom=stage.shot.interior?'shop':'atrium';if(room!==nextRoom){room=nextRoom;for(const wet of reflections)wet.gain.setTargetAtTime(room==='shop'?.065:.16,ctx.currentTime,.3);}
    const walkers=actors.filter(a=>a.moving).map(actor=>({actor,location:position(actor)})).filter(a=>a.location&&a.location.footstepLevel>=.008).sort((a,b)=>b.location.footstepLevel-a.location.footstepLevel);
    let chosen=walkers.find(a=>a.actor.id===focusId),current=walkers.find(a=>a.actor.id===walkerId);
    // Follow one audible walker. Interleaving every passer-by's contacts was
    // turning a crowd into a continuous rapid-fire rhythm.
    if(!chosen)chosen=current&&time-walkerSince<1.6?current:walkers[0];
    if(chosen?.actor.id!==walkerId){walkerId=chosen?.actor.id||null;walkerSince=time;}
    for(const contact of contacts)if(contact.actor.id===walkerId)footstep(contact,chosen.location);
    for(const id of workContacts.keys())if(!actors.some(a=>a.id===id))workContacts.delete(id);
    for(const a of actors){const work=workPose(a,time);if(work?.impact&&workContacts.get(a.id)!==work.impact){const previous=workContacts.get(a.id);workContacts.set(a.id,work.impact);if(previous&&time-lastWork>.7&&position(a)){effect('work',a);lastWork=time;}}}
  }
  return{activate,update,moment(e){if(e.type==='arrival')effect('arrival',e.actor);else if(['enter_shop','exit_shop'].includes(e.type))effect('door',e.actor);},toggle(){muted=!muted;if(master)master.gain.setTargetAtTime(muted?0:.38,ctx.currentTime,.06);return muted;},get state(){let rms=0;if(meter){meter.getFloatTimeDomainData(samples);rms=Math.sqrt(samples.reduce((sum,n)=>sum+n*n,0)/samples.length);}return{status:ctx?.state||'awaiting-gesture',muted,steps,effects,activity:muted?0:activity(),rms,footstepSamples:footsteps.concrete.length+footsteps.wood.length,walkerId,recentSteps:[...recentSteps]};}};
}
