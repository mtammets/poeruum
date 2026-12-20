import {connectCatalog,MusicError} from './catalog.mjs';
import {MusicManager} from './manager.mjs';
import {cloudMusicStore,guardedCatalog,musicStateClient} from './cloud-store.mjs';
import {boundedBody,streamAudio} from './http.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const base='/api/admin/music';
const json=(res,value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};

export function adminMusicAuth(env){
  const url=env.VITE_SUPABASE_URL?.replace(/\/$/,''),key=env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return async req=>{
    const token=req.headers.authorization;
    if(typeof token!=='string'||!/^Bearer [^\s]+$/.test(token))throw new MusicError('Logi administraatorina sisse.',401);
    if(!url||!key)throw new MusicError('Muusikahaldus pole seadistatud.');
    const response=await fetch(`${url}/auth/v1/user`,{headers:{apikey:key,Authorization:token},redirect:'error',signal:AbortSignal.timeout(8000)});
    if(response.status===401||response.status===403)throw new MusicError('Seanss aegus. Logi uuesti sisse.',401);
    if(!response.ok)throw new MusicError('Sisselogimist ei saanud kontrollida. Proovi uuesti.');
    const user=await response.json();
    if(!user.id||user.app_metadata?.role!=='admin')throw new MusicError('Administraatori õigus puudub.',403);
    return user.id;
  };
}

export function productionMusicHandler({getManager,authorize,origins=['https://poeruum.ee']}){
  let uploads=0;
  return async(req,res,pathname)=>{
    if(pathname!==base&&!pathname.startsWith(base+'/'))return false;
    try{
      if(req.headers['sec-fetch-site']==='cross-site'||req.headers.origin&&!origins.includes(req.headers.origin))throw new MusicError('Päringu päritolu pole lubatud.',403);
      await authorize(req);
      const manager=await getManager(),route=pathname.slice(base.length);
      if(route==='/status'&&req.method==='GET'){json(res,{...await manager.status(),connectionError:manager.lastError??null});return true;}
      if(route==='/playlist'&&req.method==='PUT'){
        const body=await readJson(req);
        await manager.arrange(body.trackIds,body.options,body.revision);
      }else if(route==='/uploads'&&req.method==='POST'){
        if(uploads>=2)throw new MusicError('Üleslaadimine käib. Proovi hetke pärast uuesti.',429);
        let name;try{name=decodeURIComponent(req.headers['x-filename']??'');}catch{throw new MusicError('Failinimi ei sobi.',400);}
        uploads++;
        try{const id=await manager.enqueue(name,await boundedBody(req));json(res,{id},202);}finally{uploads--;}
        return true;
      }else{
        const match=/^\/(tracks|uploads)\/([^/]+)(?:\/(audio|restore|retry))?$/.exec(route);
        if(!match||!uuid.test(match[2]))throw new MusicError('Toimingut ei leitud.',404);
        const [,kind,id,action]=match;
        if(kind==='tracks'&&action==='audio'&&['GET','HEAD'].includes(req.method)){await streamAudio(req,res,manager,id);return true;}
        if(kind==='tracks'&&!action&&req.method==='DELETE'){
          const body=await readJson(req);
          if(typeof body.revision!=='string')throw new MusicError('Playlisti versioon puudub.',400);
          await manager.remove(id,body.revision);
        }else if(kind==='tracks'&&action==='restore'&&req.method==='POST')await manager.restore(id);
        else if(kind==='uploads'&&action==='retry'&&req.method==='POST')await manager.retry(id);
        else if(kind==='uploads'&&!action&&req.method==='DELETE')await manager.cancel(id);
        else throw new MusicError('Meetod pole lubatud.',405);
      }
      json(res,{ok:true});
    }catch(error){
      if(!res.headersSent)json(res,{error:error instanceof MusicError?error.message:'Muusikateenusega ühendamine ebaõnnestus. Proovi uuesti.'},error instanceof MusicError?error.status:503);
      else res.destroy();
    }
    return true;
  };
}
async function readJson(req){try{const body=JSON.parse((await boundedBody(req,65536)).toString());if(!body||typeof body!=='object'||Array.isArray(body))throw Error('body');return body;}catch(error){if(error instanceof MusicError)throw error;throw new MusicError('Vigane päring.',400);}}

export function configuredMusicAdmin(env,{development=false}={}){
  let manager,store,timer,pending,closed=false;
  const configured=!!(env.MUSIC_ADMIN_CONFIG&&env.MUSIC_CATALOG_SERVICE_KEY&&env.MUSIC_ADMIN_STATE_KEY);
  async function connect(){
    if(closed||manager||!configured)return;
    if(pending)return pending;
    pending=(async()=>{
      try{
        const config=JSON.parse(env.MUSIC_ADMIN_CONFIG);
        if(!uuid.test(config.playlistId)||!uuid.test(config.actorId)||!uuid.test(config.venueId)||!Array.isArray(config.deviceIds)||!config.deviceIds.length||!config.deviceIds.every(id=>uuid.test(id)))throw Error('Invalid music configuration');
        const catalog=await connectCatalog(config,{NEXT_PUBLIC_SUPABASE_URL:`https://${config.project}.supabase.co`,SUPABASE_SERVICE_ROLE_KEY:env.MUSIC_CATALOG_SERVICE_KEY});
        store=cloudMusicStore({playlistId:config.playlistId,catalog,rpc:musicStateClient(env.VITE_SUPABASE_URL,env.MUSIC_ADMIN_STATE_KEY),onLost(){manager?.stop();manager=null;}});
        const next=await new MusicManager({config,db:guardedCatalog(catalog,store),store}).init();
        if(closed){next.stop();await store.close();return;}
        manager=next;manager.start();
      }catch{manager?.stop();manager=null;await store?.close();}
    })();
    try{await pending;}finally{pending=null;}
  }
  if(configured){void connect();timer=setInterval(()=>{void connect();},5000);timer.unref();}
  const origins=['https://poeruum.ee'];
  if(development)origins.push('http://kaubamaja.localhost:5177','http://127.0.0.1:5177','http://localhost:5177');
  const handle=productionMusicHandler({origins,authorize:adminMusicAuth(env),getManager:async()=>{
    if(!configured)throw new MusicError('Muusikahaldus pole serveris veel seadistatud.');
    if(!manager){await connect();if(!manager)throw new MusicError('Muusikateenuse ühendus taastub. Proovin automaatselt uuesti.');}
    return manager;
  }});
  return {handle,async close(){closed=true;clearInterval(timer);manager?.stop();await pending;await manager?.chain;await store?.close();}};
}
