import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('registered concept details keep shared spacing and complete purchase and warranty data', () => {
 const text=source('./JobItemsPanel.tsx').split('export function JobItemsPanel')[0];
 assert.match(text, /accessibilityLabel=\{`Más información de \$\{item.name\}`\}>\s*<View style=\{styles.gap\}>/);
 for (const field of ['description','unit_price_cents','purchase_cost_cents','store_name','purchased_on','warranty_months','warranty_coverage','warranty_exclusions','note']) assert.ok(text.includes(`item.${field}`));
 assert.match(text, /Inicio: consultar entrega efectiva/);
 assert.match(text, /lineTotal\(item\)/);
 assert.doesNotMatch(text, /onPress|drafts\.write|writer\./);
});
// Structural presentation guards; not remote CRUD or native screen-reader tests.
test('record searches reuse editable search, Spanish clearing and existing limits', () => {
 for (const name of ['./CustomersScreen.tsx','./ServiceCatalogScreen.tsx','./SupplyCatalogScreen.tsx']) {
  const text=source(name);
  assert.match(text, /<SearchInput/); assert.match(text, /clearAccessibilityLabel=/);
  assert.match(text, /maxLength=\{200\}/); assert.match(text, /onChangeText=\{setSearch\}/);
  assert.match(text, /onPress=\{clearSearch\}>Limpiar búsqueda/);
  assert.match(text, /<SearchInput ref=\{searchInput\}/);
  assert.match(text, /setSearch\(''\);if\(Platform.OS==='web'\)searchInput.current\?\.focus\(\)/);
 }
});
test('customer rows retain identity, scoped callback and remote debounce', () => {
 const text=source('./CustomersScreen.tsx');
 assert.match(text, /<RecordAction label=\{item.name\}/);
 assert.match(text, /onPress=\{\(\)=>onOpen\(item.id\)\}/);
 assert.match(text, /setTimeout\(\(\)=>setTerm\(search\),300\)/);
 assert.match(text, /reader.customers\(actorId,businessId,term,signal\)/);
 assert.match(text, /loading=\{r.loading\|\|search!==term\}/);
 assert.match(text, /term.trim\(\)\?'No hay clientes que coincidan/);
});
test('customer history remains scoped and associated assets have no search field', () => {
 const text=source('./CustomersScreen.tsx').split('export function CustomerProfileScreen')[1];
 assert.match(text, /onHistory\(v.id\)/); assert.match(text, /onHistory\(\)/);
 assert.match(text, /setEditing\(\{kind:'vehicle',entry:v\}\)/);
 assert.match(text, /vehicleId:v.id/); assert.doesNotMatch(text, /SearchInput/);
 assert.match(text, /Nota interna de la ficha/);
});
test('catalog filters announce selection, retain local filtering and owner authority', () => {
 for (const name of ['./ServiceCatalogScreen.tsx','./SupplyCatalogScreen.tsx']) {
  const text=source(name);
  assert.match(text, /SelectionButton[^>]*selected=\{archived===v\}/);
  assert.match(text, /label=\{v\?'Archivados':'Activos'\}/);
  assert.match(text, /is_archived===archived/); assert.match(text, /includes\(term\)/);
  assert.match(text, /const canManage=owner&&resource.data\?\.role==='owner'/);
  assert.match(text, /El propietario puede agregar/);
 }
});
test('catalog details and secondary editor actions preserve data and safety guards', () => {
 for (const name of ['./ServiceCatalogScreen.tsx','./SupplyCatalogScreen.tsx']) {
  const text=source(name);
  assert.match(text, /item.description\|\|item.warranty_coverage\|\|item.warranty_exclusions\?<Accordion/);
  for (const field of ['description','warranty_coverage','warranty_exclusions']) assert.ok(text.includes(`item.${field}`));
  assert.match(text, /!draft.pending\?<><Accordion title="Otras opciones de edición"/);
  assert.match(text, /if\(copyActive\|\|saving.current\|\|!ready\|\|current.current\?\.pending\)return/);
  assert.match(text, /await editorDrafts.write\(scope,frozen\)/);
  assert.match(text, /await service.write\(scope,pending\)/);
 }
});


test('catalog mode changes focus their own heading without refocusing field corrections',()=>{
 for(const name of ['./ServiceCatalogScreen.tsx','./SupplyCatalogScreen.tsx']){
 const text=source(name);
 assert.match(text,/const editing=!!draft/);
 assert.match(text,/routeActive.current&&Platform.OS==='web'&&document.activeElement===document.body\)document.getElementById\(headingId\)\?\.focus\(\)/);
 assert.match(text,/\[headingId,editing\]/);
 assert.match(text,/nativeID=\{headingId\}/);
 assert.doesNotMatch(text,/querySelector\(|behavior: 'smooth'/);
 }
});
