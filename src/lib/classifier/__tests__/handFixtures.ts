import { HandLandmarks, Landmark3D } from '../../../types/vision';

// Mathematical poses, not captured hands. No claim of real-world accuracy.
const point = (x: number, y: number, z = 0): Landmark3D => ({ x, y, z });

const EXTENDED_MAP: Record<string, [number, number, number, number]> = {
  B: [1, 1, 1, 1],
  U: [1, 1, 0, 0],
  V: [1, 1, 0, 0],
  H: [1, 1, 0, 0],
  D: [1, 0, 0, 0],
  I: [0, 0, 0, 1],
  W: [1, 1, 1, 0],
  P: [1, 1, 0, 0],
  G: [1, 0, 0, 0],
  F: [0, 1, 1, 1],
  L: [1, 0, 0, 0],
  R: [1, 1, 0, 0],
  Y: [0, 0, 0, 1],
};

export function pose(letter: string): Landmark3D[] {
  const p: Landmark3D[] = Array.from({ length: 21 }, () => point(0, 0));
  const bases: Array<[number, number]> = [
    [-0.45, -1],
    [-0.15, -1.08],
    [0.18, -1],
    [0.45, -0.85],
  ];
  const extended = EXTENDED_MAP[letter] || [0, 0, 0, 0];

  for (let f = 0; f < 4; f++) {
    const i = 5 + f * 4;
    const [x, y] = bases[f];
    p[i] = point(x, y);
    if (extended[f]) {
      const dx =
        letter === 'V'
          ? f === 0
            ? -0.4
            : 0.3
          : letter === 'R'
            ? f === 0
              ? 0.35
              : -0.3
            : f < 2
              ? 0.08
              : 0;
      p[i + 1] = point(x + dx * 0.45, y - 0.5);
      p[i + 2] = point(x + dx * 0.8, y - 0.85);
      p[i + 3] = point(x + dx, y - 1.1);
    } else {
      p[i + 1] = point(x, y - 0.4);
      p[i + 2] = point(x, y - 0.13, -0.2);
      p[i + 3] = point(x, y + 0.05, -0.12);
    }
  }

  p[1] = point(-0.3, -0.25);
  p[2] = point(-0.6, -0.45);
  p[3] = point(-0.25, -0.55);
  p[4] = point(-0.1, -0.6);

  if (letter === 'D' || letter === 'P') p[4] = { ...p[12] };

  if (letter === 'C' || letter === 'O') {
    for (let f = 0; f < 4; f++) {
      const i = 5 + f * 4;
      const [x, y] = bases[f];
      p[i + 1] = point(x, y - 0.6);
      p[i + 2] = point(x * 0.5, -1.9, -0.1);
      p[i + 3] = point(x * 0.4, -1.65, -0.25);
    }
    p[4] = letter === 'O' ? point(-0.1, -1.65, -0.25) : point(-0.65, -1.25, -0.15);
  }

  if (letter === 'T' || letter === 'N' || letter === 'M') {
    const x = { T: -0.28, N: 0, M: 0.3 }[letter];
    p[4] = point(x, -1.08, -0.2);
  }

  if (letter === 'E') p[4] = point(-0.22, -0.99, -0.12);
  if (letter === 'S') p[4] = point(0, -0.65, -0.2);
  if (letter === 'A' || letter === 'L' || letter === 'Y' || letter === 'G') {
    p[3] = point(-0.85, -0.6);
    p[4] = point(-1.1, -0.75);
  }
  if (letter === 'F') p[4] = { ...p[8] };

  if (letter === 'H' || letter === 'G') {
    for (let i = 0; i < 21; i++) p[i] = point(-p[i].y, p[i].x, p[i].z);
  }
  if (letter === 'P') {
    for (let i = 0; i < 21; i++) p[i] = point(-p[i].x, -p[i].y, p[i].z);
  }

  return p;
}

export function imagePoints(
  p: Landmark3D[],
  scale = 0.16,
  aspectRatio = 4 / 3,
  mirror = false
): HandLandmarks {
  const centerX = (Math.min(...p.map(v => v.x)) + Math.max(...p.map(v => v.x))) / 2;
  const centerY = (Math.min(...p.map(v => v.y)) + Math.max(...p.map(v => v.y))) / 2;
  const image: HandLandmarks = p.map(v =>
    point(
      0.5 + (v.x - centerX) * scale * (mirror ? -1 : 1),
      0.5 + (v.y - centerY) * scale * aspectRatio,
      v.z * scale
    )
  );
  image.aspectRatio = aspectRatio;
  return image;
}

export function straightenThumb(p: Landmark3D[]): void {
  const tip = p[4];
  const start = p[1];
  for (const [i, t] of [
    [2, 0.35],
    [3, 0.7],
  ] as const) {
    p[i] = {
      x: start.x + (tip.x - start.x) * t,
      y: start.y + (tip.y - start.y) * t,
      z: start.z + (tip.z - start.z) * t,
    };
  }
}
