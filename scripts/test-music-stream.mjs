import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {musicHandler} from '../tools/music-admin/http.mjs';

const id='10000000-0000-4000-8000-000000000001';
async function listen(t,handler){
  const server=http.createServer(handler);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  return `http://127.0.0.1:${server.address().port}`;
}
async function preview(t,audio){
  const handle=musicHandler({audio,radio:async()=>({tracks:[]})});
  const base=await listen(t,(req,res)=>{void handle(req,res,new URL(req.url,'http://localhost').pathname);});
  const session=await fetch(base+'/api/music-admin/session');
  const cookie=session.headers.get('set-cookie').split(';')[0];await session.body.cancel();
  return {base,cookie,url:base+`/api/music-admin/tracks/${id}/audio`};
}
async function healthy(base,cookie){
  const response=await fetch(base+'/api/music-admin/radio',{headers:{cookie}});
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{tracks:[]});
}

test('leaving before audio headers cannot crash the server when the upstream times out later',async t=>{
  let started;const began=new Promise(resolve=>{started=resolve;});
  const upstream=await listen(t,async(req,res)=>{
    started();await delay(100);res.writeHead(200,{'Content-Type':'audio/mp4'});res.write(Buffer.alloc(1024));
  });
  // Deliberately ignore downstream cancellation to cover a late response as well.
  // The old Readable.fromWeb/pipeline path crashes Node 24 after the client leaves.
  const {base,cookie,url}=await preview(t,()=>fetch(upstream,{signal:AbortSignal.timeout(300)}));
  const controller=new AbortController();
  const loading=fetch(url,{headers:{cookie},signal:controller.signal}).catch(()=>{});
  await began;controller.abort();await loading;await delay(500);
  await healthy(base,cookie);
});

test('an upstream body timeout closes only its request and subsequent audio still works',async t=>{
  let slow=true;
  const upstream=await listen(t,(req,res)=>{
    res.writeHead(200,{'Content-Type':'audio/mp4','Content-Length':4});res.write('ab');
    if(!slow)res.end('cd');
  });
  const {base,cookie,url}=await preview(t,()=>fetch(upstream,{signal:AbortSignal.timeout(200)}));
  const response=await fetch(url,{headers:{cookie}});
  await assert.rejects(response.arrayBuffer());await healthy(base,cookie);
  slow=false;const recovered=await fetch(url,{headers:{cookie}});
  assert.equal(await recovered.text(),'abcd');
});

test('leaving while audio streams cancels the upstream and keeps the manager available',async t=>{
  let upstreamSignal;
  const upstream=await listen(t,(req,res)=>{
    res.writeHead(200,{'Content-Type':'audio/mp4'});res.write(Buffer.alloc(65536));
  });
  const {base,cookie,url}=await preview(t,(_id,_method,_range,signal)=>{
    upstreamSignal=signal;
    return fetch(upstream,{signal:AbortSignal.any([signal,AbortSignal.timeout(1000)].filter(Boolean))});
  });
  const controller=new AbortController(),response=await fetch(url,{headers:{cookie},signal:controller.signal});
  const reader=response.body.getReader();await reader.read();controller.abort();
  await reader.cancel().catch(()=>{});await delay(100);
  assert.ok(upstreamSignal?.aborted,'The closed browser request must cancel its upstream fetch');
  await healthy(base,cookie);
});

test('byte ranges retain their headers and HEAD cancels an unused upstream body',async t=>{
  let headCancelled=false;
  const {cookie,url}=await preview(t,(_id,method,range)=>{
    assert.equal(range,'bytes=0-1');
    const body=method==='HEAD'?new ReadableStream({cancel(){headCancelled=true;}}):Buffer.from('ab');
    return new Response(body,{status:206,headers:{'Content-Type':'audio/mp4','Content-Length':'2','Content-Range':'bytes 0-1/4','Accept-Ranges':'bytes'}});
  });
  for(const method of ['GET','HEAD']){
    const response=await fetch(url,{method,headers:{cookie,Range:'bytes=0-1'}});
    assert.equal(response.status,206);assert.equal(response.headers.get('content-range'),'bytes 0-1/4');
    assert.equal((await response.arrayBuffer()).byteLength,method==='HEAD'?0:2);
  }
  assert.equal(headCancelled,true);
});
