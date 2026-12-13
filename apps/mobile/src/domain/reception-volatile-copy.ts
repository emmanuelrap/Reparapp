import type {Draft,DraftStore,FormFields} from './draft';
import type {DemoSession} from './types';
import {createVolatileCopyEvents} from './volatile-copy-events';

// Process-local only. Never apply the copy over a newer stored capture.
const copies=new WeakMap<DraftStore,Map<string,string>>();
const events=createVolatileCopyEvents<DraftStore>();
export function hasReceptionCopies(store:DraftStore){return (copies.get(store)?.size??0)>0;}
export const subscribeReceptionCopies=events.subscribe;
function key(session:DemoSession){return JSON.stringify([session.actor_id,session.business_id]);}
export function rememberReceptionCopy(store:DraftStore,session:DemoSession,draft:Draft){let entries=copies.get(store);if(!entries){entries=new Map();copies.set(store,entries);}const wasEmpty=entries.size===0;entries.set(key(session),JSON.stringify(draft.fields));if(wasEmpty)events.notify(store);}
export function readReceptionCopy(store:DraftStore,session:DemoSession):FormFields|null{const value=copies.get(store)?.get(key(session));return value?JSON.parse(value) as FormFields:null;}
export function forgetReceptionCopy(store:DraftStore,session:DemoSession,fields:FormFields){const entries=copies.get(store),id=key(session);if(entries?.get(id)!==JSON.stringify(fields))return false;entries.delete(id);if(entries.size===0)events.notify(store);return true;}
