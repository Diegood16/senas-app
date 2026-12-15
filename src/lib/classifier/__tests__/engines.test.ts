import { describe, expect, it } from 'vitest';
import {
  DebounceEngine,
  LiveObservation,
  LiveTranscriptionEngine,
  PoseHoldEngine,
  RecognitionSamples,
} from '../index';
import { imagePoints, pose } from './handFixtures';

function liveDriver(engine = new LiveTranscriptionEngine()) {
  let now = 0;
  const events: string[] = [];
  return {
    engine,
    events,
    run(letter: string | null, duration: number, options: Partial<LiveObservation> = {}) {
      const end = now + duration;
      for (; now < end; now += 40) {
        const decision = engine.process({
          letter,
          score: letter ? 0.9 : 0,
          tracking: 'ready',
          now,
          ...options,
        });
        if (decision.confirmedLetter) events.push(decision.confirmedLetter);
        if (decision.addSpace) events.push(' ');
      }
    },
  };
}

describe('DebounceEngine', () => {
  it('emite letra estable una sola vez y descarta baja confianza', () => {
    const engine = new DebounceEngine();
    expect(engine.process('A', 0.94, 0).confirmedLetter).toBeNull();
    expect(engine.process('A', 0.94, 450).confirmedLetter).toBe('A');
    expect(engine.process('A', 0.94, 1000).confirmedLetter).toBeNull();
    expect(engine.process('B', 0.2, 1500).confirmedLetter).toBeNull();
  });

  it('un fallo breve tras retención prolongada no duplica la letra', () => {
    const engine = new DebounceEngine();
    engine.process('A', 0.94, 0);
    engine.process('A', 0.94, 450);
    engine.process('A', 0.94, 2000);
    engine.process(null, 0, 2016);
    engine.process('A', 0.94, 2032);
    expect(engine.process('A', 0.94, 2482).confirmedLetter).toBeNull();
  });

  it('permite repetir la misma letra tras ausencia sostenida', () => {
    const engine = new DebounceEngine();
    engine.process('A', 0.94, 0);
    engine.process('A', 0.94, 450);
    engine.process(null, 0, 500);
    engine.process(null, 0, 1100);
    engine.process('A', 0.94, 1200);
    expect(engine.process('A', 0.94, 1650).confirmedLetter).toBe('A');
  });
});

describe('PoseHoldEngine (Academia)', () => {
  it('pausa en huecos breves sin contar el hueco como evidencia', () => {
    const engine = new PoseHoldEngine();
    for (let t = 0; t <= 400; t += 50) {
      expect(engine.process('C', 'C', t, 800).confirmed).toBe(false);
    }
    expect(engine.process(null, 'C', 450, 800).progress).toBe(50);
    expect(engine.process('C', 'C', 500, 800).progress).toBe(50);
    for (let t = 550; t < 900; t += 50) {
      expect(engine.process('C', 'C', t, 800).confirmed).toBe(false);
    }
    expect(engine.process('C', 'C', 900, 800).confirmed).toBe(true);
  });

  it('reinicia ante desajuste sostenido, cambio de objetivo o cuadros dispersos', () => {
    const engine = new PoseHoldEngine();
    for (let t = 0; t <= 400; t += 50) engine.process('D', 'D', t, 800);
    expect(engine.process('O', 'D', 650, 800).progress).toBe(0);
    engine.process('D', 'D', 700, 800);
    expect(engine.process('E', 'E', 750, 800).progress).toBe(0);
    expect(engine.process('E', 'E', 2000, 800).confirmed).toBe(false);
  });
});

