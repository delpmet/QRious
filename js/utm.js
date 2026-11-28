/*!
 * QRious — UTM engine
 * Pure functions: no DOM. Works in the browser (window.QriousUTM) and in Node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QriousUTM = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Canonical order the parameters are written in. */
  const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_term', 'utm_content'];
  const REQUIRED = ['utm_source', 'utm_medium', 'utm_campaign'];

  /**
   * Clean a single UTM value.
   * @param {string} value
   * @param {{lowercase?: boolean, separator?: '-'|'_'|'keep'}} opts
   */
  function normalizeValue(value, opts) {
    const o = Object.assign({ lowercase: true, separator: '-' }, opts);
    let v = String(value == null ? '' : value).trim();
    if (o.separator !== 'keep') v = v.replace(/\s+/g, o.separator);
    if (o.lowercase) v = v.toLowerCase();
    return v;
  }

  /** Add https:// when the user typed a bare domain. Returns null when it can't be a web URL. */
  function coerceUrl(input) {
    const raw = String(input == null ? '' : input).trim();
    if (!raw) return null;
    // A non-web scheme such as mailto: or javascript: (but not host:port like localhost:3000).
    if (/^[a-z][a-z0-9+.-]*:(?!\/\/|\d)/i.test(raw)) return null;
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw.replace(/^\/+/, '');
    let u;
    try { u = new URL(withScheme); } catch (e) { return null; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    if (!u.hostname || (!u.hostname.includes('.') && u.hostname !== 'localhost')) return null;
    return u;
  }

  /**
   * Pull utm_* params out of a pasted URL.
   * @returns {{base: string, utm: Object<string,string>, found: boolean} | null}
   */
  function extract(input) {
    const u = coerceUrl(input);
    if (!u) return null;
    const utm = {};
    let found = false;
    for (const k of KEYS) {
      if (u.searchParams.has(k)) {
        utm[k] = u.searchParams.get(k);
        u.searchParams.delete(k);
        found = true;
      }
    }
    return { base: u.toString(), utm, found };
  }

  /**
   * Build the tagged URL and a list of lint findings.
   * @param {string} base  destination URL (scheme optional)
   * @param {Object<string,string>} params  utm_* values
   * @param {{lowercase?: boolean, separator?: '-'|'_'|'keep'}} opts
   * @returns {{ok: boolean, url: string, issues: Array<{level:'error'|'warn'|'info', field?: string, msg: string}>}}
   */
  function build(base, params, opts) {
    const issues = [];
    const u = coerceUrl(base);
    if (!u) {
      const empty = !String(base || '').trim();
      return {
        ok: false,
        url: '',
        issues: [{ level: 'error', field: 'url', msg: empty ? 'Enter a destination URL to get started.' : "That doesn't look like a web address." }]
      };
    }

    const overwritten = KEYS.filter((k) => u.searchParams.has(k) && params && params[k]);
    for (const k of KEYS) u.searchParams.delete(k);

    const raw = params || {};
    for (const k of KEYS) {
      const original = raw[k] == null ? '' : String(raw[k]);
      if (!original.trim()) continue;
      const clean = normalizeValue(original, opts);
      if (opts && opts.separator === 'keep' && /\s/.test(clean)) {
        issues.push({ level: 'warn', field: k, msg: `${k} has spaces — they'll show up as "+" or "%20" in reports.` });
      }
      if (!(opts && opts.lowercase) && /[A-Z]/.test(clean)) {
        issues.push({ level: 'warn', field: k, msg: `${k} has capitals. Analytics tools treat "Email" and "email" as different values.` });
      }
      if (/[^\w\-.~+ %]/.test(clean)) {
        issues.push({ level: 'info', field: k, msg: `${k} has special characters — they'll be percent-encoded.` });
      }
      u.searchParams.set(k, clean);
    }

    for (const k of REQUIRED) {
      if (!u.searchParams.get(k)) {
        issues.push({ level: 'warn', field: k, msg: `Add ${k} — without it this scan can't be fully attributed.` });
      }
    }
    if (overwritten.length) {
      issues.push({ level: 'info', field: 'url', msg: `Replaced existing ${overwritten.join(', ')} on the destination URL.` });
    }
    if (u.protocol === 'http:') {
      issues.push({ level: 'warn', field: 'url', msg: 'This link is http, not https. Some phones warn before opening it.' });
    }

    const url = u.toString();
    if (url.length > 300) {
      issues.push({ level: 'warn', field: 'url', msg: `The URL is ${url.length} characters long, so the code gets dense. Use a link shortener for small print.` });
    }
    return { ok: true, url, issues };
  }

  return { KEYS, REQUIRED, normalizeValue, coerceUrl, extract, build };
});
