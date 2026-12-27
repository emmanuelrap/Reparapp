import { useEffect, useState } from 'react';
import { Text } from 'react-native-paper';
import type { BusinessLocations, KeptLocations } from '../data/business-locations';
import type { TeamScope } from '../domain/worker-team';
import { ActionButton, DataState } from './components';
import { CheckItem } from './CheckItem';
import { Section } from './shared';

// Cuando el plan cubre menos talleres de los que están abiertos, el dueño elige cuáles siguen
// activos. Los demás conservan todo y se pueden consultar, pero no registran trabajos nuevos.
export function KeptLocationsPanel({ service, scope }: { service: BusinessLocations; scope: TeamScope }) {
  const [data, setData] = useState<KeptLocations | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false);
  const apply = (next: KeptLocations) => { setData(next); setChosen(next.locations.filter(l => l.active).map(l => l.id)); };
  useEffect(() => {
    const abort = new AbortController();
    service.kept(scope, abort.signal).then(apply).catch(() => { if (!abort.signal.aborted) setError('No se pudo consultar qué talleres siguen activos.'); });
    return () => abort.abort();
  }, [service, scope]);
  if (!data || data.locations.length <= data.max_locations) return error ? <DataState error={error} /> : null;
  const full = chosen.length >= data.max_locations;
  const toggle = (id: string) => { setSaved(false); setChosen(c => c.includes(id) ? c.filter(x => x !== id) : full ? c : [...c, id]); };
  const save = async () => {
    setBusy(true); setError('');
    try { apply(await service.chooseKept(scope, chosen)); setSaved(true); }
    catch { setError('No se guardó la elección. Revisa tu conexión e inténtalo de nuevo.'); }
    finally { setBusy(false); }
  };
  return <Section title="Talleres activos">
    <Text>Tu plan cubre {data.max_locations} {data.max_locations === 1 ? 'taller' : 'talleres'} y tienes {data.locations.length} abiertos. Elige cuáles siguen activos; los demás conservan todo y se pueden consultar, pero no registran trabajos nuevos.</Text>
    {data.locations.map(l => <CheckItem key={l.id} label={l.name} status={chosen.includes(l.id) ? 'checked' : 'unchecked'} disabled={busy || (!chosen.includes(l.id) && full)} onPress={() => toggle(l.id)} />)}
    <Text variant="bodySmall">{chosen.length} de {data.max_locations} elegidos.</Text>
    <DataState error={error} />
    <ActionButton mode="contained" icon="check" loading={busy} disabled={busy || chosen.length === 0} onPress={() => void save()}>Guardar talleres activos</ActionButton>
    {saved ? <Text variant="bodySmall" accessibilityLiveRegion="polite">Listo. Los talleres elegidos ya pueden registrar trabajos.</Text> : null}
  </Section>;
}
