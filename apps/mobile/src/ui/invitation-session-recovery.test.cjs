const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const {WorkerTeamService}=require('../data/worker-team.ts'),{AcceptanceDrafts}=require('../data/incoming-invite.ts');
const {ItemError}=require('../domain/job-items.ts'),{workerInvitationError}=require('../domain/worker-team.ts');
const tree=ts.createSourceFile('WorkerInvitationScreen.tsx',fs.readFileSync(path.join(__dirname,'WorkerInvitationScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let accept;
function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='accept'&&n.initializer&&ts.isArrowFunction(n.initializer))accept=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(accept);
const js=ts.transpileModule(`return (${accept.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
test('invitation acceptance preserves and replays the same attempt after session changes',async()=>{
 const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004',token='a'.repeat(64),at='2026-10-06T12:00:00Z';
 const invite={id,business_id:biz,email:'worker@example.invalid',state:'accepted',version:2,created_at:at,expires_at:'2026-10-13T12:00:00Z',accepted_by:actor,accepted_at:at,revoked_at:null};
 const member={id,business_id:biz,user_id:actor,name:'Prueba',username:null,role:'operator',is_active:true,version:1};
 let raw=null,current=actor,calls=0,draft={schema_version:1,name:'Prueba',username:'',pending:null,confirmed:null},error='';const requests=[];
 const drafts=new AcceptanceDrafts({async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}});
 const service=new WorkerTeamService({async rpc(name,r){requests.push(r);calls++;if(calls===1)current=other;return {data:{ok:true,replayed:calls>1,data:{kind:'acceptance',invite,member}},error:null}}},async()=>current);
 const invoke=async()=>{const deps={lock:{current:false},loading:false,draft,preview:{invite:{id,business_id:biz}},setField(){},setError(v){error=v},autosave:{current:null},confirmationOrigin:{current:undefined},Platform:{OS:'test'},setBusy(){},setAccepting(){},effectiveToken:token,randomUUID:()=>op,drafts,person:{id:actor},service,alive:{current:true},setAttempt(){},setDraftError(){},workerInvitationError,async recover(){draft=await drafts.read(actor)},ItemError};
  await new Function(...Object.keys(deps),js)(...Object.values(deps))();};
 await invoke();assert.match(error,/sesión cambió/i);assert.equal(draft.pending.request.operation_key,op);assert.equal(draft.confirmed,null);
 current=actor;await invoke();assert.equal(calls,2);assert.deepEqual(requests[0],requests[1]);assert.equal(draft.pending,null);assert.equal(draft.confirmed.inviteId,id);
});
