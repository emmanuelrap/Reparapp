import { useEffect, useId, type PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { WorkMasthead } from './work-surfaces';
import { Page } from './shared';
import { SectionHeading } from './workspace';

// A common presentation shell; authentication and form state remain with callers.
export function AccessPage({ title, description, children }:
  PropsWithChildren<{ title: string; description?: string }>) {
  const headingId = useId();
  useEffect(() => {
    if (Platform.OS === 'web') document.getElementById(headingId)?.focus();
  }, [headingId, title]);
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <Page>
      <WorkMasthead label="TU CUENTA"><SectionHeading headingId={headingId} title={title} subtitle={description} prominent /></WorkMasthead>
      {children}
    </Page>
  </KeyboardAvoidingView>;
}
