import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileText, Printer, QrCode } from './ui/icons';
import type { Campaign } from '../types/expolead';
import { downloadCampaignQr, type QrDownloadFormat } from '../lib/qrDownload';

interface QrQuickDownloadMenuProps {
  campaign: Campaign;
  eventName?: string;
  workspaceName: string;
  qrUrl: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToast: (title: string, kind?: 'success' | 'error' | 'warning' | 'info') => void;
}

const FORMAT_OPTIONS: {
  format: QrDownloadFormat;
  title: string;
  subtitle: string;
  toastLabel: string;
  icon: typeof Download;
}[] = [
  {
    format: 'svg',
    title: 'SVG',
    subtitle: 'Scalable vector (.svg)',
    toastLabel: 'SVG QR code',
    icon: QrCode,
  },
  {
    format: 'png',
    title: 'PNG',
    subtitle: 'High-res image (.png)',
    toastLabel: 'PNG QR code',
    icon: FileText,
  },
  {
    format: 'pdf',
    title: 'High-res print PDF',
    subtitle: 'Print-ready A4 poster (.pdf)',
    toastLabel: 'high-res print PDF',
    icon: Printer,
  },
];

export function QrQuickDownloadMenu({
  campaign,
  eventName,
  workspaceName,
  qrUrl,
  open,
  onOpenChange,
  onToast,
}: QrQuickDownloadMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [busyFormat, setBusyFormat] = useState<QrDownloadFormat | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onOpenChange(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onOpenChange]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
    );
    if (!items.length) return;

    event.preventDefault();
    const currentIndex = items.findIndex((el) => el === document.activeElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex =
      currentIndex === -1
        ? event.key === 'ArrowDown'
          ? 0
          : items.length - 1
        : (currentIndex + delta + items.length) % items.length;
    items[nextIndex]?.focus();
  };

  const handleSelectFormat = async (
    event: React.MouseEvent,
    format: QrDownloadFormat,
    toastLabel: string
  ) => {
    event.stopPropagation();
    if (busyFormat) return;
    setBusyFormat(format);
    try {
      await downloadCampaignQr(
        {
          url: qrUrl,
          label: campaign.name,
          sublabel: `${workspaceName} · ${campaign.placement}`,
          eventName,
          placement: campaign.placement,
          offer: campaign.offer,
          fgColor: campaign.qrColor,
          bgColor: campaign.qrBgColor,
          errorLevel: campaign.errorLevel,
          showLabel: campaign.showLabel,
          initials: workspaceName.slice(0, 2),
        },
        format
      );
      onOpenChange(false);
      onToast(`Downloaded ${toastLabel} for "${campaign.name}"`, 'success');
    } catch {
      onToast(`Unable to generate ${toastLabel} right now`, 'error');
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div
      ref={containerRef}
      className="campaign-qr-menu"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={handleMenuKeyDown}
    >
      <button
        ref={triggerRef}
        type="button"
        className="campaign-qr-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Download QR options for ${campaign.name}`}
        onClick={(event) => {
          event.stopPropagation();
          onOpenChange(!open);
        }}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>QR</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`QR download formats for ${campaign.name}`}
          className="campaign-qr-menu-popover"
        >
          <p className="campaign-qr-menu-heading">Download QR code</p>
          {FORMAT_OPTIONS.map(({ format, title, subtitle, toastLabel, icon: Icon }) => {
            const isBusy = busyFormat === format;
            return (
              <button
                key={format}
                type="button"
                role="menuitem"
                disabled={busyFormat !== null}
                className="campaign-qr-menu-item"
                onClick={(event) => handleSelectFormat(event, format, toastLabel)}
              >
                <span className="campaign-qr-menu-icon" aria-hidden="true">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="campaign-qr-menu-copy">
                  <strong>{isBusy ? 'Preparing…' : title}</strong>
                  <small>{subtitle}</small>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
