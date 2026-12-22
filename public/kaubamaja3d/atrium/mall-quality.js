// Website policy. The Pi keeps its separately reviewed renderer and limits.
const MiB=1024*1024,storageKey='poeruum:mall-quality:v1';
const profiles={
  desktop:{pixels:[800000,1150000,1600000,2200000,3000000],cacheBytes:192*MiB,posterWidth:1024,artworkScale:1},
  tablet:{pixels:[450000,600000,800000,1050000,1300000],cacheBytes:48*MiB,posterWidth:512,artworkScale:.25},
  phone:{pixels:[300000,400000,525000,650000,800000],cacheBytes:32*MiB,posterWidth:512,artworkScale:.25},
};

export function drawingSize(width,height,dpr,pixels,maxSize=8192){
  if(!(width>0&&height>0))return null;
  const ratio=Math.min(Math.max(1,dpr||1),Math.sqrt(pixels/(width*height)),maxSize/width,maxSize/height);
  return{width:Math.max(1,Math.floor(width*ratio)),height:Math.max(1,Math.floor(height*ratio)),ratio};
}

export function backgroundSize(size,shot,pixels,cacheBytes,maxSize=8192){
  const zoom=Math.max(1,shot.motion?.zoom||1,shot.motion?.startZoom||1);
  // Two anchors each for the current and next camera, plus a retained frame
  // and lookahead. A small budget must still fit a complete camera transition.
  const limit=Math.min(pixels*1.35,cacheBytes/48);
  const ratio=Math.min(zoom,Math.sqrt(limit/(size.width*size.height)),maxSize/size.width,maxSize/size.height);
  return{width:Math.max(1,Math.floor(size.width*ratio)),height:Math.max(1,Math.floor(size.height*ratio))};
}

export function createQualityPolicy({touch=false,shortEdge=800,memory=0,recovery=null,now=()=>performance.now(),save=()=>{}}={}){
  const kind=touch?(shortEdge<600?'phone':'tablet'):'desktop',profile=profiles[kind];
  const lowMemory=memory>0&&memory<=2;
  let ceiling=lowMemory?2:4;
  if(recovery&&Number.isInteger(recovery.ceiling))ceiling=Math.min(ceiling,Math.max(0,recovery.ceiling));
  let level=ceiling,revision=0,lastChange=now(),warmUntil=now()+5000,bad=0,good=0,samples=[],sum=0;
  // Safari does not expose deviceMemory. Unknown touch devices must have the
  // same bounded startup as other phones, before FPS feedback can run.
  const compact=touch||lowMemory||!!recovery;
  const antialias=!compact;
  const snapshot=()=>({kind,level,ceiling,revision,pixels:profile.pixels[level],
    cacheBytes:lowMemory||recovery?24*MiB:profile.cacheBytes,antialias,
    posterWidth:compact?512:profile.posterWidth,artworkScale:compact?.25:profile.artworkScale,
    shadowSize:compact?1024:2048,floorSize:compact?512:1024,proxyLimit:compact?2:4,
    photoWidth:compact?384:640,photoBuffer:compact?8:32});
  function reset(){samples=[];sum=0;bad=good=0;warmUntil=now()+4000;}
  return{
    get current(){return snapshot();},reset,
    observe(elapsed){
      if(now()<warmUntil||!Number.isFinite(elapsed)||elapsed<=0)return false;
      if(elapsed>1000){reset();return false;}
      samples.push(elapsed);sum+=elapsed;
      // Bound the observation in wall time even on struggling devices. Ninety
      // samples took 18 seconds at 5 fps, twice before the first reduction.
      if(samples.length<24||sum<4000)return false;
      const sorted=[...samples].sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length*.5)],p95=sorted[Math.floor(sorted.length*.95)];
      const slow=samples.filter(t=>t>45).length/samples.length;
      const struggling=median>40||slow>.22&&p95>45;
      bad=struggling?bad+1:0;good=!struggling&&p95<40&&slow<.03?good+1:0;
      samples=[];sum=0;
      const down=bad>=2&&level>0&&now()-lastChange>=10000;
      const up=good>=10&&level<ceiling&&now()-lastChange>=60000;
      if(!down&&!up)return false;
      level+=down?-1:1;revision++;lastChange=now();reset();return true;
    },
    failure(){
      level=Math.max(0,level-1);ceiling=level;revision++;lastChange=now();reset();
      save({ceiling,withoutAntialias:true});return snapshot();
    },
  };
}

export function createWebQuality(){
  let recovery=null,display=window.screen;
  // Use the host page's screen, not the embedded canvas size. WebKit can
  // report a different screen for a subframe, especially in device previews.
  try{display=window.top.screen;}catch{/* A standalone/cross-origin embed uses its own screen. */}
  try{const saved=JSON.parse(sessionStorage.getItem(storageKey));if(saved?.expires>Date.now())recovery=saved;}catch{/* Storage is optional. */}
  if(new URLSearchParams(location.search).get('recovery')==='1')recovery={ceiling:0,withoutAntialias:true};
  return createQualityPolicy({touch:matchMedia('(pointer:coarse)').matches,
    shortEdge:Math.min(display.width||innerWidth,display.height||innerHeight),memory:navigator.deviceMemory||0,recovery,
    save:value=>{try{sessionStorage.setItem(storageKey,JSON.stringify({...value,expires:Date.now()+30*60*1000}));}catch{/* Storage is optional. */}},
  });
}
