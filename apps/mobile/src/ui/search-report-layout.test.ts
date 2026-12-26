import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=(name:string)=>readFileSync(new URL(`./${name}`,import.meta.url),'utf8');
test('remaining access retries and embedded supply search use shared controls without changing operations',()=>{
 const access=source('SupabaseAuthApp.tsx'),picker=source('SupplyPicker.tsx');
 assert.match(access,/import \{ ActionButton as Button \} from '.\/components'/);
 assert.match(access,/onPress=\{\(\) => setAttempt\(a => a \+ 1\)\}>Reintentar conexión/);
 assert.match(access,/onPress=\{\(\)=>void incoming.refresh\(\)\}>Reintentar invitación/);
 assert.match(picker,/<SearchInput placeholder=\{`Buscar \$\{noun\}`\} accessibilityLabel=\{`Buscar \$\{noun\}`\} value=\{search\} onChangeText=\{setSearch\} maxLength=\{200\}/);
 assert.match(picker,/<View style=\{styles.gap\}>/);
 assert.match(picker,/term\?'No hay coincidencias para esta búsqueda/);
 assert.match(picker,/onSelect\(currentSelection,resource.data.items\);setSelected\(null\);setOpen\(false\)/);
 assert.match(picker,/disabled=\{disabled\|\|resource.loading\|\|!!resource.error\|\|!currentSelection\}/);
 assert.match(picker,/if\(currentSelection&&!disabled&&!resource.loading&&resource.data&&!resource.error\)/);
 assert.doesNotMatch(picker,/<TextInput/);
});

// Source guards complement browser checks; they do not establish native layout.
test('search preserves caller actions/ref and hides only the empty default clear',()=>{
 const text=source('SearchInput.tsx');
 assert.match(text,/useImperativeHandle\(props.ref, \(\) => input.current!, \[\]\)/);
 assert.match(text,/onIconPress=\{props.onIconPress \?\? \(\(\) => input.current\?\.focus\(\)\)\}/);
 assert.match(text,/right=\{props.right \?\? \(!props.value && props.mode !== 'view' \? \(\) => null : undefined\)\}/);
 assert.match(text,/searchAccessibilityLabel=\{props.searchAccessibilityLabel \?\? 'Ir al campo de búsqueda'\}/);
 assert.match(text,/clearAccessibilityLabel=\{props.clearAccessibilityLabel \?\? 'Limpiar búsqueda'\}/);
 assert.match(text,/props.onClearIconPress\?\.\(event\)/);
 assert.match(text,/if \(Platform.OS === 'web'\) input.current\?\.focus\(\)/);
 assert.doesNotMatch(text,/onChangeText=/);
});

test('period fields share adaptive feedback while preserving validation and clear-on-change',()=>{
 const text=source('PeriodReportPanel.tsx');
 assert.match(text,/<FormFields>/);
 for(const field of ['from','to'])assert.match(text,new RegExp(`message=\\{field==='${field}'\\?error:undefined\\} editable=\\{!busy\\}`));
 assert.match(text,/readPeriod\(service,scope,from,to,abort.signal\)/);
 assert.match(text,/setData\(null\);setResult\(''\);setError\(''\);setField\(''\)/);
 assert.doesNotMatch(text,/<TextInput/);
});

test('service catalog decisions identify capture and preserve mutation guards',()=>{
 const text=source('ServiceCatalogScreen.tsx');
 assert.match(text,/draft\?\.fields.name.trim\(\)\?<Text variant="titleSmall">\{draft.fields.name\}/);
 assert.match(text,/dialog==='archive'\?'Archivar servicio':dialog==='restore'\?'Reactivar servicio':dialog==='reload'\?'Usar datos actuales':'Descartar borrador'/);
 assert.match(text,/dialog==='discard'\|\|dialog==='reload'\?'Conservar borrador':'Volver sin cambios'/);
 assert.match(text,/if\(copyActive\|\|saving.current\|\|!ready\|\|current.current\?\.pending\)return/);
});


test('period results distinguish metrics and service identities using shared read-only rows',()=>{
 const text=source('PeriodReportPanel.tsx');
 for(const title of ['Periodo consultado','Pagos netos registrados','Actividad del periodo','Saldo actual de trabajos recibidos en el periodo'])assert.ok(text.includes(`<RecordRow title="${title}">`));
 assert.match(text,/title=\{s.name\}/);
 assert.match(text,/money\(data.net_payments_cents\)/);
 assert.match(text,/money\(data.cohort_balance_cents\)/);
 assert.match(text,/s.quantity_milli\/1000/);
 assert.match(text,/key=\{JSON.stringify\(\[s.name,s.unit\]\)\}/);
 assert.match(text,/onPress=\{\(\)=>void run\(true\)\}/);
 assert.match(text,/<InfoHint>Los pagos netos descuentan anulaciones/);
});


test('business summary shares metric hierarchy without widening private export access',()=>{
 const text=source('BusinessReportPanel.tsx');
 for(const title of ['Saldo registrado con precios definidos','Trabajos','Entregas','Pendientes de atención'])assert.ok(text.includes(`<RecordRow title="${title}">`));
 for(const value of ['balance_cents','jobs_with_balance','jobs_without_total','due_soon','overdue','open_claims','pending_estimates'])assert.ok(text.includes(`d.${value}`));
 assert.match(text,/<InfoHint>El saldo usa conceptos actuales/);
 assert.match(text,/owner\?<ActionButton icon="download"/);
 assert.match(text,/onPress=\{\(\)=>setConfirm\(true\)\}/);
 assert.match(text,/onPress=\{resource.retry\}/);
 assert.match(text,/Solo el propietario puede exportar los registros/);
 assert.match(text,/accessibilityLabel="Exportar copia privada de registros"/);
 assert.match(text,/>Exportar copia privada<\/ActionButton>/);
});
