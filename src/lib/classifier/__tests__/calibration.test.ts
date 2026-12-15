import { describe, expect, it } from 'vitest';
import { HandLandmarks } from '../../../types/vision';
import {
  CalibrationSession,
  distanceFeedback,
  forgetCalibration,
  getCalibration,
  handQuality,
} from '../index';
import { imagePoints, pose } from './handFixtures';

const visiblePoints: HandLandmarks = Array.from({ length: 21 }, (_, i) => ({
  x: (i / 30) * 0.4 + 0.3,
  y: (i / 40) * 0.7 + 0.2,
  z: i / 100,
}));

describe('Calibración de palma y control de calidad', () => {
  it('handQuality rechaza manos ausentes, no finitas, recortadas y demasiado lejanas', () => {
    expect(handQuality(visiblePoints)).toBeNull();
    expect(handQuality(null)).toBeTruthy();
    expect(handQuality(visiblePoints.map(p => ({ ...p, x: Number.NaN })))).toBeTruthy();
    expect(handQuality(visiblePoints.map(p => ({ ...p, x: 0.99 })))).toBeTruthy();
    expect(handQuality(visiblePoints.map(() => ({ x: 0.5, y: 0.5, z: 0 })))).toBeTruthy();
  });

  it('el escaneo general solo usa palma abierta y guarda perfiles independientes por mano', () => {
    forgetCalibration(false);
    forgetCalibration(true);
    const session = new CalibrationSession();
    let result = { message: '', progress: 0, done: false };
    for (let i = 0; i < 25; i++) {
      result = session.process(imagePoints(pose('B')), false, i * 70);
    }
    expect(result.done).toBe(true);
    const profile = getCalibration(false);
    expect(profile).toBeDefined();
    expect(profile?.fingerLengths).toHaveLength(5);
    expect(profile?.fingerLengths.every(v => v > 0)).toBe(true);
    expect((profile?.palmSize ?? 0) > 0).toBe(true);
    expect(getCalibration(true)).toBeUndefined();
    expect(distanceFeedback(imagePoints(pose('B'), 0.08), profile)).toContain('lejos');
  });

  it('la calibración rechaza dedos doblados y reinicia al perder seguimiento', () => {
    forgetCalibration(true);
    const session = new CalibrationSession();
    for (let i = 0; i < 30; i++) {
      expect(session.process(imagePoints(pose('D')), true, i * 70).done).toBe(false);
    }
    for (let i = 0; i < 12; i++) {
      session.process(imagePoints(pose('B')), true, 2200 + i * 70);
    }
    expect(session.process(null, true, 3100).progress).toBe(0);
    for (let i = 0; i < 12; i++) {
      expect(session.process(imagePoints(pose('B')), true, 3200 + i * 70).done).toBe(false);
    }
    expect(getCalibration(true)).toBeUndefined();
  });
});
