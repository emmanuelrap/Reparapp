// Canonical preset registry; docs/repair-business-contract.md. No prices or entitlement rules.
export const repairSectors = [
  {
    "id": "automotive",
    "label": "Automóviles y camionetas",
    "group": "Vehículos",
    "assetKind": "vehicle"
  },
  {
    "id": "motorcycle",
    "label": "Motocicletas y motonetas",
    "group": "Vehículos",
    "assetKind": "vehicle"
  },
  {
    "id": "heavy_vehicle",
    "label": "Camiones y vehículos de trabajo",
    "group": "Vehículos",
    "assetKind": "vehicle"
  },
  {
    "id": "bicycle",
    "label": "Bicicletas",
    "group": "Vehículos",
    "assetKind": "equipment"
  },
  {
    "id": "electric_mobility",
    "label": "Bicicletas eléctricas y scooters",
    "group": "Vehículos",
    "assetKind": "equipment"
  },
  {
    "id": "mobile",
    "label": "Celulares y tabletas",
    "group": "Dispositivos",
    "assetKind": "device"
  },
  {
    "id": "computer",
    "label": "Computadoras y laptops",
    "group": "Dispositivos",
    "assetKind": "device"
  },
  {
    "id": "console",
    "label": "Consolas y videojuegos",
    "group": "Dispositivos",
    "assetKind": "device"
  },
  {
    "id": "drone",
    "label": "Drones",
    "group": "Dispositivos",
    "assetKind": "device"
  },
  {
    "id": "camera",
    "label": "Cámaras y fotografía",
    "group": "Dispositivos",
    "assetKind": "device"
  },
  {
    "id": "audio_tv",
    "label": "Audio, televisión y electrónica",
    "group": "Dispositivos",
    "assetKind": "device"
  },
  {
    "id": "printing",
    "label": "Impresoras y equipos de oficina",
    "group": "Dispositivos",
    "assetKind": "device"
  },
  {
    "id": "networking",
    "label": "Redes y equipos de comunicación",
    "group": "Dispositivos",
    "assetKind": "device"
  },
  {
    "id": "home_appliance",
    "label": "Electrodomésticos",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "refrigeration",
    "label": "Refrigeradores y equipos de refrigeración",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "air_conditioning",
    "label": "Aires acondicionados",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "power_tools",
    "label": "Herramientas eléctricas",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "small_engines",
    "label": "Motores pequeños y jardinería",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "industrial_machinery",
    "label": "Maquinaria y equipos industriales",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "agricultural_equipment",
    "label": "Equipos agrícolas",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "water_pumps",
    "label": "Bombas de agua y equipos hidráulicos",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "sewing_equipment",
    "label": "Máquinas de coser",
    "group": "Equipos",
    "assetKind": "equipment"
  },
  {
    "id": "musical_instruments",
    "label": "Instrumentos musicales",
    "group": "Artículos",
    "assetKind": "item"
  },
  {
    "id": "watches_jewelry",
    "label": "Relojes y joyería",
    "group": "Artículos",
    "assetKind": "item"
  },
  {
    "id": "leather_goods",
    "label": "Calzado, bolsos y artículos de piel",
    "group": "Artículos",
    "assetKind": "item"
  },
  {
    "id": "furniture",
    "label": "Muebles y restauración",
    "group": "Artículos",
    "assetKind": "item"
  },
  {
    "id": "other_repair",
    "label": "Otra reparación o mantenimiento",
    "group": "Artículos",
    "assetKind": "equipment"
  }
] as const;
export type RepairSector=typeof repairSectors[number]['id'];
export type AssetKind='vehicle'|'device'|'equipment'|'item';
export const assetLabels:Record<AssetKind,string>={vehicle:'Vehículo',device:'Dispositivo',equipment:'Equipo',item:'Artículo'};
export function isAssetKind(v:unknown):v is AssetKind{return typeof v==='string'&&Object.prototype.hasOwnProperty.call(assetLabels,v);}
export function isRepairSector(v:unknown):v is RepairSector{return repairSectors.some(s=>s.id===v);}
export function sectorPreset(id:RepairSector){return repairSectors.find(s=>s.id===id)!;}
export function assetLabel(record:{asset_kind?:AssetKind}){return assetLabels[record.asset_kind??'vehicle'];}
