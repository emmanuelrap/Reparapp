import { Accordion } from './Accordion';
import { List, Text } from 'react-native-paper';
import { FieldFeedback as HelperText, FieldInput, FormFields, RecordAction, RecordRow } from './forms';
import { itemFieldMessages } from './field-feedback';
import { newRequestedService, requestedServiceFromTemplate, type RequestedServiceFields } from '../domain/reception-services';
import type { ServiceTemplate } from '../domain/job-items';
import { ActionButton, DataState } from './components';
import { Section } from './shared';
export type ReceptionCatalog = { templates: ServiceTemplate[]; loading: boolean; error: string; retry: () => void };
// Partial fields stay in the reception draft, not in component-local state.
export function ReceptionServices({ values, onChange, uuid, disabled, catalog, errorField, title='4. Servicios solicitados (opcional)' }: {
  title?:string;
  values: RequestedServiceFields[]; onChange: (values: RequestedServiceFields[]) => void;
  uuid: () => string; disabled: boolean; catalog?: ReceptionCatalog; errorField: string;
}) {
  const addTarget = useRef<View>(null), returnToAdd = useRef(false);
  useEffect(() => {
    if (!returnToAdd.current) return;
    returnToAdd.current = false;
    addTarget.current?.focus();
  }, [values]);
  const add = (template?: ServiceTemplate) => {
    if (!disabled && values.length < 20) onChange([...values, template ? requestedServiceFromTemplate(uuid(), template) : newRequestedService(uuid())]);
  };
  const update = (key: string, field: 'name' | 'description' | 'price', value: string) => {
    if (!disabled) onChange(values.map(v => v.key === key ? { ...v, [field]: value } : v));
  };
  return <Section title={title}>
    <Text>Agrega servicios si ya los conoces. Quedarán como solicitados, no realizados.</Text>
    {values.map((v, index) => <RecordRow key={v.key} title={`Servicio ${index + 1}${v.templateId ? ' · Copiado del catálogo' : ''}`}>
      <FormFields><FieldInput label="Servicio solicitado *" value={v.name} disabled={disabled} maxLength={200}
        accessibilityLabel={`Nombre del servicio ${index + 1}`} onChangeText={text => update(v.key, 'name', text)} message={errorField === `requested_services.${index}.name`?itemFieldMessages.name:undefined} />
      <FieldInput label="Precio de referencia (MXN)" helper="Vacío: pendiente. 0: sin cargo." value={v.price} disabled={disabled} keyboardType="decimal-pad"
        accessibilityLabel={`Precio del servicio ${index + 1}`} onChangeText={text => update(v.key, 'price', text)} message={errorField === `requested_services.${index}.unit_price_cents`?itemFieldMessages.price:undefined} /></FormFields>
      {errorField.startsWith(`requested_services.${index}`)&&!['name','unit_price_cents'].some(k=>errorField===`requested_services.${index}.${k}`) ? <HelperText type="error" accessibilityRole="alert">Revisa los datos de este servicio y su disponibilidad en el catálogo.</HelperText> : null}
      <ActionButton disabled={disabled} icon="close" accessibilityLabel={`Quitar servicio ${index + 1}`} onPress={() => {
        if (disabled) return;
        returnToAdd.current = true;
        onChange(values.filter(x => x.key !== v.key));
      }}>Quitar servicio</ActionButton>
    </RecordRow>)}
    <ActionButton mode="outlined" icon="plus" touchableRef={addTarget as React.RefObject<View>} disabled={disabled || values.length >= 20} onPress={() => add()}>Agregar servicio nuevo</ActionButton>
    {catalog ? <Accordion title="Agregar desde el catálogo" titleNumberOfLines={0}>
      <DataState loading={catalog.loading} error={catalog.error} onRetry={disabled ? undefined : catalog.retry} />
      {!catalog.loading && !catalog.error && !catalog.templates.length ? <Text>No hay servicios guardados. Puedes capturarlos sin catálogo.</Text> : null}
      {!catalog.loading && !catalog.error && catalog.templates.map(t => <RecordAction key={t.id} label={t.name} accessibilityLabel={`Agregar servicio solicitado: ${t.name}`} disabled={disabled || values.length >= 20} onPress={() => add(t)} />)}
    </Accordion> : null}
    {values.length >= 20 ? <Text>Hasta 20 servicios por recepción.</Text> : null}
    {errorField === 'requested_services' ? <HelperText type="error">Revisa los servicios y su disponibilidad en el catálogo.</HelperText> : null}
    <Text variant="bodySmall">Insumos y garantía se agregan después, en el detalle del trabajo.</Text>
  </Section>;
}
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
