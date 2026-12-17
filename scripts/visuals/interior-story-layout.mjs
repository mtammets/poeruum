const clamp=n=>Math.max(0,Math.min(1,n));
export const gentle=n=>{const t=clamp(n);return t*t*t*(t*(t*6-15)+10);};

export function streetFrame(t){
  return{sketch:gentle(t/4.5),material:gentle((t-3.4)/3.4),door:gentle((t-8)/4),
    camera:gentle((t-7)/7),message:gentle((t-13.2)/1.5)*(1-gentle((t-18)/1.2)),
    invitation:gentle((t-19.2)/1.3),exit:gentle((t-22)/2)};
}

// Keep the original aspect ratio. Short returns carry quiet architectural
// details instead of an entire storefront compressed into a narrow strip.
export function storefrontLayout(zones,width,height,perimeter){
  const unit=width/perimeter,aspect=960/552,cards=[];let serial=0;
  for(const zone of zones){
    const start=zone.offset*unit,span=zone.length*unit;
    if(span<height*1.32)continue;
    const count=Math.max(1,Math.round(span/(height*1.82))),cell=span/count;
    for(let i=0;i<count;i++){
      const h=Math.min(height*.96,cell*.96/aspect),w=h*aspect;
      const kind=count>=3&&i===Math.floor(count/2)?3:(serial++%3);
      cards.push({x:start+(i+.5)*cell-w/2,y:height*.97-h,width:w,height:h,kind,zone});
    }
  }
  return cards;
}
