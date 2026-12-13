const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const domain=require('../domain/job-media.ts'),draftModule=require('./media-drafts.ts'),leases=require('./native-media-leases.ts'),items=require('../domain/job-items.ts');
test('native runtime protects a stored draft and active preview before deleting its simulated files',async()=>{
 const files=new Set(),values=new Map();
 class Directory{constructor(...parts){this.uri=parts.map(p=>typeof p==='string'?p:p.uri).join('/')}create(){}}
 class File{constructor(base,name){this.uri=name?`${base.uri}/${name}`:base}get exists(){return files.has(this.uri)}delete(){files.delete(this.uri)}}
 const modules={'expo-image-picker':{},'expo-image-manipulator':{},'expo-file-system':{Directory,File,Paths:{document:'file:///documents'}},'expo-crypto':{},'react-native':{},'../domain/job-media':domain,'../domain/job-items':items,'./media-drafts':draftModule,'./native-media-leases':leases,'./reception-storage':{createReceptionStorage:()=>({async getItem(k){return values.get(k)??null},async setItem(k,v){values.set(k,v)},async removeItem(k){values.delete(k)}})}};
 const source=fs.readFileSync(path.join(__dirname,'media-runtime.native.ts'),'utf8'),js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,exports={};new Function('require','exports',js)(name=>{if(!(name in modules))throw Error(`Unexpected module: ${name}`);return modules[name]},exports);
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},base=`file:///documents/workshop-media/${id}/${id}/${id}/${id}`,uri=`${base}-source.jpg`,runtime=exports.createMediaRuntime(),draft={schema_version:1,id,category:'progress',caption:'',quality:'1080',source:{uri,kind:'photo',bytes:1,width:1,height:1,durationMs:null},prepared:null,pending:null};files.add(uri);
 await runtime.drafts.write(scope,draft);await assert.rejects(runtime.cleanup(scope,draft),{code:'STORAGE'});assert.equal(files.has(uri),true);
 const view=await runtime.preview(scope,id,draft.source);assert.equal(await runtime.drafts.clear(scope,draft),true);await assert.rejects(runtime.cleanup(scope,draft),{code:'STORAGE'});assert.equal(files.has(uri),true);
 view.release();await runtime.cleanup(scope,draft);assert.equal(files.has(uri),false);assert.equal(await runtime.drafts.read(scope),null);
});
