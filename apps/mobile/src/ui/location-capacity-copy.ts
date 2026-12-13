export function workerCapacityLabel(active:number,limit:number|null):string{
 const workers=`${active} ${active===1?'trabajador activo':'trabajadores activos'}`;
 if(limit===null)return workers;
 const available=Math.max(0,limit-active);
 return `${workers} de ${limit} ${limit===1?'permitido':'permitidos'} · ${available} ${available===1?'lugar disponible':'lugares disponibles'}`;
}
