const $=id=>document.getElementById(id),api='/api/music-admin';
let token='',data=null,busy=false,refreshing=false,connecting=false,connectionIssue=false,currentTrack=null,localUploads=[],failedFiles=[];
const player=$('player');
const duration=value=>{const s=Math.round(value||0);return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
const showError=message=>{$('error').textContent=message;$('error').hidden=!message;};
async function request(path,options={}){
  const response=await fetch(api+path,{...options,headers:{'x-poeruum-music':token,...options.headers},cache:'no-store'});
  const body=await response.json();if(response.status===401)token='';if(!response.ok)throw Error(body.error||'Toiming ebaõnnestus. Proovi uuesti.');return body;
}
function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
function button(text,label,action,className='quiet'){const el=node('button',text,className);el.type='button';el.setAttribute('aria-label',label);el.disabled=busy;el.addEventListener('click',action);return el;}
async function action(work){if(busy)return;busy=true;render();showError('');try{await work();await refresh();}catch(e){showError(e.message);await refresh(false);}finally{busy=false;render();}}
function render(){
  $('files').disabled=!token;
  if(!data)return;
  const tracks=$('tracks');tracks.replaceChildren();
  $('summary').textContent=`${data.tracks.length} ${data.tracks.length===1?'lugu':'lugu'} · ${duration(data.tracks.reduce((sum,t)=>sum+t.duration,0))}`;
  $('empty').hidden=!!data.tracks.length;tracks.hidden=!data.tracks.length;
  for(const track of data.tracks){
    const li=node('li',undefined,'track'),playing=currentTrack===track.id&&!player.paused;
    li.append(button(playing?'Ⅱ':'▶',`${playing?'Peata':'Kuula'} ${track.title}`,()=>{
      if(currentTrack===track.id&&!player.paused)player.pause();
      else{if(currentTrack!==track.id){currentTrack=track.id;player.src=`${api}/tracks/${track.id}/audio`;}player.play().catch(()=>showError('Lugu ei saanud avada. Proovi uuesti.'));}
    },'play'+(playing?' active':'')));
    const copy=node('div',undefined,'track-copy');copy.append(node('strong',track.title),node('small',track.creator));
    li.append(copy,node('span',duration(track.duration),'duration'),button('Eemalda',`Eemalda ${track.title} playlistist`,()=>action(async()=>{
      await request(`/tracks/${track.id}`,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:data.revision})});
      if(currentTrack===track.id){player.pause();player.removeAttribute('src');currentTrack=null;}
    }),'remove'));tracks.append(li);
  }
  const jobs=[...localUploads,...data.jobs.filter(j=>j.state!=='cancelled').slice(-15)];
  $('uploads-section').hidden=!jobs.length&&!failedFiles.length;$('uploads').replaceChildren();
  const pending=jobs.filter(j=>!['added','failed'].includes(j.state)).length;
  $('upload-summary').textContent=pending?`${pending} ootel või töötlemisel`:'Valmis';
  for(const job of jobs){
    const li=node('li',undefined,'upload-job'),copy=node('div',undefined,'job-copy');
    const percent=Math.min(100,Math.round((job.sent||0)/job.bytes*100));
    const label={queued:'Üleslaadimise ootel',local:'Võtan faili vastu…',uploading:`Saadan serverisse · ${percent}%`,processing:'Töötlen heli…',added:'Lisatud playlisti',failed:job.error||'Üleslaadimine ebaõnnestus'}[job.state];
    copy.append(node('strong',job.name),node('small',label));
    if(job.state==='uploading'){const progress=node('progress');progress.max=100;progress.value=percent;progress.setAttribute('aria-label',`Üleslaadimine: ${job.name}`);copy.append(progress);}
    li.append(copy);
    if(job.state==='added')li.append(node('span','✓','job-state'));
    else if(job.state==='failed')li.append(button('Proovi uuesti',`Proovi uuesti: ${job.name}`,()=>action(()=>request(`/uploads/${job.id}/retry`,{method:'POST'}))));
    else if(job.state!=='local')li.append(button('Tühista',`Tühista ${job.name}`,()=>action(()=>request(`/uploads/${job.id}`,{method:'DELETE'}))));
    $('uploads').append(li);
  }
  for(const file of failedFiles){const li=node('li',undefined,'upload-job');li.append(node('span',`${file.name} — faili saatmine katkes`),button('Proovi uuesti',`Saada uuesti ${file.name}`,()=>{failedFiles=failedFiles.filter(f=>f!==file);void uploadFiles([file]);}));$('uploads').append(li);}
  $('removed-section').hidden=!data.removed.length;$('removed-count').textContent=`(${data.removed.length})`;$('removed').replaceChildren();
  for(const track of data.removed){const li=node('li');li.append(node('span',track.title),button('Lisa tagasi',`Lisa tagasi ${track.title}`,()=>action(()=>request(`/tracks/${track.id}/restore`,{method:'POST'}))));$('removed').append(li);}
  $('connection').textContent=data.connectionError?'Ühendus taastumisel':'Playlist salvestatud';
  if(data.connectionError){connectionIssue=true;showError(data.connectionError);}
}
async function refresh(clear=true){if(refreshing)return;refreshing=true;try{data=await request('/status');if(clear||connectionIssue)showError('');connectionIssue=false;render();}catch(error){connectionIssue=true;showError(error.message);$('connection').textContent='Ühendus katkes';render();}finally{refreshing=false;}}
async function connect(){if(connecting)return;connecting=true;try{if(!token)({token}=await request('/session'));await refresh(false);}catch(error){connectionIssue=true;showError(error.message);$('connection').textContent='Ühendan…';render();}finally{connecting=false;}}
async function uploadFiles(files){
  if(!files.length)return;if(!token){showError('Oota, kuni ühendus muusikateenusega taastub.');return;}
  const selected=Array.from(files);
  for(const file of selected){
    if(!/\.(mp3|wav|flac|ogg|m4a)$/i.test(file.name)||!file.size||file.size>(data?.maxBytes||67108864)){showError(`${file.name}: vali toetatud helifail, mis on kuni 64 MiB.`);continue;}
    const local={id:crypto.randomUUID(),name:file.name,state:'local',bytes:file.size};localUploads.push(local);render();
    try{await request('/uploads',{method:'POST',headers:{'x-filename':encodeURIComponent(file.name)},body:file});}
    catch(error){failedFiles.push(file);showError(error.message);}
    finally{localUploads=localUploads.filter(j=>j!==local);await refresh(false);render();}
  }
}
$('files').addEventListener('change',event=>{const files=Array.from(event.target.files);event.target.value='';void uploadFiles(files);});
for(const name of ['dragenter','dragover'])$('dropzone').addEventListener(name,event=>{event.preventDefault();$('dropzone').classList.add('drag');});
for(const name of ['dragleave','drop'])$('dropzone').addEventListener(name,event=>{event.preventDefault();$('dropzone').classList.remove('drag');});
$('dropzone').addEventListener('drop',event=>void uploadFiles(event.dataTransfer.files));
$('refresh').addEventListener('click',()=>void connect());
for(const event of ['play','pause','ended'])player.addEventListener(event,render);
player.addEventListener('error',()=>{if(currentTrack)showError('Eelkuulamine katkes. Proovi uuesti.');});
render();await connect();
setInterval(()=>{if(!document.hidden)void connect();},2500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void connect();});
window.addEventListener('beforeunload',event=>{if(localUploads.length){event.preventDefault();event.returnValue='';}});
