import { useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const TONES = {
  neutral: 'bg-raised border border-line text-ink',
  good: 'bg-good text-white',
  bad: 'bg-bad text-white',
  gold: 'bg-gold text-stage',
} as const;

/** Un clic à la souris ne prend pas le focus : Espace et les flèches restent au maître du jeu. */
export const keepFocus = (event: MouseEvent) => event.preventDefault();

/** Même règle pour les cases et listes : après un choix à la souris, elles rendent le clavier. */
export function useReleaseAfterPointer() {
  const usedPointer = useRef(false);
  return {
    handlers: {
      onPointerDown: () => {
        usedPointer.current = true;
      },
      onKeyDown: () => {
        usedPointer.current = false;
      },
    },
    release: (element: HTMLElement) => {
      if (usedPointer.current) element.blur();
    },
  };
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: keyof typeof TONES;
}

/** Ignore le second clic d'un double clic et la répétition d'une touche maintenue. */
export function Button({ tone = 'neutral', className = '', onClick, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-lg px-3 py-2 font-medium transition hover:brightness-115 disabled:opacity-40 disabled:hover:brightness-100 ${TONES[tone]} ${className}`}
      onMouseDown={keepFocus}
      onClick={(event) => {
        if (event.detail <= 1) onClick?.(event);
      }}
      onKeyDown={(event) => {
        if (event.repeat) event.preventDefault();
      }}
    />
  );
}

export function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Rend le reste de la page inerte : ni clic ni focus n'en sortent. */
function useModal(close: () => void) {
  const layer = useRef<HTMLDivElement>(null);
  const latestClose = useRef(close);
  useEffect(() => {
    latestClose.current = close;
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const background = [...document.body.children].filter((el) => el !== layer.current && !el.hasAttribute('inert'));
    background.forEach((el) => el.setAttribute('inert', ''));
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') latestClose.current();
    };
    document.addEventListener('keydown', onKeyDown);
    layer.current?.querySelector<HTMLElement>('[role="dialog"]')?.focus();
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      background.forEach((el) => el.removeAttribute('inert'));
      previous?.focus();
    };
  }, []);
  return layer;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const layer = useModal(onClose);
  return createPortal(
    <div ref={layer} className="fixed inset-0 z-20 flex items-start justify-center overflow-y-auto bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="my-8 w-full max-w-3xl rounded-xl border border-line bg-panel p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{title}</h2>
          <Button onClick={onClose}>Fermer</Button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmProps {
  label: ReactNode;
  accessibleName?: string;
  question: string;
  onConfirm: () => void;
  tone?: ButtonProps['tone'];
  className?: string;
  children?: ReactNode;
}

/** Bouton dont l'effet, irréversible, demande une confirmation. */
export function ConfirmButton({ label, accessibleName, question, onConfirm, tone, className, children }: ConfirmProps) {
  const [isOpen, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button tone={tone} className={className} aria-label={accessibleName} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {isOpen && (
        <Dialog title={question} onClose={close}>
          {children}
          <div className="mt-4 flex justify-end">
            <Button
              tone="gold"
              onClick={() => {
                close();
                onConfirm();
              }}
            >
              Confirmer
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function Toggle<T extends string>(props: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={props.label} className="flex gap-1">
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === props.value}
          onMouseDown={keepFocus}
          onClick={() => props.onChange(option.value)}
          className="rounded-md border border-line px-3 py-1 text-sm text-muted aria-pressed:border-gold aria-pressed:text-ink"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export const SCOPE_OPTIONS = [
  { value: 'round', label: 'Manche actuelle' },
  { value: 'game', label: 'Partie entière' },
] as const;

export const PlayerDot = ({ color }: { color: string }) => (
  <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full" style={{ background: color }} />
);
