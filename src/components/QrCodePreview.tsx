import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { THEME_COLORS } from '../lib/theme';
import { Download, Printer, Copy, ExternalLink, Check } from 'lucide-react';

interface QrCodePreviewProps {
  url: string;
  label: string;
  sublabel?: string;
  fgColor?: string;
  bgColor?: string;
  errorLevel?: 'L' | 'M' | 'Q' | 'H';
  showLabel?: boolean;
  initials?: string;
  size?: number;
  onCopyLink?: () => void;
  onOpenPublic?: () => void;
}

export function QrCodePreview({
  url,
  label,
  sublabel,
  fgColor = THEME_COLORS.darkPage,
  bgColor = THEME_COLORS.surface,
  errorLevel = 'M',
  showLabel = true,
  initials = 'EX',
  size = 220,
  onCopyLink,
  onOpenPublic,
}: QrCodePreviewProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [pngDataUrl, setPngDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const opts = {
      errorCorrectionLevel: errorLevel,
      margin: 2,
      width: size * 2,
      color: {
        dark: fgColor,
        light: bgColor,
      },
    };

    QRCode.toString(url, { ...opts, type: 'svg' })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {});

    QRCode.toDataURL(url, opts)
      .then((dataUrl) => {
        if (active) setPngDataUrl(dataUrl);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [url, fgColor, bgColor, errorLevel, size]);

  const handleDownloadPng = () => {
    if (!pngDataUrl) return;
    const a = document.createElement('a');
    a.href = pngDataUrl;
    a.download = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`;
    a.click();
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.svg`;
    a.click();
    URL.revokeObjectURL(blobUrl);
  };

  const handlePrintPdf = () => {
    const w = window.open('', '_blank', 'width=680,height=840');
    if (!w) {
      window.print();
      return;
    }
    w.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${label} — Print QR Poster</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: ${THEME_COLORS.surface}; color: ${THEME_COLORS.darkPage}; }
            .card { border: 2px solid var(--dark-page); border-radius: 16px; padding: 48px; text-align: center; max-width: 440px; }
            h1 { font-size: 26px; margin: 0 0 8px; }
            p { font-size: 15px; color: var(--text-secondary); margin: 0 0 28px; }
            .qr { width: 280px; height: 280px; margin: 0 auto 24px; }
            .qr svg { width: 100%; height: 100%; }
            .foot { font-size: 12px; color: var(--text-tertiary); letter-spacing: 0.04em; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>${label}</h1>
            <p>${sublabel || 'Scan to receive our instant digital pack'}</p>
            <div class="qr">${svgMarkup}</div>
            <div class="foot">${url}</div>
          </div>
          <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
        </body>
      </html>
    `);
    w.document.close();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onCopyLink?.();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopyLink?.();
    }
  };

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative rounded-xl border border-slate-200 dark:border-slate-700 p-5 flex flex-col items-center shadow-xs"
        style={{ backgroundColor: bgColor }}
      >
        <div
          className="relative flex items-center justify-center"
          style={{ width: size, height: size }}
        >
          {pngDataUrl ? (
            <img
              src={pngDataUrl}
              alt={`QR code for ${label}`}
              className="w-full h-full object-contain rounded-md"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-full h-full bg-slate-100 animate-pulse rounded-md" />
          )}
          {initials && errorLevel !== 'L' && (
            <div
              className="absolute w-10 h-10 rounded-lg flex items-center justify-center text-xs font-bold shadow-[var(--shadow-xs)] border border-white"
              style={{ backgroundColor: fgColor, color: bgColor }}
            >
              {initials.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>
        {showLabel && (
          <div className="mt-3 text-center max-w-[220px]">
            <p className="text-xs font-semibold truncate" style={{ color: fgColor }}>
              {label}
            </p>
            {sublabel && (
              <p className="text-[11px] opacity-70 truncate" style={{ color: fgColor }}>
                {sublabel}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
        <button
          type="button"
          onClick={handleDownloadPng}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          PNG
        </button>
        <button
          type="button"
          onClick={handleDownloadSvg}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          SVG
        </button>
        <button
          type="button"
          onClick={handlePrintPdf}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          Print PDF
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy Link'}
        </button>
        {onOpenPublic && (
          <button
            type="button"
            onClick={onOpenPublic}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)] whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Test Visitor Page
          </button>
        )}
      </div>
    </div>
  );
}
