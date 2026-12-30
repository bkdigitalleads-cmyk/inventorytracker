// Checks on how a few screens are wired (read as text, since they need React Native to run).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('intro: the wait for the App Store answer about a free trial has a time limit', () => {
  const s = read('src/screens/Intro.tsx');
  assert.match(s, /const TRIAL_WAIT_MS = 5000;/);
  assert.match(s, /return withTimeout\(offerPromise, TRIAL_WAIT_MS, null\);/);
});

test('count screen: the box being typed in comes up above the keyboard', () => {
  assert.match(read('src/screens/CountMode.tsx'), /\n\s+automaticallyAdjustKeyboardInsets\n/);
});

test('settings: a business name still being typed is kept before the share sheet opens', () => {
  const s = read('src/screens/Settings.tsx');
  assert.match(s, /onPress=\{\(\) => \{\s*(\/\/[^\n]*\n\s*)?keepName\(\);\s*onExport\(\);\s*\}\}/);
});

test('edit item: after Delete the app goes back past the item page, not to "This item was deleted."', () => {
  const edit = read('src/screens/EditItem.tsx');
  assert.match(edit, /await data\.deleteItem\(existing\.id\);\s*say\('Item deleted\.'\);\s*(\/\/[^\n]*\n\s*)?onDeleted\(existing\.id\);/);
  assert.match(read('App.tsx'), /onDeleted=\{\(id\) => setStack\(\(s\) => withoutItem\(s, id\)\)\}/);
});
