import React from 'react';
import { Cpu, ShieldCheck } from 'lucide-react';

interface FooterProps {
  onOpenLimits: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenLimits }) => {
  return (
    <footer id="limites" className="border-t border-border bg-surface mt-12 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-label-md text-text-soft">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>Privacidad total: el video nunca sale de tu navegador.</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Cpu className="w-4 h-4 text-accent-text shrink-0" aria-hidden="true" />
              <span>Inferencia local con MediaPipe y WebAssembly.</span>
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenLimits}
            className="min-h-[44px] px-4 py-2 rounded-full border border-border-strong bg-elevated hover:border-accent-text text-label-md font-semibold text-text self-start md:self-auto transition-colors duration-200"
          >
            Privacidad y límites del prototipo
          </button>
        </div>

        <p className="text-label-md text-text-muted">
          Alcance: 26 letras ASL de consulta (21 reconocibles con cámara; J, K, Q, X y Z solo
          consulta). Las reglas geométricas no cuentan todavía con una precisión medida en pruebas
          con personas reales ni sustituyen la enseñanza de una lengua de señas completa.
        </p>
      </div>
    </footer>
  );
};
