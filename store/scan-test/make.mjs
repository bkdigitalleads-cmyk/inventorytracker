import bwipjs from 'bwip-js';
import { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader';
import { readFileSync, writeFileSync } from 'node:fs';
prepareZXingModule({ overrides: { wasmBinary: readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm') } });
const codes = [
  { id: 'ean13', bcid: 'ean13', text: '4006381333931', label: 'EAN-13', includetext: true },
  { id: 'upca', bcid: 'upca', text: '036000291452', label: 'UPC-A', includetext: true },
  { id: 'code128', bcid: 'code128', text: 'SKU-00417', label: 'Code 128', includetext: true },
  { id: 'qr', bcid: 'qrcode', text: 'BIN-A3-0042', label: 'QR', includetext: false },
];
const out = [];
for (const c of codes) {
  const opts = { bcid: c.bcid, text: c.text, scale: 4, includetext: c.includetext, textxalign: 'center', paddingwidth: 10, paddingheight: 10, backgroundcolor: 'FFFFFF' }; if (c.bcid !== 'qrcode') opts.height = 18; const png = await bwipjs.toBuffer(opts);
  writeFileSync(`${c.id}.png`, png);
  const res = await readBarcodes(new Uint8Array(png), { tryHarder: true });
  out.push({ label: c.label, encoded: c.text, decoded: res.map((r) => `${r.format}:${r.text}`).join(' ') });
}
console.log(JSON.stringify(out, null, 1));
