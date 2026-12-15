import { useCallback, useEffect, useRef } from 'react';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { HandLandmarks } from '../types/vision';

export function resolvePublicAsset(relativePath: string): string {
  const meta = import.meta as ImportMeta & { env?: { BASE_URL?: string } };
  const rawBase = meta.env?.BASE_URL ?? '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanRelative = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanRelative}`;
}

function formatUnknownError(error: unknown): string {
  if (error instanceof Error) {
    return error.name && !error.message.startsWith(error.name)
      ? `${error.name}: ${error.message}`
      : error.message;
  }
  return String(error);
}

async function verifyLocalAsset(url: string, label: string): Promise<void> {
  let response = await fetch(url, { method: 'HEAD' });
  if (response.status === 405 || response.status === 501) {
    response = await fetch(url, { method: 'GET' });
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!response.ok) {
    throw new Error(
      `No se pudo cargar ${label} desde "${url}" (HTTP ${response.status} ${response.statusText || ''}).`.trim()
    );
  }
  if (contentType.includes('text/html')) {
    throw new Error(
      `La ruta "${url}" para ${label} devolvió HTML (${contentType}) en lugar del archivo binario esperado.`
    );
  }
}

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

export function hasWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function readCssColorFromToken(
  variable: string,
  targetElement?: HTMLElement | null,
  alpha?: number
): string | null {
  if (typeof document === 'undefined') return null;
  const source = targetElement ?? document.documentElement;
  const value = getComputedStyle(source).getPropertyValue(variable).trim();
  if (!value) return null;
  const tuple = value.split(/\s+/).join(', ');
  return alpha !== undefined ? `rgb(${tuple} / ${alpha})` : `rgb(${tuple})`;
}

export function drawHandLandmarks(
  ctx: CanvasRenderingContext2D,
  landmarks: HandLandmarks,
  width: number,
  height: number
): void {
  if (!landmarks || landmarks.length < 21) return;

  const accentStroke = readCssColorFromToken('--accent', ctx.canvas, 0.7) ?? 'CanvasText';
  const pointFill = readCssColorFromToken('--text', ctx.canvas) ?? 'CanvasText';
  const borderStroke = readCssColorFromToken('--camera', ctx.canvas) ?? 'Canvas';

  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accentStroke;

  for (const [start, end] of HAND_CONNECTIONS) {
    const p1 = landmarks[start];
    const p2 = landmarks[end];
    ctx.beginPath();
    ctx.moveTo(p1.x * width, p1.y * height);
    ctx.lineTo(p2.x * width, p2.y * height);
    ctx.stroke();
  }

  for (let i = 0; i < landmarks.length; i++) {
    const p = landmarks[i];
    const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, isTip ? 6 : 4, 0, 2 * Math.PI);
    ctx.fillStyle = pointFill;
    ctx.fill();
    ctx.strokeStyle = borderStroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
}

