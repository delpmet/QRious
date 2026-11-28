/*!
 * QRious — QR renderer
 * Turns a QR matrix into a clean, self-contained SVG string.
 * Needs the `qrcode` factory from vendor/qrcode-generator.js (global in the browser, require() in Node).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../vendor/qrcode-generator.js'));
  else root.QriousQR = factory(root.qrcode);
})(typeof self !== 'undefined' ? self : this, function (qrcode) {
  'use strict';

  const SHAPES = ['square', 'rounded', 'dots'];
  const CORNERS = ['square', 'rounded', 'circle'];
  const DEFAULTS = {
    shape: 'rounded',   // square | rounded | dots
    corners: 'rounded', // square | rounded | circle  (the three position markers)
    fg: '#111111',
    bg: '#ffffff',
    logo: '',           // data:image/... URL; forces High error correction
    ecc: 'M',
    margin: 4,          // quiet zone, in modules
    size: 1024          // width in px written onto the <svg>
  };

  const f = (n) => +n.toFixed(3);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Encode text and return a plain boolean matrix. */
  function matrix(text, ecc) {
    const qr = qrcode(0, ecc || 'M');
    qr.addData(String(text), 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    const m = [];
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) row.push(qr.isDark(r, c));
      m.push(row);
    }
    return { n, m, version: (n - 17) / 4 };
  }

  /** Rectangle path with an individual radius per corner: [tl, tr, br, bl]. */
  function rrect(x, y, w, h, r) {
    const [tl, tr, br, bl] = r;
    return `M${f(x + tl)} ${f(y)}H${f(x + w - tr)}` +
      (tr ? `A${f(tr)} ${f(tr)} 0 0 1 ${f(x + w)} ${f(y + tr)}` : '') +
      `V${f(y + h - br)}` +
      (br ? `A${f(br)} ${f(br)} 0 0 1 ${f(x + w - br)} ${f(y + h)}` : '') +
      `H${f(x + bl)}` +
      (bl ? `A${f(bl)} ${f(bl)} 0 0 1 ${f(x)} ${f(y + h - bl)}` : '') +
      `V${f(y + tl)}` +
      (tl ? `A${f(tl)} ${f(tl)} 0 0 1 ${f(x + tl)} ${f(y)}` : '') + 'Z';
  }
  const circle = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;

  /** True if (r, c) belongs to one of the three position markers. */
  const inFinder = (r, c, n) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  function bodyPath(Q, shape, skip, o) {
    const { n, m } = Q;
    const on = (r, c) => r >= 0 && c >= 0 && r < n && c < n && m[r][c] && !inFinder(r, c, n) && !skip(r, c);
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!on(r, c)) continue;
        const x = c + o, y = r + o;
        if (shape === 'dots') {
          d += circle(x + 0.5, y + 0.5, 0.45);
        } else if (shape === 'rounded') {
          // Round only the outside corners, so connected runs read as smooth shapes.
          const t = on(r - 1, c), b = on(r + 1, c), l = on(r, c - 1), rt = on(r, c + 1), k = 0.5;
          d += rrect(x, y, 1, 1, [!t && !l ? k : 0, !t && !rt ? k : 0, !b && !rt ? k : 0, !b && !l ? k : 0]);
        } else {
          d += `M${x} ${y}h1v1h-1Z`;
        }
      }
    }
    return d;
  }

  function cornerPath(n, o, style) {
    let d = '';
    for (const [c0, r0] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      const x = c0 + o, y = r0 + o;
      if (style === 'circle') {
        d += circle(x + 3.5, y + 3.5, 3.5) + circle(x + 3.5, y + 3.5, 2.5) + circle(x + 3.5, y + 3.5, 1.5);
      } else {
        const R = style === 'rounded' ? [2.2, 1.3, 0.9] : [0, 0, 0];
        d += rrect(x, y, 7, 7, Array(4).fill(R[0])) + rrect(x + 1, y + 1, 5, 5, Array(4).fill(R[1])) + rrect(x + 2, y + 2, 3, 3, Array(4).fill(R[2]));
      }
    }
    return d;
  }

  /**
   * Render a QR code as SVG.
   * @returns {{svg: string, version: number, modules: number, ecc: string}}
   */
  function svg(text, options) {
    const o = Object.assign({}, DEFAULTS, options);
    if (!SHAPES.includes(o.shape)) o.shape = DEFAULTS.shape;
    if (!CORNERS.includes(o.corners)) o.corners = DEFAULTS.corners;
    const hasLogo = /^data:image\//.test(o.logo || '');
    const ecc = hasLogo ? 'H' : o.ecc;
    const Q = matrix(text, ecc);
    const n = Q.n, mg = Math.max(0, o.margin | 0), W = n + mg * 2;

    // Clear a square in the middle for the logo (High correction recovers the covered data).
    let box = null;
    if (hasLogo) {
      let s = Math.round(n * 0.22);
      if ((n - s) % 2) s += 1;
      box = { start: (n - s) / 2, s };
    }
    const skip = box
      ? (r, c) => r >= box.start - 1 && r < box.start + box.s + 1 && c >= box.start - 1 && c < box.start + box.s + 1
      : () => false;

    const fg = esc(o.fg), bg = esc(o.bg), px = Math.max(16, o.size | 0);
    let out = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${W}" width="${px}" height="${px}">`;
    out += `<rect width="${W}" height="${W}" fill="${bg}"/>`;
    out += `<path d="${bodyPath(Q, o.shape, skip, mg)}" fill="${fg}"${o.shape === 'square' ? ' shape-rendering="crispEdges"' : ''}/>`;
    out += `<path d="${cornerPath(n, mg, o.corners)}" fill="${fg}" fill-rule="evenodd"/>`;
    if (box) {
      const x = mg + box.start, s = box.s, logo = esc(o.logo);
      out += `<image x="${x}" y="${x}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet" href="${logo}" xlink:href="${logo}"/>`;
    }
    out += '</svg>';
    return { svg: out, version: Q.version, modules: n, ecc };
  }

  return { SHAPES, CORNERS, DEFAULTS, matrix, svg };
});
