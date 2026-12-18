import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CameraStage, CameraStageHandle } from '../../components/CameraStage';
import { LETTER_BY_LETTER, RECOGNIZED_ALPHABET } from '../../data/alphabetData';
import {
  GestureClassifier,
  LiveTranscriptionEngine,
  RecognitionSamples,
  getCalibration,
} from '../../lib/classifier';
import { Haptics } from '../../lib/accessibility/haptics';
import { TextToSpeechHelper } from '../../lib/accessibility/speech';
import { downloadTextFile } from '../../lib/utils/download';
import { GameSettings } from '../../types/game';
import { CameraTrackingState, HandLandmarks } from '../../types/vision';
import {
  Check,
  Copy,
  Delete,
  Download,
  Gamepad2,
  Maximize2,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Space,
  Volume2,
} from 'lucide-react';
import { FullscreenBoardDialog } from './FullscreenBoardDialog';

const paceByHand = new Map<string, number>();

interface TranscriberViewProps {
  settings: GameSettings;
  isResearchMode: boolean;
  onGoToAcademy: () => void;
  onAnnounce: (message: string) => void;
}

export const TranscriberView: React.FC<TranscriberViewProps> = ({
  settings,
  isResearchMode,
  onGoToAcademy,
  onAnnounce,
}) => {
  const [fullSentence, setFullSentence] = useState('');
  const currentWord = fullSentence.split(' ').pop() || '';
  const [candidateLetter, setCandidateLetter] = useState<string | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [lastEmittedLetter, setLastEmittedLetter] = useState<string | null>(null);
  const [recognitionHint, setRecognitionHint] = useState('Completa el escaneo y pulsa Comenzar.');
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(true);
  const [holdMs, setHoldMs] = useState(() => paceByHand.get(settings.handDominance) || 700);
  const [expectedText, setExpectedText] = useState('');
  const [sampleMessage, setSampleMessage] = useState('');
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const cameraRef = useRef<CameraStageHandle>(null);
  const boardRef = useRef<HTMLTextAreaElement>(null);
  const fullscreenBtnRef = useRef<HTMLButtonElement>(null);
  const engineRef = useRef(new LiveTranscriptionEngine(holdMs));
  const samplesRef = useRef(new RecognitionSamples(12000, 160));
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousTrackingRef = useRef<CameraTrackingState>('calibrating');
  const lastCandidateRef = useRef<string | null>(null);
  const lastHoldProgressRef = useRef<number>(0);
  const lastHintRef = useRef<string>('Completa el escaneo y pulsa Comenzar.');

  const updateDetectionUi = useCallback(
    (candidate: string | null, progress: number, nextHint: string) => {
      const rounded = Math.round(progress);
      if (lastCandidateRef.current !== candidate) {
        lastCandidateRef.current = candidate;
        setCandidateLetter(candidate);
      }
      if (lastHoldProgressRef.current !== rounded) {
        lastHoldProgressRef.current = rounded;
        setHoldProgress(rounded);
      }
      if (lastHintRef.current !== nextHint) {
        lastHintRef.current = nextHint;
        setRecognitionHint(nextHint);
      }
    },
    []
  );

  const interrupt = useCallback(() => {
    engineRef.current.interrupt();
    lastHoldProgressRef.current = 0;
    lastCandidateRef.current = null;
    setHoldProgress(0);
    setCandidateLetter(null);
  }, []);

  const handleLandmarks = useCallback(
    (landmarks: HandLandmarks | null, tracking: CameraTrackingState) => {
      const now = performance.now();
      if (tracking === 'calibrating' && previousTrackingRef.current !== 'calibrating') {
        samplesRef.current = new RecognitionSamples(12000, 160);
      }
      previousTrackingRef.current = tracking;

      const mirrored = settings.handDominance === 'Right';
      const result =
        landmarks && tracking === 'ready'
          ? GestureClassifier.classify(landmarks, mirrored, undefined, getCalibration(mirrored))
          : null;

      if (isPaused) {
        samplesRef.current.add(now, landmarks, result?.letter || null, { tracking, paused: true });
        return;
      }

      const decision = engineRef.current.process({
        letter: result?.letter || null,
        score: result?.confidence || 0,
        points: landmarks,
        tracking,
        now,
      });

      samplesRef.current.add(now, landmarks, result?.letter || null, {
        tracking,
        confirmedLetter: decision.confirmedLetter,
        paused: false,
      });

      const messages: Partial<Record<typeof decision.state, string>> = {
        calibrating: 'Completa el escaneo general antes de deletrear.',
        'poor-quality': 'Seguimiento insuficiente. Revisa el encuadre y la iluminación.',
        absent: 'Para repetir una letra, retira la mano 0,7 s; para separar palabras, 1,6 s.',
        moving: 'Ajustando la postura. Mantén los dedos quietos para confirmar.',
        held: 'Letra registrada. Cambia de postura o pulsa Repetir letra.',
        holding: 'Mantén la postura hasta completar la barra.',
        confirmed: `Letra registrada: ${decision.confirmedLetter}`,
        ambiguous: result?.hint || 'Postura ambigua o no reconocida. Ajusta la mano.',
      };
      updateDetectionUi(
        decision.candidate,
        decision.progress,
        messages[decision.state] || 'Muestra la mano frente a la cámara.'
      );

      if (decision.confirmedLetter) {
        setLastEmittedLetter(decision.confirmedLetter);
        setFullSentence(prev => prev + decision.confirmedLetter);
        Haptics.subtle(settings.vibrationEnabled);
        onAnnounce(`Letra ${decision.confirmedLetter} añadida a la pizarra.`);
      }
      if (decision.addSpace) {
        setFullSentence(prev => (prev && !prev.endsWith(' ') ? prev + ' ' : prev));
        onAnnounce('Espacio añadido entre palabras.');
      }
    },
    [isPaused, onAnnounce, settings.handDominance, settings.vibrationEnabled, updateDetectionUi]
  );

  useEffect(() => {
    const pace = paceByHand.get(settings.handDominance) || 700;
    setHoldMs(pace);
    engineRef.current = new LiveTranscriptionEngine(pace);
    samplesRef.current = new RecognitionSamples(12000, 160);
    setIsPaused(true);
    setCandidateLetter(null);
    setHoldProgress(0);
    setSampleMessage('');
    setRecognitionHint('Completa el escaneo y pulsa Comenzar.');
  }, [settings.handDominance]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      TextToSpeechHelper.stop();
    };
  }, []);

  const handleToggleRecording = () => {
    interrupt();
    if (isPaused) {
      setIsPaused(false);
      if (cameraRef.current && !cameraRef.current.isActive()) {
        void cameraRef.current.activate();
        setRecognitionHint('Activando la cámara. Completa el escaneo de la palma para deletrear.');
      } else {
        setRecognitionHint('Captura activa. Mantén cada postura hasta completar la barra.');
      }
      onAnnounce('Transcripción iniciada.');
    } else {
      setIsPaused(true);
      setRecognitionHint('Transcripción en pausa. El texto se conserva.');
      onAnnounce('Transcripción en pausa.');
    }
  };

  const pauseForEditing = () => {
    if (!isPaused) onAnnounce('Captura pausada para editar el texto.');
    setIsPaused(true);
    interrupt();
    setRecognitionHint('Edición en curso. La captura está pausada; pulsa Comenzar para continuar.');
  };

  const handleAddSpace = () => {
    interrupt();
    setFullSentence(prev => (prev && !prev.endsWith(' ') ? prev + ' ' : prev));
    setRecognitionHint('Espacio añadido manualmente. La evaluación de postura se reinició.');
    onAnnounce('Espacio añadido.');
  };

  const handleDeleteLast = () => {
    interrupt();
    setFullSentence(prev => prev.slice(0, -1));
    setRecognitionHint('Último carácter borrado. La captura sigue en el mismo estado.');
    onAnnounce('Último carácter borrado.');
  };

  const handleClearAll = () => {
    setIsPaused(true);
    engineRef.current.reset();
    setFullSentence('');
    setCandidateLetter(null);
    setHoldProgress(0);
    setLastEmittedLetter(null);
    samplesRef.current = new RecognitionSamples(12000, 160);
    setSampleMessage('');
    setRecognitionHint('Texto limpio. Pulsa Comenzar cuando estés listo.');
    TextToSpeechHelper.stop();
    setIsSpeaking(false);
    onAnnounce('Pizarra limpia. Transcripción en pausa.');
  };

  const handleCopyText = async () => {
    if (!fullSentence.trim()) return;
    try {
      await navigator.clipboard.writeText(fullSentence);
    } catch {
      try {
        boardRef.current?.focus();
        boardRef.current?.select();
        if (!document.execCommand('copy')) throw new Error('execCommand');
      } catch {
        setRecognitionHint('No se pudo copiar el texto. Puedes seleccionarlo en la pizarra.');
        onAnnounce('No se pudo copiar el texto.');
        return;
      }
    }
    setCopied(true);
    if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    onAnnounce('Texto copiado al portapapeles.');
  };

  const handleSpeakText = () => {
    if (!fullSentence.trim()) return;
    if (!TextToSpeechHelper.isAvailable()) {
      setRecognitionHint(
        'La lectura por voz no está disponible en este navegador. El texto sigue en la pizarra.'
      );
      onAnnounce('Lectura por voz no disponible.');
      return;
    }
    setIsSpeaking(true);
    const started = TextToSpeechHelper.speak(fullSentence, () => setIsSpeaking(false));
    if (!started) {
      setIsSpeaking(false);
      setRecognitionHint('No se pudo iniciar la lectura por voz.');
    }
  };

  const handleSaveSample = () => {
    const mirrored = settings.handDominance === 'Right';
    const json = samplesRef.current.snapshotTranscription(
      expectedText,
      fullSentence,
      settings.handDominance,
      getCalibration(mirrored),
      holdMs
    );
    if (!json) {
      setSampleMessage('Completa el escaneo y muestra la mano para guardar mediciones.');
      return;
    }
    downloadTextFile('intento-transcriptor.json', json);
    const msg = 'Muestra guardada en tu equipo. Nunca se envía a ningún servidor.';
    setSampleMessage(msg);
    onAnnounce(msg);
  };

  const candidateSign = candidateLetter ? LETTER_BY_LETTER.get(candidateLetter) : undefined;

  return (
    <section
      id="view-transcription"
      role="tabpanel"
      aria-labelledby="tab-transcription"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6"
    >
      {/* Héroe corto */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <h1 className="font-display text-4xl sm:text-[48px] lg:text-[54px] font-extrabold tracking-[-0.02em] leading-[1.06] text-text">
            Deletreo a texto y voz.
          </h1>
          <p className="text-body text-text-muted">
            Completa el escaneo de la mano y pulsa Comenzar. Solo las posturas estables entran en la
            pizarra.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToAcademy}
          className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center gap-2 transition-colors duration-200 self-start md:self-auto shrink-0"
        >
          <Gamepad2 className="w-4 h-4 text-accent-text" aria-hidden="true" />
          <span>Practicar una letra</span>
        </button>
      </div>

      {/* Layout 2 columnas equilibradas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Columna izquierda: cámara + controles de captura + detección en vivo */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          <CameraStage
            ref={cameraRef}
            isMirrored={settings.handDominance === 'Right'}
            onLandmarksDetected={handleLandmarks}
            onRecalibrate={() => {
              interrupt();
              setRecognitionHint(
                'Calibración reiniciada. El texto se conserva; completa el nuevo escaneo.'
              );
            }}
            onStop={() => {
              setIsPaused(true);
              interrupt();
              setRecognitionHint(
                'Cámara detenida. El texto se conserva. Pulsa Comenzar para continuar.'
              );
            }}
            onAnnounce={onAnnounce}
            ariaLabel="Cámara del transcriptor"
          />

          <div className="rounded-panel bg-surface border border-border p-5 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-pressed={!isPaused}
                onClick={handleToggleRecording}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent text-label-md font-semibold inline-flex items-center gap-2 transition-colors duration-200"
              >
                {isPaused ? (
                  <Play className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{isPaused ? 'Comenzar' : 'Pausar'}</span>
              </button>

              <label className="text-label-md font-medium text-text-soft inline-flex items-center gap-2">
                <span>Ritmo</span>
                <select
                  value={holdMs}
                  onChange={event => {
                    const value = Number(event.target.value);
                    paceByHand.set(settings.handDominance, value);
                    setHoldMs(value);
                    engineRef.current.setHoldMs(value);
                    setCandidateLetter(null);
                    setHoldProgress(0);
                    setRecognitionHint('Ritmo actualizado. La evaluación de postura se reinició.');
                  }}
                  className="min-h-[44px] bg-elevated rounded-full border border-border-strong px-4 py-2 text-text text-label-md font-medium"
                >
                  <option value={500}>Ágil · 0,5 s</option>
                  <option value={700}>Normal · 0,7 s</option>
                  <option value={1100}>Pausado · 1,1 s</option>
                </select>
              </label>

              <button
                type="button"
                onClick={() => {
                  engineRef.current.allowRepeat();
                  setCandidateLetter(null);
                  setHoldProgress(0);
                  setRecognitionHint(
                    'Listo para repetir. Mantén de nuevo la letra hasta completar la barra.'
                  );
                  onAnnounce('Repetición habilitada.');
                }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text transition-colors duration-200"
              >
                Repetir letra
              </button>
            </div>

            <p className="text-label-md text-text-muted leading-relaxed">
              El ritmo se recuerda por mano durante esta sesión. Retira la mano 0,7 s para repetir
              una letra y 1,6 s para separar palabras.
            </p>
          </div>

          {/* Tarjeta de estado de detección en tiempo real */}
          <div className="rounded-card bg-surface border border-border p-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-14 h-14 rounded-card bg-illustration-surface border border-border flex items-center justify-center p-1.5 shrink-0">
                  {candidateSign ? (
                    <img
                      src={candidateSign.imagePath}
                      alt={`Seña ${candidateSign.letter}`}
                      width={44}
                      height={44}
                      decoding="async"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span
                      className="font-display text-2xl font-bold text-on-accent"
                      aria-hidden="true"
                    >
                      {candidateLetter || '—'}
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <span className="text-label font-medium text-text-muted block">
                    Letra en detección
                  </span>
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-label-md font-semibold text-text"
                  >
                    {candidateLetter
                      ? `Postura candidata: ${candidateLetter}`
                      : isPaused
                        ? 'Transcripción en pausa. Pulsa Comenzar.'
                        : recognitionHint}
                  </p>
                </div>
              </div>

              <span className="font-display text-label-md font-bold text-accent-text shrink-0">
                {holdProgress}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Progreso de confirmación"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={holdProgress}
              className="w-full h-2.5 bg-border rounded-full overflow-hidden"
            >
              <div
                className="h-full bg-accent transition-all duration-100"
                style={{ width: `${holdProgress}%` }}
              />
            </div>
          </div>

          {isResearchMode && (
            <div className="rounded-card border border-border-strong bg-surface p-4 space-y-2.5">
              <span className="font-display text-label-md font-bold text-accent-text block">
                Modo investigación local (?investigacion=1)
              </span>
              <label htmlFor="expected-spelling" className="block text-label-md text-text-soft">
                Texto que intentabas deletrear (opcional, para revisar fallos)
              </label>
              <input
                id="expected-spelling"
                value={expectedText}
                maxLength={80}
                onFocus={pauseForEditing}
                onChange={event => setExpectedText(event.target.value)}
                placeholder="Por ejemplo: HOLA"
                className="w-full min-h-[44px] rounded-full border border-border-strong bg-elevated px-4 py-2 text-label-md text-text placeholder:text-text-muted"
              />
              <button
                type="button"
                onClick={handleSaveSample}
                className="min-h-[44px] px-4 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center gap-2 transition-colors duration-200"
              >
                <Download className="w-4 h-4 text-accent-text" aria-hidden="true" />
                <span>Guardar muestra del transcriptor</span>
              </button>
              <p className="text-label-md text-text-muted leading-relaxed">
                Guarda en tu equipo hasta 12 segundos de coordenadas de puntos, ritmo, perfil y
                resultados, junto con el texto esperado opcional y la pizarra actual. Sin fotos ni
                video; la descarga es estrictamente local y nunca se envía a ningún servidor.
              </p>
              {sampleMessage && (
                <p role="status" aria-live="polite" className="text-label-md text-accent-text">
                  {sampleMessage}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Columna derecha: pizarra protagonista + acciones legibles + tira de referencia */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          <div
            aria-labelledby="board-title"
            className="flex-1 flex flex-col rounded-panel bg-surface border border-border p-6 gap-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-5 h-5 text-accent-text" aria-hidden="true" />
                <h2 id="board-title" className="font-display text-xl font-bold text-text">
                  Pizarra de transcripción
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {lastEmittedLetter && (
                  <span className="px-3 py-1 rounded-full bg-success-surface border border-success/40 text-label-md font-semibold text-success">
                    Última letra: <strong>{lastEmittedLetter}</strong>
                  </span>
                )}
                <button
                  ref={fullscreenBtnRef}
                  type="button"
                  disabled={!fullSentence.trim()}
                  onClick={() => {
                    if (!isPaused) {
                      setIsPaused(true);
                      interrupt();
                    }
                    setFullscreenOpen(true);
                    onAnnounce('Pizarra abierta en pantalla grande.');
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center gap-1.5 transition-colors duration-200 disabled:bg-elevated/60 disabled:text-text-muted disabled:border-border disabled:cursor-not-allowed"
                >
                  <Maximize2 className="w-4 h-4 text-accent-text" aria-hidden="true" />
                  <span>Pantalla grande</span>
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col justify-between rounded-card bg-bg border border-border-strong p-4 sm:p-5 gap-3">
              <label htmlFor="transcription-text" className="sr-only">
                Texto transcrito. Editarlo pausa la captura.
              </label>
              <textarea
                ref={boardRef}
                id="transcription-text"
                value={fullSentence}
                onFocus={pauseForEditing}
                onChange={event => {
                  interrupt();
                  setIsPaused(true);
                  setFullSentence(event.target.value);
                }}
                placeholder="Las letras confirmadas aparecerán aquí. También puedes escribir o corregir."
                spellCheck={false}
                className="w-full flex-1 min-h-[200px] bg-transparent rounded-lg font-display text-2xl sm:text-3xl font-bold text-text placeholder:font-sans placeholder:text-body placeholder:font-normal placeholder:text-text-muted leading-relaxed resize-y"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-label-md text-text-muted">
                <span>Editar el texto pausa la captura.</span>
                {currentWord && (
                  <span>
                    Palabra actual:{' '}
                    <strong className="font-display text-accent-text tracking-wider">
                      {currentWord}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            {/* Acciones con estados deshabilitados claramente legibles */}
            <div
              className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
              aria-label="Acciones de la pizarra"
            >
              <button
                type="button"
                onClick={handleSpeakText}
                disabled={!fullSentence.trim() || isSpeaking}
                className="min-h-[44px] px-3 py-2 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent text-label-md font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-200 disabled:bg-elevated disabled:text-text-muted disabled:border disabled:border-border disabled:cursor-not-allowed"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                <span>{isSpeaking ? 'Hablando…' : 'Escuchar'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyText()}
                disabled={!fullSentence.trim()}
                className="min-h-[44px] px-3 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-text text-label-md font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-200 disabled:bg-elevated/60 disabled:text-text-muted disabled:border-border disabled:cursor-not-allowed"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{copied ? 'Copiado' : 'Copiar'}</span>
              </button>

              <button
                type="button"
                onClick={handleAddSpace}
                className="min-h-[44px] px-3 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-text text-label-md font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-200"
              >
                <Space className="w-4 h-4" aria-hidden="true" />
                <span>Espacio</span>
              </button>

              <button
                type="button"
                onClick={handleDeleteLast}
                disabled={!fullSentence}
                className="min-h-[44px] px-3 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-text text-label-md font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-200 disabled:bg-elevated/60 disabled:text-text-muted disabled:border-border disabled:cursor-not-allowed"
              >
                <Delete className="w-4 h-4" aria-hidden="true" />
                <span>Borrar</span>
              </button>

              <button
                type="button"
                onClick={handleClearAll}
                disabled={!fullSentence}
                className="col-span-2 sm:col-span-1 min-h-[44px] px-3 py-2 rounded-full bg-danger-surface border border-danger/30 text-danger text-label-md font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-200 hover:border-danger disabled:bg-elevated/60 disabled:text-text-muted disabled:border-border disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Limpiar</span>
              </button>
            </div>
          </div>

          {/* Tira de referencia rápida */}
          <div className="rounded-card bg-surface border border-border p-4 space-y-3">
            <span className="block text-label-md font-semibold text-text-muted">
              Guía visual rápida de las 21 letras reconocibles
            </span>
            <div
              role="region"
              tabIndex={0}
              className="flex gap-2.5 overflow-x-auto pb-2 rounded-card scrollbar-thin-themed"
              aria-label="Referencia visual de letras"
            >
              {RECOGNIZED_ALPHABET.map(sign => (
                <div
                  key={sign.id}
                  className="flex flex-col items-center shrink-0 bg-illustration-surface border border-border rounded-card p-2 w-16"
                >
                  <img
                    src={sign.imagePath}
                    alt={`Referencia ASL de la letra ${sign.letter}`}
                    width={40}
                    height={40}
                    className="w-10 h-10 object-contain mb-1"
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="font-display text-label-md font-bold text-on-accent">
                    {sign.letter}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <FullscreenBoardDialog
        open={fullscreenOpen}
        text={fullSentence}
        isSpeaking={isSpeaking}
        onSpeak={handleSpeakText}
        onClose={() => {
          setFullscreenOpen(false);
          onAnnounce('Pantalla grande cerrada.');
        }}
        returnFocusRef={fullscreenBtnRef}
      />
    </section>
  );
};
