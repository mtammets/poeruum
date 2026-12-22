import {makeLayout} from './mall-layout.js';

// A building room and its public tenant are separate. A missing/hidden tenant
// leaves the room in place, including the corridors and upper floors it joins.
const roles=new Set(['urgits','kruk-kruk','moreamoreceramics','argentum-estonicum']);
const wings=new Set(['atrium','north','east','west']);
export function validBuilding(plan){
  if(plan?.version!==1||!Array.isArray(plan.rooms)||!plan.rooms.length||plan.rooms.length>200)return false;
  const ids=new Set(),slots=new Set(),tenants=new Set();
  return plan.rooms.every(r=>{
    if(!r||typeof r.id!=='string'||!/^room-\d+$/.test(r.id)||ids.has(r.id)||!Number.isInteger(r.slot)||r.slot<0||r.slot>=200||slots.has(r.slot))return false;
    if(r.storeId!==null&&(typeof r.storeId!=='string'||! /^[a-zA-Z0-9_-]{1,80}$/.test(r.storeId)||tenants.has(r.storeId)))return false;
    if(r.role!==null&&!roles.has(r.role)||!wings.has(r.wing))return false;
    if(!['x','z','angle','width','depth'].every(k=>Number.isFinite(r[k]))||Math.abs(r.x)>1000||Math.abs(r.z)>1000||Math.abs(r.angle)>Math.PI*2||r.width<1||r.width>30||r.depth<2||r.depth>100)return false;
    ids.add(r.id);slots.add(r.slot);if(r.storeId)tenants.add(r.storeId);return true;
  });
}
export function makeBuildingLayout(plan,catalog){
  if(!validBuilding(plan))throw Error('Invalid building plan');
  const tenants=new Map(catalog.filter(s=>s?.status==='open').map(s=>[s.id,s]));
  const rooms=[...plan.rooms].sort((a,b)=>a.slot-b.slot).map(room=>{
    const tenant=tenants.get(room.storeId);
    return{id:room.storeId||room.id,roomId:room.id,slug:room.role||tenant?.slug||'',
      name:tenant?.name||'',status:tenant?'open':'construction',logo:tenant?.logo||null,
      product_count:tenant?.product_count||0,products:tenant?.products||[]};
  });
  const layout=makeLayout(rooms,[],plan);
  layout.buildingVersion=plan.version;
  return layout;
}
