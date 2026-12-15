// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraStage } from '../CameraStage';

const loadModelMock = vi.fn();
const disposeMock = vi.fn();

vi.mock('../../hooks/useHandLandmarker', () => ({
  useHandLandmarker: () => ({
    loadModel: loadModelMock,
    detectForVideo: vi.fn(() => null),
    dispose: disposeMock,
  }),
  drawHandLandmarks: vi.fn(),
  hasWebGLSupport: vi.fn(() => true),
}));

function makeDomError(name: string, message = name): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

/** Envuelve CameraStage con un padre que re-renderiza al dispararse onStop (caso de regresión). */
const StatefulHost: React.FC = () => {
  const [, setStopCount] = useState(0);
  const [, setAnnounced] = useState('');
  return (
    <CameraStage
      isMirrored
      onLandmarksDetected={() => {}}
      onStop={() => setStopCount(c => c + 1)}
      onAnnounce={msg => setAnnounced(msg)}
    />
  );
};

describe('CameraStage — errores visibles y botón de reintento', () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalIsSecureContext = window.isSecureContext;

  beforeEach(() => {
    loadModelMock.mockReset();
    disposeMock.mockReset();
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: originalIsSecureContext,
    });
  });

  it('muestra mensaje claro y botón Reintentar cuando getUserMedia rechaza con NotAllowedError', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(makeDomError('NotAllowedError'));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    render(<StatefulHost />);
    fireEvent.click(screen.getByRole('button', { name: /Activar cámara/i }));

    await waitFor(() => {
      expect(screen.getByText('Permiso de cámara denegado')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Habilita el acceso a la cámara en la configuración del navegador/i)
    ).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /Reintentar/i });
    expect(retryBtn).toBeInTheDocument();
    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(getUserMedia).toHaveBeenCalledTimes(2);
    });
  });

  it('muestra mensaje claro y botón Reintentar cuando getUserMedia rechaza con NotFoundError', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(makeDomError('NotFoundError'));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    render(<StatefulHost />);
    fireEvent.click(screen.getByRole('button', { name: /Activar cámara/i }));

    await waitFor(() => {
      expect(screen.getByText('No se encontró una cámara compatible')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Conecta una cámara web o revisa que el dispositivo tenga una cámara/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reintentar/i })).toBeInTheDocument();
  });

  it('muestra mensaje claro cuando la cámara está en uso (NotReadableError)', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(makeDomError('NotReadableError'));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    render(<StatefulHost />);
    fireEvent.click(screen.getByRole('button', { name: /Activar cámara/i }));

    await waitFor(() => {
      expect(screen.getByText('No se pudo abrir la cámara')).toBeInTheDocument();
    });
    expect(screen.getByText(/Puede estar en uso por otra aplicación/i)).toBeInTheDocument();
  });

  it('muestra mensaje claro cuando el navegador no soporta getUserMedia', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });

    render(<StatefulHost />);
    fireEvent.click(screen.getByRole('button', { name: /Activar cámara/i }));

    await waitFor(() => {
      expect(screen.getByText('Este navegador no permite acceder a la cámara')).toBeInTheDocument();
    });
  });

  it('muestra mensaje claro cuando el contexto no es seguro (sin HTTPS/localhost)', async () => {
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: false,
    });
    const getUserMedia = vi.fn().mockRejectedValue(makeDomError('SecurityError'));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    render(<StatefulHost />);
    fireEvent.click(screen.getByRole('button', { name: /Activar cámara/i }));

    await waitFor(() => {
      expect(screen.getByText('La cámara requiere un contexto seguro')).toBeInTheDocument();
    });
  });

  it('muestra mensaje claro con reintento si falla la carga del modelo MediaPipe', async () => {
    const stopTrack = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
    const getUserMedia = vi.fn().mockResolvedValue(fakeStream);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    loadModelMock.mockRejectedValue(new Error('WASM load failed'));

    render(<StatefulHost />);
    fireEvent.click(screen.getByRole('button', { name: /Activar cámara/i }));

    await waitFor(() => {
      expect(screen.getByText('No se pudo cargar el modelo de visión')).toBeInTheDocument();
    });
    expect(screen.getByText('Ver detalle')).toBeInTheDocument();
    expect(screen.getByText('WASM load failed')).toBeInTheDocument();
    expect(stopTrack).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Reintentar/i })).toBeInTheDocument();
  });
});
