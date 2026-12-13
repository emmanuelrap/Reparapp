import {PendingTabWarning} from './PendingTabWarning';
import {UnsavedCopyNavigationGuard} from './UnsavedCopyNavigationGuard';
import {draftSavedCopy} from './draft-storage-copy';
import { SelectionButton } from './SelectionButton';
import {CatalogConflictCopy} from './CatalogConflictCopy';
import {AttentionReadState} from './AttentionReadState';
import {CatalogDraftSession} from '../data/catalog-draft-session';
import { Accordion } from './Accordion';
import {RadioItem} from './RadioItem';
import { Dialog } from './AppDialog';
import {useCallback,useEffect,useId,useMemo,useRef,useState,type ComponentRef} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {FlatList,Platform,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import { List, Portal,  Text, useTheme } from 'react-native-paper';
import {randomUUID} from 'expo-crypto';
import {ItemError,money} from '../domain/job-items';
import {supplyFields,supplyRequest,supplyErrorMessage,emptySupplyFields,type SupplyKind,type CatalogAction,type SupplyEntry,type SupplyFields,type CatalogScope} from '../domain/supply-catalog';
import type {SupplyCatalog} from '../data/supply-catalog';
import type {SupplyDraftStore,SupplyDraft} from '../data/supply-drafts';
import {ActionButton,DataState} from './components';
import {ItemInput} from './ItemInput';
import {SearchInput} from './SearchInput';
import {Page,Section,styles} from './shared';
import {SectionHeading} from './workspace';
import {WorkMasthead,WorkSurface} from './work-surfaces';
import {useRemoteResource} from './useRemoteResource';
const aliases:Record<string,keyof SupplyFields>={unit:'unit',cost:'cost',purchase_cost_cents:'cost',storeId:'storeId',store_id:'storeId',phone:'phone',address:'address',name:'name',description:'description',price:'price',unit_price_cents:'price',warrantyMonths:'warrantyMonths',warranty_months:'warrantyMonths',coverage:'coverage',warranty_coverage:'coverage',exclusions:'exclusions',warranty_exclusions:'exclusions'};
const fieldMessages:Record<keyof SupplyFields,string>={unit:'Escribe una unidad de hasta 40 caracteres.',cost:'Usa un importe de 0 a 1,000,000 MXN con hasta dos decimales, o déjalo vacío.',storeId:'Elige una tienda disponible o quita la selección.',phone:'Usa hasta 40 caracteres.',address:'Usa hasta 500 caracteres.',name:'Escribe un nombre de hasta 200 caracteres.',description:'Usa hasta 2000 caracteres.',price:'Usa un importe de 0 a 1,000,000 MXN con hasta dos decimales, o déjalo vacío.',warrantyMonths:'Usa meses enteros de 0 a 120, o déjalo vacío.',coverage:'Usa hasta 2000 caracteres.',exclusions:'Usa hasta 2000 caracteres.'};
export function SupplyCatalogScreen({service,drafts,scope,owner,refreshKey=0}:{service:SupplyCatalog;drafts:SupplyDraftStore;scope:CatalogScope&{kind:SupplyKind};owner:boolean;refreshKey?:number}){
 const headingId=useId();
 const editorDrafts=useMemo(()=>new CatalogDraftSession(drafts),[drafts]);
 const theme=useTheme();const isStore=scope.kind==='store';const noun=isStore?'tienda':'refacción';
 const load=useCallback((signal:AbortSignal)=>service.read(scope,signal),[service,scope.actorId,scope.businessId]);
 const resource=useRemoteResource(load,false,supplyErrorMessage);
 useEffect(()=>{if(refreshKey)resource.retry();},[refreshKey,resource.retry]);
 const searchInput=useRef<ComponentRef<typeof SearchInput>>(null);
 const clearSearch=()=>{setSearch('');if(Platform.OS==='web')searchInput.current?.focus();};
 const [search,setSearch]=useState(''),[archived,setArchived]=useState(false);
 const [draft,setDraft]=useState<SupplyDraft|null>(null),current=useRef<SupplyDraft|null>(null);
 const copyScope=JSON.stringify([scope.actorId,scope.businessId,scope.kind]);
 const [conflictCopy,setConflictCopy]=useState<{scope:string;fields:SupplyDraft['fields']}|null>(null);
 const copyActive=conflictCopy?.scope===copyScope;
 const [unconfirmedDraft,setUnconfirmedDraft]=useState(false);
 const editing=!!draft;
 const routeActive=useRef(false);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;};},[]));
 useEffect(()=>{if(routeActive.current&&Platform.OS==='web'&&document.activeElement===document.body)document.getElementById(headingId)?.focus();},[headingId,editing]);
 const [ready,setReady]=useState(false),[restoreError,setRestoreError]=useState(''),[attempt,setAttempt]=useState(0);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[fieldError,setFieldError]=useState<keyof SupplyFields|null>(null);
 const [warrantyOpen,setWarrantyOpen]=useState(false),[dialog,setDialog]=useState<'discard'|'reload'|'archive'|'restore'|null>(null);
 const [validationAttempt,setValidationAttempt]=useState(0);
 const saving=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;let active=true;setReady(false);setRestoreError('');
  void editorDrafts.initialize(scope).then(d=>{if(active){current.current=d;setDraft(d);setReady(true);if(d)setNotice('Borrador del catálogo recuperado.');}}).catch(()=>{if(active)setRestoreError('No se pudo recuperar la captura. Podría haber una operación pendiente; consulta el catálogo antes de crear otra y reintenta sin borrar la captura.');});
  return ()=>{active=false;mounted.current=false;};
 },[editorDrafts,scope.actorId,scope.businessId,scope.kind,attempt]);
 const canManage=owner&&resource.data?.role==='owner';
 const commit=(d:SupplyDraft)=>{current.current=d;setUnconfirmedDraft(true);setDraft(d);setError('');setNotice('');setFieldError(null);
  void editorDrafts.write(scope,d).then(()=>{if(mounted.current&&current.current===d){setUnconfirmedDraft(false);setNotice(draftSavedCopy(Platform.OS));}}).catch(e=>{if(mounted.current&&current.current===d){if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){{const fields=(current.current??d).fields;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,fields});}setUnconfirmedDraft(false);setReady(false);setRestoreError('La captura cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');}else setError(supplyErrorMessage(e));}});
 };
 const start=(entry?:SupplyEntry,action?:'archive'|'restore')=>{if(copyActive||saving.current||current.current?.pending||!canManage||!ready)return;
  setWarrantyOpen(false);commit({schema_version:1,templateId:entry?.id??null,expectedVersion:entry?.catalog_version??null,fields:entry?supplyFields(entry):emptySupplyFields(),pending:null});if(action)setDialog(action);
 };
 const locked=busy||!ready||!!draft?.pending||!canManage||copyActive;
 const update=(k:keyof SupplyFields,v:string)=>{if(current.current&&!locked&&!saving.current)commit({...current.current,fields:{...current.current.fields,[k]:v}});};
 const save=async(action?:CatalogAction)=>{
  if(copyActive||saving.current||!ready||!current.current||(!current.current.pending&&!canManage))return;
  const retryingPending=!!current.current.pending;
  saving.current=true;setBusy(true);setError('');setNotice('');setFieldError(null);
  try{const d=current.current;const pending=d.pending??supplyRequest(d.fields,scope,scope.kind,action??(d.templateId?'update':'create'),d.templateId,d.expectedVersion,randomUUID());
   const frozen={...d,pending};current.current=frozen;setDraft(frozen);await editorDrafts.write(scope,frozen);if(mounted.current&&current.current===frozen)setUnconfirmedDraft(false);
   const result=await service.write(scope,pending);let cleared=false;try{cleared=await editorDrafts.clear(scope,pending.operation_key);}catch{/* The remote result is confirmed; reread the local capture before further edits. */}
   if(cleared===false){if(mounted.current){current.current=null;setDraft(null);setReady(false);setRestoreError('El registro se confirmó, pero no se pudo confirmar el estado de la captura local. Vuelve a consultar.');resource.retry();}return;}
   if(mounted.current){current.current=null;setDraft(null);setSearch('');setArchived(result.entry.is_archived);setNotice(!result.changed?'El registro ya tenía estos datos.':pending.action==='archive'?'Registro archivado. Los trabajos anteriores se conservan.':pending.action==='restore'?'Registro reactivado.':pending.action==='create'?'Registro creado en el catálogo.':'Registro actualizado. Los trabajos anteriores no cambian.');resource.retry();}
  }catch(e){if(mounted.current){if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){if(current.current){const fields=current.current.fields;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,fields});}setReady(false);setRestoreError('La captura cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');return;}const uncertain=e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&retryingPending;const field=!uncertain&&e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&e.field?aliases[e.field]:undefined;
   if(field){setFieldError(field);setValidationAttempt(n=>n+1);if(['warrantyMonths','coverage','exclusions'].includes(field))setWarrantyOpen(true);}else setError(uncertain?'No se pudo confirmar el intento anterior. Conserva la captura y contacta a soporte antes de crear otro registro.':supplyErrorMessage(e));
   if(e instanceof ItemError&&['VALIDATION_ERROR','VERSION_CONFLICT','REFERENCE_UNAVAILABLE'].includes(e.code)&&!uncertain&&current.current?.pending){const frozen=current.current;try{const d=await editorDrafts.releasePending(scope,frozen.pending!.operation_key);if(!mounted.current||current.current!==frozen)return;if(!d){setReady(false);setRestoreError('La captura cambió. Vuelve a consultar antes de editar.');return;}current.current=d;setDraft(d);if(e.code!=='VALIDATION_ERROR')resource.retry();}catch{if(mounted.current&&current.current===frozen){setReady(false);setRestoreError('No se pudo confirmar la captura local. Vuelve a consultar.');}}}
  }}finally{saving.current=false;if(mounted.current)setBusy(false);}
 };
 const currentEntry=resource.data?.items.find(t=>t.kind===scope.kind&&t.id===draft?.templateId);
 const input=(k:keyof SupplyFields,label:string,maxLength=2000,decimal=false)=><ItemInput key={k} label={label} value={draft!.fields[k]} onChange={v=>update(k,v)} locked={locked} decimal={decimal} maxLength={maxLength} multiline={['address','description','coverage','exclusions'].includes(k)} validationAttempt={validationAttempt} error={fieldError===k?fieldMessages[k]:undefined}/>;
 const status=<>
  <AttentionReadState headingId={headingId} loading={!ready&&!restoreError} error={restoreError} onRetry={()=>setAttempt(n=>n+1)}/>
  <AttentionReadState headingId={headingId} loading={resource.loading&&!resource.data} retryPending={resource.loading} error={resource.error} onRetry={resource.retry}/>
  <DataState error={error}/>
  {conflictCopy?.scope===copyScope?<CatalogConflictCopy kind={scope.kind} fields={conflictCopy.fields} focusReturnId={headingId} onClose={()=>setConflictCopy(null)}/>:null}
  {notice?<Text accessibilityLiveRegion="polite">{notice}</Text>:null}
  {!owner||resource.data?.role==='operator'?<Text>Consulta del catálogo. Solo el propietario puede crear, editar o archivar fichas.</Text>:null}
 </>;
 const confirm=<Portal><Dialog visible={dialog!==null} focusReturnId={headingId} dismissable={!busy} onDismiss={()=>setDialog(null)}>
  <Dialog.Title>{dialog==='archive'?'Archivar registro':dialog==='restore'?'Reactivar registro':dialog==='reload'?'Usar datos actuales':'Descartar borrador'}</Dialog.Title>
  <Dialog.Content>{draft?.fields.name.trim()?<Text variant="titleSmall">{draft.fields.name}</Text>:null}<Text>{dialog==='archive'?'Dejará de aparecer en nuevas selecciones. Los trabajos anteriores no cambiarán.':dialog==='restore'?'Volverá a aparecer en nuevas selecciones. Los trabajos anteriores no cambiarán.':dialog==='reload'?'Se reemplazarán tus cambios por los datos actuales del catálogo.':'Se eliminará solo esta captura local. La ficha guardada no cambia.'}</Text></Dialog.Content>
  <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDialog(null)}>{dialog==='discard'||dialog==='reload'?'Conservar captura':'Volver sin cambios'}</ActionButton><ActionButton disabled={busy} onPress={()=>{
   if(copyActive||saving.current||!ready||current.current?.pending)return;const intent=dialog;
   if(intent==='archive'||intent==='restore'){setDialog(null);void save(intent);return;}
   if(intent==='reload'){const expected=current.current;if(!expected||!currentEntry||!canManage){setDialog(null);return;}const next={schema_version:1 as const,templateId:currentEntry.id,expectedVersion:currentEntry.catalog_version,fields:supplyFields(currentEntry),pending:null};saving.current=true;setBusy(true);void editorDrafts.replaceIfUnchanged(scope,expected,next).then(ok=>{if(!mounted.current)return;setDialog(null);if(!ok||current.current!==expected){setReady(false);setRestoreError('La captura cambió. No se reemplazó; vuelve a consultar.');return;}current.current=next;setUnconfirmedDraft(false);setDraft(next);setWarrantyOpen(false);setError('');setNotice('Datos actuales cargados.');}).catch(()=>{if(mounted.current){setDialog(null);setReady(false);setRestoreError('No se pudo confirmar la captura local. Vuelve a consultar.');}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});return;}
   const expected=current.current;if(!expected)return;saving.current=true;setBusy(true);void editorDrafts.discardIfUnchanged(scope,expected).then(ok=>{if(mounted.current){setDialog(null);if(!ok||current.current!==expected){setReady(false);setRestoreError('La captura cambió. No se descartó; vuelve a consultar.');return;}current.current=null;setUnconfirmedDraft(false);setDraft(null);setError('');setNotice('Borrador descartado. El catálogo no cambió.');}}).catch(()=>{if(mounted.current){setDialog(null);setReady(false);setRestoreError('No se pudo confirmar la captura local. Vuelve a consultar.');}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});
  }}>{dialog==='archive'?'Archivar ficha':dialog==='restore'?'Reactivar ficha':dialog==='reload'?'Usar datos actuales':'Descartar captura'}</ActionButton></Dialog.Actions>
 </Dialog></Portal>;
 if(draft)return <Page>
  <UnsavedCopyNavigationGuard active={copyActive||unconfirmedDraft} focusReturnId={headingId}/>
  <Text variant="headlineSmall" accessibilityRole="header" nativeID={headingId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}>{`${draft.templateId?'Editar':'Nueva'} ${noun} del catálogo`}</Text>{status}
  {draft.pending?<><Text>Operación pendiente: solo puedes reintentar los mismos datos. No se creará otro registro.</Text><PendingTabWarning/></>:null}
  {owner&&!resource.data&&!draft.pending?<Text>Espera a que se confirme tu acceso como propietario para guardar.</Text>:null}
  {currentEntry&&currentEntry.catalog_version!==draft.expectedVersion?<Text>El registro cambió. Revisa sus datos actuales antes de guardar.</Text>:null}
  {currentEntry?.is_archived?<Text>Archivado: editarlo no lo reactiva.</Text>:null}
  {input('name',`Nombre de la ${noun} *`,200)}
  {isStore?<>{input('phone','Teléfono de contacto (opcional)',40)}{input('address','Domicilio (opcional)',500)}{input('description','Nota de la tienda (opcional)')}</>:<>
   {input('unit','Unidad *',40)}{input('price','Precio unitario al cliente (MXN)',14,true)}
   <Text>Vacío: precio pendiente. 0: sin cargo.</Text>
   {input('cost','Costo unitario de compra (MXN)',14,true)}{input('description','Descripción de la refacción (opcional)')}
   <Accordion title="Tienda predeterminada (opcional)" titleNumberOfLines={0}>
    <View role="radiogroup" accessibilityLabel="Tienda predeterminada">
    <RadioItem label="Sin tienda predeterminada" value="" status={!draft.fields.storeId?'checked':'unchecked'} disabled={locked} onPress={()=>update('storeId','')}/>
    {(resource.data?.items??[]).filter(t=>t.kind==='store'&&(!t.is_archived||t.id===draft.fields.storeId)).map(t=>t.is_archived?<Text key={t.id}>{t.name} · Archivada (referencia conservada)</Text>:<RadioItem key={t.id} label={t.name} value={t.id} status={draft.fields.storeId===t.id?'checked':'unchecked'} disabled={locked} onPress={()=>update('storeId',t.id)}/>)}</View>
    {fieldError==='storeId'?<Text accessibilityRole="alert">{fieldMessages.storeId}</Text>:null}
    {resource.data?.items.some(t=>t.id===draft.fields.storeId&&t.is_archived)?<Text>La tienda está archivada. Se conserva la referencia; no se copiará en compras nuevas.</Text>:null}
   </Accordion>
  </>}
  {!isStore?<Accordion title="Garantía predeterminada de la tienda" titleNumberOfLines={0} expanded={warrantyOpen} onPress={()=>setWarrantyOpen(v=>!v)}>
   <View style={styles.gap}><Text>Se copia al trabajo y puede ajustarse allí. La garantía inicia en la fecha de compra de esa pieza.</Text>
   {input('warrantyMonths','Duración en meses',3,true)}{input('coverage','Qué cubre')}{input('exclusions','Condiciones / exclusiones')}</View>
  </Accordion>:null}
  <ActionButton mode="contained" loading={busy} disabled={copyActive||busy||!ready||(!draft.pending&&!canManage)} onPress={()=>void save()}>{draft.pending?'Reintentar operación del catálogo':'Guardar registro del catálogo'}</ActionButton>
  {!draft.pending?<><Accordion title="Otras opciones de edición" titleNumberOfLines={0}><View style={styles.row}><ActionButton disabled={copyActive||busy||!ready} onPress={()=>setDialog('discard')}>Descartar borrador</ActionButton>
   {currentEntry?<ActionButton disabled={copyActive||busy||!ready||!canManage} onPress={()=>setDialog('reload')}>Usar datos actuales</ActionButton>:null}</View></Accordion>
   <Text>Volver conserva este borrador; guardar no modifica trabajos anteriores.</Text></>:null}{confirm}
 </Page>;
 const term=search.trim().toLocaleLowerCase('es-MX');const items=(resource.data?.items??[]).filter(t=>t.kind===scope.kind&&t.is_archived===archived&&t.name.toLocaleLowerCase('es-MX').includes(term));
 return <SafeAreaView edges={['left','right','bottom']} style={{flex:1,backgroundColor:theme.colors.background}}>
  <UnsavedCopyNavigationGuard active={copyActive||unconfirmedDraft} focusReturnId={headingId}/>
  <FlatList data={items} keyExtractor={t=>t.id} contentContainerStyle={[styles.content,styles.workspace]} refreshing={resource.loading} onRefresh={resource.retry}
   ListHeaderComponent={<View style={styles.gap}>
    <WorkMasthead label="CATÁLOGOS"><SectionHeading prominent headingId={headingId} title={isStore?'Catálogo de tiendas':'Catálogo de refacciones'}/>
    {canManage?<ActionButton mode="contained" icon="plus" disabled={!ready||copyActive} onPress={()=>start()}>{`Nueva ${noun}`}</ActionButton>:null}</WorkMasthead>{status}
    <WorkSurface style={styles.gap}><SearchInput ref={searchInput} placeholder={`Buscar ${noun}`} accessibilityLabel={`Buscar ${noun}`} clearAccessibilityLabel={`Limpiar búsqueda de ${isStore?'tiendas':'refacciones'}`} value={search} onChangeText={setSearch} maxLength={200} returnKeyType="search"/>
    <View style={styles.row}>{[false,true].map(v=><SelectionButton key={String(v)} selected={archived===v} label={v?'Archivados':'Activos'} onPress={()=>setArchived(v)}/>)}</View></WorkSurface>
    <ActionButton icon="refresh" loading={resource.loading} onPress={resource.retry}>Actualizar catálogo</ActionButton>
   </View>}
   ItemSeparatorComponent={()=><View style={styles.separator}/>}
   renderItem={({item})=><Section title={item.name}><Text variant="labelLarge">{item.is_archived?'Archivada':'Activa'}{!isStore?` · ${item.unit_price_cents===null?'Precio pendiente':money(item.unit_price_cents)} / ${item.unit}`:''}</Text>
    {!isStore?<Text variant="bodySmall">{item.warranty_months===null?'Garantía sin especificar':`Garantía: ${item.warranty_months} ${item.warranty_months===1?'mes':'meses'}`}</Text>:<>{item.phone?<Text variant="bodyLarge">Teléfono: {item.phone}</Text>:null}{item.address?<Text variant="bodyLarge">{item.address}</Text>:null}</>}
    {item.description||item.warranty_coverage||item.warranty_exclusions?<Accordion title={isStore?'Nota de la tienda':'Descripción y condiciones'} titleNumberOfLines={0} accessibilityLabel={`Consultar detalles de ${item.name}`}>
     {item.description?<Text variant="bodyLarge">{item.description}</Text>:null}
     {item.warranty_coverage?<Text variant="bodyLarge">Cubre: {item.warranty_coverage}</Text>:null}{item.warranty_exclusions?<Text variant="bodyLarge">Condiciones: {item.warranty_exclusions}</Text>:null}
    </Accordion>:null}
    {canManage?<View style={styles.row}><ActionButton disabled={!ready||copyActive} accessibilityLabel={`Editar registro: ${item.name}`} onPress={()=>start(item)}>Editar</ActionButton><ActionButton disabled={!ready||copyActive} accessibilityLabel={`${item.is_archived?'Reactivar':'Archivar'} registro: ${item.name}`} onPress={()=>start(item,item.is_archived?'restore':'archive')}>{item.is_archived?'Reactivar':'Archivar'}</ActionButton></View>:null}
   </Section>}
   ListEmptyComponent={!resource.loading&&!resource.error?<View style={styles.gap}><DataState empty={term?'No hay fichas que coincidan con tu búsqueda.':archived?'No hay fichas archivadas.':canManage?(ready?`No hay fichas activas. Usa Nueva ${noun} para crear una.`:'No hay fichas activas.'):'No hay fichas activas. El propietario puede agregarlas al catálogo.'}/>{term?<ActionButton onPress={clearSearch}>Limpiar búsqueda</ActionButton>:null}</View>:null}/>{confirm}
 </SafeAreaView>;
}
