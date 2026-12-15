import { useCallback, useMemo, useState } from 'react';
import { GameSettings } from '../types/game';
import { TextToSpeechHelper } from '../lib/accessibility/speech';

export function isResearchModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('investigacion') === '1';
}

export function useSettings() {
  const [settings, setSettings] = useState<GameSettings>({
    holdTimeMs: 800,
    handDominance: 'Right',
    highContrast: false,
    soundEnabled: true,
    vibrationEnabled: true,
    speechEnabled: true,
  });

  const isResearchMode = useMemo(() => isResearchModeEnabled(), []);

  const toggleHand = useCallback(() => {
    setSettings(prev => ({
      ...prev,
      handDominance: prev.handDominance === 'Right' ? 'Left' : 'Right',
    }));
  }, []);

  const toggleSpeech = useCallback(() => {
    setSettings(prev => {
      const next = !prev.speechEnabled;
      if (!next) TextToSpeechHelper.stop();
      return { ...prev, speechEnabled: next };
    });
  }, []);

  const toggleVibration = useCallback(() => {
    setSettings(prev => ({ ...prev, vibrationEnabled: !prev.vibrationEnabled }));
  }, []);

  const toggleHighContrast = useCallback(() => {
    setSettings(prev => ({ ...prev, highContrast: !prev.highContrast }));
  }, []);

  return {
    settings,
    setSettings,
    isResearchMode,
    toggleHand,
    toggleSpeech,
    toggleVibration,
    toggleHighContrast,
  };
}
