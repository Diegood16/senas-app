import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DACTYLOLOGY_ALPHABET, RECOGNIZED_ALPHABET } from '../../../data/alphabetData';
import { AnalyzedHandGeometry, HandLandmarks } from '../../../types/vision';
import {
  CalibrationSession,
  GestureClassifier,
  LandmarkNormalizer,
  forgetCalibration,
  getCalibration,
  handQuality,
} from '../index';
import { imagePoints, pose, straightenThumb } from './handFixtures';

const samplePoints: HandLandmarks = Array.from({ length: 21 }, (_, i) => ({
  x: i / 30,
  y: i / 40,
  z: i / 100,
}));

const folded = { isExtended: false, curl: 1 };
const extended = { isExtended: true, curl: 0 };
const baseGeometry: AnalyzedHandGeometry = {
  thumb: folded,
  index: folded,
  middle: folded,
  ring: folded,
  pinky: folded,
  isFist: false,
  isOpenPalm: false,
  isIndexPointingHorizontal: false,
  isMiddlePointingHorizontal: false,
  isIndexPointingDown: false,
  isMiddlePointingDown: false,
  isIndexMiddleCrossed: false,
  thumbFistSlot: 'NONE',
  distances: {
    thumbToIndexTip: 0.5,
    thumbToMiddleTip: 0.5,
    indexTipToWrist: 1,
    indexToMiddleTip: 0.2,
  },
};

function withGeometry(geometry: AnalyzedHandGeometry, fn: () => void): void {
  const original = LandmarkNormalizer.analyzeGeometry;
  LandmarkNormalizer.analyzeGeometry = () => geometry;
  try {
    fn();
  } finally {
    LandmarkNormalizer.analyzeGeometry = original;
  }
}

describe('Catálogo ASL', () => {
  it('incluye 26 letras de consulta, 21 reconocibles y 5 solo consulta visual (J, K, Q, X, Z)', () => {
    expect(DACTYLOLOGY_ALPHABET).toHaveLength(26);
    expect(RECOGNIZED_ALPHABET).toHaveLength(21);
    const visualOnlyLetters = DACTYLOLOGY_ALPHABET.filter(s => s.visualOnly).map(s => s.letter);
    expect(visualOnlyLetters).toEqual(['J', 'K', 'Q', 'X', 'Z']);
  });

  it('todas las rutas de ilustración existen en public/', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const sign of DACTYLOLOGY_ALPHABET) {
      expect(fs.existsSync(path.join(publicDir, sign.imagePath))).toBe(true);
    }
  });
});

