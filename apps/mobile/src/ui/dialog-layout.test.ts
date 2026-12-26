import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=()=>readFileSync(new URL('./AppDialog.tsx',import.meta.url),'utf8');

test('dialog bounds its surface to the available window and safe area',()=>{
 const text=source();
 assert.match(text,/useWindowDimensions\(\), \{ top, bottom \} = useSafeAreaInsets\(\)/);
 assert.match(text,/maxHeight: Math.max\(0, height - top - bottom - spacing.lg \* 2\)/);
 assert.match(text,/width: '92%', maxWidth: layout.dialogWidth/);
});

test('dialog scrolls its complete body separately from pinned wrapping actions',()=>{
 const text=source();
 assert.match(text,/function AppDialogContent[\s\S]*<ScrollView style=\{\{ flexGrow: 0, flexShrink: 1, minHeight: 0 \}\}/);
 assert.match(text,/keyboardShouldPersistTaps="handled" tabIndex=\{Platform.OS === 'web' \? 0 : undefined\}/);
 assert.match(text,/<PaperDialog.Content \{\.\.\.props\} style=\{\[\{ gap: spacing.sm \}, style\]\} \/>/);
 assert.match(text,/flexShrink: 0, flexWrap: 'wrap', rowGap: spacing.sm/);
 assert.match(text,/Content: AppDialogContent/);
});

test('supply catalog decisions identify the draft and their concrete effect',()=>{
 const text=readFileSync(new URL('./SupplyCatalogScreen.tsx',import.meta.url),'utf8');
 assert.match(text,/draft\?\.fields.name.trim\(\)\?<Text variant="titleSmall">\{draft.fields.name\}/);
 assert.match(text,/dialog==='archive'\?'Archivar ficha':dialog==='restore'\?'Reactivar ficha':dialog==='reload'\?'Usar datos actuales':'Descartar borrador'/);
 assert.match(text,/if\(copyActive\|\|saving.current\|\|!ready\|\|current.current\?\.pending\)return/);
 assert.match(text,/editorDrafts.discardIfUnchanged\(scope,expected\)/);
});