describe('LiveTranscriptionEngine (Transcriptor)', () => {
  it('confirma letras estables una vez e ignora transiciones breves', () => {
    const live = liveDriver();
    live.run('A', 1000);
    live.run('B', 160);
    live.run('A', 1000);
    live.run('C', 1000);
    expect(live.events).toEqual(['A', 'C']);
  });

  it('exige observaciones reales y no confirma con cuadros dispersos', () => {
    const engine = new LiveTranscriptionEngine();
    for (const now of [0, 1000, 2000, 3000]) {
      expect(
        engine.process({ letter: 'A', score: 0.9, tracking: 'ready', now }).confirmedLetter
      ).toBeNull();
    }
  });

  it('confirma de forma conservadora con frecuencia baja pero continua', () => {
    const engine = new LiveTranscriptionEngine();
    const emitted: string[] = [];
    for (let now = 0; now <= 2200; now += 200) {
      const result = engine.process({ letter: 'S', score: 0.9, tracking: 'ready', now });
      if (result.confirmedLetter) emitted.push(result.confirmedLetter);
    }
    expect(emitted).toEqual(['S']);
  });

  it('ambigüedad, mala calidad y recalibración no duplican ni añaden espacios', () => {
    for (const options of [
      { tracking: 'ready' as const },
      { tracking: 'poor-quality' as const },
      { tracking: 'calibrating' as const },
    ]) {
      const live = liveDriver();
      live.run('A', 1000);
      live.run(null, 2000, options);
      live.run('A', 1000);
      expect(live.events).toEqual(['A']);
    }
  });

  it('ausencia real rearma repeticiones y añade un espacio tras pausa larga', () => {
    const live = liveDriver();
    live.run('A', 1000);
    live.run(null, 760, { tracking: 'absent' });
    live.run('A', 1000);
    expect(live.events).toEqual(['A', 'A']);
    live.run(null, 2400, { tracking: 'absent' });
    live.run(null, 1000, { tracking: 'absent' });
    expect(live.events).toEqual(['A', 'A', ' ']);
  });

  it('pérdida breve pausa la confirmación sin contar tiempo ausente', () => {
    const live = liveDriver();
    live.run('A', 400);
    live.run(null, 120, { tracking: 'absent' });
    live.run('A', 320);
    expect(live.events).toEqual([]);
    live.run('A', 160);
    expect(live.events).toEqual(['A']);
  });

  it('pausa conserva supresión de duplicados y allowRepeat habilita repetir', () => {
    const live = liveDriver();
    live.run('S', 1000);
    live.engine.interrupt();
    live.run('S', 1000);
    expect(live.events).toEqual(['S']);
    live.engine.allowRepeat();
    live.run('S', 1000);
    expect(live.events).toEqual(['S', 'S']);
  });

  it('un ritmo más pausado cambia el tiempo requerido, no la letra reconocida', () => {
    const live = liveDriver();
    live.engine.setHoldMs(1100);
    live.run('E', 1000);
    expect(live.events).toEqual([]);
    live.run('E', 200);
    expect(live.events).toEqual(['E']);
  });

  it('lecturas de baja puntuación nunca entran al texto', () => {
    const live = liveDriver();
    live.run('S', 3000, { score: 0.5 });
    expect(live.events).toEqual([]);
  });

  it('filtro de movimiento rechaza geometría cambiante aunque la etiqueta sea constante', () => {
    const live = liveDriver();
    for (let i = 0; i < 30; i++) {
      live.run('A', 40, { points: imagePoints(pose(i % 2 ? 'B' : 'A')) });
    }
    expect(live.events).toEqual([]);
    live.run('A', 1000, { points: imagePoints(pose('A')) });
    expect(live.events).toEqual(['A']);
  });
});

describe('RecognitionSamples (modo ?investigacion=1)', () => {
  it('buffer v1 (Academia) solo guarda puntos, está acotado y copia la entrada', () => {
    const buffer = new RecognitionSamples();
    expect(buffer.snapshot('E', 'Right')).toBeNull();
    const p = imagePoints(pose('E'));
    for (let t = 0; t <= 5000; t += 90) buffer.add(t, p, 'S');
    const raw = buffer.snapshot('E', 'Right');
    expect(raw).not.toBeNull();
    const snapshot = JSON.parse(raw!);
    expect(snapshot.frames.length).toBeLessThanOrEqual(40);
    expect(snapshot.frames.at(-1).timeMs - snapshot.frames[0].timeMs).toBeLessThanOrEqual(3000);
    p[4].x = 99;
    expect(JSON.parse(buffer.snapshot('E', 'Right')!).frames[0].points[4].x).not.toBe(99);
    expect(snapshot.intendedLetter).toBe('E');
    expect(snapshot.frames[0].detected).toBe('S');
  });

  it('buffer v2 (Transcriptor) preserva contexto de secuencia y ritmo personal', () => {
    const buffer = new RecognitionSamples(12000, 160);
    for (let now = 0; now < 14000; now += 90) {
      buffer.add(now, imagePoints(pose('S')), 'S', {
        tracking: 'ready',
        confirmedLetter: now === 900 ? 'S' : null,
        paused: false,
      });
    }
    const sample = JSON.parse(buffer.snapshotTranscription('HOLA', 'SS', 'Right')!);
    expect(sample.version).toBe(2);
    expect(sample.intendedText).toBe('HOLA');
    expect(sample.actualText).toBe('SS');
    expect(sample.frames.length).toBeGreaterThan(40);
    expect(sample.frames.length).toBeLessThanOrEqual(160);
    expect(sample.frames.every((f: { detected: string }) => f.detected === 'S')).toBe(true);

    const shortBuffer = new RecognitionSamples(12000, 160);
    shortBuffer.add(0, imagePoints(pose('S')), 'S', { tracking: 'ready' });
    shortBuffer.add(30, imagePoints(pose('S')), 'S', {
      tracking: 'ready',
      confirmedLetter: 'S',
    });
    const shortSample = JSON.parse(
      shortBuffer.snapshotTranscription('S', 'S', 'Right', undefined, 1100)!
    );
    expect(shortSample.frames).toHaveLength(2);
    expect(shortSample.frames[1].confirmedLetter).toBe('S');
    expect(shortSample.holdMs).toBe(1100);
  });
});
