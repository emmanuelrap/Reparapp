import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Chip, Text } from 'react-native-paper';
import { useDemo, type Routes } from './DemoContext';
import { Page, Section, errorMessage, formatDate, shortId } from './shared';

export function DetailScreen({ route }: NativeStackScreenProps<Routes, 'Detail'>) {
  const { repository, session } = useDemo();
  try {
    const { job, customer, vehicle, events, items } = repository.detail(session, route.params.jobId);
    return <Page>
      <Text variant="headlineSmall" accessibilityRole="header">{vehicle.description}</Text>
      <Chip>Nuevo</Chip>
      <Text>Trabajo {shortId(job.id)} · {formatDate(job.created_at)}</Text>
      <Section title="Cliente">
        <Text>{customer.name} · Ficha {shortId(customer.id)}</Text>
        <Text>Teléfono: {customer.phone || 'Sin registrar'}</Text>
        <Text>Domicilio: {customer.address || 'Sin registrar'}</Text>
        {customer.internal_note ? <Text>Nota interna del cliente: {customer.internal_note}</Text> : null}
      </Section>
      <Section title="Vehículo">
        <Text>Identificación: {vehicle.description}</Text>
        <Text>Placa: {vehicle.plate || 'Sin registrar'}</Text>
        <Text>Marca / modelo: {[vehicle.brand, vehicle.model].filter(Boolean).join(' / ') || 'Sin registrar'}</Text>
        <Text>Sin foto registrada.</Text>
      </Section>
      <Section title="Recepción">
        <Text variant="labelLarge">Motivo de ingreso / problema reportado</Text>
        <Text>{job.intake_reason}</Text>
        <Text>Diagnóstico: {job.diagnosis || 'Pendiente; no se deduce del motivo'}</Text>
        <Text>Nota interna: {job.internal_note || 'Sin registrar'}</Text>
      </Section>
      <Section title="Servicios solicitados">
        {(items ?? []).map(i => <Text key={i.id}>{i.name}{i.description ? ' · ' + i.description : ''} · Solicitado, no realizado</Text>)}
        {!items?.length ? <Text>Sin servicios solicitados.</Text> : null}
      </Section>
      <Section title="Historial">
        {events.map(event => <Text key={event.id}>Recepción registrada · {formatDate(event.occurred_at)}</Text>)}
      </Section>
    </Page>;
  } catch (error) { return <Page><Text>{errorMessage(error)}</Text></Page>; }
}
