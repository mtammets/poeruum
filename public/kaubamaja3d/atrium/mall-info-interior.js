export function buildInfoDesk(info,walls,{box,round,cyl,picture,texture}){
  if(!info)return;
  // An open public service area: its outside walls close the building, while
  // the atrium and both adjoining passages have no storefront or glazing.
  for(const w of walls.filter(w=>w.shopId===info.id)){
    const length=w.end-w.start,x=w.axis==='x'?(w.start+w.end)/2:w.line,z=w.axis==='x'?w.line:(w.start+w.end)/2,angle=w.axis==='x'?0:Math.PI/2;
    box(x,2.65,z,length,5.15,.22,'#8e8067',angle);
    box(x+w.nx*.15,.35,z+w.nz*.15,length,.42,.06,'walnut',angle);
    box(x+w.nx*.18,4.87,z+w.nz*.18,length,.2,.24,'walnut',angle);
    box(x+w.nx*.27,4.73,z+w.nz*.27,length-.2,.045,.12,'cream',angle);
  }
  // Recessed timber and a quiet illuminated sign tie the desk to the mall.
  round(6,2.9,-15.08,6.1,3.55,.16,'ink',.07);
  for(let x=3.12;x<9;x+=.24)box(x,2.9,-14.97,.055,3.25,.04,'walnut');
  const sign=texture((ctx,w,h)=>{ctx.fillStyle='#f4d8a1';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='650 135px Archivo,Arial';ctx.letterSpacing='12px';ctx.fillText('INFO',w/2,h/2);},1024,256);
  picture(sign,6,3.55,-14.91,3.55,.89);
  const {counter:r}=info,x=(r.x0+r.x1)/2,z=(r.z0+r.z1)/2,w=r.x1-r.x0,d=r.z1-r.z0;
  round(x,.21,z,w-.25,.25,d-.18,'ink',.07);
  round(x,.65,z,w-.12,.78,d-.08,'walnut',.12);
  round(x,.72,z+.035,w-.08,.68,d-.07,'ink',.12);
  box(x,.34,r.z1+.006,w-.4,.025,.02,'brass');
  round(x,1.095,z,w, .15,d,'#b3a78c',.09);
  // A screen and a small task light leave the service surface mostly clear.
  round(5.6,1.19,-11.6,.65,.055,.4,'dark',.03);
  box(5.6,1.43,-11.68,.055,.43,.055,'steel');
  round(5.6,1.66,-11.71,.78,.49,.055,'ink',.025);
  box(5.6,1.66,-11.746,.67,.38,.012,'#41594f');
  cyl(4.05,1.19,-11.35,.17,.045,'brass');cyl(4.05,1.47,-11.35,.025,.55,'brass');cyl(4.05,1.76,-11.35,.24,.14,'cream');
  round(7.25,1.19,-11.22,.42,.035,.3,'ivory',.015);
}
