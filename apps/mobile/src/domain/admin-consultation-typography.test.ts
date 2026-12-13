import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const settings=()=>readFileSync(new URL('../ui/BusinessSettingsScreen.tsx',import.meta.url),'utf8');
const locations=()=>readFileSync(new URL('../ui/BusinessLocationsScreen.tsx',import.meta.url),'utf8');

test('settings highlights the business name and preserves the consultation ramp', () => {
  const source=settings();
  assert(source.includes('<Text variant="titleLarge" style={longTextWrap}>{r.data.name}</Text>'));
  assert(source.includes('.map(k=><Text variant="bodyLarge" key={k}>{labels[k]}:'));
  assert(source.includes('<Text variant="bodyLarge" selectable>{r.data!.fields[k]??\'Plantilla inicial de la app\'}</Text>'));
});
test('settings consultation metadata uses bodySmall without changing its contents', () => {
  const source=settings();
  assert(source.includes('<Text variant="bodySmall">Moneda: {r.data.currency} · Zona horaria: {r.data.timezone}</Text>'));
  assert(source.includes('<Text variant="bodySmall">Resumen de cargos por defecto: {r.data.fields.include_summary_default?\'Incluido\':\'No incluido\'}</Text>'));
});
test('location lifecycle decision explanation uses bodySmall and retains branch order', () => {
  const source=locations();
  assert(source.includes('<Text variant="bodySmall">{receipt?\'Primero actualiza y elige el local tras la confirmación.\':locked?\'Primero termina o comprueba el intento pendiente.\':resource.loading||lifecycle.loading?\'Estamos actualizando los locales.\':resource.error||lifecycle.error?\'Reintenta la consulta antes de cambiar el local.\':l.closed_at?reason||\'Reabrir usa un lugar del plan. Los trabajadores necesitan una nueva invitación.\':\'Cerrar conserva los registros y permite reabrir después.\'}</Text>'));
});
test('consultation actions, headings and controlled editing remain unchanged', () => {
  const s=settings(),l=locations();
  assert(s.includes('<RecordRow key={k} title={labels[k]}>'));
  assert(s.includes('title="Plantillas compartidas" titleNumberOfLines={0}'));
  assert(s.includes('onPress={()=>{setSavedNotice(false);setOfflineCopy(null);setEditing(true);}}>Editar ajustes</ActionButton>'));
  assert(s.includes('editing&&owner?<SettingsEditor'));
  assert(l.includes('onPress={()=>{lifecycleConfirmRead.current={main:resource.data,lifecycle:lifecycle.data};setLifecycleConfirm({row:l,action:l.closed_at?\'reopen\':\'close\'});}}'));
  assert(l.includes('<RecordRow key={l.id} title={l.name}>'));
});
