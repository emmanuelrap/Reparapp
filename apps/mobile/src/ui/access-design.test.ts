import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('registration and invitation keyboard actions reuse guarded operations and shared field focus', () => {
  const registration=source('./OwnerRegistrationScreen.tsx'),invite=source('./WorkerInvitationScreen.tsx');
  assert.match(registration,/returnKeyType="next" submitBehavior="submit" onSubmitEditing=\{\(\)=>passwordInput.current\?\.focus\(\)\}/);
  assert.match(registration,/<FieldInput inputRef=\{passwordInput\} label="Contraseña"/);
  assert.match(registration,/returnKeyType="go" submitBehavior="submit" onSubmitEditing=\{\(\)=>void submit\(\)\}/);
  assert.match(registration,/\(e.field==='password'\?passwordInput:emailInput\).current\?\.focus\(\)/);
  assert.match(registration,/validateSignup\(email,password\);onStart\(\);await signup.submit/);
  assert.match(invite,/returnKeyType="go" submitBehavior="submit" onSubmitEditing=\{\(\)=>void capture\(\)\} message=\{linkError\}/);
  assert.match(invite,/linkInput.current\?\.focus\(\)/);
  assert.match(invite,/await onCapture\(workerInviteInput\(link\)\)/);
  assert.match(invite,/if\(lock.current\)return/);
  for(const text of [registration,invite])assert.match(text,/Platform.OS==='web'\?\{blurOnSubmit:false\}:\{\}/);
});

// Structural guards; domain tests and browser checks supply behavior evidence.
test('access and completion notice copy applies to any repair business without promising delivery', () => {
  const login=source('./LoginScreen.tsx'),notice=source('./CompletionNoticePanel.tsx');
  assert.ok(login.includes('Esta cuenta no tiene acceso a un negocio activo. Consulta al propietario.'));
  assert.ok(notice.includes('acceso al negocio.'));
  assert.ok(notice.includes('omitido para el negocio. Tu mensaje no cambia.'));
  assert.ok(notice.includes('El aviso del negocio no se modifica.'));
  assert.doesNotMatch(login,/un taller activo/);
  assert.doesNotMatch(notice,/al taller|para el taller|del taller/);
  assert.ok(notice.includes('No confirma envío al cliente.'));
  assert.ok(notice.includes('El borrador se guardará antes de registrar el aviso.'));
});

test('access screens share the keyboard-aware shell without moving authentication into it', () => {
  const shell = source('./access-presentation.tsx');
  assert.match(shell, /KeyboardAvoidingView/);
  assert.match(shell, /<Page>/);
  assert.match(shell, /SectionHeading/);
  assert.doesNotMatch(shell, /signIn|signup|token|fetch|AsyncStorage/);
  for (const name of ['LoginScreen', 'OwnerRegistrationScreen', 'PasswordRecoveryScreen', 'AuthConfirmationScreen', 'WorkerInvitationScreen']) {
    assert.match(source(`./${name}.tsx`), /<AccessPage/);
  }
});

test('access entry focuses its own heading on web without interrupting field edits', () => {
  const shell = source('./access-presentation.tsx');
  assert.match(shell, /const headingId = useId\(\)/);
  assert.match(shell, /if \(Platform\.OS === 'web'\) document\.getElementById\(headingId\)\?\.focus\(\)/);
  assert.match(shell, /\[headingId, title\]/);
  assert.match(shell, /<SectionHeading headingId=\{headingId\}/);
  assert.doesNotMatch(shell, /autoFocus|password|setTimeout/);
});

test('welcome restores web heading focus when returning without changing route destinations', () => {
  const text=source('./WelcomeScreen.tsx');
  assert.match(text,/useFocusEffect\(useCallback\(\(\) =>/);
  assert.match(text,/if \(Platform.OS === 'web'\) document.getElementById\(headingId\)\?\.focus\(\)/);
  assert.match(text,/\}, \[headingId\]\)\)/);
  assert.match(text,/<SectionHeading headingId=\{headingId\}/);
  assert.match(text,/navigation.navigate\('Login'\)/);
  assert.match(text,/navigation.navigate\('Register'\)/);
  assert.match(text,/accessibilityLabel="Crear cuenta de propietario"[^\n]*>Crear cuenta<\/Button>/);
  assert.match(text,/accessibilityLabel="Tengo una invitación" onPress=\{openInvite\}>Invitación<\/Button>/);
  assert.doesNotMatch(text,/setTimeout|signIn|request\(|autoFocus/);
});

