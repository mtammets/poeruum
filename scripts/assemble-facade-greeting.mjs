import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const out='output/facade-holiday-20261216',assets='public/kaubamaja3d/atrium/media';
const original=`${assets}/christmas-facade-v4.mp4`,master=`${out}/holiday-greeting-master.mp4`,destination=`${assets}/christmas-facade-v6.mp4`;
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex'),before=sha256(await readFile(original));
await mkdir(assets,{recursive:true});
async function encode(args){const child=spawn('ffmpeg',['-y','-loglevel','error',...args],{stdio:'inherit'});if((await once(child,'close'))[0]!==0)throw Error('Film assembly failed');}
// The village has an opening camera cut at 0.4 s. Start the return dissolve
// after that cut, then join the next original frame at 1.6 s across the loop.
await encode(['-i',original,'-i',master,'-filter_complex',
  '[0:v]fps=30,settb=AVTB,split[old0][old1];[old0]trim=start=1.6,setpts=PTS-STARTPTS[body];[old1]trim=start=0.4:end=1.6,setpts=PTS-STARTPTS[head];'+
  '[1:v]scale=1280:302:flags=lanczos,fps=30,setsar=1,settb=AVTB,setpts=PTS-STARTPTS[greeting];'+
  '[body][greeting]xfade=transition=fade:duration=1.2:offset=48.6[mix];[mix][head]xfade=transition=fade:duration=1.2:offset=71.4,format=yuv420p[v]',
  '-map','[v]','-an','-c:v','libx264','-preset','slow','-crf','21','-maxrate','2200k','-bufsize','4400k','-threads','4',
  '-profile:v','high','-level','3.1','-g','60','-bf','2','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',destination]);
// Match the opening village frame so first playback does not jump from a
// dark greeting poster to the bright winter scene while the decoder starts.
await encode(['-ss','0','-i',destination,'-frames:v','1',`${assets}/christmas-facade-v6.png`]);
const after=sha256(await readFile(original));if(before!==after)throw Error('The original village film changed');
await writeFile(`${out}/program.json`,JSON.stringify({source:'christmas-facade-v6',seconds:72.6,fps:30,width:1280,height:302,silent:true,
  original:{source:'christmas-facade-v4',sha256:before,unchanged:true,openingCutSkipped:.4},greeting:{title:'Häid pühi!',subtitle:'Rõõmu igasse hetke.',seconds:24,startsAt:48.6,fullyVisibleAt:49.8},
  transitions:{seconds:1.2,intoGreeting:[48.6,49.8],backToVillage:[71.4,72.6]},oneContinuousVideo:true,
  sha256:sha256(await readFile(destination))},null,2));
console.log(JSON.stringify({done:true,destination,seconds:72.6,originalUnchanged:true}));
