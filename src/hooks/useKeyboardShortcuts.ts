import { useEffect, useRef } from 'react';

export interface Shortcuts {
  ArrowRight: () => void;
  ArrowLeft: () => void;
  KeyB: () => void;
  Space: () => void;
}

const FORM_FIELDS = 'input, select, textarea, [contenteditable="true"]';

const resolve = (event: KeyboardEvent): keyof Shortcuts | null => {
  if (event.key === 'b' || event.key === 'B') return 'KeyB';
  return event.code === 'ArrowRight' || event.code === 'ArrowLeft' || event.code === 'Space' ? event.code : null;
};

/** Éléments qui se servent eux-mêmes de la touche quand ils ont le focus. */
const OWNERS: Partial<Record<keyof Shortcuts, string>> = {
  Space: `${FORM_FIELDS}, button, a, summary, [role="tab"]`,
  ArrowLeft: `${FORM_FIELDS}, [role="tablist"]`,
  ArrowRight: `${FORM_FIELDS}, [role="tablist"]`,
};

const isIgnored = (event: KeyboardEvent, shortcut: keyof Shortcuts): boolean =>
  event.ctrlKey ||
  event.metaKey ||
  event.altKey ||
  (event.target instanceof Element && event.target.closest(OWNERS[shortcut] ?? FORM_FIELDS) !== null) ||
  document.querySelector('[role="dialog"]') !== null;

/** Raccourcis du maître du jeu ; une touche maintenue ne déclenche qu'une action. */
export function useKeyboardShortcuts(shortcuts: Shortcuts): void {
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = resolve(event);
      if (!shortcut || isIgnored(event, shortcut)) return;
      event.preventDefault();
      if (!event.repeat) latest.current[shortcut]();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
