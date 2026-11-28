const test = require('node:test');
const assert = require('node:assert/strict');
const QR = require('../js/render.js');

const URL_ = 'https://example.com/?utm_source=newsletter&utm_medium=qr&utm_campaign=launch';

test('matrix size matches QR version', () => {
  const q = QR.matrix(URL_, 'M');
  assert.equal(q.n, q.version * 4 + 17);
  assert.equal(q.m.length, q.n);
});

test('every shape and corner style renders one well-formed svg', () => {
  for (const shape of QR.SHAPES) {
    for (const corners of QR.CORNERS) {
      const { svg } = QR.svg(URL_, { shape, corners });
      assert.match(svg, /^<svg [^>]+viewBox="0 0 \d+ \d+"/);
      assert.equal((svg.match(/<svg/g) || []).length, 1);
      assert.ok(svg.endsWith('</svg>'));
      assert.doesNotMatch(svg, /NaN|undefined/, `${shape}/${corners}`);
    }
  }
});

test('unknown styles fall back to the defaults', () => {
  const a = QR.svg(URL_, { shape: 'nope', corners: 'nope' }).svg;
  const b = QR.svg(URL_, {}).svg;
  assert.equal(a, b);
});

test('a logo forces high error correction', () => {
  const r = QR.svg(URL_, { logo: 'data:image/png;base64,AAAA' });
  assert.equal(r.ecc, 'H');
  assert.match(r.svg, /<image /);
});

test('non-data logo URLs are ignored', () => {
  const r = QR.svg(URL_, { logo: 'https://example.net/x.png' });
  assert.equal(r.ecc, 'M');
  assert.doesNotMatch(r.svg, /<image /);
});

test('colors are escaped into attributes', () => {
  const { svg } = QR.svg(URL_, { fg: '"><script>', bg: '#fff' });
  assert.doesNotMatch(svg, /<script>/);
});
