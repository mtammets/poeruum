/* global document */
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {fixture} from './helpers/music-db.mjs';
import {MusicManager} from '../tools/music-admin/manager.mjs';
import {musicHandler} from '../tools/music-admin/http.mjs';
import {blockPreviewTelemetry} from './lib/block-preview-telemetry.mjs';
const browser=await chromium.launch();
try{
  for(const width of [1440,390]){
    const directory=await mkdtemp(join(tmpdir(),'poeruum-music-browser-')),{config,db}=fixture();
    const manager=await new MusicManager({config,db,directory}).init(),handle=musicHandler(manager);
    const server=http.createServer(async(req,res)=>{
      res.setHeader('X-Content-Type-Options','nosniff');
      if(await handle(req,res,new URL(req.url,'http://localhost').pathname))return;
      if(req.url==='/fonts/manrope.woff2'){res.setHeader('Content-Type','font/woff2');res.end(await readFile(new URL('../public/fonts/manrope.woff2',import.meta.url)));return;}
      res.writeHead(404).end();
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${server.address().port}`,page=await browser.newPage({viewport:{width,height:1000},serviceWorkers:'block'}),errors=[];
    await blockPreviewTelemetry(page.context());
    page.on('pageerror',error=>errors.push(error.message));
    try{
      await page.goto(base+'/muusika');await expect(page.getByRole('heading',{name:'Sinu poe muusika.'})).toBeVisible();
      await expect(page.getByText('Praegune lugu',{exact:true})).toBeVisible();
      await page.getByRole('button',{name:'Eemalda Praegune lugu playlistist'}).click();await expect(page.getByText('Esimene lugu ootab sind.')).toBeVisible();
      await page.getByText('Playlistist eemaldatud',{exact:false}).click();await page.getByRole('button',{name:'Lisa tagasi Praegune lugu'}).click();
      await expect(page.getByRole('button',{name:'Eemalda Praegune lugu playlistist'})).toBeVisible();
      await page.getByLabel('Vali helifailid').setInputFiles([
        {name:'Minu jõululaul.wav',mimeType:'audio/wav',buffer:Buffer.from('RIFF1234WAVEfirst-song')},
        {name:'Teine laul.wav',mimeType:'audio/wav',buffer:Buffer.from('RIFF1234WAVEsecond-song')},
      ]);
      await expect.poll(()=>manager.state.jobs.filter(j=>j.state==='processing').length).toBe(2);
      for(const job of manager.state.jobs)Object.assign(db.tables.siirus_catalog_audio.find(a=>a.id===job.audioId),{status:'ready',duration:192,prepared_path:`prepared/${job.audioId}/${'b'.repeat(64)}.m4a`});
      await manager.reconcile();await page.getByRole('button',{name:'Värskenda',exact:true}).click();
      await expect(page.getByRole('button',{name:'Eemalda Minu jõululaul playlistist'})).toBeVisible();
      await expect(page.getByRole('button',{name:'Eemalda Teine laul playlistist'})).toBeVisible();
      await expect(page.getByText('3 lugu · 9:24')).toBeVisible();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.deepEqual(errors,[]);
      await mkdir('output/music-manager',{recursive:true});await page.screenshot({path:`output/music-manager/music-${width}.png`,fullPage:true});
      console.log(JSON.stringify({width,passed:true,tracks:3,checks:['empty playlist','undo','multiple uploads','automatic addition','no horizontal overflow']}));
    }finally{await page.close();manager.stop();await manager.chain;await new Promise(resolve=>{server.closeAllConnections();server.close(resolve);});await rm(directory,{recursive:true,force:true});}
  }
}finally{await browser.close();}
