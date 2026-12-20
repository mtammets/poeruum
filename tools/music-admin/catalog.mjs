import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';

export const MAX_BYTES=64*1024*1024;
export class MusicError extends Error {constructor(message,status=503){super(message);this.status=status;}}
export function audioExtension(name,bytes){
  const ext=name.toLowerCase().match(/\.(mp3|wav|flac|ogg|m4a)$/)?.[1];
  const text=(a,b)=>bytes.subarray(a,b).toString('ascii');
  const valid=ext==='wav'?text(0,4)==='RIFF'&&text(8,12)==='WAVE':ext==='flac'?text(0,4)==='fLaC':ext==='ogg'?text(0,4)==='OggS':ext==='m4a'?text(4,8)==='ftyp':ext==='mp3'&&(text(0,3)==='ID3'||bytes[0]===255&&(bytes[1]&224)===224);
  return valid?ext:null;
}
export function musicTrack(row,audio){
  const m=row.metadata,l=row.license;
  return {id:`siirus:${row.id}`,providerId:'siirus',providerTrackId:row.id,catalogRevision:row.version,
    title:m.title,creator:m.creator,duration:audio.duration,license:'Siiruse lepinguline kataloog',licenseUrl:'/licenses',
    source:'Siirus',landingUrl:'/licenses',imageUrl:null,audioUrls:[`/api/music/siirus/${row.id}/stream`],
    attribution:m.attribution,genres:m.genres,rights:{basis:'commercial-contract',usage:l.rights.filter(r=>r!=='reproduction'),
      territories:l.territories,validUntil:l.validUntil,attributionRequired:l.attributionRequired,contractId:row.id,proofUrl:null,offlineMaxHours:l.offlineMaxHours}};
}
export async function connectCatalog(config,credentials){
  const env=credentials??parseEnv(await readFile(config.credentialsFile,'utf8'));
  const origin=new URL(env.NEXT_PUBLIC_SUPABASE_URL),key=env.SUPABASE_SERVICE_ROLE_KEY;
  if(origin.protocol!=='https:'||origin.hostname!==`${config.project}.supabase.co`||!key)throw new MusicError('Muusika ühenduse seadistus vajab kontrollimist.');
  async function request(route,{method='GET',body,headers={},timeout=15000,...options}={}){
    const response=await fetch(new URL(route,origin),{...options,method,redirect:'error',
      headers:{apikey:key,...(key.startsWith('sb_')?{}:{Authorization:`Bearer ${key}`}),...headers},body,
      signal:AbortSignal.any([AbortSignal.timeout(timeout),...(options.signal?[options.signal]:[])])});
    if(!response.ok){
      const detail=await response.json().catch(()=>({}));
      const conflict=response.status===409||route.startsWith('/storage/')&&(String(detail.statusCode)==='409'||detail.error==='Duplicate');
      throw new MusicError(conflict?'Andmed muutusid vahepeal. Värskenda loendit.':'Muusikateenusega ühendamine ebaõnnestus. Proovi uuesti.',conflict?409:503);
    }
    return response;
  }
  const json=async(route,options)=>{const r=await request(route,options);return r.status===204?null:r.json();};
  const select=(table,query)=>json(`/rest/v1/${table}?${new URLSearchParams({select:'*',...query})}`);
  const update=async(table,query,value)=>{
    const rows=await json(`/rest/v1/${table}?${new URLSearchParams({...query,select:'*'})}`,{method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(value)});
    if(rows.length!==1)throw new MusicError('Playlist muutus vahepeal. Värskenda loendit.',409);
    return rows[0];
  };
  const staged=id=>{
    if(!/^[a-f0-9-]{36}$/.test(config.playlistId)||!/^[a-f0-9-]{36}$/.test(id))throw new MusicError('Vigane üleslaadimine.',400);
    return `admin-uploads/${config.playlistId}/${id}`;
  };
  return {select,update,
    async putStaged(id,bytes){const r=await request(`/storage/v1/object/siirus-catalog/${staged(id)}`,{method:'POST',headers:{'Content-Type':'application/octet-stream','x-upsert':'false'},body:bytes,timeout:120000});await r.body?.cancel();},
    async openStaged(id,signal){const r=await request(`/storage/v1/object/siirus-catalog/${staged(id)}`,{timeout:120000,signal});return r.body;},
    async removeStaged(id){await json('/storage/v1/object/siirus-catalog',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:[staged(id)]})});},
    rpc:(name,args)=>json(`/rest/v1/rpc/${name}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)}),
    upload:async(objectPath,stream,signal)=>{
      const r=await request(`/storage/v1/object/siirus-catalog/${objectPath}`,{method:'POST',headers:{'Content-Type':'application/octet-stream','x-upsert':'false'},body:stream,duplex:'half',timeout:600000,signal});
      await r.body?.cancel();
    },
    audio:(objectPath,method,range,signal)=>{
      if(!/^prepared\/[a-f0-9-]{36}\/[a-f0-9]{64}\.m4a$/.test(objectPath))throw new MusicError('Helifail pole saadaval.');
      return request(`/storage/v1/object/siirus-catalog/${objectPath}`,{method,headers:range?{Range:range}:{},timeout:60000,signal});
    },
    verifyActor:async()=>{const data=await json(`/auth/v1/admin/users/${config.actorId}`);if((data.email??data.user?.email)?.toLowerCase()!=='admin@siirus.ee')throw new MusicError('Muusika halduse konto pole saadaval.');},
  };
}
