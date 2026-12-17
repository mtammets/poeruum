// Geometry and colours match src/Brand.tsx, src/poeruumBrand.css and the
// official branding/poeruum.svg. Manrope is the site's original font file.
export const POERUUM_BRAND={green:'#265f43',yellow:'#e5f25a',ink:'#f4f2e9',paper:'#17231c',panel:'#203f2f'};
export const POERUUM_LOGO_PATHS=[
 'M10 16.5h20l-1.7 15H11.7L10 16.5Z',
 'M14.8 18v-3.2C14.8 11.3 16.9 9 20 9s5.2 2.3 5.2 5.8V18',
 'M15.5 22.2h9',
];
let fontReady;
export function ensurePoeruumFont(){
 return fontReady??=new FontFace('Poeruum Manrope',`url(${new URL('../fonts/manrope.woff2',import.meta.url)})`,{weight:'200 800'}).load().then(font=>{document.fonts.add(font);return font;});
}
// Reversed wordmark follows the site's official dark social cover: its
// original 800/600 weights and -.055em tracking, in a single warm white.
export function drawPoeruumWordmark(ctx,size,x,baseline){
 let pen=x,left=Infinity,right=-Infinity,top=baseline,bottom=baseline;
 for(let i=0;i<7;i++){
  ctx.font=`${i<3?800:600} ${size}px "Poeruum Manrope"`;ctx.textAlign='left';ctx.textBaseline='alphabetic';
  const letter='Poeruum'[i],m=ctx.measureText(letter);ctx.fillText(letter,pen,baseline);
  left=Math.min(left,pen-m.actualBoundingBoxLeft);right=Math.max(right,pen+m.actualBoundingBoxRight);top=Math.min(top,baseline-m.actualBoundingBoxAscent);bottom=Math.max(bottom,baseline+m.actualBoundingBoxDescent);pen+=m.width-size*.055;
 }
 return{x:left,y:top,width:right-left,height:bottom-top,aspect:(right-left)/(bottom-top)};
}
// R: exact stroke coverage; G: cumulative drawing order; B: rounded square.
// Only uniforms change during playback, never the canvas or GPU texture.
export function createPoeruumLogoMask(width=512){
 const canvas=()=>{const c=document.createElement('canvas');c.width=c.height=width;return c;};
 const mask=canvas(),progress=canvas(),background=canvas();
 const m=mask.getContext('2d',{willReadFrequently:true}),p=progress.getContext('2d',{willReadFrequently:true}),b=background.getContext('2d',{willReadFrequently:true});
 for(const ctx of[m,p,b]){ctx.scale(width/40,width/40);ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';}
 b.fillStyle='#fff';b.beginPath();b.roundRect(1,1,38,38,11);b.fill();m.strokeStyle='#fff';
 const paths=POERUUM_LOGO_PATHS.map(d=>{const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);return path;}),total=paths.reduce((sum,path)=>sum+path.getTotalLength(),0);let travelled=0;
 for(const path of paths){
  m.stroke(new Path2D(path.getAttribute('d')));const length=path.getTotalLength(),steps=Math.ceil(length*5);
  for(let i=0;i<steps;i++){const a=path.getPointAtLength(length*i/steps),b=path.getPointAtLength(length*(i+1)/steps);p.strokeStyle=`rgb(0,${Math.round(10+235*(travelled+length*i/steps)/total)},0)`;p.beginPath();p.moveTo(a.x,a.y);p.lineTo(b.x,b.y);p.stroke();}travelled+=length;
 }
 const pixels=m.getImageData(0,0,width,width),times=p.getImageData(0,0,width,width).data,back=b.getImageData(0,0,width,width).data;
 for(let i=0;i<pixels.data.length;i+=4){pixels.data[i]=pixels.data[i+3];pixels.data[i+1]=times[i+1];pixels.data[i+2]=back[i+3];pixels.data[i+3]=255;}
 m.putImageData(pixels,0,0);progress.width=progress.height=background.width=background.height=0;return mask;
}
