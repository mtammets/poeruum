import {loadMallImage} from './mall-media.js';

// Photographs are optional at the first frame. Limit competing downloads and
// apply completed pictures in batches, retaining the displayed camera image.
export function createProductMedia(frames,{load=url=>loadMallImage(url,{product:true}),limit=4}={}){
  const records=new Map(frames.map(frame=>[frame,{frame,image:null,ready:false,applied:false,paint:null}]));
  const waiting=[...records.values()];let active=0,disposed=false;
  function pump(){
    while(!disposed&&active<limit&&waiting.length){
      const record=waiting.shift();active++;
      Promise.resolve().then(()=>load(record.frame.product.image)).catch(()=>null).then(image=>{
        if(!disposed){record.image=image;record.failed=!image;record.ready=true;}
      }).finally(()=>{active--;pump();});
    }
  }
  pump();
  return{
    bind(frame,paint){const record=records.get(frame);if(record)record.paint=paint;},
    flush(){
      if(disposed)return false;let changed=false;
      for(const record of records.values())if(record.ready&&!record.applied&&record.paint){
        record.paint(record.image);record.image=null;record.applied=true;changed=true;
      }
      return changed;
    },
    get pending(){return waiting.length+active;},
    get state(){return{total:records.size,pending:waiting.length+active,applied:[...records.values()].filter(r=>r.applied).length,failed:[...records.values()].filter(r=>r.failed).length};},
    dispose(){disposed=true;waiting.length=0;for(const record of records.values()){record.image=null;record.paint=null;}records.clear();},
  };
}
