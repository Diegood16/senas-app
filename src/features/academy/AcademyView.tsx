import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { CameraStage } from '../../components/CameraStage';
import { RECOGNIZED_ALPHABET } from '../../data/alphabetData';
import {
  GestureClassifier,
  PoseHoldEngine,
  RecognitionSamples,
  getCalibration,
} from '../../lib/classifier';
import { Haptics } from '../../lib/accessibility/haptics';
import { TextToSpeechHelper } from '../../lib/accessibility/speech';
import { downloadTextFile } from '../../lib/utils/download';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { GameSettings } from '../../types/game';
import { CameraTrackingState, HandLandmarks } from '../../types/vision';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  Flame,
  HelpCircle,
  Sparkles,
  Trophy,
} from 'lucide-react';

interface AcademyViewProps {
  initialLetter?: string;
  settings: GameSettings;
  isResearchMode: boolean;
  onGoToDictionary: () => void;
  onAnnounce: (message: string) => void;
}

export const AcademyView: React.FC<AcademyViewProps> = ({
  initialLetter = 'A',
  settings,
  isResearchMode,
  onGoToDictionary,
  onAnnounce,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const [currentLetterIdx, setCurrentLetterIdx] = useState(() => {
    const idx = RECOGNIZED_ALPHABET.findIndex(s => s.letter === initialLetter);
    return idx >= 0 ? idx : 0;
  });

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [completedList, setCompletedList] = useState<string[]>([]);

  const [detectedLetter, setDetectedLetter] = useState<string | null>(null);
  const [hint, setHint] = useState('Activa la cámara para comenzar a practicar.');
  const [holdProgress, setHoldProgress] = useState(0);
  const [isSuccess, setIsSuccess] = useState(false);
  const [showTips, setShowTips] = useState(true);
  const [sampleMessage, setSampleMessage] = useState('');

  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const successLockRef = useRef(false);
  const holdEngineRef = useRef(new PoseHoldEngine());
  const samplesRef = useRef(new RecognitionSamples());

  const targetSign = RECOGNIZED_ALPHABET[currentLetterIdx];

  const resetEvaluation = useCallback((nextHint?: string) => {
    if (successTimerRef.current !== null) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
    successLockRef.current = false;
    samplesRef.current = new RecognitionSamples();
    holdEngineRef.current.reset();
    setHoldProgress(0);
    setIsSuccess(false);
    setDetectedLetter(null);
    setSampleMessage('');
    if (nextHint) setHint(nextHint);
  }, []);

  useEffect(() => {
    resetEvaluation();
  }, [currentLetterIdx, settings.handDominance, resetEvaluation]);

  useEffect(() => {
    return () => {
      if (successTimerRef.current !== null) clearTimeout(successTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const idx = RECOGNIZED_ALPHABET.findIndex(s => s.letter === initialLetter);
    if (idx >= 0) {
      setCurrentLetterIdx(idx);
    }
  }, [initialLetter]);

  const triggerSuccessCelebration = useCallback(() => {
    if (successLockRef.current) return;
    successLockRef.current = true;
    setIsSuccess(true);
    setHoldProgress(100);

    const gained = 100 + streak * 20;
    const nextStreak = streak + 1;
    setScore(prev => prev + gained);
    setStreak(nextStreak);
    setBestStreak(prev => Math.max(prev, nextStreak));

    setCompletedList(prev =>
      prev.includes(targetSign.letter) ? prev : [...prev, targetSign.letter]
    );

    Haptics.success(settings.vibrationEnabled);
    if (settings.speechEnabled) {
      TextToSpeechHelper.speak(`¡Excelente! Letra ${targetSign.letter} completada.`);
    }

    if (!prefersReducedMotion) {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#38bdf8', '#818cf8', '#34d399', '#fcd34d'],
      });
    }

    onAnnounce(
      `Letra ${targetSign.letter} completada. Más ${gained} puntos. Racha de ${nextStreak}.`
    );

    successTimerRef.current = setTimeout(() => {
      setCurrentLetterIdx(prev => (prev + 1) % RECOGNIZED_ALPHABET.length);
    }, 1400);
  }, [
    onAnnounce,
    prefersReducedMotion,
    settings.speechEnabled,
    settings.vibrationEnabled,
    streak,
    targetSign.letter,
  ]);

  const handleLandmarks = useCallback(
    (landmarks: HandLandmarks | null, tracking: CameraTrackingState) => {
      if (successLockRef.current) return;
      const now = performance.now();

      if (!landmarks) {
        samplesRef.current.add(now, null, null, { tracking });
        setDetectedLetter(null);
        const state = holdEngineRef.current.process(
          null,
          targetSign.letter,
          now,
          settings.holdTimeMs || 800
        );
        setHoldProgress(state.progress);
        const hints: Partial<Record<CameraTrackingState, string>> = {
          calibrating: 'Completa el escaneo general de la mano para empezar.',
          'poor-quality': 'Seguimiento insuficiente. Revisa el encuadre y la iluminación.',
          absent: 'Coloca tu mano dentro del encuadre.',
        };
        setHint(hints[tracking] || 'Muestra tu mano frente a la cámara.');
        return;
      }

      const isMirrored = settings.handDominance === 'Right';
      const result = GestureClassifier.classify(
        landmarks,
        isMirrored,
        targetSign.letter,
        getCalibration(isMirrored)
      );
      samplesRef.current.add(now, landmarks, result?.letter || null, { tracking });

      if (result) {
        setDetectedLetter(result.letter || null);
        setHint(result.hint);
        const state = holdEngineRef.current.process(
          result.letter || null,
          targetSign.letter,
          now,
          settings.holdTimeMs || 800
        );
        setHoldProgress(state.progress);
        if (state.confirmed && !isSuccess) {
          triggerSuccessCelebration();
        }
      } else {
        setDetectedLetter(null);
        const state = holdEngineRef.current.process(
          null,
          targetSign.letter,
          now,
          settings.holdTimeMs || 800
        );
        setHoldProgress(state.progress);
        setHint('No se pudo medir la postura. Revisa el encuadre y la iluminación.');
      }
    },
    [
      isSuccess,
      settings.handDominance,
      settings.holdTimeMs,
      targetSign.letter,
      triggerSuccessCelebration,
    ]
  );

  const handleSaveSample = () => {
    const isMirrored = settings.handDominance === 'Right';
    const json = samplesRef.current.snapshot(
      targetSign.letter,
      settings.handDominance,
      getCalibration(isMirrored)
    );
    if (!json) {
      setSampleMessage(
        'No hay medidas de una mano completa en los últimos segundos. Activa la cámara, completa el escaneo y muestra la mano.'
      );
      return;
    }
    downloadTextFile(`intento-${targetSign.letter.toLowerCase()}.json`, json);
    const msg = 'Muestra guardada en tu equipo. Nunca se envía a ningún servidor.';
    setSampleMessage(msg);
    onAnnounce(msg);
  };

  return (
    <section
      id="view-academy"
      role="tabpanel"
      aria-labelledby="tab-academy"
      className="max-w-7xl mx-auto px-4 py-8"
    >
      <div className="bg-slate-800/70 border border-slate-700 rounded-3xl p-6 md:p-8 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl md:text-3xl font-extrabold text-white mb-2">
            Practica la postura con evaluación real
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Elige una letra, activa la cámara y mantén la seña hasta completar la barra. El objetivo
            orienta las ayudas, pero la letra reconocida se calcula siempre con las reglas
            geométricas y nunca se fuerza a partir del objetivo.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToDictionary}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition shrink-0"
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          <span>Revisar el diccionario</span>
        </button>
      </div>

      <div
        className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6"
        aria-label="Progreso de la sesión"
      >
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
            <Trophy className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              Puntos
            </span>
            <p className="text-xl font-black text-white">{score}</p>
          </div>
        </div>

        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center">
            <Flame className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              Racha actual
            </span>
            <p className="text-xl font-black text-white">
              {streak} <span className="text-xs font-semibold text-slate-400">seguidas</span>
            </p>
          </div>
        </div>

        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              Mejor racha
            </span>
            <p className="text-xl font-black text-white">{bestStreak}</p>
          </div>
        </div>

        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              Dominadas
            </span>
            <p className="text-xl font-black text-white">
              {completedList.length} / {RECOGNIZED_ALPHABET.length}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <CameraStage
            isMirrored={settings.handDominance === 'Right'}
            onLandmarksDetected={handleLandmarks}
            onRecalibrate={() =>
              resetEvaluation(
                'Calibración reiniciada. Muestra la palma abierta y mantén la mano quieta.'
              )
            }
            onStop={() =>
              resetEvaluation('Cámara detenida. Actívala de nuevo para seguir practicando.')
            }
            onAnnounce={onAnnounce}
            ariaLabel="Cámara de Academia"
          />

          <div
            className={`p-4 rounded-2xl border transition ${
              isSuccess
                ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                : holdProgress > 0
                  ? 'bg-sky-950/40 border-sky-500/50 text-sky-200'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Estado de la detección
              </span>
              {detectedLetter && !isSuccess && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-700 text-slate-200 font-mono">
                  Letra detectada: <strong className="text-sky-400">{detectedLetter}</strong>
                </span>
              )}
            </div>

            <p
              role="status"
              aria-live="polite"
              className="text-sm font-semibold mb-3 flex items-center gap-2"
            >
              {isSuccess ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                  <span>¡Excelente! Has dominado la letra {targetSign.letter}.</span>
                </>
              ) : (
                <span>{hint}</span>
              )}
            </p>

            <div
              role="progressbar"
              aria-label="Tiempo de postura sostenida"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={isSuccess ? 100 : holdProgress}
              className="w-full h-2.5 bg-slate-700 rounded-full overflow-hidden"
            >
              <div
                className={`h-full transition-all duration-75 ${
                  isSuccess ? 'bg-emerald-400' : 'bg-sky-500'
                }`}
                style={{ width: `${isSuccess ? 100 : holdProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 mt-1.5 text-right" aria-hidden="true">
              {isSuccess ? 100 : holdProgress} %
            </p>
          </div>

          {isResearchMode && (
            <div className="rounded-2xl border border-amber-500/40 bg-slate-800/90 p-4 text-sm text-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Modo investigación local (?investigacion=1)
                </span>
                <button
                  type="button"
                  onClick={handleSaveSample}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600 transition"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Guardar muestra del intento</span>
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Guarda en tu equipo un archivo JSON con los últimos 3 segundos de coordenadas de
                puntos, mano activa, perfil de calibración y letra objetivo. No incluye fotos ni
                video, y la descarga es estrictamente local: nunca se envía a ningún servidor.
              </p>
              {sampleMessage && (
                <p role="status" aria-live="polite" className="text-xs text-sky-300">
                  {sampleMessage}
                </p>
              )}
            </div>
          )}
        </div>

        <aside
          aria-labelledby="academy-target-heading"
          className="lg:col-span-5 bg-slate-800/80 border border-slate-700 rounded-3xl p-6 lg:p-8 shadow-xl space-y-6"
        >
          <div className="flex items-center justify-between">
            <span
              id="academy-target-heading"
              className="text-xs font-bold uppercase tracking-wider text-sky-400 bg-sky-500/10 border border-sky-500/30 px-3 py-1 rounded-full"
            >
              Objetivo del nivel
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setCurrentLetterIdx(
                    prev => (prev - 1 + RECOGNIZED_ALPHABET.length) % RECOGNIZED_ALPHABET.length
                  )
                }
                title="Letra anterior"
                aria-label="Letra anterior"
                className="p-2 rounded-xl bg-slate-700 text-slate-200 hover:text-white transition"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentLetterIdx(prev => (prev + 1) % RECOGNIZED_ALPHABET.length)}
                title="Siguiente letra"
                aria-label="Siguiente letra"
                className="p-2 rounded-xl bg-slate-700 text-slate-200 hover:text-white transition"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="bg-slate-900/90 p-5 rounded-3xl border border-slate-700/80 flex flex-col sm:flex-row items-center gap-5">
            <div className="w-32 h-32 bg-white rounded-2xl p-2.5 flex items-center justify-center shrink-0">
              <img
                src={targetSign.imagePath}
                alt={`Ilustración de referencia ASL para la letra ${targetSign.letter}`}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex-1 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2.5 mb-1.5">
                <span className="w-9 h-9 rounded-xl bg-sky-500 flex items-center justify-center text-lg font-black text-white">
                  {targetSign.letter}
                </span>
                <h2 className="text-xl font-bold text-white">{targetSign.name}</h2>
              </div>
              <p className="text-xs text-slate-400 capitalize mb-2">
                {targetSign.category} · Dificultad {targetSign.difficulty}
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">{targetSign.description}</p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              aria-expanded={showTips}
              onClick={() => setShowTips(prev => !prev)}
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-white transition"
            >
              <HelpCircle className="w-4 h-4 text-sky-400" aria-hidden="true" />
              <span>{showTips ? 'Ocultar pistas anatómicas' : 'Mostrar pistas anatómicas'}</span>
            </button>

            {showTips && (
              <ul className="space-y-2 bg-slate-900/50 p-4 rounded-2xl border border-slate-700/50">
                {targetSign.anatomicalTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400 mt-1.5 shrink-0" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <span
              id="academy-picker-label"
              className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2"
            >
              Saltar a otra letra
            </span>
            <div
              role="group"
              aria-labelledby="academy-picker-label"
              className="flex flex-wrap gap-1.5"
            >
              {RECOGNIZED_ALPHABET.map((s, idx) => {
                const isSelected = idx === currentLetterIdx;
                const isDone = completedList.includes(s.letter);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    aria-label={`Letra ${s.letter}${isDone ? ', completada' : ''}${isSelected ? ', objetivo actual' : ''}`}
                    onClick={() => setCurrentLetterIdx(idx)}
                    className={`w-9 h-9 rounded-xl text-xs font-bold transition flex items-center justify-center ${
                      isSelected
                        ? 'bg-sky-500 text-white shadow-md'
                        : isDone
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700/60 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {s.letter}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-slate-400">
            La letra objetivo solo orienta las indicaciones. Una postura ambigua se rechaza; no se
            convierte en la letra pedida.
          </p>
        </aside>
      </div>
    </section>
  );
};
