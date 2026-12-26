import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_WPM,
  MAX_WPM,
  MIN_WPM,
  clampWpm,
  tokenizeScript,
  wordDurationMs,
} from '../public/core.js';
import { createPrompterServer } from '../server.js';

test('tokenizeScript handles normal text, whitespace, and Windows newlines', () => {
  const tokens = tokenizeScript('  Hello   world,\r\nthis is  great.\r\n\r\nSecond paragraph!  ');
  assert.deepEqual(
    tokens.map((t) => ({ index: t.index, text: t.text, br: t.paragraphBreakAfter })),
    [
      { index: 0, text: 'Hello', br: false },
      { index: 1, text: 'world,', br: false },
      { index: 2, text: 'this', br: false },
      { index: 3, text: 'is', br: false },
      { index: 4, text: 'great.', br: true },
      { index: 5, text: 'Second', br: false },
      { index: 6, text: 'paragraph!', br: false },
    ]
  );
});

test('tokenizeScript returns empty array for blank or invalid input', () => {
  assert.deepEqual(tokenizeScript(''), []);
  assert.deepEqual(tokenizeScript('   \n\n  \t '), []);
  assert.deepEqual(tokenizeScript(null), []);
});

test('clampWpm enforces bounds and fallback default', () => {
  assert.equal(clampWpm(10), MIN_WPM);
  assert.equal(clampWpm(999), MAX_WPM);
  assert.equal(clampWpm(180), 180);
  assert.equal(clampWpm('not-a-number'), DEFAULT_WPM);
});

test('wordDurationMs applies subtle pauses for punctuation and paragraph breaks', () => {
  const base = wordDurationMs('hello', 150, false);
  const comma = wordDurationMs('hello,', 150, false);
  const period = wordDurationMs('hello.', 150, false);
  const para = wordDurationMs('hello.', 150, true);

  assert.equal(base, 400);
  assert.ok(comma > base, 'comma should pause slightly longer than plain word');
  assert.ok(period > comma, 'period should pause longer than comma');
  assert.ok(para > period, 'paragraph break should add extra pause');
});

test('HTTP server serves index.html with editor input', async () => {
  const server = createPrompterServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /id="prompter"/);
    assert.match(html, /id="script-input"/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
