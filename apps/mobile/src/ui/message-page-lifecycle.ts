// BFCache can preserve the JavaScript runtime without unmounting the screen.
// Never preserve permission to open an old preparation across that transition.
export function bindMessagePageLifecycle(target:Pick<Window,'addEventListener'|'removeEventListener'>,invalidate:()=>void,restore:()=>void){
 const hide=()=>invalidate();
 const show=(event:PageTransitionEvent)=>{if(event.persisted)restore();};
 target.addEventListener('pagehide',hide);
 target.addEventListener('pageshow',show);
 return()=>{target.removeEventListener('pagehide',hide);target.removeEventListener('pageshow',show);};
}
