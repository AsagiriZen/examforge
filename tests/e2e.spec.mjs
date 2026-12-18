import { test, expect } from '@playwright/test';

// Cache external CDN scripts in memory across tests in this worker so
// Tailwind/Lucide/PDF.js aren't re-downloaded 6 times on every fresh context.
const cdnCache = new Map();

/**
 * Attach strict error/dialog collectors, stub Vercel-only analytics routes,
 * and reuse cached CDN responses across contexts for fast local runs.
 */
async function prepareAppPage(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const nativeDialogs = [];

  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('dialog', async (dialog) => {
    nativeDialogs.push(`${dialog.type()}: ${dialog.message()}`);
    await dialog.dismiss();
  });

  // Skip the first-run spotlight tour overlays so they never intercept clicks
  await page.addInitScript(() => {
    try {
      localStorage.setItem('fp_tour_seen_bank', '1');
      localStorage.setItem('fp_tour_seen_import', '1');
      localStorage.setItem('fp_tour_seen_tests', '1');
      localStorage.setItem('fp_tour_seen_cbt', '1');
    } catch {}
  });

  await page.route('**/_vercel/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript; charset=utf-8',
      body: ''
    });
  });

  await page.route(/^https:\/\/(cdn\.tailwindcss\.com|unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)\//, async (route) => {
    const url = route.request().url();
    const cached = cdnCache.get(url);
    if (cached) {
      await route.fulfill(cached);
      return;
    }
    try {
      const response = await route.fetch();
      const body = await response.body();
      const entry = {
        status: response.status(),
        headers: response.headers(),
        body
      };
      if (response.ok()) cdnCache.set(url, entry);
      await route.fulfill(entry);
    } catch {
      await route.abort();
    }
  });

  return { pageErrors, consoleErrors, nativeDialogs };
}

async function bootApp(page) {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#db-badge-text')).toHaveText('IndexedDB Active', { timeout: 15_000 });
  await expect(page.locator('#nav-bank-count')).not.toHaveText('0');
}

async function openBankPhysics(page) {
  await page.locator('#desktop-nav button[data-tab="bank"]').click();
  await expect(page.locator('#view-bank')).toBeVisible();
  const physicsCard = page.locator('#view-bank [data-bank-subj="Physics"]');
  await expect(physicsCard).toBeVisible();
  await physicsCard.click();
  await expect(page.locator('#bank-chap-search')).toBeVisible();
}

