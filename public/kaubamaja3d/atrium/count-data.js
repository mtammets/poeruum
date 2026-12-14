const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Tallinn',year:'numeric',month:'2-digit',day:'2-digit'});
export function reading(data,id,now=Date.now()){
  if(!data||data.available===false||data.date!==day.format(now)||!Number.isFinite(Date.parse(data.fetched_at))||now-Date.parse(data.fetched_at)>180000)return null;
  const n=id==='entry'?data.mall:data.stores?.[id];return Number.isSafeInteger(n)&&n>=0?n:null;
}
export function digits(value){return value===null?'———':String(value).padStart(3,'0');}
