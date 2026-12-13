import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('public account inputs retire only their stale field feedback and retain submission guards', () => {
 const registration=source('./OwnerRegistrationScreen.tsx'), recovery=source('./PasswordRecoveryScreen.tsx'), invitation=source('./WorkerInvitationScreen.tsx');
 assert.match(registration, /setEmail\(value\);if\(field==='email'\)setField\(''\)/);
 assert.match(registration, /setPassword\(value\);if\(field==='password'\)setField\(''\)/);
 assert.match(registration, /validateSignup\(email,password\);onStart\(\);await signup.submit/);
 assert.match(recovery, /if\(codes.some\(code=>code===field\)\)\{setField\(''\);setError\(''\);\}/);
 for (const codes of ["'EMAIL'","'TOKEN'","'PASSWORD','MISMATCH'","'MISMATCH'"]) assert.ok(recovery.includes(`clearInputError(${codes})`));
 assert.match(recovery, /await service.request\(email\);setStage\('verify'\)/);
 assert.match(recovery, /await service.update\(password,confirmation\)/);
 assert.match(recovery, /error&&!inputError\?error:undefined/);
 assert.match(invitation, /setEmail\(value\);if\(field==='email'\)setField\(''\)/);
 assert.match(invitation, /setPassword\(value\);if\(field==='password'\|\|field==='repeat'\)setField\(''\)/);
 assert.match(invitation, /setRepeat\(value\);if\(field==='repeat'\)setField\(''\)/);
 assert.match(invitation, /if\(password!==repeat\)\{setField\('repeat'\);return;\}/);
});

// Structural guards supplement the real browser check; they are not native E2E.
test('field feedback associates the visible help with its input only on web', () => {
  const text = source('./forms.tsx');
  assert.match(text, /const feedbackId = useId\(\)/);
  assert.match(text, /Platform\.OS === 'web' \? \{/);
  assert.match(text, /'aria-describedby': \[describedBy, feedback \? feedbackId : undefined\]/);
  assert.match(text, /'aria-invalid': !!message \|\| !!props\.error \|\| invalid/);
  assert.match(text, /<TextInput mode="outlined" \{\.\.\.props\} \{\.\.\.webFeedback\}/);
  assert.match(text, /feedback \? <FieldFeedback nativeID=\{feedbackId\}/);
  assert.match(text, /accessibilityHint=\{message/);
});

test('validation-opened optional notes stay open after their owner clears the error', () => {
  const text = source('./OptionalNote.tsx');
  assert.match(text, /useEffect\(\(\) => \{ if \(error\) setOpen\(true\); \}, \[error\]\)/);
  assert.match(text, /const expanded = open \|\| error/);
  assert.match(text, /value=\{value\} onChangeText=\{onChange\}/);
  assert.match(text, /onPress=\{\(\) => setOpen\(!expanded\)\}/);
  assert.doesNotMatch(text, /setOpen\(false\)|fetch\(|drafts\.clear/);
});
