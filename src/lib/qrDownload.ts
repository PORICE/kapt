import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';

export type QrDownloadFormat = 'svg' | 'png' | 'pdf';

export interface QrExportInput {
  url: string;
  label: string;
  sublabel?: string;
  eventName?: string;
  placement?: string;
  offer?: string;
  fgColor?: string;
  bgColor?: string;
  errorLevel?: 'L' | 'M' | 'Q' | 'H';
  showLabel?: boolean;
  initials?: string;
}

function pdfSafeText(val: unknown): string {
  return String(val ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022|\u00B7/g, ' - ')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildQrFilename(label: string, format: QrDownloadFormat): string {
  const slug =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'campaign';

  const base = slug.endsWith('-qr') ? slug : `${slug}-qr`;
  if (format === 'pdf') return `${base}-print.pdf`;
  return `${base}.${format}`;
}

function parseHexRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex) return fallback;
  const normalized = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(normalized)) {
    const r = parseInt(normalized[0] + normalized[0], 16);
    const g = parseInt(normalized[1] + normalized[1], 16);
    const b = parseInt(normalized[2] + normalized[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-f]{6}$/i.test(normalized)) {
    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);
    return [r, g, b];
  }
  return fallback;
}

export async function generateQrSvgString(input: QrExportInput): Promise<string> {
  const svg = await QRCode.toString(input.url, {
    type: 'svg',
    errorCorrectionLevel: input.errorLevel || 'M',
    margin: 2,
    width: 1024,
    color: {
      dark: input.fgColor || '#191A1E',
      light: input.bgColor || '#FFFFFF',
    },
  });
  return svg.trim();
}

export async function generateQrPngDataUrl(input: QrExportInput, width = 1200): Promise<string> {
  return QRCode.toDataURL(input.url, {
    errorCorrectionLevel: input.errorLevel || 'M',
    margin: 2,
    width,
    color: {
      dark: input.fgColor || '#191A1E',
      light: input.bgColor || '#FFFFFF',
    },
  });
}

