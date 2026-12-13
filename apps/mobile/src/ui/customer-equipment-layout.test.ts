import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {normalizeRecordRequest,recordFieldLimits} from '../domain/customer-records';
import {ItemError} from '../domain/job-items';

const source=(file:string)=>readFileSync(new URL(file,import.meta.url),'utf8');

test('customer list, profile and history share route entry focus without changing read scopes or editing transitions',()=>{
 const customers=source('./CustomersScreen.tsx'),root=source('./WorkshopApp.tsx');
 assert.equal((customers.match(/const headingId=useRouteHeading\(\)/g)||[]).length,2);
 assert.match(customers,/<SectionHeading title="Clientes y equipos" headingId=\{headingId\}/);
 assert.match(customers,/previousEditing.current!==editing&&Platform.OS==='web'\)document.getElementById\(headingId\)\?\.focus\(\)/);
 assert.match(customers,/reader.customer\(actorId,businessId,customerId,signal\)/);
 assert.match(customers,/reader.vehicles\(actorId,businessId,'',signal,customerId\)/);
 assert.match(root,/function RealHistoryList[^\n]+\n const headingId=useRouteHeading\(\)/);
 assert.match(root,/<SectionHeading prominent headingId=\{headingId\} title=\{route.params.vehicleId\?'Trabajos de este equipo':'Trabajos del cliente'\} subtitle=\{'Página '\+cursors.length\}/);
 assert.match(root,/reader.list\(actorId,workshop.id,cursor,signal,undefined,route.params\)/);
});
const id='00000000-0000-4000-8000-000000000001';

test('discarding a local photo choice returns web focus without saving or closing options',()=>{
 const text=source('./VehiclePhoto.tsx');
 assert.match(text,/touchableRef=\{selectionTarget as React.RefObject<View>\}/);
 assert.match(text,/if\(!returnToSelection.current\|\|selected\|\|clear\)return/);
 assert.match(text,/if\(Platform.OS==='web'\)selectionTarget.current\?\.focus\(\)/);
 assert.match(text,/\},\[selected,clear\]\)/);
 assert.match(text,/onPress=\{\(\)=>\{returnToSelection.current=true;setSelected\(null\);setClear\(false\);\}\}>Conservar foto actual/);
});

