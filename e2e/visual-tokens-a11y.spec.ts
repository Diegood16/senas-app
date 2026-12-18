import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

async function assertNoBlueWhiteBorderOrSmallText(page: Page) {
  const report = await page.evaluate(() => {
    const blueBackgrounds: string[] = [];
    const whiteBorders: string[] = [];
    const tinyTexts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);

    while (walker.nextNode()) {
      const el = walker.currentNode as HTMLElement;
      const style = getComputedStyle(el);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        Number(style.opacity) === 0
      ) {
        continue;
      }

      const bgMatch = style.backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (bgMatch) {
        const [, r, g, b] = bgMatch.map(Number);
        if (b > r + 25 && b > g + 10) {
          blueBackgrounds.push(`${el.tagName}.${el.className}: ${style.backgroundColor}`);
        }
      }

      const sides = [
        ['Top', style.borderTopWidth, style.borderTopStyle, style.borderTopColor],
        ['Right', style.borderRightWidth, style.borderRightStyle, style.borderRightColor],
        ['Bottom', style.borderBottomWidth, style.borderBottomStyle, style.borderBottomColor],
        ['Left', style.borderLeftWidth, style.borderLeftStyle, style.borderLeftColor],
      ] as const;
      for (const [side, width, borderStyle, color] of sides) {
        if (parseFloat(width) > 0 && borderStyle !== 'none' && color === 'rgb(255, 255, 255)') {
          whiteBorders.push(`${el.tagName}.${el.className} (${side}): ${color}`);
        }
      }

      const hasDirectText = Array.from(el.childNodes).some(
        n => n.nodeType === Node.TEXT_NODE && (n.textContent || '').trim().length > 0
      );
      if (hasDirectText && !el.classList.contains('sr-only')) {
        const fontSize = parseFloat(style.fontSize);
        if (fontSize < 12.9) {
          tinyTexts.push(`${el.tagName} "${el.textContent?.trim().slice(0, 30)}" -> ${fontSize}px`);
        }
      }
    }

    return { blueBackgrounds, whiteBorders, tinyTexts };
  });

  expect(report.blueBackgrounds).toEqual([]);
  expect(report.whiteBorders).toEqual([]);
  expect(report.tinyTexts).toEqual([]);
}

async function runAxeCheck(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();

  const seriousOrCritical = results.violations.filter(
    v => v.impact === 'serious' || v.impact === 'critical'
  );
  const contrastViolations = results.violations.filter(v => v.id === 'color-contrast');

  expect(contrastViolations).toEqual([]);
  expect(seriousOrCritical).toEqual([]);
}

