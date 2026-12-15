export class TextToSpeechHelper {
  private static synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  private static spanishVoice: SpeechSynthesisVoice | null = null;
  private static safetyTimer: ReturnType<typeof setTimeout> | null = null;

  public static isAvailable(): boolean {
    return Boolean(this.synth);
  }

  public static init(): void {
    if (!this.synth) return;

    const loadVoices = () => {
      const voices = this.synth?.getVoices() || [];
      this.spanishVoice = voices.find(v => v.lang.startsWith('es')) || voices[0] || null;
    };

    loadVoices();
    if (this.synth.onvoiceschanged !== undefined) {
      this.synth.onvoiceschanged = loadVoices;
    }
  }

  public static speak(text: string, onEnd?: () => void): boolean {
    const content = text.trim();
    if (!this.synth || !content) {
      onEnd?.();
      return false;
    }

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
      utterance.lang = this.spanishVoice?.lang || 'es-ES';
      utterance.rate = 0.95;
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
