import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, useTheme } from 'react-native-paper';
import { SearchInput } from './SearchInput';
import { ActionButton as Button, JobCard } from './components';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { JobPage } from '../domain/types';
import { useDemo, type Routes } from './DemoContext';
import { errorMessage, styles } from './shared';

export function JobsScreen({ navigation }: NativeStackScreenProps<Routes, 'Jobs'>) {
  const { repository, session, identity, selectWorkshop, signOut } = useDemo();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState<JobPage>({ items: [], next_cursor: null });
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const theme = useTheme();
  const business = identity.businesses.find(b => b.id === session.business_id)!;
  const logout = async () => {
    if (leaving) return;
    setLeaving(true);
    try { await signOut(); }
    catch (e) { setError(errorMessage(e)); setLeaving(false); }
  };
  const refresh = useCallback(() => {
    try { setPage(repository.list(session, query)); setError(''); }
    catch (e) { setPage({ items: [], next_cursor: null }); setError(errorMessage(e)); }
  }, [repository, session, query]);
  useFocusEffect(refresh);
  const nextPage = () => {
    try {
      const next = repository.list(session, query, page.next_cursor);
      setPage({ items: [...page.items, ...next.items], next_cursor: next.next_cursor });
    } catch (e) { setError(errorMessage(e)); }
  };
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: theme.colors.background }}>
    <FlatList data={page.items} keyExtractor={item => item.job.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      ListHeaderComponent={<View style={styles.gap}>
        <Text variant="headlineSmall" accessibilityRole="header">{business.name}</Text>
        <View style={styles.row}>
          <Text>@{identity.username} · {business.role === 'owner' ? 'Propietario' : 'Operador'}</Text>
          <Button icon="logout" contentStyle={styles.button} loading={leaving} disabled={leaving}
            onPress={() => void logout()}>Cerrar sesión</Button>
        </View>
        {identity.businesses.length > 1 ? <View style={styles.row}>{identity.businesses.map(b =>
          <Button key={b.id} mode={session.business_id === b.id ? 'contained-tonal' : 'outlined'}
            contentStyle={styles.button} onPress={() => selectWorkshop(b.id)}>{b.name}</Button>)}</View> : null}
        <Button mode="contained" icon="plus" contentStyle={styles.button}
          onPress={() => navigation.navigate('Receive')}>Nuevo trabajo</Button>
        <SearchInput placeholder="Buscar cliente, vehículo o motivo" accessibilityLabel="Buscar trabajos"
          value={query} onChangeText={setQuery} />
        <Text variant="labelLarge">Trabajos recibidos · Estado: Nuevo</Text>
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.error }}>{error}</Text> : null}
      </View>}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      renderItem={({ item }) => <JobCard detail={item} timezone="America/Mazatlan"
        onOpen={() => navigation.navigate('Detail', { jobId: item.job.id })} />}
      ListEmptyComponent={!error ? <Text>No hay trabajos que coincidan. Prueba otra búsqueda o crea una recepción.</Text> : null}
      ListFooterComponent={page.next_cursor ?
        <Button contentStyle={styles.button} onPress={nextPage}>Cargar más trabajos</Button> : null}
    />
  </SafeAreaView>;
}
