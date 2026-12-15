import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  CalibrationSession,
  distanceFeedback,
  forgetCalibration,
  getCalibration,
  handQuality,
} from '../lib/classifier';
import { CameraTrackingState, HandLandmarks } from '../types/vision';
import { CameraErrorInfo, describeCameraError, useCamera } from '../hooks/useCamera';
import { drawHandLandmarks, useHandLandmarker } from '../hooks/useHandLandmarker';
import { AlertCircle, Camera, Eye, EyeOff, RefreshCw, Square, X } from 'lucide-react';

export interface CameraStageHandle {
  activate: () => Promise<void>;
  stop: () => void;
  isActive: () => boolean;
}

interface CameraStageProps {
  isMirrored: boolean;
  onLandmarksDetected: (landmarks: HandLandmarks | null, state: CameraTrackingState) => void;
  onRecalibrate?: () => void;
  onStop?: () => void;
  onAnnounce?: (message: string) => void;
  overlayBadge?: React.ReactNode;
  ariaLabel?: string;
}

type StageLayer = 'inactive' | 'loading' | 'active' | 'error';

const DashedPalmGuide: React.FC<{ className?: string }> = ({ className = 'w-28 h-28' }) => (
  <svg viewBox="0 0 120 132" fill="none" aria-hidden="true" className={className}>
    <g
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray="6 5"
    >
      {/* Palma */}
      <path d="M34 62 C32 82 38 112 60 114 C82 114 90 96 90 74 L90 54" />
      {/* Pulgar */}
      <path d="M34 80 L21 67 C16 62 21 53 28 57 L36 63" />
      {/* Índice */}
      <path d="M36 62 L36 28 C36 21 46 21 46 28 L46 58" />
      {/* Medio */}
      <path d="M49 58 L49 18 C49 11 60 11 60 18 L60 56" />
      {/* Anular */}
      <path d="M63 58 L63 22 C63 15 74 15 74 22 L74 58" />
      {/* Meñique */}
      <path d="M77 60 L77 33 C77 27 88 27 88 33 L88 64" />
    </g>
  </svg>
);

const CircularProgress: React.FC<{ value: number; size?: number; strokeWidth?: number }> = ({
  value,
  size = 56,
  strokeWidth = 5,
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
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
        className="text-accent transition-all duration-150"
      />
    </svg>
  );
};

