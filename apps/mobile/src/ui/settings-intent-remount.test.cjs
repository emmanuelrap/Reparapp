const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const {SettingsDrafts} = require('../data/business-settings.ts'), {DraftEditSession} = require('../data/draft-edit-session.ts');
const {defaultSettings, normalizeSettings, settingsError} = require('../domain/business-settings.ts'), {ItemError} = require('../domain/job-items.ts');
const source = fs.readFileSync(path.join(__dirname, 'BusinessSettingsScreen.tsx'), 'utf8');
const tree = ts.createSourceFile('screen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let save;
function visit(n) { if (ts.isVariableDeclaration(n) && n.name.getText(tree) === 'save') save = n.initializer; ts.forEachChild(n, visit); }
visit(tree); assert.ok(save);
const js = ts.transpileModule(`return ${save.getText(tree)};`, {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;

for (const mode of ['before', 'after']) test(`settings remount after intent write fails ${mode} persistence`, async () => {
  const actor='00000000-0000-4000-8000-000000000001', business='00000000-0000-4000-8000-000000000002';
  const first='00000000-0000-4000-8000-000000000003', second='00000000-0000-4000-8000-000000000004';
  const scope={actorId:actor,businessId:business}, draft={expectedVersion:0,fields:{...defaultSettings(),signature:'Firma ficticia'},pending:null};
  const values=new Map(); let fail=false, sent=[];
  const storage={async getItem(k){return values.get(k)??null;},async setItem(k,v){if(fail&&JSON.parse(v).pending){if(mode==='after')values.set(k,v);throw Error('write failed');}values.set(k,v);},async removeItem(k){values.delete(k);}};
  const drafts=new SettingsDrafts(storage); await drafts.write(scope,draft);
  async function editorFor(current, operationKey) {
    const editor=new DraftEditSession(drafts); await editor.initialize(scope); let visible=current;
    const deps={copyActive:false,draft:current,ready:true,latest:{current},editorDrafts:editor,setReady(){},lock:{current:false},setBusy(){},setError(){},setField(){},normalizeSettings,scope,randomUUID:()=>operationKey,drafts,alive:{current:true},setDraftError(){},setUnconfirmedCapture(){},setDraft:v=>visible=v,service:{async write(_scope,request){sent.push(request);}},onSaved(){},ItemError,settingsError,setTemplatesOpen(){},settingsLimits:{}};
    return {run:()=>new Function(...Object.keys(deps),js)(...Object.values(deps))(), getVisible:()=>visible};
  }
  const initial=await editorFor(draft,first); fail=true; await initial.run();
  assert.equal(sent.length,0); assert.equal(initial.getVisible().pending.operation_key,first);
  const recovered=await drafts.read(scope); assert.equal(recovered.fields.signature,'Firma ficticia');
  assert.equal(recovered.pending?.operation_key??null,mode==='after'?first:null);
  fail=false; const remounted=await editorFor(recovered,second); await remounted.run();
  assert.equal(sent.length,1); assert.equal(sent[0].operation_key,mode==='after'?first:second);
  assert.equal(sent[0].fields.signature,'Firma ficticia'); assert.equal(await drafts.read(scope),null);
});
