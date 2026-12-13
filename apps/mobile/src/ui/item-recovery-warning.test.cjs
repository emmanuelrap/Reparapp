const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('item editors use the same warning when local recovery is uncertain',()=>{
 for(const file of ['JobItemsPanel.tsx','ServiceEditor.tsx','MaterialEditor.tsx']){
  const source=fs.readFileSync(path.join(__dirname,file),'utf8');
  assert.match(source,/setRestoreError\(itemRecoveryWarning\)/,file);
 }
 const copy=fs.readFileSync(path.join(__dirname,'draft-storage-copy.ts'),'utf8');
 assert.match(copy,/Podría haber un cambio pendiente; revisa los conceptos del trabajo/);
});
test('item recovery uses the shared retry focus state',()=>{
 const source=fs.readFileSync(path.join(__dirname,'JobItemsPanel.tsx'),'utf8');
 assert.match(source,/<AttentionReadState headingId=\{summaryHeadingId\} loading=\{!ready&&!restoreError\} error=\{restoreError\} onRetry=\{\(\)=>setRestoreAttempt\(n=>n\+1\)\}/);
});
