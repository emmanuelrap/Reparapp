import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';
import { FieldInput } from './forms';
import { ActionButton } from './components';
import { styles } from './shared';

// Only visibility is local; the owning draft retains the value when hidden.
export function OptionalNote({ value, onChange, disabled, label = 'Nota interna', maxLength = 2000, error = false, errorMessage }: {
  value: string; onChange: (value: string) => void; disabled?: boolean;
  label?: string; maxLength?: number; error?: boolean; errorMessage?: string;
}) {
  const [open, setOpen] = useState(false);
  // Keep the editor open when its owner clears validation on the first correction.
  useEffect(() => { if (error) setOpen(true); }, [error]);
  const expanded = open || error;
  const action = expanded ? 'Ocultar nota' : value ? 'Editar nota' : 'Agregar nota';
  return <View style={styles.gap}>
    {error ? <Text variant="labelLarge">{label}</Text> : <ActionButton icon="note-text-outline" mode="text" style={{ alignSelf: 'flex-start' }}
      accessibilityLabel={`${action}: ${label}`} accessibilityState={{ expanded }}
      onPress={() => setOpen(!expanded)}>{action}</ActionButton>}
    {expanded ? <FieldInput label={label} value={value} onChangeText={onChange}
      disabled={disabled} multiline maxLength={maxLength} error={error} message={errorMessage} /> : null}
  </View>;
}
