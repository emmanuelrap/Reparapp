import test from 'node:test';import assert from 'node:assert/strict';import {emptyFields} from './draft';import {receptionConflictText} from './reception-conflict';
test('recovery copy retains entered data and zero amounts without exposing internal row keys',()=>{
 const text=receptionConflictText({...emptyFields(),customerMode:'existing',customerId:'cliente-ficticio',name:'Nombre',phone:'123',description:'Equipo',serialNumber:'S-1',intakeReason:'Revisión',jobNote:'Nota',requestedServices:[{key:'clave-interna',templateId:'servicio-ficticio',name:'Cambio',description:'Detalle',price:'0',warrantyMonths:0,coverage:'Cobertura',exclusions:'Condiciones'}]});
 for(const value of ['cliente-ficticio','Nombre','123','Equipo','S-1','Revisión','Nota','Cambio','Detalle','Precio: 0','Garantía (meses): 0','Cobertura','Condiciones','servicio-ficticio'])assert.ok(text.includes(value),value);
 assert.equal(text.includes('clave-interna'),false);
});
test('recovery copy uses the same readable asset labels as the form',()=>{for(const [kind,label] of [['vehicle','Vehículo'],['device','Dispositivo'],['equipment','Equipo'],['item','Artículo']] as const)assert.ok(receptionConflictText({...emptyFields(),assetKind:kind}).includes('Tipo: '+label));});
