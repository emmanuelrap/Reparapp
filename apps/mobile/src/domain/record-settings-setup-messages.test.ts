import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ItemError} from './job-items';
import {recordError} from './customer-records';
import {settingsError,settingsReadError} from './business-settings';
test('record and settings setup errors direct people to support without SQL',()=>{
 for (const f of [recordError,settingsError,settingsReadError]) {
  const message=f(new ItemError('SETUP_REQUIRED'));
  assert.match(message,/no est[aá]n? habilitad/);assert.match(message,/Conserva tu borrador|Si tienes un borrador/);
  assert.match(message,/soporte/);assert.doesNotMatch(message,/SQL|ejecuta|base de datos/i);
 }
});
test('conflict and storage errors stay distinct from configuration',()=>{
 for (const f of [recordError,settingsError]) {
  assert.match(f(new ItemError('VERSION_CONFLICT')),/cambi/);
  assert.match(f(new ItemError('STORAGE_ERROR')),/borrador/);
  assert.doesNotMatch(f(new ItemError('ACCESS_DENIED')),/soporte/);
 }
});
