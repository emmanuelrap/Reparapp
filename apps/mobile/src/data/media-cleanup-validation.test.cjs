const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {MediaError}=require('../domain/job-media.ts');
const {acquireNativeMediaLease,requireNativeMediaIdle}=require('./native-media-leases.ts');
function cleanup(file,deps){const supplied=deps.drafts??{async read(){return null}};deps={requireNativeMediaIdle,...deps,drafts:{async runNativeCleanup(s,id,remove){const d=await supplied.read(s);if(d?.id===id)throw new MediaError('STORAGE');remove()}}};const source=fs.readFileSync(path.join(__dirname,file),'utf8'),tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let method;function visit(n){if(ts.isMethodDeclaration(n)&&n.name?.getText(tree)==='cleanup')method=n;ts.forEachChild(n,visit)}visit(tree);assert.ok(method);const text=`return ({${method.getText(tree)}}).cleanup;`,js=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;return new Function(...Object.keys(deps),js)(...Object.values(deps));}
test('native cleanup does not delete files belonging to an existing or unreadable draft',async()=>{
 const scope={actorId:'a',businessId:'b',jobId:'j'},draft={id:'id',source:{uri:'id-source.jpg',kind:'photo'},prepared:{uri:'id-prepared.jpg',kind:'photo'}};
 for(const saved of ['same','unreadable']){const deleted=[],fn=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){return {exists:true,delete(){deleted.push(uri)}}},MediaError,drafts:{async read(){if(saved==='unreadable')throw Error('unreadable');return {id:'id'}}}});await assert.rejects(fn(scope,draft));assert.deepEqual(deleted,[]);}
});
test('native cleanup rechecks active views after the asynchronous draft read',async()=>{
 let finish,entered;const gate=new Promise(resolve=>{finish=resolve}),started=new Promise(resolve=>{entered=resolve}),scope={actorId:'a',businessId:'b',jobId:'j'},deleted=[];
 const fn=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){return {exists:true,delete(){deleted.push(uri)}}},MediaError,drafts:{async read(){entered();await gate;return null}}});
 const operation=fn(scope,{id:'id',source:{uri:'id-source.jpg',kind:'photo'},prepared:null});const result=operation.catch(e=>e);await started;const release=acquireNativeMediaLease(scope,'id');finish();assert.equal((await result).code,'STORAGE');assert.deepEqual(deleted,[]);release();
});
test('native cleanup can be retried with the same reference after a partial file failure',async()=>{
 const paths=new Set(['id-source.jpg','id-prepared.jpg']);let fail=true;
 const fn=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){return {get exists(){return paths.has(uri)},delete(){if(uri==='id-prepared.jpg'&&fail){fail=false;throw Error('Simulated disk failure')}paths.delete(uri)}}},MediaError});
 const scope={actorId:'a',businessId:'b',jobId:'j'},draft={id:'id',source:{uri:'id-source.jpg',kind:'photo'},prepared:{uri:'id-prepared.jpg',kind:'photo'}};
 await assert.rejects(fn(scope,draft));assert.equal(paths.has('id-source.jpg'),false);assert.equal(paths.has('id-prepared.jpg'),true);
 await fn(scope,draft);assert.equal(paths.size,0);
});
test('native cleanup validates every path before deleting any file',async()=>{const deleted=[],fn=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){if(uri==='invalid')throw new MediaError('STORAGE');return {exists:true,delete(){deleted.push(uri)}}},MediaError});await assert.rejects(fn({}, {id:'id',source:{uri:'id-source.mp4',kind:'video'},prepared:{uri:'invalid',kind:'video'}}),e=>e.code==='STORAGE');assert.deepEqual(deleted,[])});
test('web cleanup rejects an invalid source before deleting prepared or source bytes',async()=>{const deleted=[],prefix='base:',fn=cleanup('media-runtime.web.ts',{fileKey(_s,_id,suffix){return prefix+suffix},async deleteFiles(_s,_id,keys){deleted.push(...keys)},MediaError});await assert.rejects(fn({}, {id:'id',source:{uri:'invalid'},prepared:{uri:prefix+'prepared-'+('a'.repeat(64))}}),e=>e.code==='STORAGE');assert.deepEqual(deleted,[])});
test('valid native and web captures still clean the exact expected files',async()=>{const native=[],web=[],prefix='base:',n=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){return {exists:true,delete(){native.push(uri)}}},MediaError}),w=cleanup('media-runtime.web.ts',{fileKey(_s,_id,suffix){return prefix+suffix},async previewLease(){return {release(){}}},async deleteFiles(_s,_id,keys){web.push(...keys)},MediaError});await n({}, {id:'id',source:{uri:'id-source.jpg',kind:'photo'},prepared:{uri:'id-prepared.jpg',kind:'photo'}});assert.deepEqual(native,['id-source.jpg','id-prepared.jpg']);const sha='a'.repeat(64),prepared=prefix+'prepared-'+sha;await w({}, {id:'id',source:{uri:prefix+'source'},prepared:{uri:prepared,sha256:sha}});assert.deepEqual(web,[prepared,prefix+'source']);});
test('web cleanup refuses a prepared reference belonging to another content hash',async()=>{const deleted=[],prefix='base:',fn=cleanup('media-runtime.web.ts',{fileKey(_s,_id,suffix){return prefix+suffix},async previewLease(){return {release(){}}},async deleteFiles(_s,_id,keys){deleted.push(...keys)},MediaError});await assert.rejects(fn({}, {id:'id',source:{uri:prefix+'source'},prepared:{uri:prefix+'prepared-'+('b'.repeat(64)),sha256:'a'.repeat(64)}}),e=>e.code==='STORAGE');assert.deepEqual(deleted,[])});
test('native cleanup refuses a prepared reference belonging to another content hash',async()=>{const deleted=[],fn=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){return {exists:true,delete(){deleted.push(uri)}}},MediaError});await assert.rejects(fn({}, {id:'id',source:{uri:'id-source.mp4',kind:'video'},prepared:{uri:'id-prepared-'+('b'.repeat(64))+'.mp4',kind:'video',sha256:'a'.repeat(64)}}),e=>e.code==='STORAGE');assert.deepEqual(deleted,[])});
test('native cleanup rejects swapped roles and wrong extensions before deleting files',async()=>{const deleted=[],fn=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){return {exists:true,delete(){deleted.push(uri)}}},MediaError});for(const draft of [{source:{uri:'id-prepared.jpg',kind:'photo'},prepared:null},{source:{uri:'id-source.mp4',kind:'video'},prepared:{uri:'id-prepared.jpg',kind:'video'}},{source:{uri:'id-source.mp4',kind:'invalid'},prepared:null}])await assert.rejects(fn({}, {id:'id',...draft}),e=>e.code==='STORAGE');assert.deepEqual(deleted,[])});
test('web cleanup retains support for the legacy unversioned prepared key',async()=>{const deleted=[],prefix='base:',fn=cleanup('media-runtime.web.ts',{fileKey(_s,_id,suffix){return prefix+suffix},async previewLease(){return {release(){}}},async deleteFiles(_s,_id,keys){deleted.push(...keys)},MediaError});await fn({}, {id:'id',source:{uri:prefix+'source'},prepared:{uri:prefix+'prepared',sha256:'a'.repeat(64)}});assert.deepEqual(deleted,[prefix+'prepared',prefix+'source'])});
test('web cleanup waits until its exclusive lease is released before resolving',async()=>{
 let finish,releaseCalled;const released=new Promise(resolve=>{finish=resolve}),started=new Promise(resolve=>{releaseCalled=resolve});
 const fn=cleanup('media-runtime.web.ts',{fileKey(_s,_id,suffix){return 'base:'+suffix},async previewLease(){return {release(){releaseCalled();return released}}},async deleteFiles(){},MediaError});
 let settled=false;const operation=fn({}, {id:'id',source:{uri:'base:source'},prepared:null}).then(()=>{settled=true});await started;await new Promise(resolve=>setImmediate(resolve));assert.equal(settled,false);finish();await operation;assert.equal(settled,true);
});
test('web preview failure waits for the shared lease to be released',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'media-runtime.web.ts'),'utf8'),tree=ts.createSourceFile('media-runtime.web.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let method;function visit(n){if(ts.isMethodDeclaration(n)&&n.name?.getText(tree)==='preview')method=n;ts.forEachChild(n,visit)}visit(tree);assert.ok(method);
 const js=ts.transpileModule(`return ({${method.getText(tree)}}).preview;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 let finish,releaseCalled;const released=new Promise(resolve=>{finish=resolve}),started=new Promise(resolve=>{releaseCalled=resolve}),original=Error('Fallo ficticio');
 const fn=new Function('globalThis','previewLease','blob','URL',js)({navigator:{locks:{}}},async()=>({release(){releaseCalled();return released}}),async()=>{throw original},{});
 let settled=false;const operation=fn({},'id',{}).catch(e=>{assert.equal(e,original);settled=true});await started;await new Promise(resolve=>setImmediate(resolve));assert.equal(settled,false);finish();await operation;assert.equal(settled,true);
});
test('native cleanup preserves files while another view holds a same-runtime lease',async()=>{
 const scope={actorId:'a',businessId:'b',jobId:'j'},deleted=[],release=acquireNativeMediaLease(scope,'id'),fn=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){return {exists:true,delete(){deleted.push(uri)}}},MediaError,requireNativeMediaIdle});
 const draft={id:'id',source:{uri:'id-source.jpg',kind:'photo'},prepared:{uri:'id-prepared.jpg',kind:'photo'}};
 try{await assert.rejects(fn(scope,draft),{code:'STORAGE'});assert.deepEqual(deleted,[]);}finally{release()}
 await fn(scope,draft);assert.deepEqual(deleted,['id-source.jpg','id-prepared.jpg']);
});
test('native preview acquires an idempotent same-runtime lease until released',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'media-runtime.native.ts'),'utf8'),tree=ts.createSourceFile('native.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let method;function visit(n){if(ts.isMethodDeclaration(n)&&n.name?.getText(tree)==='preview')method=n;ts.forEachChild(n,visit)}visit(tree);assert.ok(method);
 const js=ts.transpileModule(`return ({${method.getText(tree)}}).preview;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const preview=new Function('owned','MediaError','acquireNativeMediaLease',js)((_s,_id,uri)=>({exists:true,uri}),MediaError,acquireNativeMediaLease),scope={actorId:'a',businessId:'b',jobId:'j'};
 const first=await preview(scope,'id',{uri:'one'}),second=await preview(scope,'id',{uri:'two'});assert.throws(()=>requireNativeMediaIdle(scope,'id'));first.release();first.release();assert.throws(()=>requireNativeMediaIdle(scope,'id'));second.release();assert.doesNotThrow(()=>requireNativeMediaIdle(scope,'id'));
});
test('native reading protects bytes against same-runtime cleanup until it settles',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'media-runtime.native.ts'),'utf8'),tree=ts.createSourceFile('native.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let method;function visit(n){if(ts.isMethodDeclaration(n)&&n.name?.getText(tree)==='body')method=n;ts.forEachChild(n,visit)}visit(tree);assert.ok(method);
 const js=ts.transpileModule(`return ({${method.getText(tree)}}).body;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 let finish,entered;const gate=new Promise(resolve=>{finish=resolve}),started=new Promise(resolve=>{entered=resolve}),bytes=new ArrayBuffer(4),scope={actorId:'a',businessId:'b',jobId:'j'};
 const fn=new Function('owned','MediaError','validatePrepared','hash','acquireNativeMediaLease',js)(()=>({exists:true,size:4,async arrayBuffer(){entered();await gate;return bytes}}),MediaError,()=>{},async()=> 'ok',acquireNativeMediaLease);
 const reading=fn(scope,'id',{uri:'file',bytes:4,sha256:'ok'});await started;assert.throws(()=>requireNativeMediaIdle(scope,'id'));finish();assert.equal(await reading,bytes);assert.doesNotThrow(()=>requireNativeMediaIdle(scope,'id'));
});
test('native reading releases the reservation after read and integrity failures',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'media-runtime.native.ts'),'utf8'),tree=ts.createSourceFile('native.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let method;function visit(n){if(ts.isMethodDeclaration(n)&&n.name?.getText(tree)==='body')method=n;ts.forEachChild(n,visit)}visit(tree);assert.ok(method);
 const js=ts.transpileModule(`return ({${method.getText(tree)}}).body;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,scope={actorId:'a',businessId:'b',jobId:'j'};
 for(const failRead of [false,true]){const fn=new Function('owned','MediaError','validatePrepared','hash','acquireNativeMediaLease',js)(()=>({exists:true,size:4,async arrayBuffer(){if(failRead)throw Error('Fallo ficticio');return new ArrayBuffer(4)}}),MediaError,()=>{},async()=> 'wrong',acquireNativeMediaLease);await assert.rejects(fn(scope,'id',{uri:'file',bytes:4,sha256:'expected'}));assert.doesNotThrow(()=>requireNativeMediaIdle(scope,'id'));}
});
test('native preparation protects its original until success or failure',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'media-runtime.native.ts'),'utf8'),tree=ts.createSourceFile('native.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let method;function visit(n){if(ts.isMethodDeclaration(n)&&n.name?.getText(tree)==='prepare')method=n;ts.forEachChild(n,visit)}visit(tree);assert.ok(method);
 const js=ts.transpileModule(`return ({${method.getText(tree)}}).prepare;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 for(const fail of [false,true]){
  let finish,entered;const gate=new Promise(resolve=>{finish=resolve}),started=new Promise(resolve=>{entered=resolve}),scope={actorId:'a',businessId:'b',jobId:'j'};
  const manipulator={manipulate(){return {async renderAsync(){entered();await gate;if(fail)throw Error('Fallo ficticio');return {async saveAsync(){return {uri:'temp',width:100,height:100}}}}}}};
  class File{constructor(){this.exists=true;this.size=4;this.uri='prepared'}async arrayBuffer(){return new ArrayBuffer(4)}copy(){}}
  const fn=new Function('validateSource','owned','MediaError','acquireNativeMediaLease','ImageManipulator','SaveFormat','File','mediaLimits','hash','validatePrepared','folder',js)(()=>{},()=>({exists:true}),MediaError,acquireNativeMediaLease,manipulator,{JPEG:'jpg'},File,{photoBytes:100,videoBytes:100},async()=> 'a'.repeat(64),()=>{},()=>({}));
  const running=fn(scope,'id',{uri:'source',kind:'photo',width:100,height:100,bytes:4},'1080',new AbortController().signal,()=>{});const outcome=running.then(()=>null,e=>e);await started;assert.throws(()=>requireNativeMediaIdle(scope,'id'));finish();const result=await outcome;if(fail)assert.ok(result);else assert.equal(result,null);assert.doesNotThrow(()=>requireNativeMediaIdle(scope,'id'));
 }
});
test('native handoff reservation prevents cleanup while prepared metadata is being persisted',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'media-runtime.native.ts'),'utf8'),tree=ts.createSourceFile('native.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let method;function visit(n){if(ts.isMethodDeclaration(n)&&n.name?.getText(tree)==='hold')method=n;ts.forEachChild(n,visit)}visit(tree);assert.ok(method);
 const js=ts.transpileModule(`return ({${method.getText(tree)}}).hold;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,hold=new Function('mediaLocalKey','itemUuid','MediaError','acquireNativeMediaLease',js)(()=>'',()=>true,MediaError,acquireNativeMediaLease);
 const scope={actorId:'a',businessId:'b',jobId:'j'},deleted=[],fn=cleanup('media-runtime.native.ts',{owned(_s,_id,uri){return {exists:true,delete(){deleted.push(uri)}}},MediaError}),draft={id:'id',source:{uri:'id-source.jpg',kind:'photo'},prepared:{uri:'id-prepared.jpg',kind:'photo'}};
 const lease=await hold(scope,'id',new AbortController().signal);try{await assert.rejects(fn(scope,draft),{code:'STORAGE'});assert.deepEqual(deleted,[]);}finally{lease.release()};await fn(scope,draft);assert.equal(deleted.length,2);
});
