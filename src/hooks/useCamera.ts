import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraErrorCode =
  | 'insecure-context'
  | 'permission-denied'
  | 'not-found'
  | 'not-readable'
  | 'not-supported'
  | 'unknown';

export interface CameraErrorInfo {
  code: CameraErrorCode;
  title: string;
  detail: string;
  technicalDetail?: string;
}

export function describeCameraError(error: unknown): CameraErrorInfo {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name: unknown }).name)
      : '';

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return {
      code: 'insecure-context',
      title: 'La cámara requiere un contexto seguro',
      detail:
        'Abre SeñaLink por HTTPS o desde localhost. Los archivos abiertos directamente suelen bloquear la cámara.',
    };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      code: 'permission-denied',
      title: 'Permiso de cámara denegado',
      detail:
        'Habilita el acceso a la cámara en la configuración del navegador y vuelve a intentarlo.',
    };
  }
  if (
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    name === 'OverconstrainedError'
  ) {
    return {
      code: 'not-found',
      title: 'No se encontró una cámara compatible',
      detail:
        'Conecta una cámara web o revisa que el dispositivo tenga una cámara frontal disponible.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return {
      code: 'not-readable',
      title: 'No se pudo abrir la cámara',
      detail:
        'Puede estar en uso por otra aplicación. Cierra esa aplicación, revisa los permisos y reintenta.',
    };
  }
  if (
    name === 'NotSupportedError' ||
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia
  ) {
    return {
      code: 'not-supported',
      title: 'Este navegador no permite acceder a la cámara',
      detail:
        'Prueba con una versión reciente de Chrome, Edge, Firefox o Safari. El diccionario sigue disponible sin cámara.',
    };
  }
  return {
    code: 'unknown',
    title: 'No se pudo iniciar la cámara',
    detail: 'Revisa los permisos y la cámara del dispositivo, y vuelve a intentarlo.',
  };
}

export function useCamera() {
  const streamRef = useRef<MediaStream | null>(null);
  const generationRef = useRef(0);
  const [isStreamActive, setIsStreamActive] = useState(false);

  const stopCamera = useCallback((videoElement?: HTMLVideoElement | null) => {
    generationRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoElement) {
      try {
        videoElement.pause();
      } catch {
        // El video puede no haber iniciado reproducción aún.
      }
      videoElement.srcObject = null;
    }
    setIsStreamActive(false);
  }, []);

  const startCamera = useCallback(
    async (videoElement: HTMLVideoElement | null): Promise<MediaStream | null> => {
      const generation = ++generationRef.current;

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        const err = new Error('getUserMedia no disponible');
        err.name = 'NotSupportedError';
        throw err;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (generation !== generationRef.current || !videoElement) {
        stream.getTracks().forEach(track => track.stop());
        return null;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      streamRef.current = stream;
      videoElement.srcObject = stream;
      try {
        await videoElement.play();
      } catch {
        // Algunos navegadores móviles completan play tras interacción.
      }
      setIsStreamActive(true);
      return stream;
    },
    []
  );

  useEffect(() => {
    const onPageHide = () => stopCamera();
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      stopCamera();
    };
  }, [stopCamera]);

  return {
    isStreamActive,
    startCamera,
    stopCamera,
  };
}