export function useHandLandmarker() {
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const lastSmoothedRef = useRef<HandLandmarks | null>(null);
  const generationRef = useRef(0);

  const smoothLandmarks = useCallback((current: HandLandmarks, alpha = 0.68): HandLandmarks => {
    const prevList = lastSmoothedRef.current;
    if (!prevList || prevList.length !== current.length) {
      lastSmoothedRef.current = current;
      return current;
    }

    const smoothed = current.map((p, i) => {
      const prev = prevList[i];
      return {
        x: alpha * p.x + (1 - alpha) * prev.x,
        y: alpha * p.y + (1 - alpha) * prev.y,
        z: alpha * (p.z || 0) + (1 - alpha) * (prev.z || 0),
      };
    });

    lastSmoothedRef.current = smoothed;
    return smoothed;
  }, []);

  const dispose = useCallback(() => {
    generationRef.current += 1;
    if (landmarkerRef.current) {
      try {
        landmarkerRef.current.close();
      } catch {
        // El modelo ya estaba cerrado.
      }
      landmarkerRef.current = null;
    }
    lastSmoothedRef.current = null;
  }, []);

  const loadModel = useCallback(
    async (onStatus?: (message: string) => void): Promise<HandLandmarker | null> => {
      if (landmarkerRef.current) return landmarkerRef.current;
      const generation = ++generationRef.current;
      const wasmPath = resolvePublicAsset('mediapipe/wasm');
      const modelPath = resolvePublicAsset('mediapipe/hand_landmarker.task');

      onStatus?.('Verificando archivos locales del modelo…');
      await Promise.all([
        verifyLocalAsset(`${wasmPath}/vision_wasm_internal.wasm`, 'binario WebAssembly'),
        verifyLocalAsset(modelPath, 'modelo hand_landmarker.task'),
      ]);
      if (generation !== generationRef.current) return null;

      onStatus?.('Cargando motor de visión WebAssembly local…');
      // Importación dinámica estrictamente bajo demanda: MediaPipe no se carga al abrir Diccionario.
      const visionModule = await import('@mediapipe/tasks-vision');
      if (generation !== generationRef.current) return null;

      onStatus?.('Cargando modelo local de seguimiento de manos…');
      const preferGpu = hasWebGLSupport();
      let instance: HandLandmarker;

      const createOptions = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: {
          modelAssetPath: modelPath,
          delegate,
        },
        runningMode: 'VIDEO' as const,
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      });

      if (preferGpu) {
        try {
          const gpuVision = await visionModule.FilesetResolver.forVisionTasks(wasmPath);
          if (generation !== generationRef.current) return null;
          instance = await visionModule.HandLandmarker.createFromOptions(
            gpuVision,
            createOptions('GPU')
          );
        } catch (gpuError) {
          console.warn(
            '[SeñaLink] Falló la inicialización de MediaPipe en GPU; cambiando a CPU:',
            gpuError
          );
          onStatus?.('Reintentando el modelo sin aceleración gráfica (CPU)…');
          try {
            const cpuVision = await visionModule.FilesetResolver.forVisionTasks(wasmPath);
            if (generation !== generationRef.current) return null;
            instance = await visionModule.HandLandmarker.createFromOptions(
              cpuVision,
              createOptions('CPU')
            );
          } catch (cpuError) {
            throw new Error(
              `Fallo en GPU (${formatUnknownError(gpuError)}) y en respaldo CPU (${formatUnknownError(cpuError)}). Rutas: wasm="${wasmPath}", modelo="${modelPath}".`
            );
          }
        }
      } else {
        onStatus?.('WebGL no disponible; iniciando modelo en modo CPU…');
        try {
          const cpuVision = await visionModule.FilesetResolver.forVisionTasks(wasmPath);
          if (generation !== generationRef.current) return null;
          instance = await visionModule.HandLandmarker.createFromOptions(
            cpuVision,
            createOptions('CPU')
          );
        } catch (cpuError) {
          throw new Error(
            `Fallo iniciando MediaPipe en modo CPU (${formatUnknownError(cpuError)}). Rutas: wasm="${wasmPath}", modelo="${modelPath}".`
          );
        }
      }

      if (generation !== generationRef.current) {
        try {
          instance.close();
        } catch {
          // Instancia descartada por cancelación.
        }
        return null;
      }

      landmarkerRef.current = instance;
      onStatus?.('Modelo listo.');
      return instance;
    },
    []
  );

  const detectForVideo = useCallback(
    (video: HTMLVideoElement, timestamp: number): HandLandmarks | null => {
      const landmarker = landmarkerRef.current;
      if (!landmarker || video.readyState < 2) return null;

      try {
        const results = landmarker.detectForVideo(video, timestamp);
        if (results.landmarks && results.landmarks.length > 0) {
          const raw = results.landmarks[0] as HandLandmarks;
          const smoothed = smoothLandmarks(raw);
          smoothed.aspectRatio = video.videoWidth / (video.videoHeight || 1);
          return smoothed;
        }
        lastSmoothedRef.current = null;
      } catch {
        // Puede ocurrir al pausar el video o cambiar de pestaña.
      }
      return null;
    },
    [smoothLandmarks]
  );

  useEffect(() => dispose, [dispose]);

  return {
    loadModel,
    detectForVideo,
    dispose,
  };
}
