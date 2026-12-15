import { useCallback, useEffect, useMemo, useState } from 'react';
import { GameSettings, ThemePreference } from '../types/game';
import { TextToSpeechHelper } from '../lib/accessibility/speech';

const THEME_STORAGE_KEY = 'senalink-theme';

export function isResearchModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('investigacion') === '1';
}

function readStoredTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
  } catch {
    // localStorage puede no estar disponible en modos privados estrictos.
  }
  return 'system';
}

function resolveEffectiveTheme(preference: ThemePreference): 'dark' | 'light' {
  if (preference === 'dark' || preference === 'light') return preference;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function useSettings() {
  const [settings, setSettings] = useState<GameSettings>(() => ({
    holdTimeMs: 800,
    handDominance: 'Right',
    highContrast: false,
    soundEnabled: true,
    vibrationEnabled: true,
    speechEnabled: true,
    theme: readStoredTheme(),
  }));

  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>(() =>
    resolveEffectiveTheme(settings.theme)
  );

  const isResearchMode = useMemo(() => isResearchModeEnabled(), []);

  useEffect(() => {
    const apply = () => {
      const effective = resolveEffectiveTheme(settings.theme);
      setResolvedTheme(effective);
      document.documentElement.dataset.theme = effective;
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        const bgChannels = getComputedStyle(document.documentElement)
          .getPropertyValue('--bg')
          .trim()
          .split(/\s+/)
          .join(', ');
        if (bgChannels) {
          metaTheme.setAttribute('content', `rgb(${bgChannels})`);
        }
      }
    };

    apply();

    if (settings.theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => apply();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.contrast = settings.highContrast ? 'high' : 'normal';
  }, [settings.highContrast]);

  const setTheme = useCallback((theme: ThemePreference) => {
    setSettings(prev => ({ ...prev, theme }));
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignorar si el almacenamiento local está bloqueado.
    }
  }, []);

  const setHandDominance = useCallback((handDominance: 'Right' | 'Left') => {
    setSettings(prev => ({ ...prev, handDominance }));
  }, []);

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
    resolvedTheme,
    setSettings,
    isResearchMode,
    setTheme,
    setHandDominance,
    toggleHand,
    toggleSpeech,
    toggleVibration,
    toggleHighContrast,
  };
}
