/* global document */
import assert from 'node:assert/strict';
import {chromium,webkit,devices,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';
function audioFixture(seconds){
  const samples=8000*seconds,wave=Buffer.alloc(44+samples*2);
  wave.write('RIFF');wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);
  wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(8000,24);wave.writeUInt32LE(16000,28);
  wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(samples*2,40);
  return wave;
}
const audioFiles={one:audioFixture(180),two:audioFixture(160)};
for(const width of [1440,390]){
  const browser=await(width===390?webkit:chromium).launch({...(width===390?{}:{channel:'chrome'}),headless:true});
  try{
    const page=await browser.newPage({...(width===390?devices['iPhone 13']:{}),viewport:{width,height:950},serviceWorkers:'block'}),errors=[],requests=[];
    await blockPreviewTelemetry(page.context());
    page.on('pageerror',e=>errors.push(e.message));
    let status={name:'Poeruumi muusika',revision:'1',tracks:[{id:'one',title:'Esimene lugu',creator:'Poeruum',duration:180},{id:'two',title:'Teine lugu',creator:'Poeruum',duration:160}],jobs:[{id:'done',name:'Already added.wav',state:'added',bytes:100,sent:100,error:null}],removed:[],studioUrl:'https://siirus.ee/studio/978a2c8b-2153-4d6c-b208-67149a3afe2b/devices',maxBytes:67108864,connectionError:null},reads=0;
    await page.route('**/__music-admin',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}</style><div id="root" class="admin-shell" style="display:block;padding:20px;box-sizing:border-box"></div><script type="module">
      import RefreshRuntime from '/@react-refresh'; RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;
      const {default: React}=await import('/node_modules/.vite/deps/react.js');const client=await import('/node_modules/.vite/deps/react-dom_client.js');const createRoot=client.createRoot??client.default.createRoot;
      const {requireSupabase}=await import('/src/lib/supabase.ts');requireSupabase().auth.getSession=async()=>({data:{session:{access_token:'fixture-admin'}}});
      const {default:Admin}=await import('/src/AdminMallMusic.tsx');await import('/src/admin.css');await import('/src/adminTheme.css');
      createRoot(document.querySelector('#root')).render(React.createElement(Admin));</script>`}));
    await page.route('**/api/admin/music/**',async route=>{
      const request=route.request(),path=new URL(request.url()).pathname.replace('/api/admin/music','');
      assert.equal(request.headers().authorization,'Bearer fixture-admin');
      if(path==='/status')return ++reads===1?route.fulfill({status:503,json:{error:'Ühendus taastub.'}}):route.fulfill({json:status});
      const body=request.method()==='DELETE'&&path.startsWith('/tracks/')?request.postDataJSON():null;
      requests.push({path,body});
      const audio=/^\/tracks\/(one|two)\/audio$/.exec(path);
      if(audio)return route.fulfill({contentType:'audio/wav',body:audioFiles[audio[1]]});
      assert.notEqual(path,'/playlist','Playback controls belong to Siirus');
      if(path==='/tracks/one'&&request.method()==='DELETE'){const track=status.tracks.find(t=>t.id==='one');status={...status,tracks:status.tracks.filter(t=>t.id!=='one'),removed:[track]};}
      else if(path==='/tracks/one/restore'){status={...status,tracks:[...status.tracks,status.removed[0]],removed:[]};}
      else if(path==='/uploads'){status={...status,jobs:[{id:'upload',name:decodeURIComponent(request.headers()['x-filename']),state:'processing',bytes:100,sent:100,error:null}]};}
      status.revision=String(Number(status.revision)+1);
      return route.fulfill({json:{ok:true,id:'upload'}});
    });
    await page.goto('http://127.0.0.1:5177/__music-admin');
    await expect(page.getByRole('heading',{name:'Muusika',exact:true})).toBeVisible();
    await expect(page.getByText('Ühendus taastub.',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Kuula faili: Esimene lugu'})).toBeVisible({timeout:10000});
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByText('Already added.wav',{exact:true})).toHaveCount(0);
    const player=page.locator('audio');
    const finish=async()=>{
      await page.waitForFunction(()=>{const a=document.querySelector('audio');return a.readyState>=2&&Number.isFinite(a.duration)&&a.duration>0;});
      await player.evaluate(audio=>{audio.currentTime=audio.duration-.15;});
    };
    await expect(page.getByRole('link',{name:'Ava Siirus'})).toHaveAttribute('href',status.studioUrl);
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Järgmine lugu',exact:true})).toHaveCount(0);
    await page.getByRole('button',{name:'Kuula faili: Esimene lugu',exact:true}).click();
    await page.waitForFunction(()=>{const a=document.querySelector('audio');return a&&!a.paused&&a.currentTime>.1;});
    await page.getByRole('button',{name:'Peata eelkuulamine: Esimene lugu',exact:true}).click();
    assert.equal(await player.evaluate(audio=>audio.paused),true);
    const pausedAt=await player.evaluate(audio=>audio.currentTime);
    await page.getByRole('button',{name:'Kuula faili: Esimene lugu',exact:true}).click();
    await page.waitForFunction(before=>{const a=document.querySelector('audio');return !a.paused&&a.currentTime>before;},pausedAt);
    assert.equal(requests.filter(r=>r.path==='/tracks/one/audio').length,1);
    await finish();
    await expect(page.getByRole('button',{name:'Kuula faili: Esimene lugu',exact:true})).toBeVisible();
    assert.equal(await player.evaluate(audio=>audio.paused),true);
    assert.equal(requests.filter(r=>r.path==='/tracks/two/audio').length,0,'File preview must not start a separate playlist');
    await page.getByRole('button',{name:'Kuula faili: Teine lugu',exact:true}).click();
    await expect(page.getByRole('button',{name:'Peata eelkuulamine: Teine lugu'})).toBeVisible();
    await finish();
    assert.equal(requests.filter(r=>r.path==='/tracks/one/audio').length,1,'File preview must not loop back to another song');
    await page.locator('.mall-music__tracks li').filter({hasText:'Esimene lugu'}).getByRole('button',{name:'Eemalda',exact:true}).click();
    await expect(page.getByRole('button',{name:'Kuula faili: Esimene lugu'})).toHaveCount(0);
    await page.getByText('Eemaldatud lood (1)',{exact:true}).click();await page.getByRole('button',{name:'Lisa tagasi',exact:true}).click();
    await expect(page.getByRole('button',{name:'Kuula faili: Esimene lugu'})).toBeVisible();
    await page.getByLabel('Lisa helifailid').setInputFiles({name:'Uus lugu.wav',mimeType:'audio/wav',buffer:Buffer.from('RIFF1234WAVEdata')});
    await expect(page.getByText('Töötlen heli…',{exact:true})).toBeVisible();
    assert.ok(requests.some(r=>r.path==='/uploads'));assert.deepEqual(errors,[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'No horizontal overflow');
    await mkdir('output/music-admin',{recursive:true});await page.screenshot({path:`output/music-admin/production-${width}.png`,fullPage:true});
    console.log(JSON.stringify({width,browser:width===390?'WebKit':'Chrome',passed:true,checks:['connection recovery','authenticated requests','single file preview','pause/resume','no local playlist or playback settings','Siirus control link','completed uploads hidden','remove','restore','upload processing','layout']}));
    await page.close();
  }finally{await browser.close();}
}
