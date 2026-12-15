import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,writeFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {serveStaticVideo} from '../shared/static-video.mjs';
import {facadeScreenBounds} from '../public/kaubamaja3d/atrium/facade-screen-layout.js';
import {facadeShot} from '../public/kaubamaja3d/atrium/mall-scenery.js';
import * as T from '../public/kaubamaja3d/vendor/three.module.min.js';

test('facade fills the upper glass height and fits narrow and wide cameras',()=>{
 const entrance={x:0,z:10.6},b=facadeScreenBounds(entrance);
 assert.ok(Math.abs((b.y-b.height/2)-5.565)<1e-6);assert.ok(Math.abs((b.y+b.height/2)-11.315)<1e-6);assert.ok(b.width<25);
 for(const aspect of [.46,.75,1,16/9,2.5]){
  const s=facadeShot({entrance},aspect),camera=new T.PerspectiveCamera(s.fov,aspect,.1,150);
  camera.position.set(s.x+s.offset[0],s.height+s.offset[1],s.z+s.offset[2]);camera.lookAt(s.x,s.height,s.z);camera.updateMatrixWorld();camera.zoom=1.025;camera.updateProjectionMatrix();
  for(const x of[-b.width/2,b.width/2])for(const y of[-b.height/2,b.height/2]){
   const p=new T.Vector3(x,b.y+y,b.z).project(camera);assert.ok(Math.abs(p.x)<.98&&Math.abs(p.y)<.98,`aspect=${aspect}`);
  }
 }
});

test('facade video supports cached, bounded byte-range delivery',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mall-video-')),file=join(dir,'film.mp4'),bytes=Buffer.from('0123456789');await writeFile(file,bytes);const info=await stat(file);
 const server=createServer((req,res)=>void serveStaticVideo(req,res,file,info));await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/film.mp4`;
 try{
  const full=await fetch(url);assert.equal(full.status,200);assert.equal(await full.text(),'0123456789');assert.match(full.headers.get('cache-control'),/immutable/);
  const partial=await fetch(url,{headers:{Range:'bytes=2-5'}});assert.equal(partial.status,206);assert.equal(partial.headers.get('content-range'),'bytes 2-5/10');assert.equal(await partial.text(),'2345');
  const suffix=await fetch(url,{headers:{Range:'bytes=-3'}});assert.equal(await suffix.text(),'789');
  const invalid=await fetch(url,{headers:{Range:'bytes=11-'}});assert.equal(invalid.status,416);
  const changed=await fetch(url,{headers:{Range:'bytes=2-5','If-Range':'"outdated"'}});assert.equal(changed.status,200);await changed.arrayBuffer();
  const head=await fetch(url,{method:'HEAD'});assert.equal(head.headers.get('content-length'),'10');assert.equal((await head.arrayBuffer()).byteLength,0);
  const cached=await fetch(url,{headers:{'If-None-Match':full.headers.get('etag')}});assert.equal(cached.status,304);
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
