import assert from 'node:assert/strict';import {test} from 'node:test';import {readFileSync} from 'node:fs';
const source=(file:string)=>readFileSync(new URL(file,import.meta.url),'utf8');
test('list owns a page batch and cards only render a supplied read-only summary',()=>{
 const root=source('./WorkshopApp.tsx'),component=source('./JobFinancialSummary.tsx'),card=source('./components.tsx');
 assert.equal((root.match(/const finances=useJobFinancialBatch/g)??[]).length,1);
 assert.ok(root.indexOf('const finances=useJobFinancialBatch')>root.indexOf('function RealJobsList'));
 assert.match(root,/resource.loading\|\|resource.error\?\[\]/);
 assert.match(root,/financial=\{<JobFinancialLabel summary=\{finances.summary\(item.job.id\)\}/);
 assert.match(component,/useRemoteResource\(load,false,financialError\)/);
 assert.match(component,/resource.loading\|\|resource.error\?undefined/);
 assert.match(card,/\{financial\}/);assert.doesNotMatch(component.split('export function JobFinancialLabel')[1],/useEffect|rpc|fetch|Button/);
});
