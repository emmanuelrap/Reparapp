const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
function expression(file,name,args){const source=fs.readFileSync(path.join(__dirname,file),'utf8'),tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let node;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)===name)node=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(node);return new Function(...args,`return ${node.getText(tree)}`)}
const intervention=expression('ClaimInterventionsPanel.tsx','selectedCurrent',['selected','resource']);
const selected={id:'claim',version:1},entry={id:'claim',version:1,status:'received'};
for(const [name,loading,error,entries,links,expected] of [
 ['valid',false,'',[entry],[],true],['loading',true,'',[entry],[],false],['failure',false,'error',[entry],[],false],
 ['new version',false,'',[{...entry,version:2}],[],false],['closed',false,'',[{...entry,status:'resolved'}],[],false],
 ['already linked',false,'',[entry],[{claim_id:'claim'}],false],['missing',false,'',[],[],false]
])test(`intervention selection: ${name}`,()=>assert.equal(intervention(selected,{loading,error,data:{entries,links}}),expected));
const replacement=expression('MaterialReplacementsPanel.tsx','confirmationCurrent',['confirmationData','resource','data','eligible','available','item']);
const snapshot={claim:{id:'claim'},items:[{id:'item'}]},available=[{id:'item'}];
for(const [name,data,loading,error,eligible,items,expected] of [
 ['valid',snapshot,false,'',true,available,true],['loading',snapshot,true,'',true,available,false],
 ['failure',snapshot,false,'error',true,available,false],['new read',{...snapshot},false,'',true,available,false],
 ['claim unavailable',snapshot,false,'',false,available,false],['piece unavailable',snapshot,false,'',true,[],false]
])test(`replacement confirmation: ${name}`,()=>assert.equal(replacement(snapshot,{loading,error},data,eligible,items,'item'),expected));
