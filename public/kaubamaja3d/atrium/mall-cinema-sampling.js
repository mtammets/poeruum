// Keep colour and depth from the same surface at both resampling steps:
// the supersampled camera plate and its projection onto moving 3D geometry.
// Filtering colour across an occluder while reading only one depth texel
// bakes its silhouette into the wall behind it as a thin ghost outline.
export const CINEMA_SAMPLING_GLSL=`
  float cinemaDistance(float depth){return .08*400./(400.-depth*(400.-.08));}
  vec4 cinemaSample(sampler2D colorImage,sampler2D depthImage,vec2 uv,float distance){
    ivec2 size=textureSize(colorImage,0);
    vec2 pixel=uv*vec2(size)-.5,f=fract(pixel);
    ivec2 base=ivec2(floor(pixel));
    float tolerance=max(.14,distance*.006)*.7,total=0.;vec3 color=vec3(0.);
    for(int y=0;y<2;y++)for(int x=0;x<2;x++){
      ivec2 tap=clamp(base+ivec2(x,y),ivec2(0),size-1);
      float sampleDistance=cinemaDistance(texelFetch(depthImage,tap,0).r);
      float weight=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)*step(abs(sampleDistance-distance),tolerance);
      color+=texelFetch(colorImage,tap,0).rgb*weight;total+=weight;
    }
    return vec4(color/max(total,.0001),total);
  }
`;