test('login retains password visibility, focus flow and duplicate submit protection', () => {
  const text = source('./LoginScreen.tsx');
  assert.match(text, /if \(submitting.current\) return/);
  assert.match(text, /onSubmitEditing=\{\(\) => passwordRef.current\?\.focus\(\)\}/);
  assert.match(text, /secureTextEntry=\{!visible\}/);
  assert.match(text, /autoComplete="current-password"/);
  assert.match(text, /<DataState error=\{error\}/);
  assert.equal((text.match(/submitBehavior="submit"/g)||[]).length,2);
  assert.equal((text.match(/Platform.OS === 'web' \? \{blurOnSubmit:false\} : \{\}/g)||[]).length,2);
  assert.match(text,/onSubmitEditing=\{\(\) => void submit\(\)\}/);
});

test('recovery email keyboard and button share the guarded request without unlocking verified email', () => {
  const text=source('./PasswordRecoveryScreen.tsx');
  assert.match(text,/const requestCode=\(\)=>execute\(async\(\)=>\{if\(stage!=='request'\)return;await service.request\(email\);setStage\('verify'\)/);
  assert.match(text,/onSubmitEditing=\{\(\)=>void requestCode\(\)\}/);
  assert.match(text,/onPress=\{\(\)=>void requestCode\(\)\}/);
  assert.match(text,/Platform.OS==='web'\?\{blurOnSubmit:false\}:\{\}/);
  assert.match(text,/editable=\{stage!=='verify'\}/);
  assert.match(text,/if\(lock.current\)return/);
});

test('registration separates a submitted request from confirmed email or business access', () => {
  const text = source('./OwnerRegistrationScreen.tsx');
  assert.match(text, /validateSignup\(email,password\);onStart\(\);await signup.submit/);
  assert.match(text, /Confirmación pendiente/);
  assert.match(text, /El registro por sí solo no crea un negocio/);
  assert.match(text, /<FieldInput inputRef=\{emailInput\} label="Correo"/);
  assert.match(text, /setPassword\(''\);setSent\(true\)/);
});

test('confirmation success is conditional and resend feedback does not promise delivery', () => {
  const text = source('./AuthConfirmationScreen.tsx'), resend = source('./ConfirmationResend.tsx');
  assert.match(text, /status==='success'\?'Correo confirmado'/);
  assert.match(text, /status==='unavailable'\?'Resultado sin comprobar'/);
  assert.match(text, /status==='unavailable'\?<ActionButton/);
  assert.match(text, /signedIn\?'Se confirmó el correo del enlace/);
  assert.match(text, /!sessionKnown\?'Continuar'/);
  assert.match(text, /sessionKnown&&signedIn\?<InfoHint>/);
  assert.match(source('./SupabaseAuthApp.tsx'), /sessionKnown=\{ready\}/);
  assert.match(resend, /esto no confirma su entrega/);
  assert.match(resend, /disabled=\{busy\|\|remaining>0\}/);
  assert.doesNotMatch(text, /getUser|setSession|localStorage|decodeJWT/);
});

test('recovery and invitations keep field-specific feedback and their original guarded operations', () => {
  const recovery = source('./PasswordRecoveryScreen.tsx'), invite = source('./WorkerInvitationScreen.tsx');
  assert.match(recovery, /message=\{field==='MISMATCH'\?error:undefined\}/);
  assert.match(recovery, /editable=\{stage!=='verify'\}/);
  assert.match(recovery, /await service.verify\(email,token\);setToken\(''\)/);
  assert.match(recovery, /await service.update\(password,confirmation\)/);
  assert.match(invite, /code==='VALIDATION_ERROR'&&e.field==='invite'/);
  assert.match(invite, /message=\{linkError\}/);
  assert.match(invite, /<LoginScreen disableDevelopmentFill/);
  assert.match(invite, /preview\?\.invite.state==='accepted'&&preview.invite.accepted_by===person.id&&!draft\?\.pending/);
  assert.match(invite, /await service.accept\(person.id,pending.request,pending\)/);
});

test('tracking stays a read-only checked snapshot, not a checkout or current job total', () => {
  const text = source('./CustomerTrackingScreen.tsx');
  assert.match(text, /d&&!resource.loading&&!resource.error/);
  assert.match(text, /<RecordRow key=\{i\} title=\{l.name\}/);
  assert.match(text, /money\(d.estimate.total_cents\)/);
  assert.match(text, /no del total actual del trabajo/);
  assert.match(text, /No se presume un precio de cero/);
  assert.match(text, /d.planned_delivery_date\?\?'Sin fecha definida'/);
  assert.doesNotMatch(text, /manage_customer_link|\.create\(|\.revoke\(|\.accept\(|cliente|customer\.name/);
});
