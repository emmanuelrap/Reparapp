import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

// Presentation guards; these do not establish server-side authorization or native layout.
test('empty estimate selection explains its existing save block without altering issue', () => {
  const panel=source('./JobEstimatesPanel.tsx');
  assert.match(panel, /items.length>0&&!selected.length\?<Text>Selecciona al menos un concepto para guardar el presupuesto\.<\/Text>:null/);
  assert.match(panel, /disabled=\{blocked\|\|!selected.length\} onPress=\{issue\}/);
});

test('job search submits from its icon or keyboard while preserving all submission paths', () => {
  const root = source('./WorkshopApp.tsx');
  assert.match(root, /<SearchInput ref=\{searchInput\} style=\{\{flexGrow:1,flexShrink:1,flexBasis:184,minWidth:0\}\}/);
  // The search icon and the keyboard's search key submit; no separate button.
  assert.doesNotMatch(root, /Aplicar búsqueda de trabajos/);
  assert.match(root, /returnKeyType="search"/);
  assert.match(root, /onIconPress=\{applySearch\} onSubmitEditing=\{applySearch\}/);
  assert.match(root, /onClearIconPress=\{clearSearch\}/);
  assert.match(root, /const clearSearch=\(\)=>\{setInput\(''\);setTerm\(''\);setCursors\(\[null\]\);/);
  assert.match(root, /const applySearch=\(\)=>\{setTerm\(input.trim\(\)\);setCursors\(\[null\]\);\}/);
});

test('all existing Paper search consumers reuse the editable web role adapter', () => {
  const adapter = source('./SearchInput.tsx');
  assert.match(adapter, /<Searchbar \{\.\.\.props\} ref=\{input\} role=\{props.role \?\? \(Platform.OS === 'web' \? 'searchbox' : undefined\)\}/);
  for (const name of ['WorkshopApp', 'JobsScreen', 'TimezonePicker', 'RepairSectorPicker', 'ReceiveScreen']) {
    const text = source(`./${name}.tsx`);
    assert.match(text, /from '.\/SearchInput'/);
    assert.doesNotMatch(text, /<Searchbar/);
  }
  assert.doesNotMatch(adapter, /useState|useEffect|onChangeText=|\bonPress=|fetch\(/);
});

test('role-specific consultation copy does not add administrative access for workers', () => {
  const root = source('./WorkshopApp.tsx'), settings = source('./BusinessSettingsScreen.tsx');
  assert.match(root, /title=\{workshop.role === 'owner' \? 'Administración' : 'Datos del negocio'\}/);
  assert.match(settings, /owner\?'Contacto, firma y mensajes compartidos.':'Consulta el contacto, firma y plantillas del negocio.'/);
  assert.match(settings, /editing&&owner\?<SettingsEditor/);
  assert.match(settings, /\{owner\?<ActionButton icon="pencil"/);
});

test('status progression and manual date are grouped before secondary transitions', () => {
  const panel = source('./FollowupPanel.tsx');
  assert.match(panel, /<Section title="Estado y entrega" headingId=\{headingId\}>/);
  const primary = panel.indexOf('choose(actions.primary!)'), date = panel.indexOf("start('set_estimate',state)"), secondary = panel.indexOf('actions?.secondary.map');
  assert.ok(primary > 0 && primary < date && date < secondary);
  assert.match(panel, /mode="outlined" icon="calendar-clock" disabled=\{busy\|\|copyActive\}/);
  assert.match(panel, /if\(action.quick\)void save\(selected\);else commit\(selected\)/);
  assert.match(panel, /if\(saving.current\|\|current.current\?\.pending\)return/);
  assert.match(panel, /\['delivered','cancelled'\]\.includes\(state.status\)/);
});
