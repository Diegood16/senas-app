import { expect, test } from '@playwright/test';

test.describe('Cámara y MediaPipe local (prueba de humo en las 3 pantallas)', () => {
  test('carga MediaPipe solo bajo demanda, activa cámara en Academia y Transcriptor y J/Z no están rotas', async ({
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
    await expect(
      page.getByRole('heading', { name: /Aprende el alfabeto manual, una letra a la vez\./i })
    ).toBeVisible();
    expect(mediapipeResponses).toHaveLength(0);

    // Verificar que J y Z muestran su ilustración sin imagen rota en el panel de detalle.
    for (const letter of ['J', 'Z']) {
      await page.getByRole('button', { name: new RegExp(`^Letra ${letter}`, 'i') }).click();
      const img = page.locator('#view-dictionary article img').first();
      await expect(img).toBeVisible();
      await expect
        .poll(() =>
          img.evaluate(el => {
            const image = el as HTMLImageElement;
            return image.complete && image.naturalWidth > 0;
          })
        )
        .toBe(true);
    }

    // Academia: activar cámara -> modelo cargado -> estado activo.
    await page.getByRole('tab', { name: /Academia/i }).click();
    await expect(page.getByText(/Cámara apagada · nada se procesa/i)).toBeVisible();
    await page.getByRole('button', { name: /Activar cámara/i }).click();
    await expect(page.getByText(/Cámara activa · se procesa en tu dispositivo/i)).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole('heading', { name: /Escaneo general de la mano/i })).toBeVisible();

    const wasmRes = mediapipeResponses.find(r => r.url.endsWith('.wasm'));
    const modelRes = mediapipeResponses.find(r => r.url.endsWith('/hand_landmarker.task'));
    expect(wasmRes?.status).toBe(200);
    expect(wasmRes?.size).toBeGreaterThan(5_000_000);
    expect(modelRes?.status).toBe(200);
    expect(modelRes?.size).toBe(7_819_105);

    await page.getByRole('button', { name: /Detener cámara/i }).click();
    await expect(page.getByRole('button', { name: /Activar cámara/i })).toBeVisible();

    // Transcriptor: activar cámara -> modelo cargado -> estado activo.
    await page.getByRole('tab', { name: /Transcriptor/i }).click();
    await page.getByRole('button', { name: /Activar cámara/i }).click();
    await expect(page.getByText(/Cámara activa · se procesa en tu dispositivo/i)).toBeVisible({
      timeout: 20_000,
    });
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
  });
});
