import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=(name:string)=>readFileSync(new URL(name,import.meta.url),'utf8');

test('editors expose an exit when local capture recovery fails',()=>{
 const settings=source('./BusinessSettingsScreen.tsx'),record=source('./RecordEditor.tsx');
 assert.match(settings,/!ready&&error\?<ActionButton onPress=\{onClose\}>Salir de edición<\/ActionButton>/);
 assert.match(record,/!ready&&error\?<ActionButton onPress=\{\(\)=>copyActive\|\|unconfirmedEdit\?setExitCopyOpen\(true\):onClose\(\)\}>Salir de edición<\/ActionButton>/);
 assert.match(record,/if\(conflictCopy\?\.scope===copyScope\)setExitCopyOpen\(true\);else setCloseWhenSaved\(true\)/);
 assert.match(record,/>Salir y perder copia<\/ActionButton>/);
 assert.match(record,/usePreventRemove\(copyActive\|\|unconfirmedEdit,\(\{data\}\)=>\{setExitAction\(data\.action\);setExitCopyOpen\(true\);\}\)/);
 assert.match(record,/if\(action\)navigation\.dispatch\(action\);else onClose\(\)/);
 assert.match(settings,/onRetry=\{!ready\?/);
 assert.match(record,/onRetry=\{!ready&&!confirmedCopy\?/);
 const setup=source('./OwnerSetupScreen.tsx');
 assert.match(setup,/!ready&&error\?<ActionButton onPress=\{onClose\}>Volver<\/ActionButton>/);
 assert.match(setup,/onRetry=\{!ready\?/);
});
