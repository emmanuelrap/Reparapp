import assert from 'node:assert/strict';
import {test} from 'node:test';
import {workshopDocumentTitle} from './navigation-title';
test('workshop access gate has a title before a navigator exists',()=>{
  assert.equal(workshopDocumentTitle(),'Acceso al taller');
  assert.equal(workshopDocumentTitle({title:undefined}),'Acceso al taller');
  assert.equal(workshopDocumentTitle({title:' '}),'Acceso al taller');
  assert.equal(workshopDocumentTitle({title:'Inicio'}),'Inicio');
});
