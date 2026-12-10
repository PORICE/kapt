import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, Download, FileText } from './ui/icons';

interface LeadExportMenuProps {
  count: number;
  selected: boolean;
  disabled: boolean;
  onCsv: () => void;
  onPdf: () => void;
}

export function LeadExportMenu({ count, selected, disabled, onCsv, onPdf }: LeadExportMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusLast = useRef(false);
  const menuId = useId();
  const unavailable = disabled || count === 0;
  const expanded = open && !unavailable;

  useLayoutEffect(() => {
    if (!expanded) return;
    const items = menuRef.current?.querySelectorAll('button');
    if (items?.length) items[focusLast.current ? items.length - 1 : 0].focus();
  }, [expanded]);

  useEffect(() => {
    if (unavailable) setOpen(false);
  }, [unavailable]);

  useEffect(() => {
    if (!expanded) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [expanded]);

  const handleMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(event.currentTarget.querySelectorAll('button'));
    const current = items.findIndex((item) => item === document.activeElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + step + items.length) % items.length;
    event.preventDefault();
    items[next]?.focus();
  };

  const runExport = (action: () => void) => {
    setOpen(false);
    triggerRef.current?.focus();
    action();
  };

  return (
    <div ref={rootRef} className="leads-export" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button
        ref={triggerRef}
        type="button"
        className="leads-export-trigger"
        aria-haspopup="menu"
        aria-expanded={expanded}
        aria-controls={expanded ? menuId : undefined}
        disabled={unavailable}
        onClick={() => { focusLast.current = false; setOpen(!expanded); }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          focusLast.current = event.key === 'ArrowUp';
          setOpen(true);
        }}
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {expanded && (
        <div id={menuId} ref={menuRef} role="menu" aria-label="Export leads" className="leads-export-menu" onKeyDown={handleMenuKey}>
          <p role="presentation">{count} {selected ? 'selected' : 'matching'} {count === 1 ? 'lead' : 'leads'}</p>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => runExport(onCsv)}>
            <Download className="w-4 h-4" aria-hidden="true" /> Export CSV
          </button>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => runExport(onPdf)}>
            <FileText className="w-4 h-4" aria-hidden="true" /> Export PDF
          </button>
        </div>
      )}
    </div>
  );
}
