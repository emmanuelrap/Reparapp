const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { ItemError } = require('../domain/job-items.ts');
const { ClaimJournal } = require('../data/warranty-claims.ts');
const { ReplacementJournal } = require('../data/material-replacements.ts');

const id = '00000000-0000-4000-8000-000000000001';
const item = '00000000-0000-4000-8000-000000000002';
const scope = { actorId: id, businessId: id, jobId: id };
const base = { business_id: id, job_id: id, item_id: item, operation_key: id };

function extractSave(screen) {
  const source = ts.createSourceFile(screen, fs.readFileSync(path.join(__dirname, screen), 'utf8'),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let save;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'save' &&
        node.initializer && ts.isArrowFunction(node.initializer)) save = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(save);
  return ts.transpileModule('return ' + save.getText(source) + ';', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

for (const [screen, Journal, request] of [
  ['WarrantyClaimsPanel.tsx', ClaimJournal, { ...base, action: 'create', claim_id: null,
    expected_version: null, problem: 'Falla ficticia', status: 'received', resolution: null }],
  ['MaterialReplacementsPanel.tsx', ReplacementJournal, { ...base, claim_id: id }],
]) {
  test(screen + ': refresh during preparation and failed cleanup survive reopening', async () => {
    const js = extractSave(screen);
    let raw = null;
    let blocked = false;
    let sends = 0;
    const readState = { current: { loading: false, error: '', data: {} } };
    const storage = {
      async getItem() { return raw; },
      async setItem(_key, value) { raw = value; readState.current.data = {}; },
      async removeItem() { throw new Error('storage refused cleanup'); },
    };
    const send = async () => { sends++; };
    const ignore = () => {};
    const deps = {
      lock: { current: false }, ready: true, storageError: '', readState, pending: null,
      journal: new Journal(storage), scope, ItemError, service: { write: send, link: send },
      setBusy: ignore, setError: ignore, setField: ignore, setPending: ignore,
      setDurablePending: ignore, setUnsentCleanupFailed(value) { blocked = value; },
    };
    await new Function(...Object.keys(deps), js)(...Object.values(deps))(request);
    assert.equal(sends, 0);
    assert.equal(blocked, true);
    const reopened = new Journal(storage);
    assert.deepEqual(await reopened.recover(scope), { request, prepared: true });
    await reopened.save(scope, request, 'dispatch');
    await reopened.save(scope, request, 'prepared');
    await assert.rejects(() => reopened.clear(scope, request.operation_key, true));
    assert.deepEqual(await reopened.recover(scope), { request, prepared: false });
  });
}
