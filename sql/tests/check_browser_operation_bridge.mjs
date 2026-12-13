// Checks this bounded local bridge, not managed Supabase Auth/PostgREST parity.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
const require=createRequire(new URL('../../apps/mobile/package.json',import.meta.url));
const {createClient}=require('@supabase/supabase-js');
const origin='http://127.0.0.1:8094';
try { await fetch(origin+'/fixture/ledger',{signal:AbortSignal.timeout(500)}); throw Error('Stop the existing owned fixture before running bridge checks'); }
catch(e){if(e.message==='Stop the existing owned fixture before running bridge checks')throw e;}
const child=spawn(process.execPath,[fileURLToPath(new URL('./browser_operation_server.mjs',import.meta.url))],{stdio:['ignore','pipe','pipe']});
let output='';child.stderr.on('data',()=>{});
const ready=new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Fixture startup timeout')),30000);child.stdout.on('data',b=>{output+=b.toString();if(output.includes('READY ')){clearTimeout(timeout);resolve();}});child.once('exit',code=>{clearTimeout(timeout);reject(Error('Fixture exited during startup: '+code));});});
const client=createClient(origin,'sb_publishable_local_fixture_only',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const call=(name,p_request)=>client.rpc(name,{p_request});
try {
 await ready;
 assert.equal((await fetch(origin+'/__dev/login-defaults')).status,404);
 assert.equal((await fetch(origin+'/fixture/lose-rpc',{method:'POST',headers:{Origin:'https://example.com'},body:JSON.stringify({name:'write_business_settings'})})).status,403);
 console.log('PASS loopback bridge rejects foreign origins and does not expose private development credentials');
 assert.equal((await client.auth.signInWithPassword({email:'owner@example.com',password:'wrong'})).error.code,'invalid_credentials');
 assert.equal((await client.auth.signUp({email:'unconfirmed@example.com',password:'LocalFixture-2026'})).error,null);
 assert.equal((await client.auth.signInWithPassword({email:'unconfirmed@example.com',password:'LocalFixture-2026'})).error.code,'email_not_confirmed');
 assert.equal((await client.auth.signInWithPassword({email:'owner@example.com',password:'LocalFixture-2026'})).error,null);
 assert.equal((await client.auth.getUser()).data.user.id,'00000000-0000-4000-8000-000000000011');
 console.log('PASS modeled Auth responses match installed SDK error codes; signup alone grants no membership');
 const profiles=await client.from('profiles').select('id,name');assert.equal(profiles.error,null);assert.equal(profiles.data.length,1);
 const members=await client.from('business_members').select('business_id,user_id,role,is_active,business:businesses(id,name,timezone)').eq('is_active',true);assert.equal(members.error,null);assert.equal(members.data[0].business.name,'Taller de verificación');
 console.log('PASS installed client reads projection and embedded business under real SQL RLS');
 const request={business_id:'00000000-0000-4000-8000-000000000001',operation_key:randomUUID(),expected_version:0,fields:{address:null,signature:'Firma local',contact_phone:null,template_blocked:null,template_progress:null,template_received:null,template_completed:null,include_summary_default:false}};
 await fetch(origin+'/fixture/lose-rpc',{method:'POST',body:JSON.stringify({name:'write_business_settings'})});
 assert.ok((await call('write_business_settings',request)).error);
 const replay=await call('write_business_settings',request);assert.equal(replay.error,null);assert.equal(replay.data.replayed,true);
 const proof=await(await fetch(origin+'/fixture/proof')).json();assert.equal(proof['private.settings_events'],1);assert.equal(proof['private.settings_receipts'],1);assert.equal(proof.settings[0].version,1);assert.equal(proof.members.length,2);
 console.log('PASS lost reply after commit replays once; exactly one event, receipt and version');
 assert.equal((await client.auth.signOut({scope:'local'})).error,null);assert.equal((await client.auth.getSession()).data.session,null);
} finally {
 client.auth.stopAutoRefresh();
 if(child.exitCode===null){const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');await exited;}
}
await assert.rejects(fetch(origin+'/fixture/ledger',{signal:AbortSignal.timeout(500)}));
console.log('PASS owned fixture stopped; disposable database no longer reachable');
