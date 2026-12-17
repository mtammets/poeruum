import {buildShopFascia,shopSignFaces,SHOP_GLASS_TOP,SHOP_JAMB_WIDTH} from './mall-shopfront.js';
import {buildFinishedWall} from './mall-shop-fitout.js';

// Geometry uses the same footprints and furniture obstacles as navigation.
export function buildCornerShop(shop,{box,round,cyl,glassPanel,surface,materials}){
  const b=(x,y,z,w,h,d,c,angle=0)=>box(x-shop.x,y,z-shop.z,w,h,d,c,angle);
  const r=(x,y,z,w,h,d,c,radius=.05,angle=0)=>round(x-shop.x,y,z-shop.z,w,h,d,c,radius,angle);
  surface(null,null);
  for(const rect of shop.corner.rectangles){
    const x=(rect.x0+rect.x1)/2,z=(rect.z0+rect.z1)/2,w=rect.x1-rect.x0,d=rect.z1-rect.z0;
    b(x,-.12,z,w,.42,d,'dark');b(x,.11,z,w,.06,d,shop.status==='open'?materials.floor:'wood');
    if(shop.status!=='open'){
      for(let p=rect.z0+.2;p<rect.z1;p+=.4)b(x,.145,p,w-.12,.008,.012,'walnut');
      for(let p=rect.z0+.4;p<rect.z1;p+=1.6)for(let q=rect.x0+.6;q<rect.x1-.1;q+=1.8)b(q,.147,p,.012,.008,.4,'walnut');
    }
  }
  for(const wall of shop.corner.walls){
    const length=wall.end-wall.start,x=wall.axis==='x'?(wall.start+wall.end)/2:wall.line,z=wall.axis==='x'?wall.line:(wall.start+wall.end)/2,angle=wall.axis==='x'?0:Math.PI/2;
    surface(wall.glass?'facade':'wall',wall.normal);
    if(!wall.glass){
      if(shop.status==='open')buildFinishedWall({x,z,length,normal:wall.normal,
        trimStart:wall.axis==='x'?.122:.06,trimEnd:wall.axis==='x'?.06:.122,joinEnd:wall.axis==='z'},{box:b,materials});
      else{
        b(x,2.65,z,length,5.15,.22,'#8e8067',angle);
        b(x+wall.normal[0]*.15,.37,z+wall.normal[1]*.15,length,.43,.06,'walnut',angle);
        b(x+wall.normal[0]*.18,4.9,z+wall.normal[1]*.18,length,.2,.24,'walnut',angle);
        b(x+wall.normal[0]*.28,4.78,z+wall.normal[1]*.28,length-.2,.045,.12,'cream',angle);
      }
    }else{
      const paneH=wall.fullHeight?4.35:SHOP_GLASS_TOP-.315,paneY=wall.fullHeight?2.515:(SHOP_GLASS_TOP+.315)/2,postH=wall.fullHeight?4.55:paneH+.18;
      b(x,.2,z,length,.16,.22,'ink',angle);b(x,.295,z,length,.035,.23,'brass',angle);
      if(wall.fullHeight){b(x,4.99,z,length,.58,.5,'ink',angle);b(x,4.66,z+.02,length,.045,.06,'cream',angle);}
      const bays=Math.max(1,Math.ceil(length/2.5)),span=length/bays;
      for(let i=0;i<=bays;i++){
        const p=wall.start+i*span,px=wall.axis==='x'?p:wall.line,pz=wall.axis==='x'?wall.line:p;
        b(px,paneY,pz,SHOP_JAMB_WIDTH,postH,SHOP_JAMB_WIDTH,'ink');
        if(i<bays){const mid=p+span/2;glassPanel((wall.axis==='x'?mid:wall.line)-shop.x,paneY,(wall.axis==='x'?wall.line:mid)-shop.z,span-.11,paneH,angle,'side');}
      }
    }
  }
  for(const face of shopSignFaces(shop)){
    surface('facade',[Math.sin(face.angle),Math.cos(face.angle)]);
    buildShopFascia(face,{box:b,round:r});
  }
  surface(null,null);
  for(const fixture of shop.corner.fixtures){
    const x=(fixture.x0+fixture.x1)/2,z=(fixture.z0+fixture.z1)/2,w=fixture.x1-fixture.x0,d=fixture.z1-fixture.z0,height=fixture.counter?1.12:.84;
    r(x,.22,z,w-.16,.28,d-.16,'ink');r(x,height/2+.07,z,w-.06,height-.22,d-.06,'walnut');
    r(x,height,z,w,.1,d,'#9b8c70');b(x,height+.06,z,w-.12,.02,d-.12,'#b3a78c');
    // A few quiet ceramic forms leave the photographs and people dominant.
    if(!fixture.counter)for(const [i,t] of[-.28,.25].entries()){
      const px=x+(w>d?t*w:0),pz=z+(d>w?t*d:0),radius=i?.17:.23,h=i?.48:.3;
      cyl(px-shop.x,height+.08+h/2,pz-shop.z,radius,h,i?'#c6bca5':'#687768');
      cyl(px-shop.x,height+.08+h,pz-shop.z,radius*.73,.015,'#453f34');
    }
  }
}
