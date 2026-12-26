import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ItemError } from './job-items';
import * as team from './worker-team';

const readMessage = (error: unknown) => {
  const formatter = (team as unknown as {
    workerTeamReadError?: (error: unknown) => string;
  }).workerTeamReadError ?? team.workerTeamError;
  return formatter(error);
};

test('team query errors request a fresh consultation without inventing an operation', () => {
  const expected = 'No se pudo consultar el equipo. Vuelve a consultar para obtener información vigente.';
  for (const error of [undefined, null, new Error('unknown'), new ItemError('REMOTE_ERROR'), new ItemError('INVALID_DATA')]) {
    assert.equal(readMessage(error), expected);
    assert.doesNotMatch(readMessage(error), /guardado pendiente|cambio|pago|cargo|enlace|guardado/i);
  }
});

test('query access, setup and local recovery causes delegate their exact messages', () => {
  const expected = {
    ACCESS_DENIED: 'Solo un propietario activo puede administrar el equipo.',
    SETUP_REQUIRED: 'La gestión del equipo aún no está disponible. Contacta a soporte.',
    STORAGE_ERROR: 'No se pudo conservar o recuperar tu borrador. Reintenta sin borrar datos.',
  };
  for (const [code, message] of Object.entries(expected)) {
    const error = new ItemError(code);
    assert.equal(readMessage(error), message);
    assert.equal(team.workerTeamError(error), message);
  }
});

test('operational formatter retains intent recovery and invitation/access rejection', () => {
  const fallback = 'No se confirmó el cambio. Conserva los datos y reintenta los mismos datos.';
  for (const error of [new Error('unknown'), new ItemError('REMOTE_ERROR'), new ItemError('INVALID_DATA')]) {
    assert.equal(team.workerTeamError(error), fallback);
  }
  assert.equal(team.workerTeamError(new ItemError('INVITE_EXISTS')), 'Ya existe una invitación pendiente para ese correo. Revísala o revócala antes de crear otra.');
  assert.equal(team.workerTeamError(new ItemError('VERSION_CONFLICT')), 'El acceso cambió. Actualiza el equipo antes de decidir nuevamente.');
});

test('screen routes only the query hook to its contextual formatter', () => {
  const text = readFileSync(new URL('../ui/TeamScreen.tsx', import.meta.url), 'utf8');
  assert.match(text, /useRemoteResource\(load,false,workerTeamReadError\)/);
  assert.match(text, /await service\.write\(scope,request\)/);
  assert.match(text, /setError\(localField\?'':workerTeamError\(e\)\)/);
  assert.match(text, /await editorDrafts\.release\(scope,draft\.pending\.operation_key\)/);
  assert.match(text, /setError\(workerTeamError\(e\)\)/);
});
