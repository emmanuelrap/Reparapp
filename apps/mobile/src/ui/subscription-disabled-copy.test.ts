import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import test from 'node:test';
const s=readFileSync(new URL('./SubscriptionScreen.tsx',import.meta.url),'utf8');
test('disabled activation has distinct copy while pending simulated attempts remain explicit',()=>{assert.match(s,/snapshot\.simulation_enabled\|\|pending\?'Pago simulado/);assert.match(s,/Precios provisionales\. La activación no está disponible\./);assert.match(s,/\(snapshot\.simulation_enabled\|\|pending\)/);});
test('capacity copy uses singular without changing numeric values',()=>{assert.match(s,/current\.max_locations===1\?'local':'locales'/);assert.match(s,/current\.max_workers_per_location===1\?'trabajador':'trabajadores'/);});
