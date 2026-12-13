import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Platform, View } from 'react-native';
import { List } from 'react-native-paper';

type Props = ComponentProps<typeof List.Accordion>;

// Native retains Paper. Web bridges its missing expanded attribute on the header.
// Current consumers do not use AccordionGroup; grouped accordions stay with Paper.
export function Accordion({ expanded, onPress, titleNumberOfLines = 0, ...props }: Props) {
  const accessibilityLabel = props.accessibilityLabel ?? (typeof props.title === 'string' ? props.title : undefined);
  const [localExpanded, setLocalExpanded] = useState(expanded ?? false);
  const host = useRef<View>(null);
  const isExpanded = expanded ?? localExpanded;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = host.current as unknown;
    if (element instanceof HTMLElement) {
      element.querySelector('[role="button"]')?.setAttribute('aria-expanded', String(isExpanded));
    }
  }, [isExpanded]);
  if (Platform.OS !== 'web') return <List.Accordion {...props} expanded={expanded} onPress={onPress}
    accessibilityLabel={accessibilityLabel} titleNumberOfLines={titleNumberOfLines} />;
  return <View ref={host} collapsable={false}>
    <List.Accordion {...props} accessibilityLabel={accessibilityLabel} expanded={isExpanded} titleNumberOfLines={titleNumberOfLines} onPress={event => {
      onPress?.(event);
      if (expanded === undefined) setLocalExpanded(value => !value);
    }} />
  </View>;
}
