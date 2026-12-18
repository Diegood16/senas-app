import React, { useRef } from 'react';
import { AppMode } from '../types/game';
import { SlidersHorizontal } from 'lucide-react';

interface HeaderProps {
  currentMode: AppMode;
  onModeChange: (mode: AppMode) => void;
  settingsOpen: boolean;
  onOpenSettings: () => void;
  onOpenLimits: () => void;
  settingsButtonRef: React.RefObject<HTMLButtonElement>;
}

const TABS: ReadonlyArray<{
  mode: AppMode;
  id: string;
  panelId: string;
  label: string;
}> = [
  { mode: 'manual', id: 'tab-dictionary', panelId: 'view-dictionary', label: 'Diccionario' },
  { mode: 'game', id: 'tab-academy', panelId: 'view-academy', label: 'Academia' },
  {
    mode: 'transcription',
    id: 'tab-transcription',
    panelId: 'view-transcription',
    label: 'Transcriptor',
  },
];

export const Header: React.FC<HeaderProps> = ({
  currentMode,
  onModeChange,
  settingsOpen,
  onOpenSettings,
  onOpenLimits,
  settingsButtonRef,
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

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur-md print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onModeChange('manual')}
            aria-label="SeñaLink, ir al Diccionario"
            className="min-h-[44px] inline-flex items-center font-display text-2xl sm:text-[26px] font-extrabold tracking-[-0.02em] text-text"
          >
            <span>Se</span>
            <span className="text-accent-text">ñ</span>
            <span>aLink</span>
          </button>

          <button
            type="button"
            onClick={onOpenLimits}
            aria-label="Versión Beta: consultar alcance, privacidad y límites"
            className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-full border border-border bg-surface text-label font-medium text-text-muted hover:text-text hover:border-border-strong transition-colors duration-200 inline-flex items-center justify-center"
          >
            Beta
          </button>
        </div>

        <nav
          role="tablist"
          aria-label="Experiencias de SeñaLink"
          className="order-3 md:order-2 w-full md:w-auto grid grid-cols-3 md:inline-flex items-center gap-1 p-1 rounded-full bg-surface border border-border"
        >
          {TABS.map(({ mode, id, panelId, label }, index) => {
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
                className={`min-h-[44px] px-3 sm:px-5 rounded-full text-label-md font-semibold transition-colors duration-200 flex items-center justify-center ${
                  selected
                    ? 'bg-accent text-on-accent'
                    : 'text-text-muted hover:text-text hover:bg-elevated'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <div className="order-2 md:order-3 flex items-center justify-end">
          <button
            ref={settingsButtonRef}
            type="button"
            onClick={onOpenSettings}
            aria-label="Ajustes de accesibilidad y apariencia"
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
            className="w-11 h-11 rounded-full bg-surface border border-border text-text hover:bg-elevated hover:border-border-strong transition-colors duration-200 inline-flex items-center justify-center"
          >
            <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
