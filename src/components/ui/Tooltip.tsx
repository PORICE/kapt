import React, { useRef, useState } from 'react';

/**
 * Lightweight tooltip: 400ms open delay, 100ms close, fade-only,
 * keyboard-focus and hover triggered. Color tokens only.
 */
export function Tooltip({ content, children }: { content: string; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);

  const scheduleOpen = () => {
    if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
    if (openTimer.current !== undefined) window.clearTimeout(openTimer.current);
    openTimer.current = window.setTimeout(() => setShow(true), 400);
  };

  const scheduleClose = () => {
    if (openTimer.current !== undefined) window.clearTimeout(openTimer.current);
    if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setShow(false), 100);
  };

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={scheduleOpen}
      onMouseLeave={scheduleClose}
      onFocus={scheduleOpen}
      onBlur={scheduleClose}
    >
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-50 whitespace-nowrap rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-md)]"
        style={{
          opacity: show ? 1 : 0,
          visibility: show ? 'visible' : 'hidden',
          transition: 'opacity 120ms ease',
        }}
      >
        {content}
      </span>
    </span>
  );
}
