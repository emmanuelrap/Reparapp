const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('service catalog connects its read retry to the shared focus guard', () => {
  const screen = fs.readFileSync(path.join(__dirname, 'ServiceCatalogScreen.tsx'), 'utf8');
  assert.match(screen, /<AttentionReadState headingId=\{headingId\} loading=\{resource\.loading&&!resource\.data\} retryPending=\{resource\.loading\} error=\{resource\.error\} onRetry=\{resource\.retry\}/);
});

test('store and supply catalogs connect their shared read retry to the focus guard', () => {
  const screen = fs.readFileSync(path.join(__dirname, 'SupplyCatalogScreen.tsx'), 'utf8');
  assert.match(screen, /<AttentionReadState headingId=\{headingId\} loading=\{resource\.loading&&!resource\.data\} retryPending=\{resource\.loading\} error=\{resource\.error\} onRetry=\{resource\.retry\}/);
});

test('business settings connects its read retry to the shared focus guard', () => {
  const screen = fs.readFileSync(path.join(__dirname, 'BusinessSettingsScreen.tsx'), 'utf8');
  assert.match(screen, /<AttentionReadState headingId=\{headingId\} loading=\{r\.loading\} error=\{r\.error\} onRetry=\{r\.retry\}/);
});

test('customer list connects its read retry and debounced search to the focus guard', () => {
  const screen = fs.readFileSync(path.join(__dirname, 'CustomersScreen.tsx'), 'utf8');
  assert.match(screen, /<AttentionReadState headingId=\{headingId\} error=\{r\.error\} loading=\{r\.loading\|\|search!==term\} onRetry=\{r\.retry\}/);
});

test('customer profile connects its read retry to the shared focus guard', () => {
  const screen = fs.readFileSync(path.join(__dirname, 'CustomersScreen.tsx'), 'utf8');
  assert.match(screen, /<AttentionReadState headingId=\{headingId\} error=\{r\.error\} loading=\{r\.loading\} onRetry=\{r\.retry\}/);
});

test('business locations connects its main read retry to the shared focus guard', () => {
  const screen = fs.readFileSync(path.join(__dirname, 'BusinessLocationsScreen.tsx'), 'utf8');
  assert.match(screen, /<AttentionReadState headingId=\{headingId\} loading=\{resource\.loading\} error=\{resource\.error\} onRetry=\{resource\.retry\}/);
});

test('team and subscription connect their main read retries to the shared focus guard', () => {
  const team = fs.readFileSync(path.join(__dirname, 'TeamScreen.tsx'), 'utf8');
  const subscription = fs.readFileSync(path.join(__dirname, 'SubscriptionScreen.tsx'), 'utf8');
  assert.match(team, /<AttentionReadState headingId=\{headingId\} loading=\{r\.loading\} error=\{r\.error\} onRetry=\{r\.retry\}/);
  assert.match(subscription, /<AttentionReadState headingId=\{headingId\} loading=\{resource\.loading\} error=\{resource\.error\} onRetry=\{resource\.retry\}/);
});
