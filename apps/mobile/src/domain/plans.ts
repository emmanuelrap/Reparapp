// Planes que muestra la página de inicio. Este es el único lugar donde se escriben.
// Todos traen las mismas funciones y la misma prueba; solo cambia cuántos talleres permite.
// El cobro real y el tope de talleres los decide el servidor; deben coincidir con esto.
export const trialDays = 7;
// Mientras sea false, la página dice que el pago en línea llega pronto.
export const onlinePaymentReady = false;
// Enlace para pedir el plan de más de 10 talleres (por ejemplo, wa.me o mailto). null oculta el botón.
export const contactUrl: string | null = null;

export type Plan = { code: string; name: string; locations: number | null; monthlyPriceMXN: number | null };

export const plans: Plan[] = [
  { code: 'taller', name: 'Un taller', locations: 1, monthlyPriceMXN: 169 },
  { code: 'taller_3', name: 'Hasta 3 talleres', locations: 3, monthlyPriceMXN: 299 },
  { code: 'taller_10', name: 'Hasta 10 talleres', locations: 10, monthlyPriceMXN: 549 },
  { code: 'a_la_medida', name: 'Más de 10 talleres', locations: null, monthlyPriceMXN: null },
];

export function planPrice(plan: Plan): string {
  return plan.monthlyPriceMXN === null ? 'Precio a la medida' : `$${plan.monthlyPriceMXN.toLocaleString('es-MX')} MXN al mes`;
}
