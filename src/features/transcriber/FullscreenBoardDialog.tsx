import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Volume2, X } from 'lucide-react';

interface FullscreenBoardDialogProps {
  open: boolean;
  text: string;
  isSpeaking: boolean;
  onSpeak: () => void;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLButtonElement>;
}

const FONT_SCALES = [
  { label: 'Grande', className: 'text-4xl sm:text-5xl' },
  { label: 'Muy grande', className: 'text-5xl sm:text-6xl' },
  { label: 'Extra grande', className: 'text-6xl sm:text-7xl' },
  { label: 'Máximo', className: 'text-7xl sm:text-8xl' },
] as const;

export const FullscreenBoardDialog: React.FC<FullscreenBoardDialogProps> = ({
  open,
  text,
  isSpeaking,
  onSpeak,
  onClose,
  returnFocusRef,
}) => {
  const [scaleIdx, setScaleIdx] = useState(1);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeBtnRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef.current?.focus();
    }
  }, [open, returnFocusRef]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentScale = FONT_SCALES[scaleIdx];

  return (
    <div className="fixed inset-0 z-50 bg-bg flex flex-col p-4 sm:p-8" role="presentation">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fullscreen-board-title"
        className="flex-1 flex flex-col max-w-6xl w-full mx-auto rounded-panel bg-surface border border-border-strong p-5 sm:p-8 gap-6 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="space-y-0.5">
            <h2 id="fullscreen-board-title" className="font-display text-xl font-bold text-text">
              Pizarra en pantalla grande
            </h2>
            <p className="text-label text-text-muted">
              Tamaño actual: {currentScale.label}. Pulsa Escape para volver.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScaleIdx(idx => Math.max(0, idx - 1))}
              disabled={scaleIdx === 0}
              aria-label="Reducir tamaño de texto"
              className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center justify-center gap-1 transition-colors duration-200 disabled:bg-elevated/60 disabled:text-text-muted disabled:border-border disabled:cursor-not-allowed"
            >
              <Minus className="w-4 h-4" aria-hidden="true" />
              <span>A-</span>
            </button>

            <button
              type="button"
              onClick={() => setScaleIdx(idx => Math.min(FONT_SCALES.length - 1, idx + 1))}
              disabled={scaleIdx === FONT_SCALES.length - 1}
              aria-label="Aumentar tamaño de texto"
              className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center justify-center gap-1 transition-colors duration-200 disabled:bg-elevated/60 disabled:text-text-muted disabled:border-border disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>A+</span>
            </button>

            <button
              type="button"
              onClick={onSpeak}
              disabled={!text.trim() || isSpeaking}
              className="min-h-[44px] px-4 py-2 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent text-label-md font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-200 disabled:bg-elevated disabled:text-text-muted disabled:border disabled:border-border disabled:cursor-not-allowed"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>{isSpeaking ? 'Hablando…' : 'Escuchar'}</span>
            </button>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center justify-center gap-1.5 transition-colors duration-200"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Cerrar</span>
            </button>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Texto ampliado de la pizarra"
          className="flex-1 overflow-y-auto scrollbar-thin-themed rounded-card bg-bg border border-border p-6 sm:p-10 flex items-center justify-center text-center"
        >
          <p
            data-testid="fullscreen-board-text"
            className={`font-display font-extrabold text-text tracking-[-0.02em] leading-tight break-words max-w-full ${currentScale.className}`}
          >
            {text}
          </p>
        </div>
      </div>
    </div>
  );
};
