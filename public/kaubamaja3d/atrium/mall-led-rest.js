// Only the interior panorama and ceiling share this rest. Completion comes
// from the actual show clock; hidden or paused time never shortens a chapter.
export const LED_REST_TIMING={fade:3,fadeIn:1.5,quiet:30};
const ease=n=>{const t=Math.max(0,Math.min(1,n));return t*t*t*(t*(t*6-15)+10);};
const nextPhase={'fade-out':'quiet',quiet:'fade-in','fade-in':'playing'};

export function createLedRest({preference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')}={}){
  const displayLevel={value:1},showClock={time:0,cycle:0};
  let phase='playing',elapsed=0,cycles=0,seconds=0,active=true,dirty=true;
  const duration=()=>phase==='quiet'?LED_REST_TIMING.quiet:phase==='playing'?0:phase==='fade-in'?LED_REST_TIMING.fadeIn:LED_REST_TIMING.fade;
  const level=()=>phase==='playing'?1:phase==='quiet'?0:phase==='fade-out'?1-ease(elapsed/LED_REST_TIMING.fade):ease(elapsed/LED_REST_TIMING.fadeIn);
  const changed=()=>{dirty=true;};preference?.addEventListener('change',changed);
  return{displayLevel,showClock,
    completeCycle(){
      if(phase!=='playing')return false;
      phase='fade-out';elapsed=0;cycles++;dirty=true;return true;
    },
    update(dt,{hidden=globalThis.document?.hidden??false,interior=true}={}){
      const step=Math.min(.16,Math.max(0,Number.isFinite(dt)?dt:0));
      // Exterior shots keep their own programme. Reserve the entire quiet
      // interval for interior views instead of using it up while outside.
      if(active&&!hidden&&interior&&!preference?.matches){
        seconds+=step;
        if(phase!=='playing'){
          elapsed+=step;
          while(phase!=='playing'&&elapsed>=duration()){
            elapsed-=duration();phase=nextPhase[phase];
          }
          if(phase==='playing')elapsed=0;
        }
      }
      displayLevel.value=level();dirty=false;
    },
    setPlayback(value){active=!!value;},
    get canPlay(){return phase==='playing'||phase==='fade-in';},
    get needsFrame(){return dirty;},
    get state(){return{phase,level:level(),elapsed,remaining:duration()?duration()-elapsed:null,cycles,seconds,active,reducedMotion:preference?.matches??false};},
    dispose(){preference?.removeEventListener('change',changed);},
  };
}
