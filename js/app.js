/*!
 * QRious — app wiring
 * One state object, one update() that derives everything from it.
 */
(function () {
  'use strict';
  const UTM = window.QriousUTM;
  const QR = window.QriousQR;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const SHAPES = [
    ['square', 'Square', '<rect x="2" y="2" width="7" height="7"/><rect x="9" y="2" width="7" height="7"/><rect x="2" y="9" width="7" height="7"/><rect x="16" y="16" width="7" height="7"/><rect x="16" y="9" width="7" height="7"/><rect x="9" y="16" width="7" height="7"/>'],
    ['rounded', 'Rounded', '<path d="M5.5 2H16v7H2V5.5A3.5 3.5 0 0 1 5.5 2zM2 9h7v3.5A3.5 3.5 0 0 1 5.5 16 3.5 3.5 0 0 1 2 12.5z"/><path d="M16 9h3.5A3.5 3.5 0 0 1 23 12.5v7a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 9 19.5 3.5 3.5 0 0 1 12.5 16H16z"/>'],
    ['dots', 'Dots', '<circle cx="5.5" cy="5.5" r="3.1"/><circle cx="12.5" cy="5.5" r="3.1"/><circle cx="5.5" cy="12.5" r="3.1"/><circle cx="19.5" cy="12.5" r="3.1"/><circle cx="19.5" cy="19.5" r="3.1"/><circle cx="12.5" cy="19.5" r="3.1"/>']
  ];
  const CORNERS = [
    ['square', 'Square', '<path fill-rule="evenodd" d="M2 2h21v21H2zM5 5v15h15V5z"/><rect x="8" y="8" width="9" height="9"/>'],
    ['rounded', 'Rounded', '<path fill-rule="evenodd" d="M8.5 2h8A6.5 6.5 0 0 1 23 8.5v8a6.5 6.5 0 0 1-6.5 6.5h-8A6.5 6.5 0 0 1 2 16.5v-8A6.5 6.5 0 0 1 8.5 2zm0 3A3.5 3.5 0 0 0 5 8.5v8A3.5 3.5 0 0 0 8.5 20h8a3.5 3.5 0 0 0 3.5-3.5v-8A3.5 3.5 0 0 0 16.5 5z"/><rect x="8" y="8" width="9" height="9" rx="2.5"/>'],
    ['circle', 'Circle', '<path fill-rule="evenodd" d="M12.5 2a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21zm0 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z"/><circle cx="12.5" cy="12.5" r="4.5"/>']
  ];
  const COLORS = { fg: '#111111', bg: '#ffffff' };

  const STORE = 'qrious.prefs.v1'; // style and export size only; links and tags are never stored
  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };

  // ---------- State ----------
  const S = {
    url: '',
    utm: { utm_source: '', utm_medium: '', utm_campaign: '', utm_content: '' },
    style: { shape: 'rounded', corners: 'rounded', fg: COLORS.fg, bg: COLORS.bg, logo: '' },
    exportSize: 1024
  };
  const saved = store.get(STORE);
  if (saved) {
    for (const k of ['shape', 'corners', 'fg', 'bg']) if (saved.style && typeof saved.style[k] === 'string') S.style[k] = saved.style[k];
    if ([512, 1024, 2048].includes(saved.exportSize)) S.exportSize = saved.exportSize;
  }
  let current = null; // { url, version, modules, ecc }

  // ---------- Helpers ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }
  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  /** WCAG relative luminance and contrast ratio. */
  function lum(hex) {
    const m = /^#?([\da-f]{6})$/i.exec(hex || '');
    if (!m) return 1;
    const n = parseInt(m[1], 16);
    return [n >> 16, (n >> 8) & 255, n & 255]
      .map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  }
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const renderOpts = (size) => Object.assign({}, S.style, { size });
  const svgFor = (px) => QR.svg(current.url, renderOpts(px)).svg;

  // ---------- Pickers ----------
  function buildSeg(key, items) {
    const host = $(`.seg[data-k="${key}"]`);
    for (const [v, label, icon] of items) {
      const b = el('button', { type: 'button', role: 'radio', 'data-v': v });
      b.innerHTML = `<svg viewBox="0 0 25 25" aria-hidden="true">${icon}</svg>`;
      b.append(document.createTextNode(label));
      host.appendChild(b);
    }
    host.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) { S.style[key] = b.dataset.v; update(); }
    });
    host.addEventListener('keydown', (e) => {
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!dir) return;
      const btns = $$('button', host);
      const i = btns.findIndex((b) => b.dataset.v === S.style[key]);
      const next = btns[(i + dir + btns.length) % btns.length];
      S.style[key] = next.dataset.v;
      update();
      next.focus();
      e.preventDefault();
    });
  }

  // ---------- Inputs ----------
  function syncInputs() {
    $('#url').value = S.url;
    for (const i of $$('[data-utm]')) i.value = S.utm[i.dataset.utm] || '';
    for (const i of $$('[data-s]')) i.value = S.style[i.dataset.s];
    $('#export-size').value = String(S.exportSize);
  }

  function bindInputs() {
    const url = $('#url');
    url.addEventListener('input', () => { S.url = url.value; update(); });
    url.addEventListener('change', () => {
      // A pasted, already-tagged link: move its UTMs into the fields.
      const x = UTM.extract(url.value);
      const note = $('#url-note');
      if (x && x.found) {
        for (const k of Object.keys(S.utm)) S.utm[k] = x.utm[k] || '';
        S.url = x.base;
        syncInputs();
        note.textContent = 'This link already had UTM tags. They have been moved into the fields below.';
        note.hidden = false;
        update();
      } else note.hidden = true;
    });
    for (const i of $$('[data-utm]')) i.addEventListener('input', () => { S.utm[i.dataset.utm] = i.value; update(); });
    for (const i of $$('[data-s]')) i.addEventListener('input', () => { S.style[i.dataset.s] = i.value; update(); });
    $('#reset-colors').addEventListener('click', () => { Object.assign(S.style, COLORS); syncInputs(); update(); });
    $('#export-size').addEventListener('change', (e) => { S.exportSize = +e.target.value; persist(); });

    $('#logo').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) { toast('Use a PNG, JPG, SVG or WebP file.'); return; }
      if (file.size > 3 * 1024 * 1024) { toast('That file is over 3 MB. Try a smaller one.'); return; }
      const r = new FileReader();
      r.onload = () => { S.style.logo = String(r.result); update(); };
      r.readAsDataURL(file);
    });
    $('#logo-clear').addEventListener('click', () => { S.style.logo = ''; update(); });
  }

  // ---------- Render ----------
  const persist = debounce(() => {
    store.set(STORE, { style: { shape: S.style.shape, corners: S.style.corners, fg: S.style.fg, bg: S.style.bg }, exportSize: S.exportSize });
  }, 300);

  function paintFinalUrl(url) {
    const out = $('#final-url');
    out.textContent = '';
    if (!url) { out.textContent = '–'; return; }
    const q = url.indexOf('?');
    if (q < 0) { out.textContent = url; return; }
    out.append(document.createTextNode(url.slice(0, q)));
    const rest = url.slice(q + 1);
    const h = rest.indexOf('#');
    const query = h < 0 ? rest : rest.slice(0, h);
    query.split('&').forEach((pair, i) => {
      out.append(document.createTextNode(i ? '&' : '?'));
      const eq = pair.indexOf('=');
      const key = eq < 0 ? pair : pair.slice(0, eq);
      out.append(/^utm_/.test(key) ? el('span', { class: 'k' }, key) : document.createTextNode(key));
      if (eq >= 0) out.append(document.createTextNode(pair.slice(eq)));
    });
    if (h >= 0) out.append(document.createTextNode(rest.slice(h)));
  }

  function colorIssues() {
    const { fg, bg } = S.style;
    if (lum(fg) > lum(bg)) return [{ level: 'warn', msg: 'The code is lighter than its background. Many phone cameras can’t read inverted codes.' }];
    const c = contrast(fg, bg);
    if (c < 4) return [{ level: 'warn', msg: `Low contrast (${c.toFixed(1)}:1). Aim for at least 4:1 between the code and background.` }];
    return [];
  }

  function update() {
    const res = UTM.build(S.url, S.utm, { lowercase: true, separator: '-' });

    for (const host of $$('.seg')) {
      for (const b of $$('button', host)) {
        const on = b.dataset.v === S.style[host.dataset.k];
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      }
    }
    $('#logo-clear').hidden = !S.style.logo;

    const issues = !S.url.trim() ? [] : res.issues.filter((i) => i.level !== 'info' || i.field === 'url').concat(res.ok ? colorIssues() : []);
    const ul = $('#issues');
    ul.textContent = '';
    for (const it of issues) ul.appendChild(el('li', { class: it.level }, it.msg));

    paintFinalUrl(res.ok ? res.url : '');
    $$('[data-export], #copy-png, #copy-url').forEach((b) => { b.disabled = !res.ok; });
    const plate = $('#plate');

    if (!res.ok) {
      current = null;
      plate.innerHTML = '<div class="empty">Enter a destination URL to generate a code.</div>';
      setStatus('idle', 'Waiting for a link.');
      persist();
      return;
    }
    let out;
    try { out = QR.svg(res.url, renderOpts(1024)); } catch (e) {
      current = null;
      plate.innerHTML = '<div class="empty">This link is too long to fit in a QR code.</div>';
      setStatus('fail', '<b>Too long.</b> Shorten the link and try again.');
      persist();
      return;
    }
    current = { url: res.url, version: out.version, modules: out.modules, ecc: out.ecc };
    plate.innerHTML = out.svg;
    persist();
    scheduleScan();
  }

  // ---------- Scan check ----------
  function rasterize(px, fill) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svgFor(px)], { type: 'image/svg+xml' }));
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = px;
        const x = c.getContext('2d');
        if (fill) { x.fillStyle = fill; x.fillRect(0, 0, px, px); }
        x.drawImage(img, 0, 0, px, px);
        URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('render failed')); };
      img.src = url;
    });
  }

  let reader = null;
  function getReader() {
    if (reader) return reader;
    reader = (async () => {
      if (window.ZXingWASM && window.ZXING_READER_WASM_B64) {
        try {
          const bin = Uint8Array.from(atob(window.ZXING_READER_WASM_B64), (c) => c.charCodeAt(0));
          await window.ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: bin }, fireImmediately: true });
          return async (img) => {
            const r = await window.ZXingWASM.readBarcodes(img, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1 });
            const hit = r.find((x) => x.isValid);
            return hit ? hit.text : null;
          };
        } catch (e) { /* fall through */ }
      }
      if ('BarcodeDetector' in window) {
        try {
          const d = new window.BarcodeDetector({ formats: ['qr_code'] });
          return async (img) => { const r = await d.detect(img); return r[0] ? r[0].rawValue : null; };
        } catch (e) { /* fall through */ }
      }
      return null;
    })();
    return reader;
  }

  function setStatus(state, html) {
    $('#status').dataset.state = state;
    $('#status-text').innerHTML = html; // only ever called with fixed strings and numbers
  }

  let seq = 0;
  const scheduleScan = debounce(runScan, 300);
  async function runScan() {
    if (!current) return;
    const mine = ++seq;
    const { url: want, version, modules, ecc } = current;
    const meta = `Version ${version} · ${modules}×${modules} · error correction ${ecc}`;
    setStatus('checking', 'Checking that it scans…');
    try {
      const read = await getReader();
      if (mine !== seq) return;
      if (!read) { setStatus('idle', `Scan check isn’t available in this browser, so test with a phone camera. ${meta}`); return; }
      const canvas = await rasterize(560, '#ffffff');
      const text = await read(canvas.getContext('2d').getImageData(0, 0, 560, 560));
      if (mine !== seq) return;
      if (text === want) setStatus('pass', `<b>Verified.</b> A test scan returned this exact link. ${meta}`);
      else setStatus('fail', '<b>Doesn’t scan reliably.</b> Raise the contrast, switch to Square, or remove the logo.');
    } catch (e) {
      if (mine === seq) setStatus('idle', 'The scan check couldn’t run. Test with a phone camera before printing.');
    }
  }

  // ---------- Export ----------
  const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  if (inFrame) $('#frame-hint').hidden = false;

  function fileName(ext) {
    let host = '';
    try { host = new URL(current.url).hostname.replace(/^www\./, ''); } catch (e) { /* ignore */ }
    const base = [slug(S.utm.utm_campaign) || slug(host) || 'qr-code', slug(S.utm.utm_content)].filter(Boolean).join('-');
    return `${base}-${S.exportSize}.${ext}`;
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const pngBlob = () => rasterize(S.exportSize, S.style.bg).then((c) => new Promise((r) => c.toBlob(r, 'image/png')));

  function bindExport() {
    $$('[data-export]').forEach((b) => b.addEventListener('click', async () => {
      if (!current) return;
      try {
        if (b.dataset.export === 'svg') download(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + svgFor(S.exportSize)], { type: 'image/svg+xml' }), fileName('svg'));
        else download(await pngBlob(), fileName('png'));
      } catch (e) { toast('Export failed. Try a smaller size.'); }
    }));
    $('#copy-png').addEventListener('click', async () => {
      if (!current) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]);
        toast('Image copied.');
      } catch (e) { toast('This browser won’t copy images. Use Download PNG.'); }
    });
    $('#copy-url').addEventListener('click', async () => {
      if (!current) return;
      try { await navigator.clipboard.writeText(current.url); toast('Link copied.'); }
      catch (e) { toast('Clipboard is blocked here. Select the link and copy it.'); }
    });
  }

  // ---------- Boot ----------
  function boot() {
    buildSeg('shape', SHAPES);
    buildSeg('corners', CORNERS);
    syncInputs();
    bindInputs();
    bindExport();
    update();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
