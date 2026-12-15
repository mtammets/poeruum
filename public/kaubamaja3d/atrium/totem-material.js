import * as T from '../vendor/three.module.min.js';
import {TOTEM_BRAND} from './totem-campaign.js';

// Three immutable textures, one draw call for every face. Animation changes
// uniforms only: no canvas redraws, video decoding, texture uploads or rebakes.
export function createTotemMaterial(artwork,{mipmaps=false,anisotropy=1}={}){
  const textures=[artwork.base,artwork.messages,artwork.logo].map((canvas,i)=>{
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=i?T.NoColorSpace:T.SRGBColorSpace;
    texture.generateMipmaps=mipmaps;texture.minFilter=mipmaps?T.LinearMipmapLinearFilter:T.LinearFilter;
    texture.magFilter=T.LinearFilter;texture.anisotropy=anisotropy;return texture;
  });
  const logo=artwork.layout.logo;
  const uniforms={
    totemMessages:{value:textures[1]},totemLogo:{value:textures[2]},
    totemMotion:{value:new T.Vector4(0,1,0,1)},totemPanel:{value:0},
    totemInk:{value:new T.Color(TOTEM_BRAND.ink)},totemYellow:{value:new T.Color(TOTEM_BRAND.yellow)},totemPanelColor:{value:new T.Color(TOTEM_BRAND.panel)},
    totemLogoRect:{value:new T.Vector4(logo.x/artwork.base.width,logo.y/artwork.base.height,logo.size/artwork.base.width,logo.size/artwork.base.height)},
  };
  const material=new T.MeshBasicMaterial({map:textures[0],toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_pars_fragment>',`#include <map_pars_fragment>
      uniform sampler2D totemMessages;
      uniform sampler2D totemLogo;
      uniform vec4 totemMotion;
      uniform float totemPanel;
      uniform vec3 totemInk;
      uniform vec3 totemYellow;
      uniform vec3 totemPanelColor;
      uniform vec4 totemLogoRect;
    `).replace('#include <map_fragment>',`
      vec2 poster=vec2(vMapUv.x,1.0-vMapUv.y);
      vec3 colour=texture2D(map,vMapUv).rgb;
      float panelWidth=.48*(.03+.70*totemPanel);
      float panel=(1.0-smoothstep(panelWidth-.002,panelWidth+.002,poster.x))+smoothstep(1.0-panelWidth-.002,1.0-panelWidth+.002,poster.x);
      // The opening panels sit behind all lettering and the brand mark.
      float outsideLogo=step(poster.y,totemLogoRect.y)+step(totemLogoRect.y+totemLogoRect.w,poster.y)+step(poster.x,totemLogoRect.x)+step(totemLogoRect.x+totemLogoRect.z,poster.x);
      colour=mix(colour,totemPanelColor,clamp(panel,0.0,1.0)*(.3+.46*totemPanel)*step(.5,outsideLogo));
      float copyMask=step(.24,poster.y)*step(poster.y,.66);
      vec3 message=texture2D(totemMessages,vMapUv+vec2(0.0,totemMotion.z*copyMask)).rgb;
      colour=mix(colour,totemInk,max(message.b,mix(message.r,message.g,totemMotion.x)*totemMotion.y*copyMask));
      vec2 logoUv=(poster-totemLogoRect.xy)/totemLogoRect.zw;
      if(logoUv.x>=0.0&&logoUv.x<=1.0&&logoUv.y>=0.0&&logoUv.y<=1.0){
        vec2 line=texture2D(totemLogo,vec2(logoUv.x,1.0-logoUv.y)).rg;
        float trace=smoothstep(line.g-.025,line.g+.025,totemMotion.w);
        colour=mix(colour,totemYellow,line.r*(.28+.72*trace));
      }
      diffuseColor*=vec4(colour,1.0);
    `);
  };
  material.customProgramCacheKey=()=> 'poeruum-totem-opening-v1';
  return{material,textures,
    update(motion){uniforms.totemMotion.value.set(motion.index,motion.visibility,motion.offset,motion.reveal);uniforms.totemPanel.value=motion.panel;},
    dispose(){material.dispose();textures.forEach(t=>{t.dispose();t.image.width=t.image.height=0;});},
  };
}
