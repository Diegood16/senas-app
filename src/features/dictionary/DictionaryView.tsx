import React, { useMemo, useState } from 'react';
import { DACTYLOLOGY_ALPHABET } from '../../data/alphabetData';
import { SignCategory, SignLetter } from '../../types/signs';
import { Camera, CheckCircle2, AlertTriangle, Search, Sparkles } from 'lucide-react';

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

  return (
    <section
      id="view-dictionary"
      role="tabpanel"
      aria-labelledby="tab-dictionary"
      className="max-w-7xl mx-auto px-4 py-8"
    >
      <div className="bg-slate-800/70 border border-slate-700 rounded-3xl p-6 md:p-8 mb-8 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-400 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Guía visual ilustrada</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-white mb-2">
              Diccionario dactilológico
            </h1>
            <p className="text-slate-300 text-sm md:text-base leading-relaxed">
              Explora las 26 letras de consulta del alfabeto manual ASL, revisa la postura de la
              mano, los consejos anatómicos y los errores frecuentes. Las 21 letras habilitadas para
              reconocimiento se practican con la cámara; J, K, Q, X y Z son solo consulta visual.
            </p>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
            {!activeLetter.visualOnly ? (
              <button
                type="button"
                onClick={() => onPracticeLetter(activeLetter.letter)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-semibold text-sm shadow-lg transition"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>Practicar «{activeLetter.letter}» en Academia</span>
              </button>
            ) : (
              <span className="text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-3 py-2 rounded-xl text-center">
                Solo consulta visual: esta letra no tiene práctica con cámara.
              </span>
            )}
            <span className="text-xs text-slate-400 text-center sm:text-right">
              La cámara se activa solo cuando tú lo pides.
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
        <div
          className="flex items-center bg-slate-800/80 p-1 rounded-xl border border-slate-700 w-full sm:w-auto"
          role="group"
          aria-label="Filtrar por categoría"
        >
          {(['todas', 'vocal', 'consonante'] as const).map(cat => (
            <button
              key={cat}
              type="button"
              aria-pressed={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
              className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs md:text-sm font-medium transition ${
                selectedCategory === cat
                  ? 'bg-sky-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {cat === 'todas' ? 'Todas las señas' : cat === 'vocal' ? 'Vocales' : 'Consonantes'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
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
            className="w-full pl-10 pr-4 py-2 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 transition"
          />
        </div>
      </div>

      <p className="text-xs text-slate-400 mb-6" role="status" aria-live="polite">
        {filteredLetters.length} {countSuffix} {countContext}.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7">
          {filteredLetters.length > 0 ? (
            <div
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5"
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
                    className={`flex flex-col items-center justify-between p-3.5 rounded-2xl border transition relative ${
                      isSelected
                        ? 'bg-sky-500/15 border-sky-400 ring-2 ring-sky-500/40 shadow-xl'
                        : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 hover:border-slate-600 text-slate-300'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-2.5 left-2.5 w-7 h-7 rounded-lg bg-slate-900/90 border border-slate-700 text-sm font-black text-white flex items-center justify-center"
                    >
                      {sign.letter}
                    </span>

                    <div className="w-24 h-24 my-2 flex items-center justify-center bg-white rounded-2xl p-2.5 shadow-md">
                      <img
                        src={sign.imagePath}
                        alt=""
                        className="w-full h-full object-contain"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>

                    <span className="text-xs font-semibold text-slate-300">{sign.name}</span>
                    {sign.visualOnly && (
                      <span className="mt-1 text-[11px] font-semibold text-amber-300">
                        {sign.movement ? '~ Consulta' : 'Consulta'}
                      </span>
                    )}
                    <span className="sr-only">{sign.description}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-700 bg-slate-800/60 p-8 text-center text-sm text-slate-300">
              No hay letras que coincidan con la búsqueda o el filtro. Prueba con otra letra o
              cambia la categoría.
            </div>
          )}
        </div>

        <article
          aria-labelledby="detail-title"
          className="lg:col-span-5 bg-slate-800/80 border border-slate-700 rounded-3xl p-6 lg:p-8 shadow-xl sticky top-24 space-y-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="w-12 h-12 rounded-2xl bg-sky-500 flex items-center justify-center text-2xl font-black text-white shadow-md"
              >
                {activeLetter.letter}
              </span>
              <div>
                <h2 id="detail-title" className="text-xl font-bold text-white">
                  {activeLetter.name}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-slate-700 text-slate-200 capitalize">
                    {activeLetter.category} · {activeLetter.difficulty}
                  </span>
                  {activeLetter.visualOnly && (
                    <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      Solo consulta visual
                    </span>
                  )}
                </div>
              </div>
            </div>

            {!activeLetter.visualOnly && (
              <button
                type="button"
                onClick={() => onPracticeLetter(activeLetter.letter)}
                title="Practicar esta letra en Academia"
                aria-label={`Practicar la letra ${activeLetter.letter} en Academia`}
                className="p-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white shadow-md transition"
              >
                <Camera className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <figure className="bg-white border border-slate-200 rounded-3xl p-6 flex flex-col items-center justify-center">
            <div className="w-48 h-48 md:w-56 md:h-56 flex items-center justify-center">
              <img
                src={activeLetter.imagePath}
                alt={`Ilustración de referencia ASL para la letra ${activeLetter.letter}`}
                className="w-full h-full object-contain"
              />
            </div>
            <figcaption className="text-center text-xs text-slate-700 mt-3 font-medium">
              {activeLetter.movement
                ? 'La imagen fija muestra la postura inicial; completa el movimiento descrito abajo.'
                : 'Referencia visual ASL. No es LSCh ni reconocimiento automático.'}
            </figcaption>
          </figure>

          <p className="text-sm text-slate-200 leading-relaxed">{activeLetter.description}</p>

          {activeLetter.movement && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-1">
              <h3 className="text-xs uppercase tracking-wider font-bold text-amber-300">
                Movimiento que completa la letra
              </h3>
              <p className="text-xs text-slate-200 leading-relaxed">{activeLetter.movement}</p>
            </div>
          )}

          <div>
            <h3 className="text-xs uppercase tracking-wider font-bold text-sky-400 flex items-center gap-1.5 mb-2.5">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Detalles anatómicos</span>
            </h3>
            <ul className="space-y-1.5">
              {activeLetter.anatomicalTips.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 mt-1.5 shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs uppercase tracking-wider font-bold text-amber-400 flex items-center gap-1.5 mb-2.5">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              <span>Evita este error</span>
            </h3>
            <ul className="space-y-1.5">
              {activeLetter.commonMistakes.map((mistake, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <span>{mistake}</span>
                </li>
              ))}
            </ul>
          </div>

          <table className="w-full text-xs border-t border-slate-700/70">
            <caption className="sr-only">Rasgos visuales de la letra {activeLetter.letter}</caption>
            <tbody className="divide-y divide-slate-700/50">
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
                  <th scope="row" className="py-1.5 text-left font-semibold text-slate-400 w-24">
                    {label}
                  </th>
                  <td className="py-1.5 text-slate-200">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {activeLetter.visualOnly ? (
            <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 text-center">
              Esta ficha es solo consulta visual. Elige una de las 21 letras habilitadas para
              practicar con la cámara.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => onPracticeLetter(activeLetter.letter)}
              className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-semibold text-sm shadow-lg transition"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Poner en práctica «{activeLetter.letter}» con la cámara</span>
            </button>
          )}
        </article>
      </div>
    </section>
  );
};
