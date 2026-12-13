import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('report export retains a successful read only for non-access export failures',()=>{
 const source=readFileSync(new URL('./PeriodReportPanel.tsx',import.meta.url),'utf8');
 assert.match(source,/setData\(r\);reportLoaded=true/);
 assert.match(source,/e.code==='PDF_TEXT_UNSUPPORTED'.*Revisa los nombres y unidades de los servicios/);
 assert.match(source,/if\(!pdf\|\|!reportLoaded\|\|accessDenied\|\|setupRequired\)setData\(null\)/);
 assert.match(source,/pdf&&reportLoaded\?'No se confirmó la preparación o el guardado del PDF\. El reporte sigue disponible\.'/);
 assert.match(source,/:\x27No se pudo consultar el reporte\. Reintenta\.\x27/);
});
