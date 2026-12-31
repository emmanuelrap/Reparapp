import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=(name:string)=>readFileSync(new URL(`./${name}.tsx`,import.meta.url),'utf8');
test('owner setup entry focuses its own heading on web without changing setup writes',()=>{
 const text=source('OwnerSetupScreen');
 assert.match(text,/const headingId=useId\(\)/);
 assert.match(text,/if\(Platform.OS==='web'\)document.getElementById\(headingId\)\?\.focus\(\)/);
 assert.match(text,/<SectionHeading headingId=\{headingId\} title="Configurar mi negocio"/);
 assert.match(text,/r=r\?\?normalizeOwnerSetup/);
 assert.match(text,/await journal.write\(actorId,r\);\}catch\(preparationError\)/);
});
test('sector validation opens its own options and clears feedback on selection',()=>{
 const picker=source('RepairSectorPicker'),setup=source('OwnerSetupScreen');
 assert.match(picker,/if\(!errorMessage\|\|locked\)return;setExpanded\(true\)/);
 assert.match(picker,/node.querySelector<HTMLElement>\('\[role="button"\]'\)\?\.focus\(\)/);
 assert.match(picker,/accessibilityRole="alert">\{errorMessage\}/);
 assert.match(picker,/expanded=\{expanded\|\|!!errorMessage\}/);
 assert.match(setup,/onChange=\{value=>\{setSector\(value\);setField\(''\);\}\}/);
 assert.match(picker,/disabled=\{locked\} onPress=\{\(\)=>onChange\(s.id\)\}/);
});

test('owner setup shares field feedback and header without changing setup transaction',()=>{
 const text=source('OwnerSetupScreen');
 assert.match(text,/<SectionHeading headingId=\{headingId\} title="Configurar mi negocio"/);
 assert.match(text,/<FormFields>/);
 assert.equal((text.match(/<FieldInput /g)??[]).length,4);
 for(const field of ['name','username','business_name','contact_phone'])assert.match(text,new RegExp(`message=\\{field==='${field}'\\?`));
 assert.doesNotMatch(text,/<TextInput/);
 assert.match(text,/setPending\(r\);await service.complete\(actorId,r\);await journal.clear\(actorId,r.operation_key\)/);
 assert.match(text,/const locked=busy\|\|!!pending/);
});

test('location decisions identify effects and preserve journal safeguards',()=>{
 const text=source('BusinessLocationsScreen');
 assert.match(text,/release\?'Conservar intento':'Volver sin vincular'/);
 assert.match(text,/release\?'Liberar y consultar':'Vincular local'/);
 assert.match(text,/lifecycleConfirm\?\.action==='close'\?'Cerrar local':'Reabrir local'/);
 assert.match(text,/onPress=\{\(\)=>setLifecycleConfirm\(null\)\}>Volver sin cambios/);
 assert.match(text,/await journal.write\(scope.actorId,r,scope.businessId\)/);
});

test('subscription retains simulation disclosure and local release alternative',()=>{
 const text=source('SubscriptionScreen');
 assert.match(text,/onPress=\{\(\)=>setRelease\(false\)\}>Conservar intento/);
 assert.match(text,/Pago simulado · Sin cargo real/);
 assert.doesNotMatch(text,/Simular pago y activar plan/);
 assert.equal((text.match(/Comprobar activación pendiente/g)??[]).length,2);
 assert.doesNotMatch(text,/Pagar y activar plan/);
 assert.match(text,/acknowledge_simulation:true as const/);
 assert.match(text,/if\(guard.current\|\|!snapshot\|\|resource.loading\|\|resource.error\)return/);
});

test('choice cards expose selected state on web without replacing native or caller behavior',()=>{
 const text=source('forms').split('export function ChoiceCard')[1];
 assert.match(text,/Platform.OS === 'web' \? \{ 'aria-pressed': selected, 'aria-disabled': !!disabled \} : \{\}/);
 assert.match(text,/accessibilityState=\{\{ selected, disabled: !!disabled \}\}/);
 assert.match(text,/onPress=\{onPress\} disabled=\{disabled\} accessibilityRole="button"/);
});
