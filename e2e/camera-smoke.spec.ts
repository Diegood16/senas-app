import { expect, test } from '@playwright/test';

test.describe('Cámara y MediaPipe local (prueba de humo)', () => {
  test('carga MediaPipe solo bajo demanda, activa la cámara y muestra estado activo', async ({
    page,
  }) => {
    const mediapipeResponses: Array<{ url: string; status: number; size: number }> = [];
    const pageErrors: string[] = [];

    page.on('pageerror', err => pageErrors.push(err.message));
    page.on('response', async response => {
      const url = response.url();
      if (url.includes('/mediapipe/')) {
        const body = await response.body().catch(() => Buffer.alloc(0));
        mediapipeResponses.push({ url, status: response.status(), size: body.length });
      }
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Diccionario dactilológico/i })).toBeVisible();
    // Privacidad: 0 descargas de MediaPipe al abrir el Diccionario.
    expect(mediapipeResponses).toHaveLength(0);

    // Verificar que J y Z no tienen imágenes rotas en el Diccionario.
    for (const letter of ['J', 'Z']) {
      const card = page.getByRole('button', { name: new RegExp(`^Letra ${letter}`, 'i') });
      await expect(card).toBeVisible();
      const img = card.locator('img');
      const naturalWidth = await img.evaluate(el => (el as HTMLImageElement).naturalWidth);
      expect(naturalWidth).toBeGreaterThan(0);
    }

    // Ir a Academia y activar la cámara.
    await page.getByRole('tab', { name: /Academia/i }).click();
    const activateButton = page.getByRole('button', { name: /Activar cámara/i });
    await expect(activateButton).toBeVisible();
    await activateButton.click();

    // Debe mostrar el estado activo y el escaneo de calibración, sin volver a inactivo.
    await expect(page.getByText(/Cámara activa · se procesa en tu dispositivo/i)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { name: /Escaneo general de la mano/i })).toBeVisible();

    // Esperar 1,5 s para confirmar que el ciclo de vida no destruye la cámara tras re-renders.
    await page.waitForTimeout(1500);
    await expect(page.getByText(/Cámara activa · se procesa en tu dispositivo/i)).toBeVisible();

    // Verificar que tanto WASM como hand_landmarker.task se sirvieron completos desde localhost.
    const wasmRes = mediapipeResponses.find(r => r.url.endsWith('.wasm'));
    const modelRes = mediapipeResponses.find(r => r.url.endsWith('/hand_landmarker.task'));
    expect(wasmRes?.status).toBe(200);
    expect(wasmRes?.size).toBeGreaterThan(5_000_000);
    expect(modelRes?.status).toBe(200);
    expect(modelRes?.size).toBe(7_819_105);

    // Detener cámara vuelve a estado inactivo limpiamente.
    await page.getByRole('button', { name: /Detener cámara/i }).click();
    await expect(page.getByRole('button', { name: /Activar cámara/i })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('fallback GPU→CPU funciona cuando WebGL no está disponible', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        type: string,
        ...args: unknown[]
      ): RenderingContext | null {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
          return null;
        }
        return original.apply(this, [type, ...args] as Parameters<typeof original>);
      } as typeof original;
    });

    await page.goto('/');
    await page.getByRole('tab', { name: /Academia/i }).click();
    await page.getByRole('button', { name: /Activar cámara/i }).click();

    await expect(page.getByText(/Cámara activa · se procesa en tu dispositivo/i)).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole('button', { name: /Detener cámara/i }).click();
    await expect(page.getByRole('button', { name: /Activar cámara/i })).toBeVisible();
  });
});
