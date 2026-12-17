import * as T from '../vendor/three.module.min.js';

export function shopMaterials(texture){
  let seed=8461;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const plaster=texture((ctx,w,h)=>{
    const data=ctx.createImageData(w,h);
    for(let i=0;i<data.data.length;i+=4){const n=(random()-.5)*5;data.data.set([192+n,186+n,174+n,255],i);}
    ctx.putImageData(data,0,0);
  },256,256);
  const oak=texture((ctx,w,h)=>{
    ctx.fillStyle='#8c7358';ctx.fillRect(0,0,w,h);
    for(let row=0;row<8;row++)for(let col=-1;col<4;col++){
      const x=col*w/3+(row%3)*w/9,y=row*h/8,tone=Math.round((random()-.5)*9);
      ctx.fillStyle=`rgb(${159+tone},${132+tone},${101+tone})`;ctx.fillRect(x+.6,y+.6,w/3-1.2,h/8-1.2);
      for(let j=0;j<24;j++){
        const yy=y+2+random()*(h/8-4);
        ctx.strokeStyle=`rgba(70,49,29,${.015+random()*.045})`;ctx.lineWidth=.4+random()*.45;
        ctx.beginPath();ctx.moveTo(x+1,yy);ctx.bezierCurveTo(x+w/9,yy+2,x+2*w/9,yy-2,x+w/3-1,yy);ctx.stroke();
      }
    }
  },768,512);
  const make=(color,map,worldScale,roughness=.85)=>{
    if(map){map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;}
    const m=new T.MeshStandardMaterial({color,map,roughness,metalness:0,envMapIntensity:.22});
    m.userData={shopOwned:true,worldScale};return m;
  };
  return{wall:make('#ffffff',plaster,[1.6,1.6]),floor:make('#ffffff',oak,[4.8,2.4],.62),
    trim:make('#304239'),cornice:make('#c8c2b3'),frame:make('#aa9269',null,null,.4),backing:make('#453f34')};
}
