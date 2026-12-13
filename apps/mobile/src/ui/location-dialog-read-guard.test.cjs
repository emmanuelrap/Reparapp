const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('location confirmation dialogs explain and block an unavailable read without blocking release',()=>{
 const s=fs.readFileSync(path.join(__dirname,'BusinessLocationsScreen.tsx'),'utf8');
 assert.match(s,/!release&&\(resource\.loading\|\|resource\.error\|\|confirmStale\)/);
 assert.match(s,/disabled=\{!release&&\(resource\.loading\|\|!!resource\.error\|\|confirmStale\)\}/);
 assert.match(s,/disabled=\{resource\.loading\|\|!!resource\.error\|\|lifecycle\.loading\|\|!!lifecycle\.error\|\|lifecycleConfirmStale\}/);
 assert.match(s,/La información se actualizó\. Vuelve y elige nuevamente el negocio/);
 assert.match(s,/La información se actualizó\. Vuelve y elige nuevamente el local/);
 assert.match(s,/Estamos actualizando los locales\. Espera antes de continuar/);
 assert.match(s,/Vuelve sin cambios y reintenta la consulta/);
 assert.match(s,/Dialog focusReturnId=\{headingId\} visible=\{!!confirm\|\|release\}/);
 assert.match(s,/Dialog focusReturnId=\{headingId\} visible=\{!!lifecycleConfirm\}/);
 assert.match(s,/Espera para comprobar el intento/);
 assert.match(s,/disabled=\{resource\.loading\|\|!!resource\.error\} onPress=\{\(\)=>\{if\(Platform\.OS==='web'\)saveOrigin\.current=document\.activeElement;void save\(\);\}\}>Comprobar local pendiente/);
 assert.match(s,/disabled=\{resource\.loading\|\|!!resource\.error\|\|!snapshot\} onPress=\{\(\)=>\{if\(Platform\.OS==='web'\)saveOrigin\.current=document\.activeElement;void save\(\);\}\}>Finalizar confirmación/);
});