test.describe('ForgePrep E2E Smoke Suite', () => {
  test('1. App boots cleanly with zero uncaught page errors or console errors', async ({ page }) => {
    const { pageErrors, consoleErrors, nativeDialogs } = await prepareAppPage(page);

    await bootApp(page);

    await expect(page.locator('#view-home')).toBeVisible();
    await expect(page.locator('#app-sidebar')).toContainText('ForgePrep');
    expect(pageErrors, 'Uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Console errors').toEqual([]);
    expect(nativeDialogs, 'Unexpected native dialogs').toEqual([]);
  });

  test('2. 3-theme cycle (Light -> Soft Grey -> Dark -> Light) updates root theme state', async ({ page }) => {
    const { pageErrors, consoleErrors } = await prepareAppPage(page);
    await bootApp(page);

    const html = page.locator('html');
    const toggleBtn = page.locator('#theme-toggle-btn');
    const toggleLabel = page.locator('#theme-toggle-label');

    // Initial state: Light
    await expect(toggleLabel).toHaveText('Light');
    await expect(html).not.toHaveClass(/soft-mode/);
    await expect(html).not.toHaveClass(/dark-mode/);
    await expect(html).not.toHaveClass(/\bdark\b/);

    // Light -> Soft Grey
    await toggleBtn.click();
    await expect(toggleLabel).toHaveText('Soft');
    await expect(html).toHaveClass(/soft-mode/);
    await expect(html).not.toHaveClass(/dark-mode/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('examforge_theme'))).toBe('soft');

    // Soft Grey -> Dark
    await toggleBtn.click();
    await expect(toggleLabel).toHaveText('Dark');
    await expect(html).toHaveClass(/dark-mode/);
    await expect(html).toHaveClass(/\bdark\b/);
    await expect(html).not.toHaveClass(/soft-mode/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('examforge_theme'))).toBe('dark');

    // Dark -> Light
    await toggleBtn.click();
    await expect(toggleLabel).toHaveText('Light');
    await expect(html).not.toHaveClass(/soft-mode/);
    await expect(html).not.toHaveClass(/dark-mode/);
    await expect(html).not.toHaveClass(/\bdark\b/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('examforge_theme'))).toBe('light');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('3. Chapter rename persists across a full page reload (questions_light_index_v1)', async ({ page }) => {
    const { pageErrors, consoleErrors } = await prepareAppPage(page);
    await bootApp(page);
    await openBankPhysics(page);

    const origChap = 'Motion in a Straight Line';
    const renamedChap = 'Kinematics 1D E2E';

    const chapterCard = page.locator(`#view-bank [data-hf-card][data-hf-level="chapter"][data-hf-chap="${origChap}"]`);
    await expect(chapterCard).toBeVisible();
    await chapterCard.click({ button: 'right' });

    const ctxMenu = page.locator('#folder-context-menu');
    await expect(ctxMenu).toBeVisible();
    await ctxMenu.locator('[data-fcm-act="move"]').click();

    const hierModal = page.locator('#hier-folder-modal');
    await expect(hierModal).toBeVisible();
    await page.locator('#hier-inp-chap').fill(renamedChap);
    await page.locator('#submit-hier-modal-btn').click();
    await expect(hierModal).toBeHidden();

    // Verify renamed chapter appears immediately in UI
    const renamedCard = page.locator(`#view-bank [data-hf-card][data-hf-level="chapter"][data-hf-chap="${renamedChap}"]`);
    await expect(renamedCard).toBeVisible();
    await expect(renamedCard).toContainText('1 Qs');

    // Verify questions_light_index_v1 in IndexedDB reflects the rename before reload
    const lightIdxHasRenamed = await page.evaluate(async (expectedTopic) => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('ExamForgeCBT_DB');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const rec = await new Promise((resolve, reject) => {
        const tx = db.transaction('meta', 'readonly');
        const getReq = tx.objectStore('meta').get('questions_light_index_v1');
        getReq.onsuccess = () => resolve(getReq.result);
        getReq.onerror = () => reject(getReq.error);
      });
      db.close();
      return Array.isArray(rec?.value) && rec.value.some((q) => q.topic === expectedTopic);
    }, renamedChap);
    expect(lightIdxHasRenamed).toBe(true);

    // Full page reload and verify renamed chapter + question count persist
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#db-badge-text')).toHaveText('IndexedDB Active', { timeout: 15_000 });
    await openBankPhysics(page);

    const persistedCard = page.locator(`#view-bank [data-hf-card][data-hf-level="chapter"][data-hf-chap="${renamedChap}"]`);
    await expect(persistedCard).toBeVisible();
    await expect(persistedCard).toContainText('1 Qs');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('4. Deleting a chapter/category triggers custom irreversible confirmation modal (never native window.confirm)', async ({ page }) => {
    const { pageErrors, consoleErrors, nativeDialogs } = await prepareAppPage(page);
    await bootApp(page);
    await openBankPhysics(page);

    const modalBackdrop = page.locator('#modal-backdrop');
    const modalTitle = page.locator('#modal-title');
    const modalMsg = page.locator('#modal-message');
    const modalCancel = page.locator('#modal-cancel-btn');

    // A. Trigger Delete Chapter via context menu
    const chapterCard = page.locator('#view-bank [data-hf-card][data-hf-level="chapter"]').first();
    await expect(chapterCard).toBeVisible();
    await chapterCard.click({ button: 'right' });

    const ctxMenu = page.locator('#folder-context-menu');
    await expect(ctxMenu).toBeVisible();
    await ctxMenu.locator('[data-fcm-act="delete"]').click();

    await expect(modalBackdrop).toBeVisible();
    await expect(modalTitle).toContainText('Delete Chapter');
    await expect(modalMsg).toContainText('This action is irreversible.');
    await expect(modalMsg).toContainText('affected question(s)');
    await modalCancel.click();
    await expect(modalBackdrop).toBeHidden();

    // B. Trigger Delete Category via category trash button
    const delCatBtn = page.locator('#view-bank [data-del-sec]').first();
    await expect(delCatBtn).toBeVisible();
    await delCatBtn.click();

    await expect(modalBackdrop).toBeVisible();
    await expect(modalTitle).toContainText('Delete Category');
    await expect(modalMsg).toContainText('This action is irreversible.');
    await expect(modalMsg).toContainText('question(s)');
    await modalCancel.click();
    await expect(modalBackdrop).toBeHidden();

    expect(nativeDialogs, 'Native window.confirm/alert/prompt must never be called').toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('5. Practice Mode opens a question cleanly without blank/broken UI', async ({ page }) => {
    const { pageErrors, consoleErrors, nativeDialogs } = await prepareAppPage(page);
    await bootApp(page);
    await openBankPhysics(page);

    await page.locator('#bank-prac-subj-all').click();

    await expect(page.locator('#view-practice')).toBeVisible();
    await expect(page.locator('#practice-hub-view')).toBeHidden();
    await expect(page.locator('#practice-solver-view')).toBeVisible();

    const header = page.locator('#prac-q-card-header');
    await expect(header).toBeVisible();
    await expect(header).toContainText('Q 1 of');

    const container = page.locator('#practice-container');
    await expect(container).toBeVisible();
    const box = await container.boundingBox();
    expect(box).not.toBeNull();
    expect(box.width).toBeGreaterThan(200);
    expect(box.height).toBeGreaterThan(150);

    const checkBtn = page.locator('#practice-check-btn');
    await expect(checkBtn).toBeVisible();

    // Answer the first MCQ (Option B) and verify feedback renders cleanly
    const optionB = container.locator('.practice-opt-btn[data-opt="B"]');
    if (await optionB.count()) {
      await optionB.click();
      await checkBtn.click();
      await expect(page.locator('#practice-feedback')).toBeVisible();
    }

    expect(nativeDialogs).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('6. Custom Test Builder presets, NTA CBT launch & 5s crash recovery persist across reload', async ({ page }) => {
    const { pageErrors, consoleErrors, nativeDialogs } = await prepareAppPage(page);
    await bootApp(page);

    await page.locator('#desktop-nav button[data-tab="cbt"]').click();
    await expect(page.locator('#view-cbt')).toBeVisible();

    // Activate 1-Click PCM Adv preset and verify JEE Adv info & marking inputs update
    await page.locator('#ctb-preset-jeeadv-full').click();
    await expect(page.locator('#ctb-jeeadv-info')).toBeVisible();
    await expect(page.locator('#ctb-pos-marks')).toHaveValue('3');
    await expect(page.locator('#ctb-neg-marks')).toHaveValue('1');

    // Start test in NTA CBT mode
    await page.locator('#ctb-create-start-btn').click();
    await expect(page.locator('#pretest-prompt-modal')).toBeVisible();
    const ntaChk = page.locator('#pretest-nta-toggle');
    if (!(await ntaChk.isChecked())) {
      await page.locator('label:has(#pretest-nta-toggle)').click();
    }
    await page.locator('#pretest-modal-start').click();

    await expect(page.locator('#nta-preface-view')).toBeVisible();
    await page.locator('#nta-pref-agree-chk').check();
    await page.locator('#nta-pref-begin-btn').click();
    await expect(page.locator('#nta-active-view')).toBeVisible();

    // Wait for 5s auto-save snapshot in IndexedDB (active_cbt_recovery_v1)
    await expect.poll(async () => {
      return await page.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open('ExamForgeCBT_DB');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        const rec = await new Promise((resolve) => {
          const tx = db.transaction('meta', 'readonly');
          const r = tx.objectStore('meta').get('active_cbt_recovery_v1');
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => resolve(null);
        });
        db.close();
        return Boolean(rec && Array.isArray(rec.questionIds) && rec.questionIds.length > 0);
      });
    }, { timeout: 10_000 }).toBe(true);

    // Simulate refresh/crash and verify recovery modal restores NTA CBT cleanly
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#fp-cbt-recovery-modal')).toBeVisible({ timeout: 15_000 });
    await page.locator('#fp-cbt-recovery-resume-btn').click();
    await expect(page.locator('#nta-active-view')).toBeVisible();

    expect(nativeDialogs).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('7. PDF2CBT offline Pattern Auto-Crop extracts question & answer key from synthetic PDF', async ({ page }) => {
    const { pageErrors, consoleErrors, nativeDialogs } = await prepareAppPage(page);
    await bootApp(page);

    // Build a minimal valid 2-page PDF in memory (Page 1: Question, Page 2: Answer Key)
    const buildMinimalPdf = () => {
      const objects = [
        '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
        '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n',
        '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
        '4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>\nendobj\n',
        '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
      ];
      const p1Stream = 'BT /F1 12 Tf 40 760 Td (1. Find the maximum height reached when u = 20 m/s and g = 10.) Tj 0 -30 Td ((A) 10 m   (B) 20 m   (C) 40 m   (D) 80 m) Tj ET';
      const p2Stream = 'BT /F1 12 Tf 40 760 Td (Answer Key) Tj 0 -30 Td (1. \\(B\\)) Tj ET';
      objects.push(`6 0 obj\n<< /Length ${Buffer.byteLength(p1Stream, 'utf8')} >>\nstream\n${p1Stream}\nendstream\nendobj\n`);
      objects.push(`7 0 obj\n<< /Length ${Buffer.byteLength(p2Stream, 'utf8')} >>\nstream\n${p2Stream}\nendstream\nendobj\n`);

      let pdf = '%PDF-1.4\n';
      const offsets = [0];
      for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, 'utf8'));
        pdf += obj;
      }
      const xrefOffset = Buffer.byteLength(pdf, 'utf8');
      pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
      for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
      }
      pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
      return Buffer.from(pdf, 'utf8');
    };

    await page.locator('#desktop-nav button[data-tab="import"]').click();
    await expect(page.locator('#view-import')).toBeVisible();

    // Wait for deferred PDF.js to finish loading
    await expect.poll(() => page.evaluate(() => Boolean(window.pdfjsLib)), { timeout: 15_000 }).toBe(true);

    await page.locator('#pdf-file-input').setInputFiles({
      name: 'e2e_physics_sample.pdf',
      mimeType: 'application/pdf',
      buffer: buildMinimalPdf()
    });

    await expect(page.locator('#pdf-page-count')).toHaveText('2', { timeout: 10_000 });
    await page.locator('#run-pattern-crop-btn').click();

    await expect.poll(async () => {
      const txt = await page.locator('#staged-count-badge').textContent();
      return parseInt(txt || '0', 10);
    }, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);

    await expect(page.locator('#staged-list')).toContainText('Q1');
    expect(nativeDialogs).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
