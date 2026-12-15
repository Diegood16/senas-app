import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppMode } from './types/game';
import { Header } from './components/Header';
import { SettingsDialog } from './components/SettingsDialog';
import { Footer } from './components/Footer';
import { HelpDialog } from './components/HelpDialog';
import { DictionaryView } from './features/dictionary/DictionaryView';
import { AcademyView } from './features/academy/AcademyView';
import { TranscriberView } from './features/transcriber/TranscriberView';
import { TextToSpeechHelper } from './lib/accessibility/speech';
import { useSettings } from './hooks/useSettings';
import { useReducedMotion } from './hooks/useReducedMotion';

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
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenLimits={() => setHelpOpen(true)}
          settingsButtonRef={settingsButtonRef}
        />

        <main id="main" tabIndex={-1}>
          {currentMode === 'manual' && (
            <DictionaryView onPracticeLetter={handlePracticeFromDictionary} onAnnounce={announce} />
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
