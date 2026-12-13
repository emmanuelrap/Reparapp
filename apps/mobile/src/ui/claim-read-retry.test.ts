import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Opt-in mounted RN-web/Paper panel in a private loopback fixture, not a source-regex gate.
// Requires the existing local Edge/Playwright/esbuild harness to be installed.
test('claim read retry preserves keyboard continuity, capture and read-only boundaries',
 {skip:process.env.RUN_CLAIM_READ_RETRY_HARNESS!=='1'},()=>{
 const runner=fileURLToPath(new URL('../../../../.atl/reclamaciones-read-retry-20261013/run.mjs',import.meta.url));
 const result=spawnSync(process.execPath,[runner],{encoding:'utf8',timeout:120000});
 assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
});
