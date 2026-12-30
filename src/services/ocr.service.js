'use strict';
const { spawn } = require('node:child_process');
const sharp = require('sharp');
const { digest, requireValue: check } = require('./billing.service');
function parse(text) {
  const refs = [
    ...text.matchAll(
      /(?:UTR|UPI[\s-]*(?:ref(?:erence)?|transaction)|RRN|reference)\s*(?:number|no\.?|id)?[\s:#-]*(\d{12})(?!\d)/gi,
    ),
  ].map((m) => m[1]);
  const amounts = [...text.matchAll(/(?:₹|INR|Rs\.?|Amount)\s*:?\s*([\d,]+(?:\.\d{1,2})?)(?![\d.])/gi)]
    .map((m) => Math.round(Number(m[1].replaceAll(',', '')) * 100))
    .filter((n) => Number.isSafeInteger(n) && n > 0);
  const raw = text.match(/\b(\d{4}-\d\d-\d\d)\b/)?.[1],
    dt = text.match(/\b(\d{2})[\/-](\d{2})[\/-](\d{4})\b/);
  const addresses = text.toLowerCase().match(/[a-z0-9._-]+@[a-z0-9.-]+/g) || [];
  const unique = (values) => (new Set(values).size === 1 ? values[0] : null);
  return {
    ref: unique(refs),
    amount: unique(amounts),
    date: raw || (dt ? dt[3] + '-' + dt[2] + '-' + dt[1] : null),
    addresses,
    success:
      /\b(successful(?:ly)?|success|paid|completed)\b/i.test(text) &&
      !/failed|pending|reversed|declined|cancelled|unsuccessful|not paid|refunded/i.test(text),
  };
}
let processing = 0;
async function scan(src) {
  check(
    typeof src === 'string' && src.length < 4200000 && /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(src),
    'Upload PNG or JPEG up to 3 MB',
  );
  const raw = Buffer.from(src.split(',')[1], 'base64');
  check(raw.length <= 3145728, 'Maximum size 3 MB');
  check(processing < 3, 'OCR busy. Please retry.', 429);
  processing++;
  try {
    let pixels, format;
    try {
      const img = sharp(raw, { limitInputPixels: 12000000, failOn: 'error' });
      format = (await img.metadata()).format;
      check(['jpeg', 'png'].includes(format), 'Invalid image');
      pixels = await img
        .rotate()
        .resize({ width: 1500, height: 2400, fit: 'inside' })
        .grayscale()
        .normalize()
        .png()
        .toBuffer();
    } catch {
      check(false, 'Unreadable screenshot. Use a PNG or JPEG under 12 megapixels.');
    }
    const result = await new Promise((resolve) => {
      const child = spawn(process.env.TESSERACT_PATH || 'tesseract', ['stdin', 'stdout', '-l', 'eng', '--psm', '6'], {
        timeout: 18000,
        env: {
          PATH: process.env.PATH,
          LANG: 'C',
          OMP_THREAD_LIMIT: '1',
          ...(process.env.TESSDATA_PREFIX ? { TESSDATA_PREFIX: process.env.TESSDATA_PREFIX } : {}),
        },
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      let text = '';
      child.stdout.on('data', (chunk) => {
        if (text.length < 12000) text += chunk.toString();
      });
      child.on('error', () => resolve(null));
      child.on('close', (code) => resolve(code === 0 ? text.slice(0, 12000) : null));
      child.stdin.on('error', () => {});
      child.stdin.end(pixels);
    });
    return {
      screenshot: 'data:image/' + format + ';base64,' + raw.toString('base64'),
      hash: digest(pixels),
      text: result || '',
      ocr: parse(result || ''),
      scanStatus: result === null ? 'unavailable' : result.trim() ? 'scanned' : 'unreadable',
    };
  } finally {
    processing--;
  }
}
module.exports = { parse, scan };
