import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=(name:string)=>readFileSync(new URL(`./${name}.tsx`,import.meta.url),'utf8');

test('existing option consumers use controlled shared radios and named groups',()=>{
 for(const name of ['AttachmentSharePanel','JobEstimatesPanel','JobItemsPanel','ReceiveScreen','RepairSectorPicker','SupplyCatalogScreen','TimezonePicker']){
  const text=source(name);
  assert.match(text,/import \{RadioItem\} from '.\/RadioItem'/,name);
  assert.doesNotMatch(text,/RadioButton\.(Item|Group)/,name);
  assert.match(text,/role="radiogroup" accessibilityLabel="[^"]+"/,name);
  assert.match(text,/<RadioItem[\s\S]*status=/,name);
 }
});

test('response channel remains controlled by its original callback and lock',()=>{
 assert.match(source('JobEstimatesPanel'),/status=\{channel===v\?'checked':'unchecked'\} disabled=\{busy\} onPress=\{\(\)=>setChannel\(v as keyof typeof estimateChannels\)\}/);
});

test('reception keeps customer and asset callbacks, dependent plate reset and no asset search',()=>{
 const text=source('ReceiveScreen');
 assert.match(text,/onPress=\{\(\) => update\('customerId', c.id\)\}/);
 assert.match(text,/onPress=\{\(\) => update\('vehicleId', v.id\)\}/);
 assert.match(text,/update\('assetKind',kind\);if\(kind!=='vehicle'\)update\('plate',''\)/);
 assert.match(text,/repository.vehicles\(session, '', effectiveCustomerId\)/);
});

test('sector groups share one selection scope and timezone retains close-after-selection',()=>{
 const sector=source('RepairSectorPicker');
 assert.equal((sector.match(/role="radiogroup"/g)??[]).length,1);
 assert.match(sector,/disabled=\{locked\} onPress=\{\(\)=>onChange\(s.id\)\}/);
 assert.match(source('TimezonePicker'),/if\(!locked\)\{restoreFocus.current=true;onChange\(x.id\);setExpanded\(false\);setTerm\(''\);\}/);
 assert.match(source('TimezonePicker'),/if\(expanded\|\|!restoreFocus.current\)return/);
 assert.match(source('TimezonePicker'),/node.querySelector<HTMLElement>\('\[role="button"\]'\)\?\.focus\(\)/);
});
