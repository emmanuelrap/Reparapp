const test=require('node:test'),assert=require('node:assert/strict');const {SettingsDrafts}=require('../data/business-settings.ts'),{defaultSettings,normalizeSettings}=require('../domain/business-settings.ts');
test('settings instances in one runtime serialize a conditional clear and later write',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',a='00000000-0000-4000-8000-000000000002',b='00000000-0000-4000-8000-000000000003',scope={actorId:actor,businessId:actor},fields=defaultSettings();
 const first={expectedVersion:1,fields,pending:normalizeSettings({business_id:actor,operation_key:a,expected_version:1,fields})},otherFields={...fields,signature:'Segunda borrador'},second={expectedVersion:1,fields:otherFields,pending:normalizeSettings({business_id:actor,operation_key:b,expected_version:1,fields:otherFields})};
 let raw=null,block=false,release,observed;const paused=new Promise(r=>{observed=r}),resume=new Promise(r=>{release=r});
 const storage={async getItem(){const captured=raw;if(block){observed();await resume}return captured},async setItem(k,v){raw=v},async removeItem(){raw=null}};
 const one=new SettingsDrafts(storage),two=new SettingsDrafts(storage);await one.write(scope,first);block=true;const clearing=one.clear(scope,a);await paused;let wrote=false;const writing=two.write(scope,second).then(()=>{wrote=true});
 await new Promise(r=>setTimeout(r,30));assert.equal(wrote,false);block=false;release();assert.equal(await clearing,true);await writing;assert.deepEqual(await one.read(scope),second);
});
