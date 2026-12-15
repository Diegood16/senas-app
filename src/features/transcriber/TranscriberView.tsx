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
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Space,
  Volume2,
} from 'lucide-react';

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

  const cameraRef = useRef<CameraStageHandle>(null);
  const boardRef = useRef<HTMLTextAreaElement>(null);
  const engineRef = useRef(new LiveTranscriptionEngine(holdMs));
  const samplesRef = useRef(new RecognitionSamples(12000, 160));
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousTrackingRef = useRef<CameraTrackingState>('calibrating');

  const interrupt = useCallback(() => {
    engineRef.current.interrupt();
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

      setCandidateLetter(decision.candidate);
      setHoldProgress(decision.progress);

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
      setRecognitionHint(messages[decision.state] || 'Muestra la mano frente a la cámara.');

      if (decision.confirmedLetter) {
        setLastEmittedLetter(decision.confirmedLetter);
        setFullSentence(prev => prev + decision.confirmedLetter);
        Haptics.subtle(settings.vibrationEnabled);
      }
      if (decision.addSpace) {
        setFullSentence(prev => (prev && !prev.endsWith(' ') ? prev + ' ' : prev));
      }
    },
    [isPaused, settings.handDominance, settings.vibrationEnabled]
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
      className="max-w-7xl mx-auto px-4 py-8"
    >
      <div className="bg-slate-800/70 border border-slate-700 rounded-3xl p-6 md:p-8 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl md:text-3xl font-extrabold text-white mb-2">
            Deletreo a texto y voz
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Completa el escaneo de la mano y pulsa Comenzar. Solo se añaden letras que mantienen una
            postura estable; las lecturas dudosas quedan pendientes y no borran el texto. Puedes
            pausar, editar, separar palabras y escuchar el resultado.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToAcademy}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition shrink-0"
        >
          <Gamepad2 className="w-4 h-4" aria-hidden="true" />
          <span>Practicar una letra</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-4">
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

          <div className="rounded-2xl border border-slate-700 bg-slate-800/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-pressed={!isPaused}
                onClick={handleToggleRecording}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-400 transition"
              >
                {isPaused ? (
                  <Play className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{isPaused ? 'Comenzar' : 'Pausar'}</span>
              </button>

              <label className="text-xs text-slate-300 flex items-center gap-2">
                Ritmo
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
                  className="bg-slate-900 rounded-lg border border-slate-600 px-2.5 py-1.5 text-white text-xs"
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
                className="rounded-xl border border-slate-600 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition"
              >
                Repetir letra
              </button>
            </div>
            <p className="text-xs text-slate-400">
              El ritmo se recuerda por mano durante esta sesión. Retira la mano 0,7 s para volver a
              registrar la misma letra y 1,6 s para separar palabras.
            </p>
          </div>

          <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1.5 shrink-0">
                {candidateSign ? (
                  <img
                    src={candidateSign.imagePath}
                    alt={`Seña ${candidateSign.letter}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xl font-bold text-slate-400" aria-hidden="true">
                    {candidateLetter || '—'}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <span className="text-xs uppercase tracking-wider font-semibold text-slate-400 block">
                  Letra en detección
                </span>
                <p className="text-sm font-medium text-slate-200 truncate">
                  {candidateLetter
                    ? `Postura candidata: ${candidateLetter}`
                    : isPaused
                      ? 'Transcripción en pausa. Pulsa Comenzar.'
                      : recognitionHint}
                </p>
              </div>
            </div>

            <div className="w-24 shrink-0">
              <div
                role="progressbar"
                aria-label="Progreso de confirmación"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={holdProgress}
                className="w-full h-2.5 bg-slate-700 rounded-full overflow-hidden"
              >
                <div
                  className="h-full bg-sky-500 transition-all duration-75"
                  style={{ width: `${holdProgress}%` }}
                />
              </div>
              <p className="text-xs text-slate-400 text-right mt-1" aria-hidden="true">
                {holdProgress} %
              </p>
            </div>
          </div>

          <p role="status" aria-live="polite" className="text-xs text-slate-300">
            {isPaused ? 'Transcripción en pausa. El texto se conserva.' : recognitionHint}
          </p>

          {isResearchMode && (
            <div className="rounded-2xl border border-amber-500/40 bg-slate-800/90 p-4 space-y-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300 block">
                Modo investigación local (?investigacion=1)
              </span>
              <label htmlFor="expected-spelling" className="block text-xs text-slate-300">
                Texto que intentabas deletrear (opcional, para revisar fallos)
              </label>
              <input
                id="expected-spelling"
                value={expectedText}
                maxLength={80}
                onFocus={pauseForEditing}
                onChange={event => setExpectedText(event.target.value)}
                placeholder="Por ejemplo: HOLA"
                className="w-full rounded-lg border border-slate-600 bg-slate-900 p-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={handleSaveSample}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600 transition"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Guardar muestra del transcriptor</span>
              </button>
              <p className="text-xs text-slate-400 leading-relaxed">
                Guarda en tu equipo hasta 12 segundos de coordenadas de puntos, ritmo, perfil y
                resultados, junto con el texto esperado opcional y la pizarra actual. Sin fotos ni
                video; la descarga es estrictamente local y nunca se envía a ningún servidor.
              </p>
              {sampleMessage && (
                <p role="status" aria-live="polite" className="text-xs text-sky-300">
                  {sampleMessage}
                </p>
              )}
            </div>
          )}

          <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2">
              Guía visual rápida para deletrear
            </span>
            <div
              className="flex gap-2 overflow-x-auto pb-2"
              aria-label="Referencia visual de letras"
            >
              {RECOGNIZED_ALPHABET.map(sign => (
                <div
                  key={sign.id}
                  className="flex flex-col items-center shrink-0 bg-white border border-slate-200 rounded-xl p-2 w-16 shadow-sm"
                >
                  <img
                    src={sign.imagePath}
                    alt={`Referencia ASL de la letra ${sign.letter}`}
                    className="w-10 h-10 object-contain mb-1"
                    loading="lazy"
                  />
                  <span className="text-xs font-bold text-slate-900">{sign.letter}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div
          aria-labelledby="board-title"
          className="lg:col-span-6 bg-slate-800/80 border border-slate-700 rounded-3xl p-6 lg:p-8 shadow-xl flex flex-col justify-between min-h-[460px]"
        >
          <div>
            <div className="flex items-center justify-between mb-4 pb-4 border-b border-slate-700/60">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-sky-400" aria-hidden="true" />
                <h2 id="board-title" className="text-lg font-bold text-white">
                  Pizarra de transcripción
                </h2>
              </div>

              {lastEmittedLetter && (
                <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Última letra: <strong>{lastEmittedLetter}</strong>
                </span>
              )}
            </div>

            <div className="bg-slate-950 rounded-2xl p-5 border border-slate-800 min-h-[220px] mb-6 flex flex-col justify-between">
              <div>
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
                  placeholder="Las letras confirmadas aparecerán aquí. Puedes corregir este texto."
                  spellCheck={false}
                  className="w-full min-h-[160px] bg-transparent text-2xl text-white leading-relaxed resize-y focus:outline-none"
                />
                <p className="text-xs text-slate-400">
                  Editar el texto pausa la captura. Pulsa Comenzar para continuar.
                </p>
              </div>

              {currentWord && (
                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <span>Palabra actual</span>
                  <span className="font-mono text-sky-400 font-bold tracking-widest text-sm">
                    {currentWord}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-5 gap-2"
            aria-label="Acciones de la pizarra"
          >
            <button
              type="button"
              onClick={handleSpeakText}
              disabled={!fullSentence.trim() || isSpeaking}
              className="flex items-center justify-center gap-1.5 py-3 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>{isSpeaking ? 'Hablando…' : 'Escuchar'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyText()}
              disabled={!fullSentence.trim()}
              className="flex items-center justify-center gap-1.5 py-3 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>

            <button
              type="button"
              onClick={handleAddSpace}
              className="flex items-center justify-center gap-1.5 py-3 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold transition"
            >
              <Space className="w-4 h-4" aria-hidden="true" />
              <span>Espacio</span>
            </button>

            <button
              type="button"
              onClick={handleDeleteLast}
              disabled={!fullSentence}
              className="flex items-center justify-center gap-1.5 py-3 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Delete className="w-4 h-4" aria-hidden="true" />
              <span>Borrar</span>
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              disabled={!fullSentence}
              className="flex items-center justify-center gap-1.5 py-3 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200 text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Limpiar</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
