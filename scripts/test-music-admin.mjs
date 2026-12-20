import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {MusicManager} from '../tools/music-admin/manager.mjs';
import {audioExtension,connectCatalog} from '../tools/music-admin/catalog.mjs';
import {musicHandler} from '../tools/music-admin/http.mjs';

const wav=Buffer.from('RIFF1234WAVEdata-music');
import {fixture} from './helpers/music-db.mjs';

async function setup(t){const f=fixture(),directory=await mkdtemp(join(tmpdir(),'poeruum-music-test-'));const manager=await new MusicManager({...f,directory}).init();
  t.after(async()=>{manager.stop();await manager.chain;await rm(directory,{recursive:true,force:true});});return {...f,manager,directory};}
async function until(predicate){for(let i=0;i<100;i++){if(await predicate())return;await delay(10);}throw Error('Condition timed out');}
function ready(db,id){const audio=db.tables.siirus_catalog_audio.find(a=>a.id===id);Object.assign(audio,{status:'ready',duration:123,prepared_path:`prepared/${id}/${'b'.repeat(64)}.m4a`});}

test('uploads privately, waits for prepared audio, then adds a track without changing notices or playback',async t=>{
  const {manager,db,config}=await setup(t),original=structuredClone(db.tables.playlists[0]);
  const id=await manager.enqueue('Minu laul.wav',wav);await until(()=>manager.state.jobs[0].state==='processing');
  assert.equal((await manager.status()).tracks.length,1);
  const job=manager.state.jobs.find(j=>j.id===id);assert.deepEqual(db.tables.siirus_catalog_tracks.find(t=>t.id===job.trackId).restricted_device_ids,config.deviceIds);
  ready(db,job.audioId);await manager.reconcile();
  const status=await manager.status();assert.equal(status.tracks.length,2);assert.equal(job.state,'added');
  assert.deepEqual(db.tables.playlists[0].playback_options,original.playback_options);assert.deepEqual(db.tables.playlists[0].station,original.station);
  assert.ok(db.tables.playback_device_music_policies.every(p=>p.announcements_enabled&&p.track_ids.includes(job.trackId)));
  await assert.rejects(readFile(join(manager.directory,'uploads',job.id)),{code:'ENOENT'});
});
test('remove, empty playlist and undo preserve the exact allowed set on both players',async t=>{
  const {manager,db,oldId}=await setup(t);await manager.remove(oldId,'1');let status=await manager.status();
  assert.equal(status.tracks.length,0);assert.equal(status.removed.length,1);assert.ok(db.tables.playback_device_music_policies.every(p=>p.track_ids.length===0&&p.announcements_enabled));
  await manager.restore(oldId);status=await manager.status();assert.equal(status.tracks[0].id,oldId);assert.equal(status.removed.length,0);
  await assert.rejects(manager.remove(oldId,'1'),{status:409});assert.equal((await manager.status()).tracks.length,1);
});
test('failed uploads retain the local file and retry without creating another track',async t=>{
  const {manager,db}=await setup(t);db.failUpload=true;const id=await manager.enqueue('Lugu.wav',wav);
  await until(()=>manager.state.jobs[0].state==='failed');await until(()=>!manager.uploading);
  assert.equal(db.tables.siirus_catalog_tracks.length,2);assert.equal((await readFile(join(manager.directory,'uploads',id))).length,wav.length);
  db.failUpload=false;await manager.retry(id);await until(()=>manager.state.jobs[0].state==='processing');assert.equal(db.tables.siirus_catalog_tracks.length,2);
});
test('a cancelled processing job never enters the playlist',async t=>{
  const {manager,db}=await setup(t);const id=await manager.enqueue('Lugu.wav',wav);await until(()=>manager.state.jobs[0].state==='processing');
  await manager.cancel(id);ready(db,manager.state.jobs[0].audioId);await manager.reconcile();assert.equal((await manager.status()).tracks.length,1);
  assert.equal(db.tables.siirus_catalog_tracks[1].status,'draft');
});
test('server restart resumes pending processing and duplicate uploads reuse the existing recording',async t=>{
  const {manager,db,config,directory}=await setup(t);await manager.enqueue('Lugu.wav',wav);await until(()=>manager.state.jobs[0].state==='processing');await until(()=>!manager.uploading);
  manager.stop();ready(db,manager.state.jobs[0].audioId);
  const restored=await new MusicManager({config,db,directory}).init();t.after(()=>restored.stop());await restored.reconcile();
  assert.equal((await restored.status()).tracks.length,2);
  await restored.enqueue('Sama lugu.wav',wav);await until(()=>restored.state.jobs[1].state==='processing');await restored.reconcile();
  assert.equal(db.tables.siirus_catalog_tracks.length,2);assert.equal((await restored.status()).tracks.length,2);
});
test('interrupted policy widening is repaired against the saved playlist',async t=>{
  const {manager,db,config,directory,oldId}=await setup(t);const extra=randomUUID();
  for(const policy of db.tables.playback_device_music_policies)policy.track_ids.push(extra);
  await writeFile(join(directory,'pending-change.json'),JSON.stringify({playlistId:config.playlistId}));await manager.repair();
  assert.ok(db.tables.playback_device_music_policies.every(p=>p.track_ids.length===1&&p.track_ids[0]===oldId));
});
test('disguised files and traversal filenames are rejected before creating recordings',async t=>{
  const {manager,db}=await setup(t);
  await assert.rejects(manager.enqueue('../secret.wav',wav),{status:400});
  await assert.rejects(manager.enqueue('playlist.mp3',Buffer.from('#EXTM3U\n/etc/passwd')),{status:415});
  assert.equal(audioExtension('real.WAV',wav),'wav');assert.equal(db.tables.siirus_catalog_tracks.length,1);
});
test('storage duplicates returned as HTTP 400 retain their conflict status for upload recovery',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'poeruum-storage-test-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const credentialsFile=join(directory,'test.env');await writeFile(credentialsFile,'NEXT_PUBLIC_SUPABASE_URL=https://test-project.supabase.co\nSUPABASE_SERVICE_ROLE_KEY=local-fixture-key\n');
  t.mock.method(globalThis,'fetch',async()=>Response.json({statusCode:'409',error:'Duplicate'},{status:400}));
  const db=await connectCatalog({credentialsFile,project:'test-project'});
  await assert.rejects(db.upload('originals/fixture/file.wav',wav,new AbortController().signal),{status:409});
});
test('local HTTP mutations require a same-origin session and CSRF token; hostile hosts are rejected',async t=>{
  const {manager,oldId}=await setup(t),handle=musicHandler(manager);
  const server=http.createServer(async(req,res)=>{if(!await handle(req,res,new URL(req.url,'http://localhost').pathname))res.writeHead(404).end();});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const base=`http://127.0.0.1:${server.address().port}`,path='/api/music-admin';
  let response=await fetch(base+path+'/status');assert.equal(response.status,401);
  response=await fetch(base+path+'/radio');assert.equal(response.status,401);
  response=await fetch(base+path+'/session',{headers:{Origin:'https://evil.invalid'}});assert.equal(response.status,403);
  const hostileStatus=await new Promise((resolve,reject)=>{const req=http.request(base+path+'/session',{headers:{Host:'evil.invalid'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});assert.equal(hostileStatus,403);
  const mallStatus=await new Promise((resolve,reject)=>{const req=http.request(base+path+'/session',{headers:{Host:`kaubamaja.localhost:${server.address().port}`,Origin:`http://kaubamaja.localhost:${server.address().port}`}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});assert.equal(mallStatus,200);
  response=await fetch(base+path+'/session',{headers:{'Sec-Fetch-Site':'cross-site'}});assert.equal(response.status,403);await response.body.cancel();
  response=await fetch(base+path+'/session');const cookie=response.headers.get('set-cookie').split(';')[0],{token}=await response.json();
  response=await fetch(base+path+'/status',{headers:{Cookie:cookie}});assert.equal(response.status,200);assert.equal((await response.json()).tracks.length,1);
  response=await fetch(base+path+'/radio',{headers:{Cookie:cookie}});assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{revision:'1',tracks:[{id:oldId,duration:180}],options:{shuffle:true,repeat:true,crossfadeSeconds:5}});
  response=await fetch(`${base}${path}/tracks/${oldId}`,{method:'DELETE',headers:{Cookie:cookie},body:JSON.stringify({revision:'1'})});assert.equal(response.status,403);
  response=await fetch(`${base}${path}/tracks/${oldId}`,{method:'DELETE',headers:{Cookie:cookie,'x-poeruum-music':token,Origin:base},body:JSON.stringify({revision:'1'})});assert.equal(response.status,200);
  assert.equal((await manager.status()).tracks.length,0);
});
