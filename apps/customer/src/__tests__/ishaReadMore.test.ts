import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortReply } from '../components/chat/message/readMore';

const para = (n: number, word = 'Goa') =>
  Array.from({ length: n }, (_, i) => `${word} sentence ${i}.`).join(' ');

test('shortReply: leaves a short reply whole', () => {
  assert.equal(shortReply('Goa is lovely in December.'), null);
});

test('shortReply: keeps the opening paragraphs of a long reply', () => {
  const text = [para(12, 'Intro'), para(12, 'Beaches'), para(12, 'Food'), para(12, 'Forts')].join(
    '\n\n'
  );
  const short = shortReply(text)!;
  assert.ok(short.startsWith('Intro'));
  assert.ok(!short.includes('Forts'));
  assert.ok(short.length <= 650);
});

test('shortReply: shows one huge paragraph whole rather than cutting a sentence', () => {
  assert.equal(shortReply(para(80)), null);
});

test("shortReply: doesn't end on a heading or a lead-in colon", () => {
  const text = [para(14, 'Intro'), '## Top picks', para(40, 'More'), para(40, 'Rest')].join('\n\n');
  const short = shortReply(text)!;
  assert.ok(!short.includes('#'));
  const lead = shortReply(
    [`${para(14, 'Intro')} Here are the picks:`, para(40, 'More'), para(40, 'Rest')].join('\n\n')
  )!;
  assert.ok(!lead.endsWith(':'));
});

test("shortReply: doesn't bother when little would be hidden", () => {
  assert.equal(shortReply([para(20, 'Intro'), 'Enjoy!'].join('\n\n')), null);
});