test.describe('Tokens visuales, tipografía local y accesibilidad (axe)', () => {
  for (const theme of ['dark', 'light'] as const) {
    test(`verifica colores calculados, fuentes locales, sin azules y axe en tema ${theme}`, async ({
      page,
    }) => {
      await page.addInitScript(t => {
        window.localStorage.setItem('senalink-theme', t);
      }, theme);

      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);

      // Fuentes reales cargadas localmente
      const fontStatus = await page.evaluate(() => {
        const loadedFamilies = new Set<string>();
        for (const face of document.fonts) {
          if (face.status === 'loaded') {
            loadedFamilies.add(face.family.replace(/['"]/g, ''));
          }
        }
        return Array.from(loadedFamilies);
      });
      expect(fontStatus).toContain('Bricolage Grotesque');
      expect(fontStatus).toContain('Figtree');

      // Colores calculados del tema
      const expectedBodyBg = theme === 'dark' ? 'rgb(16, 22, 20)' : 'rgb(243, 245, 238)';
      const expectedSurfaceBg = theme === 'dark' ? 'rgb(23, 33, 30)' : 'rgb(255, 255, 255)';
      const expectedBorder = theme === 'dark' ? 'rgb(38, 51, 46)' : 'rgb(211, 219, 208)';
      const expectedIlluBg = theme === 'dark' ? 'rgb(237, 241, 236)' : 'rgb(255, 255, 255)';

      const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bodyBg).toBe(expectedBodyBg);

      const primaryCta = page.getByRole('button', { name: /Practicar con mi cámara/i });
      const ctaStyles = await primaryCta.evaluate(el => ({
        bg: getComputedStyle(el).backgroundColor,
        color: getComputedStyle(el).color,
      }));
      expect(ctaStyles.bg).toBe('rgb(215, 242, 92)');
      expect(ctaStyles.color).toBe('rgb(16, 22, 20)');

      const activeTab = page.getByRole('tab', { name: /Diccionario/i });
      const tabStyles = await activeTab.evaluate(el => ({
        bg: getComputedStyle(el).backgroundColor,
        color: getComputedStyle(el).color,
      }));
      expect(tabStyles.bg).toBe('rgb(215, 242, 92)');
      expect(tabStyles.color).toBe('rgb(16, 22, 20)');

      // Tarjeta seleccionada y no seleccionada en la rejilla del Diccionario
      const cardA = page.getByRole('button', { name: /^Letra A$/i });
      const cardAStyles = await cardA.evaluate(el => ({
        bg: getComputedStyle(el).backgroundColor,
        color: getComputedStyle(el).color,
      }));
      expect(cardAStyles.bg).toBe('rgb(215, 242, 92)');
      expect(cardAStyles.color).toBe('rgb(16, 22, 20)');

      const cardB = page.getByRole('button', { name: /^Letra B$/i });
      const cardBStyles = await cardB.evaluate(el => ({
        bg: getComputedStyle(el).backgroundColor,
        borderColor: getComputedStyle(el).borderTopColor,
      }));
      expect(cardBStyles.bg).toBe(expectedSurfaceBg);
      expect(cardBStyles.borderColor).toBe(expectedBorder);

      // Panel de detalle y contenedor de ilustración
      const detailPanel = page.locator('article[aria-labelledby="detail-title"]');
      const panelStyles = await detailPanel.evaluate(el => ({
        bg: getComputedStyle(el).backgroundColor,
        borderColor: getComputedStyle(el).borderTopColor,
      }));
      expect(panelStyles.bg).toBe(expectedSurfaceBg);
      expect(panelStyles.borderColor).toBe(expectedBorder);

      const illuBg = await detailPanel
        .locator('img')
        .first()
        .evaluate(el => getComputedStyle(el.parentElement!).backgroundColor);
      expect(illuBg).toBe(expectedIlluBg);

      // Diccionario: sin azul/cian, sin bordes blancos puros, sin textos < 13px, axe limpio
      await assertNoBlueWhiteBorderOrSmallText(page);
      await runAxeCheck(page);

      // Academia: sin azul/cian, sin bordes blancos puros, sin textos < 13px, axe limpio
      await page.getByRole('tab', { name: /Academia/i }).click();
      await page.waitForTimeout(250);
      await assertNoBlueWhiteBorderOrSmallText(page);
      await runAxeCheck(page);

      // Transcriptor: sin azul/cian, sin bordes blancos puros, sin textos < 13px, axe limpio
      await page.getByRole('tab', { name: /Transcriptor/i }).click();
      await page.waitForTimeout(250);
      await assertNoBlueWhiteBorderOrSmallText(page);
      await runAxeCheck(page);
    });
  }

  for (const vp of [
    { name: 'escritorio', width: 1280, height: 800 },
    { name: 'móvil', width: 390, height: 844 },
  ]) {
    test(`escenario de cámara sin elementos solapados (${vp.name})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.getByRole('tab', { name: /Academia/i }).click();

      const stage = page.getByTestId('camera-stage-box');
      await expect(stage).toBeVisible();

      const statusChip = stage.getByText('Cámara apagada · nada se procesa');
      const heading = stage.getByRole('heading', { name: 'Muestra la palma abierta' });
      const activateBtn = stage.getByRole('button', { name: /Activar cámara/i });
      const detectBox = stage.getByText('Detectando').locator('..').locator('..');

      const rects = await Promise.all([
        stage.boundingBox(),
        statusChip.boundingBox(),
        heading.boundingBox(),
        activateBtn.boundingBox(),
        detectBox.boundingBox(),
      ]);

      const [stageBox, chipBox, headingBox, btnBox, badgeBox] = rects;
      expect(stageBox).not.toBeNull();
      expect(chipBox).not.toBeNull();
      expect(headingBox).not.toBeNull();
      expect(btnBox).not.toBeNull();
      expect(badgeBox).not.toBeNull();

      const boxes = [
        { name: 'chip', box: chipBox! },
        { name: 'título', box: headingBox! },
        { name: 'botón Activar cámara', box: btnBox! },
        { name: 'cuadro Detectando', box: badgeBox! },
      ];

      for (const item of boxes) {
        expect(item.box.x).toBeGreaterThanOrEqual(stageBox!.x - 1);
        expect(item.box.y).toBeGreaterThanOrEqual(stageBox!.y - 1);
        expect(item.box.x + item.box.width).toBeLessThanOrEqual(stageBox!.x + stageBox!.width + 1);
        expect(item.box.y + item.box.height).toBeLessThanOrEqual(
          stageBox!.y + stageBox!.height + 1
        );
      }

      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i].box;
          const b = boxes[j].box;
          const overlaps =
            a.x < b.x + b.width - 1 &&
            a.x + a.width - 1 > b.x &&
            a.y < b.y + b.height - 1 &&
            a.y + a.height - 1 > b.y;
          expect(overlaps, `${boxes[i].name} se solapa con ${boxes[j].name}`).toBe(false);
        }
      }
    });
  }

  test('diálogo de Ajustes atrapa foco y cierra con Escape devolviendo foco al botón', async ({
    page,
  }) => {
    await page.goto('/');
    const settingsBtn = page.getByRole('button', { name: /Ajustes/i });
    await settingsBtn.click();

    const dialog = page.getByRole('dialog', { name: /Ajustes/i });
    await expect(dialog).toBeVisible();

    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const inside = await dialog.evaluate(el => el.contains(document.activeElement));
      expect(inside).toBe(true);
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    const focusedOnTrigger = await settingsBtn.evaluate(el => document.activeElement === el);
    expect(focusedOnTrigger).toBe(true);
  });

  test('reflujo a 320px sin desbordamiento horizontal y objetivos táctiles >= 44px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');

    for (const tabRegex of [/Diccionario/i, /Academia/i, /Transcriptor/i]) {
      await page.getByRole('tab', { name: tabRegex }).click();
      await page.waitForTimeout(250);

      const layout = await page.evaluate(() => {
        const overflow =
          document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const smallTargets: string[] = [];
        const controls = document.querySelectorAll('header button, nav button, main button');
        for (const el of controls) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && rect.height < 43.5) {
            smallTargets.push(
              `${el.textContent?.trim() || el.getAttribute('aria-label')}: ${rect.height}px`
            );
          }
        }
        return { overflow, smallTargets };
      });

      expect(layout.overflow, `Desbordamiento en 320px (${tabRegex})`).toBeLessThanOrEqual(1);
      expect(layout.smallTargets, `Botones < 44px (${tabRegex})`).toEqual([]);
    }
  });

  for (const errorCase of [
    { name: 'NotAllowedError', expectedHeading: /Permiso de cámara denegado/i },
    { name: 'NotFoundError', expectedHeading: /No se encontró una cámara compatible/i },
  ]) {
    test(`estado de error ${errorCase.name} pasa axe WCAG 2.2 AA sin violaciones`, async ({
      page,
    }) => {
      await page.addInitScript(errName => {
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: {
            getUserMedia: () => Promise.reject(new DOMException('Mock error', errName)),
          },
        });
      }, errorCase.name);

      await page.goto('/');
      await page.getByRole('tab', { name: /Academia/i }).click();
      await page.getByRole('button', { name: /Activar cámara/i }).click();
      await expect(page.getByRole('heading', { name: errorCase.expectedHeading })).toBeVisible();
      await runAxeCheck(page);
    });
  }

  test('Transcriptor: modo Pantalla grande escala texto, pasa axe y cierra con Escape', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: /Transcriptor/i }).click();

    const trigger = page.getByRole('button', { name: /Pantalla grande/i });
    await expect(trigger).toBeDisabled();

    const textarea = page.locator('#transcription-text');
    await textarea.fill('HOLA CLASE');
    await expect(trigger).toBeEnabled();

    await trigger.click();
    const dialog = page.getByRole('dialog', { name: /Pizarra en pantalla grande/i });
    await expect(dialog).toBeVisible();

    const textNode = dialog.getByTestId('fullscreen-board-text');
    const sizeBefore = await textNode.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    await dialog.getByRole('button', { name: /Aumentar tamaño de texto/i }).click();
    const sizeAfter = await textNode.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(sizeAfter).toBeGreaterThan(sizeBefore);

    await runAxeCheck(page);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    const focusReturned = await trigger.evaluate(el => document.activeElement === el);
    expect(focusReturned).toBe(true);
  });

  test('Diccionario: lámina imprimible muestra 26 letras y oculta cabecera/pie en @media print', async ({
    page,
  }) => {
    await page.goto('/');
    const sheet = page.getByTestId('printable-alphabet-sheet');
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('button', { name: /Imprimir alfabeto/i })).toBeVisible();

    await page.emulateMedia({ media: 'print' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('print-letter-card')).toHaveCount(26);
    await expect(sheet).toContainText('© SeñaLink');
    await expect(sheet).not.toContainText('vercel.app');
    await expect(page.locator('header')).toBeHidden();
    await expect(page.locator('footer')).toBeHidden();

    // Todas las 26 ilustraciones deben estar cargadas y visibles al imprimir
    await expect
      .poll(() =>
        sheet.locator('img').evaluateAll(imgs =>
          imgs.filter(img => {
            const el = img as HTMLImageElement;
            return el.complete && el.naturalWidth > 0;
          }).length
        )
      )
      .toBe(26);
  });
});
