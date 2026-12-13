import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {handleRadioKey} from './radio-keyboard';

function fixture(){
 const events:string[]=[];
 const nodes=[0,1,2].map(index=>({click:()=>events.push(`click${index}`),focus:()=>events.push(`focus${index}`),getAttribute:()=>index===1?'true':'false',closest:()=>group}));
 const group={querySelectorAll:()=>nodes};
 return {events,nodes,key:(key:string,index=0,disabled=false,repeat=false)=>handleRadioKey({key,repeat,preventDefault:()=>events.push('prevent'),currentTarget:nodes[index] as unknown as HTMLElement},disabled)};
}
test('radio Space activates once and suppresses scrolling, repeat and disabled activation',()=>{
 const f=fixture();f.key(' ');assert.deepEqual(f.events,['prevent','click0']);
 f.events.length=0;f.key(' ',0,false,true);f.key(' ',0,true);assert.deepEqual(f.events,['prevent','prevent']);
});
test('radio arrows move within the group, skip disabled and wrap',()=>{
 const f=fixture();f.key('ArrowRight');assert.deepEqual(f.events,['prevent','focus2','click2']);
 f.events.length=0;f.key('ArrowDown',2);assert.deepEqual(f.events,['prevent','focus0','click0']);
 f.events.length=0;f.key('ArrowLeft');assert.deepEqual(f.events,['prevent','focus2','click2']);
});
test('radio leaves Enter to RN Web and does not steal unrelated or repeated arrow keys',()=>{
 const f=fixture();f.key('Enter');f.key('Tab');f.key('ArrowUp',0,true);assert.deepEqual(f.events,[]);
 f.key('ArrowUp',0,false,true);assert.deepEqual(f.events,['prevent']);
});
test('web radio has explicit state and a static icon, native keeps Paper',()=>{
 const text=readFileSync(new URL('./RadioItem.tsx',import.meta.url),'utf8');
 assert.match(text,/Platform.OS!=='web'\)return <RadioButton.Item/);
 assert.match(text,/aria-checked=\{checked\}/);
 assert.match(text,/aria-disabled=\{!!disabled\}/);
 assert.match(text,/<View aria-hidden=\{true\} pointerEvents="none"><Icon/);
 assert.doesNotMatch(text,/<RadioButton(?:\.Android|\.IOS)? /);
});
