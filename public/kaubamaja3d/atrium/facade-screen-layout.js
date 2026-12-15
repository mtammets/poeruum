export const FACADE_SCREEN={width:24.3,height:3.4,y:9.2,glassInset:.08};
export function facadeScreenBounds(entrance){
  return{x:entrance.x||0,y:FACADE_SCREEN.y,z:entrance.z-FACADE_SCREEN.glassInset,
    width:FACADE_SCREEN.width,height:FACADE_SCREEN.height};
}
