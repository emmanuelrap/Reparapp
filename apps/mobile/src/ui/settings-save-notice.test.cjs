const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('settings confirmation is reserved for confirmed saves, not discarded captures',()=>{
 const source=fs.readFileSync(path.join(__dirname,'BusinessSettingsScreen.tsx'),'utf8');
 assert.match(source,/savedNotice\?<Text accessibilityLiveRegion="polite">Ajustes guardados\.<\/Text>/);
 assert.match(source,/if\(alive\.current\)onSaved\(true\)/);
 assert.match(source,/setDiscardOpen\(false\);onSaved\(false\)/);
 assert.match(source,/setSavedNotice\(false\);setOfflineCopy\(null\);setEditing\(true\)/);
});
