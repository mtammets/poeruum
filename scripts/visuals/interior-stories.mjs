import {createInteriorShops3D} from './interior-shops-3d.mjs';
import {gentle,streetFrame,storefrontLayout} from './interior-story-layout.mjs';
const random=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};

export function createInteriorStories(canvas,{brand,perimeter,zones,draw}){
  const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height,unit=W/perimeter;
  const {rect,type,address,logo}=draw;
  let shops;
  const cards=storefrontLayout(zones,W,H,perimeter);
  function polygon(points,color){c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();}
  function line(points,color,width=1){c.strokeStyle=color;c.lineWidth=width;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
  function glow(x,y,r,color){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#00000000');rect(x-r,y-r,r*2,r*2,g);}
  function street(t){
    const f=streetFrame(t);shops??=createInteriorShops3D({brand});const rooms=shops.render(t);
    c.save();c.globalAlpha=gentle(t/1.8);
    for(const card of cards)c.drawImage(rooms[card.kind],card.x,card.y,card.width,card.height);
    c.restore();
    // One calm invitation per complete wall, contained inside its safe area.
    const visibility=gentle((t-13.2)/1.5);
    if(visibility>0){
      for(const s of zones){
        if(s.length<11)continue;
        const x0=s.offset*unit,w=s.length*unit,x=x0+w/2,front=s.axis==='x'&&s.line===10.6;
        c.save();c.beginPath();c.rect(x0+4,0,w-8,H);c.clip();c.globalAlpha=visibility;
        const shade=c.createLinearGradient(0,H*.12,0,H*.94);shade.addColorStop(0,'#06130e00');shade.addColorStop(.24,'#06130ed9');shade.addColorStop(.80,'#06130eeb');shade.addColorStop(1,'#06130e00');
        rect(x0,H*.12,w,H*.82,shade);c.restore();
        c.save();c.beginPath();c.rect(x0+4,0,w-8,H);c.clip();
        c.globalAlpha=f.message;
        type('SINU POOD',x,H*.38,w*.86,H*.26);
        type('VÕIKS OLLA SIIN',x,H*.64,w*.86,H*.15);
        c.globalAlpha=f.invitation;
        type('AVA OMA',x,H*.37,w*.86,H*.28);
        type('E-POOD',x,H*.61,w*.74,H*.12);
        address(x+(front?w*.23:0),H*.83,w*.54);logo(x-(front?w*.27:w*.34),H*.82,H*.18);
        c.restore();
      }
    }
    if(f.exit>0)rect(0,0,W,H,`rgba(6,19,14,${f.exit})`);
  }
  const buildings=[];
  for(let layer=0;layer<3;layer++){
    let x=0,index=0;
    while(x<W){const n=index+layer*193,w=30+random(n)*72,h=(.15+random(n+1)*.52+layer*.04)*H;
      buildings.push({x,w,h,layer,seed:n,spire:random(n+4)>.88,roof:random(n+5)>.62});x+=w+5+random(n+3)*10;index++;}
  }
  function city(seconds){
    const t=seconds,drift=gentle(t/24)*H*.12;
    const sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#09131d');sky.addColorStop(.6,'#253d49');sky.addColorStop(1,'#102a26');rect(0,0,W,H,sky);
    for(let i=0;i<190;i++){const x=random(i+901)*W,y=random(i+703)*H*.50,a=.28+random(i+91)*.22;c.save();c.globalAlpha=a;rect(x,y,.8,.8,'#d2ded7');c.restore();}
    for(const b of buildings){
      const shift=drift*(.35+b.layer*.60),base=H*(.72+b.layer*.085),top=base-b.h;
      for(const wrap of[-W,0,W]){
        const x=b.x+shift+wrap;if(x>W||x+b.w<0)continue;
        const face=['#29404a','#355057','#45605a'][b.layer],side=['#152831','#213a40','#294539'][b.layer];
        rect(x,top,b.w,b.h,face);polygon([[x+b.w,top],[x+b.w+7,top+4],[x+b.w+7,base],[x+b.w,base]],side);
        if(b.roof)polygon([[x,top],[x+b.w*.5,top-H*.10],[x+b.w,top]],side);
        if(b.spire){rect(x+b.w*.46,top-H*.13,b.w*.08,H*.13,face);polygon([[x+b.w*.43,top-H*.13],[x+b.w*.5,top-H*.24],[x+b.w*.57,top-H*.13]],side);}
        const cols=Math.max(2,Math.floor(b.w/9)),rows=Math.max(2,Math.floor(b.h/11));
        for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
          const n=b.seed*149+row*13+col*7,lit=random(n)>.40;if(!lit)continue;
          const brightness=.65+random(n+9)*.18,wx=x+5+col*(b.w-10)/cols,wy=top+7+row*(b.h-10)/rows;
          c.save();c.globalAlpha=brightness;rect(wx,wy,3.8,5.2,random(n+3)>.4?'#ebd4a0':'#b9d1c1');c.restore();
        }
        if(b.layer===2)line([[x,base-5],[x+b.w,base-5]],'#9ba78c',.6);
      }
    }
    rect(0,H*.925,W,H*.075,'#10271f');
    // Moving traffic and reflected window lights bring the skyline to life.
    for(let i=0;i<34;i++){
      const direction=i%2?1:-1,x=((random(i+314)*W+direction*t*(8+random(i+134)*9))%W+W)%W,y=H*(.945+(i%2)*.025);
      line([[x,y],[x-direction*H*.09,y]],i%2?'#eddfa8':'#b97d58',1.1);glow(x,y,H*.035,i%2?'#ffe9b970':'#dba28445');
    }
    const fade=gentle(t/2)*(1-gentle((t-22)/2));
    if(fade<1)rect(0,0,W,H,`rgba(6,19,14,${1-fade})`);
  }
  return{street,city};
}
