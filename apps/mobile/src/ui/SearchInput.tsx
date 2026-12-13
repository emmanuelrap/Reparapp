import { useImperativeHandle, useRef, type ComponentProps, type ComponentRef } from 'react';
import { Platform } from 'react-native';
import { Searchbar } from 'react-native-paper';

// Paper's native "search" role becomes a web landmark rather than an editable search field.
// Preserve caller actions/ref. The default icon focuses the field; an empty bar has no clear action.
export function SearchInput(props: ComponentProps<typeof Searchbar>) {
  const input = useRef<ComponentRef<typeof Searchbar>>(null);
  useImperativeHandle(props.ref, () => input.current!, []);
  return <Searchbar {...props} ref={input} role={props.role ?? (Platform.OS === 'web' ? 'searchbox' : undefined)}
    onIconPress={props.onIconPress ?? (() => input.current?.focus())}
    searchAccessibilityLabel={props.searchAccessibilityLabel ?? 'Ir al campo de búsqueda'}
    clearAccessibilityLabel={props.clearAccessibilityLabel ?? 'Limpiar búsqueda'}
    onClearIconPress={event => {
      props.onClearIconPress?.(event);
      if (Platform.OS === 'web') input.current?.focus();
    }}
    right={props.right ?? (!props.value && props.mode !== 'view' ? () => null : undefined)} />;
}
