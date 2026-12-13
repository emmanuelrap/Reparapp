export type TimezoneOption = {id:string;label:string};
const common:TimezoneOption[] = [
 {id:'America/Mazatlan',label:'Tepic, Mazatlán — Pacífico de México'},
 {id:'America/Mexico_City',label:'Ciudad de México, Guadalajara — Centro de México'},
 {id:'America/Cancun',label:'Cancún — Quintana Roo'},
 {id:'America/Tijuana',label:'Tijuana — Baja California'},
 {id:'America/Hermosillo',label:'Hermosillo — Sonora'},
 {id:'America/Chihuahua',label:'Chihuahua'},
 {id:'America/Bogota',label:'Bogotá — Colombia'},
 {id:'America/Lima',label:'Lima — Perú'},
 {id:'America/Argentina/Buenos_Aires',label:'Buenos Aires — Argentina'},
 {id:'Europe/Madrid',label:'Madrid — España'},
 {id:'UTC',label:'UTC — Tiempo universal'},
];
export function timezoneOptions(current?:string):TimezoneOption[]{
 const runtime=Intl as typeof Intl & {supportedValuesOf?:(key:string)=>string[]};
 let supported:string[]=[];try{supported=runtime.supportedValuesOf?.('timeZone')??[];}catch{/* Use supported presets when the engine has no list API. */}
 const options=new Map(common.map(x=>[x.id,x]));
 for(const id of [...supported,...(current?[current]:[])])if(!options.has(id))options.set(id,{id,label:id.replaceAll('_',' ')});
 return [...options.values()].filter(x=>{try{new Intl.DateTimeFormat('es-MX',{timeZone:x.id});return true;}catch{return false;}});
}
export function filterTimezones(options:TimezoneOption[],term:string){
 const clean=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();const q=clean(term);
 return options.filter(x=>clean(x.label+' '+x.id).includes(q));
}
