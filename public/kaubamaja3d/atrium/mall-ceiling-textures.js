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
    c.fillStyle='#372d20';c.fillRect(0,0,w,w);
    for(let i=0;i<8;i++){
      const x=i*w/8,p=w/8,v=Math.floor(random()*15),g=c.createLinearGradient(x,0,x+p,0);
      g.addColorStop(0,`rgb(${177+v},${133+v},${82+v})`);g.addColorStop(.08,`rgb(${198+v},${157+v},${104+v})`);g.addColorStop(.8,`rgb(${182+v},${139+v},${88+v})`);g.addColorStop(1,'#84613e');
      c.fillStyle=g;c.fillRect(x+2,0,p-4,w);
      c.save();c.beginPath();c.rect(x+2,0,p-4,w);c.clip();
      for(let j=0;j<90;j++){
        const at=x+random()*p,phase=random()*Math.PI*2,amp=random()*2.2;
        c.beginPath();for(let y=0;y<=w;y+=8){const xx=at+Math.sin(y/w*Math.PI*4+phase)*amp;y?c.lineTo(xx,y):c.moveTo(xx,y);}
        c.strokeStyle=j%3?'rgba(75,42,18,.10)':'rgba(255,230,174,.14)';c.lineWidth=.4+random()*.65;c.stroke();
      }
      const joint=[0,224,384,96][i%4];c.fillStyle='rgba(68,44,22,.45)';c.fillRect(x+2,joint,p-4,2);c.restore();
    }
  });
  const coffers=make((c,w)=>{
    c.fillStyle='#54645e';c.fillRect(0,0,w,w);
    c.fillStyle='#b8bdb2';c.fillRect(5,5,w-10,w-10);
    c.fillStyle='#f0eee3';c.fillRect(8,8,w-24,20);c.fillRect(8,8,20,w-24);
    c.fillStyle='#8c978e';c.fillRect(w-28,28,20,w-36);c.fillRect(28,w-28,w-36,20);
    const g=c.createLinearGradient(36,36,w-36,w-36);g.addColorStop(0,'#939f94');g.addColorStop(.16,'#d9ddcf');g.addColorStop(.84,'#e3e3d6');g.addColorStop(1,'#b4beb1');c.fillStyle=g;c.fillRect(34,34,w-68,w-68);
    c.fillStyle='#b1bcaf';c.fillRect(44,44,w-88,3);c.fillRect(44,44,3,w-88);
    // A recessed warm strip makes the virtual cassette depth legible.
    c.shadowColor='#fff5cb';c.shadowBlur=14;c.fillStyle='#fff9e0';c.fillRect(54,w-52,w-108,5);c.shadowBlur=0;
    for(let i=0;i<2600;i++){const x=48+random()*(w-96),y=48+random()*(w-108);c.fillStyle='rgba(75,85,72,.07)';c.fillRect(x,y,1,1);}
  });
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
