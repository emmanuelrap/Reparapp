import type {SettingsDraft,SettingsDrafts,SettingsScope} from './business-settings';
import {itemUuid} from '../domain/job-items';
import {createVolatileCopyEvents} from '../domain/volatile-copy-events';

// Copies are process-local and scoped to the storage instance and identity. They
// are never written back automatically: the persisted version may have changed.
type Copies={pinned:string|null;working:string|null};
const copies=new WeakMap<SettingsDrafts,Map<string,Copies>>();
const events=createVolatileCopyEvents<SettingsDrafts>();
export function hasSettingsCopies(store:SettingsDrafts){return (copies.get(store)?.size??0)>0;}
export const subscribeSettingsCopies=events.subscribe;
function key(s:SettingsScope){if(!itemUuid(s.actorId)||!itemUuid(s.businessId))throw Error('Invalid settings scope');return JSON.stringify([s.actorId,s.businessId]);}
export function rememberSettingsCopy(store:SettingsDrafts,s:SettingsScope,draft:SettingsDraft){let entries=copies.get(store);if(!entries){entries=new Map();copies.set(store,entries);}const wasEmpty=entries.size===0,id=key(s),entry=entries.get(id)??{pinned:null,working:null};entry.working=JSON.stringify(draft);entries.set(id,entry);if(wasEmpty)events.notify(store);}
export function readSettingsCopy(store:SettingsDrafts,s:SettingsScope):SettingsDraft|null{const entry=copies.get(store)?.get(key(s)),value=entry?.pinned??entry?.working;return value?JSON.parse(value) as SettingsDraft:null;}
export function pinSettingsCopy(store:SettingsDrafts,s:SettingsScope,expected:SettingsDraft){const entry=copies.get(store)?.get(key(s)),value=JSON.stringify(expected);if(!entry||entry.pinned||entry.working!==value)return false;entry.pinned=value;entry.working=null;return true;}
export function forgetSettingsCopy(store:SettingsDrafts,s:SettingsScope,expected:SettingsDraft){const entries=copies.get(store),id=key(s),entry=entries?.get(id),value=JSON.stringify(expected);if(!entry)return false;let removed=false;if(entry.pinned===value){entry.pinned=null;removed=true;}if(entry.working===value){entry.working=null;removed=true;}if(!entry.pinned&&!entry.working){entries?.delete(id);if(entries?.size===0)events.notify(store);}return removed;}
export function discardSettingsCopyAndReadNext(store:SettingsDrafts,s:SettingsScope,expected:SettingsDraft){forgetSettingsCopy(store,s,expected);const next=readSettingsCopy(store,s);if(next)pinSettingsCopy(store,s,next);return next;}
export function sameSettingsCapture(a:SettingsDraft,b:SettingsDraft|null){return !!b&&a.expectedVersion===b.expectedVersion&&JSON.stringify(a.fields)===JSON.stringify(b.fields)&&(!a.pending||JSON.stringify(a.pending)===JSON.stringify(b.pending));}
