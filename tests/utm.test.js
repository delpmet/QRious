const test = require('node:test');
const assert = require('node:assert/strict');
const UTM = require('../js/utm.js');

const P = { utm_source: 'newsletter', utm_medium: 'qr', utm_campaign: 'spring launch' };

test('adds https:// to a bare domain', () => {
  const r = UTM.build('example.com/pricing', P, { lowercase: true, separator: '-' });
  assert.equal(r.ok, true);
  assert.equal(r.url, 'https://example.com/pricing?utm_source=newsletter&utm_medium=qr&utm_campaign=spring-launch');
});

test('keeps existing query params and the hash', () => {
  const r = UTM.build('https://example.com/a?ref=nav#form', P, { lowercase: true, separator: '-' });
  assert.equal(r.url, 'https://example.com/a?ref=nav&utm_source=newsletter&utm_medium=qr&utm_campaign=spring-launch#form');
});

test('overwrites UTMs already on the destination and says so', () => {
  const r = UTM.build('https://example.com/?utm_source=old&utm_medium=old', P, { lowercase: true, separator: '-' });
  assert.match(r.url, /utm_source=newsletter/);
  assert.doesNotMatch(r.url, /old/);
  assert.ok(r.issues.some((i) => i.level === 'info' && /Replaced existing/.test(i.msg)));
});

test('writes params in canonical order regardless of input order', () => {
  const r = UTM.build('example.com', { utm_content: 'a', utm_campaign: 'c', utm_source: 's', utm_medium: 'm' }, {});
  assert.equal(r.url, 'https://example.com/?utm_source=s&utm_medium=m&utm_campaign=c&utm_content=a');
});

test('normalizes case and whitespace', () => {
  assert.equal(UTM.normalizeValue('  Black   Friday Sale ', { lowercase: true, separator: '_' }), 'black_friday_sale');
  assert.equal(UTM.normalizeValue('Black Friday', { lowercase: false, separator: 'keep' }), 'Black Friday');
});

test('warns on capitals when lowercasing is off', () => {
  const r = UTM.build('example.com', { ...P, utm_source: 'LinkedIn' }, { lowercase: false, separator: '-' });
  assert.ok(r.issues.some((i) => i.field === 'utm_source' && /capitals/.test(i.msg)));
});

test('flags missing required params', () => {
  const r = UTM.build('example.com', { utm_source: 'x' }, {});
  const fields = r.issues.filter((i) => /without it/.test(i.msg)).map((i) => i.field);
  assert.deepEqual(fields, ['utm_medium', 'utm_campaign']);
});

test('rejects things that are not web URLs', () => {
  for (const bad of ['', 'javascript:alert(1)', 'mailto:a@b.co', 'not a url', 'ftp://example.com', 'https://user:pw@example.com']) {
    assert.equal(UTM.build(bad, P, {}).ok, false, bad);
  }
});

test('accepts localhost with a port', () => {
  assert.equal(UTM.build('localhost:3000/page', P, {}).url.startsWith('https://localhost:3000/page?'), true);
});

test('extracts UTMs from a pasted tagged URL', () => {
  const r = UTM.extract('https://example.com/x?a=1&utm_source=fb&utm_campaign=q4');
  assert.equal(r.found, true);
  assert.equal(r.base, 'https://example.com/x?a=1');
  assert.deepEqual(r.utm, { utm_source: 'fb', utm_campaign: 'q4' });
});
