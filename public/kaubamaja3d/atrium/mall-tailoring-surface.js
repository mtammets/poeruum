import * as T from '../vendor/three.module.min.js';

// Fitting fabric uses thousands of horizontal rays against an unchanging body.
// Keep the exact triangles, but test only those crossing the ray's height.
// Other ray directions retain Three's complete intersection implementation.
export class TailoringSurface extends T.Mesh {
  constructor(geometry,material){
    super(geometry,material);
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    this.bottom=geometry.boundingBox.min.y;
    this.height=geometry.boundingBox.max.y-this.bottom;
    this.bands=[];this.localRay=new T.Ray();this.inverse=new T.Matrix4();
    if(!(this.height>0))return;
    const position=geometry.attributes.position,index=geometry.index,count=index?.count??position.count;
    const groups=Array.from({length:32},()=>({indices:[],faces:[]}));
    const band=y=>Math.max(0,Math.min(31,Math.floor((y-this.bottom)/this.height*32)));
    for(let i=0;i<count;i+=3){
      const vertices=[0,1,2].map(n=>index?index.getX(i+n):i+n),ys=vertices.map(n=>position.getY(n));
      const first=band(Math.min(...ys)-1e-7),last=band(Math.max(...ys)+1e-7);
      for(let b=first;b<=last;b++){groups[b].indices.push(...vertices);groups[b].faces.push(i/3);}
    }
    this.bands=groups.map(group=>{
      const slice=new T.BufferGeometry();
      for(const [name,attribute]of Object.entries(geometry.attributes))slice.setAttribute(name,attribute);
      slice.setIndex(group.indices);slice.boundingBox=geometry.boundingBox;slice.boundingSphere=geometry.boundingSphere;
      return{mesh:new T.Mesh(slice,material),faces:group.faces};
    });
  }
  raycast(raycaster,hits){
    this.localRay.copy(raycaster.ray).applyMatrix4(this.inverse.copy(this.matrixWorld).invert());
    if(!this.bands.length||this.localRay.direction.y!==0){super.raycast(raycaster,hits);return;}
    const fraction=(this.localRay.origin.y-this.bottom)/this.height;
    if(fraction<0||fraction>1)return;
    const band=this.bands[Math.min(31,Math.floor(fraction*32))],start=hits.length;
    band.mesh.matrixWorld.copy(this.matrixWorld);band.mesh.material=this.material;
    band.mesh.raycast(raycaster,hits);
    for(let i=start;i<hits.length;i++){hits[i].object=this;hits[i].faceIndex=band.faces[hits[i].faceIndex];}
  }
  // The caller owns the source geometry and material; only our indices are temporary.
  dispose(){for(const band of this.bands)band.mesh.geometry.dispose();this.bands=[];}
}
