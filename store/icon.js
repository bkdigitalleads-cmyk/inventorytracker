// Icon concepts for Inventory, drawn as SVG and rendered with Playwright
// (Chromium). `node store/icon.js options` writes docs/design/icon-options.png:
// each concept large, and at 60 px on a light and a dark wallpaper.
// `node store/icon.js` writes the shipped icon files from CHOSEN, which is
// 'shelf' (Brian's pick, Dec 9, 2026); change it only when Brian picks again.
// With CHOSEN null a plain stand-in tile would ship (ink with one orange shelf line).
// No letters, no digits, no brand marks.
const path = require('path');
const { chromium } = require('playwright');

/** Brian's pick (Dec 9, 2026): 1. Shelf. 'shelf', 'crate' or 'tag'; null writes the stand-in tile. */
const CHOSEN = 'shelf';

const ROOT = path.join(__dirname, '..');
const ORANGE = '#C2410C';
const BRIGHT = '#FF7A3D';
const INK = '#0E0F10';
const PAPER = '#F4F4F1';
const CREAM = '#FFF1E6';

/** A flat box with a tape line, standing on y = base. */
function box(x, base, w, h, fill, tape) {
  return `<rect x="${x}" y="${base - h}" width="${w}" height="${h}" rx="10" fill="${fill}"/>` + `<rect x="${x + w / 2 - 9}" y="${base - h}" width="18" height="${Math.min(70, h * 0.45)}" fill="${tape}"/>`;
}

const CONCEPTS = {
  // 1. Shelf: a stockroom shelf in label orange, two rows of boxes, one row running low.
  shelf: () => {
    let s = `<rect width="1024" height="1024" fill="${ORANGE}"/>`;
    s += `<rect x="178" y="176" width="40" height="690" rx="12" fill="${CREAM}"/><rect x="806" y="176" width="40" height="690" rx="12" fill="${CREAM}"/>`;
    s += `<rect x="178" y="470" width="668" height="40" rx="12" fill="${CREAM}"/><rect x="178" y="770" width="668" height="40" rx="12" fill="${CREAM}"/>`;
    s += box(250, 470, 160, 200, CREAM, ORANGE) + box(428, 470, 160, 240, CREAM, ORANGE) + box(606, 470, 170, 170, CREAM, ORANGE);
    s += box(250, 770, 170, 150, CREAM, ORANGE);
    return s;
  },
  // 2. Crate: one carton in orange on ink, with a plus key at its corner.
  crate: () => {
    let s = `<rect width="1024" height="1024" fill="${INK}"/>`;
    // Top, left side, right side of a carton seen from above.
    s += `<path d="M512 210 L808 352 L512 494 L216 352 Z" fill="${BRIGHT}"/>`;
    s += `<path d="M216 352 L512 494 L512 846 L216 704 Z" fill="${ORANGE}"/>`;
    s += `<path d="M808 352 L512 494 L512 846 L808 704 Z" fill="#E2561A"/>`;
    s += `<path d="M364 281 L660 423" stroke="${CREAM}" stroke-width="34" stroke-linecap="round"/>`;
    s += `<path d="M216 352 L512 494 L808 352" fill="none" stroke="${INK}" stroke-width="10" stroke-linejoin="round" opacity=".35"/>`;
    s += `<circle cx="780" cy="770" r="122" fill="${PAPER}"/><path d="M780 708 V832 M718 770 H842" stroke="${INK}" stroke-width="40" stroke-linecap="round"/>`;
    return s;
  },
  // 3. Tag: a shelf label with a barcode and an orange top, on paper.
  tag: () => {
    let s = `<rect width="1024" height="1024" fill="${PAPER}"/>`;
    s += `<g transform="rotate(-8 512 512)">`;
    s += `<rect x="190" y="250" width="644" height="524" rx="48" fill="#FFFFFF" stroke="${INK}" stroke-width="22"/>`;
    s += `<path d="M201 330 a48 48 0 0 1 48 -69 h526 a48 48 0 0 1 48 69 v40 h-622 z" fill="${ORANGE}"/>`;
    s += `<circle cx="300" cy="320" r="26" fill="${PAPER}" stroke="${INK}" stroke-width="10"/>`;
    const bars = [16, 8, 24, 8, 12, 30, 8, 16, 8, 24, 12, 8, 30, 8, 16, 12, 24, 8, 16];
    let x = 262;
    bars.forEach((w, i) => {
      if (i % 2 === 0) s += `<rect x="${x}" y="440" width="${w}" height="250" fill="${INK}"/>`;
      x += w + 10;
    });
    s += `</g>`;
    return s;
  },
};

