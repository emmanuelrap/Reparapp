const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('pending claim creation warns about the current item conditions without changing retry',()=>{
 const source=fs.readFileSync(path.join(__dirname,'WarrantyClaimsPanel.tsx'),'utf8');
 assert.match(source,/pending\.action==='create'&&!unsentCleanupFailed/);
 assert.match(source,/Si la reclamación aún no se registró, el reintento usará las condiciones vigentes del concepto/);
 assert.match(source,/!resource\.loading&&!resource\.error\?resource\.data\?\.items\.find\(item=>item\.id===pending\.item_id\)/);
 for(const field of ['pendingItem.name','pendingItem.warranty_months','pendingItem.warranty_coverage','pendingItem.warranty_exclusions','pendingItem.store_name','pendingItem.purchased_on','pending.problem'])assert.ok(source.includes(field),field);
 assert.match(source,/No se pudieron consultar las condiciones actuales del concepto/);
 assert.match(source,/Consultando las condiciones actuales del concepto/);
 assert.match(source,/El concepto de esta reclamación no aparece en la información actual/);
 assert.match(source,/<Text selectable style=\{longTextWrap\}>\{`Falla reportada: \$\{pending\.problem/);
 assert.match(source,/onPress=\{\(\)=>saveWithFocus\(pending\)\}>Reintentar guardado/);
});
