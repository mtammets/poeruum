/* global document */
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  for(const width of [1440,390]){
    const page=await browser.newPage({viewport:{width,height:950},serviceWorkers:'block'}),errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    let status={name:'Poeruumi muusika',revision:'1',tracks:[{id:'one',title:'Esimene lugu',creator:'Poeruum',duration:180},{id:'two',title:'Teine lugu',creator:'Poeruum',duration:160}],jobs:[],removed:[],options:{shuffle:false,repeat:true},maxBytes:67108864,connectionError:null},reads=0;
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
      const body=path==='/playlist'||request.method()==='DELETE'&&path.startsWith('/tracks/')?request.postDataJSON():null;
      requests.push({path,body});
      if(path==='/playlist'){assert.equal(body.revision,status.revision);status={...status,tracks:body.trackIds.map(id=>status.tracks.find(t=>t.id===id)),options:body.options};}
      else if(path==='/tracks/one'&&request.method()==='DELETE'){const track=status.tracks.find(t=>t.id==='one');status={...status,tracks:status.tracks.filter(t=>t.id!=='one'),removed:[track]};}
      else if(path==='/tracks/one/restore'){status={...status,tracks:[...status.tracks,status.removed[0]],removed:[]};}
      else if(path==='/uploads'){status={...status,jobs:[{id:'upload',name:decodeURIComponent(request.headers()['x-filename']),state:'processing',bytes:100,sent:100,error:null}]};}
      status.revision=String(Number(status.revision)+1);
      return route.fulfill({json:{ok:true,id:'upload'}});
    });
    await page.goto('http://127.0.0.1:5177/__music-admin');
    await expect(page.getByRole('heading',{name:'Muusika',exact:true})).toBeVisible();
    await expect(page.getByText('Ühendus taastub.',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Kuula Esimene lugu'})).toBeVisible({timeout:10000});
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByRole('button',{name:'Liiguta alla: Esimene lugu'}).click();
    await expect(page.locator('.mall-music__tracks li').first()).toContainText('Teine lugu');
    await page.getByLabel('Juhuslik järjekord').check();await expect(page.getByRole('button',{name:'Liiguta alla: Teine lugu'})).toBeDisabled();
    await page.getByLabel('Juhuslik järjekord').uncheck();
    await page.locator('.mall-music__tracks li').filter({hasText:'Esimene lugu'}).getByRole('button',{name:'Eemalda',exact:true}).click();
    await expect(page.getByRole('button',{name:'Kuula Esimene lugu'})).toHaveCount(0);
    await page.getByText('Eemaldatud lood (1)',{exact:true}).click();await page.getByRole('button',{name:'Lisa tagasi',exact:true}).click();
    await expect(page.getByRole('button',{name:'Kuula Esimene lugu'})).toBeVisible();
    await page.getByLabel('Lisa helifailid').setInputFiles({name:'Uus lugu.wav',mimeType:'audio/wav',buffer:Buffer.from('RIFF1234WAVEdata')});
    await expect(page.getByText('Töötlen heli…',{exact:true})).toBeVisible();
    assert.ok(requests.some(r=>r.path==='/uploads'));assert.deepEqual(errors,[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'No horizontal overflow');
    await mkdir('output/music-admin',{recursive:true});await page.screenshot({path:`output/music-admin/production-${width}.png`,fullPage:true});
    console.log(JSON.stringify({width,passed:true,checks:['connection recovery','authenticated requests','reorder','shuffle','remove','restore','upload processing','layout']}));
    await page.close();
  }
}finally{await browser.close();}
