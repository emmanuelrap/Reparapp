const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {BusinessSettingsService,SettingsDrafts}=require('../data/business-settings.ts'),{DraftEditSession}=require('../data/draft-edit-session.ts');
const {defaultSettings,normalizeSettings,settingsError}=require('../domain/business-settings.ts'),{ItemError}=require('../domain/job-items.ts');
const tree=ts.createSourceFile('screen.tsx',fs.readFileSync(path.join(__dirname,'BusinessSettingsScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save')save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);
const js=ts.transpileModule(`return (${save.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
test('two isolated settings captures retain the rejected edit after a simulated version conflict',async()=>{
 const id='00000000-0000-4000-8000-000000000001',first='00000000-0000-4000-8000-000000000002',second='00000000-0000-4000-8000-000000000003',scope={actorId:id,businessId:id};
 let remote={business_id:id,name:'Negocio ficticio',timezone:'America/Mazatlan',currency:'MXN',version:0,fields:defaultSettings()},writes=0;
 const service=new BusinessSettingsService({async read(){return {data:[],error:null}},async rpc(_name,request){if(request.expected_version!==remote.version)return {data:null,error:{code:'P0001',message:'VERSION_CONFLICT'}};writes++;remote={...remote,version:remote.version+1,fields:request.fields};return {data:{ok:true,replayed:false,data:{changed:true,entry:remote}},error:null}}},async()=>id);
 async function createEditor(signature,operationKey){const map=new Map(),storage={async getItem(k){return map.get(k)??null},async setItem(k,v){map.set(k,v)},async removeItem(k){map.delete(k)}},drafts=new SettingsDrafts(storage),editorDrafts=new DraftEditSession(drafts),draft={expectedVersion:0,fields:{...defaultSettings(),signature},pending:null};await editorDrafts.initialize(scope);await editorDrafts.write(scope,draft);let visible=draft,error='',saved=false;
  const deps={copyActive:false,ready:true,draft,latest:{current:draft},editorDrafts,drafts,scope,lock:{current:false},alive:{current:true},normalizeSettings,randomUUID:()=>operationKey,service,ItemError,settingsError,settingsLimits:{},setBusy(){},setError:v=>error=v,setField(){},setUnconfirmedCapture(){},setDraft:v=>visible=v,setDraftError(){},setReady(){},setVersionConflict(){},setTemplatesOpen(){},onSaved(){saved=true}};
  return {run:()=>new Function(...Object.keys(deps),js)(...Object.values(deps))(),read:()=>drafts.read(scope),state:()=>({visible,error,saved})};}
 const a=await createEditor('Firma primera',first),b=await createEditor('Firma segunda',second);
 await a.run();await b.run();assert.equal(writes,1);assert.equal(remote.fields.signature,'Firma primera');assert.equal(a.state().saved,true);assert.equal(await a.read(),null);
 const retained=await b.read();assert.equal(b.state().saved,false);assert.match(b.state().error,/ajustes cambiaron/i);assert.equal(retained.fields.signature,'Firma segunda');assert.equal(retained.pending,null);assert.equal(b.state().visible.fields.signature,'Firma segunda');
});