const STAND_IN = () => `<rect width="1024" height="1024" fill="${INK}"/><rect x="232" y="560" width="560" height="56" rx="20" fill="${ORANGE}"/>`;

const svg = (inner, size = 1024, round = 0) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs><clipPath id="c"><rect width="1024" height="1024" rx="${round}"/></clipPath></defs><g clip-path="url(#c)">${inner}</g></svg>`;

async function shoot(page, html, w, h, out, transparent = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:${transparent ? 'transparent' : '#FFFFFF'}">${html}</body></html>`);
  await page.screenshot({ path: out, omitBackground: transparent });
}

async function options(page) {
  const names = Object.keys(CONCEPTS);
  const title = { shelf: '1. Shelf', crate: '2. Crate', tag: '3. Tag' };
  const cell = (n) => `
    <div style="width:420px;display:flex;flex-direction:column;align-items:center;gap:18px;font:600 22px -apple-system,Helvetica,Arial">
      ${svg(CONCEPTS[n](), 360, 230)}
      <div>${title[n]}</div>
      <div style="display:flex;gap:16px">
        <div style="background:#DDE3E8;padding:22px;border-radius:18px">${svg(CONCEPTS[n](), 60, 230)}</div>
        <div style="background:#1C1F24;padding:22px;border-radius:18px">${svg(CONCEPTS[n](), 60, 230)}</div>
      </div>
    </div>`;
  const html = `<div style="display:flex;gap:20px;padding:40px;background:#F6F7F5;width:1340px">${names.map(cell).join('')}</div>`;
  await shoot(page, html, 1420, 640, path.join(ROOT, 'docs/design/icon-options.png'));
}

async function shipped(page) {
  const inner = CHOSEN ? CONCEPTS[CHOSEN]() : STAND_IN();
  await shoot(page, svg(inner, 1024, 0), 1024, 1024, path.join(ROOT, 'assets/icon.png'));
  await shoot(page, svg(inner, 1024, 0), 1024, 1024, path.join(ROOT, 'assets/android-icon-foreground.png'));
  await shoot(page, `<div style="width:512px;height:512px;background:${PAPER};display:flex;align-items:center;justify-content:center">${svg(inner, 320, 72)}</div>`, 512, 512, path.join(ROOT, 'assets/splash-icon.png'));
  await shoot(page, `<div style="width:512px;height:512px;background:#0C0D0E;display:flex;align-items:center;justify-content:center">${svg(inner, 320, 72)}</div>`, 512, 512, path.join(ROOT, 'assets/splash-icon-dark.png'));
  await shoot(page, svg(inner, 48, 0), 48, 48, path.join(ROOT, 'assets/favicon.png'));
  await shoot(page, svg(inner, 180, 0), 180, 180, path.join(ROOT, 'docs/apple-touch-icon.png'));
  // The website logo: rounded, with clear corners so it sits on the light and the dark page.
  await shoot(page, svg(inner, 512, 112), 512, 512, path.join(ROOT, 'docs/icon-512.png'), true);
}

module.exports = { CONCEPTS, CHOSEN };

if (require.main === module) {
  (async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    if (process.argv[2] === 'options') await options(page);
    else await shipped(page);
    await browser.close();
  })();
}
