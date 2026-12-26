const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('reception retry uses the shared focus guard and hides the form while rereading',()=>{
 const source=fs.readFileSync(path.join(__dirname,'ReceiveScreen.tsx'),'utf8');
 assert.match(source,/restoreFocus\.arm\(document\.activeElement,loadError\)/);
 assert.match(source,/restoreFocus\.settle\(loadingDraft,loadError\)/);
 assert.match(source,/result\.failed\?loadErrorId:headingId/);
 assert.match(source,/accessibilityLabel=\{loadError\} nativeID=\{loadErrorId\}/);
 assert.match(source,/if \(!draft\|\|loadingDraft\) return/);
 assert.match(source,/onPress=\{retryDraft\}>Reintentar lectura del borrador/);
});
