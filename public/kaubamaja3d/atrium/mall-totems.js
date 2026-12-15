import * as T from '../vendor/three.module.min.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';
import {TOTEM_SIZE as size,TOTEM_BASE_SIZE as base,TOTEM_SCALE,TOTEM_SECONDS} from './totem-data.js';
import {createTotemArtwork,totemMotion,TOTEM_CAMPAIGNS,TOTEM_ADDRESS,TOTEM_BRAND} from './totem-campaign.js';
import {createTotemMaterial} from './totem-material.js';

export function buildTotemFrames(layout,{round}){
  for(const t of layout.totems){
    const part=(x,y,z,w,h,d,color,r=.025)=>round(t.x+(Math.cos(t.angle)*x+Math.sin(t.angle)*z)*TOTEM_SCALE,y*TOTEM_SCALE,t.z+(-Math.sin(t.angle)*x+Math.cos(t.angle)*z)*TOTEM_SCALE,w*TOTEM_SCALE,h*TOTEM_SCALE,d*TOTEM_SCALE,color,r*TOTEM_SCALE,t.angle);
    part(0,.045,0,base.baseWidth,.09,base.baseDepth,'ink');
    part(0,.095,0,base.baseWidth-.045,.025,base.baseDepth-.045,'brass',.012);
    part(0,.97,0,base.width,1.76,base.depth,'ink',.055);
    for(const side of[-1,1]){
      part(0,.97,side*.098,base.width-.035,1.71,.025,'brass',.04);
      part(0,.97,side*.113,base.width-.065,1.68,.016,'ink',.035);
      part(0,base.screenY,side*.125,base.screenWidth+.025,base.screenHeight+.025,.018,'dark',.025);
      part(0,.25,side*.125,.22,.012,.014,'brass',.005);
    }
  }
}

export async function createTotemScreens(stage,layout){
  const artwork=await createTotemArtwork({width:stage.quality.posterWidth}),{width,height}=artwork.base;
  const surface=createTotemMaterial(artwork,{mipmaps:true,anisotropy:Math.min(4,stage.renderer.capabilities.getMaxAnisotropy())});
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  let currentRound=0,transitions=0,disposed=false;
  const parts=[];
  for(const t of layout.totems)for(const back of[false,true]){
    const angle=t.angle+(back?Math.PI:0),g=new T.PlaneGeometry(size.screenWidth,size.screenHeight);
    g.rotateY(angle);g.translate(t.x+Math.sin(angle)*.137*TOTEM_SCALE,size.screenY,t.z+Math.cos(angle)*.137*TOTEM_SCALE);parts.push(g);
  }
  const geometry=mergeGeometries(parts,false);parts.forEach(p=>p.dispose());
  // Keep the screen in front of its cached backing when the camera crop moves.
  // The slope bias compensates for sampling depth from the static image.
  const material=surface.material;
  const mesh=new T.Mesh(geometry,material);mesh.name='LED totem screens';mesh.frustumCulled=false;stage.life.add(mesh);
  let motion=totemMotion(2,preference.matches);surface.update(motion);
  // Start with a legible complete message. All eight faces share this clock.
  function update(seconds=0){
    if(disposed)return;
    motion=totemMotion(seconds+2,preference.matches);surface.update(motion);
    if(motion.round!==currentRound){currentRound=motion.round;transitions++;}
  }
  return{update,get state(){const card=TOTEM_CAMPAIGNS[motion.index];return{count:layout.totems.length,faces:layout.totems.length*2,drawCalls:1,scale:TOTEM_SCALE,height:size.height,screenArea:size.screenWidth*size.screenHeight,round:currentRound,transitions,transitioning:motion.transitioning,texture:[width,height],textureVersions:surface.textures.map(t=>t.version),animated:true,reducedMotion:preference.matches,cycleSeconds:TOTEM_SECONDS*TOTEM_CAMPAIGNS.length,brand:TOTEM_BRAND,motion:{...motion},campaign:card.id,message:card.lines.join(' '),address:TOTEM_ADDRESS,screens:layout.totems.map(t=>({id:t.id,x:t.x,z:t.z,angle:t.angle,outside:!!t.outside,storeId:null,productId:null}))};},
    dispose(){disposed=true;stage.life.remove(mesh);geometry.dispose();surface.dispose();}};
}
