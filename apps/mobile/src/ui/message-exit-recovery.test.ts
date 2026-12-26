import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const s=readFileSync(new URL('./CustomerMessageScreen.tsx',import.meta.url),'utf8');
const tree=ts.createSourceFile('CustomerMessageScreen.tsx',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let callback:ts.ArrowFunction|undefined;function visit(n:ts.Node){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='usePreventRemove'&&n.arguments[1]&&ts.isArrowFunction(n.arguments[1]))callback=n.arguments[1];ts.forEachChild(n,visit);}visit(tree);assert.ok(callback);
const js=ts.transpileModule(`const handler=${callback.getText(tree)};return handler;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
function harness(){const state={saved:false,busy:false,error:'',dispatched:0,exit:null as object|null},lock={current:false},alive={current:true};let resolve!:()=>void,reject!:()=>void;const draft={text:'borrador'};
 const drafts={write:()=>new Promise<void>((ok,no)=>{resolve=()=>{state.saved=true;ok();};reject=()=>no(Error('storage'));})};
 const dispatch={},activeDispatch={current:dispatch};
 const handler=new Function('exitAction','lock','saving','filePreparing','noticeBusy','setError','draft','setSaving','drafts','scope','alive','activeDispatch','dispatch','navigation','setExitAction',js)(null,lock,false,false,false,(x:string)=>state.error=x,draft,(x:boolean)=>state.busy=x,drafts,{},alive,activeDispatch,dispatch,{dispatch:()=>state.dispatched++},(x:object)=>state.exit=x) as (e:{data:{action:object}})=>void;
 return {handler,state,resolve:()=>resolve(),reject:()=>reject()};}
test('exit waits for durable capture before navigating',async()=>{const h=harness();h.handler({data:{action:{type:'back'}}});await flush();assert.equal(h.state.busy,true);assert.equal(h.state.dispatched,0);h.resolve();await flush();assert.equal(h.state.saved,true);assert.equal(h.state.dispatched,1);assert.equal(h.state.busy,false);});
test('storage failure retains screen and exposes explicit decision',async()=>{const h=harness(),action={type:'back'};h.handler({data:{action}});await flush();h.reject();await flush();assert.equal(h.state.dispatched,0);assert.equal(h.state.exit,action);assert.equal(h.state.busy,false);assert.match(s,/Salir sin guardar/);assert.match(s,/Quedarme/);assert.match(s,/Los últimos cambios podrían perderse/);});
