// Resolve individual LEDs only when both axes have enough screen pixels.
// Below that scale use their area coverage, rather than a shimmering dot grid.
export const LED_COVERAGE_GLSL=`
  float ledCoverage(vec2 uv,vec2 pitch){
    vec2 coordinates=uv*pitch;
    vec2 footprint=fwidth(coordinates);
    float span=max(footprint.x,footprint.y);
    float detail=1.-smoothstep(.20,.42,span);
    const float area=.45364598;
    if(detail<=.001)return area;
    float radius=length(fract(coordinates)-.5);
    float edge=max(.006,span*.5);
    float dots=1.-smoothstep(.38-edge,.38+edge,radius);
    return mix(area,dots,detail);
  }
`;
export const LED_SAMPLING_GLSL=`${LED_COVERAGE_GLSL}
  // Four spatial samples suppress crawling lines in minified video. The
  // caller maps each tap into the atlas, so neighbouring tiles cannot bleed.
  vec4 filteredLedFilm(vec2 uv,vec2 filmSize){
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    float span=max(length(dx*filmSize),length(dy*filmSize));
    if(span<=1.)return sampleLedFilm(uv);
    float radius=.33*smoothstep(1.,2.5,span);
    dx*=radius;dy*=radius;
    return .25*(sampleLedFilm(uv-dx-dy)+sampleLedFilm(uv+dx-dy)
      +sampleLedFilm(uv-dx+dy)+sampleLedFilm(uv+dx+dy));
  }
`;
