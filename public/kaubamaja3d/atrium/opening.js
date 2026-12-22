// This small module also runs directly from the server HTML, before React.
// Keeping the same media element during adoption preserves its decoder/clock.
export function getMallOpening(element){
  if(element.__mallOpening)return element.__mallOpening;
  const video=element.querySelector('video'),motion=element.querySelector('.directory-mall__opening-motion');
  const narrow=matchMedia('(max-width: 640px)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let recovery=false;
  try{const saved=sessionStorage.getItem('poeruum:mall-active:v1'),age=Date.now()-Number(saved);recovery=saved!==null&&age>=0&&age<120000;}catch{/* Storage is optional. */}
  let permitted=!reduced.matches&&!navigator.connection?.saveData&&!recovery;
  let requested=permitted,near=true,released=false,disposed=false,starting=false,userPaused=false;
  const animation=motion.animate([{transform:'scale(1.006)'},{transform:'scale(1.045)'}],{duration:30000,fill:'both'});animation.pause();animation.currentTime=0;
  let button=element.closest('#poeruum-directory-opening')?.querySelector('.directory-mall__opening-toggle');
  const syncButton=()=>{
    if(!button)return;
    button.hidden=false;button.dataset.userPaused=String(userPaused);button.setAttribute('aria-label',requested?'Peata kaubamaja vaade':'Käivita kaubamaja vaade');button.setAttribute('aria-pressed',String(!requested));button.firstElementChild.textContent=requested?'Ⅱ':'▶';
  };
  const wanted=()=>permitted&&requested&&near&&!document.hidden&&!released&&!disposed;
  function showVideo(){if(wanted()&&video.readyState>=2)element.dataset.video='ready';}
  function sync(){
    syncButton();
    if(!wanted()){animation.pause();video.pause();return;}
    if(Number(animation.currentTime||0)<30000)animation.play();
    const source=narrow.matches?element.dataset.openingMobile:element.dataset.openingDesktop;
    if(video.getAttribute('src')!==source){delete element.dataset.video;video.src=source;video.muted=true;video.load();}
    if(starting||!video.paused){showVideo();return;}
    starting=true;
    video.play().then(()=>{starting=false;if(!wanted())video.pause();else showVideo();}).catch(()=>{starting=false;delete element.dataset.video;});
  }
  function toggle(){userPaused=requested;permitted=true;requested=!requested;if(button)button.dataset.userStarted='true';sync();}
  function preference(){if(reduced.matches){requested=false;permitted=false;}sync();}
  const observer=new IntersectionObserver(([entry])=>{near=entry.isIntersecting;sync();});observer.observe(element);
  video.addEventListener('playing',showVideo);video.addEventListener('loadeddata',showVideo);
  document.addEventListener('visibilitychange',sync);narrow.addEventListener('change',sync);reduced.addEventListener('change',preference);button?.addEventListener('click',toggle);
  const controller={
    get paused(){return userPaused;},
    adopt(){button?.removeEventListener('click',toggle);button=null;},
    snapshot(){return{age:Math.max(0,Math.min(30,Number(animation.currentTime||0)/1000)),posterAspect:Number(narrow.matches?element.dataset.mobileAspect:element.dataset.desktopAspect),sentAt:performance.timeOrigin+performance.now()};},
    setPlaying(value,userInitiated=false){if(userInitiated){permitted=true;userPaused=!value;}requested=value;if(value)released=false;sync();},
    release(){released=true;animation.pause();video.pause();video.removeAttribute('src');video.load();delete element.dataset.video;},
    dispose(){if(disposed)return;controller.release();disposed=true;animation.cancel();observer.disconnect();video.removeEventListener('playing',showVideo);video.removeEventListener('loadeddata',showVideo);document.removeEventListener('visibilitychange',sync);narrow.removeEventListener('change',sync);reduced.removeEventListener('change',preference);button?.removeEventListener('click',toggle);delete element.__mallOpening;},
  };
  element.__mallOpening=controller;sync();return controller;
}

function initialize(){
  const bootstrap=document.querySelector('#poeruum-directory-opening .directory-mall__opening');
  const button=document.querySelector('#poeruum-directory-opening .directory-mall__opening-toggle');
  // Streamed HTML may deliver the media and its adjacent control in separate
  // chunks. Bind only after both exist, without waiting for the whole document.
  if(!bootstrap?.querySelector('video')||!button?.firstElementChild)return false;
  getMallOpening(bootstrap);return true;
}
if(typeof document!=='undefined'){
  if(!initialize()&&document.readyState==='loading'){
    // The early classic entry runs before the parser reaches the body.
    // Initialize as soon as the markup arrives, independently of app modules.
    const observer=new MutationObserver(()=>{if(initialize())observer.disconnect();});
    observer.observe(document,{subtree:true,childList:true});
    document.addEventListener('DOMContentLoaded',()=>{initialize();observer.disconnect();},{once:true});
  }
}
