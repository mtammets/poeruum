// Actor directions for the existing shop shots. Position is always integrated
// by MallSimulation: these cues never teleport people or advance their gait.
export function createReelShopping(simulation,layout){
  const tenant=name=>layout.shops.find(shop=>shop.name.toLowerCase().includes(name))
  const ceramics=tenant('moreamore'),wuulik=tenant('wuulik'),riiberg=tenant('riiberg')
  if(!ceramics||!wuulik||!riiberg)throw Error('The shopping scenes require their original tenants')
  const cues=[
    {id:'film:shopper:1',at:92.5,kind:'look',target:{x:-7.9,z:-12.8}},
    {id:'film:shopper:2',at:92.5,kind:'look',target:{x:-10.2,z:-11.2}},
    {id:'film:shopper:1',at:93.3,kind:'walk',goal:{x:-7.9,z:-12.8},look:{x:-10.2,z:-11.2},purpose:'Liigub väljapaneku teise külje juurde'},
    {id:'film:shopper:2',at:94,kind:'indicate',duration:2.3,target:{x:-10.2,y:1.3,z:-11.2},side:1,companion:'film:shopper:1',purpose:'Näitab kaaslasele keraamilisi esemeid ja vaatab tema poole'},
    {id:'film:shopper:3',at:95.25,kind:'walk',goal:{x:-9.3,z:4},look:{x:-7,z:3},purpose:'Väljub Wuuliku poest ja jätkab mööda aatriumi'},
    {id:'film:shopper:5',at:96.2,kind:'walk',goal:{x:-15.2,z:3.25},look:{x:wuulik.gallery[1].x,z:wuulik.gallery[1].z},purpose:'Liigub teise nurga alt väljapanekut vaatama'},
    {id:'film:shopper:2',at:96.6,kind:'walk',goal:{x:-4.8,z:-13.7},look:{x:-4.23,z:-15.41},purpose:'Jätkab pärast näitamist oma ringkäiku'},
    {id:'film:shopper:5',at:97.8,kind:'consider',duration:2.7,side:1,target:{x:wuulik.gallery[1].x,y:2.35,z:wuulik.gallery[1].z},purpose:'Peatub uues kohas ja uurib väljapanekut'},
    {id:'film:shopper:4',at:101.6,kind:'consider',duration:1.7,side:-1,target:{x:riiberg.gallery[0].x,y:2.35,z:riiberg.gallery[0].z},purpose:'Lõpetab eseme vaatamise enne poest lahkumist'},
    {id:'film:shopper:4',at:103.3,kind:'walk',goal:{x:10.8,z:9.2},look:{x:7,z:9},purpose:'Läbib poe ukse ja jätkab mööda aatriumi'},
  ].sort((a,b)=>a.at-b.at)
  let next=0
  const events=[]
  function advance(time){
    while(next<cues.length&&time>=cues[next].at){
      const cue=cues[next++],actor=simulation.actors.get(cue.id)
      if(!actor)throw Error(`Missing shopping actor: ${cue.id}`)
      if(actor.cafeVisit||actor.upperVisit||actor.infoVisit)throw Error(`Shopper left the expected shop activity: ${cue.id}`)
      actor.focusProduct=null;actor.browseAttention=null;actor.leisure=null
      if(cue.kind==='walk'){
        actor.lookAt=cue.look
        simulation.send(actor,cue.goal,'shopping')
        if(!actor.path.length&&Math.hypot(actor.x-cue.goal.x,actor.z-cue.goal.z)>.1)throw Error(`No walkable shopping route: ${cue.id}`)
      }else if(cue.kind==='look'){
        actor.phase='shopping';actor.lookAt=cue.target
      }else{
        actor.shoppingAction={kind:cue.kind,startedAt:time,duration:cue.duration,side:cue.side,target:cue.target,companion:cue.companion}
      }
      events.push({id:cue.id,kind:cue.kind,time,x:actor.x,z:actor.z,goal:cue.goal??null})
    }
    for(const actor of simulation.people){
      const action=actor.shoppingAction
      if(!action)continue
      if(time>=action.startedAt+action.duration){actor.shoppingAction=null;continue}
      if(action.companion){
        const companion=simulation.actors.get(action.companion)
        if(companion)action.glance={x:companion.x,y:(companion.floorHeight??.065)+2.1,z:companion.z}
      }
    }
  }
  return{advance,cues,events}
}
