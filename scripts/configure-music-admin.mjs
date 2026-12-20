import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {join} from 'node:path';
import {connectCatalog} from '../tools/music-admin/catalog.mjs';
import {MusicManager} from '../tools/music-admin/manager.mjs';

// Invoke with the existing private --env-file. Never prints credential values.
const action=process.argv[2]??'status',directory=process.env.MUSIC_ADMIN_IMPORT_DIRECTORY||'.private/music-admin';
if(!['status','database','configure'].includes(action))throw Error('Use status, database or configure');
const required=name=>{if(!process.env[name])throw Error(`Missing ${name}`);return process.env[name];};
const quote=value=>`'${String(value).replaceAll("'","''")}'`;
const project=required('SUPABASE_PROJECT_REF');
if(required('VITE_SUPABASE_URL').replace(/\/$/,'')!==`https://${project}.supabase.co`)throw Error('Poeruum project mismatch');
const query=async sql=>{
  const response=await fetch(`https://api.supabase.com/v1/projects/${project}/database/query`,{method:'POST',
    headers:{Authorization:`Bearer ${required('SUPABASE_ACCESS_TOKEN')}`,'Content-Type':'application/json'},
    body:JSON.stringify({query:sql,read_only:action==='status'}),signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error(`Database API HTTP ${response.status}`);return response.json();
};
const version='202612200001';
const [schema]=await query(`select exists(select 1 from supabase_migrations.schema_migrations where version=${quote(version)}) as applied,
  to_regclass('public.mall_music_admin_state') is not null as present`);
if(schema.applied!==schema.present)throw Error('Music schema and migration history disagree');
if(action==='status'){console.log(JSON.stringify(schema));process.exit(0);}

const {credentialsFile,...config}=JSON.parse(await readFile(join(directory,'config.json'),'utf8'));
const credentials=parseEnv(await readFile(credentialsFile,'utf8'));
const catalog=await connectCatalog(config,credentials);
await catalog.verifyActor();await new MusicManager({config,db:catalog,directory}).programme();
if(action==='database'){
  if(!schema.applied){
    const sql=(await readFile(`supabase/migrations/${version}_mall_music_admin.sql`,'utf8')).replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
    await query(`begin; ${sql}\ninsert into supabase_migrations.schema_migrations(version,name,statements) values(${quote(version)},'mall_music_admin',array[${quote(sql)}]); commit;`);
  }
  const existing=await query(`select playlist_id from public.mall_music_admin_state where playlist_id=${quote(config.playlistId)}::uuid`);
  if(!existing.length){
    const state=JSON.parse(await readFile(join(directory,'state.json'),'utf8'));
    for(const job of state.jobs.filter(j=>!['added','cancelled'].includes(j.state))){
      try{await catalog.putStaged(job.id,await readFile(join(directory,'uploads',job.id)));}catch(error){if(error.status!==409)throw error;}
    }
    const optional=async name=>{try{return JSON.parse(await readFile(join(directory,name),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}};
    const journal=await optional('pending-change.json'),backup=await optional('last-programme.json');
    await query(`insert into public.mall_music_admin_state(playlist_id,state,journal,backup) values(${quote(config.playlistId)}::uuid,
      ${quote(JSON.stringify(state))}::jsonb,${quote(JSON.stringify(journal))}::jsonb,${quote(JSON.stringify(backup))}::jsonb) on conflict do nothing`);
  }
  const [check]=await query(`select not has_table_privilege('anon','public.mall_music_admin_state','select') as private,
    not has_function_privilege('authenticated','public.mall_music_claim(uuid,uuid)','execute') as protected,
    (select jsonb_array_length(state->'jobs') from public.mall_music_admin_state where playlist_id=${quote(config.playlistId)}::uuid) as jobs`);
  if(!check.private||!check.protected)throw Error('Music database permissions failed');
  console.log(JSON.stringify({databaseReady:true,...check}));
}else{
  if(!schema.applied)throw Error('Apply the music database migration first');
  const serviceId=required('RENDER_SERVICE_ID');
  const render=async(path,method='GET',body)=>{
    const response=await fetch(`https://api.render.com/v1${path}`,{method,headers:{Authorization:`Bearer ${required('RENDER_API_KEY')}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error(`Render API HTTP ${response.status}`);return response.json();
  };
  const service=await render(`/services/${serviceId}`);
  if(service.id!=='srv-d9isd9btqb8s739c4fpg'||service.ownerId!=='tea-d0tknkemcj7s73dlil6g'||service.name!=='poeruum'||service.branch!=='main')throw Error('Unexpected Render service');
  const values={MUSIC_ADMIN_CONFIG:JSON.stringify(config),MUSIC_CATALOG_SERVICE_KEY:credentials.SUPABASE_SERVICE_ROLE_KEY,
    MUSIC_ADMIN_STATE_KEY:process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY};
  for(const [key,value] of Object.entries(values)){
    if(!value)throw Error(`Missing ${key}`);
    await render(`/services/${serviceId}/env-vars/${key}`,'PUT',{value});
  }
  console.log('Music configuration saved on the existing Poeruum service. The next main deployment activates it. No credential values printed.');
}
