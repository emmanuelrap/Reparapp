import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=readFileSync(new URL('./PasswordRecoveryScreen.tsx',import.meta.url),'utf8');

// Structural guards; the real browser round trip supplies lifecycle evidence.
test('embedded recovery uses its own web title, guarded from native and SSR',()=>{
 assert.match(source,/if\(Platform.OS!=='web'\|\|typeof document==='undefined'\)return;/);
 assert.match(source,/const previousTitle=document.title,title='Recuperar contraseña';\s+document.title=title;/);
 assert.match(source,/<AccessPage title=\{stage==='closing'\?'Finalizar recuperación':'Recuperar contraseña'\}/);
});

test('recovery restores the prior title only while it still owns the title',()=>{
 assert.match(source,/return \(\)=>\{if\(document.title===title\)document.title=previousTitle;\};\s+\},\[\]\);/);
});
