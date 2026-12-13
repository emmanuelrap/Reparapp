import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Opt-in: requires the existing local Edge/Playwright/esbuild mounted harness.
// Ordinary source/unit suites must not start another browser service by default.
test('mounted claim journal recovery owns only current visible retry focus and preserves capture',
 {skip:process.env.RUN_CLAIM_JOURNAL_HARNESS!=='1'},()=>{
 const runner=fileURLToPath(new URL('../../../../.atl/reclamaciones-journal-retry-20261013/run.mjs',import.meta.url));
 const result=spawnSync(process.execPath,[runner],{encoding:'utf8',timeout:120000});
 assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
});
