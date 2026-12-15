import {TOTEM_SIZE,TOTEM_SECONDS} from './totem-data.js';

export const TOTEM_CAMPAIGNS=[
  {id:'room',lines:['RUUM','ON','SINU'],size:.275,lineHeight:.96},
  {id:'open',lines:['AVA','OMA'],size:.30,lineHeight:.98},
];
export const TOTEM_ADDRESS='POERUUM.EE';
export const TOTEM_BRAND={green:'#265f43',yellow:'#e5f25a',ink:'#183d30',paper:'#eeefea',panel:'#dfe4dc'};
// The same geometry as src/Brand.tsx, without changing the brand colours.
export const TOTEM_LOGO_PATHS=[
  'M10 16.5h20l-1.7 15H11.7L10 16.5Z',
  'M14.8 18v-3.2C14.8 11.3 16.9 9 20 9s5.2 2.3 5.2 5.8V18',
  'M15.5 22.2h9',
];
const ease=n=>1-(1-Math.max(0,Math.min(1,n)))**3;

export function totemMotion(seconds=0,reduced=false){
  const time=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const round=Math.floor(time/TOTEM_SECONDS),local=time%TOTEM_SECONDS;
  const enter=ease(local/.65),leave=ease((local-(TOTEM_SECONDS-.45))/.45);
  return{round,index:round%TOTEM_CAMPAIGNS.length,
    visibility:reduced?1:enter*(1-leave),offset:reduced?0:(1-enter)*.048-leave*.036,
    reveal:reduced?1:ease(local/1.4),panel:reduced?0:1-ease(local/1.6),
    transitioning:!reduced&&(local<1.6||local>TOTEM_SECONDS-.45)};
}

function makeCanvas(width,height){const c=document.createElement('canvas');c.width=width;c.height=height;return c;}
function trackedLine(ctx,text,size,spacing,x,baseline){
  ctx.font=`650 ${size}px Archivo, Arial, sans-serif`;ctx.textAlign='left';ctx.textBaseline='alphabetic';
  // Explicit tracking keeps the canvas layout identical in Chromium and WebKit.
  const letters=[...text],metrics=letters.map(c=>ctx.measureText(c));
  let pen=x+metrics[0].actualBoundingBoxLeft;
  let right=x,top=baseline,bottom=baseline;
  letters.forEach((letter,i)=>{
    const m=metrics[i];ctx.fillText(letter,pen,baseline);
    right=Math.max(right,pen+m.actualBoundingBoxRight);top=Math.min(top,baseline-m.actualBoundingBoxAscent);bottom=Math.max(bottom,baseline+m.actualBoundingBoxDescent);
    pen+=m.width+size*spacing;
  });
  return{x,y:top,width:right-x,height:bottom-top};
}

function paintMessage(ctx,campaign,width,height,color){
  const size=width*campaign.size,step=size*campaign.lineHeight;
  ctx.font=`650 ${size}px Archivo, Arial, sans-serif`;
  const first=ctx.measureText(campaign.lines[0]),last=ctx.measureText(campaign.lines.at(-1));
  const inkHeight=first.actualBoundingBoxAscent+(campaign.lines.length-1)*step+last.actualBoundingBoxDescent;
  const baseline=height*.45-inkHeight/2+first.actualBoundingBoxAscent;
  ctx.fillStyle=color;
  return campaign.lines.map((line,i)=>trackedLine(ctx,line,size,-.055,width*.1,baseline+i*step));
}

function logoMask(){
  const width=256,mask=makeCanvas(width,width),progress=makeCanvas(width,width),background=makeCanvas(width,width);
  const m=mask.getContext('2d',{willReadFrequently:true}),p=progress.getContext('2d',{willReadFrequently:true}),b=background.getContext('2d',{willReadFrequently:true});
  for(const ctx of[m,p,b]){ctx.scale(width/40,width/40);ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';}
  b.fillStyle='#fff';b.beginPath();b.roundRect(1,1,38,38,11);b.fill();
  m.strokeStyle='#fff';
  for(const d of TOTEM_LOGO_PATHS){
    m.stroke(new Path2D(d));
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);
    const length=path.getTotalLength(),steps=Math.ceil(length*5);
    for(let i=0;i<steps;i++){
      const a=path.getPointAtLength(length*i/steps),b=path.getPointAtLength(length*(i+1)/steps);
      p.strokeStyle=`rgb(0,${Math.round(20+215*i/steps)},0)`;p.beginPath();p.moveTo(a.x,a.y);p.lineTo(b.x,b.y);p.stroke();
    }
  }
  const pixels=m.getImageData(0,0,width,width),times=p.getImageData(0,0,width,width).data,back=b.getImageData(0,0,width,width).data;
  for(let i=0;i<pixels.data.length;i+=4){pixels.data[i]=pixels.data[i+3];pixels.data[i+1]=times[i+1];pixels.data[i+2]=back[i+3];pixels.data[i+3]=255;}
  m.putImageData(pixels,0,0);progress.width=progress.height=background.width=background.height=0;return mask;
}

export async function createTotemArtwork({width=512}={}){
  await document.fonts.load('650 100px Archivo','RUUM ON SINU AVA OMA POERUUM.EE');
  const height=Math.round(width*TOTEM_SIZE.screenHeight/TOTEM_SIZE.screenWidth);
  const base=makeCanvas(width,height),messages=makeCanvas(width,height),ctx=base.getContext('2d'),mask=messages.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,width,height);gradient.addColorStop(0,'#f4f4ef');gradient.addColorStop(1,'#e7eae4');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
  const logo={x:width*.1,y:height*.08,size:width*.2};
  mask.fillStyle='#000';mask.fillRect(0,0,width,height);mask.globalCompositeOperation='lighter';
  mask.fillStyle='#0000ff';
  const address=trackedLine(mask,TOTEM_ADDRESS,width*.094,.015,width*.1,height*.92);
  const bounds=TOTEM_CAMPAIGNS.map((card,i)=>paintMessage(mask,card,width,height,i?'#00ff00':'#ff0000'));
  return{base,messages,logo:logoMask(),layout:{width,height,logo,address,messages:bounds}};
}
