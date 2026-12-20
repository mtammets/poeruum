import {createHash,randomUUID} from 'node:crypto';
import {Transform} from 'node:stream';
import {MAX_BYTES,MusicError,audioExtension,musicTrack} from './catalog.mjs';
import {localMusicStore} from './local-store.mjs';

const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const active=job=>!['added','cancelled','failed'].includes(job.state);
export class MusicManager{
  constructor({config,db,directory,store=localMusicStore(directory)}){this.config=config;this.db=db;this.directory=directory;this.store=store;this.state={jobs:[],removed:[]};this.chain=Promise.resolve();this.uploading=false;this.reconciling=false;this.controllers=new Map();}
  async init(){
    this.state=await this.store.load();
    if(!Array.isArray(this.state.jobs)||!Array.isArray(this.state.removed))throw new MusicError('Muusikahalduse salvestatud järjekorda ei saanud lugeda.');
    for(const job of this.state.jobs)if(job.state==='uploading'){job.state='queued';job.sent=0;}
    await this.db.verifyActor();await this.programme();await this.repair();
    return this;
  }
  async save(){await this.store.save(this.state);}
  lock(work){const result=this.chain.then(work);this.chain=result.catch(()=>{});return result;}
  async one(table,id){const rows=await this.db.select(table,{id:`eq.${id}`});if(rows.length!==1)throw new MusicError('Kirjet ei leitud.',404);return rows[0];}
  async programme(){
    const p=await this.one('playlists',this.config.playlistId);
    const policies=await this.db.select('playback_device_music_policies',{playlist_id:`eq.${p.id}`});
    if(p.user_id!==this.config.actorId||p.venue_id!==this.config.venueId||p.daily_refresh_enabled||p.weather_adaptation_enabled
      ||!same(p.music_provider_ids,['siirus'])||!same(policies.map(p=>p.device_id),this.config.deviceIds)
      ||!Array.isArray(p.playlist?.tracks)||p.playlist.tracks.some(t=>t.providerId!=='siirus'))throw new MusicError('Poeruumi playlisti seadistus on muutunud.');
    return {p,policies};
  }
  async scope(row){if(!same(row.restricted_device_ids??[],this.config.deviceIds))throw new MusicError('See lugu ei kuulu Poeruumi muusikasse.',403);}
  async radio(){
    const {p}=await this.programme();
    const device=await this.one('playback_devices',this.config.deviceIds[0]);
    return {revision:p.updated_at,tracks:p.playlist.tracks.map(t=>({id:t.providerTrackId,duration:t.duration})),
      options:{shuffle:p.playback_options?.shuffle===true,repeat:p.playback_options?.repeat===true,
        crossfadeSeconds:device.crossfade_enabled?Math.max(0,Math.min(10,Number(device.crossfade_seconds)||0)):0}};
  }
  async repair(){
    const journal=await this.store.readJournal();if(!journal)return;
    if(journal.playlistId!==this.config.playlistId)throw new MusicError('Salvestatud muudatus ei vasta playlistile.');
    const {p,policies}=await this.programme(),ids=p.playlist.tracks.map(t=>t.providerTrackId);
    for(const policy of policies)if(!same(policy.track_ids,ids))await this.db.update('playback_device_music_policies',{device_id:`eq.${policy.device_id}`,updated_at:`eq.${policy.updated_at}`},{track_ids:ids});
    await this.store.clearJournal();
  }
  async change(action,row,expectedRevision){
    await this.repair();
    const {p,policies}=await this.programme();
    if(expectedRevision&&p.updated_at!==expectedRevision)throw new MusicError('Playlist muutus vahepeal. Värskenda loendit.',409);
    const old=p.playlist.tracks,exists=old.some(t=>t.providerTrackId===row.id);
    if(action==='add'&&exists||action==='remove'&&!exists)return p;
    let tracks;
    if(action==='add'){
      await this.scope(row);const audio=await this.one('siirus_catalog_audio',row.audio_id);
      if(row.status!=='published'||audio.status!=='ready')throw new MusicError('Lugu ei ole veel esitamiseks valmis.',409);
      if(old.length>=500)throw new MusicError('Playlistis võib olla kuni 500 lugu.',400);
      tracks=[...old,musicTrack(row,audio)];
    }else tracks=old.filter(t=>t.providerTrackId!==row.id);
    return this.writePlaylist(p,policies,tracks);
  }
  async writePlaylist(p,policies,tracks,options){
    const ids=tracks.map(t=>t.providerTrackId),playlist={...p.playlist,tracks,generatedAt:new Date().toISOString()};
    // Descriptions generated from the previous songs must not describe a new set.
    for(const key of ['rationaleBasis','visualSummary','selectionProfile','searchDiagnostics','refreshOutcome','retainedTrackIds'])delete playlist[key];
    const journal={playlistId:p.id,at:new Date().toISOString(),playlist:p,policies};
    await this.store.saveJournal(journal);
    for(const policy of policies){const allowed=[...new Set([...policy.track_ids,...ids])];
      if(!same(policy.track_ids,allowed))await this.db.update('playback_device_music_policies',{device_id:`eq.${policy.device_id}`,updated_at:`eq.${policy.updated_at}`},{track_ids:allowed});}
    const changed=await this.db.update('playlists',{id:`eq.${p.id}`,updated_at:`eq.${p.updated_at}`},{playlist,...(options?{playback_options:{...p.playback_options,...options}}:{})});
    await this.repair();return changed;
  }
  async arrange(ids,options,revision){return this.lock(async()=>{
    await this.repair();const {p,policies}=await this.programme();
    if(!revision||revision!==p.updated_at)throw new MusicError('Playlist muutus vahepeal. Värskenda loendit.',409);
    if(!Array.isArray(ids)||ids.length>500||new Set(ids).size!==ids.length||!same(ids,p.playlist.tracks.map(t=>t.providerTrackId))
      ||typeof options?.shuffle!=='boolean'||typeof options?.repeat!=='boolean')throw new MusicError('Playlisti järjekord või seaded ei sobi.',400);
    const tracks=ids.map(id=>p.playlist.tracks.find(t=>t.providerTrackId===id));
    return this.writePlaylist(p,policies,tracks,{shuffle:options.shuffle,repeat:options.repeat});
  });}
  async status(){
    const {p}=await this.programme();
    return {name:p.name,revision:p.updated_at,options:{shuffle:p.playback_options?.shuffle===true,repeat:p.playback_options?.repeat!==false},tracks:p.playlist.tracks.map(t=>({id:t.providerTrackId,title:t.title,creator:t.creator,duration:t.duration})),
      jobs:this.state.jobs.slice(-50).map(j=>({id:j.id,name:j.name,title:j.title,state:j.state,bytes:j.bytes,sent:j.sent??0,error:j.error??null})),
      removed:this.state.removed.filter(r=>!p.playlist.tracks.some(t=>t.providerTrackId===r.id)).slice(-20).map(r=>({id:r.id,title:r.title})),maxBytes:MAX_BYTES};
  }
  async enqueue(name,bytes){
    // eslint-disable-next-line no-control-regex -- Uploaded filenames must exclude control characters.
    if(!name||name.length>250||/[\\/\x00-\x1f]/.test(name))throw new MusicError('Failinimi ei sobi.',400);
    if(!bytes.length||bytes.length>MAX_BYTES)throw new MusicError('Helifail võib olla kuni 64 MiB.',413);
    const extension=audioExtension(name,bytes);if(!extension)throw new MusicError('Vali MP3, WAV, FLAC, OGG või M4A helifail.',415);
    const sha256=createHash('sha256').update(bytes).digest('hex');
    return this.lock(async()=>{
      const duplicate=this.state.jobs.find(j=>j.sha256===sha256&&active(j));if(duplicate)return duplicate.id;
      if(this.state.jobs.filter(active).length>=50)throw new MusicError('Järjekorras on juba 50 faili. Oota, kuni osa neist on valmis.',429);
      const id=randomUUID(),job={id,name,extension,sha256,bytes:bytes.length,title:name.replace(/\.[^.]+$/,'').replace(/^Poeruum\s*-\s*/i,'').slice(0,200),state:'queued',sent:0,createdAt:new Date().toISOString()};
      await this.store.putUpload(id,bytes);this.state.jobs.push(job);await this.save();this.kick();return id;
    });
  }
  async stage(job){
    const db=this.db,c=this.config;
    if(job.cancelled)return;
    if(!job.trackId){
      const duplicates=await db.select('siirus_catalog_audio',{source_sha256:`eq.${job.sha256}`});
      for(const audio of duplicates){const row=await this.one('siirus_catalog_tracks',audio.track_id);
        if(same(row.restricted_device_ids??[],c.deviceIds)&&row.audio_id===audio.id&&audio.status==='ready'){
          if(job.cancelled)return;
          job.trackId=row.id;job.audioId=audio.id;job.state='processing';await this.lock(()=>this.save());return;}}
      const metadata={title:job.title,creator:c.creator,genres:['other'],moods:[],instruments:[],languages:[],bpm:null,energy:null,vocals:'unknown',explicit:false,isrc:'',attribution:''};
      const license={...c.license,reference:'Poeruumi omaniku lisatud helifail; '+new Intl.DateTimeFormat('et-EE',{timeZone:'Europe/Tallinn'}).format(new Date())};
      const row=await db.rpc('save_siirus_catalog_track',{p_id:null,p_version:0,p_metadata:metadata,p_license:license,p_status:'draft',p_actor:c.actorId});
      job.trackId=row.id;await this.lock(()=>this.save());
    }
    let row=await this.one('siirus_catalog_tracks',job.trackId);
    if(!same(row.restricted_device_ids??[],c.deviceIds)){
      if(row.status!=='draft')throw new MusicError('Loo seadmeõigusi ei saanud kinnitada.');
      if(!await db.rpc('set_siirus_catalog_track_devices',{p_track:row.id,p_version:row.version,p_devices:c.deviceIds,p_actor:c.actorId}))throw new MusicError('Lugu muutus vahepeal.',409);
      row=await this.one('siirus_catalog_tracks',row.id);
    }
    if(!job.audioId&&row.audio_id){const audio=await this.one('siirus_catalog_audio',row.audio_id);if(audio.source_sha256===job.sha256)job.audioId=audio.id;}
    if(job.audioId){const audio=await this.one('siirus_catalog_audio',job.audioId);
      if(['queued','processing','ready'].includes(audio.status)){if(job.cancelled)return;job.state='processing';await this.lock(()=>this.save());return;}
      if(audio.status==='failed')job.audioId=null;
    }
    if(!job.audioId){
      const id=randomUUID();
      if(!await db.rpc('reserve_siirus_catalog_audio',{p_track:row.id,p_version:row.version,p_audio:id,p_sha256:job.sha256,p_bytes:job.bytes,p_filename:`${job.id}.${job.extension}`,p_actor:c.actorId}))throw new MusicError('Lugu muutus vahepeal.',409);
      job.audioId=id;await this.lock(()=>this.save());
    }
    if(job.cancelled)return;
    job.state='uploading';job.sent=0;await this.lock(()=>this.save());
    const controller=new AbortController();this.controllers.set(job.id,controller);
    const meter=new Transform({transform(chunk,encoding,callback){job.sent+=chunk.length;callback(null,chunk);}});
    // A source can fail while the cloud lease is checked, before fetch consumes it.
    meter.on('error',()=>{});
    let stream;
    try{
      stream=await this.store.openUpload(job.id,controller.signal);controller.signal.throwIfAborted();
      stream.on('error',e=>meter.destroy(e));stream.pipe(meter);
      await db.upload(`originals/${row.id}/${job.audioId}.${job.extension}`,meter,controller.signal);
    }
    catch(error){
      // A restart can leave an intact original at its immutable path. Queue it
      // on conflict; the existing worker verifies both length and SHA-256.
      if(error.status!==409)throw error;
    }finally{stream?.destroy();meter.destroy();this.controllers.delete(job.id);}
    if(job.cancelled)return;
    await db.rpc('queue_siirus_catalog_audio',{p_audio:job.audioId,p_uploaded:true});
    job.state='processing';job.sent=job.bytes;await this.lock(()=>this.save());
  }
  kick(){
    if(this.closed||this.uploading)return;
    const job=this.state.jobs.find(j=>j.state==='queued');if(!job)return;
    this.uploading=true;
    this.stage(job).catch(async error=>{if(job.state!=='cancelled'){job.state='failed';job.error=error instanceof MusicError?error.message:'Üleslaadimine katkes. Proovi uuesti.';await this.lock(()=>this.save());}})
      .finally(()=>{this.uploading=false;this.kick();}).catch(()=>{this.lastError='Järjekorra salvestamine ebaõnnestus.';});
  }
  async reconcile(){
    if(this.closed||this.reconciling)return;this.reconciling=true;
    try{await this.lock(async()=>{
      await this.repair();
      for(const job of this.state.jobs.filter(j=>j.state==='processing')){
        const audio=await this.one('siirus_catalog_audio',job.audioId);
        if(audio.source_sha256!==job.sha256)throw new MusicError('Helifaili kontrollsumma ei vasta algfailile.');
        if(audio.status==='failed'){job.state='failed';job.error='Heli töötlemine ebaõnnestus. Proovi uuesti.';await this.save();continue;}
        if(audio.status!=='ready')continue;
        let row=await this.one('siirus_catalog_tracks',job.trackId);await this.scope(row);
        if(row.status!=='published'){
          row=await this.db.rpc('save_siirus_catalog_track',{p_id:row.id,p_version:row.version,p_metadata:row.metadata,p_license:row.license,p_status:'published',p_actor:this.config.actorId});
          if(!row)throw new MusicError('Lugu muutus vahepeal.',409);
        }
        await this.change('add',row);job.state='added';job.error=null;await this.save();
        await this.store.removeUpload(job.id).catch(()=>{});
      }
    });this.lastError=null;}catch(error){this.lastError=error instanceof MusicError?error.message:'Muusikateenuse ühendus katkes. Proovin uuesti.';}
    finally{this.reconciling=false;}
  }
  start(){this.kick();void this.reconcile();this.timer=setInterval(()=>{this.kick();void this.reconcile();},5000);this.timer.unref();}
  stop(){this.closed=true;clearInterval(this.timer);for(const controller of this.controllers.values())controller.abort();}
  async remove(id,revision){return this.lock(async()=>{
    const {p}=await this.programme(),track=p.playlist.tracks.find(t=>t.providerTrackId===id);
    if(!track)throw new MusicError('Lugu on juba playlistist eemaldatud.',409);
    const record={id,title:track.title};
    this.state.removed=this.state.removed.filter(r=>r.id!==id);this.state.removed.push(record);await this.save();
    await this.change('remove',{id},revision);
  });}
  async restore(id){return this.lock(async()=>{
    if(!this.state.removed.some(r=>r.id===id))throw new MusicError('Eemaldatud lugu ei leitud.',404);
    const row=await this.one('siirus_catalog_tracks',id);await this.change('add',row);this.state.removed=this.state.removed.filter(r=>r.id!==id);await this.save();
  });}
  async cancel(id){return this.lock(async()=>{
    const job=this.state.jobs.find(j=>j.id===id);if(!job||job.state==='added')throw new MusicError('Üleslaadimist ei saa enam tühistada.',409);
    job.cancelled=true;job.state='cancelled';this.controllers.get(id)?.abort();await this.save();
    await this.store.removeUpload(job.id).catch(()=>{});
  });}
  async retry(id){return this.lock(async()=>{
    const job=this.state.jobs.find(j=>j.id===id);if(!job||job.state!=='failed')throw new MusicError('Korduskatset ei leitud.',409);
    if(job.audioId){const audio=await this.one('siirus_catalog_audio',job.audioId),row=await this.one('siirus_catalog_tracks',job.trackId);
      if(audio.status==='failed'&&audio.attempts>0){if(!await this.db.rpc('retry_siirus_catalog_audio',{p_track:row.id,p_version:row.version,p_actor:this.config.actorId}))throw new MusicError('Töötluse kordamine ebaõnnestus.');job.state='processing';}
      else job.state='queued';
    }else job.state='queued';job.error=null;await this.save();this.kick();
  });}
  async audio(id,method,range,signal){
    const {p}=await this.programme();if(!p.playlist.tracks.some(t=>t.providerTrackId===id))throw new MusicError('Lugu pole playlistis.',404);
    const row=await this.one('siirus_catalog_tracks',id);await this.scope(row);const audio=await this.one('siirus_catalog_audio',row.audio_id);
    if(audio.status!=='ready')throw new MusicError('Heli pole veel valmis.',409);
    signal?.throwIfAborted();
    return this.db.audio(audio.prepared_path,method,range,signal);
  }
}
