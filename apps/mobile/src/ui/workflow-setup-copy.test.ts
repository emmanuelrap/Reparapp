import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const files=['AttentionScreen.tsx','BusinessReportPanel.tsx','ClaimInterventionsPanel.tsx','CustomerTrackingPanel.tsx','DiagnosisPanel.tsx','JobEstimatesPanel.tsx','MaterialReplacementsPanel.tsx','PeriodReportPanel.tsx','WarrantyClaimsPanel.tsx'];
test('setup-specific workflow messages refer to availability and support instead of SQL',()=>{
 for(const name of files){const s=readFileSync(new URL('./'+name,import.meta.url),'utf8');assert.doesNotMatch(s,/SQL\s*\d+/i,name);assert.match(s,/SETUP_REQUIRED/,name);assert.match(s,/soporte/,name);}
});
test('uncertain writes still offer the existing retry path without claiming success',()=>{
 for(const name of ['AttentionScreen.tsx','ClaimInterventionsPanel.tsx','JobEstimatesPanel.tsx','MaterialReplacementsPanel.tsx','WarrantyClaimsPanel.tsx']){
  const s=readFileSync(new URL('./'+name,import.meta.url),'utf8');assert.match(s,/No se confirm[oó]/,name);assert.match(s,/mismos datos|guardado pendiente/,name);
 }
});
