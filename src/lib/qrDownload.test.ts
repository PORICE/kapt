import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQrFilename,
  generateQrPngDataUrl,
  generateQrPrintPdfDocument,
  generateQrSvgString,
} from './qrDownload';

test('buildQrFilename normalizes campaign names across svg, png, and pdf formats', () => {
  assert.equal(buildQrFilename('Main Entrance QR!', 'svg'), 'main-entrance-qr.svg');
  assert.equal(buildQrFilename('Booth Counter #2', 'png'), 'booth-counter-2-qr.png');
  assert.equal(buildQrFilename('Hall C — Reception', 'pdf'), 'hall-c-reception-qr-print.pdf');
  assert.equal(buildQrFilename('   ', 'svg'), 'campaign-qr.svg');
});

test('generateQrSvgString and generateQrPngDataUrl generate valid SVG and PNG payloads', async () => {
  const input = {
    url: 'https://kapt.app/?visit=build-entrance',
    label: 'Main Entrance QR',
    fgColor: '#191A1E',
    bgColor: '#FFFFFF',
    errorLevel: 'Q' as const,
  };

  const svg = await generateQrSvgString(input);
  assert.match(svg, /^<svg\b/);
  assert.match(svg, /<\/svg>$/);

  const png = await generateQrPngDataUrl(input, 1200);
  assert.match(png, /^data:image\/png;base64,/);
  assert.ok(png.length > 500, 'Expected non-trivial high-resolution PNG data URL');
});

test('generateQrPrintPdfDocument creates a valid A4 print PDF with poster copy and QR code', async () => {
  const doc = await generateQrPrintPdfDocument({
    url: 'https://kapt.app/?visit=build-counter',
    label: 'Reception Counter QR',
    eventName: 'BuildExpo East Africa 2026',
    placement: 'Main reception counter',
    offer: 'Instant 2026 Product Catalogue & Price Guide',
    fgColor: '#0B1324',
    bgColor: '#FFFFFF',
    errorLevel: 'Q',
    showLabel: true,
    initials: 'KA',
  });

  const arrayBuffer = doc.output('arraybuffer');
  const bytes = new Uint8Array(arrayBuffer);
  const header = new TextDecoder().decode(bytes.slice(0, 5));
  assert.equal(header, '%PDF-');
  assert.ok(bytes.byteLength > 3000, 'Expected high-res embedded QR PDF payload');
});
