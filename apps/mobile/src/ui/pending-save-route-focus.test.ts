import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
for(const name of ['JobEstimatesPanel.tsx','WarrantyClaimsPanel.tsx'])test(`${name} cancels pending save focus when the route loses focus`,()=>{
 const source=readFileSync(new URL(`./${name}`,import.meta.url),'utf8');
 assert.match(source,/useFocusEffect\(useCallback\(\(\)=>\{routeActive\.current=true;return\(\)=>\{routeActive\.current=false;[^}]*saveOrigin\.current=undefined;/);
 assert.match(source,/if\(!visible\|\|!routeActive\.current\)\{saveOrigin\.current=undefined;return;\}/);
});
