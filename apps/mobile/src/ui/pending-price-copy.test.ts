import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

// Evaluate only the local, pure copy expressions from the actual TSX source.
// This is neither a React render test nor a financial/domain calculation test.
function conditional(file: string, condition: string) {
  const tree = ts.createSourceFile(file, source(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let result: ts.ConditionalExpression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isConditionalExpression(node) && node.condition.getText(tree) === condition) result = node;
    ts.forEachChild(node, visit);
  };
  visit(tree);
  assert.ok(result, `Missing expression: ${condition}`);
  return { expression: result.getText(tree), node: result, tree };
}

test('Cobros copy preserves empty records and uses singular/plural pending prices', () => {
  const { expression } = conditional('./PaymentsPanel.tsx', 'data.item_count===0');
  const text = new Function('data', `return (${expression});`) as (data: { item_count: number; unpriced_count: number }) => string;
  assert.equal(text({ item_count: 0, unpriced_count: 0 }), 'Todavía no hay conceptos registrados.');
  assert.equal(text({ item_count: 1, unpriced_count: 1 }), '1 concepto sin precio.');
  assert.equal(text({ item_count: 5, unpriced_count: 3 }), '3 conceptos sin precio.');
  // Preserve the existing zero-count wording if an incomplete summary supplies it.
  assert.equal(text({ item_count: 2, unpriced_count: 0 }), '0 conceptos sin precio.');
  const panel = source('./PaymentsPanel.tsx');
  assert.match(panel, /!balance.complete\?<Text>/);
  assert.match(panel, /Puedes registrar un anticipo; no acredita que el total esté liquidado\./);
});

test('Trabajo pending-price copy keeps zero hidden and preserves the incomplete-total explanation', () => {
  const { expression } = conditional('./JobItemsPanel.tsx', 'totals.pending===1');
  const noun = new Function('totals', `return (${expression});`) as (totals: { pending: number }) => string;
  const { node, tree } = conditional('./JobItemsPanel.tsx', 'totals.pending');
  assert.equal(node.whenFalse.kind, ts.SyntaxKind.NullKeyword);
  assert.match(node.whenTrue.getText(tree), /con precio pendiente\. El total aún no está completo\./);
  const visible = new Function('totals', `return Boolean(${node.condition.getText(tree)});`) as (totals: { pending: number }) => boolean;
  const text = (pending: number) => visible({ pending }) ? `${pending} ${noun({ pending })} con precio pendiente. El total aún no está completo.` : null;
  assert.equal(text(0), null);
  assert.equal(text(1), '1 concepto con precio pendiente. El total aún no está completo.');
  assert.equal(text(4), '4 conceptos con precio pendiente. El total aún no está completo.');
});
