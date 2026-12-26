const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {MediaDraftStore,MediaDraftSession,MediaDraftConflict}=require('../data/media-drafts.ts');
const {MediaError}=require('../domain/job-media.ts');
test('a newer local capture survives when delayed preparation finishes',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'JobMediaPanel.tsx'),'utf8'),tree=ts.createSourceFile('panel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),nodes={};
 function visit(n){if(ts.isFunctionDeclaration(n)&&['persist','prepare','retryPrepare','reportConflict'].includes(n.name?.text))nodes[n.name.text]=n.getText(tree);ts.forEachChild(n,visit)}visit(tree);assert.equal(Object.keys(nodes).length,4);
 const js=ts.transpileModule(`${Object.values(nodes).join('\n')}\nreturn retryPrepare;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},sourceFile={uri:'fake:photo',kind:'photo',bytes:100,width:100,height:100,durationMs:null},draft={schema_version:1,id,category:'progress',caption:'Primer borrador',quality:'1080',source:sourceFile,prepared:null,pending:null};let raw=null;
 const store=new MediaDraftStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});await store.write(scope,draft);const session=new MediaDraftSession(store);await session.initialize(scope);
 let finish,started,copy=null,error='',notice='',hydrated=true;const startedPromise=new Promise(r=>started=r),response=new Promise(r=>finish=r),current={current:draft},active={current:true},locked={current:false};
 const deps={copyActive:false,setUnconfirmedDraft(){},current,active,locked,controller:{current:null},scope,editorDrafts:session,runtime:{async hold(){return {release(){}}},async prepare(){started();return response}},setBusy(){},setNotice(v){notice=v},setProgress(){},setDraft(){},setDraftError(){},setError(v){error=v},setHydrated(v){hydrated=v},setConflictCopy(v){copy=typeof v==='function'?v(copy):v},copyScope:'fixture',MediaDraftConflict,MediaError,mediaMessage:()=> 'error',AbortController};
 const run=new Function(...Object.keys(deps),js)(...Object.values(deps));const operation=run();await startedPromise;await store.write(scope,{...draft,caption:'Borrador externo'});finish({...sourceFile,quality:'1080',mime:'image/jpeg',sha256:'a'.repeat(64)});await operation;
 assert.equal((await store.read(scope)).caption,'Borrador externo');assert.equal(copy.draft.caption,'Primer borrador');assert.equal(hydrated,false);assert.match(error,/otro borrador cambió/i);assert.equal(locked.current,false);assert.match(notice,/puede quedar una copia local/i);
});
