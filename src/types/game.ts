export type AppMode = 'manual' | 'game' | 'transcription';
export type ThemePreference = 'system' | 'dark' | 'light';

export interface GameScoreState {
  currentScore: number;
  streak: number;
  bestStreak: number;
  completedLetters: string[];
  currentLevel: number;
}

export interface EvaluationResult {
  detectedLetter: string | null;
  confidence: number;
  isCorrect: boolean;
  message: string;
  holdProgress: number;
}

export interface GameSettings {
  holdTimeMs: number;
  handDominance: 'Right' | 'Left';
  highContrast: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  speechEnabled: boolean;
  theme: ThemePreference;
}
