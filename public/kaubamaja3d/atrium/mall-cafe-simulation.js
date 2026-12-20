import {route} from './mall-layout.js';
import {cafeRoute, cafeWalkable, escalatorSurface, ESCALATOR_SPEED, CAFE_FLOOR, sameLevel, coffeeStation} from './mall-cafe-layout.js';
import {smooth, visualPosition} from './mall-leisure.js';
import {walkingStep} from './mall-walking.js';
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Cafe chairs already block their footprint. A seated guest occupies the
// chair, not the standing approach point in the narrow aisle behind it.
const occupied = a => a.cafeVisit && a.seat ? {...visualPosition(a), radius:a.radius} : a;
const tableCup=(cafe,seat)=>{const table=cafe.tables.find(t=>t.id===seat.table),c=Math.cos(seat.angle);return{x:table.x+c*.24,y:CAFE_FLOOR+1.38,z:table.z-c*.48};};

// Upstairs activities belong to the existing visitor, never to invented traffic.
export class CafeVisits {
  constructor(simulation) {this.sim = simulation; this.ticket = 0;this.cups=new Map();}
  read(a){
    if(a.cafeVisit?.reading)return true;
    const visit=a.cafeVisit||a.upperVisit?.visit;
    if(visit){
      if(visit.after||visit.mode==='exit')return true;
      const seat=visit.tour?this.sim.layout.cafe.seats.find(s=>!this.sim.people.some(b=>b!==a&&b.cafeVisit?.seat?.id===s.id)):visit.seat;
      if(!seat)return false;
      a.upperVisit=null;a.cafeVisit=visit;Object.assign(visit,{seat,reading:true,tour:false,mode:'order',orderTicket:null});
      a.targetShop=null;a.focusProduct=null;
      if(a.transport||a.liftTrip||a.phase==='to_cafe')return true;
      if(a.sit>0){visit.resumeOrder=true;a.phase='cafe_rising';a.transitionAt=this.sim.time;a.sitFrom=a.sit;a.path=[];}
      else this.walk(a,coffeeStation(this.sim.layout.cafe).queue.at(-1));
      return true;
    }
    return this.visit(a,{reading:true});
  }
  visit(a, {tour=false,via=null,reading=false}={}) {
    const sim = this.sim, cafe = sim.layout.cafe;
    if (!cafe || a.cafeVisit || a.upperVisit || a.builder || !reading&&(a.inside||a.sit) || a.intent.storeId) return false;
    if(sim.people.filter(b=>b.cafeVisit||b.upperVisit).length>=6)return false;
    const seats = cafe.seats.filter(s => !sim.people.some(b => b.cafeVisit?.seat.id === s.id));
    const seat = tour?{id:'gallery:'+a.id,...sim.layout.upper.handoff}:seats[a.seed % Math.max(1, seats.length)];
    if (!seat) return false;
    const useLift = sim.lift.available(0) && (via === 'lift' || via === null && a.seed % 3 === 0);
    const entry = useLift ? sim.layout.lift.waiting[0] : cafe.escalators[0].lower;
    const path=route(sim.layout,a,entry);if(!path.length)return false;
    sim.send(a,entry,'to_cafe',path);
    a.cafeVisit = {seat, tour, reading, via: useLift ? 'lift' : 'escalator', mode: reading?'order':'seat', after: null, blocked: 0, ticket: null,orderTicket:null};
    if(useLift)sim.lift.request(a,0);
    a.targetShop = null; a.focusProduct = null;
    return true;
  }
  prepare() {
    const sim = this.sim, lane = sim.layout.cafe.escalators[0], actors = sim.people;
    const station=coffeeStation(sim.layout.cafe);
    const arriving=actors.filter(a=>a.cafeVisit?.reading&&a.cafeVisit.mode==='order'&&!a.liftTrip&&!a.transport
      &&a.floorHeight===CAFE_FLOOR&&['cafe_walk','cafe_order'].includes(a.phase));
    // Join at the queue entrance, in physical arrival order. A slower lift
    // passenger must not take a place ahead of someone already being served.
    for(const a of arriving.filter(a=>a.cafeVisit.orderTicket===null&&distance(a,station.queue.at(-1))<2.4).sort((a,b)=>distance(a,station.queue.at(-1))-distance(b,station.queue.at(-1))))a.cafeVisit.orderTicket=this.ticket++;
    const ordering=arriving.filter(a=>a.cafeVisit.orderTicket!==null).sort((a,b)=>a===this.orders?.customer?-1:b===this.orders?.customer?1:a.cafeVisit.orderTicket-b.cafeVisit.orderTicket);
    const clearing=actors.some(a=>a.cafeVisit?.reading&&a.cafeVisit.received&&!['cafe_seated','cafe_rising'].includes(a.phase)&&a.cafeVisit.mode!=='exit');
    ordering.forEach((a,i)=>{
      const goal=station.queue[i+Number(clearing)];
      if(goal&&(a.goal?.x!==goal.x||a.goal?.z!==goal.z))this.walk(a,goal);
    });
    const queue = actors.filter(a => a.cafeVisit && !a.liftTrip && (a.phase === 'to_cafe' || a.phase === 'route_wait' && a.resumePhase === 'to_cafe'));
    // Simultaneous requests join in physical approach order. An actor across
    // the atrium must not reserve the head while closer visitors fence it in.
    for(const a of queue.filter(a=>a.cafeVisit.ticket===null).sort((a,b)=>distance(a,lane.lower)-distance(b,lane.lower)))a.cafeVisit.ticket=this.ticket++;
    queue.sort((a,b)=>a.cafeVisit.ticket-b.cafeVisit.ticket);
    const busy = actors.some(a => a.transport === 'up' && distance(a, lane.lower) < 2.2);
    queue.forEach((a, i) => {
      const boarding = i === 0 && !busy, position = i - (busy ? 0 : 1);
      const goal = boarding ? lane.lower : {x: lane.x - Math.floor(position / 3) * 1.6, z: lane.lower.z + 1.6 + position % 3 * 1.45};
      const key = goal.x + ':' + goal.z;
      a.cafeVisit.boardNow = boarding;
      if (a.cafeVisit.queueKey !== key) {a.cafeVisit.queueKey = key; sim.send(a, goal, 'to_cafe');}
    });
    // Keep a line on the open side of the cafe. Several departures aiming
    // at the same landing otherwise surround each other and cannot board.
    const down = sim.layout.cafe.escalators[1];
    const leaving = actors.filter(a => !a.liftTrip && a.phase === 'cafe_walk' && a.cafeVisit?.mode === 'exit')
      .sort((a, b) => a.cafeVisit.exitTicket - b.cafeVisit.exitTicket);
    const downBusy = actors.some(a => a.transport === 'down' && distance(a, down.upper) < 1.8);
    const waiting = sim.layout.cafe.downWaiting;
    leaving.forEach((a, i) => {
      const boarding = i === 0 && !downBusy, position = i - (downBusy ? 0 : 1);
      const [x,z] = boarding ? [down.upper.x,down.upper.z] : waiting[position];
      a.cafeVisit.downBoardNow = boarding;
      if (a.goal?.x !== x || a.goal?.z !== z) this.walk(a, {x,z});
    });
  }
  redirect(a, goal, phase) {
    if(this.sim.upper.redirect(a,goal,phase))return true;
    const visit = a.cafeVisit;
    if (!visit || phase === 'to_cafe' || phase === 'route_wait' && a.resumePhase === 'to_cafe') return false;
    if (a.phase === 'to_cafe' || a.phase === 'route_wait' && a.resumePhase === 'to_cafe') {this.sim.lift.cancel(a);a.cafeVisit = null; return false;}
    visit.after = {goal, phase};
    if (a.transport || visit.mode === 'exit') return true;
    this.leave(a);
    return true;
  }
  leave(a) {
    const visit = a.cafeVisit;
    visit.resumeOrder=false;
    visit.mode = 'exit';
    visit.exitTicket ??= this.ticket++;
    if (a.sit > 0) {a.phase = 'cafe_rising'; a.transitionAt = this.sim.time; a.sitFrom = a.sit; a.path = [];}
    else {a.seat = null; a.leisure = null; this.walk(a, this.exitGoal(a));}
  }
  exitGoal(a) {
    if(a.cafeVisit.via==='lift' && (a.liftTrip || this.sim.lift.request(a,1)))return this.sim.layout.lift.waiting[0];
    return this.sim.layout.cafe.escalators[1].upper;
  }
  arrive(a, floor) {
    const sim=this.sim,v=a.cafeVisit;
    if(floor===1){
      a.floorHeight=CAFE_FLOOR;
      if(v.after)this.leave(a);else if(v.tour)sim.upper.arrive(a,v);else this.walk(a,v.reading?coffeeStation(sim.layout.cafe).queue.at(-1):v.seat);
    }else{
      const after=v.after;
      a.cafeVisit=null;a.floorHeight=undefined;a.seat=null;a.sit=0;a.leisure=null;a.coffeeAction=null;a.coffeeHeld=null;a.lastCafe=sim.time;
      if(after&&!['to_shop','waiting_shop','to_info','waiting_info'].includes(after.phase))sim.send(a,after.goal,after.phase);else sim.sendToIntent(a);
    }
  }
  walk(a, goal) {
    a.goal = goal; a.phase = 'cafe_walk'; a.moving = false;
    a.path = cafeRoute(this.sim.layout.cafe, a, goal);
    a.cafeVisit.blocked = 0;
  }
  board(a, lane, actors) {
    const entry = lane.direction === 1 ? lane.lower : lane.upper;
    if (actors.some(b => b !== a && b.transport === lane.id && distance(b, entry) < 1.8)) return;
    a.phase = lane.direction === 1 ? 'escalator_up' : 'escalator_down';
    a.transport = lane.id; a.moving = false; a.path = []; a.angle = lane.direction === 1 ? Math.PI : 0;
    a.floorHeight = lane.direction === 1 ? .065 : CAFE_FLOOR;
  }
  step(a, dt, actors) {
    const v = a.cafeVisit;
    if (!v) return false;
    const sim = this.sim, cafe = sim.layout.cafe;
    if (a.phase === 'route_wait') return false;
    if (a.phase === 'to_cafe') {
      if (a.path.length) return false;
      if (!a.liftTrip && v.boardNow) this.board(a, cafe.escalators[0], actors);
      return true;
    }
    a.moving = false;
    if(a.coffeeAction)a.coffeeAction.age=sim.time-a.coffeeAction.at;
    if (a.transport) {
      const lane = cafe.escalators.find(e => e.id === a.transport), end = lane.direction === 1 ? lane.upper : lane.lower;
      const z = a.z - lane.direction * Math.min(Math.abs(end.z - a.z), ESCALATOR_SPEED * dt);
      const candidate = {...a, x: lane.x, z, floorHeight: escalatorSurface(z, sim.time, lane.direction)};
      if (actors.some(b => b !== a && sameLevel(candidate, b) && distance(candidate, occupied(b)) < a.radius + b.radius + .045)) return true;
      a.x = candidate.x; a.z = z; a.floorHeight = candidate.floorHeight;
      if (Math.abs(z - end.z) < .001) {
        a.transport = null;
        this.arrive(a,lane.direction===1?1:0);
      }
      return true;
    }
    if (a.phase === 'cafe_settling') {
      a.sit = smooth((sim.time - a.transitionAt) / 1.2);
      if (a.sit === 1) {
        a.phase = 'cafe_seated'; a.leisure = v.reading?'newspaper':'rest';a.leisureAt=sim.time;
        if(v.reading){
          v.tableCup=tableCup(cafe,v.seat);
          this.cups.set(v.seat.id,{owner:a.id,position:v.tableCup});a.coffeeAction=null;a.coffeeHeld=null;
        }
        a.waitUntil = sim.time + 24 + a.seed % 13; sim.onMoment({type: 'leisure', actor: a});
      }
      return true;
    }
    if (a.phase === 'cafe_seated') {
      if (!v.reading&&sim.time >= a.waitUntil) this.leave(a);
      return true;
    }
    if(a.phase==='cafe_order'){
      const target=coffeeStation(cafe).guestService,angle=Math.atan2(target.x-a.x,target.z-a.z);
      a.angle+=Math.atan2(Math.sin(angle-a.angle),Math.cos(angle-a.angle))*Math.min(1,dt*5);
      return true;
    }
    if(a.phase==='cafe_receive'){
      if(sim.time-a.coffeeAction.at>=a.coffeeAction.duration){v.mode='clear_counter';a.coffeeAction={kind:'walk',at:sim.time,age:0};this.walk(a,coffeeStation(cafe).clearance);}
      return true;
    }
    if (a.phase === 'cafe_rising') {
      const sit = a.sitFrom * (1 - smooth((sim.time - a.transitionAt) / 1.5)), next = visualPosition({...a, sit});
      if(actors.some(b=>b!==a&&sameLevel(a,b)&&distance(next,occupied(b))<a.radius+b.radius+.045)){a.transitionAt+=dt;return true;}
      a.sit = sit;
      if (a.sit === 0) {a.seat = null; a.leisure = null;this.walk(a, v.resumeOrder?coffeeStation(cafe).queue.at(-1):this.exitGoal(a));v.resumeOrder=false;}
      return true;
    }
    if (a.phase !== 'cafe_walk') return false;
    if (!a.path.length) {
      if (distance(a, a.goal) > .08) {
        v.blocked += dt;
        if (v.blocked > 1) {a.path = cafeRoute(cafe, a, a.goal, actors.filter(b => b !== a && sameLevel(a, b)).map(occupied)); v.blocked = 0;}
      } else if (v.mode === 'exit') {if (!a.liftTrip && v.downBoardNow) this.board(a, cafe.escalators[1], actors);}
      else if(v.mode==='order'){a.phase='cafe_order';}
      else if(v.mode==='clear_counter'){v.mode='seat';this.walk(a,v.seat);}
      else {a.seat = v.seat; a.sit = 0; a.angle = v.seat.angle; a.phase = 'cafe_settling'; a.transitionAt = sim.time;
        if(v.reading)a.coffeeAction={kind:'place',target:tableCup(cafe,v.seat),at:sim.time,age:0,duration:1.2};}
      return true;
    }
    const next = a.path[0], d = distance(a, next);
    if (d < .025) {a.path.shift(); return true;}
    const heading = Math.atan2(next.x - a.x, next.z - a.z), length = Math.min(d, walkingStep(a, dt));
    for (const offset of [0, .35, -.35, .7, -.7, 1.1, -1.1]) {
      const angle = heading + offset, x = a.x + Math.sin(angle) * length, z = a.z + Math.cos(angle) * length;
      if (!cafeWalkable(cafe, x, z, a.radius)) continue;
      if (actors.some(b => b !== a && sameLevel(a, b) && distance({x,z},occupied(b)) < a.radius + b.radius + .045)) continue;
      a.x = x; a.z = z; a.walked += length; a.moving = true;
      a.angle += Math.atan2(Math.sin(angle - a.angle), Math.cos(angle - a.angle)) * Math.min(1, dt * 7);
      v.blocked = 0; return true;
    }
    a.walkVelocity = 0; v.blocked += dt;
    if (v.blocked > 1.5) {
      const path = cafeRoute(cafe, a, a.goal, actors.filter(b => b !== a && sameLevel(a, b)).map(occupied));
      if (path.length) a.path = path;
      v.blocked = 0;
    }
    return true;
  }
  setLayout() {
    for (const a of this.sim.people) if (a.cafeVisit) {
      if(!a.cafeVisit.tour)a.cafeVisit.seat = this.sim.layout.cafe.seats.find(s => s.id === a.cafeVisit.seat.id);
      if (a.seat) a.seat = a.cafeVisit.seat;
      if (a.phase === 'cafe_walk') this.walk(a, a.cafeVisit.mode === 'exit' ? this.exitGoal(a) : ['order','clear_counter'].includes(a.cafeVisit.mode)?a.goal:a.cafeVisit.seat);
    }
  }
}
