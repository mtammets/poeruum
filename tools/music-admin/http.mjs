import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {once} from 'node:events';
import {MAX_BYTES,MusicError,connectCatalog} from './catalog.mjs';
import {MusicManager} from './manager.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const equal=(a,b)=>{const x=Buffer.from(a??''),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
export async function streamAudio(req,res,manager,id){
  const controller=new AbortController();let response,reader;
  const disconnect=()=>{if(!res.writableFinished)controller.abort();};
  const cancel=()=>{void reader?.cancel().catch(()=>{});};
  res.once('close',disconnect);
  try{
    response=await manager.audio(id,req.method,req.headers.range,controller.signal);
    if(controller.signal.aborted||res.destroyed)return;
    const headers={'Content-Type':'audio/mp4','Cache-Control':'private, no-store'};
    for(const name of ['content-length','content-range','accept-ranges'])if(response.headers.has(name))headers[name]=response.headers.get(name);
    res.writeHead(response.status,headers);
    if(req.method!=='HEAD'&&response.body){
      // Keep errors on the web reader's promise. On Node 24, adapting a late
      // fetch body to a Node Readable after disconnect can emit an unhandled error.
      reader=response.body.getReader();controller.signal.addEventListener('abort',cancel,{once:true});
      while(!controller.signal.aborted){
        const {done,value}=await reader.read();if(done)break;
        if(!res.write(value))await once(res,'drain',{signal:controller.signal});
      }
    }
    if(!res.destroyed)res.end();
  }finally{
    controller.signal.removeEventListener('abort',cancel);
    if(reader){await reader.cancel().catch(()=>{});reader.releaseLock();}
    else await response?.body?.cancel().catch(()=>{});
    res.removeListener('close',disconnect);
  }
}
export async function boundedBody(req,max=MAX_BYTES){
  if(Number(req.headers['content-length'])>max)throw new MusicError('Helifail võib olla kuni 64 MiB.',413);
  const chunks=[];let size=0;
  for await(const part of req){size+=part.length;if(size>max)throw new MusicError('Fail on liiga suur.',413);chunks.push(part);}
  return Buffer.concat(chunks,size);
}
export function musicHandler(manager,{assets=new URL('./ui/',import.meta.url),error='Muusika haldus pole seadistatud.'}={}){
  const token=randomBytes(32).toString('hex');
  const json=(res,value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  return async(req,res,pathname)=>{
    if(pathname!=='/muusika'&&!pathname.startsWith('/muusika/')&&!pathname.startsWith('/api/music-admin/'))return false;
    res.setHeader('Cache-Control','no-store');
    const port=req.socket.localPort,host=req.headers.host;
    const origin=`http://${host}`;
    if(![`127.0.0.1:${port}`,`localhost:${port}`,`kaubamaja.localhost:${port}`].includes(host)
      ||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      ||req.headers.origin&&req.headers.origin!==origin
      ||req.headers['sec-fetch-site']==='cross-site'){json(res,{error:'See vaade on avatud ainult kohalikus eelvaates.'},403);return true;}
    try{
      if(pathname==='/muusika'||pathname.startsWith('/muusika/')){
        if(!['GET','HEAD'].includes(req.method))throw new MusicError('Meetod pole lubatud.',405);
        const files={'/muusika':['index.html','text/html; charset=utf-8'],'/muusika/':['index.html','text/html; charset=utf-8'],
          '/muusika/app.js':['app.js','text/javascript; charset=utf-8'],'/muusika/style.css':['style.css','text/css; charset=utf-8']};
        const file=files[pathname];if(!file)throw new MusicError('Lehte ei leitud.',404);
        const content=await readFile(new URL(file[0],assets));res.writeHead(200,{'Content-Type':file[1]});res.end(req.method==='HEAD'?undefined:content);return true;
      }
      if(!manager)throw new MusicError(error);
      if(pathname==='/api/music-admin/session'&&req.method==='GET'){
        res.setHeader('Set-Cookie',`poeruum_music=${token}; HttpOnly; SameSite=Strict; Path=/api/music-admin/`);
        json(res,{token});return true;
      }
      const cookie=(req.headers.cookie??'').split(';').map(v=>v.trim()).find(v=>v.startsWith('poeruum_music='))?.slice(14);
      if(!equal(cookie,token))throw new MusicError('Ava muusikaleht uuesti.',401);
      if(!['GET','HEAD'].includes(req.method)&&!equal(req.headers['x-poeruum-music'],token))throw new MusicError('Päringu kinnitus puudub.',403);
      if(pathname==='/api/music-admin/status'&&req.method==='GET'){
        const status=await manager.status();json(res,{...status,connectionError:manager.lastError??null});return true;
      }
      if(pathname==='/api/music-admin/radio'&&req.method==='GET'){
        json(res,await manager.radio());return true;
      }
      if(pathname==='/api/music-admin/uploads'&&req.method==='POST'){
        let name;try{name=decodeURIComponent(req.headers['x-filename']??'');}catch{throw new MusicError('Failinimi ei sobi.',400);}
        const id=await manager.enqueue(name,await boundedBody(req));json(res,{id},202);return true;
      }
      const match=/^\/api\/music-admin\/(tracks|uploads)\/([^/]+)(?:\/(audio|restore|retry))?$/.exec(pathname);
      if(!match||!uuid.test(match[2]))throw new MusicError('Toimingut ei leitud.',404);
      const [,kind,id,action]=match;
      if(kind==='tracks'&&action==='audio'&&['GET','HEAD'].includes(req.method)){
        await streamAudio(req,res,manager,id);
        return true;
      }
      if(kind==='tracks'&&req.method==='DELETE'&&!action){
        let body;try{body=JSON.parse((await boundedBody(req,2048)).toString());}catch{throw new MusicError('Vigane playlisti muudatus.',400);}
        if(typeof body.revision!=='string')throw new MusicError('Playlista versioon puudub.',400);
        await manager.remove(id,body.revision);
      }else if(kind==='tracks'&&req.method==='POST'&&action==='restore')await manager.restore(id);
      else if(kind==='uploads'&&req.method==='DELETE'&&!action)await manager.cancel(id);
      else if(kind==='uploads'&&req.method==='POST'&&action==='retry')await manager.retry(id);
      else throw new MusicError('Meetod pole lubatud.',405);
      json(res,{ok:true});
    }catch(caught){
      if(!res.headersSent)json(res,{error:caught instanceof MusicError?caught.message:'Muusikateenusega ühendamine ebaõnnestus. Proovi uuesti.'},caught instanceof MusicError?caught.status:503);
      else res.destroy();
    }
    return true;
  };
}
export async function createMusicAdmin(directory){
  let config;
  try{
    config=JSON.parse(await readFile(join(directory,'config.json'),'utf8'));
  }catch{return {handle:musicHandler(null),available:false,stop(){}};}
  let manager,handler=musicHandler(null,{error:'Ühendan muusikateenusega. Proovin automaatselt uuesti.'}),timer,stopped=false;
  const initialize=async()=>{
    try{
      const connected=await new MusicManager({config,db:await connectCatalog(config),directory}).init();
      if(stopped)return;
      manager=connected;manager.start();handler=musicHandler(manager);
    }catch{if(!stopped){timer=setTimeout(()=>void initialize(),15000);timer.unref();}}
  };
  void initialize();
  return {handle:(...args)=>handler(...args),available:true,stop(){stopped=true;clearTimeout(timer);manager?.stop();}};
}
