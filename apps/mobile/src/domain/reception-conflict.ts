import type {FormFields} from './draft';
import {assetLabels} from './repair-sectors';
// Human-readable recovery copy; it stays on this screen and is never sent.
export function receptionConflictText(f:FormFields):string{
 const lines:string[]=[];const add=(label:string,value:string|null|undefined)=>{if(value)lines.push(label+': '+value);};
 add('Cliente',f.customerMode==='existing'?'Ficha guardada':'Nuevo');if(f.customerMode==='existing')add('Ficha de cliente',f.customerId);
 add('Nombre',f.name);add('Teléfono',f.phone);add('Domicilio',f.address);add('Nota del cliente',f.customerNote);
 add('Equipo o vehículo',f.vehicleMode==='existing'?'Ficha guardada':'Nuevo');if(f.vehicleMode==='existing')add('Ficha de equipo',f.vehicleId);
 add('Descripción',f.description);add('Tipo',f.assetKind?assetLabels[f.assetKind]:undefined);add('Marca',f.brand);add('Modelo',f.model);add('Placa',f.plate);add('Serie',f.serialNumber);
 add('Motivo de ingreso',f.intakeReason);add('Nota del trabajo',f.jobNote);
 for(const [i,item] of (f.requestedServices??[]).entries()){lines.push('Servicio '+(i+1));add('Nombre',item.name);add('Descripción',item.description);add('Precio',item.price);if(item.warrantyMonths!==null)add('Garantía (meses)',String(item.warrantyMonths));add('Cobertura',item.coverage);add('Exclusiones',item.exclusions);if(item.templateId)add('Ficha de servicio',item.templateId);}
 return lines.join('\n');
}
