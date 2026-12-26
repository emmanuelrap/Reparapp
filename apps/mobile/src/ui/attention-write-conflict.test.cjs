const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {ItemError}=require('../domain/job-items.ts'),{commitAttentionChange}=require('../data/attention-change.ts');
const tree=ts.createSourceFile('AttentionScreen.tsx',fs.readFileSync(path.join(__dirname,'AttentionScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save')save=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(save);
const js=ts.transpileModule(`return (${save.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
test('conflict before creation preserves the capture and dispatches nothing',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id},capture={current:{title:'Local',date:'2026-11-15'}};let journalWrites=0,serviceWrites=0,conflict=false,draftError='',pending=null,busy=false;
 const request={business_id:id,job_id:id,operation_key:id,action:'create',notice_key:null,fingerprint:null,expected_revision:null,title:'Local',scheduled_on:'2026-11-15'};
 const deps={pending:null,lock:{current:false},ready:true,storageError:'',Platform:{OS:'native'},completionFocus:{current:null},setBusy:v=>busy=v,setError(){},setNoticeStatus(){},setField(){},capture,setDraftStatus(){},commitAttentionChange,scope,journal:{save:async()=>journalWrites++},service:{write:async()=>serviceWrites++},jobId:id,drafts:{write:async()=>{throw new ItemError('OPERATION_PENDING');}},setPending:v=>pending=v,attentionConfirmation:()=>'',generation:{current:0},setTitle(){},setDate(){},setDraftError:v=>draftError=v,setWriteConflict:v=>conflict=v,resource:{retry(){}},setValidationAttempt(){},setStorageError(){},ItemError};
 await new Function(...Object.keys(deps),js)(...Object.values(deps))(request);
 assert.equal(conflict,true);assert.match(draftError,/borrador guardado cambió/i);assert.equal(capture.current.title,'Local');assert.equal(journalWrites,0);assert.equal(serviceWrites,0);assert.equal(pending,null);assert.equal(busy,false);
});
