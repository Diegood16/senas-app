import React, { useMemo, useState } from 'react';
import { DACTYLOLOGY_ALPHABET } from '../../data/alphabetData';
import { SignCategory, SignLetter } from '../../types/signs';
import { SignIllustration } from '../../components/SignIllustration';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Printer,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { PrintableAlphabetSheet } from './PrintableAlphabetSheet';

interface DictionaryViewProps {
  onPracticeLetter: (letter: string) => void;
  onAnnounce: (message: string) => void;
}

export const DictionaryView: React.FC<DictionaryViewProps> = ({ onPracticeLetter, onAnnounce }) => {
  const [selectedCategory, setSelectedCategory] = useState<SignCategory | 'todas'>('todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeLetter, setActiveLetter] = useState<SignLetter>(DACTYLOLOGY_ALPHABET[0]);

  const filteredLetters = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return DACTYLOLOGY_ALPHABET.filter(sign => {
      const matchesCategory = selectedCategory === 'todas' || sign.category === selectedCategory;
      const matchesSearch =
        !term ||
        sign.letter.toLowerCase().includes(term) ||
        sign.name.toLowerCase().includes(term) ||
        sign.description.toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [searchTerm, selectedCategory]);

  const handleSelect = (sign: SignLetter) => {
    setActiveLetter(sign);
    onAnnounce(`Letra ${sign.letter} seleccionada. ${sign.name}.`);
  };

  const countSuffix = filteredLetters.length === 1 ? 'letra' : 'letras';
  const countContext =
    selectedCategory === 'todas' && !searchTerm.trim() ? 'disponibles' : 'encontradas';

  const heroTargetLetter = activeLetter.visualOnly ? 'A' : activeLetter.letter;

  return (
    <section
      id="view-dictionary"
      role="tabpanel"
      aria-labelledby="tab-dictionary"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 print:max-w-none print:p-0 print:space-y-0"
    >
      <div className="space-y-8 print:hidden">
        {/* Héroe corto */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <h1 className="font-display text-4xl sm:text-[48px] lg:text-[54px] font-extrabold tracking-[-0.02em] leading-[1.06] text-text">
              Aprende el alfabeto manual, una letra a la vez.
            </h1>
            <p className="text-body text-text-muted">
              26 letras ASL con guía de postura y errores frecuentes. Practica con tu cámara cuando
              quieras.
            </p>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onPracticeLetter(heroTargetLetter)}
              className="min-h-[48px] px-7 py-3 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent font-semibold text-label-md inline-flex items-center justify-center gap-2 transition-colors duration-200"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Practicar con mi cámara</span>
            </button>
            <span className="inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-surface border border-border text-label text-text-muted">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>Tu video nunca sale de tu dispositivo</span>
            </span>
          </div>
        </div>

        {/* Filtros y búsqueda */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Filtrar por categoría"
            >
              {(
                [
                  { value: 'todas', label: 'Todas' },
                  { value: 'vocal', label: 'Vocales' },
                  { value: 'consonante', label: 'Consonantes' },
                ] as const
              ).map(cat => {
                const pressed = selectedCategory === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setSelectedCategory(cat.value)}
                    className={`min-h-[44px] px-4 py-2 rounded-full border text-label-md font-semibold transition-colors duration-200 ${
                      pressed
                        ? 'bg-accent text-on-accent border-accent'
                        : 'bg-surface border-border-strong text-text-soft hover:text-text hover:border-accent-text'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none sm:w-64">
                <Search
                  className="w-4 h-4 text-text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <label className="sr-only" htmlFor="dict-search">
                  Buscar letra, nombre o descripción
                </label>
                <input
                  id="dict-search"
                  type="search"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Buscar letra (A, B, V, L)…"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full min-h-[44px] pl-11 pr-4 py-2 rounded-full bg-elevated border border-border-strong text-label-md text-text placeholder:text-text-muted focus-visible:border-accent-text transition-colors duration-200"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  const urls = Array.from(
                    new Set(
                      DACTYLOLOGY_ALPHABET.map(sign =>
                        sign.letter === 'J'
                          ? '/signs/i.svg'
                          : sign.letter === 'Z'
                            ? '/signs/d.svg'
                            : sign.imagePath
                      )
                    )
                  );
                  void Promise.all(
                    urls.map(
                      url =>
                        new Promise<void>(resolve => {
                          const img = new Image();
                          img.onload = () => resolve();
                          img.onerror = () => resolve();
                          img.src = url;
                          if (img.complete) resolve();
                        })
                    )
                  ).finally(() => {
                    window.print();
                  });
                }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-surface border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center justify-center gap-2 transition-colors duration-200 shrink-0"
              >
                <Printer className="w-4 h-4 text-accent-text" aria-hidden="true" />
                <span>Imprimir alfabeto</span>
              </button>
            </div>
          </div>

          <p className="text-label-md text-text-muted" role="status" aria-live="polite">
            {filteredLetters.length} {countSuffix} {countContext}.
          </p>
        </div>

        {/* Rejilla de 6 columnas + Panel de detalle */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-7">
            {filteredLetters.length > 0 ? (
              <div
                className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3"
                aria-label="Catálogo de letras"
              >
                {filteredLetters.map(sign => {
                  const isSelected = activeLetter.id === sign.id;
                  return (
                    <button
                      key={sign.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelect(sign)}
                      className={`min-h-[96px] rounded-card border p-3 flex flex-col items-center justify-center gap-1 transition-colors duration-200 ${
                        isSelected
                          ? 'bg-accent text-on-accent border-accent'
                          : 'bg-surface border-border text-text hover:bg-elevated hover:border-border-strong'
                      }`}
                    >
                      <span className="font-display text-3xl font-extrabold leading-none">
                        <span className="sr-only">Letra </span>
                        {sign.letter}
                      </span>
                      {sign.visualOnly && (
                        <span
                          className={`text-label font-medium ${
                            isSelected ? 'text-on-accent' : 'text-text-muted'
                          }`}
                        >
                          {sign.movement ? '~ Consulta' : 'Consulta'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-panel border border-border bg-surface p-8 text-center space-y-3">
                <p className="text-body text-text-soft">
                  No hay letras que coincidan con tu búsqueda.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('todas');
                    setSearchTerm('');
                  }}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text transition-colors duration-200"
                >
                  Mostrar las 26 letras
                </button>
              </div>
            )}
          </div>

          {/* Panel de detalle a la derecha */}
          <article
            aria-labelledby="detail-title"
            className="lg:col-span-5 rounded-panel bg-surface border border-border p-6 space-y-5 lg:sticky lg:top-24"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <span
                  aria-hidden="true"
                  className="font-display text-5xl font-extrabold leading-none text-accent-text"
                >
                  {activeLetter.letter}
                </span>
                <div>
                  <h2 id="detail-title" className="font-display text-xl font-bold text-text">
                    {activeLetter.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="px-3 py-0.5 rounded-full bg-elevated border border-border text-label font-medium text-text-soft capitalize">
                      {activeLetter.category}
                    </span>
                    <span className="px-3 py-0.5 rounded-full bg-elevated border border-border text-label font-medium text-text-soft">
                      {activeLetter.difficulty}
                    </span>
                    {activeLetter.visualOnly && (
                      <span className="px-3 py-0.5 rounded-full bg-elevated border border-border text-label font-medium text-text-muted">
                        Solo consulta
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <SignIllustration sign={activeLetter} size="lg" />

            <p className="text-body text-text-soft leading-relaxed">{activeLetter.description}</p>

            {activeLetter.movement && (
              <div className="rounded-card bg-elevated border border-border p-4 space-y-1">
                <h3 className="font-display text-label-md font-bold text-accent-text">
                  Movimiento que completa la seña
                </h3>
                <p className="text-label-md text-text-soft leading-relaxed">
                  {activeLetter.movement}
                </p>
              </div>
            )}

            {/* Detalles anatómicos */}
            <div className="space-y-2">
              <h3 className="font-display text-label-md font-bold text-text flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>Detalles anatómicos</span>
              </h3>
              <ul className="space-y-1.5">
                {activeLetter.anatomicalTips.map((tip, idx) => (
                  <li key={idx} className="text-label-md text-text-soft flex items-start gap-2">
                    <span className="text-accent-text font-bold" aria-hidden="true">
                      ·
                    </span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Bloque coral: Evita este error */}
            <div className="rounded-card bg-danger-surface border border-danger/30 p-4 space-y-2">
              <h3 className="font-display text-label-md font-bold text-danger flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-danger-icon shrink-0" aria-hidden="true" />
                <span>Evita este error</span>
              </h3>
              <ul className="space-y-1">
                {activeLetter.commonMistakes.map((mistake, idx) => (
                  <li key={idx} className="text-label-md text-danger-text leading-relaxed">
                    {mistake}
                  </li>
                ))}
              </ul>
            </div>

            {/* Tabla de dedos legible */}
            <table className="w-full text-label-md border-t border-border">
              <caption className="sr-only">
                Rasgos visuales de la letra {activeLetter.letter}
              </caption>
              <tbody className="divide-y divide-border">
                {(
                  [
                    ['Pulgar', activeLetter.visualFeatures.thumb],
                    ['Índice', activeLetter.visualFeatures.index],
                    ['Medio', activeLetter.visualFeatures.middle],
                    ['Anular', activeLetter.visualFeatures.ring],
                    ['Meñique', activeLetter.visualFeatures.pinky],
                  ] as const
                ).map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row" className="py-2 text-left font-medium text-text-muted w-24">
                      {label}
                    </th>
                    <td className="py-2 text-text-soft">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {activeLetter.visualOnly ? (
              <p className="rounded-card bg-elevated border border-border p-3.5 text-label-md text-text-muted text-center">
                Esta ficha es solo consulta visual. J, K, Q, X y Z no forman parte de las 21 letras
                evaluadas con cámara.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => onPracticeLetter(activeLetter.letter)}
                className="w-full min-h-[48px] px-6 py-3 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent font-semibold text-label-md inline-flex items-center justify-center gap-2 transition-colors duration-200"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>Practicar «{activeLetter.letter}» con la cámara</span>
              </button>
            )}
          </article>
        </div>

        {/* Acordeón discreto "Cómo funciona" con el contenido movido del héroe */}
        <details className="rounded-panel bg-surface border border-border p-5 group">
          <summary className="min-h-[44px] flex items-center justify-between gap-4 cursor-pointer list-none font-display text-lg font-bold text-text">
            <span>Cómo funciona el catálogo y el reconocimiento</span>
            <ChevronDown
              className="w-5 h-5 text-text-muted transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="pt-4 mt-4 border-t border-border grid grid-cols-1 md:grid-cols-3 gap-5 text-label-md text-text-soft">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-text">1. Calibra tu mano</h3>
              <p>
                Al activar la cámara en Academia o Transcriptor, muestra tu palma abierta para medir
                proporciones locales sin guardar imágenes ni videos.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-text">2. Alcance del alfabeto</h3>
              <p>
                21 letras estáticas ASL se evalúan en tiempo real mediante geometría normalizada. J,
                K, Q, X y Z se incluyen como consulta visual (J y Z muestran su recorrido).
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-text">3. Criterio conservador</h3>
              <p>
                Las posturas ambiguas se rechazan para evitar falsos aciertos. El objetivo nunca
                fuerza la letra detectada.
              </p>
            </div>
          </div>
        </details>
      </div>

      <PrintableAlphabetSheet />
    </section>
  );
};
