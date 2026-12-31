import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import test from 'node:test';
const s=readFileSync(new URL('./SubscriptionScreen.tsx',import.meta.url),'utf8');
test('without a pending attempt the screen shows the published plans; simulated checkout stays only to finish an earlier attempt',()=>{assert.match(s,/\{!receipt&&!pending\?<Section title="Planes">/);assert.match(s,/featuredPlans\.map/);assert.match(s,/\{pending\?<ActionButton/);assert.doesNotMatch(s,/'Simular pago y activar plan'/);});
test('capacity copy uses singular without changing numeric values',()=>{assert.match(s,/current\.max_locations===1\?'local':'locales'/);assert.match(s,/current\.max_workers_per_location===1\?'trabajador':'trabajadores'/);});
