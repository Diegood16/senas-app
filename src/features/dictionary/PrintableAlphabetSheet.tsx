import React from 'react';
import { DACTYLOLOGY_ALPHABET } from '../../data/alphabetData';

/**
 * Hoja limpia del alfabeto manual ASL visible únicamente al imprimir (@media print).
 * Pensada para docentes y estudiantes en el aula (sin navegación ni fondos oscuros).
 */
export const PrintableAlphabetSheet: React.FC = () => {
  return (
    <div
      data-testid="printable-alphabet-sheet"
      className="hidden print:block print-sheet space-y-4"
    >
      <div className="border-b border-border pb-3 flex items-baseline justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-on-accent">
            SeñaLink — Alfabeto manual ASL (26 letras)
          </h1>
          <p className="text-label text-on-accent">
            Lámina de apoyo para el aula. J y Z parten desde la postura de I y D y añaden un
            recorrido en movimiento.
          </p>
        </div>
        <span className="text-label font-semibold text-on-accent shrink-0">© SeñaLink</span>
      </div>

      <div className="grid grid-cols-5 gap-2.5">
        {DACTYLOLOGY_ALPHABET.map(sign => {
          const imgSrc =
            sign.letter === 'J'
              ? '/signs/i.svg'
              : sign.letter === 'Z'
                ? '/signs/d.svg'
                : sign.imagePath;
          return (
            <div
              key={sign.id}
              data-testid="print-letter-card"
              className="print-avoid-break rounded-card border border-border-strong bg-illustration-surface p-2 flex flex-col items-center text-center gap-1"
            >
              <div className="w-full flex items-center justify-between px-1">
                <span className="font-display text-lg font-extrabold leading-none text-on-accent">
                  {sign.letter}
                </span>
                {sign.movement && (
                  <span className="text-label font-medium text-on-accent">~ Mov.</span>
                )}
              </div>
              <img
                src={imgSrc}
                alt={`Ilustración ASL de la letra ${sign.letter}`}
                width={64}
                height={64}
                loading="eager"
                decoding="sync"
                className="w-16 h-16 object-contain"
              />
              <p className="text-label leading-tight text-on-accent">{sign.description}</p>
            </div>
          );
        })}
      </div>

      <div className="border-t border-border pt-2 flex items-center justify-between text-label text-on-accent">
        <span>© {new Date().getFullYear()} SeñaLink · Todos los derechos reservados</span>
        <span>Alfabeto manual ASL · Uso educativo</span>
      </div>
    </div>
  );
};
