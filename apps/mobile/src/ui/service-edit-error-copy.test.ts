import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=readFileSync(new URL('./ServiceEditor.tsx',import.meta.url),'utf8');
test('service edit failure copy does not prescribe setup or infer why a validation failed',()=>{
 assert.match(source,/La edición de servicios aún no está habilitada\. Conserva tu borrador y contacta a soporte\./);
 assert.match(source,/No se aceptó el cambio del servicio\. Revisa los datos y el servicio seleccionado\. El borrador se conserva\./);
 assert.doesNotMatch(source,/SQL 10|SQL 15/);
});
test('rejection still clears only the frozen pending intention and retains the draft',()=>{
 assert.match(source,/current.current\?\.pending && 'service_template_id' in current.current.pending/);
 assert.match(source,/await editorDrafts.releasePending\(scope,frozen.pending!.operation_key\)/);
 assert.match(source,/onSaved\(\)/);
});
