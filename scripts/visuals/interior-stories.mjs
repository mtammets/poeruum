const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>1-(1-clamp(n))**3;
const random=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};

export function createInteriorStories(canvas,{brand,perimeter,zones,draw}){
  const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height,unit=W/perimeter;
  const {rect,type,address,logo}=draw;
  function polygon(points,color){c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();}
  function line(points,color,width=1){c.strokeStyle=color;c.lineWidth=width;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
  function glow(x,y,r,color){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#00000000');rect(x-r,y-r,r*2,r*2,g);}
  function ellipse(x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
  function vase(x,y,size,color){
    c.fillStyle=color;c.beginPath();c.moveTo(x-size*.17,y-size);c.bezierCurveTo(x-size*.13,y-size*.5,x-size*.5,y-size*.35,x-size*.32,y);c.lineTo(x+size*.32,y);c.bezierCurveTo(x+size*.5,y-size*.35,x+size*.13,y-size*.5,x+size*.17,y-size);c.closePath();c.fill();
    ellipse(x,y-size,size*.17,size*.05,'#bbc3ab');
  }
  function plant(x,y,size){
    rect(x-size*.15,y-size*.27,size*.3,size*.27,'#c7ae83',2);
    for(let i=0;i<5;i++){const a=i*.9;line([[x,y-size*.25],[x+Math.cos(a)*size*.3,y-size*(.5+.09*i)]],'#385f49',1);ellipse(x+Math.cos(a)*size*.3,y-size*(.5+.09*i),size*.12,size*.22,i%2?'#6c8c62':'#426a4b');}
  }
  function shop(x,w,t,index,feature){
    const phase=(index%7)*.13,material=ease((t-2.6-phase)/2),light=ease((t-4.1-phase)/1.1);
    const top=H*.21,bottom=H*.91,backTop=H*.32,backBottom=H*.73,depth=Math.min(w*.11,H*.15);
    c.save();c.beginPath();c.rect(x+2,0,w-4,H);c.clip();
    // The frontage is first drawn as one continuous architectural outline.
    c.save();c.strokeStyle='#c9d5bd';c.lineWidth=1.25;c.setLineDash([ease((t-phase)/2.8)*(w*4+H*5),w*4+H*5]);
    c.beginPath();c.rect(x+3,top,w-6,bottom-top);c.rect(x+3,H*.07,w-6,H*.13);c.moveTo(x+w*.66,top);c.lineTo(x+w*.66,bottom);c.moveTo(x+depth,backTop);c.lineTo(x+w-depth,backTop);c.lineTo(x+w-depth,backBottom);c.lineTo(x+depth,backBottom);c.closePath();c.stroke();c.restore();
    c.globalAlpha=material;
    // Recessed back wall, illuminated ceiling and a tiled perspective floor.
    const back=c.createLinearGradient(0,backTop,0,backBottom);back.addColorStop(0,light?'#c2bb9d':'#34473b');back.addColorStop(1,light?'#8f9177':'#1f362b');
    rect(x+depth,backTop,w-depth*2,backBottom-backTop,back);
    polygon([[x+3,top],[x+depth,backTop],[x+depth,backBottom],[x+3,bottom]],'#526a55');
    polygon([[x+w-3,top],[x+w-depth,backTop],[x+w-depth,backBottom],[x+w-3,bottom]],'#364e3f');
    polygon([[x+3,top],[x+w-3,top],[x+w-depth,backTop],[x+depth,backTop]],'#a4ad91');
    polygon([[x+3,bottom],[x+w-3,bottom],[x+w-depth,backBottom],[x+depth,backBottom]],'#afae92');
    for(let j=1;j<5;j++)line([[x+3+(w-6)*j/5,bottom],[x+depth+(w-depth*2)*j/5,backBottom]],'#788671',.5);
    line([[x+depth*.5,H*.82],[x+w-depth*.5,H*.82]],'#788671',.5);
    if(light>0){c.save();c.globalAlpha*=light;glow(x+w*.48,H*.40,w*.45,'#f4dfac65');rect(x+w*.14,top+3,w*.72,2,'#fff0c8');c.restore();}
    // Three original display styles: clothing, ceramics and a design studio.
    const reveal=ease((t-5.5-phase)/1.5),displayY=backBottom+(1-reveal)*H*.2;
    c.save();c.globalAlpha*=reveal;
    if(feature){plant(x+w*.22,displayY,H*.29);plant(x+w*.76,displayY,H*.34);}
    else if(index%3===0){
      line([[x+w*.14,displayY],[x+w*.14,H*.41],[x+w*.56,H*.41],[x+w*.56,displayY]],'#b8b596',1.8);
      for(let j=0;j<3;j++){
        const px=x+w*(.23+j*.12),py=H*.44+(1-reveal)*H*.2;line([[px,py-4],[px,py+1]],'#d6c49c');
        polygon([[px-3,py],[px-9,py+5],[px-6,py+12],[px-4,py+10],[px-5,py+29],[px+5,py+29],[px+4,py+10],[px+6,py+12],[px+9,py+5],[px+3,py]],['#d2c5ad','#596d53','#aa8067'][j]);
      }
    }else if(index%3===1){
      rect(x+w*.13,displayY-14,w*.45,14,'#5d6b53');polygon([[x+w*.1,displayY-16],[x+w*.57,displayY-16],[x+w*.63,displayY-12],[x+w*.14,displayY-12]],'#e3d9ba');
      vase(x+w*.25,displayY-16,H*.20,'#e0cba3');vase(x+w*.44,displayY-16,H*.14,'#7f9b7c');
    }else{
      rect(x+w*.18,displayY-17,w*.38,5,'#c7b98e');rect(x+w*.20,displayY-12,2,12,'#63705a');rect(x+w*.53,displayY-12,2,12,'#63705a');
      line([[x+w*.40,displayY-17],[x+w*.40,displayY-40]],'#d7cba5',1.5);polygon([[x+w*.32,displayY-40],[x+w*.48,displayY-40],[x+w*.45,displayY-49],[x+w*.35,displayY-49]],'#d7cba5');
      plant(x+w*.18,displayY-17,H*.19);
    }
    c.restore();
    // Facade cladding and mullions keep the illusion tied to real shop scale.
    rect(x+1,H*.055,w-2,H*.155,feature?brand.green:'#264d3a');
    rect(x+1,H*.055,w-2,2,'#c8b582');rect(x+1,top,w-2,2,'#d7c49b');
    for(const px of[x+2,x+w*.65,x+w-4]){rect(px,top,3,bottom-top,'#264e3b');rect(px+1,top,1,bottom-top,'#bbaa80');}
    rect(x+1,bottom,w-2,H*.035,'#c4b38c');
    const name=feature?'SINU POOD':['SINU IDEE','SINU LUGU','SINU BRÄND'][index%3];
    type(name,x+w/2,H*.133,w*.82,H*.068,{color:feature?brand.yellow:'#eeead7'});
    // Reflective glass and a hinged door opening towards the viewer.
    line([[x+w*.15,top+5],[x+w*.48,bottom-5]],'#d9ede22c',2);line([[x+w*.20,top+5],[x+w*.53,bottom-5]],'#d9ede211',5);
    const opening=ease((t-(feature?8.2:10.1+phase))/2.2),hinge=x+w-5,doorWidth=w*.28*(1-opening*.80),skew=opening*H*.045;
    const points=[[hinge-doorWidth,top+4+skew],[hinge,top+4],[hinge,bottom-2],[hinge-doorWidth,bottom-2-skew]];
    polygon(points,'#9cc5b51b');line([...points,points[0]],'#c5c6a9',1);line([[hinge-doorWidth+4,H*.53],[hinge-doorWidth+4,H*.62]],'#efdbad',1.5);
    c.restore();
  }
  function street(seconds){
    const t=seconds;
    rect(0,H*.94,W,H*.06,'#213d2e');line([[0,H*.93],[W,H*.93]],'#b7a77e',1);
    let serial=0;
    for(const s of zones){
      const start=s.offset*unit,width=s.length*unit,count=Math.max(1,Math.round(s.length/6.8));
      if(s.length<2)continue;
      for(let i=0;i<count;i++)shop(start+i*width/count,width/count,t,serial++,i===Math.floor(count/2));
    }
    if(t>12.8){
      const reveal=ease((t-12.8)/1.1),leave=ease((t-23)/.9);
      c.save();c.globalAlpha=reveal*(1-leave);
      // The glass storefronts stay present beneath the invitation.
      for(const s of zones){
        if(s.length<11)continue;
        const x=(s.offset+s.length/2)*unit,w=s.length*unit,front=s.axis==='x'&&s.line===10.6;
        rect(s.offset*unit,H*.22,w,H*.69,'#06130edc');
        if(t<18.7){
          type('SIIN ON',x,H*.36,w*.88,H*.22,{progress:clamp((t-12.8)/.9),mode:'fold'});
          type('SINU POE KOHT',x,H*.65,w*.90,H*.25,{progress:clamp((t-13.2)/1),mode:'split'});
        }else{
          type('AVA OMA',x,H*.43,w*.88,H*.42,{progress:clamp((t-18.7)/1),mode:'split'});
          address(x+(front?w*.23:0),H*.83,w*.55);logo(x-(front?w*.27:w*.37),H*.81,H*.18);
        }
      }
      c.restore();
    }
    if(t>23)rect(0,0,W,H,`rgba(6,19,14,${ease(t-23)})`);
  }
  const buildings=[];
  for(let layer=0;layer<3;layer++){
    let x=0,index=0;
    while(x<W){const n=index+layer*193,w=30+random(n)*72,h=(.15+random(n+1)*.52+layer*.04)*H;
      buildings.push({x,w,h,layer,seed:n,spire:random(n+4)>.88,roof:random(n+5)>.62});x+=w+5+random(n+3)*10;index++;}
  }
  function city(seconds){
    const t=seconds,p=t/24,drift=Math.sin(p*Math.PI)*H*.18;
    const sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#09131d');sky.addColorStop(.6,'#253d49');sky.addColorStop(1,'#102a26');rect(0,0,W,H,sky);
    for(let i=0;i<190;i++){const x=random(i+901)*W,y=random(i+703)*H*.50,a=.3+.3*Math.sin(t*.24+i);c.save();c.globalAlpha=a;rect(x,y,.8,.8,'#d2ded7');c.restore();}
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
          const brightness=.55+.35*Math.sin(t*.14+n),wx=x+5+col*(b.w-10)/cols,wy=top+7+row*(b.h-10)/rows;
          c.save();c.globalAlpha=brightness;rect(wx,wy,3.8,5.2,random(n+3)>.4?'#ebd4a0':'#b9d1c1');c.restore();
        }
        if(b.layer===2)line([[x,base-5],[x+b.w,base-5]],'#9ba78c',.6);
      }
    }
    rect(0,H*.925,W,H*.075,'#10271f');
    // Moving traffic and reflected window lights bring the skyline to life.
    for(let i=0;i<34;i++){
      const direction=i%2?1:-1,x=((random(i+314)*W+direction*t*(12+random(i+134)*20))%W+W)%W,y=H*(.945+(i%2)*.025);
      line([[x,y],[x-direction*H*.09,y]],i%2?'#eddfa8':'#b97d58',1.1);glow(x,y,H*.035,i%2?'#ffe9b970':'#dba28445');
    }
    const fade=ease(t/1.5)*(1-ease((t-22.8)/1.2));
    if(fade<1)rect(0,0,W,H,`rgba(6,19,14,${1-fade})`);
  }
  return{street,city};
}
