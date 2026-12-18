import React, { useEffect, useRef, useState } from 'react';
import { GameSettings, ThemePreference } from '../types/game';
import {
  Check,
  Contrast,
  Download,
  Hand,
  Monitor,
  Moon,
  Play,
  ShieldCheck,
  Sun,
  Vibrate,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { OfflineStatus } from '../hooks/usePwa';
import { SpanishVoiceOption, TextToSpeechHelper } from '../lib/accessibility/speech';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  settings: GameSettings;
  resolvedTheme: 'dark' | 'light';
  onChangeHand: (hand: 'Right' | 'Left') => void;
  onChangeTheme: (theme: ThemePreference) => void;
  onToggleSpeech: () => void;
  onToggleVibration: () => void;
  onToggleHighContrast: () => void;
  onOpenLimits: () => void;
  offlineStatus: OfflineStatus;
  canInstall: boolean;
  onInstall: () => void;
  returnFocusRef: React.RefObject<HTMLButtonElement>;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  onClose,
  settings,
  resolvedTheme,
  onChangeHand,
  onChangeTheme,
  onToggleSpeech,
  onToggleVibration,
  onToggleHighContrast,
  onOpenLimits,
  offlineStatus,
  canInstall,
  onInstall,
  returnFocusRef,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [spanishVoices, setSpanishVoices] = useState<SpanishVoiceOption[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');

  useEffect(() => {
    if (!open || !TextToSpeechHelper.isAvailable()) return;
    const syncVoices = () => {
      setSpanishVoices(TextToSpeechHelper.getAvailableSpanishVoices());
      setSelectedVoiceURI(TextToSpeechHelper.getPreferredVoiceURI());
    };
    syncVoices();
    return TextToSpeechHelper.subscribe(syncVoices);
  }, [open]);

  const isIosDevice =
    typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);

  useEffect(() => {
    if (!open) return;
    const returnTarget = returnFocusRef.current;

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (event.shiftKey) {
          if (!active || active === first || !panelRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !panelRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      returnTarget?.focus();
    };
  }, [open, onClose, returnFocusRef]);

  if (!open) return null;

  const themeOptions: ReadonlyArray<{
    value: ThemePreference;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { value: 'system', label: 'Sistema', Icon: Monitor },
    { value: 'dark', label: 'Oscuro', Icon: Moon },
    { value: 'light', label: 'Claro', Icon: Sun },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-camera/75 p-0 sm:p-4"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="w-full sm:max-w-lg rounded-t-panel sm:rounded-panel bg-surface border border-border text-text shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 id="settings-title" className="font-display text-xl font-bold text-text">
            Ajustes
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="w-11 h-11 rounded-full bg-elevated border border-border-strong text-text hover:border-accent-text inline-flex items-center justify-center transition-colors duration-200"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-label-md font-semibold text-text">
              <Hand className="w-4 h-4 text-accent-text" aria-hidden="true" />
              <span id="settings-hand-label">Mano dominante</span>
            </div>
            <p className="text-label-md text-text-muted">
              Adapta el espejo de cámara y guarda una calibración separada por mano.
            </p>
            <div
              role="group"
              aria-labelledby="settings-hand-label"
              className="grid grid-cols-2 gap-2 pt-1"
            >
              {(
                [
                  { value: 'Right', label: 'Derecha' },
                  { value: 'Left', label: 'Izquierda' },
                ] as const
              ).map(option => {
                const selected = settings.handDominance === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangeHand(option.value)}
                    className={`min-h-[44px] px-4 rounded-full border text-label-md font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-200 ${
                      selected
                        ? 'bg-accent text-on-accent border-accent'
                        : 'bg-elevated text-text-soft border-border-strong hover:border-accent-text'
                    }`}
                  >
                    {selected && <Check className="w-4 h-4" aria-hidden="true" />}
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span id="settings-theme-label" className="text-label-md font-semibold text-text">
                Apariencia
              </span>
              {settings.theme === 'system' && (
                <span className="text-label text-text-muted">
                  Actual: {resolvedTheme === 'light' ? 'claro' : 'oscuro'}
                </span>
              )}
            </div>
            <div
              role="group"
              aria-labelledby="settings-theme-label"
              className="grid grid-cols-3 gap-2"
            >
              {themeOptions.map(({ value, label, Icon }) => {
                const selected = settings.theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangeTheme(value)}
                    className={`min-h-[44px] px-3 rounded-full border text-label-md font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-200 ${
                      selected
                        ? 'bg-accent text-on-accent border-accent'
                        : 'bg-elevated text-text-soft border-border-strong hover:border-accent-text'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              role="switch"
              aria-checked={settings.speechEnabled}
              onClick={onToggleSpeech}
              className="w-full min-h-[52px] px-4 py-2.5 rounded-card bg-elevated border border-border-strong hover:border-accent-text flex items-center justify-between gap-3 text-left transition-colors duration-200"
            >
              <span className="flex items-center gap-3">
                {settings.speechEnabled ? (
                  <Volume2 className="w-5 h-5 text-accent-text shrink-0" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-5 h-5 text-inactive shrink-0" aria-hidden="true" />
                )}
                <span>
                  <span className="block text-label-md font-semibold text-text">
                    Lectura automática por voz
                  </span>
                  <span className="block text-label text-text-muted">
                    Anuncia aciertos en Academia (el botón Escuchar siempre funciona).
                  </span>
                </span>
              </span>
              <span
                className={`shrink-0 px-3 py-1 rounded-full text-label font-semibold ${
                  settings.speechEnabled
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface border border-border-strong text-text-muted'
                }`}
              >
                {settings.speechEnabled ? 'Activada' : 'Desactivada'}
              </span>
            </button>

            {spanishVoices.length > 0 && (
              <div className="rounded-card bg-elevated border border-border p-3.5 space-y-2">
                <label
                  htmlFor="settings-voice-select"
                  className="block text-label-md font-semibold text-text"
                >
                  Voz de lectura
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="settings-voice-select"
                    value={selectedVoiceURI}
                    onChange={e => {
                      const uri = e.target.value;
                      setSelectedVoiceURI(uri);
                      TextToSpeechHelper.setPreferredVoiceURI(uri || null);
                    }}
                    className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-full bg-surface border border-border-strong text-label-md text-text focus-visible:border-accent-text"
                  >
                    <option value="">Automática (voz más natural disponible)</option>
                    {spanishVoices.map(v => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => TextToSpeechHelper.speak('Hola, así suena la voz en SeñaLink.')}
                    className="min-h-[44px] px-3.5 rounded-full bg-surface border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center gap-1.5 shrink-0 transition-colors duration-200"
                    aria-label="Probar voz seleccionada"
                  >
                    <Play className="w-4 h-4 text-accent-text" aria-hidden="true" />
                    <span>Probar</span>
                  </button>
                </div>
                <p className="text-label text-text-muted">
                  Las voces disponibles dependen de tu navegador y sistema operativo.
                </p>
              </div>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={settings.vibrationEnabled}
              onClick={onToggleVibration}
              className="w-full min-h-[52px] px-4 py-2.5 rounded-card bg-elevated border border-border-strong hover:border-accent-text flex items-center justify-between gap-3 text-left transition-colors duration-200"
            >
              <span className="flex items-center gap-3">
                <Vibrate
                  className={`w-5 h-5 shrink-0 ${
                    settings.vibrationEnabled ? 'text-accent-text' : 'text-inactive'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  <span className="block text-label-md font-semibold text-text">
                    Vibración háptica
                  </span>
                  <span className="block text-label text-text-muted">
                    Pulso breve al confirmar letras en dispositivos compatibles.
                  </span>
                </span>
              </span>
              <span
                className={`shrink-0 px-3 py-1 rounded-full text-label font-semibold ${
                  settings.vibrationEnabled
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface border border-border-strong text-text-muted'
                }`}
              >
                {settings.vibrationEnabled ? 'Activada' : 'Desactivada'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.highContrast}
              onClick={onToggleHighContrast}
              className="w-full min-h-[52px] px-4 py-2.5 rounded-card bg-elevated border border-border-strong hover:border-accent-text flex items-center justify-between gap-3 text-left transition-colors duration-200"
            >
              <span className="flex items-center gap-3">
                <Contrast
                  className={`w-5 h-5 shrink-0 ${
                    settings.highContrast ? 'text-accent-text' : 'text-inactive'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  <span className="block text-label-md font-semibold text-text">
                    Alto contraste
                  </span>
                  <span className="block text-label text-text-muted">
                    Refuerza bordes y aumenta la separación entre texto y fondo.
                  </span>
                </span>
              </span>
              <span
                className={`shrink-0 px-3 py-1 rounded-full text-label font-semibold ${
                  settings.highContrast
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface border border-border-strong text-text-muted'
                }`}
              >
                {settings.highContrast ? 'Activado' : 'Desactivado'}
              </span>
            </button>
          </div>

          <div className="pt-2 border-t border-border space-y-3">
            <div className="rounded-card bg-elevated border border-border p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <WifiOff
                  className={`w-4 h-4 mt-1 shrink-0 ${
                    offlineStatus === 'full' ? 'text-success' : 'text-text-muted'
                  }`}
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <span className="block text-label-md font-semibold text-text">
                    {offlineStatus === 'full'
                      ? 'Listo para usar sin conexión'
                      : offlineStatus === 'shell'
                        ? 'Diccionario disponible sin conexión'
                        : 'Uso sin conexión'}
                  </span>
                  <span className="block text-label text-text-muted">
                    {offlineStatus === 'full'
                      ? 'La interfaz, el diccionario y el modelo local de MediaPipe están guardados en este dispositivo.'
                      : offlineStatus === 'shell'
                        ? 'Activa la cámara una vez con internet para guardar también el modelo de visión en este dispositivo.'
                        : 'Disponible automáticamente al cargar la versión publicada.'}
                  </span>
                </div>
              </div>

              {canInstall && (
                <button
                  type="button"
                  onClick={onInstall}
                  className="w-full min-h-[44px] px-4 py-2 rounded-full bg-accent hover:bg-accent-hover active:bg-accent-pressed text-on-accent text-label-md font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-200"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Instalar SeñaLink en este dispositivo</span>
                </button>
              )}

              {!canInstall && isIosDevice && (
                <p className="text-label text-text-muted">
                  En iPhone o iPad: abre en Safari, pulsa Compartir y elige «Agregar a inicio».
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLimits();
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-elevated border border-border-strong hover:border-accent-text text-label-md font-semibold text-text inline-flex items-center justify-center gap-2 transition-colors duration-200"
            >
              <ShieldCheck className="w-4 h-4 text-success" aria-hidden="true" />
              <span>Privacidad, ayuda y límites del prototipo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
