// The current web reception storage uses sessionStorage, not durable browser storage.
export function draftSavedCopy(platform:string){return platform==='web'?'Borrador guardado en esta pestaña. Podría perderse si la cierras.':'Borrador guardado en este dispositivo.';}

export function inviteLinkLifetimeCopy(platform:string){return platform==='web'?'El enlace se conserva solo en esta pestaña y podría perderse si la cierras.':'El enlace se conserva solo en este dispositivo.';}

export function pendingTabWarning(platform:string){return platform==='web'?'No cierres esta pestaña: el intento local podría perderse.':'';}

export const itemRecoveryWarning='No se pudo recuperar el borrador. Podría haber un cambio pendiente; revisa los conceptos del trabajo antes de intentar otro y reintenta sin borrar el borrador.';
