const intent=a=>[a.intent?.storeId||'',a.intent?.product||'',!!a.intent?.support].join(':');

// A short view of the house between visitor episodes. The existing exterior
// lenses and camera paths are reused intact; the visible hold starts on commit.
export class MallInterludes{
  constructor(){this.cursor=0;this.nextAt=null;this.plan=null;this.current=null;this.started=null;this.seen=new Map();this.priorityUntil=0;this.history=[];}
  reset(stage,time=0){
    if(this.plan||this.current)stage.cancelPreload();
    this.plan=null;this.current=null;this.started=null;this.nextAt=time+58;
  }
  observe(actors,time){
    const ids=new Set(actors.map(a=>a.id));for(const id of this.seen.keys())if(!ids.has(id))this.seen.delete(id);
    for(const a of actors){const key=intent(a),old=this.seen.get(a.id);if(old!==undefined&&old!==key)this.priorityUntil=time+12;this.seen.set(a.id,key);}
  }
  update(stage,shots,actors,time,{subject=null,queued=false,canStart=true,protectedAction=false,returnTo=()=>null,onStart=()=>{},onEnd=()=>{}}={}){
    this.observe(actors,time);
    if(!actors.length){this.reset(stage,time);this.nextAt=null;return false;}
    this.nextAt??=time+58;
    const urgent=queued||time<this.priorityUntil||actors.some(a=>['entering','foyer','welcome','leaving'].includes(a.phase)||a.resumePhase==='leaving'&&a.phase==='route_wait');
    if(this.current){
      const due=this.started+this.current.duration;
      if(urgent||time>=due-5){
        const target=returnTo();
        if(target){stage.preload(target.shot,true);if((urgent||time>=due)&&stage.hasShot(target.shot)){
          this.history.push({type:'return',time,from:this.current.id,to:target.shot.id,subject:target.actor.id,urgent});
          this.current=null;this.plan=null;this.started=null;this.nextAt=time+58+(this.cursor%3)*7;onEnd(target);return false;
        }}else if(urgent||time>=due){this.reset(stage,time);onEnd(null);return false;}
      }
      return true;
    }
    if(urgent||protectedAction){if(this.plan){stage.cancelPreload();this.plan=null;}return false;}
    if(time<this.nextAt||!shots.length||!subject||!canStart&&!this.plan)return false;
    if(!this.plan){this.plan=shots[this.cursor%shots.length];stage.cancelPreload();}
    stage.preload(this.plan,true);
    if(stage.commitShot(this.plan)){
      this.current=this.plan;this.plan=null;this.started=time;this.cursor++;
      this.history.push({type:'exterior',time,shot:this.current.id,people:actors.length,subject:subject.id});if(this.history.length>40)this.history.shift();onStart();
    }
    return true;
  }
  get state(){return{active:!!this.current,planned:this.plan?.id||null,shot:this.current?.id||null,started:this.started,nextAt:this.nextAt,history:this.history};}
}
