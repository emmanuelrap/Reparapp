import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Explicit mounted-harness opt-in; ordinary suites do not start another service.
test('already hydrated claims stay isolated when a reused panel changes one scope axis',
 {skip:process.env.RUN_CLAIM_HYDRATED_SCOPE_HARNESS!=='1'},()=>{
 const runner=fileURLToPath(new URL('../../../../.atl/reclamaciones-hydrated-scope-20261013/run.mjs',import.meta.url));
 const result=spawnSync(process.execPath,[runner],{encoding:'utf8',timeout:120000});
 assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
});