export const CameraStage = React.forwardRef<CameraStageHandle, CameraStageProps>(
  (
    {
      isMirrored,
      onLandmarksDetected,
      onRecalibrate,
      onStop,
      onAnnounce,
      overlayBadge,
      ariaLabel = 'Cámara de reconocimiento',
    },
    ref
  ) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rafRef = useRef<number | null>(null);
    const activeRef = useRef(false);
    const startingRef = useRef(false);
    const showSkeletonRef = useRef(false);
    const isMirroredRef = useRef(isMirrored);
    const calibratedRef = useRef(Boolean(getCalibration(isMirrored)));
    const calibrationSessionRef = useRef(new CalibrationSession());
    const onFrameRef = useRef(onLandmarksDetected);
    const onRecalibrateRef = useRef(onRecalibrate);
    const onStopRef = useRef(onStop);
    const onAnnounceRef = useRef(onAnnounce);
    const lastCalProgressRef = useRef<number>(getCalibration(isMirrored) ? 100 : 0);
    const lastCalMsgRef = useRef<string>(
      'Muestra la palma abierta con los cinco dedos extendidos.'
    );
    const lastQualityMsgRef = useRef<string>(
      'Mano calibrada. Si cambian la posición o la luz, vuelve a calibrar.'
    );

    const updateCalibrationProgress = useCallback((value: number) => {
      if (lastCalProgressRef.current !== value) {
        lastCalProgressRef.current = value;
        setCalibrationProgress(value);
      }
    }, []);

    const updateCalibrationMessage = useCallback((msg: string) => {
      if (lastCalMsgRef.current !== msg) {
        lastCalMsgRef.current = msg;
        setCalibrationMessage(msg);
      }
    }, []);

    const updateQualityMessage = useCallback((msg: string) => {
      if (lastQualityMsgRef.current !== msg) {
        lastQualityMsgRef.current = msg;
        setQualityMessage(msg);
      }
    }, []);

    isMirroredRef.current = isMirrored;
    onFrameRef.current = onLandmarksDetected;
    onRecalibrateRef.current = onRecalibrate;
    onStopRef.current = onStop;
    onAnnounceRef.current = onAnnounce;

    const { startCamera, stopCamera } = useCamera();
    const { loadModel, detectForVideo, dispose } = useHandLandmarker();

    const [layer, setLayer] = useState<StageLayer>('inactive');
    const [modelStatus, setModelStatus] = useState('Solicitando acceso a la cámara…');
    const [errorInfo, setErrorInfo] = useState<CameraErrorInfo | null>(null);
    const [showSkeleton, setShowSkeleton] = useState(false);
    const [calibrated, setCalibrated] = useState(() => Boolean(getCalibration(isMirrored)));
    const [calibrationProgress, setCalibrationProgress] = useState(() =>
      getCalibration(isMirrored) ? 100 : 0
    );
    const [calibrationMessage, setCalibrationMessage] = useState(
      'Muestra la palma abierta con los cinco dedos extendidos.'
    );
    const [qualityMessage, setQualityMessage] = useState(
      'Mano calibrada. Si cambian la posición o la luz, vuelve a calibrar.'
    );

    const stopInternal = useCallback(
      (notifyStop = true) => {
        const wasRunning = activeRef.current || startingRef.current;
        activeRef.current = false;
        startingRef.current = false;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        stopCamera(videoRef.current);
        dispose();
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }
        calibrationSessionRef.current = new CalibrationSession();
        const isCal = Boolean(getCalibration(isMirroredRef.current));
        calibratedRef.current = isCal;
        setCalibrated(isCal);
        updateCalibrationProgress(isCal ? 100 : 0);
        setLayer('inactive');
        if (wasRunning && notifyStop) {
          onStopRef.current?.();
        }
      },
      [dispose, stopCamera, updateCalibrationProgress]
    );

    const stopInternalRef = useRef(stopInternal);
    stopInternalRef.current = stopInternal;

    const renderLoop = useCallback(() => {
      if (!activeRef.current) return;
      const now = performance.now();
      const video = videoRef.current;
      const canvas = canvasRef.current;
      let landmarks: HandLandmarks | null = null;

      if (video && video.readyState >= 2) {
        if (canvas && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 480;
        }
        landmarks = detectForVideo(video, now);
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (landmarks && showSkeletonRef.current) {
              drawHandLandmarks(ctx, landmarks, canvas.width, canvas.height);
            }
          }
        }
      }

      const mirrored = isMirroredRef.current;
      if (calibratedRef.current) {
        if (landmarks) {
          const quality = handQuality(landmarks);
          if (quality) {
            updateQualityMessage(quality);
            onFrameRef.current(null, 'poor-quality');
          } else {
            const feedback = distanceFeedback(landmarks, getCalibration(mirrored));
            updateQualityMessage(feedback || 'Muestra una mano completa frente a la cámara.');
            onFrameRef.current(landmarks, 'ready');
          }
        } else {
          updateQualityMessage('Muestra una mano completa frente a la cámara.');
          onFrameRef.current(null, 'absent');
        }
      } else if (landmarks) {
        const state = calibrationSessionRef.current.process(landmarks, mirrored, now);
        updateCalibrationMessage(state.message);
        updateCalibrationProgress(Math.round(state.progress));
        if (state.done) {
          calibratedRef.current = true;
          setCalibrated(true);
          updateQualityMessage(
            'Mano calibrada. Si cambian la posición o la luz, vuelve a calibrar.'
          );
          onAnnounceRef.current?.(
            'Escaneo completo. Ya puedes practicar cualquier letra del catálogo.'
          );
        }
        onFrameRef.current(null, 'calibrating');
      } else {
        calibrationSessionRef.current.process(null, mirrored, now);
        updateCalibrationMessage('Muestra una mano completa frente a la cámara.');
        updateCalibrationProgress(0);
        onFrameRef.current(null, 'calibrating');
      }

      if (activeRef.current) {
        rafRef.current = requestAnimationFrame(renderLoop);
      }
    }, [detectForVideo, updateCalibrationMessage, updateCalibrationProgress, updateQualityMessage]);

    const activate = useCallback(async () => {
      if (activeRef.current || startingRef.current) return;
      activeRef.current = true;
      startingRef.current = true;
      setErrorInfo(null);
      setLayer('loading');
      setModelStatus('Solicitando acceso a la cámara…');

      try {
        const stream = await startCamera(videoRef.current);
        if (!stream || !activeRef.current) {
          stopInternal(false);
          return;
        }

        try {
          const landmarker = await loadModel(status => setModelStatus(status));
          if (!landmarker || !activeRef.current) {
            stopInternal(false);
            return;
          }
        } catch (modelCause) {
          console.error('[SeñaLink] Error cargando MediaPipe:', modelCause);
          const causeMessage =
            modelCause instanceof Error ? modelCause.message : String(modelCause);
          const modelErr = new Error(causeMessage || 'No se pudo cargar MediaPipe');
          modelErr.name = 'ModelLoadError';
          throw modelErr;
        }

        startingRef.current = false;
        calibrationSessionRef.current = new CalibrationSession();
        const isCal = Boolean(getCalibration(isMirroredRef.current));
        calibratedRef.current = isCal;
        setCalibrated(isCal);
        setCalibrationProgress(isCal ? 100 : 0);
        setLayer('active');
        onAnnounceRef.current?.(
          'Cámara activa. ' +
            (isCal ? 'Mano calibrada.' : 'Realiza el escaneo de la palma abierta.')
        );
        rafRef.current = requestAnimationFrame(renderLoop);
      } catch (error) {
        activeRef.current = false;
        startingRef.current = false;
        stopCamera(videoRef.current);
        dispose();

        const isModelErr =
          error &&
          typeof error === 'object' &&
          'name' in error &&
          (error as { name: unknown }).name === 'ModelLoadError';

        const info: CameraErrorInfo = isModelErr
          ? {
              code: 'unknown',
              title: 'No se pudo cargar el modelo de visión',
              detail:
                'MediaPipe no se pudo iniciar localmente. Revisa que tu navegador soporte WebAssembly y vuelve a intentarlo. El diccionario sigue funcionando sin cámara.',
              technicalDetail:
                error instanceof Error ? error.message : String(error ?? 'Error desconocido'),
            }
          : describeCameraError(error);

        setErrorInfo(info);
        setLayer('error');
        onAnnounceRef.current?.(`${info.title}. ${info.detail}`);
        onStopRef.current?.();
      }
    }, [dispose, loadModel, renderLoop, startCamera, stopCamera, stopInternal]);

    useImperativeHandle(
      ref,
      () => ({
        activate,
        stop: () => stopInternal(true),
        isActive: () => activeRef.current || startingRef.current,
      }),
      [activate, stopInternal]
    );

    useEffect(() => {
      const isCal = Boolean(getCalibration(isMirrored));
      calibratedRef.current = isCal;
      calibrationSessionRef.current = new CalibrationSession();
      setCalibrated(isCal);
      updateCalibrationProgress(isCal ? 100 : 0);
      updateCalibrationMessage('Muestra la palma abierta con los cinco dedos extendidos.');
    }, [isMirrored, updateCalibrationMessage, updateCalibrationProgress]);

    useEffect(() => {
      return () => {
        stopInternalRef.current(false);
      };
    }, []);

    const handleToggleSkeleton = () => {
      const next = !showSkeleton;
      showSkeletonRef.current = next;
      setShowSkeleton(next);
      if (!next && canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
    };

    const handleRecalibrate = () => {
      forgetCalibration(isMirrored);
      calibrationSessionRef.current = new CalibrationSession();
      calibratedRef.current = false;
      setCalibrated(false);
      updateCalibrationProgress(0);
      updateCalibrationMessage(
        'Escaneo reiniciado. Muestra la palma abierta, con los dedos extendidos y la mano quieta.'
      );
      onRecalibrateRef.current?.();
      onAnnounceRef.current?.('Calibración reiniciada. Muestra la palma abierta.');
    };

    return (
      <div aria-label={ariaLabel} className="space-y-3">
        {/* Escenario de cámara siempre oscuro (token --camera) para garantizar contraste */}
        <div
          data-theme="dark"
          data-testid="camera-stage-box"
          className="relative w-full aspect-[4/5] sm:aspect-[16/10] bg-camera rounded-panel overflow-hidden border border-border flex flex-col"
        >
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label="Video de la cámara"
            className={`absolute inset-0 w-full h-full object-cover ${isMirrored ? 'scale-x-[-1]' : ''} ${
              layer === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
              isMirrored ? 'scale-x-[-1]' : ''
            }`}
          />

          {/* Estado inactivo (vacío): flujo flex vertical para evitar solapamientos */}
          {layer === 'inactive' && (
            <div className="relative z-10 flex-1 flex flex-col justify-between p-4 gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface border border-border text-label text-text-muted">
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-inactive shrink-0"
                    aria-hidden="true"
                  />
                  <span>Cámara apagada · nada se procesa</span>
                </div>
              </div>

              <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto gap-2">
                <DashedPalmGuide className="w-24 h-24 sm:w-28 sm:h-28 text-accent shrink-0" />
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-[26px] font-bold text-text leading-tight">
                    Muestra la palma abierta
                  </h2>
                  <p className="text-label-md text-text-muted leading-snug">
                    Primero calibramos tu mano. La cámara se activa solo cuando tú lo pides.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void activate()}
                  className="min-h-[48px] px-7 py-3 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent font-semibold text-label-md inline-flex items-center gap-2 transition-colors duration-200"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Activar cámara</span>
                </button>
              </div>

              {overlayBadge && (
                <div className="flex justify-end pointer-events-none shrink-0">{overlayBadge}</div>
              )}
            </div>
          )}

          {/* Estado cargando (skeleton en lugar de spinner genérico) */}
          {layer === 'loading' && (
            <div className="absolute inset-0 bg-camera flex flex-col items-center justify-center p-6 text-center z-20 gap-4">
              <div className="w-full max-w-sm rounded-card bg-surface border border-border p-5 space-y-3 text-left">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-elevated animate-pulse shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-3/4 rounded-full bg-elevated animate-pulse" />
                    <div className="h-3 w-1/2 rounded-full bg-elevated animate-pulse" />
                  </div>
                </div>
                <p className="text-label-md font-semibold text-text">
                  Preparando la cámara y el modelo local
                </p>
                <p role="status" aria-live="polite" className="text-label-md text-text-muted">
                  {modelStatus}
                </p>
              </div>

              <button
                type="button"
                onClick={() => stopInternal(true)}
                className="min-h-[44px] px-5 py-2 rounded-full bg-surface border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center gap-2 transition-colors duration-200"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Cancelar</span>
              </button>
            </div>
          )}

          {/* Estado error */}
          {layer === 'error' && errorInfo && (
            <div className="absolute inset-0 bg-camera flex flex-col items-center justify-center p-6 text-center z-20 gap-4">
              <div className="w-full max-w-md rounded-card bg-danger-surface border border-danger/40 p-5 space-y-2.5 text-left">
                <div className="flex items-center justify-center gap-2 text-danger">
                  <AlertCircle className="w-5 h-5 text-danger-icon shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-danger">{errorInfo.title}</h2>
                </div>
                <p className="text-label-md text-danger-text leading-relaxed text-center">
                  {errorInfo.detail}
                </p>
                {errorInfo.technicalDetail && (
                  <details className="pt-1">
                    <summary className="cursor-pointer select-none text-label font-semibold text-danger hover:underline inline-flex items-center min-h-[36px]">
                      Ver detalle
                    </summary>
                    <p className="mt-2 rounded-card bg-camera/60 border border-danger/30 p-3 font-mono text-label text-danger-text break-words">
                      {errorInfo.technicalDetail}
                    </p>
                  </details>
                )}
              </div>
              <button
                type="button"
                onClick={() => void activate()}
                className="min-h-[44px] px-6 py-2.5 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent text-label-md font-semibold inline-flex items-center gap-2 transition-colors duration-200"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            </div>
          )}

          {/* Barra superior cuando la cámara está activa */}
          {layer === 'active' && (
            <div className="absolute top-3.5 inset-x-3.5 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface/95 border border-border text-label font-medium text-text">
                <span className="w-2.5 h-2.5 rounded-full bg-success shrink-0" aria-hidden="true" />
                <span>Cámara activa · se procesa en tu dispositivo</span>
              </div>

              <div className="flex items-center gap-2 pointer-events-auto">
                <button
                  type="button"
                  onClick={handleToggleSkeleton}
                  aria-pressed={showSkeleton}
                  aria-label={
                    showSkeleton ? 'Ocultar puntos de seguimiento' : 'Ver puntos de seguimiento'
                  }
                  className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-surface/95 border border-border-strong hover:border-accent-text text-label font-medium text-text inline-flex items-center gap-1.5 transition-colors duration-200"
                >
                  {showSkeleton ? (
                    <EyeOff className="w-4 h-4 text-accent-text" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4 text-text-muted" aria-hidden="true" />
                  )}
                  <span>{showSkeleton ? 'Ocultar puntos' : 'Ver puntos'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => stopInternal(true)}
                  aria-label="Detener cámara"
                  className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-danger-surface/95 border border-danger/40 text-label font-semibold text-danger hover:text-text inline-flex items-center gap-1.5 transition-colors duration-200"
                >
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Detener cámara</span>
                </button>
              </div>
            </div>
          )}

          {/* Guía visual de calibración superpuesta sobre el escenario cuando aún no está calibrada */}
          {layer === 'active' && !calibrated && (
            <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex items-center justify-between gap-4 rounded-card bg-surface/90 border border-border p-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <DashedPalmGuide className="w-12 h-12 text-accent shrink-0" />
                <div className="min-w-0">
                  <p className="text-label-md font-semibold text-text">Calibrando palma abierta</p>
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-label text-text-muted truncate"
                  >
                    {calibrationMessage}
                  </p>
                </div>
              </div>
              <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                <CircularProgress value={calibrationProgress} size={56} strokeWidth={5} />
                <span className="absolute text-label font-bold text-text">
                  {calibrationProgress}%
                </span>
              </div>
            </div>
          )}

          {/* Tarjeta inferior derecha de detección sobre el video activo */}
          {overlayBadge && layer === 'active' && calibrated && (
            <div className="absolute bottom-3.5 right-3.5 z-10 pointer-events-none">
              {overlayBadge}
            </div>
          )}
        </div>

        {/* Bloque de estado y recalibración debajo de la cámara */}
        {(layer === 'active' || layer === 'loading') && (
          <div className="rounded-card bg-surface border border-border p-4 space-y-2">
            {!calibrated ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-text">
                    Escaneo general de la mano
                  </h3>
                  <span className="text-label-md font-semibold text-accent-text">
                    {calibrationProgress}%
                  </span>
                </div>
                <p role="status" aria-live="polite" className="text-label-md text-text-soft">
                  {calibrationMessage}
                </p>
                <div
                  role="progressbar"
                  aria-label="Progreso del escaneo de la mano"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={calibrationProgress}
                  className="w-full h-2.5 rounded-full bg-border overflow-hidden"
                >
                  <div
                    className="h-full bg-accent transition-all duration-150"
                    style={{ width: `${calibrationProgress}%` }}
                  />
                </div>
                <p className="text-label text-text-muted">
                  Medidas locales válidas durante esta sesión. La distancia es relativa al tamaño
                  aparente de la palma, no en centímetros.
                </p>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p role="status" aria-live="polite" className="text-label-md text-text-soft">
                  {qualityMessage}
                </p>
                <button
                  type="button"
                  onClick={handleRecalibrate}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text shrink-0 transition-colors duration-200"
                >
                  Recalibrar
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);

CameraStage.displayName = 'CameraStage';
