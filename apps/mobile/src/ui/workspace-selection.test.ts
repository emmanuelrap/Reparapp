import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('attention route reuses entry focus independently of its journal and notice actions',()=>{
 const text=source('./AttentionScreen.tsx');
 assert.match(text,/const headingId=useRouteHeading\(\)/);
 assert.match(text,/<SectionHeading headingId=\{headingId\} title="Avisos y recordatorios"/);
 // Entry focus belongs to the shared route hook; a separate result may own completion focus.
 assert.doesNotMatch(text,/document.getElementById\(headingId\)\?\.focus/);
 assert.match(text,/void journal.read\(scope\)/);
 assert.match(text,/await commitAttentionChange\(scope,r,journal,service,[\s\S]*setPending\(null\);setNoticeStatus\(attentionConfirmation\(r\)\)/);
 const change=source('../data/attention-change.ts');
 assert.match(change,/normalizeAttention\(input\)[\s\S]*await options.prepare\?\.\(\)[\s\S]*await journal.save\(scope,request\)[\s\S]*options.onPending\(request\)[\s\S]*await service.write\(scope,request\)[\s\S]*await options.confirmed\?\.\(\)[\s\S]*await journal.clear\(scope,request.operation_key\)/);
 assert.match(text,/onPress=\{\(\)=>onOpen\(e.job_id\)\}/);
});

test('manual refresh restores only lost web focus and cancels its intent on route blur',()=>{
  const root=source('./WorkshopApp.tsx'),buttons=source('./components.tsx');
  assert.match(root,/useFocusEffect\(useCallback\(\(\)=>\(\)=>\{pending.current=false;\},\[\]\)\)/);
  assert.match(root,/button.contains\(document.activeElement\)/);
  assert.match(root,/if\(loading \|\| !pending.current\)return;/);
  assert.match(root,/document.activeElement===document.body.*button.isConnected.*button.getClientRects\(\).length.*!button.hasAttribute\('disabled'\)/);
  assert.equal((root.match(/const refreshFocus=useRefreshButtonFocus\(resource.loading\)/g)||[]).length,2);
  assert.equal((root.match(/touchableRef=\{refreshFocus.buttonRef\}/g)||[]).length,2);
  assert.equal((root.match(/refreshFocus.capture\(\);refresh\(\);/g)||[]).length,2);
  assert.equal((root.match(/refreshing=\{resource.loading\} onRefresh=\{refresh\}/g)||[]).length,2);
  assert.match(buttons,/disabled=\{disabled \|\| loading\}/);
});

test('home, jobs and history route entry share web heading focus without depending on queries or edits',()=>{
  const root=source('./WorkshopApp.tsx'),hook=source('./useRouteHeading.ts');
  assert.match(hook,/function useRouteHeading\(\) \{\s*const headingId=useId\(\);\s*useFocusEffect\(useCallback\(\(\)=>\{\s*if\(Platform.OS==='web'\)document.getElementById\(headingId\)\?\.focus\(\);\s*\},\[headingId\]\)\);\s*return headingId;/);
  assert.match(root,/import \{ useRouteHeading \} from '.\/useRouteHeading'/);
  assert.equal((root.match(/const headingId=useRouteHeading\(\)/g)||[]).length,3);
  assert.match(root,/<WorkshopMenu prominent headingId=\{headingId\}/);
  assert.match(root,/<WorkshopMenu title="Trabajos" prominent headingId=\{headingId\}/);
});

test('subscription and locations share route heading focus without changing persistence or checkout guards',()=>{
  for(const [file,title] of [['./SubscriptionScreen.tsx','Mi suscripción'],['./BusinessLocationsScreen.tsx','Mis locales']]){
    const text=source(file);
    assert.match(text,/const headingId=useRouteHeading\(\)/);
    assert.ok(text.includes(`<SectionHeading title="${title}" headingId={headingId}`));
  }
  const subscription=source('./SubscriptionScreen.tsx');
  assert.match(subscription,/if\(guard.current\|\|!snapshot\|\|resource.loading\|\|resource.error\)return/);
  assert.match(subscription,/try\{await journal.begin\(scope,r\);\}catch\(preparationError\)\{[\s\S]*?setPending\(recovered\?\?r\);throw preparationError;\s*\}setPending\(r\)/);
  assert.match(subscription,/const result=await service.checkout\(scope,r\);confirmed=true;setReceipt\(result\);await finish\(r\)/);
  assert.match(subscription,/disabled=\{busy\|\|!!pending\}/);
});

test('indeterminate balance is explained without repeating its state or inventing an amount', () => {
  const workspace=source('./workspace.tsx'), payments=source('./PaymentsPanel.tsx');
  assert.match(workspace, /balance\?\.label \?\? 'Resumen de cobros'/);
  assert.match(workspace, /summary.item_count===0 \? 'Sin conceptos registrados\.'/);
  assert.match(workspace, /\$\{summary.unpriced_count\} conceptos sin precio\./);
  assert.match(workspace, /Consulta Cobros para ver el saldo\./);
  assert.doesNotMatch(workspace, /'Saldo sin determinar'/);
  assert.match(payments, /balance.balance!==null\?<RecordRow title=\{balance.balance<0\?'Saldo a favor':'Saldo pendiente'\}/);
  assert.match(payments, /data.item_count===0\?'Todavía no hay conceptos registrados\.'/);
  assert.match(workspace, /paymentBalance\(summary\)/);
});

// Structural guards; browser evidence verifies the actual interactive node.
test('selection uses a single Paper target with controlled state and theme tokens', () => {
  const component = source('./SelectionButton.tsx');
  assert.match(component, /<TouchableRipple accessibilityRole="button" accessibilityLabel=\{accessibilityLabel\} disabled=\{disabled\}/);
  assert.match(component, /accessibilityState=\{\{ selected, disabled \}\}/);
  assert.match(component, /Platform.OS === 'web' \? \{ 'aria-pressed': selected, 'aria-disabled': disabled \}/);
  assert.match(component, /onPress=\{onPress\}/);
  assert.match(component, /minHeight: layout.touchTarget/);
  assert.doesNotMatch(component, /useState|fetch\(|onKeyDown|<Button/);
});

test('list filters and detail sections preserve navigation and mounted panels', () => {
  const root = source('./WorkshopApp.tsx'), workspace = source('./workspace.tsx');
  assert.match(root, /<SelectionButton compact buttonRef=\{allFilter\} label="Todos" selected=\{!route.params\?\.status\}/);
  assert.match(root, /selected=\{route.params\?\.status === status\} onPress=\{\(\) => navigation.setParams\(\{ status \}\)\}/);
  assert.match(workspace, /selected=\{active === section.key\} icon=\{section.icon\} label=\{section.label\}/);
  assert.match(workspace, /onPress=\{\(\) => setActive\(section.key\)\}/);
  assert.match(workspace, /active !== section.key && \{ display: 'none' \}/);
});
test('empty job results name the selected status and recover without clearing unrelated filters', () => {
  const root=source('./WorkshopApp.tsx');
  assert.match(root, /No hay trabajos en estado \$\{statusLabels\[route.params.status\].toLowerCase\(\)\}/);
  assert.match(root, /term\?<ActionButton onPress=\{clearSearch\}>Limpiar búsqueda/);
  assert.match(root, /route.params\?\.status\?<ActionButton onPress=\{showAll\}>Ver todos los estados/);
  assert.match(root, /setInput\(''\);setTerm\(''\);setCursors\(\[null\]\);if\(Platform.OS==='web'\)searchInput.current\?\.focus\(\)/);
  assert.match(root, /setParams\(\{status:undefined\}\);if\(Platform.OS==='web'\)allFilter.current\?\.focus\(\)/);
});

test('home status tiles reflow in pairs on compact windows without fixed height', () => {
  const workspace = source('./workspace.tsx');
  assert.match(workspace, /const \{ width \} = useWindowDimensions\(\)/);
  assert.match(workspace, /flexBasis: width < 768 \? '46%' : '22%'/);
  assert.match(workspace, /minWidth: 136/);
  assert.doesNotMatch(workspace, /tileContent: \{[^}]*\bheight:/);
});

test('message template selection retains confirmation and all existing loading guards', () => {
  const text = source('./CustomerMessageScreen.tsx');
  assert.match(text, /<SelectionButton key=\{key\} label=\{label\} selected=\{draft.template===key\}/);
  assert.match(text, /disabled=\{blocked\|\|info.loading\|\|!info.data\} onPress=\{\(\)=>setConfirm\(key as MessageTemplate\)\}/);
  assert.match(text, /<Dialog visible=\{confirm!==null\}/);
  assert.match(text, />Conservar mensaje<\/ActionButton>/);
  assert.match(text, /const apply=\(template:MessageTemplate\)=>\{if\(info.data\)edit/);
});

test('media category and quality selectors cannot change pending or busy captures', () => {
  const text = source('./JobMediaPanel.tsx');
  assert.match(text, /<SelectionButton key=\{key\} label=\{label\} selected=\{draft.category===key\} disabled=\{copyActive\|\|!!busy\|\|!!draft.pending\}/);
  assert.match(text, /<SelectionButton key=\{quality\} disabled=\{copyActive\|\|!!busy\|\|!!draft.pending\} selected=\{quality===draft.quality\}/);
  assert.match(text, /onPress=\{\(\)=>edit\(\{quality,prepared:null\}\)\}/);
  assert.match(text, /if\(copyActive\|\|!d\|\|d.pending\|\|locked.current\)return/);
  assert.match(text, /key!=='vehicle'\|\|draft.source.kind==='photo'/);
});

test('warranty selection retains grouping, page reset and empty-filter recovery', () => {
  const text = source('./WarrantyPanel.tsx');
  assert.match(text, /<SelectionButton key=\{k\} selected=\{kind===k\} onPress=\{\(\)=>\{setKind\(k\);setPage\(0\);\}\}/);
  assert.match(text, /items.filter\(i=>kind==='all'\|\|i.kind===kind\)/);
  assert.match(text, /setKind\('all'\);setPage\(0\)/);
  assert.doesNotMatch(text, /accessibilityState=\{\{selected:/);
  assert.match(text, /buttonRef=\{k==='all'\?allButton:undefined\}/);
  assert.match(text, /setKind\('all'\);setPage\(0\);allButton.current\?\.focus\(\)/);
});
