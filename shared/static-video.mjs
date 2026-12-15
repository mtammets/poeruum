import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';

// Used only for versioned facade films. Safari requests byte ranges, and each
// viewer can cache the file instead of downloading it on every loop or visit.
export async function serveStaticVideo(req,res,file,info){
  const size=info.size,etag=`"${size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  res.setHeader('Content-Type','video/mp4');res.setHeader('Accept-Ranges','bytes');
  res.setHeader('Cache-Control','public, max-age=31536000, immutable');res.setHeader('ETag',etag);
  res.setHeader('Last-Modified',info.mtime.toUTCString());
  if(req.headers['if-none-match']===etag){res.writeHead(304).end();return;}
  let start=0,end=size-1,status=200;
  const range=req.method==='GET'&&(!req.headers['if-range']||req.headers['if-range']===etag)?req.headers.range:null;
  if(range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(!match||(!match[1]&&!match[2])){res.setHeader('Content-Range',`bytes */${size}`);res.writeHead(416).end();return;}
    if(!match[1]){const suffix=Number(match[2]);start=Math.max(0,size-suffix);}
    else{start=Number(match[1]);end=match[2]?Math.min(end,Number(match[2])):end;}
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end){res.setHeader('Content-Range',`bytes */${size}`);res.writeHead(416).end();return;}
    status=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);
  }
  res.setHeader('Content-Length',end-start+1);res.writeHead(status);
  if(req.method==='HEAD'){res.end();return;}
  await pipeline(createReadStream(file,{start,end}),res).catch(()=>{res.destroy();});
}
