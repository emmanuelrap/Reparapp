import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const listing=(file:string)=>{const text=readFileSync(new URL('../ui/'+file,import.meta.url),'utf8'),start=text.indexOf('renderItem=');return text.slice(start,text.indexOf('ListEmptyComponent=',start));};
test('service consultation warranty and details use variants by role',()=>{
  const s=listing('ServiceCatalogScreen.tsx');
  assert(s.includes('<Text variant="bodySmall">{item.warranty_months'));
  assert(s.includes('{item.description?<Text variant="bodyLarge">'));
  assert(s.includes('{item.warranty_coverage?<Text variant="bodyLarge">Cubre:'));
  assert(s.includes('{item.warranty_exclusions?<Text variant="bodyLarge">Condiciones:'));
});
test('store contact/address and shared details use principal consultation typography',()=>{
  const s=listing('SupplyCatalogScreen.tsx');
  assert(s.includes('{item.phone?<Text variant="bodyLarge">Teléfono:'));
  assert(s.includes('{item.address?<Text variant="bodyLarge">{item.address}'));
  assert(s.includes('{item.description?<Text variant="bodyLarge">'));
  assert(s.includes('{item.warranty_coverage?<Text variant="bodyLarge">Cubre:'));
  assert(s.includes('{item.warranty_exclusions?<Text variant="bodyLarge">Condiciones:'));
});
test('material warranty uses metadata typography without changing null semantics',()=>{
  assert(listing('SupplyCatalogScreen.tsx').includes('!isStore?<Text variant="bodySmall">{item.warranty_months===null?\'Garantía sin especificar\':'));
});
test('catalogue labels, identity, disclosures and actions retain their contracts',()=>{
  const s=listing('ServiceCatalogScreen.tsx'),u=listing('SupplyCatalogScreen.tsx');
  for(const text of [s,u]){assert(text.includes('<Section title={item.name}><Text variant="labelLarge">'));assert(text.includes('titleNumberOfLines={0}'));assert(text.includes('onPress={()=>start(item)}>Editar</ActionButton>'));assert(text.includes("onPress={()=>start(item,item.is_archived?'restore':'archive')}"));}
  assert(s.includes("item.unit_price_cents===null?'Precio pendiente':money(item.unit_price_cents)"));
  assert(u.includes("${item.unit_price_cents===null?'Precio pendiente':money(item.unit_price_cents)} / ${item.unit}"));
});
