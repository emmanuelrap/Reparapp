import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=(name:string)=>readFileSync(new URL(name,import.meta.url),'utf8');

test('team route reuses heading focus without coupling it to team refresh or access mutations',()=>{
 const text=source('./TeamScreen.tsx');
 assert.match(text,/const headingId=useRouteHeading\(\)/);
 assert.match(text,/<SectionHeading title="Equipo del negocio" headingId=\{headingId\}/);
 assert.match(text,/if\(role!=='owner'\)throw new ItemError\('ACCESS_DENIED'\)/);
 assert.match(text,/confirm&&void save\(confirm\)/);
});

test('location capacity explains the blocked create action beside it without relaxing guards',()=>{
 const text=source('./BusinessLocationsScreen.tsx');
 assert.match(text,/\{reason\?<InfoHint>\{reason\}<\/InfoHint>:null\}\s*<ActionButton mode="contained" icon="store-plus" disabled=\{locked\|\|resource.loading\|\|!!resource.error\|\|!!reason\}/);
 assert.doesNotMatch(text,/\{reason\?<Text>\{reason\}<\/Text>/);
 assert.match(text,/!plan\?'Activa una suscripción para agregar locales\.'/);
 assert.match(text,/snapshot!.used_locations>=plan.max_locations/);
 assert.match(text,/reason&&snapshot.candidates.length>0\?<InfoHint>\{reason\}<\/InfoHint>/);
});
// Presentation guards; these do not grant access, close locations or activate subscriptions.
test('settings mode changes retain local web focus and explain draft conservation',()=>{
 const text=source('./BusinessSettingsScreen.tsx');
 assert.match(text,/previousEditing.current!==editing&&Platform.OS==='web'\)document.getElementById\(editing\?editorHeadingId:headingId\)\?\.focus\(\)/);
 assert.match(text,/<SectionHeading headingId=\{headingId\} title="Ajustes del negocio"/);
 assert.match(text,/<SettingsEditor headingId=\{editorHeadingId\} focusReturnId=\{headingId\}/);
 assert.match(text,/visible=\{discardOpen\} focusReturnId=\{focusReturnId\}/);
 assert.match(text,/>Volver y conservar borrador<\/ActionButton>/);
 assert.match(text,/<Dialog.Content><Text variant="titleSmall">\{entry.name\}<\/Text>/);
});
test('team prioritizes members and identifies access actions without changing requests',()=>{
 const text=source('./TeamScreen.tsx');
 assert.ok(text.indexOf('<Section title="Integrantes">')<text.indexOf('<Section title="Invitar trabajador">'));
 assert.match(text,/accessibilityLabel=\{`Retirar acceso de \$\{m.name\}`\}/);
 assert.match(text,/accessibilityLabel=\{`Revocar invitación de \$\{i.email\}`\}/);
 assert.match(text,/member_id:m.id,expected_version:m.version/);
 assert.match(text,/invite_id:i.id,expected_version:i.version/);
 assert.match(text,/if\(role!=='owner'\)return/);
});
test('team confirmation names its target and keeps explicit confirmation and private-link guard',()=>{
 const text=source('./TeamScreen.tsx');
 assert.match(text,/confirmLabel.current=m.name/); assert.match(text,/confirmLabel.current=i.email/); assert.match(text,/confirmationTarget=confirm\?confirmLabel.current/);
 assert.match(text,/confirmationTarget&&!release/);
 assert.match(text,/confirm&&void save\(confirm\)/);
 assert.match(text,/i.state==='pending'&&Date.parse\(i.expires_at\)>Date.now\(\)/);
});
test('location secondary operations are progressive but retain lifecycle safety',()=>{
 const text=source('./BusinessLocationsScreen.tsx');
 assert.match(text,/Accordion title="Elegir un negocio de la misma empresa" titleNumberOfLines=\{0\}/);
 assert.match(text,/Accordion title="Consultar estado y opciones de cierre" titleNumberOfLines=\{0\}/);
 assert.match(text,/l.id===scope.businessId\?<Text>/);
 assert.match(text,/expected_version:lifecycleConfirm.row.version,confirm:true/);
 assert.match(text,/confirm_same_company:true/);
 assert.match(text,/StateLabel label=\{l.closed_at/);
 assert.ok(text.indexOf('<AttentionReadState headingId={lifecycleHeadingId} loading={lifecycle.loading}')<text.indexOf('<Accordion title="Consultar estado y opciones de cierre"'));
});
test('settings secondary discard stays unavailable for pending intentions',()=>{
 const text=source('./BusinessSettingsScreen.tsx');
 assert.match(text,/!draft.pending\?<Accordion title="Otras opciones de edición"/);
 assert.match(text,/await editorDrafts.discardIfUnchanged\(scope,draft\);if\(!removed\)/);
 assert.match(text,/owner\?<ActionButton/);
 assert.match(text,/editable=\{!copyActive&&!busy&&!draft\?\.pending\}/);
 assert.match(text,/setTemplatesOpen\(true\)/);
});
test('subscription shows read-only status and explicit simulation without inventing pricing',()=>{
 const text=source('./SubscriptionScreen.tsx');
 assert.match(text,/StateLabel label=\{active\?'Vigente':'Vencido'\}/);
 assert.match(text,/InfoHint>\{snapshot\.simulation_enabled\|\|pending\?'Pago simulado · Sin cargo real/);
 assert.match(text,/snapshot.catalog.plans.find/);
 assert.match(text,/acknowledge_simulation:true as const/);
 assert.match(text,/await journal.begin\(scope,r\)/);
 assert.match(text,/await service.checkout\(scope,r\)/);
});
