import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ItemError} from './job-items';
import {catalogErrorMessage} from './service-catalog';
import {supplyErrorMessage} from './supply-catalog';
test('catalog setup errors offer a safe action without technical instructions',()=>{
 for (const f of [catalogErrorMessage,supplyErrorMessage]) {
  const message=f(new ItemError('SETUP_REQUIRED'));
  assert.match(message,/no est[aá]n? habilitad/);assert.match(message,/Si tienes una captura/);
  assert.match(message,/soporte/);assert.doesNotMatch(message,/SQL|ejecuta|base de datos/i);
 }
});
test('catalog error distinctions remain actionable',()=>{
 for (const f of [catalogErrorMessage,supplyErrorMessage]) {
  assert.match(f(new ItemError('AUTH_REQUIRED')),/Inicia sesión/);
  assert.match(f(new ItemError('VERSION_CONFLICT')),/modificó/);
  assert.match(f(new ItemError('UNAVAILABLE')),/conexión/);
 }
});
