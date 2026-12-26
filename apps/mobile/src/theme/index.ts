import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { DefaultTheme } from '@react-navigation/native';
import { MD3LightTheme, type MD3Theme } from 'react-native-paper';
import { colors, shape, typography } from './tokens';
export { colors, spacing, shape, layout, motion, typography, jobStatusStyle, depth } from './tokens';

// One palette, two library adapters. Preserve their complete schemas and fonts.
export const paperTheme: MD3Theme = {
  ...MD3LightTheme, dark: false, roundness: shape.control,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.primary, onPrimary: colors.onPrimary,
    primaryContainer: colors.primaryContainer, onPrimaryContainer: colors.onPrimaryContainer,
    secondary: colors.secondary, onSecondary: colors.onSecondary,
    secondaryContainer: colors.secondaryContainer, onSecondaryContainer: colors.onSecondaryContainer,
    tertiary: colors.primary, onTertiary: colors.onPrimary,
    tertiaryContainer: colors.primaryContainer, onTertiaryContainer: colors.onPrimaryContainer,
    background: colors.background, onBackground: colors.text,
    surface: colors.surface, onSurface: colors.text,
    surfaceVariant: colors.surfaceVariant, onSurfaceVariant: colors.muted,
    outline: colors.outline, outlineVariant: colors.divider,
    error: colors.error, onError: colors.onPrimary,
    errorContainer: colors.errorContainer, onErrorContainer: colors.onErrorContainer,
    inverseSurface: colors.inverseSurface, inverseOnSurface: colors.inverseOnSurface,
    inversePrimary: colors.inversePrimary,
    surfaceDisabled: 'rgba(15,23,42,0.12)', onSurfaceDisabled: 'rgba(15,23,42,0.38)',
    backdrop: 'rgba(15,23,42,0.45)', elevation: colors.elevation,
  },
  fonts: {
    ...MD3LightTheme.fonts,
    headlineSmall: { ...MD3LightTheme.fonts.headlineSmall, ...typography.headlineSmall },
    titleLarge: { ...MD3LightTheme.fonts.titleLarge, ...typography.titleLarge },
    titleMedium: { ...MD3LightTheme.fonts.titleMedium, ...typography.titleMedium },
    bodyLarge: { ...MD3LightTheme.fonts.bodyLarge, ...typography.bodyLarge },
    bodyMedium: { ...MD3LightTheme.fonts.bodyMedium, ...typography.bodyMedium },
    bodySmall: { ...MD3LightTheme.fonts.bodySmall, ...typography.bodySmall },
    labelLarge: { ...MD3LightTheme.fonts.labelLarge, ...typography.labelLarge },
  },
};
export const navigationTheme = {
  ...DefaultTheme, dark: false,
  colors: { ...DefaultTheme.colors, primary: colors.primary, background: colors.background,
    card: colors.surface, text: colors.text, border: colors.divider, notification: colors.error },
};

// Frame the route bar in ink, not the navigation card or any overlay.
export const navigationHeader = {
  headerStyle: { backgroundColor: colors.header },
  headerTintColor: colors.onHeader,
  headerTitleStyle: typography.navigationTitle,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
} satisfies NativeStackNavigationOptions;
