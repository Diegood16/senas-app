import { CameraTrackingState, HandLandmarks } from '../../types/vision';
import { CalibrationProfile } from './calibration';

export interface FrameDetails {
  tracking?: CameraTrackingState;
  confirmedLetter?: string | null;
  paused?: boolean;
}

export interface SampleFrame extends FrameDetails {
  timeMs: number;
  points: HandLandmarks | null;
  aspectRatio: number;
  detected: string | null;
}

/** A short in-memory measurement buffer. No camera images, network or automatic file writes. */
export class RecognitionSamples {
  private frames: SampleFrame[] = [];

  public constructor(
    private durationMs = 3000,
    private maxFrames = 40
  ) {}

  public add(
    timeMs: number,
    points: HandLandmarks | null,
    detected: string | null,
    details: FrameDetails = {}
  ): void {
    if (
      this.frames.length &&
      timeMs - this.frames[this.frames.length - 1].timeMs < 80 &&
      !details.confirmedLetter
    ) {
      return;
    }
    this.frames.push({
      timeMs,
      points: points ? points.map(p => ({ x: p.x, y: p.y, z: p.z })) : null,
      aspectRatio: points?.aspectRatio || 1,
      detected,
      ...details,
    });
    this.frames = this.frames
      .filter(frame => timeMs - frame.timeMs <= this.durationMs)
      .slice(-this.maxFrames);
  }

  public snapshot(target: string, hand: string, calibration?: CalibrationProfile): string | null {
    if (!this.frames.some(frame => frame.points)) return null;
    return JSON.stringify(
      {
        version: 1,
        intendedLetter: target,
        hand,
        calibration,
        note: 'La letra objetivo es intención del usuario, no una etiqueta verificada. Solo mediciones; sin imágenes ni video.',
        frames: this.frames,
      },
      null,
      2
    );
  }

  public snapshotTranscription(
    expectedText: string,
    actualText: string,
    hand: string,
    calibration?: CalibrationProfile,
    holdMs = 700
  ): string | null {
    if (!this.frames.some(frame => frame.points)) return null;
    return JSON.stringify(
      {
        version: 2,
        mode: 'transcription',
        intendedText: expectedText,
        actualText,
        hand,
        calibration,
        holdMs,
        note: 'El texto esperado opcional es intención del usuario, no una etiqueta verificada. Sin imágenes ni video; no entrena automáticamente.',
        frames: this.frames,
      },
      null,
      2
    );
  }
}
