import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ItemError,itemErrorMessage} from './job-items';
import {materialEditErrorMessage} from './material-edit';
test('setup failures explain availability and preserve the capture without technical instructions',()=>{
 for (const message of [itemErrorMessage(new ItemError('SETUP_REQUIRED')),materialEditErrorMessage(new ItemError('SETUP_REQUIRED'))]) {
  assert.match(message,/no están habilitados|no está habilitada/);
  assert.match(message,/Conserva tu borrador/);
  assert.match(message,/soporte/);
  assert.doesNotMatch(message,/SQL|ejecuta|base de datos/i);
 }
});
test('other failures keep their existing meaning',()=>{
 assert.match(materialEditErrorMessage(new ItemError('VERSION_CONFLICT')),/modificó/);
 assert.match(itemErrorMessage(new ItemError('AUTH_REQUIRED')),/Inicia sesión/);
});
