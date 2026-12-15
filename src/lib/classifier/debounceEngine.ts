export interface DebounceConfig {
  minHoldMs: number;
  confidenceThreshold: number;
}

export class DebounceEngine {
  private candidateLetter: string | null = null;
  private candidateStartTime = 0;
  private lastEmittedLetter: string | null = null;
  private absenceStart: number | null = null;
  private config: DebounceConfig;

  public constructor(config: Partial<DebounceConfig> = {}) {
    this.config = {
      minHoldMs: config.minHoldMs ?? 450,
      confidenceThreshold: config.confidenceThreshold ?? 0.85,
    };
  }

  public process(
    detectedLetter: string | null,
    confidence: number,
    now: number = performance.now()
  ): { confirmedLetter: string | null; holdProgress: number } {
    if (!detectedLetter || confidence < this.config.confidenceThreshold) {
      this.absenceStart ??= now;
      if (now - this.absenceStart >= 600) {
        this.lastEmittedLetter = null;
      }
      this.candidateLetter = null;
      return { confirmedLetter: null, holdProgress: 0 };
    }

    this.absenceStart = null;

    if (detectedLetter !== this.candidateLetter) {
      this.candidateLetter = detectedLetter;
      this.candidateStartTime = now;
      return { confirmedLetter: null, holdProgress: 0 };
    }

    const elapsed = now - this.candidateStartTime;
    const holdProgress = Math.min(100, Math.round((elapsed / this.config.minHoldMs) * 100));

    if (elapsed >= this.config.minHoldMs) {
      if (this.candidateLetter !== this.lastEmittedLetter) {
        this.lastEmittedLetter = this.candidateLetter;
        return { confirmedLetter: this.candidateLetter, holdProgress: 100 };
      }
    }

    return { confirmedLetter: null, holdProgress };
  }

  public reset(): void {
    this.absenceStart = null;
    this.candidateLetter = null;
    this.candidateStartTime = 0;
    this.lastEmittedLetter = null;
  }
}
