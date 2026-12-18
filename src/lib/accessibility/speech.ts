const PREFERRED_VOICE_STORAGE_KEY = 'senalink_voice_uri';

export interface SpanishVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
}

const NATURAL_VOICE_PATTERNS = [
  /natural/i,
  /neural/i,
  /online/i,
  /enhanced/i,
  /premium/i,
  /google/i,
  /siri/i,
  /catalina|lorenzo|dalia|elena|tomas|paloma|salome|paulina|m[oó]nica|marisol|jimena|jorge|alvaro/i,
];

const ROBOTIC_VOICE_PATTERNS = [/espeak/i, /festival/i, /compact/i];

const PREFERRED_REGIONS = ['es-cl', 'es-419', 'es-mx', 'es-ar', 'es-co', 'es-us', 'es-es'];

export function scoreSpanishVoice(
  voice: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService' | 'default'>,
  isOnline = true
): number {
  const lang = voice.lang.toLowerCase();
  if (!lang.startsWith('es')) return -1000;

  let score = 0;

  // Sin conexión, priorizar voces locales para que nunca falle la lectura.
  if (!isOnline) {
    score += voice.localService ? 80 : -200;
  }

  for (const pattern of NATURAL_VOICE_PATTERNS) {
    if (pattern.test(voice.name)) {
      score += 40;
    }
  }

  for (const pattern of ROBOTIC_VOICE_PATTERNS) {
    if (pattern.test(voice.name)) {
      score -= 60;
    }
  }

  const regionIdx = PREFERRED_REGIONS.findIndex(r => lang.startsWith(r));
  if (regionIdx !== -1) {
    score += (PREFERRED_REGIONS.length - regionIdx) * 6;
  }

  if (voice.default) {
    score += 5;
  }

  return score;
}

/**
 * Normaliza palabras deletreadas en MAYÚSCULAS (p. ej. "HOLA MUNDO" -> "Hola mundo")
 * para evitar que algunos motores TTS en español las deletreen letra por letra
 * o suenen artificialmente forzadas. Las letras sueltas ("A") se mantienen igual.
 */
export function formatTextForSpeech(rawText: string): string {
  const trimmed = rawText.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';

  // Si es una sola letra (p. ej. "A"), dejarla intacta.
  if (trimmed.length === 1) return trimmed;

  const isAllCaps = trimmed === trimmed.toUpperCase() && trimmed !== trimmed.toLowerCase();
  if (!isAllCaps) return trimmed;

  const lower = trimmed.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export class TextToSpeechHelper {
  private static synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  private static spanishVoice: SpeechSynthesisVoice | null = null;
  private static voices: SpeechSynthesisVoice[] = [];
  private static preferredVoiceURI: string | null = null;
  private static safetyTimer: ReturnType<typeof setTimeout> | null = null;
  private static listeners = new Set<() => void>();

  public static isAvailable(): boolean {
    return Boolean(this.synth);
  }

  private static readStoredVoiceURI(): string | null {
    try {
      const value = window.localStorage.getItem(PREFERRED_VOICE_STORAGE_KEY);
      return value && value.trim() ? value.trim() : null;
    } catch {
      return null;
    }
  }

  private static selectBestVoice(): void {
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    const spanishVoices = this.voices.filter(v => v.lang.toLowerCase().startsWith('es'));

    if (this.preferredVoiceURI) {
      const manual = spanishVoices.find(v => v.voiceURI === this.preferredVoiceURI);
      if (manual && (isOnline || manual.localService)) {
        this.spanishVoice = manual;
        return;
      }
    }

    if (spanishVoices.length === 0) {
      this.spanishVoice = this.voices[0] || null;
      return;
    }

    const sorted = [...spanishVoices].sort(
      (a, b) => scoreSpanishVoice(b, isOnline) - scoreSpanishVoice(a, isOnline)
    );
    this.spanishVoice = sorted[0] || null;
  }

  public static init(): void {
    if (!this.synth) return;

    this.preferredVoiceURI = this.readStoredVoiceURI();

    const loadVoices = () => {
      this.voices = this.synth?.getVoices() || [];
      this.selectBestVoice();
      this.listeners.forEach(cb => cb());
    };

    loadVoices();
    if (this.synth.onvoiceschanged !== undefined) {
      this.synth.onvoiceschanged = loadVoices;
    }
  }

  public static subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public static getAvailableSpanishVoices(): SpanishVoiceOption[] {
    if (this.synth && this.voices.length === 0) {
      this.voices = this.synth.getVoices() || [];
    }
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    return this.voices
      .filter(v => v.lang.toLowerCase().startsWith('es'))
      .sort((a, b) => scoreSpanishVoice(b, isOnline) - scoreSpanishVoice(a, isOnline))
      .map(v => ({
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
        localService: v.localService,
      }));
  }

  public static getPreferredVoiceURI(): string {
    return this.preferredVoiceURI ?? '';
  }

  public static setPreferredVoiceURI(voiceURI: string | null): void {
    const normalized = voiceURI && voiceURI.trim() ? voiceURI.trim() : null;
    this.preferredVoiceURI = normalized;
    try {
      if (normalized) {
        window.localStorage.setItem(PREFERRED_VOICE_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(PREFERRED_VOICE_STORAGE_KEY);
      }
    } catch {
      // Ignora restricciones de almacenamiento.
    }
    this.selectBestVoice();
    this.listeners.forEach(cb => cb());
  }

  public static speak(text: string, onEnd?: () => void): boolean {
    const content = formatTextForSpeech(text);
    if (!this.synth || !content) {
      onEnd?.();
      return false;
    }

    if (this.voices.length === 0) {
      this.voices = this.synth.getVoices() || [];
    }
    this.selectBestVoice();

    this.stop();

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (this.safetyTimer !== null) {
        clearTimeout(this.safetyTimer);
        this.safetyTimer = null;
      }
      onEnd?.();
    };

    try {
      const utterance = new SpeechSynthesisUtterance(content);
      if (this.spanishVoice) {
        utterance.voice = this.spanishVoice;
      }
      utterance.lang = this.spanishVoice?.lang || 'es-CL';
      utterance.rate = 0.96;
      utterance.pitch = 1.0;
      utterance.onend = finish;
      utterance.onerror = finish;
      this.safetyTimer = setTimeout(finish, Math.max(4000, content.length * 180));
      this.synth.speak(utterance);
      return true;
    } catch {
      finish();
      return false;
    }
  }

  public static stop(): void {
    if (this.safetyTimer !== null) {
      clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
    if (this.synth) {
      this.synth.cancel();
    }
  }
}
