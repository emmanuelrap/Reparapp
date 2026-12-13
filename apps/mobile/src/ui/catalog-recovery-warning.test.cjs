const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('catalog recovery warns of an uncertain operation without offering unavailable creation',()=>{
 const source=fs.readFileSync(path.join(__dirname,'ServiceCatalogScreen.tsx'),'utf8');
 assert.match(source,/Podría haber una operación pendiente; consulta el catálogo antes de crear otra/);
 assert.match(source,/canManage\?\(ready\?'No hay servicios activos\. Usa Nuevo servicio para crear uno\.':'No hay servicios activos\.'/);
});
test('supply recovery warns of an uncertain operation without suggesting unavailable creation',()=>{
 const source=fs.readFileSync(path.join(__dirname,'SupplyCatalogScreen.tsx'),'utf8');
 assert.match(source,/Podría haber una operación pendiente; consulta el catálogo antes de crear otra/);
 assert.match(source,/canManage\?\(ready\?`No hay fichas activas\. Usa Nueva \$\{noun\} para crear una\.`:'No hay fichas activas\.'/);
});
