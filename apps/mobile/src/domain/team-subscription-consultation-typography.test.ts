import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
const source=(file:string)=>readFileSync(new URL('../ui/'+file,import.meta.url),'utf8');
test('team consultation metadata and history guidance use bodySmall',()=>{
 const s=source('TeamScreen.tsx');
 for(const text of ['Usuario: {m.username}','Para reincorporarlo, crea otra invitación a su correo.','Aún no hay invitaciones.','{inviteLinkLifetimeCopy(Platform.OS)} Si no tienes un enlace anterior, revoca esa invitación y crea otra.'])assert(s.includes('<Text variant="bodySmall">'+text+'</Text>'));
});
test('current subscription query values use variants by role',()=>{
 const s=source('SubscriptionScreen.tsx');
 assert(s.includes('<Text variant="bodySmall">Vigencia hasta {workshopDate(current.period_end,timezone)}</Text>'));
 assert(s.includes('<Text variant="bodyLarge">Capacidad contratada:'));
 assert(s.includes('<Text variant="bodySmall">Todavía no hay una suscripción asignada. Tus accesos actuales se conservan.</Text>'));
});
test('static option explanations use principal and help variants',()=>{
 const s=source('SubscriptionScreen.tsx');
 assert(s.includes('<Text variant="bodyLarge">{p.summary}</Text>'));
 assert(s.includes('<Text variant="bodySmall">Por cotización directa según locales, equipo y necesidades especiales. No se activa sin una propuesta acordada.</Text>'));
 assert(s.includes('<Text variant="bodySmall">Sin renovación automática. Renovar el mismo plan suma tiempo desde el vencimiento si todavía está vigente.</Text>'));
});
test('consultation roles do not replace conditional operational messages or choices',()=>{
 const t=source('TeamScreen.tsx'),s=source('SubscriptionScreen.tsx');
 assert(t.includes('<RecordRow key={m.id} title={m.name}>'));assert(t.includes('<Text variant="bodySmall">Vence:'));
 assert(t.includes('<Text>Hay una intención pendiente. Reintenta los mismos datos antes de crear otra.</Text>'));
 assert(s.includes("const selectedPlan=pending?.plan_code??plan,selectedMonths=pending?.months??months;"));
 assert(s.includes("onPress={()=>setPlan(p.code as 'personal'|'business')}"));assert(s.includes('onPress={()=>setMonths(t.months)}'));
 assert(s.includes('<Text>Hay un intento pendiente. Conservamos plan y periodo para reintentar sin duplicar la vigencia.</Text>'));
 assert(s.includes('<Text accessibilityLiveRegion="polite">Pago simulado completado. No se realizó ningún cargo.</Text>'));
});
