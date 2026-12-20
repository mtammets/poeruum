import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const container=process.env.MALL_TEST_PG_CONTAINER||'supabase_db_Poeruum';
const database=`mall_music_test_${process.pid}`;
const pg=(args,input)=>execFileSync('docker',['exec',...(input?['-i']:[]),container,...args],{input,encoding:'utf8'});
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
pg(['createdb','-U','postgres','-T','template0',database]);
try{
  pg(['psql','-X','-q','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],
    read('../supabase/migrations/202612200001_mall_music_admin.sql')+read('./test-music-production-db.sql'));
  console.log('Isolated PostgreSQL passed: private state, server-only RPCs, concurrent leases, stale writes, expiry and durable recovery.');
}finally{pg(['dropdb','-U','postgres',database]);}
