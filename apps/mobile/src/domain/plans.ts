// Precios de la página de inicio. Este es el único lugar donde se escriben.
// Todos los planes traen las mismas funciones y la misma prueba; solo cambia cuántos talleres permite.
// Cuando se active el cobro, el servidor usa su propia copia de esta tabla y nunca acepta
// un monto que mande la pantalla; una prueba revisa que ambas coincidan.
export const trialDays = 7;
// Mientras sea false, la página dice que el pago en línea llega pronto.
export const onlinePaymentReady = false;
// Enlace para pedir más de 10 talleres (por ejemplo, wa.me o mailto). null oculta el botón.
export const contactUrl: string | null = null;

// Pesos al mes según cuántos talleres administra la cuenta.
export const monthlyPriceByLocations: Record<number, number> = {
  1: 169, 2: 249, 3: 299, 4: 349, 5: 389, 6: 429, 7: 459, 8: 489, 9: 519, 10: 549,
};
export const maxSelfServeLocations = 10;
// Planes que se muestran como tarjetas; los demás números se eligen con el selector.
export const featuredPlans = [
  { locations: 1, name: 'Un taller' },
  { locations: 3, name: 'Hasta 3 talleres' },
  { locations: 10, name: 'Hasta 10 talleres' },
] as const;

export function monthlyPrice(locations: number): number | null {
  return monthlyPriceByLocations[locations] ?? null;
}
export function pesos(amount: number): string {
  return `$${amount.toLocaleString('es-MX')}`;
}
export function perLocation(locations: number): number | null {
  const total = monthlyPrice(locations);
  return total === null ? null : Math.round(total / locations);
}
