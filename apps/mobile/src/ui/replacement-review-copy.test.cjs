const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('uncertain replacement review explains that retry may create and identifies purchase date from either source',()=>{
 const source=fs.readFileSync(path.join(__dirname,'MaterialReplacementsPanel.tsx'),'utf8');
 assert.match(source,/si aún no se registró, se creará la relación/);
 assert.match(source,/reviewReplacement\?reviewReplacement\.snapshot\.replacement\.purchased_on:reviewItem\?\.purchased_on/);
 assert.match(source,/reviewReplacement\?reviewReplacement\.snapshot\.replacement\.coverage:reviewItem\?\.warranty_coverage/);
});