describe('LandmarkNormalizer y GestureClassifier (pruebas sintéticas)', () => {
  beforeAll(() => {
    forgetCalibration(false);
    const session = new CalibrationSession();
    for (let i = 0; i < 25; i++) {
      session.process(imagePoints(pose('B')), false, i * 70);
    }
  });

  it('rechaza entradas con menos de 21 puntos', () => {
    expect(GestureClassifier.classify([])).toBeNull();
  });

  it('preserva la geometría tras traslación y escalado uniforme', () => {
    const a = LandmarkNormalizer.normalize(samplePoints);
    const b = LandmarkNormalizer.normalize(
      samplePoints.map(p => ({ x: p.x * 2 + 3, y: p.y * 2 - 4, z: p.z * 2 + 1 }))
    );
    a.forEach((p, i) => {
      expect(Math.abs(p.x - b[i].x)).toBeLessThan(1e-10);
      expect(Math.abs(p.y - b[i].y)).toBeLessThan(1e-10);
      expect(Math.abs(p.z - b[i].z)).toBeLessThan(1e-10);
    });
  });

  it('entrada espejada más bandera mirror restaura coordenadas X', () => {
    const a = LandmarkNormalizer.normalize(samplePoints);
    const b = LandmarkNormalizer.normalize(
      samplePoints.map(p => ({ ...p, x: 1 - p.x })),
      true
    );
    a.forEach((p, i) => {
      expect(Math.abs(p.x - b[i].x)).toBeLessThan(1e-10);
    });
  });

  it('U vertical sin cruzar no se aprueba como objetivo H ni R', () => {
    withGeometry({ ...baseGeometry, index: extended, middle: extended }, () => {
      expect(GestureClassifier.classify(samplePoints)?.letter).toBe('U');
      expect(GestureClassifier.classify(samplePoints, false, 'H')?.letter).not.toBe('H');
      expect(GestureClassifier.classify(samplePoints, false, 'R')?.letter).not.toBe('R');
    });
  });

  it.each(RECOGNIZED_ALPHABET.map(s => s.letter))(
    'pipeline completo para %s en 3 escalas, 2 relaciones de aspecto y ambas manos',
    letter => {
      for (const scale of [0.09, 0.14, 0.2]) {
        for (const aspect of [4 / 3, 16 / 9]) {
          for (const mirror of [false, true]) {
            const input = imagePoints(pose(letter), scale, aspect, mirror);
            expect(handQuality(input)).toBeNull();
            const output = GestureClassifier.classify(
              input,
              mirror,
              undefined,
              getCalibration(false)
            );
            expect(output?.letter).toBe(letter);
          }
        }
      }
    }
  );

  it('la letra objetivo cambia pistas, nunca la letra inferida', () => {
    const input = imagePoints(pose('V'));
    const letters = RECOGNIZED_ALPHABET.map(
      s => GestureClassifier.classify(input, false, s.letter, getCalibration(false))?.letter
    );
    expect(letters.every(letter => letter === 'V')).toBe(true);
  });

  it('regresión E: pequeña separación en yemas sigue siendo E y no S', () => {
    const p = pose('E');
    p[4].y += 0.09;
    expect(
      GestureClassifier.classify(imagePoints(p), false, undefined, getCalibration(false))?.letter
    ).toBe('E');
  });

  it('regresión S: acepta pulgar recto cruzado sobre el puño', () => {
    const p = pose('S');
    straightenThumb(p);
    expect(
      GestureClassifier.classify(imagePoints(p), false, undefined, getCalibration(false))?.letter
    ).toBe('S');
  });

  it('regresión T: pulgar recto más visible sigue siendo T', () => {
    const p = pose('T');
    p[4].y = -1.35;
    straightenThumb(p);
    expect(
      GestureClassifier.classify(imagePoints(p), false, undefined, getCalibration(false))?.letter
    ).toBe('T');
  });

  it('regresión O: discrepancia moderada de profundidad en yemas sigue siendo O, no A', () => {
    const p = pose('O');
    p[4].z += 0.32;
    expect(
      GestureClassifier.classify(imagePoints(p), false, undefined, getCalibration(false))?.letter
    ).toBe('O');
  });

  it('regresión N: usa huecos reales entre nudillos cuando cambia el espaciado', () => {
    const p = pose('N');
    for (let i = 13; i <= 16; i++) p[i].x += 0.27;
    p[4].x = 0.14;
    expect(
      GestureClassifier.classify(imagePoints(p), false, undefined, getCalibration(false))?.letter
    ).toBe('N');
  });

  it('regresión N/M: frontera ambigua se rechaza en vez de forzar M', () => {
    const p = pose('N');
    const centerN = (p[9].x + p[13].x) / 2;
    const centerM = (p[13].x + p[17].x) / 2;
    p[4].x = (centerN + centerM) / 2;
    expect(
      GestureClassifier.classify(imagePoints(p), false, undefined, getCalibration(false))?.letter
    ).toBe('');
  });

  it('regresión P: acepta contacto en falange media e inclinación diagonal', () => {
    const p = pose('P');
    p[4] = { ...p[10] };
    const angle = (-70 * Math.PI) / 180;
    const tilted = p.map(v => ({
      x: v.x * Math.cos(angle) - v.y * Math.sin(angle),
      y: v.x * Math.sin(angle) + v.y * Math.cos(angle),
      z: v.z,
    }));
    expect(
      GestureClassifier.classify(imagePoints(tilted), false, undefined, getCalibration(false))
        ?.letter
    ).toBe('P');
  });

  it('regresión S vs T: pulgar cruzado a altura de nudillos es S aunque su punta caiga en hueco T', () => {
    const geometry: AnalyzedHandGeometry = {
      ...baseGeometry,
      isFist: true,
      thumb: extended,
      thumbFistSlot: 'T',
      distances: {
        ...baseGeometry.distances,
        indexLength: 1,
        middleLength: 1,
        compactCount: 3,
        thumbToIndexTip: 0.25,
        thumbToMiddleTip: 0.2,
        thumbAcross: 0.2,
        thumbAlong: 1.1,
        tipAlong: 1,
        thumbTerminalAcross: 0.16,
        thumbTerminalAlong: 0.27,
      },
    };
    withGeometry(geometry, () => {
      for (const { letter } of RECOGNIZED_ALPHABET) {
        expect(GestureClassifier.classify(samplePoints, false, letter)?.letter).toBe('S');
      }
    });
  });

  it('regresión S vs E: contacto de yemas solo no convierte una S cruzada en E', () => {
    const geometry: AnalyzedHandGeometry = {
      ...baseGeometry,
      isFist: true,
      thumbFistSlot: 'T',
      distances: {
        ...baseGeometry.distances,
        indexLength: 1,
        middleLength: 1,
        compactCount: 3,
        thumbToIndexTip: 0.26,
        thumbToMiddleTip: 0.05,
        thumbAcross: 0.26,
        thumbAlong: 1.04,
        tipAlong: 1.08,
        thumbTerminalAcross: 0.21,
        thumbTerminalAlong: 0.22,
      },
    };
    withGeometry(geometry, () => {
      expect(GestureClassifier.classify(samplePoints)?.letter).toBe('S');
    });
    withGeometry(
      {
        ...geometry,
        distances: { ...geometry.distances, thumbTerminalAcross: 0.02, thumbTerminalAlong: 0.25 },
      },
      () => {
        expect(GestureClassifier.classify(samplePoints)?.letter).toBe('E');
      }
    );
  });
});
