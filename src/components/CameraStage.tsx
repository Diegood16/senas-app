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
import { AlertCircle, Camera, Eye, EyeOff, RefreshCw, Sparkles, Square, X } from 'lucide-react';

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
  ariaLabel?: string;
}

type StageLayer = 'inactive' | 'loading' | 'active' | 'error';

export const CameraStage = React.forwardRef<CameraStageHandle, CameraStageProps>(
  (
    {
      isMirrored,
      onLandmarksDetected,
      onRecalibrate,
      onStop,
      onAnnounce,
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
        setCalibrationProgress(isCal ? 100 : 0);
        setLayer('inactive');
        if (wasRunning && notifyStop) {
          onStopRef.current?.();
        }
      },
      [dispose, stopCamera]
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
            setQualityMessage(quality);
            onFrameRef.current(null, 'poor-quality');
          } else {
            const feedback = distanceFeedback(landmarks, getCalibration(mirrored));
            setQualityMessage(feedback || 'Muestra una mano completa frente a la cámara.');
            onFrameRef.current(landmarks, 'ready');
          }
        } else {
          setQualityMessage('Muestra una mano completa frente a la cámara.');
          onFrameRef.current(null, 'absent');
        }
      } else if (landmarks) {
        const state = calibrationSessionRef.current.process(landmarks, mirrored, now);
        setCalibrationMessage(state.message);
        setCalibrationProgress(Math.round(state.progress));
        if (state.done) {
          calibratedRef.current = true;
          setCalibrated(true);
          setQualityMessage('Mano calibrada. Si cambian la posición o la luz, vuelve a calibrar.');
          onAnnounceRef.current?.(
            'Escaneo completo. Ya puedes practicar cualquier letra del catálogo.'
          );
        }
        onFrameRef.current(null, 'calibrating');
      } else {
        calibrationSessionRef.current.process(null, mirrored, now);
        setCalibrationMessage('Muestra una mano completa frente a la cámara.');
        setCalibrationProgress(0);
        onFrameRef.current(null, 'calibrating');
      }

      if (activeRef.current) {
        rafRef.current = requestAnimationFrame(renderLoop);
      }
    }, [detectForVideo]);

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
        } catch {
          const modelErr = new Error('No se pudo cargar MediaPipe');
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

        const info: CameraErrorInfo =
          error &&
          typeof error === 'object' &&
          'name' in error &&
          (error as { name: unknown }).name === 'ModelLoadError'
            ? {
                code: 'unknown',
                title: 'No se pudo cargar el modelo de visión',
                detail:
                  'MediaPipe no se pudo iniciar localmente. Revisa que tu navegador soporte WebAssembly y vuelve a intentarlo. El diccionario sigue funcionando sin cámara.',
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

    // Al cambiar la mano dominante, sincroniza el estado de calibración de esa mano.
    useEffect(() => {
      const isCal = Boolean(getCalibration(isMirrored));
      calibratedRef.current = isCal;
      calibrationSessionRef.current = new CalibrationSession();
      setCalibrated(isCal);
      setCalibrationProgress(isCal ? 100 : 0);
      setCalibrationMessage('Muestra la palma abierta con los cinco dedos extendidos.');
    }, [isMirrored]);

    // Limpieza estrictamente al desmontar el componente (nunca al re-renderizar).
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
      setCalibrationProgress(0);
      setCalibrationMessage(
        'Escaneo reiniciado. Muestra la palma abierta, con los dedos extendidos y la mano quieta.'
      );
      onRecalibrateRef.current?.();
      onAnnounceRef.current?.('Calibración reiniciada. Muestra la palma abierta.');
    };

    return (
      <div aria-label={ariaLabel}>
        <div className="relative w-full aspect-[4/3] bg-slate-950 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label="Video de la cámara"
            className={`w-full h-full object-cover ${isMirrored ? 'scale-x-[-1]' : ''} ${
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

          {layer === 'inactive' && (
            <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-6 text-center z-20 gap-3">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400">
                <Camera className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-white">Activa la cámara para comenzar</h3>
              <p className="text-xs text-slate-300 max-w-sm leading-relaxed">
                Se pedirá permiso y se cargará MediaPipe solo al pulsar el botón. Después muestra la
                palma abierta para el escaneo general.
              </p>
              <button
                type="button"
                onClick={() => void activate()}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold shadow-lg transition"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>Activar cámara</span>
              </button>
              <p className="text-[11px] text-slate-400">
                Procesamiento local. El video nunca sale de tu navegador.
              </p>
            </div>
          )}

          {layer === 'loading' && (
            <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-6 text-center z-20 gap-3">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 animate-pulse">
                <Sparkles className="w-6 h-6 animate-spin" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-white">Preparando la cámara y el modelo</h3>
              <p className="text-xs text-slate-300 max-w-sm" role="status" aria-live="polite">
                {modelStatus}
              </p>
              <button
                type="button"
                onClick={() => stopInternal(true)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancelar</span>
              </button>
            </div>
          )}

          {layer === 'error' && errorInfo && (
            <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-6 text-center z-20 gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                <AlertCircle className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-white">{errorInfo.title}</h3>
              <p className="text-xs text-slate-300 max-w-sm leading-relaxed">{errorInfo.detail}</p>
              <button
                type="button"
                onClick={() => void activate()}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold shadow-lg transition"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            </div>
          )}

          {layer === 'active' && (
            <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/85 backdrop-blur border border-slate-700/60 text-xs text-slate-200 shadow">
                <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                <span>Cámara activa · se procesa en tu dispositivo</span>
              </div>

              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={handleToggleSkeleton}
                  aria-pressed={showSkeleton}
                  aria-label={
                    showSkeleton ? 'Ocultar puntos de seguimiento' : 'Ver puntos de seguimiento'
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/85 backdrop-blur border border-slate-700/60 text-xs text-slate-200 hover:text-white transition shadow"
                >
                  {showSkeleton ? (
                    <EyeOff className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  )}
                  <span>{showSkeleton ? 'Ocultar puntos' : 'Ver puntos'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => stopInternal(true)}
                  aria-label="Detener cámara"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/85 backdrop-blur border border-slate-700/60 text-xs text-rose-300 hover:text-white transition shadow"
                >
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Detener</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {(layer === 'active' || layer === 'loading') && (
          <div className="mt-3 rounded-2xl bg-slate-950 border border-slate-700 p-4 text-white">
            {!calibrated ? (
              <div className="space-y-2">
                <h3 className="font-bold text-sm">Escaneo general de la mano</h3>
                <p className="text-xs text-slate-300">
                  Muestra la palma de frente, abre los dedos y mantén la mano quieta. Se miden
                  palma, proporciones de los dedos y distancia de trabajo; no necesitas hacer
                  letras.
                </p>
                <p role="status" aria-live="polite" className="text-sm text-sky-300">
                  {calibrationMessage}
                </p>
                <progress
                  aria-label="Progreso del escaneo de la mano"
                  value={calibrationProgress}
                  max={100}
                  className="w-full h-2"
                />
                <p className="text-[11px] text-slate-400">
                  Medidas locales para todas las letras, válidas durante esta sesión. La distancia
                  es relativa al tamaño aparente de la palma, no en centímetros.
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p role="status" aria-live="polite" className="text-xs text-slate-200">
                  {qualityMessage}
                </p>
                <button
                  type="button"
                  onClick={handleRecalibrate}
                  className="text-xs text-sky-300 underline shrink-0 hover:text-sky-200"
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
