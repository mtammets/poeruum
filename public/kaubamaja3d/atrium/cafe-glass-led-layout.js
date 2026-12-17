import {exteriorGlassLayout} from './exterior-glass-layout.js';

// The cafe-only layout remains available for isolated component checks.
export function cafeGlassLedLayout(layout){
  const plan=exteriorGlassLayout(layout);return{...plan,panes:plan.panes.filter(p=>p.cafe)};
}
