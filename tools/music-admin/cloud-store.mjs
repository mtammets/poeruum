import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {MusicError} from './catalog.mjs';

export function musicStateClient(url,key){
  return async(name,args)=>{
    const response=await fetch(`${url.replace(/\/$/,'')}/rest/v1/rpc/${name}`,{method:'POST',
      headers:{apikey:key,...(key.startsWith('sb_')?{}:{Authorization:`Bearer ${key}`}), 'Content-Type':'application/json'},
      body:JSON.stringify(args),signal:AbortSignal.timeout(10000),redirect:'error'});
    if(!response.ok)throw new MusicError('Muusikahalduse salvestus pole hetkel saadaval. Proovin uuesti.');
    return response.json();
  };
}

// Only one server may advance this queue, including during overlapping deploys.
export function cloudMusicStore({playlistId,catalog,rpc,onLost=()=>{},now=Date.now}){
  const owner=randomUUID(),identity={p_playlist:playlistId,p_owner:owner};
  let data,until=0,timer,renewing,closed=false;
  const lost=()=>{if(!closed){closed=true;clearInterval(timer);onLost();}throw new MusicError('Muusika ühendus taastub. Proovi hetke pärast uuesti.');};
  async function renew(){
    if(closed)return lost();
    if(renewing)return renewing;
    const started=now();
    renewing=(async()=>{try{if(!await rpc('mall_music_renew',identity))return lost();until=started+60000;}catch{return lost();}})();
    try{await renewing;}finally{renewing=null;}
  }
  async function ensure(){if(closed||!data)return lost();if(until-now()<30000)await renew();}
  async function persist(patch){
    await ensure();const next={...data,...structuredClone(patch)};
    try{
      const revision=await rpc('mall_music_save',{...identity,p_revision:data.revision,p_state:next.state,p_journal:next.journal,p_backup:next.backup});
      data={...next,revision};
    }catch{return lost();}
  }
  return {
    ensure,
    async load(){
      const started=now();data=await rpc('mall_music_claim',identity);
      if(!data)throw new MusicError('Muusikateenus käivitub. Proovin automaatselt uuesti.');
      until=started+60000;timer=setInterval(()=>{void renew().catch(()=>{});},20000);timer.unref();
      return structuredClone(data.state);
    },
    save:state=>persist({state}),
    async readJournal(){await ensure();return structuredClone(data.journal);},
    saveJournal:journal=>persist({journal,backup:journal}),
    clearJournal:()=>persist({journal:null}),
    async putUpload(id,bytes){await ensure();await catalog.putStaged(id,bytes);},
    async openUpload(id,signal){await ensure();return Readable.fromWeb(await catalog.openStaged(id,signal));},
    async removeUpload(id){await ensure();await catalog.removeStaged(id);},
    async close(){closed=true;clearInterval(timer);await rpc('mall_music_release',identity).catch(()=>{});},
  };
}

export function guardedCatalog(catalog,store){
  return Object.fromEntries(Object.entries(catalog).map(([name,value])=>[name,typeof value==='function'?async(...args)=>{await store.ensure();return value(...args);}:value]));
}
