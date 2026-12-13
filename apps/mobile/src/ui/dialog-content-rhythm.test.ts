import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
test('dialog body preserves scroll ownership and forwards props with caller style last', () => {
  const text = source('./AppDialog.tsx');
  const tree = ts.createSourceFile('AppDialog.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fn = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'AppDialogContent') as ts.FunctionDeclaration;
  assert.equal(fn.parameters[0].name.getText(tree), '{ style, ...props }');
  const body = fn.body!.getText(tree);
  assert.match(body, /<PaperDialog.Content \{\.\.\.props\} style=\{\[\{ gap: spacing.sm \}, style\]\} \/>/);
  assert.match(body, /<ScrollView style=\{\{ flexGrow: 0, flexShrink: 1, minHeight: 0 \}\}/);
  assert.match(body, /keyboardShouldPersistTaps="handled"/);
  assert.match(body, /tabIndex=\{Platform.OS === 'web' \? 0 : undefined\}/);
  assert.match(body, /accessibilityLabel="Contenido del diálogo"/);
});
test('report privacy/restoration paragraphs alone use bodySmall', () => {
  const text = source('./BusinessReportPanel.tsx');
  assert.match(text, /<Text variant="bodySmall">Incluye clientes, teléfonos, notas internas/);
  assert.match(text, /<Text variant="bodySmall">No incluye cuentas de acceso/);
  assert.match(text, /No sirve para restaurar Supabase\. No se cambia ningún registro\./);
  assert.match(text, /<DataState error=\{error\}\/>/);
});
test('tracking warning alone uses bodySmall while identity and action copy stay intact', () => {
  const text = source('./CustomerTrackingPanel.tsx');
  assert.match(text, /<Dialog.Content><Text>\{asset\}<\/Text><Text variant="bodySmall">\{confirm==='create'\?/);
  assert.match(text, /Confirma que corresponde al cliente correcto antes de copiarlo\./);
  assert.match(text, /No elimina el trabajo ni afecta cuentas de usuarios\./);
  assert.match(text, /<DataState error=\{error\}\/>/);
  assert.match(text, /\{confirm==='create'\?'Crear enlace':'Revocar enlaces'\}/);
});
