import {coffeeStation} from './mall-cafe-layout.js';
import {heldCoffeePosition} from './mall-staff-coffee.js';
import {COFFEE_BREW,coffeeBrew} from './mall-coffee-brew.js';
import {HANDOFF,makeHandoff,handoffFrame} from './mall-coffee-motion.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// The existing barista serves one real reader at a time. Reception coffee and
// customer orders share the worker, navigation and cup handoff poses.
export class CafeOrders{
  constructor(staff,cafe){this.staff=staff;this.cafe=cafe;cafe.orders=this;this.customer=null;this.phase='idle';this.cup=null;}
  get busy(){return !!this.customer;}
  get waiting(){return this.cafe.sim.people.some(a=>a.cafeVisit?.reading&&a.cafeVisit.mode==='order');}
  owns(a){return this.busy&&a===this.staff.coffee?.barista;}
  get reserved(){const coffee=this.staff.coffee;return !coffee||coffee.barista.coffeeDuty||['exit_gate','up_call','going_up','to_coffee'].includes(coffee.phase);}
  set(phase){this.phase=phase;this.started=this.staff.time;}
  release(){
    const a=this.customer;
    if(a?.coffeeAction?.handoff&&(a.departed||!a.intent.reading||!a.cafeVisit||a.cafeVisit.mode==='exit')){
      a.coffeeAction=a.coffeeHeld?{kind:'take',target:{...this.cup.position},duration:.45,at:this.cafe.sim.time,age:0}:null;
    }
    this.staff.coffee.releaseBarista();this.customer=null;this.cup=null;this.set('idle');
  }
  step(dt){
    const routine=this.staff.coffee;if(!routine?.barista)return;
    const b=routine.barista,station=coffeeStation(this.cafe.sim.layout.cafe),now=this.staff.time;
    if(!this.customer){
      if(this.reserved)return;
      const a=this.cafe.sim.people.filter(a=>a.cafeVisit?.reading&&a.cafeVisit.mode==='order'&&a.intent.reading&&!a.departed
        &&['cafe_walk','cafe_order'].includes(a.phase)&&a.goal&&distance(a.goal,station.queue[0])<.01).sort((a,b)=>a.cafeVisit.orderTicket-b.cafeVisit.orderTicket)[0];
      if(!a)return;
      this.customer=a;this.cup={owner:'machine',position:station.guestCup,outlets:station.guestOutlets,fill:0,flow:0,physical:true};this.set('approach');routine.walk(b,station.guestService);
    }
    const a=this.customer,v=a.cafeVisit;
    if(!v||!a.intent.reading||a.departed||v.mode==='exit'){
      if(!v?.received){a.coffeeAction=null;a.coffeeHeld=null;}
      this.release();return;
    }
    b.moving=false;
    if(b.coffeeAction)b.coffeeAction.age=now-b.coffeeAction.at;
    const age=now-this.started;
    if(this.phase==='approach'){
      routine.move(b,dt);
      // Move out of the pickup approach before the customer reaches it.
      // Waiting at the usual right-hand group otherwise blocks the queue head.
      if(routine.arrived(b)){this.set('wait_customer');routine.action(b,'wait');}
    }else if(this.phase==='wait_customer'){
      routine.turn(b,a,dt);
      if(a.phase==='cafe_order'&&distance(a,station.queue[0])<.1){this.set('brew');routine.action(b,'make',station.guestControl);}
    }else if(this.phase==='brew'){
      routine.turn(b,station.guestCup,dt);
      Object.assign(this.cup,coffeeBrew(age));
      if(age>=COFFEE_BREW.take){this.cup.owner=b.id;this.cup.fill=1;this.cup.flow=0;this.cup.relativeAngle=-b.angle;b.coffeeHeld=this.cup;routine.action(b,'take',station.guestCup,1.3);this.set('take');}
    }else if(this.phase==='take'){
      if(age>=1.3){
        this.set('turn');routine.action(b,'walk');
      }
    }else if(this.phase==='turn'){
      routine.turn(b,a,dt);
      const heading=Math.atan2(a.x-b.x,a.z-b.z),error=Math.atan2(Math.sin(heading-b.angle),Math.cos(heading-b.angle));
      if(age>=.55&&Math.abs(error)<.035){
        const handoff=makeHandoff(b,a,heldCoffeePosition(b),b.angle+this.cup.relativeAngle);
        b.coffeeAction={kind:'handoff_give',handoff,duration:HANDOFF.end,at:now,age:0};
        a.coffeeAction={kind:'handoff_receive',handoff,duration:HANDOFF.end,at:this.cafe.sim.time,age:0};
        this.set('offer');
      }
    }else if(this.phase==='offer'||this.phase==='receive'){
      const handoff=b.coffeeAction.handoff;handoff.age=now-b.coffeeAction.at;
      if(this.phase==='offer'&&handoff.age>=HANDOFF.transfer){
        b.coffeeHeld=null;this.cup.owner=a.id;this.cup.relativeAngle=0;a.coffeeHeld=this.cup;
        a.phase='cafe_receive';v.mode='receive';v.received=true;this.set('receive');
      }
      if(handoff.age>=HANDOFF.end){this.release();return;}
      const frame=handoffFrame(handoff);this.cup.position=frame.position;this.cup.angle=frame.angle;
      return;
    }
    if(this.cup?.owner===b.id)this.cup.position=heldCoffeePosition(b);
    if(this.cup?.owner===a.id)this.cup.position=heldCoffeePosition(a);
  }
}
