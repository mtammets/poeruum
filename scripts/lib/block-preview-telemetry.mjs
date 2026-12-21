/* global window, location */
// Keep visual checks and pagehide requests out of real visitor notifications.
export async function blockPreviewTelemetry(context,{routing=true}={}){
  const paths=new Set(['/functions/v1/directory-analytics','/functions/v1/mall-presence']);
  if(routing)await context.route(url=>paths.has(url.pathname.replace(/\/$/,'')),route=>route.fulfill({status:202,json:{accepted:false}}));
  await context.addInitScript(()=>{
    const paths=new Set(['/functions/v1/directory-analytics','/functions/v1/mall-presence']);
    const blocked=input=>{
      try{return paths.has(new URL(input instanceof Request?input.url:String(input),location.href).pathname.replace(/\/$/,''));}
      catch{return false;}
    };
    const originalFetch=window.fetch;
    window.fetch=function(input,init){
      if(blocked(input))return Promise.resolve(new Response('{"accepted":false}',{status:202,headers:{'Content-Type':'application/json'}}));
      return originalFetch.call(this,input,init);
    };
    const originalBeacon=navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon=(url,data)=>blocked(url)||originalBeacon(url,data);
  });
}
