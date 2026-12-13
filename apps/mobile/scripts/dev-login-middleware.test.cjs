const assert=require('node:assert/strict');
const {test}=require('node:test');
const {devLoginMiddleware}=require('./dev-login-middleware.cjs');
function run(change={}){
 let next=false,ended=false;const req={url:'/__dev/login-defaults',method:'GET',headers:{host:'localhost:8081'},socket:{remoteAddress:'127.0.0.1'},...change};
 const res={statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v;},end(){ended=true;}};
 devLoginMiddleware('nonexistent-fixture-file')(req,res,()=>{next=true;});return {res,next,ended};
}
test('bridge rejects remote peers, hosts and cross-origin requests',()=>{
 for(const change of [{socket:{remoteAddress:'192.0.2.10'}},{headers:{host:'192.0.2.10:8081'}},{headers:{host:'localhost:8081',origin:'http://example.invalid'}},{headers:{host:'localhost:8081','sec-fetch-site':'cross-site'}},{method:'POST'}])assert.equal(run(change).res.statusCode,403);
});
test('missing local file returns no defaults; other paths continue to Metro',()=>{
 const absent=run();assert.equal(absent.res.statusCode,404);assert.equal(absent.res.headers['Cache-Control'],'no-store');assert.equal(run({url:'/index.ts.bundle'}).next,true);
});
