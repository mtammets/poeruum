const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class InfoVisits{
  constructor(sim){this.sim=sim;this.nextTicket=0;}
  available(p,a){return !this.sim.people.some(b=>b!==a&&(b.floorHeight??0)<1&&(distance(p,b)<1.2||b.goal&&distance(p,b.goal)<1.2));}
  visit(a){
    const info=this.sim.layout.info;if(!info)return false;
    a.targetShop=null;a.focusProduct=null;a.infoVisit??={ticket:this.nextTicket++};
    const waiting=this.sim.people.filter(b=>b!==a&&b.infoVisit&&b.intent.support&&b.phase==='waiting_info'&&b.infoVisit.ticket<a.infoVisit.ticket);
    const place=!waiting.length&&info.places.find(p=>this.available(p,a));
    const goal=place||info.queue.find(p=>this.available(p,a));
    if(goal){a.infoVisit.place=!!place;this.sim.send(a,goal,place?'to_info':'waiting_info');}
    else{this.sim.send(a,{x:a.x,z:a.z},'waiting_info');a.waitUntil=this.sim.time+1;}
    return true;
  }
  step(a){
    if(!a.infoVisit||!a.intent.support)return false;
    if(a.phase==='to_info'&&!a.path.length){a.phase='at_info';this.sim.onMoment({type:'inspect',actor:a});}
    if(a.phase==='waiting_info'&&!a.path.length&&this.sim.time>a.waitUntil){a.waitUntil=this.sim.time+1;this.visit(a);}
    if(a.phase!=='at_info'&&!(a.phase==='waiting_info'&&!a.path.length))return false;
    a.moving=false;a.angle+=Math.atan2(Math.sin(Math.PI-a.angle),Math.cos(Math.PI-a.angle))*.1;return true;
  }
}
