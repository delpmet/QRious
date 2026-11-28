<p align="center">
  <a href="https://delpmet.github.io/QRious/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
      <img src="docs/logo-light.png" alt="QRious" width="300">
    </picture>
  </a>
</p>

<p align="center"><strong>Curious where your scans come from?</strong><br>UTM-tagged QR codes, verified before they print.</p>

<p align="center">
  <a href="https://delpmet.github.io/QRious/"><img alt="Open the app" src="https://img.shields.io/badge/open%20the%20app-ff4f00?style=for-the-badge&logoColor=white"></a>
</p>

<p align="center">
  <a href="https://github.com/delpmet/QRious/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/delpmet/QRious/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-0f1012"></a>
  <img alt="No dependencies or build step" src="https://img.shields.io/badge/build%20step-none-0f1012">
  <img alt="Runs in the browser" src="https://img.shields.io/badge/runs-100%25%20in%20browser-0f1012">
</p>

QRious adds UTM parameters to a link, turns it into a QR code, confirms that the code scans back to that exact link, and exports it as PNG or SVG. There's no server and no account, and nothing you enter is sent anywhere.

![QRious: campaign tags on the left, the verified QR code and export on the right](docs/screenshot.png)

## Why

A QR code without UTM parameters shows up as "direct" traffic in analytics, so nobody can tell which printed piece did the work. Most QR generators treat tagging as an afterthought, and most UTM builders don't make codes. QRious does both, and it won't hand you a code it couldn't read.

## What it does

- **Campaign tags:** source, medium, campaign and content. Values are lowercased and spaces become hyphens, so `Email` and `email` don't split into two rows in your reports.
- **Keeps the URL intact:** existing query parameters and `#anchors` stay where they are. If you paste a link that's already tagged, its UTMs move into the fields.
- **Warnings:** missing required tags, `http` links, URLs long enough to make a dense code, low contrast and inverted colors.
- **Style:** three patterns (square, rounded, dots), three corner styles, a code color and a background color, and an optional center logo. Adding a logo switches to High error correction automatically.
- **Scan verification:** every change is rendered and decoded in the browser with [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) compiled to WebAssembly. The code is only marked verified when the decoded text matches the tagged link exactly.
- **Export:** PNG at 512, 1024 or 2048 px, plus a vector SVG for print, or copy the image to the clipboard.

## How it's built

```
index.html          markup
css/styles.css      layout and theme (light and dark), self-hosted Geist fonts
js/utm.js           UTM engine: pure functions, no DOM; also runs in Node
js/render.js        QR matrix → SVG string; also runs in Node
js/app.js           state, preview, scan verification and export
vendor/             qrcode-generator (encoding) and zxing-wasm (decoding)
tests/              node:test suites for the UTM engine and the renderer
scripts/            build-single.mjs bundles everything into one HTML file
```

- **No framework and no build step.** It's plain HTML, CSS and JavaScript that open straight from the file system.
- **One source of truth.** A single state object feeds one `update()` that derives the URL, warnings, preview and scan check.
- **SVG first.** [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) supplies the module matrix, and the renderer draws every shape as SVG paths. PNG exports are rasterized from that SVG. The rounded pattern only rounds a module's outside corners, so connected runs read as clean shapes.
- **Works offline.** The ZXing WebAssembly binary is embedded, so verification also works from `file://`.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

Tests (Node 18+):

```bash
npm test
```

Single self-contained HTML file (fonts, scripts and wasm inlined):

```bash
npm run build   # → dist/qrious.html
```

## Deploy

The live app is served by GitHub Pages from the root of `main`. Any static host works the same way: upload the folder.

## Built with AI

QRious was built with Claude (Anthropic) as an AI pair-builder: the product decisions came from a person, the implementation and the scan-verification test harness from the AI. Before release, every pattern and corner combination, with and without a logo, was rendered and decoded in headless Chrome.

## License

MIT; see [LICENSE](LICENSE). Bundled third-party code and fonts keep their own licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

QR Code is a registered trademark of DENSO WAVE INCORPORATED.