test('photo selection copy describes the record without assuming an asset kind',()=>{
 const text=source('./VehiclePhoto.tsx');
 assert.ok(text.includes('Fotos listas de los trabajos de esta ficha'));
 assert.match(text,/label="esta ficha"/);
 assert.ok(!text.includes('este vehículo'));
 assert.match(text,/vehicle_id:vehicleId/);
});
test('photo lookup distinguishes loading from a missing or unavailable image',()=>{
 const photo=source('./VehiclePhoto.tsx'),workshop=source('./WorkshopApp.tsx'),customers=source('./CustomersScreen.tsx');
 assert.match(photo,/loading\?'Consultando foto…':media===null\?'Sin foto principal'/);
 assert.equal((workshop.match(/<VehiclePhoto\b[^>]*loading=\{covers\.loading\}/g)??[]).length,3);
 assert.equal((customers.match(/<VehiclePhoto\b[^>]*loading=\{covers\.loading\}/g)??[]).length,1);
});
test('photo retry uses route-aware focus recovery on each existing lookup screen',()=>{
 const photo=source('./VehiclePhoto.tsx'),workshop=source('./WorkshopApp.tsx'),customers=source('./CustomersScreen.tsx');
 assert.match(photo,/focusAttentionFeedback\(document\.getElementById\(headingId\),previous,document\)/);
 assert.match(photo,/active\.current=false;origin\.current=undefined/);
 assert.equal((workshop.match(/<PhotoQueryState /g)??[]).length,3);
 assert.equal((customers.match(/<PhotoQueryState /g)??[]).length,1);
});
test('photo choices separate wrapping date context from the compact action',()=>{
 const text=source('./VehiclePhoto.tsx');
 assert.match(text,/<RecordRow key=\{e.id\} title=\{workshopDate\(e.created_at,timezone\)\}/);
 assert.match(text,/accessibilityLabel=\{'Elegir foto · '\+workshopDate\(e.created_at,timezone\)\}/);
 assert.match(text,/mode=\{selected\?\.id===e.id\?'contained-tonal':'outlined'\}/);
 assert.match(text,/onPress=\{\(\)=>\{setSelected\(e\);setClear\(false\);\}\}>Elegir foto<\/ActionButton>/);
 assert.match(text,/onPress=\{\(\)=>onOpenJob\(e.job_id\)\}/);
 assert.doesNotMatch(text,/>Elegir foto · \{workshopDate/);
});
test('profile editor returns to its own replacement heading and discard identifies the registered record',()=>{
  const profile=source('./CustomersScreen.tsx'),editor=source('./RecordEditor.tsx');
  assert.match(profile,/previousEditing.current!==editing&&Platform.OS==='web'\)document.getElementById\(headingId\)\?\.focus\(\)/);
  assert.match(profile,/<RecordEditor key=\{editing.entry.id\} headingId=\{headingId\}/);
  assert.match(profile,/<SectionHeading headingId=\{headingId\} title=\{data\?\.customer\.name\?\?"Ficha del cliente"\}/);
  assert.match(editor,/copyFocusId=headingId\?\?localHeadingId/);
  assert.match(editor,/<Section headingId=\{copyFocusId\}/);
  assert.match(editor,/focusReturnId=\{headingId\}/);
  assert.match(editor,/<Dialog.Content><Text variant="titleSmall">\{'name' in entry\?entry.name:entry.description\}<\/Text>/);
});
test('record UI and validator share unchanged descriptive field limits',()=>{
  assert.deepEqual(recordFieldLimits('customer'),{name:200,phone:40,address:500,internal_note:4000});
  assert.deepEqual(recordFieldLimits('vehicle',true),{description:200,brand:100,model:100,plate:30,internal_note:4000,serial_number:100});
  const fields={name:'Cliente',phone:'',address:'',internal_note:''};
  const base={business_id:id,operation_key:id,kind:'customer' as const,record_id:id,expected_version:1,fields};
  assert.equal(normalizeRecordRequest(base).fields.phone,null);
  for(const [key,limit] of Object.entries(recordFieldLimits('customer'))){
    assert.throws(()=>normalizeRecordRequest({...base,fields:{...fields,[key]:'a'.repeat(limit+1)}}),e=>e instanceof ItemError&&e.field===key);
  }
  assert.equal(normalizeRecordRequest({...base,fields:{...fields,name:'😀'.repeat(200)}}).fields.name,'😀'.repeat(200));
});
test('record optional fields open for validation without losing the owner draft',()=>{
  const text=source('./RecordEditor.tsx');
  assert.match(text,/setDetailsOpen\(true\)/);
  assert.match(text,/expanded=\{detailsOpen\}/);
  assert.match(text,/\{field\(identityKey\)\}/);
  assert.match(text,/multiline=\{key==='address'\}/);
  assert.match(text,/numberOfLines=\{key==='address'\?4:undefined\}/);
  assert.match(text,/\{field\('phone'\)\}\{field\('address'\)\}/);
  assert.match(text,/setRecovered\(!!d\)/);
  assert.match(text,/recordFieldLimits\(scope.kind/);
  assert.match(text,/fields:\{\.\.\.draft.fields,\[key\]:value\}/);
});
test('record discard requires a decision and cannot clear a pending intent',()=>{
  const text=source('./RecordEditor.tsx');
  assert.match(text,/onPress=\{\(\)=>setDiscardOpen\(true\)\}/);
  assert.match(text,/if\(copyActive\|\|lock.current\|\|!draft\|\|draft.pending\)return/);
  assert.match(text,/await editorDrafts.discardIfUnchanged\(scope,draft\)/);
  assert.match(text,/>Conservar edición<\/ActionButton>/);
  assert.match(text,/La ficha registrada no cambia/);
});
test('reception primary fields use shared feedback while next-key focus is retained',()=>{
  const text=source('./ReceiveScreen.tsx');
  for(const ref of ['nameInput','descriptionInput','reasonInput'])assert.match(text,new RegExp(`<FieldInput inputRef=\\{${ref}\\}`));
  assert.match(text,/onSubmitEditing=\{\(\) => reasonInput.current\?\.focus\(\)\}/);
  assert.doesNotMatch(text,/<TextInput ref=/);
  assert.match(source('./forms.tsx'),/useImperativeHandle\(inputRef, \(\) => \(\{ focus: \(\) => input.current\?\.focus\(\) \}\), \[\]\)/);
});


test('record inputs enforce the existing domain lengths without redefining them',()=>{
 const text=source('./RecordEditor.tsx');
 assert.match(text,/const limits=recordFieldLimits\(scope.kind,draft\?\.fields.serial_number!==undefined\)/);
 assert.match(text,/value=\{draft\?\.fields\[key\]\?\?''\} maxLength=\{limits\[key\]\}/);
 assert.match(text,/multiline=\{key==='address'\}/);
 assert.match(text,/maxLength=\{4000\}/);
});
