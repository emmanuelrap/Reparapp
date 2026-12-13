import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./PasswordRecoveryScreen.tsx',import.meta.url),'utf8');

// Structural guards; isolated browser rendering supplies UI evidence.
test('confirmed update failure retires credential inputs and exposes only completion',()=>{
 assert.match(source,/e.code==='SIGN_OUT'\)\{setStage\('closing'\);setPassword\(''\);setConfirmation\(''\);setToken\(''\);\}/);
 assert.match(source,/stage==='request'\|\|stage==='verify'\?<FieldInput/);
 assert.match(source,/stage==='closing'\?<Button[^\n]+await service.finish\(\);setStage\('done'\)/);
 assert.match(source,/<DataState error=\{error&&!inputError\?error:undefined\}/);
 assert.match(source,/<AccessPage title=\{stage==='closing'\?'Finalizar recuperación':'Recuperar contraseña'\}/);
});
