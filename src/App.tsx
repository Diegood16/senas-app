import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AppMode } from './types/game';
import { Header } from './components/Header';
import { SettingsDialog } from './components/SettingsDialog';
import { Footer } from './components/Footer';
import { HelpDialog } from './components/HelpDialog';
import { TextToSpeechHelper } from './lib/accessibility/speech';
import { useSettings } from './hooks/useSettings';
import { useReducedMotion } from './hooks/useReducedMotion';
import { usePwa } from './hooks/usePwa';
import { RefreshCw } from 'lucide-react';

const DictionaryView = lazy(() =>
  import('./features/dictionary/DictionaryView').then(m => ({ default: m.DictionaryView }))
);
const AcademyView = lazy(() =>
  import('./features/academy/AcademyView').then(m => ({ default: m.AcademyView }))
);
const TranscriberView = lazy(() =>
  import('./features/transcriber/TranscriberView').then(m => ({ default: m.TranscriberView }))
);

const SectionSkeleton: React.FC = () => (
  <div
    role="status"
    aria-label="Cargando sección"
    className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6 min-h-[820px]"
  >
    <div className="space-y-3 max-w-2xl">
      <div className="h-12 w-3/4 rounded-card bg-surface border border-border animate-pulse" />
      <div className="h-5 w-2/3 rounded-full bg-elevated animate-pulse" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
      <div className="lg:col-span-7 h-[540px] rounded-panel bg-surface border border-border animate-pulse" />
      <div className="lg:col-span-5 h-[540px] rounded-panel bg-surface border border-border animate-pulse" />
    </div>
  </div>
);

const MODE_LABELS: Record<AppMode, string> = {
  manual: 'Diccionario',
  game: 'Academia',
  transcription: 'Transcriptor',
};

export const App: React.FC = () => {
  const [currentMode, setCurrentMode] = useState<AppMode>('manual');
  const [targetPracticeLetter, setTargetPracticeLetter] = useState<string>('A');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const announcementTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const prefersReducedMotion = useReducedMotion();
  const {
    updateAvailable,
    applyUpdate,
    canInstall,
    promptInstall,
    offlineStatus,
    refreshOfflineStatus,
  } = usePwa();
  const {
    settings,
    resolvedTheme,
    isResearchMode,
    setTheme,
    setHandDominance,
    toggleSpeech,
    toggleVibration,
    toggleHighContrast,
  } = useSettings();

  const announce = useCallback((message: string) => {
    const text = message.trim();
    if (!text) return;
    setAnnouncement('');
    if (announcementTimerRef.current !== null) {
      clearTimeout(announcementTimerRef.current);
    }
    announcementTimerRef.current = setTimeout(() => {
      setAnnouncement(text);
    }, 20);
  }, []);

  useEffect(() => {
    TextToSpeechHelper.init();
    const onVisibilityChange = () => {
      if (document.hidden) TextToSpeechHelper.stop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (announcementTimerRef.current !== null) clearTimeout(announcementTimerRef.current);
      TextToSpeechHelper.stop();
    };
  }, []);

  const handleModeChange = useCallback(
    (mode: AppMode) => {
      if (mode !== currentMode) {
        TextToSpeechHelper.stop();
        setCurrentMode(mode);
        if (prefersReducedMotion) window.scrollTo(0, 0);
        else window.scrollTo({ top: 0, behavior: 'smooth' });
        announce(`Vista: ${MODE_LABELS[mode]}.`);
      }
    },
    [announce, currentMode, prefersReducedMotion]
  );

  const handlePracticeFromDictionary = useCallback(
    (letter: string) => {
      setTargetPracticeLetter(letter);
      handleModeChange('game');
    },
    [handleModeChange]
  );

  const handleChangeHand = useCallback(
    (hand: 'Right' | 'Left') => {
      if (hand === settings.handDominance) return;
      setHandDominance(hand);
      announce(
        `Mano activa: ${hand === 'Right' ? 'derecha' : 'izquierda'}. La evaluación se reinició y el texto del transcriptor se conserva.`
      );
    },
    [announce, setHandDominance, settings.handDominance]
  );

  const handleToggleSpeech = useCallback(() => {
    const next = !settings.speechEnabled;
    toggleSpeech();
    announce(
      next
        ? 'Lectura automática por voz activada.'
        : 'Lectura automática por voz desactivada. El botón Escuchar sigue disponible.'
    );
  }, [announce, settings.speechEnabled, toggleSpeech]);

  const handleToggleVibration = useCallback(() => {
    const next = !settings.vibrationEnabled;
    toggleVibration();
    announce(next ? 'Vibración activada.' : 'Vibración desactivada.');
  }, [announce, settings.vibrationEnabled, toggleVibration]);

  const handleToggleHighContrast = useCallback(() => {
    const next = !settings.highContrast;
    toggleHighContrast();
    announce(next ? 'Alto contraste activado.' : 'Alto contraste desactivado.');
  }, [announce, settings.highContrast, toggleHighContrast]);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-bg text-text font-sans">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-full focus:bg-accent focus:text-on-accent focus:font-bold"
      >
        Saltar al contenido principal
      </a>

      <div>
        <Header
          currentMode={currentMode}
          onModeChange={handleModeChange}
          settingsOpen={settingsOpen}
          onOpenSettings={() => {
            void refreshOfflineStatus();
            setSettingsOpen(true);
          }}
          onOpenLimits={() => setHelpOpen(true)}
          settingsButtonRef={settingsButtonRef}
        />

        {updateAvailable && (
          <div
            role="status"
            aria-live="polite"
            className="border-b border-border bg-surface print:hidden"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-label-md text-text">
                Hay una versión nueva de SeñaLink disponible. Actualiza cuando termines tu práctica.
              </p>
              <button
                type="button"
                onClick={applyUpdate}
                className="min-h-[44px] px-4 py-2 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent text-label-md font-semibold inline-flex items-center gap-2 transition-colors duration-200"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Actualizar</span>
              </button>
            </div>
          </div>
        )}

        <main id="main" tabIndex={-1}>
          <Suspense fallback={<SectionSkeleton />}>
            {currentMode === 'manual' && (
              <DictionaryView
                onPracticeLetter={handlePracticeFromDictionary}
                onAnnounce={announce}
              />
            )}

            {currentMode === 'game' && (
              <AcademyView
                initialLetter={targetPracticeLetter}
                settings={settings}
                isResearchMode={isResearchMode}
                onGoToDictionary={() => handleModeChange('manual')}
                onAnnounce={announce}
              />
            )}

            {currentMode === 'transcription' && (
              <TranscriberView
                settings={settings}
                isResearchMode={isResearchMode}
                onGoToAcademy={() => handleModeChange('game')}
                onAnnounce={announce}
              />
            )}
          </Suspense>
        </main>
      </div>

      <Footer onOpenLimits={() => setHelpOpen(true)} />

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        resolvedTheme={resolvedTheme}
        onChangeHand={handleChangeHand}
        onChangeTheme={theme => {
          setTheme(theme);
          announce(
            `Tema cambiado a ${theme === 'system' ? 'sistema' : theme === 'light' ? 'claro' : 'oscuro'}.`
          );
        }}
        onToggleSpeech={handleToggleSpeech}
        onToggleVibration={handleToggleVibration}
        onToggleHighContrast={handleToggleHighContrast}
        onOpenLimits={() => setHelpOpen(true)}
        offlineStatus={offlineStatus}
        canInstall={canInstall}
        onInstall={() => void promptInstall()}
        returnFocusRef={settingsButtonRef}
      />

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
};

export default App;
