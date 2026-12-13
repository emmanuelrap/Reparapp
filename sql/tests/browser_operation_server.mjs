// Local UI verification bridge, NOT Supabase/PostgREST/Auth/Storage emulation parity.
// SQL and RLS are real disposable PGlite; Auth, transport and external effects are modeled.
import {createServer} from 'node:http';
import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {operationFixture,operationSql} from './operation_bundle_fixture.mjs';
const host='127.0.0.1',port=8094,origin=`http://${host}:${port}`;
const f=await operationFixture();
await f.db.exec('reset role;set role postgres');await f.db.exec(operationSql('19_24_operacion_unificada.sql'));
await f.db.exec("reset role;update public.businesses set name='Taller de verificación' where id='"+f.biz+"';update public.profiles set name='Propietario local' where id='"+f.a+"'");
const accounts=new Map([['owner@example.com',{id:f.a,email:'owner@example.com',password:'LocalFixture-2026',confirmed:true}],['operator@example.com',{id:f.b,email:'operator@example.com',password:'LocalFixture-2026',confirmed:true}]]);
for(const a of accounts.values())await f.db.query('update auth.users set email=$2 where id=$1',[a.id,a.email]);
const sessions=new Map(),refreshes=new Map(),secret=randomBytes(32),ledger=[],objects=new Map(),signed=new Map();
let serial=Promise.resolve(),lostRpc=null;
const user=a=>({id:a.id,email:a.email,aud:'authenticated',role:'authenticated',email_confirmed_at:a.confirmed?'2026-10-06T00:00:00Z':null,app_metadata:{provider:'email',providers:['email']},user_metadata:{},identities:[],created_at:'2026-10-06T00:00:00Z'});
function session(a){const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const head=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:a.id,aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600});const token=head+'.'+createHmac('sha256',secret).update(head).digest('base64url');const refresh=randomBytes(32).toString('hex');sessions.set(token,a);refreshes.set(refresh,a);return{access_token:token,refresh_token:refresh,expires_in:3600,token_type:'bearer',user:user(a)};}
const ident=x=>{if(!/^[a-z][a-z0-9_]*$/.test(x))throw Error('Unsupported identifier');return '"'+x+'"';};
const tables=new Set(['profiles','business_members','businesses','customers','vehicles','customer_vehicle_options','jobs','job_items','job_events','job_vehicle_details','job_payments','service_templates','materials','stores','job_media']);
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Supabase-Api-Version':'2024-01-01'});res.end(JSON.stringify(data));}
async function bytes(req){const parts=[];let size=0;for await(const part of req){size+=part.length;if(size>21*1024*1024)throw Error('Fixture binary limit');parts.push(part);}return Buffer.concat(parts);}
async function body(req){let data='';for await(const b of req){data+=b;if(data.length>1024*1024)throw Error('Fixture body limit');}return data?JSON.parse(data):{};}
function split(text){const out=[];let depth=0,quote=false,start=0;for(let i=0;i<text.length;i++){if(text[i]==='"'&&text[i-1]!=='\\')quote=!quote;if(!quote){if(text[i]==='(')depth++;if(text[i]===')')depth--;if(text[i]===','&&depth===0){out.push(text.slice(start,i));start=i+1;}}}out.push(text.slice(start));return out;}
async function rest(url,req,res,a){
 const name=url.pathname.slice('/rest/v1/'.length);if(!tables.has(name))throw Error('Unsupported fixture REST operation');
 if(name==='job_media'&&req.method==='POST'){
  const entry=await body(req);const keys=Object.keys(entry),allowed=['id','business_id','job_id','created_by','kind','category','caption','object_path','mime','size_bytes','width','height','duration_ms','content_hash'];if(keys.some(k=>!allowed.includes(k)))throw Error('Unsupported media insert field');await f.asActor(a.id);
  await f.db.query('insert into public.job_media('+keys.map(ident).join(',')+')values('+keys.map((_,i)=>'$'+(i+1)).join(',')+')',keys.map(k=>entry[k]));ledger.push({kind:'media-reserved'});res.writeHead(201);res.end();return;
 }
 if(name==='job_media'&&req.method==='PATCH'){
  const entry=await body(req);if(JSON.stringify(entry)!=='{"state":"ready"}')throw Error('Unsupported media update');const ids=['business_id','job_id','id'].map(k=>{const v=url.searchParams.get(k);if(!v?.startsWith('eq.'))throw Error('Scoped media update required');return v.slice(3);});await f.asActor(a.id);
  const rows=(await f.db.query("update public.job_media set state='ready' where business_id=$1 and job_id=$2 and id=$3 returning to_jsonb(job_media) as row",ids)).rows.map(x=>x.row);ledger.push({kind:'media-ready',count:rows.length});return send(res,200,req.headers.accept?.includes('vnd.pgrst.object+json')?rows[0]:rows);
 }
 if(req.method!=='GET')throw Error('Unsupported fixture REST verb');
 const params=[],where=[];const add=v=>{params.push(v);return '$'+params.length;};
 const predicate=text=>{const nested=/^(and|or)\((.*)\)$/.exec(text);if(nested)return '('+split(nested[2]).map(predicate).join(nested[1]==='and'?' AND ':' OR ')+')';const match=/^([a-z_]+)\.(eq|lt|ilike|is)\.(.*)$/.exec(text);if(!match)throw Error('Unsupported fixture filter');const [,col,op,raw]=match;if(op==='is'&&raw==='null')return ident(col)+' IS NULL';let value=raw.startsWith('"')?JSON.parse(raw):raw;if(op==='ilike')value=value.replaceAll('*','%');return ident(col)+({eq:' = ',lt:' < ',ilike:' ILIKE '}[op]??(()=>{throw Error('Unsupported is filter');})())+add(value);};
 for(const [key,value]of url.searchParams){if(['select','order','limit'].includes(key))continue;if(key==='vehicle_detail.vehicle_id'&&name==='jobs'&&value.startsWith('eq.')){where.push('EXISTS(SELECT 1 FROM public.job_vehicle_details d WHERE d.job_id=t.id AND d.business_id=t.business_id AND d.vehicle_id='+add(value.slice(3))+')');continue;}if(key==='or'){if(!value.startsWith('(')||!value.endsWith(')'))throw Error('Unsupported or');where.push('('+split(value.slice(1,-1)).map(predicate).join(' OR ')+')');}else where.push(predicate(key+'.'+value));}
 let order='';if(url.searchParams.has('order'))order=' ORDER BY '+url.searchParams.get('order').split(',').map(v=>{const [col,dir='asc',nulls]=v.split('.');if(!['asc','desc'].includes(dir)||nulls&&!['nullsfirst','nullslast'].includes(nulls))throw Error('Unsupported order');return ident(col)+' '+dir+(nulls?' NULLS '+(nulls==='nullsfirst'?'FIRST':'LAST'):'');}).join(',');
 const limit=Number(url.searchParams.get('limit')??1000);if(!Number.isInteger(limit)||limit<0||limit>1001)throw Error('Unsupported limit');
 await f.asActor(a.id);const sql='SELECT to_jsonb(t) AS row FROM public.'+ident(name)+' t'+(where.length?' WHERE '+where.join(' AND '):'')+order+' LIMIT '+limit;
 let rows=(await f.db.query(sql,params)).rows.map(x=>x.row);
 const selection=url.searchParams.get('select')??'*';const embed='business:businesses(id,name,timezone)';
 for(const row of rows){if(selection.includes(embed)){row.business=(await f.db.query('select jsonb_build_object(\'id\',id,\'name\',name,\'timezone\',timezone) as row from public.businesses where id=$1',[row.business_id])).rows[0]?.row??null;}
  if(name==='jobs'&&selection.includes('customer:customers(')){
   row.customer=(await f.db.query('select to_jsonb(t) as row from public.customers t where id=$1',[row.customer_id])).rows[0]?.row??null;
   row.vehicle_detail=(await f.db.query('select to_jsonb(d)||jsonb_build_object(\'vehicle\',to_jsonb(v)) as row from public.job_vehicle_details d join public.vehicles v on v.id=d.vehicle_id and v.business_id=d.business_id where d.job_id=$1',[row.id])).rows.map(x=>x.row);
  }
 }
 if(selection!=='*'){const columns=split(selection).map(v=>v===embed?'business':name==='jobs'&&v.startsWith('customer:customers(')?'customer':name==='jobs'&&/^vehicle_detail:job_vehicle_details(!inner)?\(/.test(v)?'vehicle_detail':v);columns.forEach(ident);rows=rows.map(r=>Object.fromEntries(columns.map(k=>[k,r[k]])));}
 if(req.headers.accept?.includes('vnd.pgrst.object+json')){if(rows.length!==1)return send(res,406,{code:'PGRST116',details:`The result contains ${rows.length} rows`,message:'JSON object requested, multiple (or no) rows returned'});return send(res,200,rows[0]);}send(res,200,rows);
 ledger.push({kind:'read',table:name,count:rows.length});
}
async function handle(req,res){
 if(req.headers.host!==`${host}:${port}`||req.headers.origin&&req.headers.origin!==origin)return send(res,403,{message:'Isolated fixture origin required'});
 const url=new URL(req.url,origin);if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(url.pathname==='/fixture/ledger')return send(res,200,ledger);
 if(url.pathname==='/fixture/proof'){
  await f.db.exec('reset role');const result={};for(const table of ['public.customers','public.vehicles','public.jobs','public.job_media','private.vehicle_covers','private.cover_events','private.message_preparations','private.message_outcomes','private.completion_notices','private.settings_receipts','private.settings_events','private.team_receipts','private.team_events','private.worker_invites','private.record_events'])result[table]=(await f.db.query('select count(*)::int as count from '+table)).rows[0].count;
  result.settings=(await f.db.query('select version,fields from private.business_settings')).rows;
  result.members=(await f.db.query('select user_id,role,is_active from public.business_members where business_id=$1 order by user_id',[f.biz])).rows;
  return send(res,200,result);
 }
 if(url.pathname==='/fixture/effect'&&req.method==='POST'){const p=await body(req);if(!['whatsapp-opening-simulated','share-cancelled-simulated','web-share-cancelled-simulated'].includes(p.kind))throw Error('Unknown effect');ledger.push({kind:p.kind});return send(res,200,{ok:true});}
 if(url.pathname==='/fixture/lose-rpc'&&req.method==='POST'){const p=await body(req);ident(p.name);lostRpc=p.name;return send(res,200,{ok:true});}
 if(url.pathname==='/fixture/confirm'&&req.method==='POST'){const p=await body(req),a=accounts.get(p.email);if(!a)throw Error('Unknown fixture account');a.confirmed=true;await f.db.exec('reset role');await f.db.query('update auth.users set email_confirmed_at=now() where id=$1',[a.id]);return send(res,200,{ok:true});}
 const token=req.headers.authorization?.replace(/^Bearer /,'');const a=sessions.get(token);
 if(url.pathname.startsWith('/auth/v1/')){
  const path=url.pathname.slice(9);
  if(path==='token'){const p=await body(req);let actor=url.searchParams.get('grant_type')==='refresh_token'?refreshes.get(p.refresh_token):accounts.get(p.email);if(!actor||(p.password!==actor.password&&url.searchParams.get('grant_type')!=='refresh_token'))return send(res,400,{code:'invalid_credentials',msg:'Invalid fixture credentials'});if(!actor.confirmed)return send(res,400,{code:'email_not_confirmed',msg:'Email not confirmed'});return send(res,200,session(actor));}
  if(path==='signup'){const p=await body(req);if(accounts.has(p.email))return send(res,200,{user:user(accounts.get(p.email)),session:null});const actor={id:randomUUID(),email:p.email,password:p.password,confirmed:false};accounts.set(p.email,actor);await f.db.exec('reset role');await f.db.query('insert into auth.users(id,email,email_confirmed_at)values($1,$2,null)',[actor.id,actor.email]);ledger.push({kind:'fixture-signup'});return send(res,200,{...user(actor),user:user(actor),session:null});}
  if(!a)return send(res,401,{code:'bad_jwt',msg:'Fixture session required'});
  if(path==='user')return send(res,200,user(a));if(path==='logout'){sessions.delete(token);res.writeHead(204);res.end();return;}
  throw Error('Unsupported fixture Auth endpoint');
 }
 if(url.pathname.startsWith('/rest/v1/')){if(!a)return send(res,401,{code:'42501',message:'Fixture session required'});if(url.pathname.startsWith('/rest/v1/rpc/')){const name=url.pathname.slice(13);ident(name);if(req.method!=='POST')throw Error('Unsupported RPC verb');const p=await body(req);if(Object.keys(p).join()!=='p_request')throw Error('Unsupported RPC arguments');await f.asActor(a.id);const result=await f.call(name,p.p_request);ledger.push({kind:'rpc',name,operation_key:p.p_request.operation_key??null,replayed:result?.replayed??null});if(lostRpc===name){lostRpc=null;return send(res,503,{code:'FIXTURE_LOST_RESPONSE',message:'Committed result hidden by fixture'});}return send(res,200,result);}return rest(url,req,res,a);}
 if(url.pathname.startsWith('/storage/v1/object/')){
  const match=/^\/storage\/v1\/object\/(sign\/|authenticated\/)?(workshop-media)\/(.+)$/.exec(decodeURIComponent(url.pathname));if(!match)throw Error('Unsupported storage path');const [,mode='',bucket,path]=match;
  if(mode==='sign/'&&req.method==='GET'){const permit=signed.get(url.searchParams.get('token'));if(!permit||permit.path!==path||permit.until<Date.now())return send(res,403,{message:'Fixture signed link expired'});const file=objects.get(path);if(!file)return send(res,404,{message:'Fixture object missing'});res.writeHead(200,{'Content-Type':file.mime});res.end(file.data);return;}
  if(!a)return send(res,401,{message:'Fixture session required'});await f.asActor(a.id);const row=(await f.db.query('select object_path,mime,state from public.job_media where object_path=$1',[path])).rows[0];if(!row)return send(res,403,{message:'Media inaccessible'});
  if(mode==='sign/'&&req.method==='POST'){if(row.state!=='ready'||!objects.has(path))throw Error('Media not ready');const token=randomBytes(24).toString('hex');signed.set(token,{path,until:Date.now()+60000});return send(res,200,{signedURL:'/object/sign/'+bucket+'/'+path+'?token='+token});}
  if(mode===''&&req.method==='POST'){if(objects.has(path))return send(res,409,{message:'Fixture object exists'});const data=await bytes(req);await f.db.query('insert into storage.objects(bucket_id,name,metadata)values($1,$2,$3::jsonb)',[bucket,path,JSON.stringify({size:data.length,mimetype:row.mime})]);objects.set(path,{data,mime:row.mime});ledger.push({kind:'storage-upload-modeled',size:data.length});return send(res,200,{Id:randomUUID(),Key:bucket+'/'+path});}
  if(req.method==='GET'){const file=objects.get(path);if(!file)throw Error('Fixture object missing');res.writeHead(200,{'Content-Type':file.mime});res.end(file.data);return;}
  throw Error('Unsupported fixture storage verb');
 }
 if(url.pathname==='/__dev/login-defaults')return send(res,404,{message:'No private development credentials in fixture'});
 if(url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self' blob: data:; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; img-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; frame-src 'none'; frame-ancestors 'none'"});res.end('<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Verificación aislada</title><style>html,body,#root{height:100%;margin:0}#root{display:flex}body{overflow:hidden}</style></head><body><div id="root"></div><script src="/verification/entry.bundle?platform=web&dev=true&hot=false&lazy=false"></script></body></html>');return;}
 if(url.pathname==='/verification/entry.bundle'||url.pathname.startsWith('/assets/')){const response=await fetch('http://localhost:8081'+url.pathname+url.search);res.writeHead(response.status,{'Content-Type':response.headers.get('content-type')??'application/octet-stream'});res.end(Buffer.from(await response.arrayBuffer()));return;}
 send(res,404,{message:'Unsupported fixture route'});
}
const server=createServer((req,res)=>{serial=serial.then(()=>handle(req,res)).catch(e=>{ledger.push({kind:'error',code:e.code??'FIXTURE_PROTOCOL',message:e.message});if(!res.headersSent)send(res,400,{code:e.code??'FIXTURE_PROTOCOL',message:e.message});else res.end();});});
server.on('error',async e=>{console.error(e.code);await f.db.close();process.exitCode=1;});
server.listen(port,host,()=>console.log('READY '+origin+' (disposable SQL; synthetic Auth; external effects blocked)'));
for(const event of ['SIGINT','SIGTERM'])process.on(event,()=>server.close(async()=>{await serial;await f.db.close();process.exit(0);}));
