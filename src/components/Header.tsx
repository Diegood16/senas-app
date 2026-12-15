import React, { useRef } from 'react';
import { AppMode, GameSettings } from '../types/game';
import {
  BookOpen,
  Gamepad2,
  MessageSquareText,
  Hand,
  Volume2,
  VolumeX,
  Eye,
  Vibrate,
  HelpCircle,
} from 'lucide-react';

interface HeaderProps {
  currentMode: AppMode;
  onModeChange: (mode: AppMode) => void;
  settings: GameSettings;
  onToggleHand: () => void;
  onToggleSpeech: () => void;
  onToggleVibration: () => void;
  onToggleHighContrast: () => void;
  onOpenHelp: () => void;
}

const TABS: ReadonlyArray<{
  mode: AppMode;
  id: string;
  panelId: string;
  step: number;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    mode: 'manual',
    id: 'tab-dictionary',
    panelId: 'view-dictionary',
    step: 1,
    label: 'Diccionario',
    Icon: BookOpen,
  },
  {
    mode: 'game',
    id: 'tab-academy',
    panelId: 'view-academy',
    step: 2,
    label: 'Academia',
    Icon: Gamepad2,
  },
  {
    mode: 'transcription',
    id: 'tab-transcription',
    panelId: 'view-transcription',
    step: 3,
    label: 'Transcriptor',
    Icon: MessageSquareText,
  },
];

export const Header: React.FC<HeaderProps> = ({
  currentMode,
  onModeChange,
  settings,
  onToggleHand,
  onToggleSpeech,
  onToggleVibration,
  onToggleHighContrast,
  onOpenHelp,
}) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    tabRefs.current[next]?.focus();
    onModeChange(TABS[next].mode);
  };

  const handText = settings.handDominance === 'Right' ? 'derecha' : 'izquierda';

  return (
    <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-50 px-4 lg:px-8 py-3">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onModeChange('manual')}
          aria-label="SeñaLink. Ir al diccionario"
          className="flex items-center gap-3 text-left"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
            <Hand className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              SeñaLink
              <span className="text-xs uppercase px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/30">
                Beta
              </span>
            </span>
            <p className="text-xs text-slate-400">Accesibilidad e inclusión comunitaria</p>
          </div>
        </button>

        <nav
          className="flex items-center bg-slate-800/80 p-1.5 rounded-2xl border border-slate-700/60"
          role="tablist"
          aria-label="Experiencias de SeñaLink"
        >
          {TABS.map(({ mode, id, panelId, step, label, Icon }, index) => {
            const selected = currentMode === mode;
            return (
              <button
                key={mode}
                ref={el => {
                  tabRefs.current[index] = el;
                }}
                id={id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId}
                tabIndex={selected ? 0 : -1}
                onClick={() => onModeChange(mode)}
                onKeyDown={event => handleTabKeyDown(event, index)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs md:text-sm font-medium transition ${
                  selected
                    ? 'bg-sky-500 text-white shadow-md shadow-sky-500/25'
                    : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                }`}
              >
                <span className="inline-grid place-items-center w-5 h-5 rounded-full bg-white/15 text-[11px] font-bold">
                  {step}
                </span>
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div
          className="flex items-center gap-2 flex-wrap justify-end"
          aria-label="Ajustes de accesibilidad"
        >
          <button
            type="button"
            onClick={onToggleHand}
            aria-pressed={settings.handDominance === 'Right'}
            aria-label={`Mano: ${handText}. Pulsa para cambiar.`}
            title="Cambiar la mano activa"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-xs border border-slate-700 transition"
          >
            <Hand className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            <span>Mano: {handText}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSpeech}
            aria-pressed={settings.speechEnabled}
            aria-label={`Voz: ${settings.speechEnabled ? 'activada' : 'desactivada'}. Pulsa para cambiar.`}
            title="Activar o desactivar la lectura automática por voz"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition ${
              settings.speechEnabled
                ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {settings.speechEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Voz</span>
          </button>

          <button
            type="button"
            onClick={onToggleVibration}
            aria-pressed={settings.vibrationEnabled}
            aria-label={`Vibración: ${settings.vibrationEnabled ? 'activada' : 'desactivada'}. Pulsa para cambiar.`}
            title="Activar o desactivar la vibración"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition ${
              settings.vibrationEnabled
                ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Vibrate className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Vibración</span>
          </button>

          <button
            type="button"
            onClick={onToggleHighContrast}
            aria-pressed={settings.highContrast}
            aria-label={`Alto contraste: ${settings.highContrast ? 'activado' : 'desactivado'}`}
            title="Alternar alto contraste"
            className={`p-2 rounded-lg border text-xs transition ${
              settings.highContrast
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Ayuda, privacidad y límites"
            title="Ayuda, privacidad y límites"
            className="p-2 rounded-lg border bg-slate-800 border-slate-700 text-slate-300 hover:text-white transition"
          >
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
