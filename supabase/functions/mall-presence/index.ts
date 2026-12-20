import { createClient } from 'npm:@supabase/supabase-js@2'
import { checkRateLimit, rateLimitResponse } from '../_shared/security.ts'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
Deno.serve(async request => {
  const origin = request.headers.get('origin') ?? ''
  let hostname: string
  try {
    const url = new URL(origin)
    if (url.protocol !== 'https:' || url.origin !== origin || url.port) throw Error()
    hostname = url.hostname
  } catch { return new Response(null, {status:403}) }
  const headers = {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type',
    'Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store',Vary:'Origin'}
  const json = (body: unknown, status: number) => new Response(JSON.stringify(body),{status,headers})
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers})
  if(request.method!=='POST')return json({error:'Method not allowed'},405)
  if(/bot|crawler|spider|headless|prerender/i.test(request.headers.get('user-agent')??''))return json({accepted:false},202)
  try {
    const reader=request.body?.getReader()
    if(!reader)return json({error:'Missing activity'},400)
    const chunks:Uint8Array[]=[];let length=0
    while(true){const {value,done}=await reader.read();if(done)break;length+=value.length;
      if(length>1024){await reader.cancel();return json({error:'Too large'},413)}chunks.push(value)}
    const bytes=new Uint8Array(length);let offset=0
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
    let input:Record<string,unknown>
    try {input=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'Invalid JSON'},400)}
    if(!input||typeof input!=='object'||Array.isArray(input)||typeof input.session_id!=='string'||!uuid.test(input.session_id)
      ||input.store_id!==null&&(typeof input.store_id!=='string'||!uuid.test(input.store_id))
      ||input.product_id!==null&&(typeof input.product_id!=='string'||input.product_id.length>120))return json({error:'Invalid activity'},400)
    const versioned = input.view_id !== undefined
    if(input.support_active!==undefined&&typeof input.support_active!=='boolean'||input.support_active===true&&!versioned)return json({error:'Invalid support activity'},400)
    if(input.reading_active!==undefined&&(typeof input.reading_active!=='boolean'||!versioned)
      ||input.reading_active===true&&(hostname!=='kaubamaja.poeruum.ee'||input.store_id!==null||input.product_id!==null))return json({error:'Invalid reading activity'},400)
    if(versioned && (typeof input.view_id!=='string'||!uuid.test(input.view_id)||!Number.isSafeInteger(input.view_started)||typeof input.leaving!=='boolean'))return json({error:'Invalid view'},400)
    const limit=await checkRateLimit(request,'mall-presence',240,60)
    if(!limit.allowed)return rateLimitResponse(limit.retry_after_seconds,headers)
    const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('POERUUM_SUPABASE_SECRET_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
    const {error}=await admin.rpc(versioned?'record_mall_reading_view':'record_mall_presence',{origin_hostname:hostname,visit_id:input.session_id,target_store:input.store_id,target_product:input.product_id,...(versioned?{page_id:input.view_id,page_started:input.view_started,leaving:input.leaving,support_active:input.support_active===true,reading_active:input.reading_active===true}:{})})
    if(error?.code==='42501')return json({error:'Origin not allowed'},403)
    if(error)throw error
    return json({accepted:true},202)
  }catch{return json({error:'Activity not accepted'},500)}
})
