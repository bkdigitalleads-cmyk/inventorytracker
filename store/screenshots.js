// The App Store screenshots, from the app's own screens (store/screens, rendered
// at 393x852 points and 4x from a web copy of the app with made-up readings):
// a caption at the top in Archivo Tab on the fog background, a short teal
// rule, and the screen under it with rounded corners. No device frame, no
// weather symbols. Then every file is made RGB with no alpha and tagged sRGB.
//
//   node store/screenshots.js
//
// Writes store/screenshots/69-1.png to 69-6.png (6.9 inch, 1320x2868),
// 63-1.png to 63-6.png (6.3 inch, 1206x2622) and paywall-review.png (the
// in-app paywall alone, 1179x2556). Uses the preinstalled Playwright and
// Chromium, and Python with Pillow for the colour profile.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'screenshots');

// The captions, in the order of the screenshot plan in store/metadata.md.
const SHOTS = [
  ['1-gauge', 'Air Pressure, Right Now'],
  ['2-chart', 'Rising or Falling at a Glance'],
  ['3-altimeter', 'Your Elevation Without Signal'],
  ['4-alert', 'A Heads-Up on a Big Change'],
  ['5-notes', 'Notes on the Chart'],
  ['6-export', 'PDF and CSV Export'],
];
const SIZES = [
  ['69', 1320, 2868],
  ['63', 1206, 2622],
];

const b64 = (f) => fs.readFileSync(f).toString('base64');
const FONT = b64(path.join(ROOT, 'assets/fonts/ArchivoTab-Bold.ttf'));

function page(caption, screen, W, H) {
  const cap = Math.round(W * 0.07);
  // Room for two caption lines on every shot, so the screens sit at the same height; the screen fills the rest.
  const top = Math.round(H * 0.05);
  const capBlock = Math.round(cap * 1.08 * 2);
  const ruleBlock = Math.round(H * 0.018) + Math.round(W * 0.008) + Math.round(H * 0.025);
  const sh = H - top - capBlock - ruleBlock - Math.round(H * 0.035);
  const sw = Math.round((sh * 393) / 852);
  return `<html><head><style>
    @font-face { font-family: AT; src: url(data:font/ttf;base64,${FONT}); }
    body { margin: 0; width: ${W}px; height: ${H}px; background: #ECEEEA; overflow: hidden; display: flex; flex-direction: column; align-items: center; }
    h1 { font: 700 ${cap}px/1.08 AT; color: #101418; letter-spacing: -1px; text-align: center; margin: ${top}px ${Math.round(W * 0.08)}px 0; height: ${capBlock}px; display: flex; align-items: flex-end; justify-content: center; }
    .rule { width: ${Math.round(W * 0.08)}px; height: ${Math.round(W * 0.008)}px; border-radius: 99px; background: #0B6E66; margin: ${Math.round(H * 0.018)}px 0 ${Math.round(H * 0.025)}px; flex: none; }
    img { width: ${sw}px; height: ${sh}px; flex: none; border-radius: ${Math.round(sw * 0.105)}px; box-shadow: 0 ${Math.round(W * 0.01)}px ${Math.round(W * 0.04)}px rgba(16,20,24,.16); border: 2px solid rgba(16,20,24,.10); }
  </style></head><body><h1>${caption}</h1><div class="rule"></div><img src="data:image/png;base64,${b64(screen)}"></body></html>`;
}

/** RGB, no alpha, with an sRGB profile, as App Store Connect expects. */
function finish(files) {
  const py = `
import sys
from PIL import Image, ImageCms
icc = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
for f in sys.argv[1:]:
    im = Image.open(f).convert('RGB')
    im.save(f, icc_profile=icc, optimize=True)
`;
  execFileSync('python3', ['-c', py, ...files], { stdio: 'inherit' });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const written = [];
  for (const [tag, W, H] of SIZES) {
    const p = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    for (let i = 0; i < SHOTS.length; i++) {
      const [file, caption] = SHOTS[i];
      await p.setContent(page(caption, path.join(__dirname, 'screens', `${file}.png`), W, H));
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(150);
      const out = path.join(OUT, `${tag}-${i + 1}.png`);
      await p.screenshot({ path: out });
      written.push(out);
    }
    await p.close();
  }
  await browser.close();
  // The purchase review screenshot: the in-app paywall alone, exactly as rendered at 3x.
  const review = path.join(OUT, 'paywall-review.png');
  fs.copyFileSync(path.join(__dirname, 'screens', 'paywall-in-app.png'), review);
  written.push(review);
  finish(written);
  console.log(written.map((f) => path.relative(ROOT, f)).join('\n'));
})();
