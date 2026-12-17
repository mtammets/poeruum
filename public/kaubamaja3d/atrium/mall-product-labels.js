const euro=new Intl.NumberFormat('et-EE',{style:'currency',currency:'EUR'});
const money=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;

// Reserve this space below each photograph, including in multi-row galleries.
export const productLabelSize=width=>({width,height:width*.4,gap:Math.min(.08,width*.075)});

export function productLabelContent(product){
  const price=money(product.price),sale=money(product.salePrice),discount=price!==null&&sale!==null&&sale<price;
  return{name:typeof product.name==='string'?product.name.replace(/\s+/g,' ').trim():'',
    price:price===null?'Hind lisamisel':euro.format(discount?sale:price),previousPrice:discount?euro.format(price):null};
}

function linesFor(ctx,text,width){
  const lines=[];let line='';
  for(const word of text.split(' ')){
    if(line&&ctx.measureText(line+' '+word).width>width){lines.push(line);line='';}
    for(const letter of (line?' ':'')+word){
      if(ctx.measureText(line+letter).width>width&&line){lines.push(line);line='';}
      line+=letter;
    }
  }
  if(line)lines.push(line);return lines;
}

export function drawProductLabel(ctx,w,h,content){
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#f5f1e7';ctx.fillRect(0,0,w,h);
  const scale=w/640,pad=36*scale,available=w-pad*2;
  ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#213d33';
  let lines=[],size;
  for(const candidate of[46,42,38]){
    size=candidate*scale;ctx.font=`500 ${size}px Archivo,Arial,sans-serif`;
    lines=linesFor(ctx,content.name,available);if(lines.length<=2)break;
  }
  if(lines.length>2){let last=lines[1];while(last&&ctx.measureText(last+'…').width>available)last=last.slice(0,-1);lines=[lines[0],last.trimEnd()+'…'];}
  for(let i=0;i<lines.length;i++)ctx.fillText(lines[i],pad,28*scale+i*size*1.16);
  ctx.fillStyle='#c9b58e';ctx.fillRect(pad,h*.6,available,1.5*scale);
  ctx.textBaseline='alphabetic';
  const bottom=h-29*scale,old=content.previousPrice;
  ctx.font=`400 ${38*scale}px Archivo,Arial,sans-serif`;
  const oldWidth=old?ctx.measureText(old).width:0;
  let priceSize=(content.price==='Hind lisamisel'?39:64)*scale;
  do{ctx.font=`600 ${priceSize}px Archivo,Arial,sans-serif`;if(ctx.measureText(content.price).width<=available-(old?oldWidth+24*scale:0))break;priceSize-=scale;}while(priceSize>20*scale);
  ctx.fillStyle='#213d33';ctx.fillText(content.price,pad,bottom);
  if(old){
    const x=w-pad-oldWidth;ctx.fillStyle='#777468';ctx.font=`400 ${38*scale}px Archivo,Arial,sans-serif`;ctx.fillText(old,x,bottom-3*scale);
    ctx.fillRect(x,bottom-16*scale,oldWidth,2*scale);
  }
}

// Update only changed caption canvases; a price edit never rebuilds the rooms.
export function createProductLabels({texture,picture,box,materials}){
  const labels=[];
  function draw(label){
    const content=productLabelContent(label.frame.product),key=JSON.stringify(content);
    if(label.key===key)return false;
    const canvas=label.map.image;drawProductLabel(canvas.getContext('2d'),canvas.width,canvas.height,content);
    label.map.needsUpdate=true;label.key=key;label.mesh.userData.label=content;return true;
  }
  return{
    add(frame){
      const {width,height,gap}=productLabelSize(frame.width),nx=Math.sin(frame.localRotation),nz=Math.cos(frame.localRotation);
      const y=frame.y-frame.height/2-.035-gap-height/2;
      box(frame.localX-nx*.05,y,frame.localZ-nz*.05,width,height,.02,materials.cornice,frame.localRotation);
      const map=texture(()=>{},640,256),mesh=picture(map,frame.localX-nx*.038,y,frame.localZ-nz*.038,width,height,frame.localRotation);
      mesh.material.transparent=false;mesh.name='Product label: '+frame.product.id;
      Object.assign(mesh.userData,{productLabel:true,productId:frame.product.id});
      const label={frame,map,mesh,key:null};labels.push(label);draw(label);
    },
    refresh(){let changed=false;for(const label of labels)if(draw(label))changed=true;return changed;},
  };
}
