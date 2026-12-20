import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {Readable} from 'node:stream';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {fixture} from './helpers/music-db.mjs';
import {MusicManager} from '../tools/music-admin/manager.mjs';
import {MusicError,musicTrack} from '../tools/music-admin/catalog.mjs';
import {cloudMusicStore,guardedCatalog} from '../tools/music-admin/cloud-store.mjs';
import {productionMusicHandler,adminMusicAuth} from '../tools/music-admin/production.mjs';

const wav=Buffer.from('RIFF1234WAVEcloud-music');
async function until(predicate){for(let i=0;i<100;i++){if(await predicate())return;await delay(10);}throw Error('Timed out');}
function durableFixture(){
  const f=fixture(),uploads=new Map();let owner=null,revision=0,failSave=false;
  let saved={state:{jobs:[],removed:[]},journal:null,backup:null};
  const rpc=async(name,args)=>{
    if(name==='mall_music_claim'){if(owner&&owner!==args.p_owner)return null;owner=args.p_owner;return structuredClone({...saved,revision});}
    if(name==='mall_music_renew')return owner===args.p_owner;
    if(name==='mall_music_release'){if(owner===args.p_owner)owner=null;return null;}
    if(name==='mall_music_save'){
      if(failSave||owner!==args.p_owner||revision!==args.p_revision)throw Error('conflict');
      saved=structuredClone({state:args.p_state,journal:args.p_journal,backup:args.p_backup});return ++revision;
    }
    throw Error(name);
  };
  Object.assign(f.db,{putStaged:async(id,bytes)=>uploads.set(id,Buffer.from(bytes)),openStaged:async id=>Readable.toWeb(Readable.from([uploads.get(id)])),removeStaged:async id=>uploads.delete(id)});
  const create=async()=>{
    let manager;
    const store=cloudMusicStore({playlistId:f.config.playlistId,catalog:f.db,rpc,onLost:()=>manager?.stop()});
    manager=await new MusicManager({config:f.config,db:guardedCatalog(f.db,store),store}).init();
    return {manager,store,async close(){manager.stop();await manager.chain;await store.close();}};
  };
  return {...f,uploads,create,rpc,get saved(){return saved;},failSave(){failSave=true;}};
}
test('cloud queue, source and undo survive a new process without a local directory',async t=>{
  const f=durableFixture(),first=await f.create();t.after(()=>first.close());
  const id=await first.manager.enqueue('Minu lugu.wav',wav);await until(()=>first.manager.state.jobs[0].state==='processing');await until(()=>!first.manager.uploading);
  const job=first.manager.state.jobs[0];assert.deepEqual(f.uploads.get(id),wav);
  await first.manager.remove(f.oldId,'1');await first.close();
  const audio=f.db.tables.siirus_catalog_audio.find(a=>a.id===job.audioId);Object.assign(audio,{status:'ready',duration:123});
  const second=await f.create();t.after(()=>second.close());await second.manager.reconcile();
  assert.equal((await second.manager.status()).tracks[0].id,job.trackId);
  assert.equal(f.saved.state.jobs[0].state,'added');assert.equal(f.uploads.has(id),false);
  await second.manager.restore(f.oldId);assert.equal((await second.manager.status()).tracks.length,2);
});
test('overlapping servers cannot claim the same queue and a lost state write stops the worker',async t=>{
  const f=durableFixture(),first=await f.create();t.after(()=>first.close());
  await assert.rejects(f.create(),/käivitub/);
  f.failSave();await assert.rejects(first.manager.remove(f.oldId,'1'),/taastub/);
  assert.equal(first.manager.closed,true);assert.equal(f.db.tables.playlists[0].playlist.tracks.length,1);
  await assert.rejects(first.manager.db.update('playlists',{},{}),/taastub/);
});
test('a failed staged download leaves a retryable job and releases its controller',async t=>{
  const f=durableFixture();f.db.openStaged=async()=>{throw Error('Storage unavailable');};
  const instance=await f.create();t.after(()=>instance.close());
  await instance.manager.enqueue('Retry.wav',wav);await until(()=>instance.manager.state.jobs[0].state==='failed');
  assert.equal(instance.manager.controllers.size,0);
  assert.equal(f.saved.state.jobs[0].state,'failed');assert.equal(f.uploads.size,1);
});
test('ordering and playback settings validate the complete list and reject stale edits',async t=>{
  const f=durableFixture(),instance=await f.create();t.after(()=>instance.close());const {manager}=instance;
  const original=f.db.tables.playlists[0],track=structuredClone(f.db.tables.siirus_catalog_tracks[0]);track.id=randomUUID();
  f.db.tables.siirus_catalog_tracks.push(track);original.playlist.tracks.push(musicTrack(track,f.db.tables.siirus_catalog_audio[0]));
  for(const policy of f.db.tables.playback_device_music_policies)policy.track_ids.push(track.id);
  const ids=[track.id,f.oldId],options={shuffle:false,repeat:true};
  await manager.arrange(ids,options,'1');
  assert.deepEqual(original.playlist.tracks.map(t=>t.providerTrackId),ids);assert.deepEqual(original.playback_options,options);
  assert.ok(f.db.tables.playback_device_music_policies.every(p=>p.announcements_enabled));
  await assert.rejects(manager.arrange(ids,options,'1'),{status:409});
  await assert.rejects(manager.arrange([track.id,track.id],options,original.updated_at),{status:400});
  await assert.rejects(manager.arrange([randomUUID(),f.oldId],options,original.updated_at),{status:400});
});
test('interrupted playlist policy change is repaired from the durable journal',async t=>{
  const f=durableFixture(),first=await f.create();t.after(()=>first.close());
  await first.store.saveJournal({playlistId:f.config.playlistId});
  for(const policy of f.db.tables.playback_device_music_policies)policy.track_ids.push(randomUUID());
  await first.close();const second=await f.create();t.after(()=>second.close());
  assert.equal(f.saved.journal,null);
  assert.ok(f.db.tables.playback_device_music_policies.every(p=>p.track_ids.length===1));
});
test('production API verifies server-side admin role before reads, writes and audio',async t=>{
  const f=durableFixture(),instance=await f.create();t.after(()=>instance.close());
  const auth=adminMusicAuth({VITE_SUPABASE_URL:'https://auth.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'fixture'});
  const realFetch=globalThis.fetch;
  t.mock.method(globalThis,'fetch',(url,options)=>{
    if(String(url).startsWith('https://auth.invalid/')){
      const token=options.headers.Authorization;
      return Promise.resolve(token==='Bearer admin'?Response.json({id:'admin',app_metadata:{role:'admin'}}):token==='Bearer seller'?Response.json({id:'seller',app_metadata:{role:'seller'}}):Response.json({error:'expired'},{status:401}));
    }
    return realFetch(url,options);
  });
  const handle=productionMusicHandler({getManager:async()=>instance.manager,authorize:auth,origins:['https://poeruum.ee']});
  const server=http.createServer((req,res)=>{void handle(req,res,new URL(req.url,'http://localhost').pathname);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const base=`http://127.0.0.1:${server.address().port}/api/admin/music`;
  for(const route of ['/status',`/tracks/${f.oldId}/audio`]){
    assert.equal((await fetch(base+route)).status,401);
    assert.equal((await fetch(base+route,{headers:{Authorization:'Bearer seller'}})).status,403);
    assert.equal((await fetch(base+route,{headers:{Authorization:'Bearer expired'}})).status,401);
  }
  const headers={Authorization:'Bearer admin',Origin:'https://poeruum.ee'};
  assert.equal((await fetch(base+'/status',{headers:{...headers,Origin:'https://evil.invalid'}})).status,403);
  assert.equal((await fetch(base+'/status',{headers:{...headers,'Sec-Fetch-Site':'cross-site'}})).status,403);
  let response=await fetch(base+'/status',{headers});assert.equal(response.status,200);assert.equal((await response.json()).tracks.length,1);
  response=await fetch(base+`/tracks/${f.oldId}/audio`,{headers});assert.equal(response.status,200);assert.equal(await response.text(),'audio');
  response=await fetch(base+`/tracks/${f.oldId}`,{method:'DELETE',headers:{Authorization:'Bearer seller'},body:'{"revision":"1"}'});assert.equal(response.status,403);
  response=await fetch(base+'/playlist',{method:'PUT',headers,body:'null'});assert.equal(response.status,400);
  response=await fetch(base+`/tracks/${f.oldId}`,{method:'DELETE',headers,body:'{"revision":"old"}'});assert.equal(response.status,409);
  response=await fetch(base+`/tracks/${f.oldId}`,{method:'DELETE',headers,body:'{"revision":"1"}'});assert.equal(response.status,200);
  response=await fetch(base+`/tracks/${f.oldId}/restore`,{method:'POST',headers});assert.equal(response.status,200);
  response=await fetch(base+'/uploads',{method:'POST',headers:{...headers,'x-filename':'bad.wav'},body:'not audio'});assert.equal(response.status,415);
  assert.equal((await instance.manager.status()).tracks.length,1);
});
test('authorization service errors do not grant access',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:500}));
  await assert.rejects(adminMusicAuth({VITE_SUPABASE_URL:'https://auth.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'fixture'})({headers:{authorization:'Bearer token'}}),MusicError);
});
