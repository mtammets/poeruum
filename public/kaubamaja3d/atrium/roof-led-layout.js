import {roofStructure} from './mall-roof-layout.js';

// The outside display uses only the main roof's real glass apertures.
// The cafe's raised roof and all of its vertical glazing are separate glass.
export function roofLedLayout(layout){
  const roof=roofStructure(layout);
  return{panes:roof.panes,height:roof.glassHeight+.006,bounds:roof.bounds,
    brand:{x0:-18.2,x1:18.2,z0:-10.4,z1:10.6},excludedCafe:roof.atrium};
}
