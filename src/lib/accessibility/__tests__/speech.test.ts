import { describe, expect, it } from 'vitest';
import { formatTextForSpeech, scoreSpanishVoice } from '../speech';

describe('TextToSpeechHelper — voces naturales y normalización', () => {
  it('prioriza voces Neural/Natural y Google por sobre voces SAPI robóticas', () => {
    const robotic = {
      name: 'Microsoft Sabina - Spanish (Mexico)',
      lang: 'es-MX',
      localService: true,
      default: true,
    };
    const natural = {
      name: 'Microsoft Catalina Online (Natural) - Spanish (Chile)',
      lang: 'es-CL',
      localService: false,
      default: false,
    };
    const google = {
      name: 'Google español de Estados Unidos',
      lang: 'es-US',
      localService: false,
      default: false,
    };

    expect(scoreSpanishVoice(natural, true)).toBeGreaterThan(scoreSpanishVoice(robotic, true));
    expect(scoreSpanishVoice(google, true)).toBeGreaterThan(scoreSpanishVoice(robotic, true));
  });

  it('sin conexión prioriza voces locales para evitar fallos de red', () => {
    const onlineNatural = {
      name: 'Microsoft Catalina Online (Natural) - Spanish (Chile)',
      lang: 'es-CL',
      localService: false,
      default: false,
    };
    const localVoice = {
      name: 'Paulina (Enhanced)',
      lang: 'es-MX',
      localService: true,
      default: false,
    };

    expect(scoreSpanishVoice(localVoice, false)).toBeGreaterThan(
      scoreSpanishVoice(onlineNatural, false)
    );
  });

  it('normaliza texto en MAYÚSCULAS de la pizarra para lectura fluida sin afectar letras sueltas', () => {
    expect(formatTextForSpeech('HOLA MUNDO')).toBe('Hola mundo');
    expect(formatTextForSpeech('A')).toBe('A');
    expect(formatTextForSpeech('Hola clase')).toBe('Hola clase');
    expect(formatTextForSpeech('   ')).toBe('');
  });
});
