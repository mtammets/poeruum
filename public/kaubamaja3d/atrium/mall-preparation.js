export const yieldToBrowser=()=>globalThis.scheduler?.yield?globalThis.scheduler.yield():new Promise(resolve=>setTimeout(resolve,0));

export function finishPreparation(steps){
  let step;do{step=steps.next();}while(!step.done);return step.value;
}

// Let input, video decoding and painting run between small construction batches.
export async function finishPreparationAsync(steps,yieldControl=yieldToBrowser){
  let started=performance.now();
  for(;;){
    const step=steps.next();if(step.done)return step.value;
    if(performance.now()-started>=4){await yieldControl();started=performance.now();}
  }
}
