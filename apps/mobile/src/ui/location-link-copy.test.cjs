const {test}=require('node:test');const assert=require('node:assert/strict');const {readFileSync}=require('node:fs');const {join}=require('node:path');
test('linking eligibility uses the shared readable body style',()=>{const s=readFileSync(join(__dirname,'BusinessLocationsScreen.tsx'),'utf8');assert.match(s,/<Text variant="bodyMedium">Solo negocios donde eres propietario,[\s\S]*?no se trasladan trabajadores ni registros\.<\/Text>/)});

test("location closure guidance uses the shared readable body style",()=>{const s=readFileSync(join(__dirname,"BusinessLocationsScreen.tsx"),"utf8");assert.match(s,/<Text variant="bodyMedium">Cierra desde otro local[\s\S]*?reclamaciones pendientes deben resolverse antes\.<\/Text>/)});

test("empty location states use readable body style",()=>{const s=readFileSync(join(__dirname,"BusinessLocationsScreen.tsx"),"utf8");for(const value of ["Sin suscripción asignada. Tus accesos actuales se conservan.","No hay negocios disponibles para vincular.","Los locales aparecen aquí al activar la suscripción.","Primero vincula una suscripción para administrar el cierre de locales."])assert.ok(s.includes(`<Text variant="bodyMedium">${value}</Text>`));});

test("location setup helper uses the shared secondary style",()=>{const s=readFileSync(join(__dirname,"BusinessLocationsScreen.tsx"),"utf8");assert.ok(s.includes('<Text variant="bodySmall">El contacto, catálogo y ajustes se completan dentro de ese local.</Text>'))});
