import * as T from '../vendor/three.module.min.js';

// Small mipmapped material images are drawn once, without fetching a film.
export function ceilingTextures(){
  let seed=38127;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  function make(draw){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    draw(canvas.getContext('2d'),512);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.NoColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=2;
    return map;
  }
  const wood=make((c,w)=>{
    c.fillStyle='#c1a076';c.fillRect(0,0,w,w);
    // Seamless grain is material, not another slatted roof. Every line wraps
    // both texture edges and stays too subtle to read as a structural seam.
    for(let i=0;i<850;i++){
      const x=random()*w,phase=random()*Math.PI*2,amp=1+random()*5,lineWidth=.35+random()*.7;
      for(const wrap of[-w,0,w]){
        c.beginPath();for(let y=0;y<=w;y+=4){const xx=x+wrap+Math.sin(y/w*Math.PI*2+phase)*amp;y?c.lineTo(xx,y):c.moveTo(xx,y);}
        c.strokeStyle=i%3?'rgba(91,59,32,.065)':'rgba(255,235,190,.11)';c.lineWidth=lineWidth;c.stroke();
      }
    }
  });
  const coffers=make((c,w)=>{
    // A broad, borderless wash sits inside the real mullions. No painted
    // mouldings, nested rectangles, virtual crossbars or repeated 2.4 m grid.
    const data=c.createImageData(w,w);
    for(let y=0;y<w;y++)for(let x=0;x<w;x++){
      const u=(x+.5)/w,v=(y+.5)/w,light=Math.sin(Math.PI*u)*Math.sin(Math.PI*v),i=(y*w+x)*4;
      data.data[i]=191+39*light;data.data[i+1]=195+34*light;data.data[i+2]=185+32*light;data.data[i+3]=255;
    }
    c.putImageData(data,0,0);
  });
  coffers.wrapS=coffers.wrapT=T.ClampToEdgeWrapping;
  const clouds=make((c,w)=>{
    c.clearRect(0,0,w,w);
    for(let i=0;i<28;i++){
      const x=random()*w,y=random()*w,r=14+random()*38;
      for(const dx of[-w,0,w])for(const dy of[-w,0,w]){
        const g=c.createRadialGradient(x+dx,y+dy,0,x+dx,y+dy,r);g.addColorStop(0,'rgba(255,255,255,.48)');g.addColorStop(.45,'rgba(255,255,255,.26)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(x+dx-r,y+dy-r,r*2,r*2);
      }
    }
  });
  return{wood,coffers,clouds,dispose(){wood.dispose();coffers.dispose();clouds.dispose();}};
}
