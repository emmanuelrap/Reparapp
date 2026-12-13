import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('immediate journal retry preserves focus and capture without writes',{skip:process.env.RUN_CLAIM_IMMEDIATE_HARNESS!=='1'},()=>{
 const runner=fileURLToPath(new URL('../../../../.atl/reclamaciones-immediate-retry-20261013/run.mjs',import.meta.url));
 const result=spawnSync(process.execPath,[runner],{encoding:'utf8',timeout:120000});
 assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
});
