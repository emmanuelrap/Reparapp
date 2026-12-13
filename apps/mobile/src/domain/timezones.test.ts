import {test} from 'node:test';import assert from 'node:assert/strict';
import {filterTimezones,timezoneOptions} from './timezones';
test('timezone labels include Tepic default and accent-insensitive city/IANA search',()=>{
 const list=timezoneOptions('UTC');assert.equal(new Set(list.map(x=>x.id)).size,list.length);
 assert.ok(filterTimezones(list,'tepic').some(x=>x.id==='America/Mazatlan'));
 assert.ok(filterTimezones(list,'CANCUN').some(x=>x.id==='America/Cancun'));
 assert.ok(filterTimezones(list,' America/Mazatlan ').length);
 assert.equal(filterTimezones(list,'not-a-timezone').length,0);
 for(const row of list)assert.doesNotThrow(()=>new Intl.DateTimeFormat('es-MX',{timeZone:row.id}));
});
