import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from './useDialogFocus';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  X,
  Zap,
  Clock,
  ChevronDown,
  Check,
} from './icons';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface ToastAction {
  label: string;
  run: () => Promise<boolean>;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  kind: ToastKind;
  expiresAt: number;
  action?: ToastAction;
}

function ToastNotification({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: string) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const remainingMs = useRef(Math.max(0, toast.expiresAt - Date.now()));
  const paused = !!toast.action && (hovered || focused || busy);
  const { id, action } = toast;

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timeout = window.setTimeout(() => onDismiss(id), remainingMs.current);
    return () => {
      window.clearTimeout(timeout);
      remainingMs.current = Math.max(0, remainingMs.current - (Date.now() - started));
    };
  }, [id, onDismiss, paused]);

  const runAction = async () => {
    if (!action || busy) return;
    setBusy(true);
    setActionFailed(false);
    try {
      if (await action.run()) onDismiss(id);
    } catch {
      setActionFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const icon = toast.kind === 'success'
    ? <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
    : toast.kind === 'error'
      ? <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
      : toast.kind === 'warning'
        ? <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        : <Info className="w-4 h-4 text-[var(--brand)] dark:text-[var(--brand-lavender)] shrink-0" />;

  return (
    <div
      className="pointer-events-auto flex items-start gap-3 bg-white dark:bg-[var(--dark-surface)] border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 shadow-[var(--shadow-md)]"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
    >
      <div className="mt-0.5">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{toast.title}</p>
        {toast.description && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{toast.description}</p>}
        {actionFailed && <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">Couldn’t finish. Try again.</p>}
      </div>
      {action && <button
        type="button"
        onClick={() => void runAction()}
        disabled={busy}
        className="min-h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-wait"
      >
        {busy ? 'Undoing…' : action.label}
      </button>}
      <button
        type="button"
        onClick={() => onDismiss(id)}
        aria-label="Dismiss notification"
        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  return (
    <>
      <div className="sr-only" aria-live="polite" aria-relevant="additions" aria-atomic="false">
        {toasts.map(({ id, title, description, action }) => {
          const message = [title, description, action && `${action.label} available`]
            .filter((part): part is string => Boolean(part))
            .map((part) => /[.!?]$/.test(part) ? part : `${part}.`)
            .join(' ');
          return <div key={id}>{message}</div>;
        })}
      </div>
      {toasts.length > 0 && (
        <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none toast-in">
          {toasts.map((toast) => <ToastNotification key={toast.id} toast={toast} onDismiss={onDismiss} />)}
        </div>
      )}
    </>
  );
}

/**
 * Semantic status indicator pairing explicit icon + text label (zero candy pills).
 */
export function StatusLabel({
  tone,
  label,
}: {
  tone: 'success' | 'warning' | 'error' | 'info' | 'automation' | 'neutral';
  label: string;
}) {
  const styles = {
    success: 'text-emerald-700 dark:text-emerald-400',
    warning: 'text-amber-700 dark:text-amber-400',
    error: 'text-red-700 dark:text-red-400',
    info: 'text-[var(--brand)] dark:text-[var(--brand-light)]',
    automation: 'text-violet-700 dark:text-violet-400',
    neutral: 'text-slate-600 dark:text-slate-400',
  }[tone];

  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
      ? AlertTriangle
      : tone === 'error'
      ? XCircle
      : tone === 'automation'
      ? Zap
      : tone === 'info'
      ? Info
      : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${styles}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center bg-white/60 dark:bg-[var(--dark-surface)]/60">
      <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto mb-4">
        {icon}
      </div>
      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-1">
        {title}
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-5">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)] transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const [dragY, setDragY] = useState<number | null>(null);
  const dragStartY = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useDialogFocus(dialogRef, open, onClose);

  if (!open) return null;
  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 md:p-4 fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={subtitle ? descriptionId : undefined}
      tabIndex={-1}
    >
      <div
        className={`workspace-dialog w-full ${maxWidth} bg-white dark:bg-[var(--dark-surface)] border border-slate-200 dark:border-slate-800 rounded-t-2xl md:rounded-xl shadow-[var(--shadow-lg)] max-h-[90vh] flex flex-col overflow-hidden touch-none sheet-in`}
        style={{
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragY ? 'none' : 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)',
        }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return;
          dragStartY.current = e.clientY;
          setDragY(0);
        }}
        onPointerMove={(e) => {
          if (dragStartY.current === null) return;
          const delta = e.clientY - dragStartY.current;
          setDragY(Math.max(0, delta));
        }}
        onPointerUp={(e) => {
          if (dragStartY.current === null) return;
          const delta = e.clientY - dragStartY.current;
          dragStartY.current = null;
          setDragY(null);
          if (delta > 90) onClose();
        }}
        onPointerCancel={() => {
          dragStartY.current = null;
          setDragY(null);
        }}
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mt-3 mb-1 shrink-0" />
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 id={titleId} className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {title}
            </h3>
            {subtitle && (
              <p id={descriptionId} className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'default' | 'dark' | 'light';
}

export function Select({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  ariaLabel,
  disabled = false,
  className = '',
  size = 'md',
  variant = 'default',
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState<string | undefined>();
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  }>({ left: 0, width: 180 });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === value);
  const enabledOptions = options.filter((option) => !option.disabled);
  const activeIndex = options.findIndex((option) => option.value === activeValue && !option.disabled);
  const activeId = open && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined;

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedMenuHeight = Math.min(256, options.length * 38 + 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight;
    const minWidth = Math.max(rect.width, 160);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - minWidth - 8));

    setCoords({
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      left,
      width: minWidth,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, options.length]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const active = activeId ? document.getElementById(activeId) : null;
    if (!menu || !active) return;
    if (active.offsetTop < menu.scrollTop) menu.scrollTop = active.offsetTop;
    const bottom = active.offsetTop + active.offsetHeight;
    if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
  }, [activeId]);

  const openMenu = (fromEnd = false) => {
    const initial = enabledOptions.find((option) => option.value === value)
      ?? (fromEnd ? enabledOptions.at(-1) : enabledOptions[0]);
    setActiveValue(initial?.value);
    updatePosition();
    setOpen(true);
  };

  const choose = (option: SelectOption) => {
    setOpen(false);
    onChange(option.value);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    if (key === 'Tab') {
      setOpen(false);
      return;
    }
    if (key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (!open) openMenu();
      else if (activeIndex >= 0) choose(options[activeIndex]);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    if (key === 'Home' || key === 'End') {
      if (!open) openMenu();
      setActiveValue((key === 'Home' ? enabledOptions[0] : enabledOptions.at(-1))?.value);
    } else if (!open) {
      openMenu(key === 'ArrowUp');
    } else {
      const current = enabledOptions.findIndex((option) => option.value === activeValue);
      const next = current < 0 ? (key === 'ArrowUp' ? enabledOptions.length - 1 : 0)
        : Math.max(0, Math.min(enabledOptions.length - 1, current + (key === 'ArrowUp' ? -1 : 1)));
      setActiveValue(enabledOptions[next]?.value);
    }
  };

  const sizeClasses =
    size === 'xs'
      ? 'min-h-[34px] px-2.5 py-1.5 text-xs rounded-lg'
      : size === 'sm'
      ? 'min-h-[38px] px-3 py-2 text-xs rounded-lg'
      : 'min-h-[42px] px-3.5 py-2.5 text-sm rounded-lg';

  const triggerVariantClasses =
    variant === 'dark'
      ? 'border-slate-700 bg-slate-800 text-white hover:border-slate-500'
      : variant === 'light'
      ? 'border-slate-300 bg-white text-slate-900 hover:border-slate-400'
      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600';

  const menuVariantClasses =
    variant === 'dark'
      ? 'border-slate-700 bg-[var(--text-primary)] text-slate-100'
      : variant === 'light'
      ? 'border-slate-200 bg-white text-slate-900'
      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-slate-900 dark:text-slate-100';

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeId}
        aria-label={ariaLabel}
        disabled={disabled}
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          event.currentTarget.focus();
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={handleKeyDown}
        className={`w-full border flex items-center justify-between gap-2 text-left font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)] disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses} ${triggerVariantClasses}`}
      >
        <span className={`truncate ${!selectedOption ? 'text-slate-400 font-normal' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            variant === 'dark' ? 'text-slate-300' : 'text-slate-400'
          } ${open ? 'rotate-180 text-[var(--brand)]' : ''}`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel ?? selectedOption?.label ?? placeholder}
            onMouseDown={(event) => event.preventDefault()}
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              minWidth: coords.width,
              maxWidth: Math.min(360, window.innerWidth - 16),
              zIndex: 120,
            }}
            className={`rounded-xl border shadow-[var(--shadow-md)] py-1.5 max-h-64 overflow-y-auto ${menuVariantClasses}`}
          >
            {options.map((opt, index) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  id={`${listboxId}-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  tabIndex={-1}
                  onClick={() => choose(opt)}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-3 text-xs sm:text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${activeIndex === index ? 'select-option-active' : ''} ${
                    isSelected
                      ? variant === 'dark'
                        ? 'bg-[var(--brand)]/25 text-white font-semibold'
                        : variant === 'light'
                        ? 'bg-[var(--brand)]/10 text-[var(--brand)] font-semibold'
                        : 'bg-[var(--brand)]/10 text-[var(--brand)] dark:text-[var(--brand-light)] font-semibold'
                      : variant === 'dark'
                      ? 'hover:bg-slate-800 text-slate-200'
                      : variant === 'light'
                      ? 'hover:bg-slate-100 text-slate-800'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[var(--brand)]" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}

export function scrollPageToTop() {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