export async function generateQrPrintPdfDocument(input: QrExportInput): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;

  const fgRgb = parseHexRgb(input.fgColor, [25, 26, 30]);
  const bgRgb = parseHexRgb(input.bgColor, [255, 255, 255]);

  // Pure white print canvas
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // Outer poster frame
  const frameX = margin;
  const frameY = margin;
  const frameW = pageWidth - margin * 2;
  const frameH = pageHeight - margin * 2;
  doc.setDrawColor(214, 217, 224);
  doc.setLineWidth(1.2);
  doc.roundedRect(frameX, frameY, frameW, frameH, 20, 20, 'S');

  // Subtle corner trim ticks for print cutting
  const tickLen = 10;
  doc.setDrawColor(168, 173, 186);
  doc.setLineWidth(0.75);
  // Top-left
  doc.line(frameX - 14, frameY, frameX - 4, frameY);
  doc.line(frameX, frameY - 14, frameX, frameY - 4);
  // Top-right
  doc.line(frameX + frameW + 4, frameY, frameX + frameW + 14, frameY);
  doc.line(frameX + frameW, frameY - 14, frameX + frameW, frameY - 4);
  // Bottom-left
  doc.line(frameX - 14, frameY + frameH, frameX - 4, frameY + frameH);
  doc.line(frameX, frameY + frameH + 4, frameX, frameY + frameH + 14);
  // Bottom-right
  doc.line(frameX + frameW + 4, frameY + frameH, frameX + frameW + 14, frameY + frameH);
  doc.line(frameX + frameW, frameY + frameH + 4, frameX + frameW, frameY + frameH + 14);

  let cursorY = frameY + 64;
  const centerX = pageWidth / 2;

  const eyebrow = pdfSafeText(input.eventName || input.sublabel || 'Exhibition Stand QR');
  if (eyebrow) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(102, 108, 122);
    doc.text(eyebrow.toUpperCase(), centerX, cursorY, { align: 'center', maxWidth: frameW - 72 });
    cursorY += 28;
  }

  // Campaign title
  const title = pdfSafeText(input.label || 'Campaign QR');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(fgRgb[0], fgRgb[1], fgRgb[2]);
  const titleLines = doc.splitTextToSize(title, frameW - 72) as string[];
  doc.text(titleLines.slice(0, 2), centerX, cursorY, { align: 'center' });
  cursorY += Math.min(titleLines.length, 2) * 30 + 6;

  // Placement subtitle
  const placementLine = pdfSafeText(input.placement || input.sublabel || '');
  if (placementLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(92, 98, 112);
    doc.text(placementLine, centerX, cursorY, { align: 'center', maxWidth: frameW - 80 });
    cursorY += 28;
  } else {
    cursorY += 12;
  }

  // High-resolution 2400px QR code (~600 DPI across a 280pt / 3.9in print square)
  const highResPng = await generateQrPngDataUrl(input, 2400);
  const qrCardPad = 24;
  const qrSize = 280;
  const qrCardSize = qrSize + qrCardPad * 2;
  const qrCardX = centerX - qrCardSize / 2;
  const qrCardY = Math.max(cursorY + 12, frameY + 204);

  doc.setFillColor(bgRgb[0], bgRgb[1], bgRgb[2]);
  doc.setDrawColor(222, 225, 232);
  doc.setLineWidth(1);
  doc.roundedRect(qrCardX, qrCardY, qrCardSize, qrCardSize, 20, 20, 'FD');

  const qrX = centerX - qrSize / 2;
  const qrY = qrCardY + qrCardPad;
  doc.addImage(highResPng, 'PNG', qrX, qrY, qrSize, qrSize, undefined, 'NONE');

  // Optional center monogram badge matching live preview when error correction allows
  const initials = pdfSafeText(input.initials || '').slice(0, 2).toUpperCase();
  if (initials && (input.errorLevel || 'M') !== 'L') {
    const badgeSize = 44;
    const badgeX = centerX - badgeSize / 2;
    const badgeY = qrY + qrSize / 2 - badgeSize / 2;
    doc.setFillColor(fgRgb[0], fgRgb[1], fgRgb[2]);
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(3);
    doc.roundedRect(badgeX, badgeY, badgeSize, badgeSize, 9, 9, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(bgRgb[0], bgRgb[1], bgRgb[2]);
    doc.text(initials, centerX, badgeY + badgeSize / 2 + 5, { align: 'center' });
  }

  let footerCursorY = qrCardY + qrCardSize + 44;

  if (input.showLabel !== false) {
    const offerText = pdfSafeText(input.offer || 'Scan to receive our instant digital pack');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(25, 26, 30);
    const offerLines = doc.splitTextToSize(offerText, frameW - 96) as string[];
    doc.text(offerLines.slice(0, 2), centerX, footerCursorY, { align: 'center' });
    footerCursorY += Math.min(offerLines.length, 2) * 20 + 16;
  }

  // Destination link footer
  const safeUrl = pdfSafeText(input.url);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(115, 121, 136);
  const urlLines = doc.splitTextToSize(safeUrl, frameW - 88) as string[];
  doc.text(urlLines.slice(0, 2), centerX, Math.min(footerCursorY, frameY + frameH - 36), {
    align: 'center',
  });

  return doc;
}

function triggerBrowserDownload(href: string, filename: string, revokeAfter = false): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (revokeAfter) {
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  }
}

export async function downloadCampaignQr(
  input: QrExportInput,
  format: QrDownloadFormat
): Promise<string> {
  const filename = buildQrFilename(input.label, format);

  if (format === 'svg') {
    const svg = await generateQrSvgString(input);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    triggerBrowserDownload(blobUrl, filename, true);
    return filename;
  }

  if (format === 'png') {
    const pngDataUrl = await generateQrPngDataUrl(input, 1200);
    triggerBrowserDownload(pngDataUrl, filename, false);
    return filename;
  }

  const doc = await generateQrPrintPdfDocument(input);
  doc.save(filename);
  return filename;
}
