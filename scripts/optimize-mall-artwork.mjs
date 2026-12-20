import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {INTERIOR_SHOW_VERSION} from '../public/kaubamaja3d/atrium/interior-show-program.js';

const run=promisify(execFile);

// Generated files are checked in: cwebp is only needed when artwork changes.
// RGB/alpha masks must remain lossless; their channels drive the LED shader.
export async function optimizeMallArtwork(){
  const base=new URL(`../public/kaubamaja3d/atrium/media/${INTERIOR_SHOW_VERSION}/`,import.meta.url);
  const masks=new Set(['detail','labels','logo']);
  let original=0,desktop=0,mobile=0;
  for(const name of['rooms','detail','city','invitation','labels','logo']){
    const source=fileURLToPath(new URL(`${name}.png`,base)),png=await readFile(source);
    original+=png.length;
    for(const small of[false,true]){
      const target=fileURLToPath(new URL(`${name}${small?'-small':''}.webp`,base));
      const resize=small?['-resize',String(Math.round(png.readUInt32BE(16)/2)),String(Math.round(png.readUInt32BE(20)/2))]:[];
      const encoding=masks.has(name)?['-lossless','-exact','-z','6']:['-q','92','-m','6','-sharp_yuv'];
      await run('cwebp',['-quiet',...encoding,...resize,source,'-o',target]);
      const {size}=await stat(target);if(small)mobile+=size;else desktop+=size;
    }
  }
  console.log(JSON.stringify({artwork:INTERIOR_SHOW_VERSION,bytes:{original,desktop,mobile}}));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await optimizeMallArtwork();
