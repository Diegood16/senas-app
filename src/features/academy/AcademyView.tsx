import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { CameraStage } from '../../components/CameraStage';
import { SignIllustration } from '../../components/SignIllustration';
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
  ChevronDown,
  Download,
  Flame,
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

function readCssHex(variable: string): string | null {
  if (typeof document === 'undefined') return null;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  if (!raw) return null;
  const parts = raw.split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return '#' + parts.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

const DetectionRingBadge: React.FC<{
  letter: string | null;
  progress: number;
  isSuccess: boolean;
}> = ({ letter, progress, isSuccess }) => {
  const value = isSuccess ? 100 : Math.max(0, Math.min(100, progress));
  const size = 56;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (value / 100) * circumference;

  return (
    <div
      role="progressbar"
      aria-label="Progreso de confirmación de la letra"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className="flex items-center gap-3 rounded-card bg-surface/95 border border-border px-4 py-3"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-border"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className={
            isSuccess
              ? 'text-success transition-all duration-150'
              : 'text-accent transition-all duration-150'
          }
        />
      </svg>
      <div className="min-w-[82px]">
        <span className="block text-label text-text-muted">Detectando</span>
        <span className="block font-display text-3xl font-extrabold leading-none text-text">
          {letter || '—'}
        </span>
      </div>
    </div>
  );
};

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
  const lastDetectedRef = useRef<string | null>(null);
  const lastHoldProgressRef = useRef<number>(0);
  const lastHintRef = useRef<string>('Activa la cámara para comenzar a practicar.');

  const updateDetectionState = useCallback(
    (nextLetter: string | null, nextProgress: number, nextHint: string) => {
      const rounded = Math.round(nextProgress);
      if (lastDetectedRef.current !== nextLetter) {
        lastDetectedRef.current = nextLetter;
        setDetectedLetter(nextLetter);
      }
      if (lastHoldProgressRef.current !== rounded) {
        lastHoldProgressRef.current = rounded;
        setHoldProgress(rounded);
      }
      if (lastHintRef.current !== nextHint) {
        lastHintRef.current = nextHint;
        setHint(nextHint);
      }
    },
    []
  );

  const targetSign = RECOGNIZED_ALPHABET[currentLetterIdx];

  const resetEvaluation = useCallback((nextHint?: string) => {
    if (successTimerRef.current !== null) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
    successLockRef.current = false;
    samplesRef.current = new RecognitionSamples();
    holdEngineRef.current.reset();
    lastHoldProgressRef.current = 0;
    lastDetectedRef.current = null;
    setHoldProgress(0);
    setIsSuccess(false);
    setDetectedLetter(null);
    setSampleMessage('');
    if (nextHint) {
      lastHintRef.current = nextHint;
      setHint(nextHint);
    }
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
      const tokenColors = ['--accent', '--success', '--text']
        .map(readCssHex)
        .filter((color): color is string => Boolean(color));
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
        ...(tokenColors.length > 0 ? { colors: tokenColors } : {}),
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
        const state = holdEngineRef.current.process(
          null,
          targetSign.letter,
          now,
          settings.holdTimeMs || 800
        );
        const hints: Partial<Record<CameraTrackingState, string>> = {
          calibrating: 'Completa el escaneo general de la mano para empezar.',
          'poor-quality': 'Seguimiento insuficiente. Revisa el encuadre y la iluminación.',
          absent: 'Coloca tu mano dentro del encuadre.',
        };
        updateDetectionState(
          null,
          state.progress,
          hints[tracking] || 'Muestra tu mano frente a la cámara.'
        );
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
        const state = holdEngineRef.current.process(
          result.letter || null,
          targetSign.letter,
          now,
          settings.holdTimeMs || 800
        );
        updateDetectionState(result.letter || null, state.progress, result.hint);
        if (state.confirmed && !isSuccess) {
          triggerSuccessCelebration();
        }
      } else {
        const state = holdEngineRef.current.process(
          null,
          targetSign.letter,
          now,
          settings.holdTimeMs || 800
        );
        updateDetectionState(
          null,
          state.progress,
          'No se pudo medir la postura. Revisa el encuadre y la iluminación.'
        );
      }
    },
    [
      isSuccess,
      settings.handDominance,
      settings.holdTimeMs,
      targetSign.letter,
      triggerSuccessCelebration,
      updateDetectionState,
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
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6"
    >
      {/* Cabecera de Academia */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <h1 className="font-display text-4xl sm:text-[48px] lg:text-[54px] font-extrabold tracking-[-0.02em] leading-[1.06] text-text">
            Practica la postura con evaluación real.
          </h1>
          <p className="text-body text-text-muted">
            Elige una letra, activa la cámara y mantén la seña hasta completar el anillo.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToDictionary}
          className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center gap-2 transition-colors duration-200 self-start md:self-auto shrink-0"
        >
          <BookOpen className="w-4 h-4 text-accent-text" aria-hidden="true" />
          <span>Revisar el diccionario</span>
        </button>
      </div>

      {/* Layout principal: Cámara protagonista a la izquierda + Objetivo a la derecha */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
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
            overlayBadge={
              <DetectionRingBadge
                letter={detectedLetter}
                progress={holdProgress}
                isSuccess={isSuccess}
              />
            }
            ariaLabel="Cámara de Academia"
          />

          {/* Retroalimentación accesible debajo de la cámara */}
          <div
            className={`rounded-card border p-4 space-y-3 transition-colors duration-200 ${
              isSuccess ? 'bg-success-surface border-success/40' : 'bg-surface border-border'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-label-md font-semibold text-text-muted">
                Estado de la detección
              </span>
              {detectedLetter && !isSuccess && (
                <span className="px-3 py-0.5 rounded-full bg-elevated border border-border text-label-md font-semibold text-text">
                  Detectada: <strong className="text-accent-text">{detectedLetter}</strong>
                </span>
              )}
            </div>

            <p
              role="status"
              aria-live="polite"
              className="text-body font-semibold text-text flex items-center gap-2"
            >
              {isSuccess ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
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
              className="w-full h-2.5 bg-border rounded-full overflow-hidden"
            >
              <div
                className={`h-full transition-all duration-100 ${
                  isSuccess ? 'bg-success' : 'bg-accent'
                }`}
                style={{ width: `${isSuccess ? 100 : holdProgress}%` }}
              />
            </div>
          </div>

          {/* 4 métricas legibles debajo */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Progreso de la sesión">
            <div className="rounded-card bg-surface border border-border p-4 space-y-1">
              <div className="flex items-center justify-between text-label-md text-text-muted">
                <span>Puntos</span>
                <Trophy className="w-4 h-4 text-accent-text" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-text">{score}</p>
            </div>

            <div className="rounded-card bg-surface border border-border p-4 space-y-1">
              <div className="flex items-center justify-between text-label-md text-text-muted">
                <span>Racha</span>
                <Flame className="w-4 h-4 text-accent-text" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-text">{streak}</p>
            </div>

            <div className="rounded-card bg-surface border border-border p-4 space-y-1">
              <div className="flex items-center justify-between text-label-md text-text-muted">
                <span>Mejor racha</span>
                <Sparkles className="w-4 h-4 text-accent-text" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-text">{bestStreak}</p>
            </div>

            <div className="rounded-card bg-surface border border-border p-4 space-y-1">
              <div className="flex items-center justify-between text-label-md text-text-muted">
                <span>Dominadas</span>
                <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-text">
                {completedList.length}
                <span className="text-label-md font-semibold text-text-muted">
                  {' '}
                  / {RECOGNIZED_ALPHABET.length}
                </span>
              </p>
            </div>
          </div>

          {isResearchMode && (
            <div className="rounded-card border border-border-strong bg-surface p-4 text-label-md text-text-soft space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display font-bold text-accent-text">
                  Modo investigación local (?investigacion=1)
                </span>
                <button
                  type="button"
                  onClick={handleSaveSample}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center gap-2 transition-colors duration-200"
                >
                  <Download className="w-4 h-4 text-accent-text" aria-hidden="true" />
                  <span>Guardar muestra del intento</span>
                </button>
              </div>
              <p className="text-label-md text-text-muted leading-relaxed">
                Guarda en tu equipo un archivo JSON con los últimos 3 segundos de coordenadas de
                puntos, mano activa, perfil de calibración y letra objetivo. No incluye fotos ni
                video, y la descarga es estrictamente local: nunca se envía a ningún servidor.
              </p>
              {sampleMessage && (
                <p role="status" aria-live="polite" className="text-label-md text-accent-text">
                  {sampleMessage}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Panel lateral de letra objetivo */}
        <aside
          aria-labelledby="academy-target-heading"
          className="lg:col-span-5 rounded-panel bg-surface border border-border p-6 space-y-6"
        >
          <div className="flex items-start gap-4">
            <SignIllustration
              sign={targetSign}
              size="sm"
              showReplay={false}
              alt={`Ilustración de referencia ASL para la letra ${targetSign.letter}`}
            />

            <div className="flex-1 min-w-0 space-y-1.5">
              <span
                id="academy-target-heading"
                className="block text-label-md font-medium text-text-muted"
              >
                Objetivo del nivel
              </span>
              <h2 className="font-display text-3xl font-extrabold text-text">{targetSign.name}</h2>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentLetterIdx(
                      prev => (prev - 1 + RECOGNIZED_ALPHABET.length) % RECOGNIZED_ALPHABET.length
                    )
                  }
                  title="Letra anterior"
                  aria-label="Letra anterior"
                  className="w-11 h-11 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-text inline-flex items-center justify-center transition-colors duration-200"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentLetterIdx(prev => (prev + 1) % RECOGNIZED_ALPHABET.length)
                  }
                  title="Siguiente letra"
                  aria-label="Siguiente letra"
                  className="w-11 h-11 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-text inline-flex items-center justify-center transition-colors duration-200"
                >
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              aria-expanded={showTips}
              onClick={() => setShowTips(prev => !prev)}
              className="min-h-[44px] w-full flex items-center justify-between gap-2 text-label-md font-semibold text-text hover:text-accent-text transition-colors duration-200"
            >
              <span>{showTips ? 'Ocultar pistas anatómicas' : 'Mostrar pistas anatómicas'}</span>
              <ChevronDown
                className={`w-4 h-4 text-text-muted transition-transform duration-200 ${
                  showTips ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {showTips && (
              <ul className="space-y-1.5 rounded-card bg-elevated border border-border p-4">
                {targetSign.anatomicalTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-label-md text-text-soft">
                    <span className="text-accent-text font-bold" aria-hidden="true">
                      ·
                    </span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2.5">
            <span
              id="academy-picker-label"
              className="block text-label-md font-medium text-text-muted"
            >
              Saltar a otra letra
            </span>
            <div
              role="group"
              aria-labelledby="academy-picker-label"
              className="grid grid-cols-6 gap-2"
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
                    className={`min-h-[44px] rounded-xl font-display text-label-md font-bold transition-colors duration-200 flex items-center justify-center border ${
                      isSelected
                        ? 'bg-accent text-on-accent border-accent'
                        : isDone
                          ? 'bg-success-surface text-success border-success/40'
                          : 'bg-elevated text-text border-border hover:border-border-strong'
                    }`}
                  >
                    {s.letter}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-label text-text-muted leading-relaxed">
            La letra objetivo solo orienta las ayudas. Una postura ambigua se rechaza; nunca se
            fuerza a partir del objetivo.
          </p>
        </aside>
      </div>
    </section>
  );
};
