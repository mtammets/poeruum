const LIMIT = 24;
const MAX_AGE = 35000;

// Anonymous journeys preserve each reader through the cafe and back to a shop.
// Public and local visits carry product destinations; count-only snapshots remain supported.
export class LivePopulation {
  constructor(){this.rows=[];this.sequence=0;this.receivedAt=-Infinity;this.sourceAge=Infinity;this.live=false;this.lastObserved=0;}
  update(value,now,allowedStores){
    const observed=Date.parse(value?.observedAt);
    const valid=value?.version===1&&value.state==='live'&&Number.isFinite(observed)
      &&observed<=now+5000&&now-observed<=MAX_AGE&&Number.isSafeInteger(value.hall)&&value.hall>=0
      &&Array.isArray(value.stores)&&value.stores.length<=200
      &&(value.visitors===undefined||Array.isArray(value.visitors)&&value.visitors.length<=LIMIT)
      &&value.stores.every(s=>s&&typeof s.id==='string'&&Number.isSafeInteger(s.count)&&s.count>=0&&s.count<=10000);
    if(!valid){this.live=false;this.retire();return;}
    if(observed<this.lastObserved)return;
    this.lastObserved=observed;this.receivedAt=now;this.sourceAge=Math.max(0,now-observed);this.live=true;
    if(value.visitors){this.updateVisits(value.visitors,now,allowedStores);return;}
    for(const row of this.rows){row.product=null;row.device=null;row.reading=false;row.seen=undefined;}
    const counts=new Map([[null,Math.min(10000,value.hall)]]);
    for(const shop of value.stores)if(allowedStores.has(shop.id))counts.set(shop.id,shop.count);
    const entries=[...counts].filter(([,count])=>count>0),total=entries.reduce((sum,[,count])=>sum+count,0),target=Math.min(LIMIT,total);
    const quotas=entries.map(([store,count])=>{const share=total?count*target/total:0;return{store,count:Math.floor(share),fraction:share%1};});
    let remaining=target-quotas.reduce((sum,item)=>sum+item.count,0);
    for(const item of [...quotas].sort((a,b)=>b.fraction-a.fraction))if(remaining-->0)item.count++;
    const wanted=new Map(quotas.map(item=>[item.store,item.count]));
    const free=[];
    for(const row of this.rows){
      const count=wanted.get(row.store)||0;
      if(row.active&&count>0)wanted.set(row.store,count-1);
      else free.push(row);
    }
    for(const [store,count] of wanted)for(let i=0;i<count;i++){
      let row=free.shift();
      if(!row){row={id:'web-live:'+this.sequence++,entered:now,activity:now,store,active:false};this.rows.push(row);}
      if(!row.active||row.store!==store)row.activity=now;
      row.store=store;row.active=true;
    }
    for(const row of free)row.active=false;
  }
  updateVisits(visitors,now,allowedStores){
    const previous=new Map(this.rows.map(row=>[row.id,row])),active=new Set();
    for(const v of visitors){
      const entered=Date.parse(v?.entered_at),activity=Date.parse(v?.activity_at),seen=Date.parse(v?.seen_at);
      if(typeof v?.id!=='string'||!/^(?:local|web)-visit:[a-f0-9]{24}$/.test(v.id)||active.has(v.id)
        ||v.store_id!==null&&!allowedStores.has(v.store_id)||![entered,activity,seen].every(Number.isFinite)
        ||seen>now+5000||now-seen>75000)continue;
      const row=previous.get(v.id)||{id:v.id};
      Object.assign(row,{store:v.store_id,product:typeof v.product_id==='string'?v.product_id:null,
        entered,activity,seen,device:v.device_type,reading:v.store_id===null&&v.reading_active===true,active:true,retiredAt:null});
      previous.set(v.id,row);active.add(v.id);
    }
    const retired=[];
    for(const row of previous.values())if(!active.has(row.id)){
      row.active=false;row.retiredAt??=now;if(now-row.retiredAt<180000)retired.push(row);
    }
    this.rows=[...active].map(id=>previous.get(id)).concat(retired.sort((a,b)=>b.retiredAt-a.retiredAt).slice(0,LIMIT*2));
  }
  retire(){for(const row of this.rows)row.active=false;}
  visitors(now){
    if(now-this.receivedAt+this.sourceAge>MAX_AGE){this.live=false;this.retire();}
    const stamp=new Date(now).toISOString();
    return this.rows.map(row=>({id:row.id,active:row.active,store_id:row.store,product_id:row.product||null,device_type:row.device||null,reading_active:row.active&&row.reading===true,
      entered_at:new Date(row.entered).toISOString(),activity_at:new Date(row.activity).toISOString(),seen_at:row.seen===undefined?stamp:new Date(row.seen).toISOString()}));
  }
  get count(){return this.rows.filter(row=>row.active).length;}
}
