// Listeners are scoped by store; they never receive capture contents or identities.
export function createVolatileCopyEvents<Store extends object>() {
 const listeners=new WeakMap<Store,Set<()=>void>>();
 return {
  subscribe(store:Store,listener:()=>void){let group=listeners.get(store);if(!group){group=new Set();listeners.set(store,group);}const subscriber=()=>listener();group.add(subscriber);return()=>{group!.delete(subscriber);if(!group!.size&&listeners.get(store)===group)listeners.delete(store);};},
  notify(store:Store){listeners.get(store)?.forEach(listener=>listener());},
 };
}
