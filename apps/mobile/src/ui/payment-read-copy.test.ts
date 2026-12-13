import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { WorkshopReadError, workshopErrorMessage } from '../data/workshop-read';

const source = readFileSync(new URL('./PaymentsPanel.tsx', import.meta.url), 'utf8');
test('payment read has one cause/retry surface without the redundant SQL13 paragraph', () => {
  assert.doesNotMatch(source, /Si pagos aún no está instalado|ejecuta SQL13 completo|No se mostrará un saldo inventado/);
  const tree = ts.createSourceFile('PaymentsPanel.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const states: ts.JsxSelfClosingElement[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === 'DataState' && node.attributes.properties.some(prop =>
      ts.isJsxAttribute(prop) && prop.name.getText(tree) === 'error' && prop.initializer?.getText(tree) === '{resource.error}')) states.push(node);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.equal(states.length, 1);
  assert.match(states[0].getText(tree), /loading=\{resource.loading\}/);
  assert.match(states[0].getText(tree), /onRetry=\{resource.retry\}/);
  assert.match(source, /useRemoteResource\(load,false\)/);
  assert.match(source, /resource.loading\|\|resource.error\?null:resource.data\?\?null/);
  assert.match(source, /!draft&&ready&&data&&!resource.loading&&!resource.error/);
  assert.match(source, /<DataState loading=\{!ready&&!restoreError\} error=\{!conflictCopy&&restoreError===/);
  assert.match(source, /:restoreError\} onRetry=\{retryRestore\}/);
  assert.match(source, /const retryRestore=\(\)=>\{[^}]*setRestore\(n=>n\+1\)/);
});

test('existing read formatter still distinguishes network, setup and access without mutation wording', () => {
  const network = workshopErrorMessage(new WorkshopReadError('UNAVAILABLE'));
  const setup = workshopErrorMessage(new WorkshopReadError('SETUP_REQUIRED'));
  const access = workshopErrorMessage(new WorkshopReadError('NO_ACCESS'));
  assert.match(network, /conexión.*vuelve a intentar/);
  assert.match(setup, /datos del negocio.*soporte/);
  assert.match(access, /acceso activo.*propietario/);
  for (const text of [network, setup, access]) assert.doesNotMatch(text, /SQL13|Pago registrado|guardado/);
});
