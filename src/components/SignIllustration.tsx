import React, { useState } from 'react';
import { SignLetter } from '../types/signs';
import { RotateCcw } from 'lucide-react';
import { useReducedMotion } from '../hooks/useReducedMotion';

interface SignIllustrationProps {
  sign: SignLetter;
  size?: 'sm' | 'lg';
  showReplay?: boolean;
  alt?: string;
}

/**
 * Muestra la ilustración ASL sobre el panel cálido definido por token.
 * Para letras dinámicas (J y Z), reutiliza la postura inicial (I y D)
 * y dibuja encima el trayecto SVG animado con alternativa estática.
 */
export const SignIllustration: React.FC<SignIllustrationProps> = ({
  sign,
  size = 'lg',
  showReplay = true,
  alt,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [replayCount, setReplayCount] = useState(0);

  const isDynamic = sign.letter === 'J' || sign.letter === 'Z';
  const baseImagePath =
    sign.letter === 'J' ? '/signs/i.svg' : sign.letter === 'Z' ? '/signs/d.svg' : sign.imagePath;

  const containerDimensions =
    size === 'sm' ? 'w-28 h-28 p-2.5 rounded-card' : 'w-full h-56 sm:h-64 p-5 rounded-card';

  return (
    <div className="space-y-2.5">
      <div
        className={`relative bg-illustration-surface border border-border flex items-center justify-center overflow-hidden ${containerDimensions}`}
      >
        <img
          src={baseImagePath}
          alt={alt ?? `Ilustración de referencia ASL para la letra ${sign.letter}`}
          width={size === 'sm' ? 96 : 220}
          height={size === 'sm' ? 96 : 220}
          decoding="async"
          className="max-h-full max-w-full w-auto h-auto object-contain"
        />

        {isDynamic && (
          <svg
            key={`${sign.letter}-${replayCount}`}
            viewBox="0 0 240 240"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none text-illustration-trace"
          >
            {sign.letter === 'J' ? (
              <g
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d="M174 44 L174 134 C174 170 144 192 108 192 C86 192 70 180 62 164"
                  className={prefersReducedMotion ? '' : 'animate-sign-trace'}
                />
                <path d="M56 184 L62 162 L84 168" />
              </g>
            ) : (
              <g
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d="M108 42 L192 42 L114 128 L194 128"
                  className={prefersReducedMotion ? '' : 'animate-sign-trace'}
                />
                <path d="M180 114 L196 128 L180 142" />
              </g>
            )}
          </svg>
        )}
        {isDynamic && sign.movement && (
          <p className="sr-only">
            Movimiento de la letra {sign.letter}: {sign.movement}
          </p>
        )}
      </div>

      {isDynamic && showReplay && size === 'lg' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-label text-text-muted">
            {prefersReducedMotion
              ? 'Trayecto completo dibujado sobre la postura inicial.'
              : 'Recorrido del movimiento sobre la postura de partida.'}
          </span>
          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setReplayCount(c => c + 1)}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-medium text-text inline-flex items-center gap-1.5 transition-colors duration-200"
            >
              <RotateCcw className="w-4 h-4 text-accent-text" aria-hidden="true" />
              <span>Reproducir de nuevo</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
