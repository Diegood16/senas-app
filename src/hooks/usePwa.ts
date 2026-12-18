import { useCallback, useEffect, useRef, useState } from 'react';

export type OfflineStatus = 'none' | 'shell' | 'full';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePwa() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [offlineStatus, setOfflineStatus] = useState<OfflineStatus>('none');

  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const installPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const userRequestedUpdateRef = useRef(false);
  const reloadingRef = useRef(false);

  const refreshOfflineStatus = useCallback(async () => {
    if (typeof window === 'undefined' || !('caches' in window)) {
      setOfflineStatus('none');
      return;
    }
    try {
      const [shellRes, modelRes, wasmRes] = await Promise.all([
        window.caches.match('/index.html'),
        window.caches.match('/mediapipe/hand_landmarker.task'),
        window.caches.match('/mediapipe/wasm/vision_wasm_internal.wasm'),
      ]);
      if (shellRes && modelRes && wasmRes) {
        setOfflineStatus('full');
      } else if (shellRes) {
        setOfflineStatus('shell');
      } else {
        setOfflineStatus('none');
      }
    } catch {
      setOfflineStatus('none');
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('sw') === 'off') {
      void navigator.serviceWorker
        .getRegistrations()
        .then(regs => Promise.all(regs.map(r => r.unregister())))
        .then(() =>
          'caches' in window
            ? window.caches.keys().then(keys => Promise.all(keys.map(k => window.caches.delete(k))))
            : undefined
        )
        .then(() => {
          setOfflineStatus('none');
          params.delete('sw');
          const nextSearch = params.toString();
          const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
          window.history.replaceState(null, '', cleanUrl);
        });
      return;
    }

    const shouldRegister = import.meta.env.PROD || params.get('sw') === 'on';
    if (!shouldRegister) return;

    const onControllerChange = () => {
      if (!userRequestedUpdateRef.current) {
        void refreshOfflineStatus();
        return;
      }
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    let active = true;
    void navigator.serviceWorker
      .register('/sw.js')
      .then(registration => {
        if (!active) return;

        if (registration.waiting && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = registration.waiting;
          setUpdateAvailable(true);
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorkerRef.current = installing;
              setUpdateAvailable(true);
            } else if (installing.state === 'activated') {
              void refreshOfflineStatus();
            }
          });
        });

        void refreshOfflineStatus();
      })
      .catch(() => {
        // El navegador puede bloquear Service Workers en modo privado estricto.
      });

    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, [refreshOfflineStatus]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      installPromptRef.current = event as BeforeInstallPromptEvent;
      setCanInstall(true);
    };
    const onAppInstalled = () => {
      installPromptRef.current = null;
      setCanInstall(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (waitingWorkerRef.current) {
      userRequestedUpdateRef.current = true;
      waitingWorkerRef.current.postMessage({ type: 'SKIP_WAITING' });
    }
  }, []);

  const promptInstall = useCallback(async () => {
    const promptEvent = installPromptRef.current;
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      installPromptRef.current = null;
      setCanInstall(false);
    }
  }, []);

  return {
    updateAvailable,
    applyUpdate,
    canInstall,
    promptInstall,
    offlineStatus,
    refreshOfflineStatus,
  };
}
