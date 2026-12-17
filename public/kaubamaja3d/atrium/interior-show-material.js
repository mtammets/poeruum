import * as T from '../vendor/three.module.min.js';
import {LED_COVERAGE_GLSL} from './led-sampling.js';

export function createInteriorShowMaterial(metadata,maps,displayLevel){
 const [labelWidth,labelHeight]=metadata.labelSize;
 const rects=metadata.labels.map(r=>new T.Vector4(r.x/labelWidth,1-(r.y+r.height)/labelHeight,r.width/labelWidth,r.height/labelHeight));
 const rgb=hex=>new T.Vector3(...[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
 return new T.ShaderMaterial({transparent:true,side:T.FrontSide,depthWrite:false,toneMapped:false,
  // A transparent LED emits light; its dark pixels cannot shade the scenery.
  // Screen compositing retains highlights without additive clipping. Source
  // RGB already contains LED coverage, while the scene's alpha stays intact.
  blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcColorFactor,
  blendEquationAlpha:T.AddEquation,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
  uniforms:{displayLevel,time:{value:0},controls:{value:new T.Vector4()},acts:{value:new T.Vector4()},
   rooms:{value:maps.rooms},detail:{value:maps.detail},city:{value:maps.city},invitation:{value:maps.invitation},labels:{value:maps.labels},logo:{value:maps.logo},
   brandGreen:{value:rgb(metadata.brand.green)},brandYellow:{value:rgb(metadata.brand.yellow)},brandDark:{value:rgb(metadata.brand.paper)},
   labelRects:{value:rects},labelAspects:{value:metadata.labels.map(r=>r.aspect)},grid:{value:new T.Vector2(metadata.composition.perimeter*20,115)}},
  vertexShader:'attribute vec4 wall;varying vec2 vUv;varying vec4 vWall;void main(){vUv=uv;vWall=wall;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
   uniform float displayLevel;uniform float time;uniform vec4 controls;uniform vec4 acts;
   uniform sampler2D rooms;uniform sampler2D detail;uniform sampler2D city;uniform sampler2D invitation;uniform sampler2D labels;uniform sampler2D logo;
   uniform vec4 labelRects[7];uniform float labelAspects[7];uniform vec2 grid;uniform vec3 brandGreen;uniform vec3 brandYellow;uniform vec3 brandDark;
   varying vec2 vUv;varying vec4 vWall;
   ${LED_COVERAGE_GLSL}
   vec2 atlas(vec2 uv){
    float u=fract(uv.x),tile=floor(u*${metadata.tiles}.);
    vec2 cell=vec2(mod(tile,${metadata.columns}.),${metadata.rows-1}.-floor(tile/${metadata.columns}.));
    return (cell*vec2(${metadata.tileWidth+metadata.gutter*2}.,${metadata.height+metadata.gutter*2}.)+vec2(${metadata.gutter}.)+vec2(fract(u*${metadata.tiles}.)*${metadata.tileWidth}.,clamp(uv.y,0.,1.)*${metadata.height}.))/vec2(${metadata.atlasWidth}.,${metadata.atlasHeight}.);
   }
   float inside(vec2 p){return step(0.,p.x)*step(p.x,1.)*step(0.,p.y)*step(p.y,1.);}
   vec4 lettering(vec2 q,int index,float width,vec2 center){
    float height=width/labelAspects[index];vec2 p=(q-center)/vec2(width,height)+.5;
    vec4 r=labelRects[index];vec4 ink=texture2D(labels,r.xy+clamp(p,0.,1.)*r.zw);ink.a*=inside(p);return ink;
   }
   vec3 over(vec3 background,vec4 foreground){return mix(background,foreground.rgb,foreground.a);}
   vec3 linearColor(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
   vec4 brandMark(vec2 q,vec2 center,float size,float reveal){
    vec2 p=(q-center)/size+.5;vec3 mask=texture2D(logo,clamp(p,0.,1.)).rgb;
    float trace=smoothstep(mask.g-.015,mask.g+.015,reveal);
    return vec4(mix(brandGreen,brandYellow,mask.r*(.08+.92*trace)),mask.b*inside(p));
   }
   void main(){
    vec2 q=vec2((vWall.x-.5)*vWall.z,vUv.y-.5);
    vec3 guide=texture2D(detail,atlas(vUv)).rgb;
    float trace=guide.g*smoothstep(guide.b-.025,guide.b+.025,controls.x*1.06);
    float zoom=1.+controls.z*.12,wallSpan=vWall.z*${(metadata.composition.zones[0].length/metadata.composition.zones[0].aspect/metadata.composition.perimeter).toFixed(12)};
    vec2 roomUv=vec2(vUv.x+(vWall.x-.5)*(1./zoom-1.)*wallSpan,(vUv.y-.5)/zoom+.5);
    roomUv+=vec2((guide.r-.45)*.0017*controls.z,(guide.r-.45)*.022*controls.z);
    vec3 room=texture2D(rooms,atlas(roomUv)).rgb;
    room=mix(vec3(dot(room,vec3(.2126,.7152,.0722))),room,.72);
    float painted=smoothstep(vWall.x*.19-.06,vWall.x*.19+.14,controls.y*1.23);
    if(controls.y<.001)painted=0.;if(controls.y>.999)painted=1.;
    vec3 sketch=mix(vec3(.055,.13,.105),vec3(.86,.82,.70),trace);
    vec3 color=mix(sketch,room,painted);
    float contentAlpha=mix(.12+trace*.62,.64,painted);
    // The occupied gallery opens into a vacant architectural room. Its back
    // wall provides the copy's negative space without a floating banner.
    vec2 copyQ=q-vec2(0.,.04);
    float width=min(vWall.z*.87,5.6),copyEligible=step(1.70,vWall.z)*vWall.w;
    if(controls.w>0.&&acts.x<1.){
     vec3 vacant=texture2D(invitation,atlas(roomUv)).rgb;
     // The room itself is dark artwork; retain its depth behind the white copy.
     color=mix(color,vacant*.72+brandDark*.10,controls.w);
     vec2 travel=vec2(0.,(1.-controls.w)*.22);
     vec4 first=lettering(copyQ,0,min(width*.82,labelAspects[0]*.28),vec2(0.,.17)+travel),second=lettering(copyQ,1,min(width*.90,labelAspects[1]*.22),vec2(0.,-.17)+travel);
     first.a*=controls.w*copyEligible;second.a*=controls.w*copyEligible;
     color=over(over(color,first),second);
    }
    // One quiet brand field, a true oversized logo and a single typographic
    // lockup. The bag draws once, then settles beside the message and holds.
    vec3 brand=mix(brandDark,brandGreen,.13*clamp(.65-q.y,0.,1.));
    if(copyEligible>0.){
     float settle=smoothstep(19.2,20.6,time),reveal=smoothstep(18.25,20.0,time);
     vec2 markCenter=vec2(-width*.28*settle,.045);
     brand=over(brand,brandMark(copyQ,markCenter,mix(.72,.60,settle),reveal));
     vec4 wordmark=lettering(copyQ,6,labelAspects[6]*.070,markCenter+vec2(0.,-.405));
     wordmark.a*=smoothstep(19.5,20.4,time);brand=over(brand,wordmark);
     float copyIn=smoothstep(20.25,21.0,time),copyWidth=width*.63;
     float window=step(-.28,copyQ.y)*step(copyQ.y,.43);
     vec2 center=vec2(width*.15,.055),entry=vec2((1.-copyIn)*.24,acts.y*.95);
     vec4 first=lettering(copyQ,2,min(copyWidth,labelAspects[2]*.27),center+vec2(0.,.16)+entry);
     vec4 second=lettering(copyQ,3,min(copyWidth,labelAspects[3]*.27),center+vec2(0.,-.17)+entry);
     first.a*=copyIn*window;second.a*=copyIn*window;
     vec4 open=lettering(copyQ,4,min(copyWidth,labelAspects[4]*.34),center+vec2(0.,-(1.-acts.y)*.95+acts.z*.95));
     vec4 address=lettering(copyQ,5,min(copyWidth,labelAspects[5]*.22),center+vec2(0.,-(1.-acts.z)*.95));
     open.a*=window;address.a*=window;brand=over(over(over(over(brand,first),second),open),address);
     vec4 footer=lettering(copyQ,5,min(copyWidth*.6,labelAspects[5]*.058),vec2(center.x,-.36));
     footer.a*=copyIn*(1.-acts.z);brand=over(brand,footer);
    }
    color=mix(color,brand,acts.x);contentAlpha=mix(contentAlpha,.66,acts.x);
    vec2 cityUv=vec2(vUv.x+max(0.,time-31.)*.0015,vUv.y);
    vec3 skyline=texture2D(city,atlas(cityUv)).rgb;
    // A slow waterfront glide, with a handful of steady moving light trails.
    float lane=exp(-pow((vUv.y-.045)*180.,2.));float car=pow(max(0.,1.-abs(fract(vUv.x*180.-time*.12)-.5)*12.),3.);
    skyline+=vec3(.38,.28,.13)*lane*car;
    float cityReveal=smoothstep(vWall.x*.26-.05,vWall.x*.26+.24,acts.w*1.3);
    if(acts.w<.001)cityReveal=0.;if(acts.w>.999)cityReveal=1.;
    color=mix(color,skyline,cityReveal);
    float dots=ledCoverage(vUv,grid),alpha=min(.86,dots*contentAlpha/.45364598)*displayLevel;
    // Decode the artwork before deriving emitted light: a dark painted wall
    // contributes very little light instead of becoming an opaque grey sheet.
    // Continuous mapping avoids a colour-key cutoff on moving edges and fades.
    vec3 emission=vec3(1.)-exp(-linearColor(clamp(color,0.,1.))*3.);
    gl_FragColor=vec4(emission*alpha,0.);
   }`,
 });
}
