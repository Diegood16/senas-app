import { expect, test } from '@playwright/test';

test.describe('PWA y funcionamiento sin conexión', () => {
  test('tras una primera carga con cámara, la app y MediaPipe funcionan 100 % sin red', async ({
    page,
    context,
  }) => {
    const dictionaryMediapipeReqs: string[] = [];
    page.on('request', req => {
      if (req.url().includes('/mediapipe/')) {
        dictionaryMediapipeReqs.push(req.url());
      }
    });

    // 1. Primera carga en línea (Diccionario): SW se instala sin descargar MediaPipe
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /Aprende el alfabeto manual, una letra a la vez\./i })
    ).toBeVisible();

    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);
    expect(dictionaryMediapipeReqs).toHaveLength(0);

    // 2. Activar cámara una vez en Academia para cachear MediaPipe (WASM + .task) bajo demanda
    await page.getByRole('tab', { name: /Academia/i }).click();
    await page.getByRole('button', { name: /Activar cámara/i }).click();
    await expect(page.getByText(/Cámara activa · se procesa en tu dispositivo/i)).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole('button', { name: /Detener cámara/i }).click();

    // Confirmar que los recursos de shell y MediaPipe están realmente en Cache Storage
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const [shell, task, wasm] = await Promise.all([
            caches.match('/index.html'),
            caches.match('/mediapipe/hand_landmarker.task'),
            caches.match('/mediapipe/wasm/vision_wasm_internal.wasm'),
          ]);
          return Boolean(shell && task && wasm);
        })
      )
      .toBe(true);

    // 3. Desconectar la red por completo
    await context.setOffline(true);

    // 4. Recargar sin conexión: Diccionario y Academia con cámara siguen funcionando
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Aprende el alfabeto manual, una letra a la vez\./i })
    ).toBeVisible();

    // Ajustes muestra el aviso honesto "Listo para usar sin conexión"
    await page.getByRole('button', { name: /Ajustes/i }).click();
    await expect(page.getByText('Listo para usar sin conexión')).toBeVisible();
    await page.keyboard.press('Escape');

    // Activar cámara en Academia sin red usando el modelo y WASM cacheados
    await page.getByRole('tab', { name: /Academia/i }).click();
    await page.getByRole('button', { name: /Activar cámara/i }).click();
    await expect(page.getByText(/Cámara activa · se procesa en tu dispositivo/i)).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole('button', { name: /Detener cámara/i }).click();

    await context.setOffline(false);
  });
});
