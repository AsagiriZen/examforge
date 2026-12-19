    // ==================== v3.0 MANUAL & PDF TOOLS DROPDOWN, SPOTLIGHT GUIDE & PRO TIP PILLS ====================
    (function initV30UxAndGuide() {
      // 1. Manual & PDF Tools dropdown menu
      const toolsBtn = document.getElementById('manual-pdf-tools-btn');
      const toolsMenu = document.getElementById('manual-pdf-tools-menu');
      const snipToggleBtn = document.getElementById('toggle-manual-snip-bar-btn');
      if (toolsBtn && toolsMenu) {
        toolsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toolsMenu.classList.toggle('hidden');
        });
        document.addEventListener('click', (e) => {
          if (!toolsMenu.contains(e.target) && !toolsBtn.contains(e.target)) {
            toolsMenu.classList.add('hidden');
          }
        });
        toolsMenu.querySelectorAll('button').forEach((b) => {
          b.addEventListener('click', () => toolsMenu.classList.add('hidden'));
        });
      }
      if (snipToggleBtn) {
        snipToggleBtn.addEventListener('click', () => {
          const bar = document.getElementById('crop-target-bar');
          if (!bar) return;
          const nowHidden = bar.classList.toggle('hidden');
          const sp = snipToggleBtn.querySelector('span');
          if (sp) sp.textContent = nowHidden ? 'Show Manual Snip Bar' : 'Hide Manual Snip Bar';
        });
      }

      // 2. Per-Section Interactive Spotlight Guide
      const TOURS = {
        import: [
          { sel: '#pdf-dropzone', title: '1. Drop PDFs or a Whole Folder', desc: 'Load a Questions PDF (+ Solutions or Syllabus PDF), or drag-and-drop multiple PDFs / a folder to open the Batch Queue automatically.' },
          { sel: '#one-click-offline-btn', title: '2. Auto Extract (100% Offline)', desc: 'Click Auto Extract to crop every question, link answer keys, and segregate chapters offline with zero API calls.' },
          { sel: '#open-ai-extract-btn', title: '3. AI Scan & Repair', desc: 'For scanned image PDFs—or to surgically fix leftover missing keys and broken crops—use AI Scan & Repair powered by Gemini Vision.' },
          { sel: '#save-all-staged-btn', fallbackSel: '#panel-staged-queue', title: '4. Review & Save Destination', desc: 'Check any Missing Keys pill, pick Question Bank or Mock Test at the bottom, and save cleanly into your local database.' }
        ],
        bank: [
          { sel: '#bank-panel-subjects', title: '1. Bento Subject Overview', desc: 'See progress rings, solved counts, and accuracy for Physics, Chemistry, and Maths at a glance. Tap any subject to open its chapters.' },
          { sel: '#bank-tab-folders', title: '2. Drag-to-Merge & Folders', desc: 'Inside any subject, drag one chapter directly onto another to merge them, or drop chapters into custom folders to stay organized.' },
          { sel: null, title: '3. Hold Question to Open PDF', desc: 'While practicing any question, press and hold the question card/image to jump straight to that exact page in the original PDF.' }
        ],
        tests: [
          { sel: null, title: '1. Organized Mock Tests', desc: 'All saved Full, Part, Subject, and Chapter tests live here. Drag tests onto folders or merge chapters just like Practice Bank.' },
          { sel: null, title: '2. Real CBT Mode', desc: 'Launch any test in exam-authentic Real CBT Mode with section tabs, negative marking, question palette, and post-test analytics.' }
        ],
        cbt: [
          { sel: null, title: '1. Build a Custom Drill', desc: 'Pick specific subjects or chapters, filter by Unattempted, Wrong, or Bookmarked questions, set your timer, and start immediately.' },
          { sel: null, title: '2. Track Accuracy Over Time', desc: 'Every completed custom test updates your Home heatmap, chapter accuracy, and Analytics weakness tracker automatically.' }
        ]
      };

      let spotSteps = [];
      let spotIdx = 0;
      const overlay = document.getElementById('fp-spotlight-overlay');
      const hl = document.getElementById('fp-spot-highlight');
      const card = document.getElementById('fp-spot-card');

      function positionSpotlightLayout(step) {
        if (!overlay || !hl || !card || !step) return;
        const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
        const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        const headerOffset = 68;
        const safeMargin = 14;

        let target = step.sel ? document.querySelector(step.sel) : null;
        if ((!target || target.offsetParent === null) && step.fallbackSel) {
          target = document.querySelector(step.fallbackSel);
        }
        const hasVisibleTarget = !!(target && target.offsetParent !== null);
        const rect = hasVisibleTarget ? target.getBoundingClientRect() : null;

        // Avoid awkward full-screen boxes on huge containers or conceptual steps
        const isOversizedTarget = rect && (rect.height > vh * 0.68 || rect.width > vw * 0.96 && rect.height > vh * 0.55);
        const isOffscreen = rect && (rect.bottom < headerOffset || rect.top > vh - 10);

        const realCardW = card.offsetWidth || Math.min(340, vw - 24);
        const realCardH = card.offsetHeight || 190;

        if (!rect || isOversizedTarget || isOffscreen) {
          hl.classList.add('hidden');
          overlay.classList.add('fp-spot-centered-backdrop');
          card.style.left = `${Math.max(12, Math.round((vw - realCardW) / 2))}px`;
          card.style.top = `${Math.max(safeMargin, Math.round((vh - realCardH) / 2))}px`;
          return;
        }

        overlay.classList.remove('fp-spot-centered-backdrop');
        hl.classList.remove('hidden');

        const pad = 6;
        const hlLeft = Math.max(6, rect.left - pad);
        const hlTop = Math.max(headerOffset, rect.top - pad);
        const hlRight = Math.min(vw - 6, rect.right + pad);
        const hlBottom = Math.min(vh - 6, rect.bottom + pad);
        const hlW = Math.max(24, hlRight - hlLeft);
        const hlH = Math.max(24, hlBottom - hlTop);

        hl.style.left = `${hlLeft}px`;
        hl.style.top = `${hlTop}px`;
        hl.style.width = `${hlW}px`;
        hl.style.height = `${hlH}px`;

        // Choose vertical placement strictly inside [safeMargin, vh - realCardH - safeMargin]
        let top;
        if (hlBottom + 12 + realCardH <= vh - safeMargin) {
          top = hlBottom + 12;
        } else if (hlTop - 12 - realCardH >= safeMargin) {
          top = hlTop - 12 - realCardH;
        } else {
          top = Math.round((vh - realCardH) / 2);
        }
        top = Math.max(safeMargin, Math.min(vh - realCardH - safeMargin, top));

        // Center horizontally on mobile (<640px) so card is never skewed to one edge
        let left = vw < 640
          ? Math.round((vw - realCardW) / 2)
          : Math.max(12, Math.min(vw - realCardW - 12, hlLeft));
        left = Math.max(12, Math.min(vw - realCardW - 12, left));

        card.style.top = `${top}px`;
        card.style.left = `${left}px`;
      }

      const _onSpotlightReposition = () => {
        if (!overlay || overlay.classList.contains('hidden') || !spotSteps.length) return;
        positionSpotlightLayout(spotSteps[spotIdx]);
      };

      function closeSpotlight() {
        if (overlay) {
          overlay.classList.add('hidden');
          overlay.classList.remove('fp-spot-centered-backdrop');
        }
        window.removeEventListener('resize', _onSpotlightReposition);
        window.removeEventListener('scroll', _onSpotlightReposition, true);
        spotSteps = [];
      }

      function renderSpotlightStep() {
        if (!overlay || !hl || !card || !spotSteps.length) return;
        const step = spotSteps[spotIdx];

        // 1. Update card content & show overlay first so real offsetWidth/offsetHeight are exact
        document.getElementById('fp-spot-badge').textContent = `Step ${spotIdx + 1} of ${spotSteps.length}`;
        document.getElementById('fp-spot-title').textContent = step.title;
        document.getElementById('fp-spot-desc').textContent = step.desc;
        document.getElementById('fp-spot-prev-btn').classList.toggle('hidden', spotIdx === 0);
        document.getElementById('fp-spot-next-btn').textContent = spotIdx === spotSteps.length - 1 ? 'Done ✓' : 'Next →';
        overlay.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();

        // 2. Scroll target cleanly into view BEFORE measuring getBoundingClientRect()
        let target = step.sel ? document.querySelector(step.sel) : null;
        if ((!target || target.offsetParent === null) && step.fallbackSel) {
          target = document.querySelector(step.fallbackSel);
        }
        if (target && target.offsetParent !== null) {
          try {
            target.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' });
          } catch {
            target.scrollIntoView(false);
          }
          // Keep target clear of sticky top bar (~68px)
          const postRect = target.getBoundingClientRect();
          if (postRect.top < 74) {
            window.scrollBy({ top: postRect.top - 84, behavior: 'instant' });
          }
        }

        // 3. Measure & position on next frame after layout/scroll settles
        requestAnimationFrame(() => {
          positionSpotlightLayout(step);
        });

        window.removeEventListener('resize', _onSpotlightReposition);
        window.removeEventListener('scroll', _onSpotlightReposition, true);
        window.addEventListener('resize', _onSpotlightReposition, { passive: true });
        window.addEventListener('scroll', _onSpotlightReposition, { passive: true, capture: true });
      }

      window.launchSpotlightGuide = function launchSpotlightGuide(tab, isAuto = false) {
        const key = TOURS[tab] ? tab : 'import';
        if (isAuto) {
          const alreadySeenV30 = localStorage.getItem('fp_v30_guide_seen') === '1'
            || ['import', 'bank', 'tests', 'cbt'].some((k) => localStorage.getItem(`fp_tour_seen_${k}`) === '1');
          if (alreadySeenV30) {
            localStorage.setItem('fp_v30_guide_seen', '1');
            return;
          }
          localStorage.setItem('fp_v30_guide_seen', '1');
        }
        localStorage.setItem(`fp_tour_seen_${key}`, '1');
        spotSteps = TOURS[key];
        spotIdx = 0;
        setTimeout(renderSpotlightStep, 180);
      };

      window.closeSpotlightGuide = closeSpotlight;
      document.getElementById('fp-spot-close-btn')?.addEventListener('click', closeSpotlight);
      document.getElementById('fp-spot-skip-btn')?.addEventListener('click', closeSpotlight);
      document.getElementById('fp-spot-prev-btn')?.addEventListener('click', () => {
        if (spotIdx > 0) { spotIdx--; renderSpotlightStep(); }
      });
      document.getElementById('fp-spot-next-btn')?.addEventListener('click', () => {
        if (spotIdx < spotSteps.length - 1) { spotIdx++; renderSpotlightStep(); }
        else closeSpotlight();
      });
      document.getElementById('open-spotlight-guide-btn')?.addEventListener('click', () => {
        const cur = state.activeTab || 'import';
        window.launchSpotlightGuide(TOURS[cur] ? cur : 'import', false);
      });
      document.getElementById('pdf2cbt-inline-guide-btn')?.addEventListener('click', () => {
        window.launchSpotlightGuide('import', false);
      });

      // 3. One-Time Contextual Pro Tip Pills
      window.maybeShowProTipPill = function maybeShowProTipPill(storageKey, containerSelector, textHtml) {
        if (localStorage.getItem(storageKey) === '1') return;
        const host = document.querySelector(containerSelector);
        if (!host || host.querySelector(`[data-protip="${storageKey}"]`)) return;
        const pill = document.createElement('div');
        pill.dataset.protip = storageKey;
        pill.className = 'mb-3 flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl border fp-accent-soft text-xs shadow-2xs';
        pill.innerHTML = `
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-1.5 py-0.5 rounded-md fp-accent-bg text-[10px] font-bold uppercase shrink-0">Pro Tip</span>
            <span class="text-slate-700 leading-snug">${textHtml}</span>
          </div>
          <button type="button" class="px-2 py-0.5 rounded-md bg-white/80 hover:bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 shrink-0">Got it</button>
        `;
        pill.querySelector('button').addEventListener('click', () => {
          localStorage.setItem(storageKey, '1');
          pill.remove();
        });
        host.prepend(pill);
      };
    })();

    // Hook one-time per-section tour + Pro Tip pills into doSwitchTab
    (function hookV30TabTriggers() {
      const origDoSwitch = typeof doSwitchTab === 'function' ? doSwitchTab : null;
      if (!origDoSwitch || window._fpV30SwitchHooked) return;
      window._fpV30SwitchHooked = true;
      window._fpOrigDoSwitchTab = origDoSwitch;
      doSwitchTab = function(tab) {
        try { if (typeof window.closeSpotlightGuide === 'function') window.closeSpotlightGuide(); } catch {}
        const res = origDoSwitch.apply(this, arguments);
        try {
          if (tab === 'bank' && typeof window.maybeShowProTipPill === 'function') {
            window.maybeShowProTipPill('fp_tip_drag_merge', '#view-bank', 'Drag any chapter onto another chapter to <strong>merge</strong> them, or drop chapters into folders.');
          } else if (tab === 'tests' && typeof window.maybeShowProTipPill === 'function') {
            window.maybeShowProTipPill('fp_tip_drag_merge_tests', '#view-tests', 'Drag tests into folders or merge test chapters using drag-and-drop.');
          } else if (tab === 'practice' && typeof window.maybeShowProTipPill === 'function') {
            window.maybeShowProTipPill('fp_tip_hold_qpdf', '#view-practice', '<strong>Press &amp; hold</strong> any question card/image to jump straight to that exact page in the original Question PDF.');
          }
          if (['import', 'bank', 'tests', 'cbt'].includes(tab) && typeof window.launchSpotlightGuide === 'function') {
            window.launchSpotlightGuide(tab, true);
          }
        } catch {}
        return res;
      };
    })();

  
    // ==================== v3.0 SMART HYBRID AI ENGINE, SCANNED POLICY & IDB ERROR RETENTION ====================
    (function initV30Engine() {
      const AUTO_AI_REPAIR_KEY = 'examforge_auto_ai_repair';
      const ERR_ARCHIVE_IDB_KEY = 'error_report_archive';
      const AI_CKPT_IDB_KEY = 'ai_extract_checkpoint';

      // 1. Model Pros/Cons descriptions
      const MODEL_HINTS = {
        'gemini-4-hydrogen': '<strong>Pros:</strong> Highest layout &amp; reasoning accuracy (newest Gemini 4 free-tier model) • <strong>Cons:</strong> Slower free-tier pace (~5–10 req/min).',
        'gemini-3.8-flash': '<strong>Pros:</strong> Best all-round crop &amp; answer-key accuracy on 2-col JEE layouts • <strong>Cons:</strong> Tighter free-tier speed (~5–10 req/min).',
        'gemini-3.6-flash': '<strong>Pros:</strong> Strong structured JSON &amp; great high-demand backup • <strong>Cons:</strong> Slightly older than 3.8 Flash.',
        'gemini-3.5-flash-lite': '<strong>Pros:</strong> Fastest &amp; highest free quota (~15 req/min) • <strong>Cons:</strong> Less accurate on tight 2-column question bounding boxes.',
        'gemini-3.1-flash-lite': '<strong>Pros:</strong> Fast fallback when other models are busy • <strong>Cons:</strong> Lower spatial accuracy on dense diagrams.'
      };
      function refreshModelHint() {
        const sel = document.getElementById('ai-model');
        const box = document.getElementById('ai-model-hint');
        if (!sel || !box) return;
        const val = sel.value;
        box.innerHTML = MODEL_HINTS[val] || '<strong>Custom Model:</strong> Ensure your selected model supports Vision &amp; JSON Structured Outputs.';
      }
      document.getElementById('ai-model')?.addEventListener('change', refreshModelHint);
      refreshModelHint();

      // 2. Sync "Auto-fix PDF errors with AI" across Settings, Batch Queue, and End-of-Run Prompt
      function getAutoAiRepairPref() { return localStorage.getItem(AUTO_AI_REPAIR_KEY) === '1'; }
      function setAutoAiRepairPref(val) {
        localStorage.setItem(AUTO_AI_REPAIR_KEY, val ? '1' : '0');
        const ps = document.getElementById('ps-toggle-auto-ai-repair');
        const bq = document.getElementById('bq-ai-repair-toggle');
        if (ps) ps.checked = Boolean(val);
        if (bq) bq.checked = Boolean(val);
      }
      setAutoAiRepairPref(getAutoAiRepairPref());
      document.getElementById('ps-toggle-auto-ai-repair')?.addEventListener('change', (e) => {
        setAutoAiRepairPref(e.target.checked);
        showToast(e.target.checked ? 'Auto AI error repair enabled for future runs.' : 'Auto AI error repair set to ask first.', 'info');
      });
      document.getElementById('bq-ai-repair-toggle')?.addEventListener('change', (e) => {
        setAutoAiRepairPref(e.target.checked);
      });

      // 3. IndexedDB Persistence for Error Report Archive (survives refresh until Reset)
      window.persistErrorArchiveToIdb = async function persistErrorArchiveToIdb() {
        try {
          const payload = {
            batchReportArchive: Array.isArray(state.batchReportArchive) ? state.batchReportArchive.slice(-250) : [],
            singleReportTrace: state.singleReportTrace || null,
            aiDebugLog: Array.isArray(state.aiDebugLog) ? state.aiDebugLog.slice(-150) : [],
            savedAt: Date.now()
          };
          await idbPut('meta', { key: ERR_ARCHIVE_IDB_KEY, value: payload });
        } catch {}
      };
      window.logAiDebug = function logAiDebug(stage, message, detail = null) {
        if (!Array.isArray(state.aiDebugLog)) state.aiDebugLog = [];
        state.aiDebugLog.push({
          ts: new Date().toISOString(),
          stage: String(stage || 'ai'),
          message: String(message || ''),
          detail: detail ? String(detail).slice(0, 400) : undefined
        });
        if (state.aiDebugLog.length > 150) state.aiDebugLog = state.aiDebugLog.slice(-150);
      };
      window.clearErrorArchiveInIdb = async function clearErrorArchiveInIdb() {
        state.batchReportArchive = [];
        state.singleReportTrace = null;
        state.aiDebugLog = [];
        try { await idbPut('meta', { key: ERR_ARCHIVE_IDB_KEY, value: null }); } catch {}
      };
      // Restore saved archive on boot
      setTimeout(async () => {
        try {
          const rec = await idbGet('meta', ERR_ARCHIVE_IDB_KEY);
          if (rec?.value) {
            if (Array.isArray(rec.value.batchReportArchive) && rec.value.batchReportArchive.length > 0 && (!state.batchReportArchive || state.batchReportArchive.length === 0)) {
              state.batchReportArchive = rec.value.batchReportArchive;
            }
            if (rec.value.singleReportTrace && !state.singleReportTrace) {
              state.singleReportTrace = rec.value.singleReportTrace;
            }
            if (Array.isArray(rec.value.aiDebugLog) && (!state.aiDebugLog || state.aiDebugLog.length === 0)) {
              state.aiDebugLog = rec.value.aiDebugLog;
            }
            if (typeof renderStagedQueue === 'function') renderStagedQueue();
          }
        } catch {}
      }, 900);
      // Clear IndexedDB archive when user clicks Reset
      document.getElementById('reset-cropper-btn')?.addEventListener('click', () => {
        window.clearErrorArchiveInIdb();
      });

      // 4. Quick Image-Only Scanned PDF Detector + Scanned Modal with Pros/Cons
      window.detectPdfImageOnlyQuick = async function detectPdfImageOnlyQuick(pdfDoc) {
        if (!pdfDoc || !pdfDoc.numPages) return false;
        const total = pdfDoc.numPages;
        const sample = [];
        const step = Math.max(1, Math.floor(total / 5));
        for (let p = (total > 2 ? 2 : 1); p <= total && sample.length < 5; p += step) sample.push(p);
        let lowPages = 0, chars = 0;
        for (const pNum of sample) {
          try {
            const page = await pdfDoc.getPage(pNum);
            const tc = await page.getTextContent();
            const raw = stripWatermarkNoiseText((tc.items || []).map((it) => it.str || '').join(' '));
            const clean = raw
              .replace(/\b(?:ALLEN|JEE[-\s]*(?:MAIN|ADV(?:ANCED)?|PHYSICS|CHEMISTRY|MATHS?)|PAGE\s*\d+|www\.[a-z0-9.\-]+)\b/gi, ' ')
              .replace(/[^A-Za-z0-9]/g, '');
            chars += clean.length;
            if (clean.length < 25) lowPages++;
          } catch { lowPages++; }
        }
        return (lowPages / Math.max(1, sample.length)) >= 0.75 && chars < 160;
      };

      window.checkAndPromptScannedPdf = function checkAndPromptScannedPdf(pageCount, pdfName = '') {
        return new Promise((resolve) => {
          const modal = document.getElementById('scanned-pdf-modal');
          const sub = document.getElementById('scanned-modal-subtitle');
          const bigBox = document.getElementById('scanned-big-warning-box');
          const bigEta = document.getElementById('scanned-big-eta-line');
          const ocrBtn = document.getElementById('scanned-choice-ocr-btn');
          const visBtn = document.getElementById('scanned-choice-visual-btn');
          const cancelRow = document.getElementById('scanned-big-cancel-row');
          const cancelBtn = document.getElementById('scanned-choice-cancel-btn');
          if (!modal) { resolve(pageCount >= 25 ? 'cancel' : 'visual'); return; }
          const isBigScanned = pageCount >= 25;
          const isOffline = (typeof navigator !== 'undefined' && navigator.onLine === false);
          const minMins = Math.max(1, Math.round((pageCount * 2.5) / 60));
          const maxMins = Math.max(minMins + 1, Math.round((pageCount * 5) / 60));
          const nameTag = pdfName ? ` (<strong>${escapeHtml(pdfName)}</strong>)` : '';

          if (sub) {
            sub.innerHTML = isBigScanned
              ? `This <strong>${pageCount}-page PDF</strong>${nameTag} is a large scanned / image-only document with no digital text layer. We strongly recommend <strong>AI Scan &amp; Repair</strong> for speed and accuracy, though you can still choose an offline option below.${isOffline ? ' <strong class="text-rose-700">(You are currently offline — you can continue offline below or reconnect for AI Scan.)</strong>' : ''}`
              : `This <strong>${pageCount}-page PDF</strong>${nameTag} has no digital text layer. Automatic Local OCR is skipped by default so you don't waste time on broken OCR passes. Choose how you want to process it:`;
          }
          if (bigBox) bigBox.classList.toggle('hidden', !isBigScanned);
          if (bigEta && isBigScanned) {
            bigEta.innerHTML = `<strong>Estimated offline time:</strong> ~<strong>${minMins}–${maxMins} minutes</strong> for ${pageCount} scanned pages (vs. faster, vision-accurate extraction with AI Scan).`;
          }
          if (ocrBtn) ocrBtn.classList.remove('hidden');
          if (visBtn) visBtn.classList.remove('hidden');
          if (cancelRow) cancelRow.classList.toggle('hidden', !isBigScanned);

          modal.classList.remove('hidden');
          if (window.lucide) lucide.createIcons();
          const finish = (choice) => {
            modal.classList.add('hidden');
            resolve(choice);
          };
          document.getElementById('scanned-choice-ai-btn').onclick = () => {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
              showToast('You are currently offline. Connect to the internet to run AI Scan & Repair.', 'error');
              return;
            }
            finish('ai');
          };
          if (ocrBtn) ocrBtn.onclick = () => finish('ocr');
          if (visBtn) visBtn.onclick = () => finish('visual');
          if (cancelBtn) cancelBtn.onclick = () => finish('cancel');
          document.getElementById('scanned-modal-close-btn').onclick = () => finish('cancel');
        });
      };

      // 5. Smart Margin-Trimmed JPEG Renderer + Cover/Rough-Work Pre-Skipper + Box Overlap Clamp
      async function isSkippableNonQuestionPage(docSlot, pNum) {
        if (!docSlot?.pdfDoc) return false;
        try {
          const page = await docSlot.pdfDoc.getPage(pNum);
          const tc = await page.getTextContent();
          const rawTxt = (tc.items || []).map((i) => i.str || '').join(' ').trim();
          const txt = stripWatermarkNoiseText(rawTxt);
          // v3.3.44: Only skip watermark/promo-only pages where rawTxt was substantial (>=25 chars) and stripped down to <25 chars.
          // NEVER skip vector-outlined pages with 1-24 stray pen-stroke chars (e.g. 'O', '-' on Organic Consolidates pp. 2,5,6,7,8,10...)!
          if (rawTxt.length >= 25 && txt.length < 25) return true;
          if ((rawTxt.match(/\.{8,}/g) || []).length >= 4 && !/\(\s*A\s*\)/.test(txt)) {
            return true;
          }
          if (/Master\s+NCERT\s+with\s+PW\s+Books/i.test(rawTxt) && rawTxt.length < 220) {
            return true;
          }
          if (txt.length > 0 && txt.length < 900) {
            if (/(?:general\s+instructions|space\s+for\s+rough\s+work|important\s+notes|some\s+useful\s+constants|read\s+the\s+instructions\s+carefully|jQ\s+dk;Z)/i.test(txt) && !/\(\s*A\s*\)|\(\s*1\s*\)/.test(txt)) {
              return true;
            }
            if (/\bContent\b/i.test(txt) && /\b(?:Topics?|S\.No\.|Answers?)\b/i.test(txt) && !/\(\s*A\s*\)/.test(txt)) {
              return true;
            }
          }
        } catch {}
        return false;
      }

      function renderTrimmedPageJpeg(canvas, quality = 0.85) {
        const w = canvas.width, h = canvas.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const img = ctx.getImageData(0, 0, w, h).data;
        const stride = 4;
        let minX = w, minY = h, maxX = 0, maxY = 0;
        const step = Math.max(2, Math.floor(Math.min(w, h) / 220));
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            const idx = (y * w + x) * stride;
            if (img[idx] < 245 || img[idx + 1] < 245 || img[idx + 2] < 245) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX <= minX + 20 || maxY <= minY + 20) {
          return { b64: canvas.toDataURL('image/jpeg', quality).split(',')[1], trim: { x0: 0, y0: 0, tw: w, th: h, w, h } };
        }
        const pad = Math.round(Math.min(w, h) * 0.012);
        const x0 = Math.max(0, minX - pad), y0 = Math.max(0, minY - pad);
        const x1 = Math.min(w, maxX + pad), y1 = Math.min(h, maxY + pad);
        const tw = x1 - x0, th = y1 - y0;
        const tc = document.createElement('canvas');
        tc.width = tw; tc.height = th;
        tc.getContext('2d').drawImage(canvas, x0, y0, tw, th, 0, 0, tw, th);
        return { b64: tc.toDataURL('image/jpeg', quality).split(',')[1], trim: { x0, y0, tw, th, w, h } };
      }

      function mapTrimmedBoxToNorm(box2d, trim) {
        const [ymin, xmin, ymax, xmax] = box2d.map((v) => Math.max(0, Math.min(1000, Number(v) || 0)) / 1000);
        return {
          l: Math.max(0, (trim.x0 + xmin * trim.tw) / trim.w),
          r: Math.min(1, (trim.x0 + xmax * trim.tw) / trim.w),
          t: Math.max(0, (trim.y0 + ymin * trim.th) / trim.h),
          b: Math.min(1, (trim.y0 + ymax * trim.th) / trim.h)
        };
      }

      function clampOverlappingColumnBoxes(items) {
        // Zero-token JS post-processor: prevents Q1's ymax from bleeding into Q2 in the same column
        const valid = items.filter((it) => it._normRect && it._normRect.b > it._normRect.t + 0.015);
        for (let i = 0; i < valid.length; i++) {
          const a = valid[i]._normRect;
          const aMidX = (a.l + a.r) / 2;
          for (let j = 0; j < valid.length; j++) {
            if (i === j) continue;
            const b = valid[j]._normRect;
            const bMidX = (b.l + b.r) / 2;
            const sameCol = Math.abs(aMidX - bMidX) < 0.22 || (Math.min(a.r, b.r) - Math.max(a.l, b.l)) > 0.25;
            if (sameCol && b.t > a.t + 0.02 && a.b > b.t - 0.004) {
              a.b = Math.max(a.t + 0.03, b.t - 0.005);
            }
          }
        }
      }

      function refineAiCropsWithInkSnap(offC, items, trim, isChemConsolidate) {
        // v3.3.44: Zero-AI pixel-projection crop refiner — eliminates left/right text clipping,
        // top/bottom line slicing, and truncated last-question options on single-column & Consolidate pages.
        if (!offC || !Array.isArray(items) || !items.length || !trim || !trim.w || !trim.h) return;
        const w = offC.width;
        const h = offC.height;
        if (w < 20 || h < 20) return;

        // Pre-map solutionBox_2d for Chemistry Consolidates
        if (isChemConsolidate) {
          for (const it of items) {
            if (Array.isArray(it.solutionBox_2d) && it.solutionBox_2d.length === 4) {
              const sRect = mapTrimmedBoxToNorm(it.solutionBox_2d, trim);
              if (sRect.r > sRect.l + 0.03 && sRect.b > sRect.t + 0.012) {
                it._solRect = sRect;
                if (it._normRect && sRect.t > it._normRect.t + 0.035 && it._normRect.b > sRect.t - 0.003) {
                  it._normRect.b = Math.max(it._normRect.t + 0.035, sRect.t - 0.004);
                }
              }
            }
          }
        }

        const valid = items.filter((it) => it._normRect && it._normRect.b > it._normRect.t + 0.015);
        if (!valid.length) return;

        // Detect whether this page is single-column (Chemistry Consolidates are always single-column)
        let hasSideBySide = false;
        if (!isChemConsolidate && valid.length >= 2) {
          for (let i = 0; i < valid.length && !hasSideBySide; i++) {
            const a = valid[i]._normRect;
            for (let j = i + 1; j < valid.length; j++) {
              const b = valid[j]._normRect;
              const yOverlap = Math.min(a.b, b.b) - Math.max(a.t, b.t);
              const xOverlap = Math.min(a.r, b.r) - Math.max(a.l, b.l);
              if (yOverlap > 0.06 && xOverlap < 0.08) {
                hasSideBySide = true;
                break;
              }
            }
          }
        }
        const isSingleCol = isChemConsolidate || !hasSideBySide;
        if (!isSingleCol) return;

        const trimL = Math.max(0.012, (trim.x0 / trim.w) - 0.008);
        const trimR = Math.min(0.988, ((trim.x0 + trim.tw) / trim.w) + 0.008);
        const trimB = Math.min(0.992, ((trim.y0 + trim.th) / trim.h) + 0.008);

        // 1. Expand horizontal bounds to full content width so Q#, (A)-(D), reaction schemes, and paragraphs NEVER clip
        for (const it of items) {
          if (Array.isArray(it.paragraphBox_2d) && it.paragraphBox_2d.length === 4) {
            const pRect = mapTrimmedBoxToNorm(it.paragraphBox_2d, trim);
            if (pRect.r > pRect.l + 0.04 && pRect.b > pRect.t + 0.02) {
              pRect.l = Math.min(pRect.l, trimL);
              pRect.r = Math.max(pRect.r, trimR);
              it._paraRect = pRect;
            }
          }
        }
        for (const it of valid) {
          it._normRect.l = Math.min(it._normRect.l, trimL);
          it._normRect.r = Math.max(it._normRect.r, trimR);
          if (it._solRect) {
            it._solRect.l = Math.min(it._solRect.l, trimL);
            it._solRect.r = Math.max(it._solRect.r, trimR);
          }
        }

        // 2. Build fast horizontal ink-density profile (stride 2) for pixel-exact vertical snapping
        let rowInk = null;
        try {
          const ctx = offC.getContext('2d', { willReadFrequently: true });
          const data = ctx.getImageData(0, 0, w, h).data;
          const xStart = Math.max(0, Math.floor(trimL * w));
          const xEnd = Math.min(w - 1, Math.ceil(trimR * w));
          rowInk = new Uint8Array(h);
          for (let y = 0; y < h; y++) {
            let dark = 0;
            const rowOff = y * w * 4;
            for (let x = xStart; x <= xEnd; x += 2) {
              const idx = rowOff + x * 4;
              if (data[idx] < 232 || data[idx + 1] < 232 || data[idx + 2] < 232) {
                dark++;
                if (dark >= 2) { rowInk[y] = 1; break; }
              }
            }
          }
        } catch {
          rowInk = null;
        }

        const hasInkAround = (yPx, radius = 2) => {
          if (!rowInk) return false;
          for (let dy = -radius; dy <= radius; dy++) {
            const yy = yPx + dy;
            if (yy >= 0 && yy < h && rowInk[yy]) return true;
          }
          return false;
        };
        const hasInkInBand = (tNorm, bNorm) => {
          if (!rowInk || bNorm <= tNorm) return false;
          const y0 = Math.max(0, Math.floor(tNorm * h));
          const y1 = Math.min(h - 1, Math.ceil(bNorm * h));
          let cnt = 0;
          for (let y = y0; y <= y1; y++) {
            if (rowInk[y]) { cnt++; if (cnt >= 2) return true; }
          }
          return false;
        };

        const sorted = [...valid].sort((a, b) => a._normRect.t - b._normRect.t);
        for (let i = 0; i < sorted.length; i++) {
          const cur = sorted[i];
          const r = cur._normRect;
          const sRect = cur._solRect || null;
          const prev = i > 0 ? sorted[i - 1] : null;
          const next = i + 1 < sorted.length ? sorted[i + 1] : null;

          const minAllowedTop = prev
            ? Math.min(r.t, (prev._solRect ? Math.max(prev._normRect.b, prev._solRect.b) : prev._normRect.b) + 0.004)
            : 0.006;
          const nextTop = next ? next._normRect.t - 0.005 : trimB;
          const maxAllowedBot = sRect ? Math.max(r.t + 0.03, sRect.t - 0.004) : nextTop;

          if (rowInk) {
            // Walk top edge upward if it slices through ink (capped at 4.5% height and minAllowedTop)
            let yTop = Math.round(r.t * h);
            const yMinTop = Math.max(Math.round(minAllowedTop * h), yTop - Math.round(0.045 * h));
            if (hasInkAround(yTop, 2)) {
              let clearRun = 0;
              while (yTop > yMinTop) {
                yTop--;
                if (!rowInk[yTop]) {
                  clearRun++;
                  if (clearRun >= 3) break;
                } else {
                  clearRun = 0;
                }
              }
              r.t = Math.max(minAllowedTop, yTop / h);
            }

            // Walk bottom edge downward if it slices through ink (capped at maxAllowedBot)
            let yBot = Math.round(r.b * h);
            const yMaxBot = Math.min(h - 1, Math.round(maxAllowedBot * h));
            if (hasInkAround(yBot, 2) && yBot < yMaxBot) {
              let clearRun = 0;
              while (yBot < yMaxBot) {
                yBot++;
                if (!rowInk[yBot]) {
                  clearRun++;
                  if (clearRun >= 3) break;
                } else {
                  clearRun = 0;
                }
              }
              r.b = Math.min(maxAllowedBot, yBot / h);
            }
          }

          // Chemistry Consolidates bottom-fill rules:
          // (a) Last question on page with no solution below it -> extend to bottom of page ink so (C)/(D) never clip
          if (isChemConsolidate && !sRect && !next && trimB > r.b + 0.015 && hasInkInBand(r.b + 0.006, trimB)) {
            r.b = Math.max(r.b, trimB);
          }
          // (b) Question with solution below it, but orphaned option(s) (like (D)) sitting in the gap above Ans.
          if (isChemConsolidate && sRect && (sRect.t - r.b) > 0.008 && hasInkInBand(r.b + 0.003, sRect.t - 0.003)) {
            r.b = Math.max(r.b, sRect.t - 0.004);
          }
          // (c) Snap solution box bottom downward if it slices through solution diagram ink
          if (sRect && rowInk) {
            let ysBot = Math.round(sRect.b * h);
            const ysMax = Math.min(h - 1, Math.round(nextTop * h));
            if (hasInkAround(ysBot, 2) && ysBot < ysMax) {
              let clearRun = 0;
              while (ysBot < ysMax) {
                ysBot++;
                if (!rowInk[ysBot]) {
                  clearRun++;
                  if (clearRun >= 3) break;
                } else {
                  clearRun = 0;
                }
              }
              sRect.b = Math.min(nextTop, ysBot / h);
            }
          }
        }
      }

      // 6. Upgraded Token-Optimized, Run-Locked, Chunked Pause/Resume AI Scan & Repair
      let aiPaused = false;
      let lastFailedPages = [];
      document.getElementById('pause-ai-extract-btn')?.addEventListener('click', () => {
        aiPaused = !aiPaused;
        const b = document.getElementById('pause-ai-extract-btn');
        if (b) b.textContent = aiPaused ? 'Resume' : 'Pause';
      });

      const _v30RunAiExtract = window.runV30AiScanAndRepair = async function runV30AiScanAndRepair(overridePages = null) {
        if (state._aiExtractRunning) {
          showToast('AI Scan & Repair is already running!', 'info');
          return;
        }
        const apiKey = document.getElementById('ai-api-key').value.trim();
        const selModel = document.getElementById('ai-model').value;
        const model = selModel === 'custom' ? document.getElementById('ai-custom-model').value.trim() : selModel;
        const cropDiagrams = document.getElementById('ai-crop-diagrams').checked;
        const includeSolutions = document.getElementById('ai-include-solutions').checked;
        const generateWorkedSolutions = document.getElementById('ai-generate-solutions').checked;
        const chunkedMode = document.getElementById('ai-chunked-mode')?.checked ?? true;

        const runBtn = document.getElementById('run-ai-extract-btn');
        const pauseBtn = document.getElementById('pause-ai-extract-btn');
        const retryBtn = document.getElementById('retry-ai-failed-btn');
        const progWrap = document.getElementById('ai-progress-wrap');
        const progBar = document.getElementById('ai-progress-bar');
        const statusEl = document.getElementById('ai-status-msg');
        const errEl = document.getElementById('ai-error-msg');
        errEl.classList.add('hidden');

        if (!apiKey) { errEl.textContent = 'Please paste your free Gemini API key first.'; errEl.classList.remove('hidden'); return; }
        if (!model) { errEl.textContent = 'Please select a Gemini model.'; errEl.classList.remove('hidden'); return; }

        const qSlot = state.docs.questions;
        const sSlot = state.docs.solutions;
        if (!qSlot.pdfDoc && !qSlot.imageLoaded) {
          errEl.textContent = 'Please load a Questions PDF first.';
          errEl.classList.remove('hidden');
          return;
        }

        state._aiExtractRunning = true;
        aiPaused = false;
        if (runBtn) runBtn.disabled = true;
        if (pauseBtn) { pauseBtn.classList.remove('hidden'); pauseBtn.textContent = 'Pause'; }
        if (retryBtn) retryBtn.classList.add('hidden');

        await persistApiKey(apiKey);
        const allPages = overridePages || (qSlot.pdfDoc ? parsePageRange(document.getElementById('ai-pages-range').value, qSlot.pageCount) : [1]);
        const docKeyId = `${qSlot.name || 'pdf'}_${qSlot.pageCount || 1}`;
        let donePagesSet = new Set();
        if (!overridePages) {
          try {
            const ck = await idbGet('meta', AI_CKPT_IDB_KEY);
            if (ck?.value?.docKeyId === docKeyId && Array.isArray(ck.value.donePages) && state.staged.length > 0) {
              donePagesSet = new Set(ck.value.donePages);
            }
          } catch {}
        }

        const syllabusChapters = (typeof window.getActiveSyllabusChapterList === 'function')
          ? window.getActiveSyllabusChapterList()
          : (state.activeSyllabusChapters || []);
        const hasSyllabus = Array.isArray(syllabusChapters) && syllabusChapters.length > 0;

        const aiChemConsMeta = window.detectChemConsolidateMeta?.(qSlot.name || '', '') || null;
        const qProps = {
          origQNum: { type: 'INTEGER' },
          testGroup: { type: 'STRING' },
          partSubject: { type: 'STRING' },
          section: { type: 'STRING' },
          type: { type: 'STRING', enum: ['MCQ', 'Multi-Correct', 'Numerical', 'Paragraph', 'Matrix', 'Subjective'] },
          isContinuation: { type: 'BOOLEAN' },
          hasInlineAnswerKey: { type: 'BOOLEAN' },
          box_2d: { type: 'ARRAY', items: { type: 'INTEGER' } },
          paragraphBox_2d: { type: 'ARRAY', items: { type: 'INTEGER' } },
          paragraphRange: { type: 'STRING' },
          isParagraphOnly: { type: 'BOOLEAN' }
        };
        if (aiChemConsMeta) {
          qProps.blockNum = { type: 'STRING' };
          qProps.consolidateChapter = { type: 'STRING' };
          qProps.inlineAnswer = { type: 'STRING' };
          qProps.solutionBox_2d = { type: 'ARRAY', items: { type: 'INTEGER' } };
        }
        if (hasSyllabus) qProps.chapter = { type: 'STRING' };
        if (!cropDiagrams) {
          qProps.text = { type: 'STRING' };
          qProps.options = { type: 'ARRAY', items: { type: 'STRING' } };
        }

        const questionSchema = {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: qProps,
            required: aiChemConsMeta
              ? ['origQNum', 'type', 'box_2d', 'inlineAnswer', 'solutionBox_2d', 'blockNum', 'consolidateChapter']
              : ['origQNum', 'type', 'box_2d']
          }
        };

        window.normalizeAiExerciseSection = function normalizeAiExerciseSection(raw) {
          let s = String(raw || '').trim();
          if (!s) return '';
          s = s.replace(/\s+/g, ' ');
          // Normalize standard coaching/exam exercise banners into concise codes: O-1, O-2, S-1, S-2, JM, JA, etc.
          // Reject question-format sub-banners inside an exercise (e.g. "MULTIPLE CORRECT TYPE QUESTIONS", "INTEGER TYPE")
          if (/^(?:SINGLE|MULTIPLE|ONE\s+OR\s+MORE|NUMERICAL|INTEGER|COMPREHENSION|PARAGRAPH|MATRIX|MATCH|SUBJECTIVE|ASSERTION)[\s\-\w]*?(?:TYPE|CHOICE|CORRECT|QUESTIONS?|VALUE|COLUMN|REASON)S?$/i.test(s)) {
            return '';
          }
          const romMap = { I: '1', II: '2', III: '3', IV: '4', V: '5' };
          if (/^SELECTED\s+PROBLEMS\s+FROM\s+JEE[\s-]*MAINS?/i.test(s)) return 'JM';
          if (/^SELECTED\s+PROBLEMS\s+FROM\s+JEE[\s-]*ADV/i.test(s)) return 'JA';
          const exCode = s.match(/(?:EXERCISE|EX\.?)\s*[#\(\[\-:\s]*((?:O|S|E|L)(?:\s*-\s*(?:\d+[A-Z]?|I{1,3}|IV|V))?|JM|JA|JEE[\s\-]*MAIN|JEE[\s\-]*ADV(?:ANCED)?|\d+[A-Z]?|I{1,3}|IV|V)\s*[\)\]]?/i);
          if (exCode) {
            let code = exCode[1].toUpperCase().replace(/\s+/g, '');
            if (/^JEE-?MAIN/i.test(code)) return 'JM';
            if (/^JEE-?ADV/i.test(code)) return 'JA';
            const rMatch = code.match(/^([OSEL])-?(I{1,3}|IV|V)$/);
            if (rMatch) return `${rMatch[1]}-${romMap[rMatch[2]]}`;
            const numMatch = code.match(/^([OSEL])(\d+[A-Z]?)$/);
            if (numMatch) return `${numMatch[1]}-${numMatch[2]}`;
            if (/^(?:I{1,3}|IV|V)$/.test(code)) return `Exercise ${romMap[code]}`;
            if (/^\d+[A-Z]?$/.test(code)) return `Exercise ${code}`;
            return code;
          }
          const bareRom = s.match(/^([OSEL])\s*-\s*(I{1,3}|IV|V)$/i);
          if (bareRom) return `${bareRom[1].toUpperCase()}-${romMap[bareRom[2].toUpperCase()]}`;
          if (/^(?:O|S|E|L)\s*-\s*\d+[A-Z]?$/i.test(s)) return s.toUpperCase().replace(/\s+/g, '');
          const lvlCode = s.match(/^(?:LEVEL|PART|SHEET|DPP)\s*[#\-\s]*(\d+[A-Z]?)$/i);
          if (lvlCode) return `${s.split(/[\s#\-]/)[0].replace(/^./, (c) => c.toUpperCase()).toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${lvlCode[1].toUpperCase()}`;
          if (/^(?:JM|JEE[\s\-]*MAIN(?:\s*PYQ|\s*ARCHIVE)?)$/i.test(s)) return 'JM';
          if (/^(?:JA|JEE[\s\-]*ADV(?:ANCED)?(?:\s*PYQ|\s*ARCHIVE)?)$/i.test(s)) return 'JA';
          // Reject topic/subtopic headings like "A. Elasticity", "B. Thermal Expansion", "D. Conduction", "1. Heat Transfer"
          if (/^[A-H]\s*[\.\):\-]\s*[A-Za-z]{3,}/i.test(s) && !/\b(?:SECTION|EXERCISE|PART|LEVEL|SHEET|DPP|O-\d|S-\d|JM|JA|JEE)\b/i.test(s)) {
            return '';
          }
          if (/^\d+\s*[\.\):\-]\s*[A-Za-z]{4,}/i.test(s) && !/\b(?:SECTION|EXERCISE|PART|LEVEL|O-\d|S-\d|JM|JA|JEE)\b/i.test(s)) {
            return '';
          }
          return s;
        };

        const questionPrompt = `You are a precision JEE exam bounding-box detector. Scan this page top-to-bottom (left column first, then right column if 2-column).
RULES:
1. Return "box_2d": [ymin, xmin, ymax, xmax] (0-1000 scale) tightly enclosing EACH question. End ymax STRICTLY ABOVE the next question number and STRICTLY ABOVE any "Space for Rough Work" rule so two questions or rough-work footers NEVER merge.
2. Completely ignore diagonal/pink/gray Telegram watermarks (e.g. "JOIN - @IIT_JEE_NEET_BOOK", "Join- https://t.me/studyaffinity"), promo banners ("Rankers Academy JEE", "PW Books APP"), QR/Video-Solution badges, bottom-of-page inline lagged Answer Key boxes (e.g. "RACE # 14 ... Q. 1 2 3 / A. C A B"), headers, footers, and Hindi translations (extract English column only on bilingual pages—including legacy Hindi fonts). Recognize "1.", "1)", and "Q1".."Q100" question numbering.
3. Classify "type" accurately: "MCQ" (single choice), "Multi-Correct" (one or more correct), "Numerical" (integer/decimal), "Paragraph" (comprehension), "Matrix" (match the column), or "Subjective".
   PARAGRAPH / COMPREHENSION RULE (CRITICAL): Whenever a "Paragraph for Questions X and Y" or "Paragraph for Questions X to Y" (or Comprehension passage + reaction scheme/table) appears above a question:
   - ALWAYS enclose the ENTIRE paragraph header, text, and reaction scheme/table in "paragraphBox_2d": [ymin, xmin, ymax, xmax] AND set "paragraphRange": "X-Y" (e.g. "1-2", "5-6", "13-15") on the first linked question — EVEN IF that question's "type" is "MCQ" or "Multi-Correct"!
   - NEVER stage a standalone Paragraph passage as a normal question! If a Paragraph passage sits at the bottom of a page and its first question X starts on the next page, return an item with "isParagraphOnly": true, "origQNum": X, "paragraphRange": "X-Y", "paragraphBox_2d": [ymin, xmin, ymax, xmax], "box_2d": [0, 0, 0, 0] (and empty inlineAnswer/solutionBox_2d).
4. If the top of the page continues options/parts of the previous page's last question (no new question number), set "isContinuation": true and use that previous origQNum.
5. For "section", ONLY use the Exercise or Exam Section banner (e.g. "O-1", "O-2", "S-1", "S-2", "JM", "JA", "SECTION-I", "SECTION-II", "Exercise-1"). NEVER put topic/subtopic headings like "A. Elasticity" in "section"! Leave "" if unchanged.
6. CRITICAL FOR MULTI-CHAPTER MODULES: Whenever a Chapter title/banner appears in the top header, title, or vertical margin (e.g. "Relations", "Statistics", "Mathematical Reasoning", "Differential Equations", "Area Under the Curve", "Elasticity", "Thermal Expansion", "Calorimetry", "Kinetic Theory of Gases", "Thermodynamics", "Electromagnetic Induction", "Alternating Current", "EM Waves", "Wave Optics", "Polymers", "Practical Organic Chemistry", "Oxidation", "Reduction", "RACE # 01"), set "testGroup" to that exact chapter/test name, and "partSubject" if a subject banner appears ("Physics", "Chemistry", "Mathematics"); leave "" if unchanged. If an Answer Key table ALSO appears at the bottom of a Questions page, still extract the questions above AND set "hasInlineAnswerKey": true on the last question.
${hasSyllabus ? `7. Pick the single best matching "chapter" name strictly from: ${syllabusChapters.slice(0, 60).join(', ')}.` : '7. Do NOT transcribe question text or worked solutions.'}
8. If this page is an Answer Key page (Q./Ans. grid tables, bare integer grids, "ANSWERS KEY", OR compact inline numbered answer lists like "1. 10 m  2. 4.5 s  3. A,B"), a Solutions-only page (e.g. "1. Ans. (A) Sol..." or "35.(BD)"), or a cover/TOC/index page, return an empty array [].${aiChemConsMeta ? `
9. CHEMISTRY CONSOLIDATES MODE (CRITICAL):
   - Every question has its printed "Ans. (...)" and optional "Sol. ..." immediately below it.
   - End "box_2d" STRICTLY ABOVE the "Ans." / "ns." / "Sol." line (leave a clean gap above "Ans.") so the word "Ans." and the solution are NEVER visible inside the question crop!
   - You MUST populate "inlineAnswer" for EVERY question that has a printed "Ans." line on the page (return ONLY the clean answer value: e.g. "A", "B", "A,C,D", "128.00", "7.95 to 7.96", "20 or 33.33", "Bonus", or "(A)->P,S; (B)->P,R"; map (1)-(4) options to A-D in SCQ/MCQ; return "" ONLY if no "Ans." line is printed on this page).
   - You MUST populate "solutionBox_2d" [ymin, xmin, ymax, xmax] tightly around the "Ans." + "Sol." block below each question (or [] if none on this page).
   - Read the page header "Block-N" (e.g. "Block-3", "Block-6", "Block-11", "Block-13") and set "blockNum" to that exact "Block-N" string (leave "" if unchanged from previous page).
   - Read the independent chapter list in parentheses under Block-N (e.g. "Alkyl Halides & Aryl Halides", "Alcohol, Ether & Phenol", "Aldehyde & Ketone", "Carboxylic Acid and Its Derivative", "Amines", "Stoichiometry", "Gaseous State", "Thermodynamics", "Thermochemistry", "Biomolecules", "Polymers", "POC", "Solid State", "Qualitative Analysis", etc.) and set "consolidateChapter" to the SINGLE best-matching independent chapter name from that Block's header (do NOT merge into generic NCERT names).
   - Ignore hand-drawn pen slashes or circles drawn over question numbers. Do NOT return [] for pages that contain questions with inline Ans./Sol.!
   - Do NOT skip short questions sandwiched between a previous question's Sol. at the top of the page and a tall question below (check EVERY printed question number top-to-bottom!).
   - If the top of the page continues options/parts of the previous page's last question (no new question number printed at top), set "isContinuation": true, copy that previous question's origQNum, and still return its "inlineAnswer" and "solutionBox_2d"!` : ''}`;

        const defs = getBatchDefaultCats();
        let currentSection = 'SECTION-I';
        let currentTestGroup = '';
        let currentPartSubject = aiChemConsMeta ? 'Chemistry' : '';
        let currentConsBlock = aiChemConsMeta?.defaultBlock || '';
        let activeParaUrl = '';
        let activeParaStartQ = 0;
        let activeParaEndQ = 0;
        let activeParaPage = 0;
        let nextSeqQNum = state.staged.length > 0 ? Math.max(...state.staged.map((s) => s.qNum)) + 1 : 1;
        let extractedCount = 0;
        let skippedNonQ = 0;
        let trailingZeroQPages = [];
        const detectedAnswerKeyPages = [];
        let answerKeyZoneActive = false;
        lastFailedPages = [];

        progWrap.classList.remove('hidden');
        progBar.style.width = '4%';
        const hasSolDoc = includeSolutions && !!(sSlot.pdfDoc || sSlot.imageLoaded);
        if (aiChemConsMeta) {
          const bkTog = document.getElementById('pdf-to-book-toggle');
          const bkInp = document.getElementById('pdf-to-book-name');
          if (bkTog && !bkTog.checked) bkTog.checked = true;
          if (bkInp && !bkInp.value.trim()) bkInp.value = aiChemConsMeta.bookName;
        }

        try {
          setRightTab('staged');
          for (let i = 0; i < allPages.length; i++) {
            if (window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted) break;
            const pNum = allPages[i];
            if (donePagesSet.has(pNum)) continue;
            while (aiPaused) {
              if (window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted) break;
              statusEl.textContent = `Paused at Page ${pNum} (${donePagesSet.size}/${allPages.length} saved). Click Resume to continue.`;
              await new Promise((r) => setTimeout(r, 400));
            }
            if (window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted) break;
            progBar.style.width = `${Math.round(((i + 0.5) / Math.max(1, allPages.length + (hasSolDoc ? 1 : 0))) * 100)}%`;

            if (!aiChemConsMeta && await isSkippableNonQuestionPage(qSlot, pNum)) {
              skippedNonQ++;
              donePagesSet.add(pNum);
              continue;
            }

            statusEl.textContent = `AI Scan — Page ${pNum} (${i + 1}/${allPages.length}) using ${state._lastHealthyGeminiModel || model}...`;
            try {
              const offC = await renderDocPageToCanvas(qSlot, pNum);
              const { b64, trim } = renderTrimmedPageJpeg(offC, 0.86);
              const items = await callGeminiStructuredVision(apiKey, model, b64, questionPrompt, questionSchema, (sMsg) => {
                statusEl.textContent = `Page ${pNum}: ${sMsg}`;
              });

              // Guard against ghost Answer-Key crops on trailing pages (e.g. inline Subjective answer lists like "1. 10 m  2. 4.5 s ...")
              const isTrailingZone = allPages.length >= 6 && (i / allPages.length) >= 0.72 && (extractedCount >= 6 || state.staged.length >= 6);
              let looksLikeGhostAnswerKeyPage = false;
              if (Array.isArray(items) && items.length > 0) {
                items.forEach((it) => {
                  if (Array.isArray(it.box_2d) && it.box_2d.length === 4) {
                    it._normRect = mapTrimmedBoxToNorm(it.box_2d, trim);
                  }
                });
                const heights = items.map((it) => it._normRect ? (it._normRect.b - it._normRect.t) : 0).filter((h) => h > 0).sort((a, b) => a - b);
                const medianH = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
                const widths = items.map((it) => it._normRect ? (it._normRect.r - it._normRect.l) : 0).filter((w) => w > 0).sort((a, b) => a - b);
                const medianW = widths.length ? widths[Math.floor(widths.length / 2)] : 0;
                if ((isTrailingZone || answerKeyZoneActive) && ((items.length >= 14 && medianH < 0.055) || (items.length >= 10 && medianH < 0.045 && medianW < 0.28) || (answerKeyZoneActive && items.length >= 8 && medianH < 0.065))) {
                  looksLikeGhostAnswerKeyPage = true;
                }
              }

              if (looksLikeGhostAnswerKeyPage) {
                answerKeyZoneActive = true;
                if (!detectedAnswerKeyPages.includes(pNum)) detectedAnswerKeyPages.push(pNum);
                trailingZeroQPages.push(pNum);
              } else if (Array.isArray(items) && items.length > 0) {
                clampOverlappingColumnBoxes(items);
                refineAiCropsWithInkSnap(offC, items, trim, Boolean(aiChemConsMeta));

                for (let qIdx = 0; qIdx < items.length; qIdx++) {
                  const q = items[qIdx];
                  if (q.testGroup && String(q.testGroup).trim() && !/^JEE[-\s]*(?:Physics|Chemistry|Maths|Mathematics|Main|Advanced)$/i.test(String(q.testGroup).trim())) {
                    let nextTg = normalizePdfKerningText(q.testGroup);
                    if (nextTg && isDetectedChapterGroup(nextTg)) {
                      const canonAiChap = matchCanonicalJeeChapter(nextTg, currentPartSubject || defs.subject || '');
                      if (canonAiChap && canonAiChap.score >= 16) nextTg = canonAiChap.chapter;
                    }
                    if (nextTg && nextTg !== currentTestGroup) {
                      currentTestGroup = nextTg;
                      currentSection = 'SECTION-I';
                    }
                  }
                  if (q.hasInlineAnswerKey && !detectedAnswerKeyPages.includes(pNum)) {
                    detectedAnswerKeyPages.push(pNum);
                  }
                  if (q.partSubject && String(q.partSubject).trim()) {
                    const nextPs = detectPartSubjectFromLine(q.partSubject) || q.partSubject.trim();
                    if (nextPs && nextPs !== currentPartSubject) {
                      currentPartSubject = nextPs;
                      currentSection = 'SECTION-I';
                    }
                  }
                  const normSec = window.normalizeAiExerciseSection ? window.normalizeAiExerciseSection(q.section) : (q.section || '').trim();
                  if (normSec) currentSection = normSec;
                  const origQNum = parseInt(q.origQNum, 10) || nextSeqQNum;
                  let aiConsSolRect = q._solRect || null;
                  if (!aiConsSolRect && aiChemConsMeta && Array.isArray(q.solutionBox_2d) && q.solutionBox_2d.length === 4) {
                    const sRect = mapTrimmedBoxToNorm(q.solutionBox_2d, trim);
                    if (sRect.r > sRect.l + 0.03 && sRect.b > sRect.t + 0.012) {
                      aiConsSolRect = sRect;
                      if (q._normRect && sRect.t > q._normRect.t + 0.035 && q._normRect.b > sRect.t - 0.003) {
                        q._normRect.b = Math.max(q._normRect.t + 0.035, sRect.t - 0.004);
                      }
                    }
                  }
                  let croppedImg = '';
                  if (cropDiagrams && q._normRect && q._normRect.r > q._normRect.l + 0.03 && q._normRect.b > q._normRect.t + 0.02) {
                    croppedImg = cropCanvasNormalized(offC, q._normRect);
                  }
                  let qParaRect = q._paraRect || null;
                  if (!qParaRect && Array.isArray(q.paragraphBox_2d) && q.paragraphBox_2d.length === 4) {
                    const pRect = mapTrimmedBoxToNorm(q.paragraphBox_2d, trim);
                    if (pRect.r > pRect.l + 0.04 && pRect.b > pRect.t + 0.02) qParaRect = pRect;
                  }
                  if (qParaRect) {
                    const croppedPara = cropCanvasNormalized(offC, qParaRect);
                    if (croppedPara) {
                      activeParaUrl = croppedPara;
                      activeParaPage = pNum;
                      const rm = String(q.paragraphRange || '').match(/(\d{1,3})\s*(?:-|–|—|to|and|&|,)\s*(\d{1,3})/i);
                      if (rm) {
                        activeParaStartQ = parseInt(rm[1], 10);
                        activeParaEndQ = parseInt(rm[2], 10);
                      } else {
                        activeParaStartQ = origQNum;
                        activeParaEndQ = origQNum + 2;
                      }
                    }
                  }
                  // If this item is ONLY a bottom-of-page paragraph passage whose first Q starts on the next page, carry it forward without staging a fake Subjective question!
                  if (q.isParagraphOnly && activeParaUrl) {
                    continue;
                  }

                  const rawTypeStrPre = String(q.type || '').trim();
                  const normalizedTypePre = ['MCQ', 'Multi-Correct', 'Numerical', 'Paragraph', 'Matrix', 'Subjective'].includes(rawTypeStrPre)
                    ? rawTypeStrPre
                    : (/multi/i.test(rawTypeStrPre) ? 'Multi-Correct' : (/num|int/i.test(rawTypeStrPre) ? 'Numerical' : (/matrix|match/i.test(rawTypeStrPre) ? 'Matrix' : (/subj|proof/i.test(rawTypeStrPre) ? 'Subjective' : 'MCQ'))));
                  const aiConsSolImgPre = (aiChemConsMeta && aiConsSolRect)
                    ? cropCanvasNormalized(offC, aiConsSolRect, { isSolution: true })
                    : '';
                  let aiInlineAnsPre = '';
                  if (aiChemConsMeta && q.inlineAnswer) {
                    const rawIa = String(q.inlineAnswer).trim();
                    aiInlineAnsPre = window.extractConsolidateInlineAnswer?.(`Ans. ${rawIa}`, false, normalizedTypePre)
                      || rawIa.replace(/^Ans\.?\s*/i, '').replace(/^\(\s*|\s*\)$/g, '').trim();
                  }

                  // v3.3.44: Deterministic cross-page continuation stitching — if the first item on pNum repeats
                  // the exact origQNum of the last item on pNum - 1 (even if the model forgot isContinuation: true),
                  // stitch it onto prevPageTarget AND carry over its answer key, solution crop, and question type!
                  const lastStagedItem = state.staged.length > 0 ? state.staged[state.staged.length - 1] : null;
                  const autoContinuation = Boolean(
                    !q.isContinuation && qIdx === 0 && lastStagedItem &&
                    lastStagedItem.pageNum === pNum - 1 &&
                    Number(lastStagedItem.origQNum) === Number(origQNum)
                  );
                  const isCont = Boolean(q.isContinuation || autoContinuation);
                  const prevPageTarget = isCont
                    ? ([...state.staged].reverse().find((s) => s.pageNum === pNum - 1 && Number(s.origQNum) === Number(origQNum))
                      || [...state.staged].reverse().find((s) => s.pageNum === pNum - 1))
                    : null;
                  const isSurgicalRepairPass = Array.isArray(overridePages) && overridePages.length > 0;
                  const samePageDup = state.staged.find((s) =>
                    s.pageNum === pNum && Number(s.origQNum) === Number(origQNum) &&
                    (isSurgicalRepairPass || (s.section === currentSection && (s.testGroup || '') === currentTestGroup && (s.partSubject || '') === currentPartSubject))
                  );
                  if (isCont && prevPageTarget && croppedImg) {
                    prevPageTarget.extraImages = Array.isArray(prevPageTarget.extraImages) ? prevPageTarget.extraImages : [];
                    prevPageTarget.extraImages.push(croppedImg);
                    if (aiInlineAnsPre && !String(prevPageTarget.correctAnswer || '').trim()) {
                      prevPageTarget.correctAnswer = aiInlineAnsPre;
                    }
                    if (aiConsSolImgPre && !prevPageTarget.solutionImageDataUrl) {
                      prevPageTarget.solutionImageDataUrl = aiConsSolImgPre;
                    }
                    if (prevPageTarget.type === 'Subjective' && normalizedTypePre !== 'Subjective') {
                      prevPageTarget.type = normalizedTypePre;
                    }
                  } else if (!samePageDup) {
                    const rawTypeStr = String(q.type || '').trim(); const normalizedType = ['MCQ', 'Multi-Correct', 'Numerical', 'Paragraph', 'Matrix', 'Subjective'].includes(rawTypeStr) ? rawTypeStr : (/multi/i.test(rawTypeStr) ? 'Multi-Correct' : (/num|int/i.test(rawTypeStr) ? 'Numerical' : (/matrix|match/i.test(rawTypeStr) ? 'Matrix' : (/subj|proof/i.test(rawTypeStr) ? 'Subjective' : 'MCQ'))));
                    if (aiChemConsMeta && q.blockNum && /Block\s*[-–—]?\s*\d+/i.test(String(q.blockNum))) {
                      const bm = String(q.blockNum).match(/Block\s*[-–—]?\s*(\d{1,2})/i);
                      if (bm) currentConsBlock = `Block-${parseInt(bm[1], 10)}`;
                    }
                    const aiConsSolImg = (aiChemConsMeta && aiConsSolRect)
                      ? cropCanvasNormalized(offC, aiConsSolRect, { isSolution: true })
                      : '';
                    const aiConsChap = aiChemConsMeta && q.consolidateChapter
                      ? window.normalizeConsolidateChapterName(q.consolidateChapter)
                      : '';
                    let aiInlineAns = '';
                    if (aiChemConsMeta && q.inlineAnswer) {
                      const rawIa = String(q.inlineAnswer).trim();
                      aiInlineAns = window.extractConsolidateInlineAnswer?.(`Ans. ${rawIa}`, false, normalizedType)
                        || rawIa.replace(/^Ans\.?\s*/i, '').replace(/^\(\s*|\s*\)$/g, '').trim();
                    }
                    state.staged.push({
                      qNum: nextSeqQNum++,
                      origQNum,
                      section: currentSection,
                      testGroup: aiConsChap || currentTestGroup || '',
                      partSubject: aiChemConsMeta ? 'Chemistry' : (currentPartSubject || ''),
                      subject: aiChemConsMeta ? 'Chemistry' : (currentPartSubject || defs.subject),
                      topic: aiConsChap || ((hasSyllabus && q.chapter) ? q.chapter.trim() : (isDetectedChapterGroup(currentTestGroup) ? currentTestGroup : defs.topic)),
                      module: aiChemConsMeta ? aiChemConsMeta.bookName : defs.module,
                      bookName: aiChemConsMeta ? aiChemConsMeta.bookName : '',
                      collection: aiChemConsMeta ? (currentConsBlock || 'Block-1') : '',
                      exercise: aiChemConsMeta ? (currentConsBlock || 'Block-1') : window.resolveExerciseLabelForBank({ section: currentSection, exercise: '' }, defs.exercise, false),
                      difficulty: 'Medium',
                      type: normalizedType,
                      text: cropDiagrams ? '' : (q.text || ''),
                      imageDataUrl: croppedImg,
                      paragraphImageDataUrl: (activeParaUrl && ((qParaRect !== null) || (activeParaEndQ > 0 && origQNum >= activeParaStartQ && origQNum <= activeParaEndQ && (pNum - activeParaPage) <= 3) || (normalizedType === 'Paragraph' && (pNum - activeParaPage) <= 2))) ? activeParaUrl : '',
                      options: cropDiagrams ? ['', '', '', ''] : (Array.isArray(q.options) ? q.options : ['', '', '', '']),
                      correctAnswer: aiInlineAns,
                      solution: '',
                      solutionImageDataUrl: aiConsSolImg,
                      solutionCropRect: aiConsSolRect || null,
                      solutionPageNum: aiConsSolRect ? pNum : 0,
                      pageNum: pNum,
                      sourcePdf: qSlot.name || 'PDF',
                      overlays: [...(q._normRect ? [{ page: pNum, docKey: 'questions', l: q._normRect.l, r: q._normRect.r, t: q._normRect.t, b: q._normRect.b, target: 'question' }] : []), ...(qParaRect ? [{ page: pNum, docKey: 'questions', l: qParaRect.l, r: qParaRect.r, t: qParaRect.t, b: qParaRect.b, target: 'paragraph' }] : [])],
                      _auditCode: 'ai_scanned'
                    });
                    if (activeParaUrl && activeParaEndQ > 0 && (origQNum >= activeParaEndQ || (pNum > activeParaPage && origQNum < activeParaStartQ))) {
                      activeParaUrl = '';
                      activeParaStartQ = 0;
                      activeParaEndQ = 0;
                    }
                    extractedCount++;
                  }
                }
                trailingZeroQPages = [];
              } else if (extractedCount > 0 || state.staged.length > 0) {
                if (isTrailingZone) answerKeyZoneActive = true;
                // v3.3.44: Capture BOTH mid-PDF (e.g. Relation/Stats/Reasoning p.15, p.32-35) AND trailing Answer Key pages!
                if (pNum >= 4 && !detectedAnswerKeyPages.includes(pNum)) detectedAnswerKeyPages.push(pNum);
                trailingZeroQPages.push(pNum);
              }
              donePagesSet.add(pNum);
              if (chunkedMode) {
                try { await idbPut('meta', { key: AI_CKPT_IDB_KEY, value: { docKeyId, donePages: Array.from(donePagesSet), updatedAt: Date.now() } }); } catch {}
              }
              renderStagedQueue();
            } catch (pageErr) {
              if (window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted || pageErr?.name === 'AbortError') break;
              console.warn(`AI Scan skipped failed page ${pNum}:`, pageErr); window.logAiDebug?.('ai_page_error', `Page ${pNum} failed`, pageErr?.stack || pageErr?.message || String(pageErr)); window.persistErrorArchiveToIdb?.();
              lastFailedPages.push(pNum);
            }
          }

          // v3.3.44: Targeted Consolidate gap-page recovery — catches short questions sandwiched between Sol. and a tall Q
          if (aiChemConsMeta && (!Array.isArray(overridePages) || overridePages.length === 0) && state.staged.length >= 10) {
            const gapTargets = [];
            for (let gi = 1; gi < state.staged.length; gi++) {
              const prevIt = state.staged[gi - 1];
              const curIt = state.staged[gi];
              const poq = Number(prevIt.origQNum);
              const coq = Number(curIt.origQNum);
              if (poq > 0 && coq > poq + 1 && (coq - poq) <= 3 && curIt.pageNum >= prevIt.pageNum && curIt.pageNum <= prevIt.pageNum + 2) {
                const missingNums = [];
                for (let m = poq + 1; m < coq; m++) missingNums.push(m);
                const candidatePages = Array.from(new Set([curIt.pageNum, prevIt.pageNum])).filter((p) => p >= 1 && p <= totalP);
                gapTargets.push({ pageNum: candidatePages[0], altPageNum: candidatePages[1] || 0, missingNums, prevIt, curIt });
              }
            }
            if (gapTargets.length > 0 && gapTargets.length <= 15) {
              statusEl.textContent = `Recovering ${gapTargets.length} skipped question gap(s)...`;
              let recoveredAny = false;
              for (const gt of gapTargets) {
                const tryPages = gt.altPageNum && gt.altPageNum !== gt.pageNum ? [gt.pageNum, gt.altPageNum] : [gt.pageNum];
                for (const tp of tryPages) {
                  try {
                    const offC = await renderPageToOffscreenCanvas(qSlot, tp, 2.0);
                    const trim = trimCanvasWhitespaceForAi(offC);
                    const base64 = trim.canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
                    const gapPrompt = questionPrompt + `\n\nGAP RECOVERY: A previous scan missed question number(s) ${gt.missingNums.join(', ')} on this page. Return ONLY those missing question(s) (${gt.missingNums.join(', ')}) if printed on this page, with exact box_2d, inlineAnswer, and solutionBox_2d. Return [] if none of those question numbers appear on this page.`;
                    const gapItems = await callGeminiWithJsonRepair(
                      apiKey,
                      state._lastHealthyGeminiModel || model,
                      [{ parts: [{ text: gapPrompt }, { inline_data: { mime_type: 'image/jpeg', data: base64 } }] }],
                      questionSchema,
                      (rMsg) => { statusEl.textContent = `Gap p.${tp}: ${rMsg}`; },
                      4096
                    );
                    if (Array.isArray(gapItems) && gapItems.length > 0) {
                      for (const gq of gapItems) {
                        if (Array.isArray(gq.box_2d) && gq.box_2d.length === 4) gq._normRect = mapTrimmedBoxToNorm(gq.box_2d, trim);
                      }
                      clampOverlappingColumnBoxes(gapItems);
                      refineAiCropsWithInkSnap(offC, gapItems, trim, true);
                      let foundOnThisPage = false;
                      for (const gq of gapItems) {
                        const goq = parseInt(gq.origQNum, 10);
                        if (!gt.missingNums.includes(goq)) continue;
                        if (state.staged.some((s) => s.pageNum === tp && Number(s.origQNum) === goq)) continue;
                        const gImg = (gq._normRect && gq._normRect.r > gq._normRect.l + 0.03 && gq._normRect.b > gq._normRect.t + 0.02)
                          ? cropCanvasNormalized(offC, gq._normRect) : '';
                        if (!gImg) continue;
                        const gTypeRaw = String(gq.type || '').trim();
                        const gType = ['MCQ', 'Multi-Correct', 'Numerical', 'Paragraph', 'Matrix', 'Subjective'].includes(gTypeRaw)
                          ? gTypeRaw : (/multi/i.test(gTypeRaw) ? 'Multi-Correct' : (/num|int/i.test(gTypeRaw) ? 'Numerical' : (/matrix|match/i.test(gTypeRaw) ? 'Matrix' : 'MCQ')));
                        const gSolImg = gq._solRect ? cropCanvasNormalized(offC, gq._solRect, { isSolution: true }) : '';
                        const rawIa = String(gq.inlineAnswer || '').trim();
                        const gAns = rawIa ? (window.extractConsolidateInlineAnswer?.(`Ans. ${rawIa}`, false, gType) || rawIa.replace(/^Ans\.?\s*/i, '').replace(/^\(\s*|\s*\)$/g, '').trim()) : '';
                        const gChap = gq.consolidateChapter ? window.normalizeConsolidateChapterName(gq.consolidateChapter) : (gt.prevIt.topic || '');
                        const insertIdx = state.staged.indexOf(gt.curIt);
                        const newObj = {
                          qNum: nextSeqQNum++,
                          origQNum: goq,
                          section: gt.prevIt.section || 'SECTION-I',
                          testGroup: gChap || gt.prevIt.testGroup || '',
                          partSubject: 'Chemistry',
                          subject: 'Chemistry',
                          topic: gChap || gt.prevIt.topic || defs.topic,
                          module: aiChemConsMeta.bookName,
                          bookName: aiChemConsMeta.bookName,
                          collection: gt.prevIt.collection || 'Block-1',
                          exercise: gt.prevIt.exercise || 'Block-1',
                          difficulty: 'Medium',
                          type: gType,
                          text: '',
                          imageDataUrl: gImg,
                          paragraphImageDataUrl: '',
                          options: ['', '', '', ''],
                          correctAnswer: gAns,
                          solution: '',
                          solutionImageDataUrl: gSolImg,
                          pageNum: tp,
                          sourcePdf: qSlot.name || 'PDF',
                          overlays: gq._normRect ? [{ page: tp, docKey: 'questions', l: gq._normRect.l, r: gq._normRect.r, t: gq._normRect.t, b: gq._normRect.b, target: 'question' }] : [],
                          _auditCode: 'ai_gap_recovered'
                        };
                        if (insertIdx >= 0) state.staged.splice(insertIdx, 0, newObj);
                        else state.staged.push(newObj);
                        extractedCount++;
                        foundOnThisPage = true;
                        recoveredAny = true;
                      }
                      if (foundOnThisPage) break;
                    }
                  } catch {}
                }
              }
              if (recoveredAny) {
                state.staged.forEach((it, idx) => { it.qNum = idx + 1; });
                nextSeqQNum = state.staged.length + 1;
                renderStagedQueue();
              }
            }
          }

                    let solMatched = 0;
          if (hasSolDoc) {
            statusEl.textContent = `Matching Answer Keys from Solutions PDF (${sSlot.pageCount}p)...`;
            const sPages = sSlot.pdfDoc ? parsePageRange(`1-${sSlot.pageCount}`, sSlot.pageCount) : [1];
            solMatched = await runAiSolutionExtraction(sSlot, sPages, apiKey, state._lastHealthyGeminiModel || model, (sMsg) => {
              statusEl.textContent = sMsg;
            });
          } else if (includeSolutions && state.staged.length > 0 && (detectedAnswerKeyPages.length > 0 || trailingZeroQPages.length > 0)) {
            const akPages = Array.from(new Set([...detectedAnswerKeyPages, ...trailingZeroQPages])).sort((a, b) => a - b).slice(-30);
            statusEl.textContent = `Scanning trailing Answer Key pages in PDF (p.${akPages[0]}–${akPages[akPages.length - 1]})...`;
            solMatched = await runAiSolutionExtraction(qSlot, akPages, apiKey, state._lastHealthyGeminiModel || model, (sMsg) => {
              statusEl.textContent = sMsg;
            });
          }

          if (includeSolutions && typeof window.solveMissingAnswerKeysOnlyWithAi === 'function') {
            const unkeyed = state.staged.filter((it) => !String(it.correctAnswer || '').trim() && (it.imageDataUrl || it.text));
            if (unkeyed.length > 0 && unkeyed.length <= 250) {
              statusEl.textContent = `Generating concise answer key(s) for ${unkeyed.length} remaining Q(s)...`;
              solMatched += await window.solveMissingAnswerKeysOnlyWithAi(unkeyed, apiKey, state._lastHealthyGeminiModel || model, (sMsg) => {
                statusEl.textContent = sMsg;
              });
            }
          }

          let aiSolved = 0;
          if (generateWorkedSolutions) {
            aiSolved = await generateAiWorkedSolutionsForStaged(apiKey, state._lastHealthyGeminiModel || model, {
              onlyMissing: true,
              onProgress: (idx, total, item) => { statusEl.textContent = `Worked solution Q${item.qNum} (${idx}/${total})...`; }
            });
          }

          progBar.style.width = '100%';
          renderAllVisibleOverlays();
          renderStagedQueue();

          if (lastFailedPages.length > 0) {
            if (retryBtn) {
              retryBtn.textContent = `Retry Failed Pages (${lastFailedPages.length})`;
              retryBtn.classList.remove('hidden');
            }
            errEl.textContent = `Completed with ${lastFailedPages.length} skipped page(s) due to model demand (p.${lastFailedPages.slice(0, 8).join(', ')}). Click "Retry Failed Pages" to finish only those pages.`;
            errEl.classList.remove('hidden');
          } else {
            try { await idbPut('meta', { key: AI_CKPT_IDB_KEY, value: null }); } catch {}
            document.getElementById('ai-extract-modal').classList.add('hidden');
            progWrap.classList.add('hidden');
          }
          const summary = [`Scanned ${extractedCount} Q(s)`];
          if (skippedNonQ > 0) summary.push(`pre-skipped ${skippedNonQ} cover/rough page(s)`);
          if (solMatched > 0) summary.push(`matched ${solMatched} key(s)`);
          if (aiSolved > 0) summary.push(`${aiSolved} worked soln(s)`);
          showToast(`AI Scan & Repair: ${summary.join(' • ')}!`, 'success');
        } catch (err) {
          window.logAiDebug?.('ai_fatal', err?.message || 'AI Scan failed', err?.stack || ''); window.persistErrorArchiveToIdb?.(); errEl.textContent = `AI Scan failed: ${err.message}`;
          errEl.classList.remove('hidden');
        } finally {
          state._aiExtractRunning = false;
          if (runBtn) runBtn.disabled = false;
          if (pauseBtn) pauseBtn.classList.add('hidden');
        }
      };

      // run-ai-extract-btn is bound once in setupEventListeners -> runOneClickAiProcess -> window.runV30AiScanAndRepair
      document.getElementById('retry-ai-failed-btn')?.addEventListener('click', () => {
        if (lastFailedPages.length > 0) _v30RunAiExtract([...lastFailedPages]);
      });

      // 7. Smart Hybrid End-of-Run AI Audit & Surgical Repair
      window.auditStagedIssues = function auditStagedIssues() {
        const missingKeyItems = [];
        const missingSubjectiveItems = [];
        const swallowedItems = [];
        const gapPages = new Set();
        const bySec = new Map();
        const distinctPdfs = new Set(state.staged.map((s) => s.sourcePdfName || s.sourcePdf || '').filter(Boolean));
        const isBatchFaultView = distinctPdfs.size > 1 || state.staged.some((s) => s._isBatchFault || (Array.isArray(s.faultReasons) && s.faultReasons.length > 0));
        const activePdfName = state.docs?.questions?.name || '';

        state.staged.forEach((s) => {
          const hasKey = Boolean(String(s.correctAnswer || '').trim());
          if (s.type === 'Subjective') {
            if (typeof hasStagedAnswer === 'function' ? !hasStagedAnswer(s) : !(String(s.solution || '').trim() || s.solutionImageDataUrl || s.answerKeyImageDataUrl)) {
              s._auditCode = s._auditCode || 'missing_subjective_sol';
              missingSubjectiveItems.push(s);
            }
          } else if (!hasKey) {
            s._auditCode = s._auditCode || 'missing_key';
            missingKeyItems.push(s);
          }
          const belongsToActivePdf = !isBatchFaultView && (!s.sourcePdfName || !activePdfName || s.sourcePdfName === activePdfName);
          if (belongsToActivePdf && s.normRect && (s.normRect.b - s.normRect.t) > 0.58) {
            s._auditCode = 'swallowed_crop';
            swallowedItems.push(s);
            if (s.pageNum) gapPages.add(s.pageNum);
          }
          if (belongsToActivePdf) {
            const secKey = `${s.sourcePdfName || ''}||${s.testGroup || ''}||${s.section || ''}`;
            if (!bySec.has(secKey)) bySec.set(secKey, []);
            bySec.get(secKey).push(s);
          }
        });

        const isSelectedNonContigPdf = Boolean(
          window.detectEdunitiMeta?.(activePdfName, '') ||
          state.staged.some((s) => s.bookName && /eduniti|hc\s*verma/i.test(s.bookName)) ||
          /\b(?:selected|top\s*\d+|rank\s*booster|eduniti|hcv|challenge\s*\d+)\b/i.test(activePdfName)
        );
        let missingQCount = 0;
        if (!isBatchFaultView && !isSelectedNonContigPdf) {
          bySec.forEach((arr) => {
            const sorted = arr.filter((x) => Number(x.origQNum) > 0).sort((a, b) => a.origQNum - b.origQNum);
            for (let i = 1; i < sorted.length; i++) {
              const diff = sorted[i].origQNum - sorted[i - 1].origQNum;
              if (diff > 1 && diff <= 6) {
                missingQCount += (diff - 1);
                if (sorted[i - 1].pageNum) gapPages.add(sorted[i - 1].pageNum);
                if (sorted[i].pageNum) gapPages.add(sorted[i].pageNum);
              }
            }
          });
        }

        const keyPagesEst = missingKeyItems.length > 0 ? Math.min(4, Math.max(1, Math.ceil(missingKeyItems.length / 18))) : 0;
        const estCalls = gapPages.size + keyPagesEst;
        const totalIssues = missingKeyItems.length + missingQCount + swallowedItems.length;

        state.singleReportTrace = {
          pdfName: state.docs?.questions?.name || '',
          totalStaged: state.staged.length,
          missingKeys: missingKeyItems.length,
          missingQGaps: missingQCount,
          swallowedCrops: swallowedItems.length,
          affectedPages: Array.from(gapPages).sort((a, b) => a - b),
          ts: Date.now()
        };
        window.persistErrorArchiveToIdb();

        return { totalIssues, missingKeyItems, missingSubjectiveItems, missingQCount, swallowedItems, gapPages: Array.from(gapPages), estCalls };
      };

      // Helper: Solve ONLY the concise final answer key (zero worked-solution prose) when no official key was found
      window.solveMissingAnswerKeysOnlyWithAi = async function solveMissingAnswerKeysOnlyWithAi(items, key, mdl, onStatus = null) {
        const targets = (items || []).filter((it) => !String(it.correctAnswer || '').trim() && (it.imageDataUrl || (it.text && it.text.trim().length > 8)));
        if (!targets.length || !key) return 0;
        const ansSchema = {
          type: 'OBJECT',
          properties: {
            answer: { type: 'STRING' },
            type: { type: 'STRING', enum: ['MCQ', 'Multi-Correct', 'Numerical', 'Matrix', 'Subjective'] }
          },
          required: ['answer', 'type']
        };
        const ansPrompt = `Solve this JEE/exam question carefully and return ONLY the final concise answer key—NO explanation and NO worked steps.
FORMAT RULES:
- Single Correct MCQ: return just the single letter (e.g. "A", "B", "C", or "D").
- Multi-Correct (One or More Correct): return sorted comma-separated letters (e.g. "A,C" or "A,B,D").
- Numerical / Integer / Decimal: return ONLY the exact number (e.g. "4", "2.5", "12000", no leading zeros like "003") or inclusive range (e.g. "0.33 to 0.34") if applicable.
- Matrix Match: return compact mapping (e.g. "A-P,B-Q,C-R,D-S").
- Pure proof / derivation / sketch-only question ("Prove that...", "Show that...", "Draw graph...") with no short answer key: set "type": "Subjective" and "answer": "SUBJECTIVE".
- Set "type" accurately.`;

        const isPureProofText = (txt) => /\b(?:prove\s+that|show\s+that|derive\s+(?:an|the)\s+expression|draw\s+(?:a|the)\s+(?:graph|diagram|sketch)|sketch\s+the)\b/i.test(String(txt || '')) && !/\([A-D]\)|\b(?:A|B|C|D)\)/i.test(String(txt || ''));

        let solvedCount = 0;
        let consecutiveQuotaFails = 0;
        const cleanAiAnswerKey = (raw) => {
          let a = String(raw || '').trim().replace(/^ANS(?:WER)?\s*[:=\-\.]*\s*/i, '').trim();
          a = a.replace(/^\(([^()]+)\)$/, '$1').trim();
          if (/^[A-D](?:\s*,\s*[A-D])+$/i.test(a)) {
            a = a.toUpperCase().replace(/\s+/g, '');
          } else if (/^[A-D]$/i.test(a)) {
            a = a.toUpperCase();
          }
          return a;
        };

        // v3.3.44: Batched 8-question key extraction (8x fewer API calls & 8x less likely to hit free-tier RPM/RPD limits)
        const remainingForSingle = [];
        if (targets.length >= 2) {
          const BATCH_SIZE = 8;
          const batchAnsSchema = {
            type: 'OBJECT',
            properties: {
              answers: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    idx: { type: 'INTEGER' },
                    answer: { type: 'STRING' },
                    type: { type: 'STRING', enum: ['MCQ', 'Multi-Correct', 'Numerical', 'Matrix', 'Subjective'] }
                  },
                  required: ['idx', 'answer', 'type']
                }
              }
            },
            required: ['answers']
          };
          const batchPrompt = `You are given a batch of numbered JEE/exam items ([ITEM 1], [ITEM 2], ...). For EACH item, return its exact concise answer key in the "answers" array using the matching 1-based "idx".
CRITICAL:
- If an official solution/answer image is attached for an item, READ the printed answer key directly from it (e.g. "Ans. (B)" -> "B", "Ans. (A, C)" -> "A,C", "Ans. 4" -> "4").
- Single Correct MCQ: single letter "A", "B", "C", or "D".
- Multi-Correct: sorted comma-separated letters e.g. "A,C".
- Numerical: exact number (e.g. "4", "2.5") or range ("0.33 to 0.34").
- Matrix Match: compact mapping (e.g. "A-P,B-Q,C-R,D-S").
- Pure proof/derivation with no short key: type "Subjective", answer "SUBJECTIVE".
Return an entry for EVERY item in the batch.`;

          for (let bStart = 0; bStart < targets.length; bStart += BATCH_SIZE) {
            if (window._efAbortBatchNow) break;
            const chunk = targets.slice(bStart, bStart + BATCH_SIZE);
            const activeChunk = [];
            for (const it of chunk) {
              if (it.type === 'Subjective' || isPureProofText(it.text)) {
                it.type = 'Subjective';
                it._auditCode = 'subjective_ok';
                solvedCount++;
              } else {
                activeChunk.push(it);
              }
            }
            if (!activeChunk.length) continue;
            if (consecutiveQuotaFails >= 2) {
              const stopMsg = `Gemini API quota limit reached — paused after fixing ${solvedCount}/${targets.length} item(s). Wait ~1 min or switch API key and retry.`;
              if (typeof onStatus === 'function') onStatus(stopMsg);
              showToast(stopMsg, 'info');
              break;
            }
            const activeModel = state._lastHealthyGeminiModel || mdl;
            const bEnd = Math.min(bStart + BATCH_SIZE, targets.length);
            const allHaveSol = activeChunk.every((it) => (it.solutionImageDataUrl && it.solutionImageDataUrl.includes(',')) || (it.answerKeyImageDataUrl && it.answerKeyImageDataUrl.includes(',')) || (it.solution && it.solution.trim() && !/^Video\s+Solution\s*:\s*https?:\/\//i.test(it.solution.trim())));
            if (typeof onStatus === 'function') {
              onStatus(`Batch ${allHaveSol ? 'reading solutions' : 'solving keys'} ${bStart + 1}–${bEnd}/${targets.length} via ${activeModel}...`);
            }
            try {
              const parts = [{ text: batchPrompt }];
              for (let k = 0; k < activeChunk.length; k++) {
                const it = activeChunk[k];
                const idx = k + 1;
                const hasSol = Boolean((it.solutionImageDataUrl && it.solutionImageDataUrl.includes(',')) || (it.answerKeyImageDataUrl && it.answerKeyImageDataUrl.includes(',')));
                parts.push({
                  text: `\n[ITEM ${idx}] (Q#${it.qNum}${hasSol ? ' — official solution image attached, read answer directly' : ''})`
                    + (it.text ? `\nText: ${it.text.slice(0, 400)}` : '')
                    + (it.solution && it.solution.trim() ? `\nSolution: ${it.solution.trim().slice(0, 500)}` : '')
                });
                if (it.answerKeyImageDataUrl && it.answerKeyImageDataUrl.includes(',')) {
                  const cKey = await compressDataUrlForAi(it.answerKeyImageDataUrl, 900, 0.78);
                  if (cKey.data) parts.push({ inline_data: { mime_type: cKey.mimeType, data: cKey.data } });
                } else if (it.solutionImageDataUrl && it.solutionImageDataUrl.includes(',')) {
                  const cSol = await compressDataUrlForAi(it.solutionImageDataUrl, 900, 0.78);
                  if (cSol.data) parts.push({ inline_data: { mime_type: cSol.mimeType, data: cSol.data } });
                } else if (it.imageDataUrl && it.imageDataUrl.includes(',')) {
                  const cQ = await compressDataUrlForAi(it.imageDataUrl, 900, 0.76);
                  if (cQ.data) parts.push({ inline_data: { mime_type: cQ.mimeType, data: cQ.data } });
                }
              }
              const genCfg = {
                temperature: 0.1,
                maxOutputTokens: 2048,
                responseMimeType: 'application/json',
                responseSchema: batchAnsSchema
              };
              if (allHaveSol) genCfg.thinkingConfig = { thinkingBudget: 0 };
              const data = await callGeminiWithRetryAndFallback(key, activeModel, { contents: [{ parts }], generationConfig: genCfg }, onStatus);
              consecutiveQuotaFails = 0;
              const rawTxt = extractGeminiResponseText(data) || '{}';
              const parsed = parseJsonObjectResilient(rawTxt);
              const ansList = Array.isArray(parsed?.answers) ? parsed.answers : [];
              const byIdx = new Map();
              for (const row of ansList) {
                const rIdx = parseInt(row?.idx, 10);
                if (rIdx >= 1 && rIdx <= activeChunk.length) byIdx.set(rIdx, row);
              }
              for (let k = 0; k < activeChunk.length; k++) {
                const it = activeChunk[k];
                const row = byIdx.get(k + 1);
                const ans = cleanAiAnswerKey(row?.answer || '');
                if (row?.type === 'Subjective' || ans.toUpperCase() === 'SUBJECTIVE' || ans.toUpperCase() === 'PROOF') {
                  it.type = 'Subjective';
                  it._auditCode = 'subjective_ok';
                  solvedCount++;
                } else if (ans) {
                  it.correctAnswer = ans;
                  if (row?.type && ['MCQ', 'Multi-Correct', 'Numerical', 'Matrix'].includes(row.type)) {
                    if (row.type === 'Numerical' || (row.type === 'Multi-Correct' && ans.includes(','))) it.type = row.type;
                  }
                  it._auditCode = 'ai_solved_key';
                  solvedCount++;
                } else {
                  remainingForSingle.push(it);
                }
              }
              if (solvedCount > 0) renderStagedQueue();
            } catch (batchErr) {
              const errMsg = batchErr?.message || String(batchErr);
              if (batchErr?.isQuotaExhausted || /429|quota|rate|resource_exhausted/i.test(errMsg)) {
                consecutiveQuotaFails++;
              }
              remainingForSingle.push(...activeChunk);
            }
          }
        } else {
          remainingForSingle.push(...targets);
        }

        const singleTargets = consecutiveQuotaFails >= 2 ? [] : remainingForSingle;
        for (let i = 0; i < singleTargets.length; i++) {
          const it = singleTargets[i];
          const activeModel = state._lastHealthyGeminiModel || mdl;
          if (it.type === 'Subjective' || isPureProofText(it.text)) {
            it.type = 'Subjective';
            it._auditCode = 'subjective_ok';
            if (typeof onStatus === 'function') onStatus(`Q${it.qNum} (${i + 1}/${targets.length}): Subjective/proof — skipped from CBT key gate`);
            solvedCount++;
            continue;
          }
          if (consecutiveQuotaFails >= 2) {
            const stopMsg = `Gemini API quota limit reached — paused after fixing ${solvedCount}/${targets.length} item(s). Wait ~1 min or switch API key and retry.`;
            if (typeof onStatus === 'function') onStatus(stopMsg);
            showToast(stopMsg, 'info');
            break;
          }
          const hasSolImg = Boolean(
            (it.solutionImageDataUrl && it.solutionImageDataUrl.includes(',')) ||
            (it.answerKeyImageDataUrl && it.answerKeyImageDataUrl.includes(','))
          );
          const hasSolTxt = Boolean(it.solution && it.solution.trim());
          if (typeof onStatus === 'function') {
            onStatus(`${(hasSolImg || hasSolTxt) ? 'Reading attached solution' : 'Solving missing key'} Q${it.qNum} (${i + 1}/${targets.length}) via ${activeModel}...`);
          }
          try {
            const solHint = (hasSolImg || hasSolTxt)
              ? '\nIMPORTANT: An official worked solution / answer image or text is attached below. Read the final answer key DIRECTLY from that official solution instead of re-solving from scratch!'
              : '';
            const parts = [{
              text: ansPrompt + solHint
                + (it.text ? `\nQuestion text: ${it.text}` : '')
                + (hasSolTxt ? `\nAttached solution text: ${it.solution.trim().slice(0, 1200)}` : '')
            }];
            if (it.answerKeyImageDataUrl && it.answerKeyImageDataUrl.includes(',')) {
              const cKey = await compressDataUrlForAi(it.answerKeyImageDataUrl, 1024, 0.80);
              if (cKey.data) parts.push({ inline_data: { mime_type: cKey.mimeType, data: cKey.data } });
            }
            if (it.solutionImageDataUrl && it.solutionImageDataUrl.includes(',')) {
              const cSol = await compressDataUrlForAi(it.solutionImageDataUrl, 1024, 0.80);
              if (cSol.data) parts.push({ inline_data: { mime_type: cSol.mimeType, data: cSol.data } });
            }
            if (it.paragraphImageDataUrl && it.paragraphImageDataUrl.includes(',')) {
              const cPara = await compressDataUrlForAi(it.paragraphImageDataUrl, 960, 0.76);
              if (cPara.data) parts.push({ inline_data: { mime_type: cPara.mimeType, data: cPara.data } });
            }
            if (it.imageDataUrl && it.imageDataUrl.includes(',')) {
              const cQ = await compressDataUrlForAi(it.imageDataUrl, 960, 0.78);
              if (cQ.data) parts.push({ inline_data: { mime_type: cQ.mimeType, data: cQ.data } });
            }
            const genCfg = {
              temperature: 0.1,
              maxOutputTokens: 1024,
              responseMimeType: 'application/json',
              responseSchema: ansSchema
            };
            if (hasSolImg || hasSolTxt) genCfg.thinkingConfig = { thinkingBudget: 0 };
            const body = { contents: [{ parts }], generationConfig: genCfg };
            const data = await callGeminiWithRetryAndFallback(key, activeModel, body, onStatus);
            consecutiveQuotaFails = 0;
            const rawTxt = extractGeminiResponseText(data) || '{}';
            let parsed = parseJsonObjectResilient(rawTxt);
            if (!parsed || !String(parsed.answer || '').trim()) {
              const m = rawTxt.match(/"answer"\s*:\s*"([^"]+)"/i);
              const tm = rawTxt.match(/"type"\s*:\s*"([^"]+)"/i);
              if (m) parsed = { answer: m[1], type: tm ? tm[1] : '' };
            }
            if (!parsed || !String(parsed.answer || '').trim()) {
              if (typeof onStatus === 'function') onStatus(`Retrying Q${it.qNum} (${i + 1}/${targets.length}) in plain-text mode...`);
              const retryBody = {
                contents: [{ parts: [{ text: 'Return ONLY one line in the exact format ANSWER: <key> (for example ANSWER: B or ANSWER: A,C or ANSWER: 4.5 or ANSWER: SUBJECTIVE if proof-only). Read the attached solution image if provided.' }, ...parts.slice(1)] }],
                generationConfig: { temperature: 0.1, maxOutputTokens: 512, thinkingConfig: { thinkingBudget: 0 } }
              };
              const retryData = await callGeminiWithRetryAndFallback(key, state._lastHealthyGeminiModel || mdl, retryBody, onStatus);
              const retryTxt = extractGeminiResponseText(retryData) || '';
              const rm = retryTxt.match(/ANSWER\s*:\s*([^\n\r]+)/i);
              if (rm) parsed = { answer: rm[1].trim(), type: '' };
            }
            const ans = cleanAiAnswerKey(parsed?.answer || '');
            if (parsed?.type === 'Subjective' || ans.toUpperCase() === 'SUBJECTIVE' || ans.toUpperCase() === 'PROOF') {
              it.type = 'Subjective';
              it._auditCode = 'subjective_ok';
              solvedCount++;
              if (typeof onStatus === 'function') onStatus(`Q${it.qNum} (${i + 1}/${targets.length}) classified as Subjective`);
            } else if (ans) {
              it.correctAnswer = ans;
              if (parsed?.type && ['MCQ', 'Multi-Correct', 'Numerical', 'Matrix'].includes(parsed.type)) {
                if (parsed.type === 'Numerical' || (parsed.type === 'Multi-Correct' && ans.includes(','))) {
                  it.type = parsed.type;
                }
              }
              it._auditCode = 'ai_solved_key';
              solvedCount++;
            }
            if (solvedCount > 0 && solvedCount % 3 === 0) renderStagedQueue();
          } catch (solveErr) {
            const errMsg = solveErr?.message || String(solveErr);
            if (solveErr?.isQuotaExhausted || /429|quota|rate|resource_exhausted/i.test(errMsg)) {
              consecutiveQuotaFails++;
            }
            if (typeof onStatus === 'function') onStatus(`Q${it.qNum} failed: ${errMsg.slice(0, 60)}`);
            window.logAiDebug?.('ai_key_solve_err', `AI key-only solve failed on Q${it.qNum}`, errMsg);
          }
        }
        if (solvedCount > 0) renderStagedQueue();
        return solvedCount;
      };

      window.runSurgicalAiRepair = async function runSurgicalAiRepair(audit, onStatus = null) {
        const apiKey = (document.getElementById('ai-api-key')?.value || state.savedGeminiApiKey || '').trim();
        if (!apiKey) {
          showToast('Add a free Gemini API key in Settings or AI Scan & Repair first.', 'info');
          document.getElementById('open-ai-extract-btn')?.click();
          return;
        }
        const emitStatus = (msg) => {
          if (typeof onStatus === 'function') onStatus(msg);
        };
        const selModel = document.getElementById('ai-model')?.value || 'gemini-3.5-flash-lite';
        const model = selModel === 'custom' ? (document.getElementById('ai-custom-model')?.value.trim() || 'gemini-3.5-flash-lite') : selModel;
        let repaired = 0;

        // A. Repair missing Q# / swallowed crop pages surgically
        if (audit.gapPages.length > 0 && state.docs?.questions?.pdfDoc) {
          const msgA = `Step 1/3: AI re-cropping ${audit.gapPages.length} gap page(s) (${audit.gapPages.slice(0, 4).join(', ')}${audit.gapPages.length > 4 ? '…' : ''})...`;
          emitStatus(msgA);
          if (!onStatus) showToast(msgA, 'info');
          await _v30RunAiExtract(audit.gapPages);
          repaired += audit.gapPages.length;
        }

        // B1. Repair missing answer keys from Solutions PDF OR trailing Answer Key pages of Questions PDF
        // v3.3.44 Fast Direct-Solve Bypass: when <= 4 objective keys are missing, skip scanning 2-6 full Answer Key pages
        // and jump straight to Step B2 (solving those 1-4 questions directly in 1 compact AI call — saves tokens & time!).
        const keyDocSlot = state.docs?.solutions?.pdfDoc ? state.docs.solutions : (state.docs?.questions?.pdfDoc ? state.docs.questions : null);
        const missingObjBeforeB1 = audit.missingKeyItems.filter((it) => !String(it.correctAnswer || '').trim() && it.type !== 'Subjective');
        const skipAkPageScanForFewMissing = missingObjBeforeB1.length > 0 && missingObjBeforeB1.length <= 4;
        if (skipAkPageScanForFewMissing) {
          emitStatus(`Fast-track: skipping full Answer Key scan — solving ${missingObjBeforeB1.length} missing key(s) directly...`);
        }
        if (!window._efAbortBatchNow && !skipAkPageScanForFewMissing && audit.missingKeyItems.length > 0 && keyDocSlot) {
          const totalP = keyDocSlot.pageCount || 1;
          const isSolSlot = keyDocSlot === state.docs.solutions;
          const targetPages = isSolSlot
            ? (totalP <= 8 ? Array.from({ length: totalP }, (_, k) => k + 1) : [1, 2, totalP - 2, totalP - 1, totalP].filter((p, idx, arr) => p >= 1 && p <= totalP && arr.indexOf(p) === idx))
            : Array.from({ length: Math.min(6, totalP) }, (_, k) => Math.max(1, totalP - Math.min(6, totalP) + 1 + k));
          const msgB1 = `Step 2/3: Scanning ${isSolSlot ? 'Solution' : 'Answer Key'} p.${targetPages.join(',')} for ${audit.missingKeyItems.length} missing key(s)...`;
          emitStatus(msgB1);
          if (!onStatus) showToast(msgB1, 'info');
          try {
            const matched = await runAiSolutionExtraction(keyDocSlot, targetPages, apiKey, state._lastHealthyGeminiModel || model);
            repaired += matched;
            audit.missingKeyItems.forEach((it) => {
              if (String(it.correctAnswer || '').trim()) it._auditCode = 'ai_repaired';
            });
            renderStagedQueue();
          } catch (e) {
            const errTxt = e?.message || String(e);
            emitStatus(`Key scan error: ${errTxt.slice(0, 60)}`);
            console.warn('Surgical AI key repair failed:', e);
            window.logAiDebug?.('surgical_ai_key_err', 'Surgical AI key repair failed', errTxt);
          }
        }

        // B2. Fallback: For any question STILL missing an answer key, have Gemini generate ONLY the concise answer key (no worked solution)
        const stillMissing = audit.missingKeyItems.filter((it) => !String(it.correctAnswer || '').trim() && it.type !== 'Subjective');
        if (!window._efAbortBatchNow && stillMissing.length > 0) {
          const msgB2 = `Step 3/3: AI solving ${stillMissing.length} leftover key(s) directly...`;
          emitStatus(msgB2);
          if (!onStatus) showToast(msgB2, 'info');
          const aiSolvedKeys = await window.solveMissingAnswerKeysOnlyWithAi(stillMissing, apiKey, model, emitStatus);
          repaired += aiSolvedKeys;
          stillMissing.forEach((it) => {
            if (!String(it.correctAnswer || '').trim() && it.type !== 'Subjective') it._auditCode = 'ai_failed';
          });
          renderStagedQueue();
        }

        const remainingObj = audit.missingKeyItems.filter((it) => !String(it.correctAnswer || '').trim() && it.type !== 'Subjective').length;
        emitStatus(remainingObj === 0 ? `AI Repair complete — all ${repaired} issue(s) resolved!` : `AI Repair done (${repaired} fixed, ${remainingObj} still missing)`);
        window.persistErrorArchiveToIdb();
        if (repaired > 0 && !onStatus) showToast(`Smart AI Repair finished (${repaired} item/page fix(es))!`, 'success');
      };

      window._aiModalActiveMode = 'scan';
      window.refreshAiModalModeUI = function refreshAiModalModeUI(mode) {
        const nextMode = (mode === 'repair' || mode === 'scan') ? mode : (window._aiModalActiveMode || 'scan');
        window._aiModalActiveMode = nextMode;
        const tabRep = document.getElementById('ai-mode-tab-repair');
        const tabScan = document.getElementById('ai-mode-tab-scan');
        const boxRep = document.getElementById('ai-repair-options-box');
        const boxScan = document.getElementById('ai-scan-options-box');
        const pagesWrap = document.getElementById('ai-pages-range-wrap');
        const modelCol = document.getElementById('ai-model-col');
        const btnLbl = document.getElementById('run-ai-extract-btn-label');
        const sumEl = document.getElementById('ai-repair-live-summary');

        const activeCls = 'px-3 py-1.5 rounded-lg font-bold transition flex items-center justify-center gap-1.5 bg-white text-violet-700 shadow-2xs';
        const idleCls = 'px-3 py-1.5 rounded-lg font-semibold transition flex items-center justify-center gap-1.5 text-slate-600 hover:text-slate-900';
        if (tabRep) tabRep.className = nextMode === 'repair' ? activeCls : idleCls;
        if (tabScan) tabScan.className = nextMode === 'scan' ? activeCls : idleCls;
        if (boxRep) boxRep.classList.toggle('hidden', nextMode !== 'repair');
        if (boxScan) boxScan.classList.toggle('hidden', nextMode !== 'scan');
        if (pagesWrap) pagesWrap.classList.toggle('hidden', nextMode === 'repair');
        if (modelCol) modelCol.classList.toggle('sm:col-span-2', nextMode === 'repair');
        if (btnLbl) btnLbl.textContent = nextMode === 'repair' ? 'Fix Issues with AI' : 'Run Full AI Scan';

        if (sumEl) {
          const audit = window.auditStagedIssues();
          const subjCount = (audit.missingSubjectiveItems || []).length;
          const modalTotalIssues = audit.totalIssues + subjCount;
          if (state.staged.length === 0) {
            sumEl.innerHTML = '<span class="text-slate-500">No staged questions yet. Switch to <strong>Full AI Scan (PDF)</strong> to scan a PDF from scratch.</span>';
          } else if (modalTotalIssues === 0) {
            sumEl.innerHTML = `<span class="text-emerald-700 font-semibold">✓ All ${state.staged.length} staged question(s) have answer keys and clean crops!</span>`;
          } else {
            const pdfCount = new Set(state.staged.map((s) => s.sourcePdfName).filter(Boolean)).size;
            const lines = [];
            if (audit.missingKeyItems.length > 0) lines.push(`• <strong>${audit.missingKeyItems.length}</strong> objective question(s) missing an Answer Key`);
            if (subjCount > 0) lines.push(`• <strong>${subjCount}</strong> Subjective/proof question(s) missing a written/cropped solution (AI will write a concise proof/solution)`);
            if (audit.missingQCount > 0) lines.push(`• <strong>${audit.missingQCount}</strong> missing question number gap(s) across ${audit.gapPages.length} page(s)`);
            if (audit.swallowedItems.length > 0) lines.push(`• <strong>${audit.swallowedItems.length}</strong> abnormally tall / merged crop(s)`);
            sumEl.innerHTML = `<div class="font-bold text-slate-800 mb-1">Detected ${modalTotalIssues} issue(s)${pdfCount > 1 ? ` across ${pdfCount} PDFs` : ''}:</div>${lines.join('<br>')}`;
          }
        }
      };

      document.getElementById('ai-mode-tab-repair')?.addEventListener('click', () => window.refreshAiModalModeUI('repair'));
      document.getElementById('ai-mode-tab-scan')?.addEventListener('click', () => window.refreshAiModalModeUI('scan'));

      window.runManualAiRepairFromModal = async function runManualAiRepairFromModal() {
        if (state._aiExtractRunning) {
          showToast('AI Scan & Repair is already running!', 'info');
          return;
        }
        const apiKey = (document.getElementById('ai-api-key')?.value || state.savedGeminiApiKey || '').trim();
        const selModel = document.getElementById('ai-model')?.value || 'gemini-3.5-flash-lite';
        const model = selModel === 'custom' ? (document.getElementById('ai-custom-model')?.value.trim() || 'gemini-3.5-flash-lite') : selModel;
        const fixKeys = document.getElementById('ai-repair-fix-keys')?.checked ?? true;
        const fixCrops = document.getElementById('ai-repair-fix-crops')?.checked ?? true;
        const genSteps = document.getElementById('ai-repair-gen-steps')?.checked ?? false;

        const runBtn = document.getElementById('run-ai-extract-btn');
        const progWrap = document.getElementById('ai-progress-wrap');
        const progBar = document.getElementById('ai-progress-bar');
        const statusEl = document.getElementById('ai-status-msg');
        const errEl = document.getElementById('ai-error-msg');
        errEl.classList.add('hidden');

        if (!apiKey) { errEl.textContent = 'Please paste your free Gemini API key first.'; errEl.classList.remove('hidden'); return; }
        if (state.staged.length === 0) { errEl.textContent = 'No staged questions to repair. Use Full AI Scan (PDF) instead.'; errEl.classList.remove('hidden'); return; }

        const audit = window.auditStagedIssues();
        const subjMissing = audit.missingSubjectiveItems || [];
        if (audit.totalIssues === 0 && subjMissing.length === 0 && !genSteps) {
          showToast('No leftover issues found in Staged Crops!', 'success');
          document.getElementById('ai-extract-modal')?.classList.add('hidden');
          return;
        }

        state._aiExtractRunning = true;
        if (runBtn) runBtn.disabled = true;
        progWrap.classList.remove('hidden');
        progBar.style.width = '8%';

        try {
          await persistApiKey(apiKey);
          let totalFixed = 0;

          // 1. Re-crop broken / missing question pages on the currently loaded PDF (if requested)
          if (fixCrops && audit.gapPages.length > 0 && state.docs?.questions?.pdfDoc) {
            statusEl.textContent = `Re-cropping ${audit.gapPages.length} affected page(s)...`;
            progBar.style.width = '22%';
            state._aiExtractRunning = false; // allow _v30RunAiExtract to run on those specific pages
            await _v30RunAiExtract(audit.gapPages);
            state._aiExtractRunning = true;
            if (runBtn) runBtn.disabled = true;
            progWrap.classList.remove('hidden');
            totalFixed += audit.gapPages.length;
          }

          // 2. Fix missing answer keys (supports both single PDF and multi-PDF Batch Faults!)
          if (fixKeys && audit.missingKeyItems.length > 0) {
            progBar.style.width = '40%';
            const batchGroups = new Map();
            for (const it of audit.missingKeyItems) {
              const k = it.sourcePdfName || state.docs?.questions?.name || '__current__';
              if (!batchGroups.has(k)) batchGroups.set(k, []);
              batchGroups.get(k).push(it);
            }

            // For single-PDF sessions without attached solution images, try scanning official Answer Key pages first.
            // For multi-PDF Batch Faults, skip re-scanning 16 PDFs (which burns RPM quota) and go straight to solving/reading each item's key!
            const itemsWithoutAttachedSol = audit.missingKeyItems.filter((it) => !(it.solutionImageDataUrl || it.answerKeyImageDataUrl));
            if (batchGroups.size === 1 && itemsWithoutAttachedSol.length > 0) {
              const [[pdfName]] = Array.from(batchGroups.entries());
              const keySlot = state.docs?.solutions?.pdfDoc ? state.docs.solutions : (state.docs?.questions?.pdfDoc ? state.docs.questions : null);
              if (keySlot) {
                const totalP = keySlot.pageCount || 1;
                const isSol = keySlot === state.docs.solutions;
                const targetPages = isSol
                  ? (totalP <= 8 ? Array.from({ length: totalP }, (_, k) => k + 1) : [1, 2, totalP - 2, totalP - 1, totalP].filter((p, idx, arr) => p >= 1 && p <= totalP && arr.indexOf(p) === idx))
                  : Array.from({ length: Math.min(6, totalP) }, (_, k) => Math.max(1, totalP - Math.min(6, totalP) + 1 + k));
                statusEl.textContent = `Reading official Answer Key for ${pdfName}...`;
                try {
                  const matched = await runAiSolutionExtraction(keySlot, targetPages, apiKey, state._lastHealthyGeminiModel || model, (sMsg) => {
                    statusEl.textContent = `${pdfName}: ${sMsg}`;
                  });
                  totalFixed += matched;
                } catch (e) {
                  window.logAiDebug?.('manual_repair_sol_err', `Answer key read failed on ${pdfName}`, e?.message || String(e));
                }
              }
            }
            progBar.style.width = '55%';

            // Directly read attached solution images OR solve concise answer keys for all remaining unanswered objective questions!
            const stillMissing = state.staged.filter((it) => it.type !== 'Subjective' && !String(it.correctAnswer || '').trim() && (it.solutionImageDataUrl || it.answerKeyImageDataUrl || it.imageDataUrl || it.text));
            if (stillMissing.length > 0 && typeof window.solveMissingAnswerKeysOnlyWithAi === 'function') {
              statusEl.textContent = `Solving concise answer keys for ${stillMissing.length} remaining Q(s)...`;
              const solvedKeys = await window.solveMissingAnswerKeysOnlyWithAi(stillMissing, apiKey, model, (sMsg) => {
                statusEl.textContent = sMsg;
              });
              totalFixed += solvedKeys;
            }
          }

          // 2b. Solve unanswered Subjective/proof questions with concise AI proofs when fixing keys
          if (fixKeys && !genSteps && subjMissing.length > 0) {
            progBar.style.width = '72%';
            statusEl.textContent = `Writing concise AI proof/solution for ${subjMissing.length} Subjective Q(s)...`;
            const solvedSubj = await generateAiWorkedSolutionsForStaged(apiKey, state._lastHealthyGeminiModel || model, {
              onlyMissing: true,
              targetItems: subjMissing,
              onProgress: (idx, total, item) => { statusEl.textContent = `Solving Subjective Q${item.qNum} (${idx}/${total})...`; }
            });
            totalFixed += solvedSubj;
          }

          // 3. Optional worked solutions
          if (genSteps) {
            progBar.style.width = '85%';
            const solved = await generateAiWorkedSolutionsForStaged(apiKey, state._lastHealthyGeminiModel || model, {
              onlyMissing: true,
              onProgress: (idx, total, item) => { statusEl.textContent = `Worked solution Q${item.qNum} (${idx}/${total})...`; }
            });
            totalFixed += solved;
          }

          progBar.style.width = '100%';
          renderStagedQueue();
          window.persistErrorArchiveToIdb?.();
          document.getElementById('ai-extract-modal')?.classList.add('hidden');
          progWrap.classList.add('hidden');
          showToast(totalFixed > 0 ? `AI Repair fixed ${totalFixed} item(s)!` : 'AI Repair checked all items — no additional changes needed.', totalFixed > 0 ? 'success' : 'info');
        } catch (err) {
          window.logAiDebug?.('manual_repair_fatal', err?.message || 'Manual AI Repair failed', err?.stack || '');
          errEl.textContent = `AI Repair failed: ${err.message}`;
          errEl.classList.remove('hidden');
        } finally {
          state._aiExtractRunning = false;
          if (runBtn) runBtn.disabled = false;
        }
      };

      window.auditAndOfferAiRepair = async function auditAndOfferAiRepair() {
        const audit = window.auditStagedIssues();
        if (audit.totalIssues === 0) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          showToast(
            `You are offline — skipped AI Auto-Fix for ${audit.totalIssues} leftover issue(s). All offline-extracted questions are ready; reconnect anytime to run AI Repair.`,
            'info'
          );
          return;
        }

        const runSingleRepairWithLiveStatus = async () => {
          const btn = document.getElementById('one-click-offline-btn');
          const fillEl = document.getElementById('one-click-progress-fill');
          const labelEl = document.getElementById('one-click-label');
          const prevLabelHtml = labelEl ? labelEl.innerHTML : (btn ? btn.innerHTML : '');
          if (btn) btn.disabled = true;
          if (fillEl) fillEl.style.width = '35%';
          const onSingleStatus = (msg) => {
            if (labelEl) {
              const shortMsg = String(msg || 'AI Repair...').slice(0, 48);
              labelEl.innerHTML = `<span class="w-3 h-3 rounded-full border-2 border-white/40 border-t-white animate-spin inline-block shrink-0"></span><span>${shortMsg}</span>`;
            }
            if (fillEl) {
              if (/Step 1\/3/i.test(msg)) fillEl.style.width = '30%';
              else if (/Step 2\/3/i.test(msg)) fillEl.style.width = '58%';
              else if (/Step 3\/3|Solving missing key/i.test(msg)) fillEl.style.width = '82%';
              else if (/complete|done/i.test(msg)) fillEl.style.width = '100%';
            }
          };
          try {
            await window.runSurgicalAiRepair(audit, onSingleStatus);
            const postAudit = window.auditStagedIssues();
            showToast(
              postAudit.totalIssues === 0
                ? 'AI Auto-Fix resolved all leftover issues!'
                : `AI Auto-Fix finished (${postAudit.totalIssues} issue(s) remaining in Staged Crops).`,
              postAudit.totalIssues === 0 ? 'success' : 'info'
            );
          } finally {
            if (btn) btn.disabled = false;
            if (fillEl) fillEl.style.width = '0%';
            if (labelEl && prevLabelHtml) labelEl.innerHTML = prevLabelHtml;
          }
        };

        // If user enabled "Auto-fix leftover errors with AI" (in Settings, Batch Queue, or previous prompt) and has a saved API key, run automatically with live progress
        const apiKey = (document.getElementById('ai-api-key')?.value || state.savedGeminiApiKey || '').trim();
        if (getAutoAiRepairPref() && apiKey) {
          showToast(`Auto-fixing ${audit.totalIssues} leftover issue(s) with AI...`, 'info');
          await runSingleRepairWithLiveStatus();
          return;
        }

        const modal = document.getElementById('ai-repair-prompt-modal');
        if (!modal) return;
        document.getElementById('ai-repair-summary-text').innerHTML =
          `Auto Extract finished with <strong>${audit.totalIssues} leftover issue(s)</strong>. Send only the affected page(s) to <strong>AI Scan &amp; Repair</strong> (~<strong>${audit.estCalls}</strong> API call${audit.estCalls === 1 ? '' : 's'})?`;
        const parts = [];
        if (audit.missingKeyItems.length > 0) parts.push(`• <strong>${audit.missingKeyItems.length}</strong> question(s) missing an Answer Key`);
        if (audit.missingQCount > 0) parts.push(`• <strong>${audit.missingQCount}</strong> missing Q# gap(s) across ${audit.gapPages.length} page(s)`);
        if (audit.swallowedItems.length > 0) parts.push(`• <strong>${audit.swallowedItems.length}</strong> abnormally tall / merged crop(s)`);
        document.getElementById('ai-repair-breakdown').innerHTML = parts.join('<br>');
        const remChk = document.getElementById('ai-repair-remember-chk');
        if (remChk) remChk.checked = getAutoAiRepairPref();
        modal.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();

        const close = () => modal.classList.add('hidden');
        document.getElementById('ai-repair-close-btn').onclick = close;
        document.getElementById('ai-repair-skip-btn').onclick = () => {
          if (remChk?.checked) setAutoAiRepairPref(false);
          close();
        };
        document.getElementById('ai-repair-go-btn').onclick = async () => {
          if (remChk?.checked) setAutoAiRepairPref(true);
          close();
          await runSingleRepairWithLiveStatus();
        };
      };
    })();
