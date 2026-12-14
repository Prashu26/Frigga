import { useEffect, useRef } from 'react';

/**
 * Shared modal behaviour for MonitorForm and ConfirmDialog:
 * - Escape closes (without submitting)
 * - clicking the backdrop closes (clicks inside the panel do not)
 * - initial focus moves into the dialog (first focusable, or the panel)
 * - Tab is trapped inside while open
 * - focus is restored to the element that had it before opening
 *
 * @param {boolean} open
 * @param {() => void} onClose
 * @param {React.RefObject} dialogRef ref on the panel element
 * @param {{ initialFocusRef?: React.RefObject }} [options]
 */
export function useDialogBehavior(open, onClose, dialogRef, { initialFocusRef } = {}) {
  const previouslyFocusedRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    previouslyFocusedRef.current = document.activeElement;

    const focusIntoDialog = () => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
        return;
      }
      const panel = dialogRef.current;
      if (!panel) return;
      const focusable = panel.querySelector(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      (focusable || panel).focus();
    };
    // Focus after paint so the panel exists in the DOM.
    const raf = requestAnimationFrame(focusIntoDialog);

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = dialogRef.current;
      if (!panel) return;
      const items = Array.from(
        panel.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown, true);
      const prev = previouslyFocusedRef.current;
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [open, dialogRef, initialFocusRef]);

  /** Attach to the backdrop element: closes only when the backdrop itself is clicked. */
  function backdropProps() {
    return {
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) closeRef.current?.();
      },
    };
  }

  return { backdropProps };
}
