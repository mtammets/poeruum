import {TOTEM_SIZE} from './totem-data.js';

// House advertising only. Nothing here depends on a tenant's catalogue.
export const TOTEM_CAMPAIGNS=[
  {id:'room',lines:['RUUMI','ON','KÜLL!'],background:'#e5f25a',ink:'#102c23'},
  {id:'open',lines:['AVA','OMA','POOD.'],background:'#102c23',ink:'#e5f25a'},
];
export const TOTEM_ADDRESS='POERUUM.EE';

export function paintTotemCampaign(canvas,campaign){
  const width=canvas.width,height=canvas.height,ctx=canvas.getContext('2d');
  const margin=width*.075,available=width-margin*2;
  ctx.fillStyle=campaign.background;ctx.fillRect(0,0,width,height);
  ctx.fillStyle=campaign.ink;ctx.textAlign='center';ctx.textBaseline='alphabetic';
  const font=size=>{ctx.font=`900 ${size}px Archivo, Arial, sans-serif`;};
  const fit=(lines,maximum)=>{
    font(maximum);
    const scale=Math.min(1,available/Math.max(...lines.map(line=>ctx.measureText(line).width)));
    return Math.floor(maximum*scale);
  };
  const size=fit(campaign.lines,width*.285),lineHeight=size*1.22;
  font(size);
  // Centre the actual ink bounds, including the Ü, instead of its baseline box.
  const metrics=campaign.lines.map(line=>ctx.measureText(line));
  const blockHeight=metrics[0].actualBoundingBoxAscent+(campaign.lines.length-1)*lineHeight+metrics.at(-1).actualBoundingBoxDescent;
  const first=(height*.74-blockHeight)/2+metrics[0].actualBoundingBoxAscent;
  for(let i=0;i<campaign.lines.length;i++)ctx.fillText(campaign.lines[i],width/2,first+i*lineHeight);
  // A full-width brand band is readable even when the screen is small in frame.
  const band=height*.77;
  ctx.fillStyle=campaign.ink;ctx.fillRect(0,band,width,height-band);
  ctx.fillStyle=campaign.background;font(fit([TOTEM_ADDRESS],width*.125));
  const address=ctx.measureText(TOTEM_ADDRESS);
  ctx.fillText(TOTEM_ADDRESS,width/2,band+(height-band+address.actualBoundingBoxAscent-address.actualBoundingBoxDescent)/2);
}

export async function createTotemCampaigns({width=512}={}){
  await document.fonts.load('900 100px Archivo','RUUMI ON KÜLL! AVA OMA POOD. POERUUM.EE');
  return TOTEM_CAMPAIGNS.map(campaign=>{
    const canvas=document.createElement('canvas');canvas.width=width;
    canvas.height=Math.round(canvas.width*TOTEM_SIZE.screenHeight/TOTEM_SIZE.screenWidth);
    paintTotemCampaign(canvas,campaign);return{...campaign,canvas};
  });
}
