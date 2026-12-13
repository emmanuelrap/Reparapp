const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const {DetailsDrafts}=require('../data/details-drafts.ts'),{DraftEditSession}=require('../data/draft-edit-session.ts');
const {WorkshopReader}=require('../data/workshop-read.ts'),{createSeed}=require('../data/seed.ts');
const {normalizeDetails}=require('../domain/job-details.ts'),{ItemError}=require('../domain/job-items.ts');
test('diagnosis keeps its pending capture when access changes before a remote rejection',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'DiagnosisPanel.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);
 const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const seed=createSeed(),member=seed.business_members.find(m=>m.role==='owner'&&m.is_active),actor=member.user_id,business=member.business_id,job=seed.jobs.find(j=>j.business_id===business);
 const scope={actorId:actor,businessId:business,jobId:job.id},key='00000000-0000-4000-8000-000000000003';let access=true,raw=null,sends=0,done=0,error='';
 const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}},drafts=new DetailsDrafts(storage),editorDrafts=new DraftEditSession(drafts);
 const initial={version:1,baseVersion:1,original:null,diagnosis:'Fuga ficticia',reason:'',pending:null};await editorDrafts.initialize(scope);await editorDrafts.write(scope,initial);
 const reader=new WorkshopReader({async read(table){return {data:table==='profiles'?[{id:actor,name:'Prueba',username:null}]:access?[{...member,business:seed.businesses.find(b=>b.id===business)}]:[],error:null}},
  async rpc(){sends++;access=false;return {data:null,error:{code:'P0001',message:'VERSION_CONFLICT'}}}});
 const current={current:initial},deps={copyActive:false,setUnconfirmedDraft(){},saving:{current:false},refreshAfterRecovery:{current:false},ready:true,current,setBusy(){},setError(v){error=v},setReasonError(){},setValidationAttempt(){},scope,normalizeDetails,randomUUID:()=>key,setDraft(){},drafts,editorDrafts,reader,alive:{current:true},setEditing(){},setNotice(){},onSaved(){done++},ItemError,setReady(){}};
 await new Function(...Object.keys(deps),js)(...Object.values(deps))();
 const stored=await drafts.read(scope);assert.equal(sends,1);assert.equal(done,0);assert.equal(stored.pending.operation_key,key);assert.equal(current.current.pending.operation_key,key);assert.match(error,/no se confirmó/i);
});
