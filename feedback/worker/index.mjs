const fields = 'id,parent_id,scope,video_id,seconds,lang,name,country,body,moderator,created_at';
const langs = new Set(['fa','ar','ur','en']);
const videoPattern = /^[A-Za-z0-9_-]{11}$/;
const encoder = new TextEncoder();
class HttpError extends Error { constructor(status,code){super(code);this.status=status;} }
const fail=(status,code)=>{throw new HttpError(status,code)};
const clean=(value,max,required=false)=>{
 if(typeof value!=='string') fail(400,'invalid_input');
 const s=value.trim();
 if(s.length>max || (required&&!s)) fail(400,'invalid_input');
 return s;
};
const idOf=(v)=>{if(!Number.isSafeInteger(v)||v<1)fail(400,'invalid_id');return v;};
async function payload(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))fail(415,'json_required');
 const reader=req.body?.getReader(); if(!reader)fail(400,'invalid_input');
 let bytes=0;const parts=[];
 for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>16000){await reader.cancel();fail(413,'too_large')}parts.push(value);}
 const buffer=new Uint8Array(bytes);let offset=0;for(const part of parts){buffer.set(part,offset);offset+=part.length;}
 let data;try{data=JSON.parse(new TextDecoder().decode(buffer));}catch{fail(400,'invalid_input')}
 if(!data||typeof data!=='object'||Array.isArray(data))fail(400,'invalid_input');
 return data;
}
async function constantEqual(a,b){
 const [x,y]=await Promise.all([a,b].map(s=>crypto.subtle.digest('SHA-256',encoder.encode(s))));
 const xx=new Uint8Array(x), yy=new Uint8Array(y);let d=0;for(let i=0;i<xx.length;i++)d|=xx[i]^yy[i];return d===0;
}
async function verified(req,env,token){
 if(!env.TURNSTILE_SECRET||typeof token!=='string'||!token||token.length>2048)fail(403,'verification_required');
 const res=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({secret:env.TURNSTILE_SECRET,response:token})});
 if(!res.ok)fail(503,'verification_unavailable');const verdict=await res.json();
 if(!verdict.success||verdict.hostname!==env.SITE_HOSTNAME||verdict.action!=='feedback')fail(403,'verification_failed');
}
async function throttle(req,env){
 // A keyed, rotating digest is used only for temporary anti-abuse counting, never attached to comments.
 if(!env.RATE_SECRET||env.RATE_SECRET.length<32)fail(503,'not_configured');
 const ip=req.headers.get('CF-Connecting-IP'); if(!ip)fail(503,'network_unavailable');
 const now=Math.floor(Date.now()/1000), window=Math.floor(now/3600);
 const key=await crypto.subtle.importKey('raw',encoder.encode(env.RATE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const hash=await crypto.subtle.sign('HMAC',key,encoder.encode(window+'|'+ip));
 const bucket=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 await env.DB.prepare('DELETE FROM rate_limits WHERE expires < ?').bind(now).run();
 const row=await env.DB.prepare('INSERT INTO rate_limits(bucket,count,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count').bind(bucket,(window+1)*3600).first();
 if(row.count>8)fail(429,'rate_limited');
}
function selection(data){
 if(!['general','video','timestamp'].includes(data.scope))fail(400,'invalid_scope');
 const v=data.scope==='general'?null:data.video_id;
 if(data.scope!=='general'&&(typeof v!=='string'||!videoPattern.test(v)))fail(400,'invalid_video');
 const seconds=data.scope==='timestamp'?data.seconds:null;
 if(seconds!==null&&(!Number.isSafeInteger(seconds)||seconds<0||seconds>86400))fail(400,'invalid_time');
 if(data.scope==='timestamp'&&seconds===null)fail(400,'invalid_time');
 return {scope:data.scope,video_id:v,seconds};
}
async function parentContext(db,id,admin){
 const p=await db.prepare('SELECT scope,video_id,seconds,status,parent_id FROM comments WHERE id=?').bind(id).first();
 if(!p||p.status==='hidden'||(!admin&&p.status!=='approved')||p.parent_id!==null)fail(404,'parent_not_found');
 return p;
}
async function add(req,env,admin){
 const data=await payload(req);
 if(!langs.has(data.lang))fail(400,'invalid_language');
 const body=clean(data.body,2000,true);
 const name=admin?'':clean(data.name??'',80);
 const parent=data.parent_id==null?null:idOf(data.parent_id);
 const context=parent?await parentContext(env.DB,parent,admin):selection(data);
 if(!admin){if(data.website)fail(400,'invalid_input');await verified(req,env,data.token);await throttle(req,env);}
 const cf=req.cf?.country;
 const country=!admin&&data.share_country===true&&typeof cf==='string'&&/^[A-Z]{2}$/.test(cf)&&!['XX','T1'].includes(cf)?cf:null;
 const result=await env.DB.prepare('INSERT INTO comments(parent_id,scope,video_id,seconds,lang,name,country,body,status,moderator) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING id').bind(parent,context.scope,context.video_id,context.seconds,data.lang,name,country,body,admin?'approved':'pending',admin?1:0).first();
 return {id:result.id,status:admin?'approved':'pending'};
}
async function list(env,url,admin){
 const cursor=url.searchParams.get('before');
 const before=cursor===null?Number.MAX_SAFE_INTEGER:idOf(Number(cursor));
 const clauses=['c.id < ?'],values=[before];
 if(admin){const status=url.searchParams.get('status')||'pending';if(!['all','pending','approved','hidden'].includes(status))fail(400,'invalid_status');if(status!=='all'){clauses.push('c.status=?');values.push(status);}}
 else {clauses.push("c.status='approved'","(c.parent_id IS NULL OR EXISTS (SELECT 1 FROM comments p WHERE p.id=c.parent_id AND p.status='approved'))");}
 const scope=url.searchParams.get('scope'),v=url.searchParams.get('video_id');
 if(scope){if(!['general','video','timestamp'].includes(scope))fail(400,'invalid_scope');clauses.push('c.scope=?');values.push(scope);}
 if(v){if(!videoPattern.test(v))fail(400,'invalid_video');clauses.push('c.video_id=?');values.push(v);}
 const sql='SELECT '+fields.split(',').map(f=>'c.'+f).join(',')+(admin?',c.status':'')+' FROM comments c WHERE '+clauses.join(' AND ')+' ORDER BY c.id DESC LIMIT 51';
 const {results}=await env.DB.prepare(sql).bind(...values).all();
 const more=results.length>50,items=results.slice(0,50);return {items,next:more?items.at(-1).id:null};
}
export default {
 async fetch(req,env){
  const origin=req.headers.get('origin');
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
  if(origin===env.SITE_ORIGIN)Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization'});
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  try{
   if(origin&&origin!==env.SITE_ORIGIN)fail(403,'origin_denied');
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
   const url=new URL(req.url), path=url.pathname.replace(/\/$/,'');
   if(path==='/config'&&req.method==='GET'){
    if(!env.TURNSTILE_SITE_KEY||env.TURNSTILE_SITE_KEY.startsWith('REPLACE')||!env.TURNSTILE_SECRET||!env.RATE_SECRET||!env.ADMIN_TOKEN)fail(503,'not_configured');
    await env.DB.prepare('SELECT id FROM comments LIMIT 1').first();
    return json({sitekey:env.TURNSTILE_SITE_KEY});
   }
   if(path==='/comments'&&req.method==='GET')return json(await list(env,url,false));
   if(path==='/comments'&&req.method==='POST')return json(await add(req,env,false),201);
   if(path.startsWith('/admin/')){
    const token=req.headers.get('authorization')||'';
    if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<32||token.length>512||!await constantEqual(token,'Bearer '+env.ADMIN_TOKEN))fail(401,'unauthorized');
    if(path==='/admin/comments'&&req.method==='GET')return json(await list(env,url,true));
    if(path==='/admin/reply'&&req.method==='POST')return json(await add(req,env,true),201);
    if(path==='/admin/moderate'&&req.method==='POST'){
     const d=await payload(req),id=idOf(d.id);
     if(!['approved','hidden','pending'].includes(d.status))fail(400,'invalid_status');
     const row=await env.DB.prepare('UPDATE comments SET status=? WHERE id=? RETURNING id,status').bind(d.status,id).first();
     if(!row)fail(404,'not_found');return json(row);
    }
   }
   return json({error:'not_found'},404);
  }catch(e){return json({error:e instanceof HttpError?e.message:'service_unavailable'},e instanceof HttpError?e.status:503)}
 }
};
