type RadioKeyEvent={key:string;repeat:boolean;preventDefault:()=>void;currentTarget:HTMLElement};

// Web's radio role does not receive the button-only Space handling in RN Web.
export function handleRadioKey(event:RadioKeyEvent,disabled:boolean){
 if(event.key===' '||event.key==='Spacebar'){
  event.preventDefault();
  if(!disabled&&!event.repeat)event.currentTarget.click();
  return;
 }
 const direction=event.key==='ArrowDown'||event.key==='ArrowRight'?1:event.key==='ArrowUp'||event.key==='ArrowLeft'?-1:0;
 if(!direction||disabled)return;
 const group=event.currentTarget.closest('[role="radiogroup"]');
 if(!group)return;
 const options=Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]')).filter(el=>el.getAttribute('aria-disabled')!=='true'&&el.closest('[role="radiogroup"]')===group);
 const index=options.indexOf(event.currentTarget);
 if(index<0||!options.length)return;
 event.preventDefault();
 if(event.repeat)return;
 const next=options[(index+direction+options.length)%options.length];
 next.focus();next.click();
}
