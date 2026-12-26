import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=readFileSync(new URL('./WorkshopApp.tsx',import.meta.url),'utf8');
const expression=(title:string)=>{
  const marker='title="'+title+'" subtitle={';
  assert.equal(source.split(marker).length-1,1);
  return source.split(marker)[1].split('}')[0];
};
// Execute only the two pure copy expressions, not a private screen or data loader.
const today=Function('data','cursors','return ('+expression('Estado de los trabajos')+');') as (data:{day:string;total:number},cursors:unknown[])=>string;
const priority=Function('data','cursors','return ('+expression('Por atender')+');') as (data:{priority_count:number},cursors:unknown[])=>string|undefined;

for(const count of [0,1,2,23]){
  test('Home today subtitle preserves date/count with agreement for '+count,()=>{
    const data=Object.freeze({day:'2026-10-14',total:count}),cursors=Object.freeze([null]);
    assert.equal(today(data,[...cursors]),'2026-10-14 · '+count+(count===1?' trabajo registrado':' trabajos registrados'));
  });
  test('Home priority subtitle preserves count/page with agreement for '+count,()=>{
    const data=Object.freeze({priority_count:count});
    for(const page of [1,3])assert.equal(priority(data,Array(page).fill(null)),count===0?undefined:count+(count===1?' trabajo':' trabajos')+(page>1?' · Página '+page:''));
  });
}
