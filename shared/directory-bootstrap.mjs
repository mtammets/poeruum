const validDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));

export function parseDirectoryBootstrap(value){
  const c=value?.campaign,p=value?.presentation;
  if(value?.version!==1||!c||!p||!['black-friday','christmas'].includes(c.theme)
    ||!['off','on','scheduled'].includes(c.mode)||!Number.isSafeInteger(c.revision)||c.revision<0||!validDate(c.serverNow)
    ||c.startsAt!==null&&!validDate(c.startsAt)||c.endsAt!==null&&!validDate(c.endsAt)
    ||c.mode==='scheduled'&&(!c.startsAt||!c.endsAt||Date.parse(c.endsAt)<=Date.parse(c.startsAt))
    ||!['standard','3d'].includes(p.view)||!Number.isSafeInteger(p.revision)||p.revision<0)return null;
  return{version:1,campaign:{theme:c.theme,mode:c.mode,startsAt:c.startsAt,endsAt:c.endsAt,revision:c.revision,serverNow:c.serverNow},presentation:{view:p.view,revision:p.revision}};
}

export function directoryBootstrapShowsMall(value){
  if(value?.presentation.view!=='3d')return false;
  const c=value.campaign,now=Date.parse(c.serverNow);
  return c.mode==='off'||c.mode==='scheduled'&&(now<Date.parse(c.startsAt)||now>=Date.parse(c.endsAt));
}

// Only public settings are serialized into the document. Coalesce concurrent
// requests and bound a failed settings source independently of the catalogue.
export function createDirectoryBootstrapLoader({url,key,fetcher=globalThis.fetch,now=Date.now}){
  let cached=null,receivedAt=0,expires=0,pending=null;
  const snapshot=()=>cached?{...cached,campaign:{...cached.campaign,serverNow:new Date(Date.parse(cached.campaign.serverNow)+Math.max(0,now()-receivedAt)).toISOString()}}:null;
  return async()=>{
    if(!url||!key)return null;
    if(now()<expires)return snapshot();
    if(!pending)pending=(async()=>{
      try{
        const request=async name=>{
          const response=await fetcher(`${url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:'{}',signal:globalThis.AbortSignal.timeout(1500)});
          if(!response.ok)throw Error('Directory settings unavailable');return response.json();
        };
        const [campaign,presentation]=await Promise.all([request('get_directory_campaign_v2'),request('get_directory_presentation')]);
        cached=parseDirectoryBootstrap({version:1,campaign,presentation});receivedAt=now();expires=receivedAt+(cached?5000:1000);
      }catch{cached=null;expires=now()+1000;}
      finally{pending=null;}
    })();
    await pending;return snapshot();
  };
}
