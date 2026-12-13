import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ItemError} from './job-items';
import {paymentErrorMessage} from './job-payments';
import {mediaMessage,MediaError} from './job-media';
import {coverMessage} from './vehicle-cover';
test('configuration failures provide safe instructions without claiming a result',()=>{
 const messages=[paymentErrorMessage(new ItemError('SETUP_REQUIRED')),mediaMessage(new MediaError('SETUP')),coverMessage(new ItemError('SETUP_REQUIRED'))];
 for(const message of messages){assert.match(message,/no est[aá]n? habilitad/);assert.match(message,/Si tienes/);assert.match(message,/soporte/);assert.doesNotMatch(message,/SQL|ejecuta|registrado|cancelado/i)}
});
test('uncertain operations and independent error causes remain distinct',()=>{
 assert.match(paymentErrorMessage(new ItemError('INVALID_DATA')),/No se pudo confirmar|no confirma/i);
 assert.match(paymentErrorMessage(new ItemError('ACCESS_DENIED')),/permiso/);
 assert.match(mediaMessage(new MediaError('PERMISSION')),/cámara/);
 assert.match(mediaMessage(new MediaError('REMOTE')),/No se confirmó/);
 assert.match(mediaMessage(new MediaError('ACCESS')),/Revisa tu cuenta y acceso antes de reintentar/);
 assert.match(coverMessage(new ItemError('VERSION_CONFLICT')),/cambió/);
});
