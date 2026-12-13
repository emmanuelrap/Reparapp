import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('logout errors do not offer the unrelated access-list retry',()=>{
 const screen=readFileSync(new URL('./WorkshopAccessSelector.tsx',import.meta.url),'utf8');
 const gate=readFileSync(new URL('./WorkshopApp.tsx',import.meta.url),'utf8');
 assert.match(screen,/<DataState loading=\{loading\} error=\{accessError\} onRetry=\{onRetryAccess\}\/>/);
 assert.match(screen,/logoutError\?<View nativeID=\{logoutErrorId\}[\s\S]*?<DataState error=\{logoutError\}\/><\/View>:null/);
 assert.match(screen,/<ActionButton icon="logout" onPress=\{onLogout\} loading=\{leaving\}>Cerrar sesión<\/ActionButton>/);
 assert.match(gate,/onRetryAccess=\{resource\.retry\}.*onLogout=\{requestLogout\}/);
});
