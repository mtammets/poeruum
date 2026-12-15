// Own every color/depth target, including unfinished and retained resize views.
// Bytes are the logical RGBA8 + depth allocation, not total browser GPU memory.
export class FrameTargets{
  constructor({budget,create,destroy,maxViews=16}){
    this.budget=budget;this.create=create;this.destroy=destroy;this.maxViews=maxViews;
    this.owned=new Map();this.spares=[];this.bytes=0;this.peak=0;this.evictions=0;
  }
  release(target){
    if(!this.owned.has(target))return;
    this.bytes-=this.owned.get(target);this.owned.delete(target);
    this.spares=this.spares.filter(t=>t!==target);this.destroy(target);
  }
  recycle(target){
    if(!this.owned.has(target)||this.spares.includes(target))return;
    this.spares.push(target);
    while(this.spares.length>1)this.release(this.spares[0]);
  }
  clear(keep=null){for(const target of this.owned.keys())if(target!==keep)this.release(target);this.spares=this.spares.filter(t=>t===keep);}
  take(width,height,entries,pinned=new Set()){
    const bytes=width*height*8;
    if(bytes>this.budget)return null;
    let spare=this.spares.find(t=>t.width===width&&t.height===height);
    for(const target of [...this.spares])if(target!==spare)this.release(target);
    const candidates=[...entries].filter(([,e])=>!pinned.has(e.target)).sort((a,b)=>{
      const reserved=id=>/^(entry:|atrium:)/.test(id)?1:0;
      return reserved(a[0])-reserved(b[0])||a[1].used-b[1].used;
    });
    while(this.bytes+(spare?0:bytes)>this.budget||entries.size>=this.maxViews){
      const victim=candidates.shift();if(!victim)return null;
      entries.delete(victim[0]);this.release(victim[1].target);this.evictions++;
    }
    if(spare){this.spares=this.spares.filter(t=>t!==spare);return spare;}
    spare=this.create(width,height);this.owned.set(spare,bytes);this.bytes+=bytes;this.peak=Math.max(this.peak,this.bytes);return spare;
  }
  get diagnostics(){return{bytes:this.bytes,budget:this.budget,peakBytes:this.peak,targets:this.owned.size,evictions:this.evictions};}
}
