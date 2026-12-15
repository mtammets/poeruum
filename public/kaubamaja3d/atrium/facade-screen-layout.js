import {UPPER_BASE,UPPER_TOP} from './mall-upper-level.js';

// Match the actual perimeter glass, including its frame reveals.
export const FACADE_SCREEN={width:24.3,height:UPPER_TOP-UPPER_BASE-.22,y:(UPPER_BASE+UPPER_TOP)/2-.025,glassInset:.08};
export function facadeScreenBounds(entrance){
  return{x:entrance.x||0,y:FACADE_SCREEN.y,z:entrance.z-FACADE_SCREEN.glassInset,
    width:FACADE_SCREEN.width,height:FACADE_SCREEN.height};
}
