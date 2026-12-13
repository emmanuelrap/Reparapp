const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'WarrantyClaimsPanel.tsx'),'utf8'),tree=ts.createSourceFile('panel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let initializer;
function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='selectedCurrent')initializer=node.initializer;ts.forEachChild(node,visit)}visit(tree);assert.ok(initializer);
const current=new Function('selected','resource',`return ${initializer.getText(tree)}`);
const selected={id:'claim',version:1};
for(const [name,resource,expected] of [
 ['current',{loading:false,error:'',data:{claims:[{id:'claim',version:1,status:'reviewing'}]}},true],
 ['loading',{loading:true,error:'',data:{claims:[{id:'claim',version:1,status:'received'}]}},false],
 ['error',{loading:false,error:'read failed',data:{claims:[{id:'claim',version:1,status:'received'}]}},false],
 ['updated',{loading:false,error:'',data:{claims:[{id:'claim',version:2,status:'reviewing'}]}},false],
 ['closed',{loading:false,error:'',data:{claims:[{id:'claim',version:1,status:'resolved'}]}},false],
 ['missing',{loading:false,error:'',data:{claims:[]}},false]
])test(`claim selection is current only when safe: ${name}`,()=>assert.equal(current(selected,resource),expected));
