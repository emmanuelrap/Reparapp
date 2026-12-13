const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const {WorkerTeamService}=require('../data/worker-team.ts'),{TeamDrafts,TeamDraftSession}=require('../data/team-drafts.ts');
const {ItemError}=require('../domain/job-items.ts'),{inviteBaseUrl,workerTeamError}=require('../domain/worker-team.ts');
const tree=ts.createSourceFile('TeamScreen.tsx',fs.readFileSync(path.join(__dirname,'TeamScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);
const js=ts.transpileModule(`return (${save.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
test('team retry retains its exact invitation intent after session changes',async()=>{
 const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004',token='a'.repeat(64),scope={actorId:actor,businessId:biz};
 const request={business_id:biz,operation_key:op,action:'invite',email:'worker@example.invalid',token},at='2026-10-06T12:00:00Z';
 const invite={id,business_id:biz,email:request.email,state:'pending',version:1,created_at:at,expires_at:'2026-10-13T12:00:00Z',accepted_by:null,accepted_at:null,revoked_at:null};
 let raw=null,current=actor,calls=0,storedDraft,errors=[];const requests=[];
 const store=new TeamDrafts({async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}}),editorDrafts=new TeamDraftSession(store);
 await editorDrafts.initialize(scope);const initial={schema_version:1,email:request.email,baseUrl:'https://example.invalid/',pending:null,link:null};await editorDrafts.write(scope,initial);storedDraft=initial;
 const service=new WorkerTeamService({async rpc(name,r){requests.push(r);calls++;if(calls===1)current=other;return {data:{ok:true,replayed:calls>1,data:{kind:'invite',entry:invite}},error:null}}},async()=>current);
 const invoke=async()=>{const deps={copyActiveRef:{current:false},readState:{current:{loading:false,error:''}},draft:storedDraft,role:'owner',lock:{current:false},alive:{current:true},setBusy(){},setError(v){errors.push(v)},setConfirm(){},inviteBaseUrl,editorDrafts,scope,setDraft(v){storedDraft=v},service,r:{retry(){}},workerTeamError,setField(){},setInviteOpen(){},setConflictCopy(){},copyScope:'fixture',ItemError};
  await new Function(...Object.keys(deps),js)(...Object.values(deps))(request);};
 await invoke();assert.deepEqual((await store.read(scope)).pending,request);assert.match(errors.at(-1),/sesión cambió/i);assert.equal(storedDraft.link,null);
 current=actor;await invoke();assert.equal(calls,2);assert.deepEqual(requests[0],requests[1]);const final=await store.read(scope);assert.equal(final.pending,null);assert.equal(final.link.id,id);
});
