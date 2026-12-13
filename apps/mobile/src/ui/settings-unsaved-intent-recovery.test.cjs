const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {SettingsDrafts}=require('../data/business-settings.ts'),{DraftEditSession}=require('../data/draft-edit-session.ts');
const {rememberSettingsCopy,readSettingsCopy,forgetSettingsCopy}=require('../data/settings-volatile-copy.ts');
const {defaultSettings,normalizeSettings,settingsError}=require('../domain/business-settings.ts'),{ItemError}=require('../domain/job-items.ts');
const tree=ts.createSourceFile('BusinessSettingsScreen.tsx',fs.readFileSync(path.join(__dirname,'BusinessSettingsScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),callbacks={};
function visit(n){if(ts.isVariableDeclaration(n)&&['change','save'].includes(n.name.getText(tree)))callbacks[n.name.getText(tree)]=ts.transpileModule(`return (${n.initializer.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;ts.forEachChild(n,visit)}visit(tree);

test('failed edit and intent writes retain a scoped unsaved settings copy without sending',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',business='00000000-0000-4000-8000-000000000002',other='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004';
 const scope={actorId:actor,businessId:business},draft={expectedVersion:0,fields:defaultSettings(),pending:null},values=new Map();let fail=false,visible=draft,sent=0;
 const storage={async getItem(k){return values.get(k)??null},async setItem(k,v){if(fail)throw Error('unavailable');values.set(k,v)},async removeItem(k){values.delete(k)}};
 const drafts=new SettingsDrafts(storage);await drafts.write(scope,draft);const editorDrafts=new DraftEditSession(drafts);await editorDrafts.initialize(scope);fail=true;
 const deps={copyActive:false,ready:true,draft,lock:{current:false},scope,drafts,rememberSettingsCopy,forgetSettingsCopy,latest:{current:draft},setUnconfirmedCapture(){},setDraft(v){visible=v},setField(){},editorDrafts,alive:{current:true},setDraftError(){},ItemError,conflict(){throw Error('unexpected conflict')},settingsError,normalizeSettings,randomUUID:()=>op,setBusy(){},setError(){},setReady(){},setTemplatesOpen(){},settingsLimits:{},service:{async write(){sent++}},onSaved(){throw Error('unexpected save')}};
 new Function(...Object.keys(deps),callbacks.change)(...Object.values(deps))({signature:'Firma sin conservar'});
 await new Promise(resolve=>setTimeout(resolve,0));deps.draft=visible;
 await new Function(...Object.keys(deps),callbacks.save)(...Object.values(deps))();
 assert.equal(sent,0);assert.equal(visible.pending.operation_key,op);
 assert.equal((await drafts.read(scope)).fields.signature,null);
 assert.equal(readSettingsCopy(drafts,scope).fields.signature,'Firma sin conservar');
 assert.equal(readSettingsCopy(drafts,{actorId:actor,businessId:other}),null);
});
