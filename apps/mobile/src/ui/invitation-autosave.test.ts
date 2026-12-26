import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

test('invitation draft feedback follows the active edit without clearing other errors',async()=>{
 const source=readFileSync(new URL('./WorkerInvitationScreen.tsx',import.meta.url),'utf8');
 const tree=ts.createSourceFile('WorkerInvitationScreen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let effect:ts.ArrowFunction|undefined;
 function visit(n:ts.Node){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='useEffect'&&n.arguments[0]&&ts.isArrowFunction(n.arguments[0])&&n.arguments[0].getText(tree).includes('drafts.write(person.id,snapshot)'))effect=n.arguments[0];ts.forEachChild(n,visit);}
 visit(tree);assert.ok(effect);assert.match(source,/error=\{draftError\|\|error\}/);
 const js=ts.transpileModule(`return (${effect.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const calls:{resolve:()=>void;reject:()=>void}[]=[];let scheduled:(()=>void)|undefined;let draftError='',generalError='consulta pendiente';
 const drafts={write:()=>new Promise<void>((resolve,reject)=>calls.push({resolve,reject:()=>reject(Error('storage'))}))};
 const create=(draft:object,alive:{current:boolean})=>new Function('draft','busy','autosave','drafts','person','alive','setDraftError','setError','workerInvitationError','setTimeout','clearTimeout',js)(draft,false,{current:null},drafts,{id:'fixture'},alive,(value:string)=>{draftError=value;},(value:string)=>{generalError=value;},()=> 'fallo del borrador',(fn:()=>void)=>{scheduled=fn;return 1;},()=>{}) as ()=>()=>void;
 const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
 const alive={current:true};const old=create({name:'anterior'},alive);const cleanupOld=old();scheduled!();cleanupOld();
 const current=create({name:'actual'},alive);const cleanupCurrent=current();scheduled!();calls[0].reject();await flush();assert.equal(draftError,'');
 calls[1].reject();await flush();assert.equal(draftError,'fallo del borrador');assert.equal(generalError,'consulta pendiente');cleanupCurrent();
 const retry=create({name:'actualizada'},alive);const cleanupRetry=retry();scheduled!();calls[2].resolve();await flush();assert.equal(draftError,'');assert.equal(generalError,'consulta pendiente');cleanupRetry();
 const leaving=create({name:'salida'},alive);const cleanupLeaving=leaving();scheduled!();cleanupLeaving();alive.current=false;calls[3].reject();await flush();assert.equal(draftError,'');
});
