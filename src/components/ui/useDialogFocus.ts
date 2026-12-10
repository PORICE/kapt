import { useLayoutEffect, useRef, type RefObject } from 'react';

const openDialogs: HTMLElement[] = [];
const focusableSelector = [
  'a[href]', 'button', 'input', 'select', 'textarea', 'summary', '[tabindex]', '[contenteditable="true"]',
].join(',');

function isVisibleAndEnabled(element: HTMLElement) {
  return !element.matches(':disabled') && !element.closest('[inert]') &&
    element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';
}

function tabbableElements(dialog: HTMLElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
    .filter((element) => element.tabIndex >= 0 && isVisibleAndEnabled(element))
    .filter((element, _, candidates) => {
      if (!(element instanceof HTMLInputElement) || element.type !== 'radio' || !element.name) return true;
      const group = candidates.filter((candidate): candidate is HTMLInputElement =>
        candidate instanceof HTMLInputElement && candidate.type === 'radio' &&
        candidate.name === element.name && candidate.form === element.form);
      return element === (group.find((radio) => radio.checked) ?? group[0]);
    });
}

export function useDialogFocus(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
) {
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; }, [onClose]);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;

    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const isTopDialog = () => openDialogs.at(-1) === dialog;
    const focusInside = () => {
      const initial = dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]');
      const target = initial && isVisibleAndEnabled(initial) ? initial : tabbableElements(dialog)[0] ?? dialog;
      target.focus();
    };

    const handleFocus = (event: FocusEvent) => {
      if (isTopDialog() && event.target instanceof Node && !dialog.contains(event.target)) focusInside();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (!isTopDialog() || event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = tabbableElements(dialog);
      const focused = document.activeElement;
      if (!controls.length || focused === dialog || !dialog.contains(focused) ||
        focused === (event.shiftKey ? controls[0] : controls.at(-1))) {
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) ?? dialog : controls[0] ?? dialog).focus();
      }
    };

    openDialogs.push(dialog);
    document.addEventListener('focusin', handleFocus);
    document.addEventListener('keydown', handleKey);
    focusInside();

    return () => {
      const restoreFocus = isTopDialog();
      openDialogs.splice(openDialogs.indexOf(dialog), 1);
      document.removeEventListener('focusin', handleFocus);
      document.removeEventListener('keydown', handleKey);
      const remainingDialog = openDialogs.at(-1);
      if (restoreFocus) {
        // Wait for React's commit to finish, including drawers that animate out.
        queueMicrotask(() => {
          if (openDialogs.at(-1) === remainingDialog && opener?.isConnected && isVisibleAndEnabled(opener)) {
            opener.focus({ preventScroll: true });
          }
        });
      }
    };
  }, [open, ref]);
}
