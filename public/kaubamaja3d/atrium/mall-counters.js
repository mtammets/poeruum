import {reading} from './count-data.js';

// Keep real visit totals available for diagnostics without drawing door panels.
export function createCounterReadings(layout){
  const ids=['entry',...layout.shops.map(s=>s.id)];let latest=null,values={};
  function refresh(data=latest,now=Date.now()){
    latest=data;values=Object.fromEntries(ids.map(id=>[id,reading(data,id,now)]));
  }
  refresh();return{refresh,get values(){return values;}};
}
