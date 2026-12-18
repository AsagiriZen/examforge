    // ==================== RAM-SAFE BATCH PDF QUEUE ENGINE ====================
    (function initBatchPdfQueueEngine() {
      const AUTO_CLEAN_KEY = 'forgeprep_batch_autosave_clean_faults';
      let queueItems = [];
      let unlinkedSolns = [];
      let batchFaults = [];
      let pendingRowSolnId = '';
      let isRunning = false;
      let stopRequested = false;
      let abortRequested = false;

      if (!(state.batchSourceFiles instanceof Map)) {
        state.batchSourceFiles = new Map();
      }

      const modal = document.getElementById('batch-queue-modal');
      const listEl = document.getElementById('bq-file-list');
      const cntEl = document.getElementById('bq-count-label');
      const startBtn = document.getElementById('bq-start-btn');
      const stopBtn = document.getElementById('bq-stop-btn');
      const abortBtn = document.getElementById('bq-abort-btn');
      const floatingPill = document.getElementById('bq-floating-pill');
      const floatingText = document.getElementById('bq-floating-text');
      const floatingOpenBtn = document.getElementById('bq-floating-open-btn');
      const floatingAbortBtn = document.getElementById('bq-floating-abort-btn');
      function syncFloatingPill(titleText = '') {
        if (!floatingPill) return;
        const isModalHidden = Boolean(modal && modal.classList.contains('hidden'));
        floatingPill.classList.toggle('hidden', !(isRunning && isModalHidden));
        if (titleText && floatingText) floatingText.textContent = titleText;
      }
      const clearBtn = document.getElementById('bq-clear-btn');
      const reviewFaultsBtn = document.getElementById('bq-review-faults-btn');
      const autoCleanToggle = document.getElementById('bq-autosave-clean-toggle');
      const rowSolnInput = document.getElementById('bq-row-soln-input');
      const destSel = document.getElementById('bq-dest-select');
      const catWrap = document.getElementById('bq-test-cat-wrap');
      const batchFolderWrap = document.getElementById('bq-batch-folder-wrap');
      const batchFolderInput = document.getElementById('bq-batch-folder-name');
      const catOverride = document.getElementById('bq-test-cat-override');
      const chapModeSel = document.getElementById('bq-chapter-mode-select');
      const chapModeHint = document.getElementById('bq-chapter-mode-hint');
      const autoWarnBox = document.getElementById('bq-auto-warning');
      const CHAP_MODE_KEY = 'forgeprep_bq_chap_mode';

      function getBatchChapterMode() {
        return chapModeSel?.value || 'manual';
      }
      function updateChapterModeUI() {
        const m = getBatchChapterMode();
        if (autoWarnBox) autoWarnBox.classList.toggle('hidden', m !== 'auto');
        if (chapModeHint) {
          if (m === 'manual') chapModeHint.textContent = 'Pick the exact Subject & Chapter for each PDF below before starting.';
          else if (m === 'per_pdf') chapModeHint.textContent = 'Each PDF will be saved as its own new Chapter (named after the PDF). Later, drag any chapter card onto the center of a real chapter in Practice Bank to merge it.';
          else chapModeHint.textContent = 'Auto-detects Subject & Chapter from each PDF filename/header.';
        }
      }
      if (chapModeSel) {
        const savedMode = localStorage.getItem(CHAP_MODE_KEY);
        if (savedMode && ['manual', 'per_pdf', 'auto'].includes(savedMode)) chapModeSel.value = savedMode;
        updateChapterModeUI();
        chapModeSel.addEventListener('change', () => {
          localStorage.setItem(CHAP_MODE_KEY, chapModeSel.value);
          updateChapterModeUI();
          renderQueueList();
        });
      }

      function getChaptersFlatForSubject(subj) {
        const extra = Array.from(new Set(state.questions.filter((q) => (q.subject || 'Physics') === subj && q.topic).map((q) => q.topic)));
        const secs = getSubjectChapterSections(subj || 'Physics', extra);
        const out = [];
        for (const s of secs) {
          for (const ch of (s.chapters || [])) {
            if (ch && !out.includes(ch)) out.push(ch);
          }
        }
        return out;
      }

      function cleanPdfChapterTitle(fname) {
        return String(fname || 'Untitled PDF')
          .replace(/\.pdf$/i, '')
          .replace(/[_]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim() || 'Untitled Chapter';
      }

      async function detectIfPdfIsImageOnly(pdfDoc) {
        if (!pdfDoc || !pdfDoc.numPages) return false;
        const totalPages = pdfDoc.numPages;
        const samplePages = [];
        const startP = totalPages > 2 ? 2 : 1;
        const step = Math.max(1, Math.floor((totalPages - startP + 1) / 6));
        for (let p = startP; p <= totalPages && samplePages.length < 6; p += step) samplePages.push(p);
        if (!samplePages.includes(totalPages) && samplePages.length < 6) samplePages.push(totalPages);
        let lowTextPages = 0;
        let totalMeaningfulChars = 0;
        for (const pNum of samplePages) {
          try {
            const page = await pdfDoc.getPage(pNum);
            const tc = await page.getTextContent();
            const raw = stripWatermarkNoiseText((tc.items || []).map((it) => it.str || '').join(' '));
            const cleaned = raw
              .replace(/\b(?:ALLEN|JEE[-\s]*(?:MAIN|ADV(?:ANCED)?|PHYSICS|CHEMISTRY|MATHS?)|PAGE\s*\d+|www\.[a-z0-9.\-]+)\b/gi, ' ')
              .replace(/[^A-Za-z0-9]/g, '');
            totalMeaningfulChars += cleaned.length;
            if (cleaned.length < 25) lowTextPages++;
          } catch {
            lowTextPages++;
          }
        }
        return (lowTextPages / Math.max(1, samplePages.length)) >= 0.75 && totalMeaningfulChars < 180;
      }

      async function detectIfPdfNeedsLocalOcr(pdfDoc) {
        if (!pdfDoc || !pdfDoc.numPages) return false;
        const totalPages = pdfDoc.numPages;
        for (let pNum = 1; pNum <= totalPages; pNum++) {
          try {
            const page = await pdfDoc.getPage(pNum);
            const tc = await page.getTextContent();
            const raw = (tc.items || []).map((it) => it.str || '').join(' ');
            const cleaned = raw
              .replace(/node\d+\\[^\s]*/gi, ' ')
              .replace(/\b(?:ALLEN|JEE[-\s]*(?:MAIN|ADV(?:ANCED)?|PHYSICS|CHEMISTRY|MATHS?)|PAGE\s*\d+|www\.[a-z0-9.\-]+)\b/gi, ' ')
              .replace(/[^A-Za-z0-9]/g, '');
            if (cleaned.length < 25) return true;
          } catch {
            return true;
          }
          if (pNum % 16 === 0) await bgYield();
        }
        return false;
      }
      const progBox = document.getElementById('bq-overall-progress');
      const progTitle = document.getElementById('bq-progress-title');
      const progPct = document.getElementById('bq-progress-pct');
      const progBar = document.getElementById('bq-progress-bar');
      const progDet = document.getElementById('bq-progress-detail');

      if (autoCleanToggle) {
        autoCleanToggle.checked = localStorage.getItem(AUTO_CLEAN_KEY) === 'true';
        autoCleanToggle.addEventListener('change', () => {
          localStorage.setItem(AUTO_CLEAN_KEY, autoCleanToggle.checked ? 'true' : 'false');
        });
      }

      const SOL_TOKEN_RE = /(?:^|[\s_\-\.\(\[\+])(?:soln?s?|solutions?|ans(?:wer)?[\s_\-]*keys?|anskey|answerkey|ans|keys?|hints?[\s_\-]*(?:&|and)?[\s_\-]*soln?s?|hint[\s_\-]*sheets?|hintsheet|hints?|detailed[\s_\-]*soln?s?|worked[\s_\-]*soln?s?|ak)(?=$|[\s_\-\.\)\]\+])/gi;
      const SYL_TOKEN_RE = /(?:^|[\s_\-\.\(\[\+])(?:syllabus|syllabi|syl|portion|portions|schedule|blueprint|test[\s_\-]*topics)(?=$|[\s_\-\.\)\]\+])/gi;
      let globalSyllabusFile = null; // { file, name, mimeType }
      let unlinkedSyllabi = []; // [{ id, file, name, mimeType }]

      function isLikelySyllabusPdfName(name) {
        const raw = String(name || '').replace(/\.(?:pdf|png|jpe?g|webp)$/i, '').trim();
        if (!raw) return false;
        return /(?:^|[\s_\-\.\(\[\+])(?:syllabus|syllabi|syl|portion|portions|schedule|blueprint|test[\s_\-]*topics)(?=$|[\s_\-\.\)\]\+])/i.test(raw);
      }

      function renderGlobalSyllabusUi() {
        const pill = document.getElementById('bq-global-syl-pill');
        const clr = document.getElementById('bq-global-syl-clear');
        const hint = document.getElementById('bq-global-syl-hint');
        if (!pill || !clr) return;
        if (globalSyllabusFile) {
          pill.classList.remove('hidden');
          clr.classList.remove('hidden');
          if (hint) hint.textContent = 'Applied automatically to every test without a custom per-test syllabus.';
          pill.innerHTML = `<span class="truncate">📘 Global Syllabus: ${escapeHtml(globalSyllabusFile.name)}</span><span class="text-[10px] text-blue-600 shrink-0">${((globalSyllabusFile.file?.size || 0) / (1024 * 1024)).toFixed(2)} MB</span>`;
        } else {
          pill.classList.add('hidden');
          clr.classList.add('hidden');
          if (hint) hint.textContent = 'Drop or upload 1 shared syllabus PDF/image for all tests, or attach per-test syllabi below (auto-paired by name).';
          pill.innerHTML = '';
        }
      }

      function setGlobalSyllabusFile(file) {
        if (!file) return;
        globalSyllabusFile = { file, name: file.name || 'Syllabus.pdf', mimeType: file.type || (/\.pdf$/i.test(file.name || '') ? 'application/pdf' : 'image/png') };
        renderGlobalSyllabusUi();
        renderQueueList();
      }

      function attachSyllabusToQueueItem(qItem, file, name) {
        qItem.sylFile = file;
        qItem.sylName = name || file?.name || 'Syllabus.pdf';
        qItem.sylMimeType = file?.type || (/\.pdf$/i.test(qItem.sylName) ? 'application/pdf' : 'image/png');
      }

      function tryAutoPairSyllabi() {
        const candidates = [];
        for (const sEntry of unlinkedSyllabi) {
          for (const qItem of queueItems) {
            if (qItem.status !== 'pending' || qItem.sylFile) continue;
            const sc = scorePairMatch(qItem.name, sEntry.name.replace(SYL_TOKEN_RE, ' '));
            if (sc >= 35) candidates.push({ sEntry, qItem, sc });
          }
        }
        candidates.sort((a, b) => b.sc - a.sc);
        const used = new Set();
        const usedQ = new Set();
        for (const c of candidates) {
          if (used.has(c.sEntry.id) || usedQ.has(c.qItem.id)) continue;
          attachSyllabusToQueueItem(c.qItem, c.sEntry.file, c.sEntry.name);
          used.add(c.sEntry.id);
          usedQ.add(c.qItem.id);
        }
        unlinkedSyllabi = unlinkedSyllabi.filter((s) => !used.has(s.id));
        // If 1 generic syllabus PDF remains (e.g. "Syllabus.pdf") and no global syllabus is set, auto-assign it as the Global Singular Syllabus!
        if (unlinkedSyllabi.length === 1 && !globalSyllabusFile) {
          const single = unlinkedSyllabi.shift();
          globalSyllabusFile = { file: single.file, name: single.name, mimeType: single.mimeType };
          renderGlobalSyllabusUi();
        }
      }

      document.getElementById('bq-global-syl-input')?.addEventListener('change', (e) => {
        const f = e.target.files?.[0];
        if (f) setGlobalSyllabusFile(f);
        e.target.value = '';
      });
      document.getElementById('bq-global-syl-clear')?.addEventListener('click', () => {
        globalSyllabusFile = null;
        renderGlobalSyllabusUi();
        renderQueueList();
      });
      const globalSylBox = document.getElementById('bq-global-syl-box');
      if (globalSylBox) {
        globalSylBox.addEventListener('dragover', (e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          e.preventDefault();
          e.stopPropagation();
          globalSylBox.classList.add('ring-2', 'ring-blue-500', 'bg-blue-100/70');
        });
        globalSylBox.addEventListener('dragleave', (e) => {
          if (!globalSylBox.contains(e.relatedTarget)) globalSylBox.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-100/70');
        });
        globalSylBox.addEventListener('drop', (e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          e.preventDefault();
          e.stopPropagation();
          globalSylBox.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-100/70');
          const f = e.dataTransfer?.files?.[0];
          if (f && (f.type === 'application/pdf' || /\.(?:pdf|png|jpe?g|webp)$/i.test(f.name || ''))) {
            setGlobalSyllabusFile(f);
            showToast(`Set "${f.name}" as Global Syllabus for all tests!`, 'success');
          }
        });
      }

      function normalizeStemForPairing(name) {
        return String(name || '')
          .replace(/\.pdf$/i, '')
          .replace(/^\s*\d{1,2}\s*\.\s*/i, ' ')
          .replace(/(?:^|[\s_\-\.])(?:O\s*[-_]?\s*[1-4]?|S\s*[-_]?\s*[1-2]?|JM|JA|JEE\s*[-_]?\s*(?:MAIN|ADV(?:ANCED)?))\s*[-_\s]+(?:N|E|L|P|C|M)?\s*[-_\s]*(?:Ph|Phy|Physics|Ch|Chem|Chemistry|Ma|Math|Maths)?(?=[\s_\-\.])/gi, ' ')
          .replace(SOL_TOKEN_RE, ' ')
          .replace(/\b(?:question[\s_\-]*paper|questions?|q[\s_\-]*paper|qp|paper|cleaned|clean|final|new|copy)\b/gi, ' ')
          .replace(/[_\-\.\(\)\[\]\+\#]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
      }

      function isLikelySolutionsPdfName(name, allFileNames = []) {
        const raw = String(name || '').replace(/\.pdf$/i, '').trim();
        if (!raw) return false;
        if (/(?:^|[\s_\-\.\(\[\+])(?:soln?s?|ans(?:wer)?[\s_\-]*keys?|anskey|answerkey|ans|keys?|hints?[\s_\-]*(?:&|and)?[\s_\-]*soln?s?|hint[\s_\-]*sheets?|hintsheet|hints?|detailed[\s_\-]*soln?s?|worked[\s_\-]*soln?s?|ak)(?=$|[\s_\-\.\)\]\+])/i.test(raw)) {
          return true;
        }
        if (/(?:^|[\s_\-\.\(\[\+])solutions?(?=$|[\s_\-\.\)\]\+])/i.test(raw)) {
          const stem = normalizeStemForPairing(raw);
          if (!stem) return false;
          if (allFileNames.some((other) => other !== (name || '') && normalizeStemForPairing(other) === stem && !/(?:^|[\s_\-\.\(\[\+])solutions?(?=$|[\s_\-\.\)\]\+])/i.test(String(other).replace(/\.pdf$/i, '')))) {
            return true;
          }
          if (/(?:[\s_\-\.\(])solutions?\)?$/i.test(raw)) return true;
        }
        return false;
      }

      function scorePairMatch(qName, solName) {
        const qStem = normalizeStemForPairing(qName);
        const sStem = normalizeStemForPairing(solName);
        if (!qStem || !sStem) return 0;
        if (qStem === sStem) return 120;
        const qCompact = qStem.replace(/\s+/g, '');
        const sCompact = sStem.replace(/\s+/g, '');
        if (qCompact === sCompact) return 115;

        const qTokens = new Set(qStem.split(' ').filter((t) => t.length >= 2 || /^\d+$/.test(t)));
        const sTokens = new Set(sStem.split(' ').filter((t) => t.length >= 2 || /^\d+$/.test(t)));
        const qNums = Array.from(qTokens).filter((t) => /^\d+$/.test(t)).map((n) => String(parseInt(n, 10)));
        const sNums = Array.from(sTokens).filter((t) => /^\d+$/.test(t)).map((n) => String(parseInt(n, 10)));
        const qNumSet = new Set(qNums);
        const sNumSet = new Set(sNums);
        let numShared = 0;
        for (const n of sNumSet) { if (qNumSet.has(n)) numShared++; }
        if (qNumSet.size > 0 && sNumSet.size > 0 && numShared === 0) return 0;

        let shared = 0;
        for (const t of sTokens) {
          if (qTokens.has(t)) shared++;
        }
        if (shared === 0) {
          if (qCompact.length >= 3 && sCompact.length >= 3 && (qCompact.includes(sCompact) || sCompact.includes(qCompact))) {
            return 60 + numShared * 20;
          }
          return 0;
        }
        const coverage = shared / Math.max(1, Math.min(qTokens.size, sTokens.size));
        return Math.round(coverage * 60) + shared * 12 + numShared * 25;
      }

      function attachSolnToQueueItem(qItem, file, name) {
        if (!Array.isArray(qItem.solnFiles)) qItem.solnFiles = [];
        const cleanName = name || file?.name || 'solutions.pdf';
        if (!qItem.solnFiles.some((sf) => sf.name === cleanName)) {
          qItem.solnFiles.push({ file, name: cleanName });
        }
        qItem.solnFile = qItem.solnFiles[0]?.file || null;
        qItem.solnName = qItem.solnFiles.map((sf) => sf.name).join(' + ');
      }

      function tryAutoPairSolutions() {
        const candidates = [];
        for (const sEntry of unlinkedSolns) {
          for (const qItem of queueItems) {
            if (qItem.status !== 'pending') continue;
            const sc = scorePairMatch(qItem.name, sEntry.name);
            if (sc >= 35) candidates.push({ sEntry, qItem, sc });
          }
        }
        candidates.sort((a, b) => b.sc - a.sc);
        const usedSolns = new Set();
        for (const c of candidates) {
          if (usedSolns.has(c.sEntry.id)) continue;
          attachSolnToQueueItem(c.qItem, c.sEntry.file, c.sEntry.name);
          usedSolns.add(c.sEntry.id);
        }
        unlinkedSolns = unlinkedSolns.filter((s) => !usedSolns.has(s.id));

        const pendingQs = queueItems.filter((q) => q.status === 'pending');
        if (pendingQs.length === 1 && unlinkedSolns.length >= 1) {
          for (const us of unlinkedSolns) attachSolnToQueueItem(pendingQs[0], us.file, us.name);
          unlinkedSolns = [];
        }
      }

      function getStagedQuestionFaults(item) {
        const faults = [];
        if (!item) return ['Invalid item'];
        if (!hasStagedAnswer(item)) faults.push('Missing Answer Key');
        if (!item.imageDataUrl && !(item.text && item.text.trim())) faults.push('Empty Crop');
        if (item.cropWarning && String(item.cropWarning).trim()) faults.push(String(item.cropWarning).trim());
        return faults;
      }

      const _queueEtaTracker = createEtaTracker({ alpha: 0.28, minUnits: 3, minElapsedMs: 4000 });
      let _queueEtaActive = false;
      function setQueueProgress(visible, title = '', pct = 0, detail = '', opts = null) {
        if (!progBox) return;
        progBox.classList.toggle('hidden', !visible);
        if (!visible) { _queueEtaActive = false; _queueEtaTracker.reset(); return; }
        const clamped = Math.max(0, Math.min(100, Math.round(pct)));
        if (!_queueEtaActive || pct <= 0.5) {
          _queueEtaActive = true;
          _queueEtaTracker.reset();
        }
        let etaStr = '';
        if (pct > 0.5 && pct < 99.5) {
          if (opts && opts.excludeFromEta) {
            etaStr = progPct?.dataset?.lastEta || '';
          } else {
            etaStr = _queueEtaTracker.update(pct, 100);
          }
        }
        if (progPct) progPct.dataset.lastEta = etaStr || '';
        if (progTitle) progTitle.textContent = title;
        if (progPct) progPct.textContent = etaStr ? `${clamped}% • ${etaStr}` : `${clamped}%`;
        if (etaStr && _bgActiveJobs > 0) setBgProgressTitle(`${clamped}% (${etaStr})`);
        if (progBar) progBar.style.width = `${clamped}%`;
        if (progDet) progDet.textContent = detail;
      }

      function updateFaultReviewButton() {
        if (!reviewFaultsBtn) return;
        reviewFaultsBtn.classList.toggle('hidden', batchFaults.length === 0 || isRunning);
        reviewFaultsBtn.textContent = `Load Faults into Staged (${batchFaults.length})`;
      }

      function loadBatchFaultsIntoStagedPanel() {
        if (batchFaults.length === 0) return;
        state.staged = batchFaults.map((f, idx) => ({
          qNum: idx + 1,
          origQNum: f.origQNum || f.qNum,
          subject: f.subject || f.subjVal || 'Physics',
          topic: f.topic || f.chapVal || '',
          module: f.module || f.modVal || '',
          exercise: '',
          type: f.type || 'MCQ',
          text: f.text || '',
          imageDataUrl: f.imageDataUrl || '',
          correctAnswer: f.correctAnswer || '',
          solution: f.solution || '',
          solutionImageDataUrl: f.solutionImageDataUrl || '',
          paragraphTitle: f.paragraphTitle || '',
          paragraphImageDataUrl: f.paragraphImageDataUrl || '',
          paragraphText: f.paragraphText || '',
          section: f.section || '',
          testGroup: f.testGroup || '',
          pageNum: f.pageNum || 1,
          solutionPageNum: f.solutionPageNum || 0,
          hasMcqOptions: !!f.hasMcqOptions,
          overlays: f.overlays || [],
          cropRect: f.cropRect || null,
          sourcePdfName: f.sourcePdfName || '',
          sourceSolnPdfName: f.sourceSolnPdfName || '',
          faultReasons: f.faultReasons || [],
          isBatchFault: true,
          batchDestMode: f.destMode || 'bank',
          batchTargetTestId: f.targetTestId || '',
          batchTargetFolderId: f.targetFolderId || ''
        }));
        state.stagedFilterPdf = '';
        state.stagedFilterTestGroup = '';
        state.stagedFilterMissingOnly = false;
        if (modal) modal.classList.add('hidden');
        setRightTab('staged');
        renderStagedQueue();
        if (window.lucide) lucide.createIcons();
        const uniquePdfs = Array.from(new Set(state.staged.map((s) => s.sourcePdfName).filter(Boolean)));
        const firstAvailablePdf = uniquePdfs.find((pn) => state.batchSourceFiles?.has(pn));
        if (firstAvailablePdf && typeof window._efLoadBatchPdfIntoViewer === 'function') {
          window._efLoadBatchPdfIntoViewer(firstAvailablePdf);
        }
        showToast(`Loaded ${state.staged.length} faulty Q(s) from ${uniquePdfs.length} PDF(s) into Staged Crops — click any PDF pill or hold any question to inspect its PDF!`, 'info');
      }

      window._efLoadBatchPdfIntoViewer = async (pdfName) => {
        const entry = state.batchSourceFiles.get(pdfName);
        if (!entry || !entry.qFile) {
          showToast(`Source file for "${pdfName}" is no longer available in this session.`, 'info');
          return;
        }
        const savedStaged = [...state.staged];
        const savedFilterPdf = state.stagedFilterPdf;
        try {
          const u8 = new Uint8Array(await entry.qFile.arrayBuffer());
          await loadPdfBytesIntoSlot(u8, pdfName, 'questions');
          if (entry.solnFile) {
            const sU8 = new Uint8Array(await entry.solnFile.arrayBuffer());
            await loadPdfBytesIntoSlot(sU8, entry.solnName || entry.solnFile.name, 'solutions');
          }
          state.staged = savedStaged;
          state.stagedFilterPdf = savedFilterPdf;
          renderStagedQueue();
          rebuildInfinitePdfStream();
          showToast(`Loaded "${pdfName}"${entry.solnFile ? ' + Solutions PDF' : ''} into viewer!`);
        } catch (err) {
          state.staged = savedStaged;
          renderStagedQueue();
          showToast(`Could not load "${pdfName}": ${err?.message || err}`, 'error');
        }
      };

      function renderQueueList() {
        if (!listEl || !cntEl) return;
        cntEl.textContent = `${queueItems.length} Q PDF${queueItems.length === 1 ? '' : 's'}${unlinkedSolns.length ? ` • ${unlinkedSolns.length} Unlinked Soln` : ''}`;
        if (startBtn) startBtn.disabled = isRunning || queueItems.filter((x) => x.status === 'pending').length === 0;
        if (clearBtn) clearBtn.disabled = isRunning;
        if (stopBtn) stopBtn.classList.toggle('hidden', !isRunning);
        if (abortBtn) {
          abortBtn.classList.toggle('hidden', !isRunning);
          if (!isRunning) abortBtn.disabled = false;
        }
        syncFloatingPill();
        updateFaultReviewButton();
        if (queueItems.length === 0 && unlinkedSolns.length === 0) {
          listEl.innerHTML = '<div class="rounded-xl border border-dashed border-slate-200 p-5 text-center text-[11px] text-slate-400">Drop Question &amp; Solution PDFs together (e.g. <strong>NLM.pdf</strong> + <strong>NLM Soln.pdf</strong> / <strong>NLM Key.pdf</strong>) — they auto-pair by name and process 1 at a time without overflowing RAM.</div>';
          return;
        }
        const chapMode = getBatchChapterMode();
        const badgeFor = (st) => {
          if (st === 'running') return 'bg-violet-100 text-violet-700';
          if (st === 'done') return 'bg-emerald-100 text-emerald-700';
          if (st === 'partial') return 'bg-amber-100 text-amber-700';
          if (st === 'skipped') return 'bg-orange-100 text-orange-800';
          if (st === 'error') return 'bg-rose-100 text-rose-700';
          return 'bg-slate-100 text-slate-600';
        };
        const qHtml = queueItems.map((it) => {
          const bMeta = window.detectChemConsolidateMeta?.(it.name, '') || window.detectEdunitiMeta?.(it.name, '') || null;
          const isMultiChapBook = Boolean(bMeta && !bMeta.chapter);
          const itemSubj = it.manualSubject || bMeta?.subject || 'Physics';
          const chapOptions = getChaptersFlatForSubject(itemSubj);
          const rawCurChap = it.manualChapter || '';
          const looksLikeRawBookFilename = Boolean(bMeta && rawCurChap && !chapOptions.includes(rawCurChap) && /challenge\s*\d+|top\s*\d+|all\s*pyqs|rank\s*booster|consolidat/i.test(rawCurChap));
          const curChap = (isMultiChapBook && (!rawCurChap || looksLikeRawBookFilename)) ? '__auto_chapters__' : (bMeta?.chapter && !rawCurChap ? bMeta.chapter : rawCurChap);
          const isCustomChap = curChap && curChap !== '__auto_chapters__' && !chapOptions.includes(curChap);
          const sizeMb = (it.sizeBytes / (1024 * 1024));
          const largeHint = (it.status === 'pending' && sizeMb >= 25) ? ' • Large PDF (auto-skips if image-only)' : '';
          const bookBadgeHtml = bMeta ? `
            <div class="flex flex-wrap items-center gap-1 pt-0.5">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">${escapeHtml(bMeta.bookIcon || '📘')} Book: ${escapeHtml(bMeta.bookName)}${(bMeta.collection || bMeta.defaultBlock) ? ' • ' + escapeHtml(bMeta.collection || bMeta.defaultBlock) : ''}</span>
              ${isMultiChapBook ? '<span class="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">Auto-Split Chapters</span>' : ''}
            </div>` : '';
          const pickerHtml = (!isRunning && it.status === 'pending' && (chapMode === 'manual' || chapMode === 'per_pdf')) ? `
            <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
              <select data-bq-subj="${escapeHtml(it.id)}" class="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-700">
                ${['Physics', 'Chemistry', 'Mathematics'].map((s) => `<option value="${s}" ${itemSubj === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
              ${chapMode === 'manual' ? `
                <select data-bq-chap="${escapeHtml(it.id)}" class="flex-1 min-w-[140px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-[10px] font-semibold text-slate-700">
                  <option value="">— Select Chapter —</option>
                  ${isMultiChapBook ? `<option value="__auto_chapters__" ${curChap === '__auto_chapters__' ? 'selected' : ''}>✨ Auto-Split Chapters (Multi-Chapter Book)</option>` : ''}
                  ${isCustomChap ? `<option value="${escapeHtml(curChap)}" selected>${escapeHtml(curChap)} (Custom)</option>` : ''}
                  ${chapOptions.map((ch) => `<option value="${escapeHtml(ch)}" ${curChap === ch ? 'selected' : ''}>${escapeHtml(ch)}</option>`).join('')}
                  <option value="__new_from_pdf__">+ New Chapter: "${escapeHtml(cleanPdfChapterTitle(it.name))}"</option>
                </select>
              ` : `
                <span class="flex-1 min-w-[140px] truncate px-2 py-1 rounded-lg bg-violet-50 border border-violet-200 text-[10px] font-semibold text-violet-800" title="Will be created as its own chapter">${isMultiChapBook ? '✨ Auto-Split Chapters (Multi-Chapter Book)' : 'New Chapter: ' + escapeHtml(cleanPdfChapterTitle(it.name))}</span>
              `}
            </div>` : '';
          return `
          <div class="rounded-xl border border-slate-200 bg-white px-3 py-2 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="font-semibold text-slate-800 truncate">${escapeHtml(it.name)}</p>
                <p class="text-[10px] text-slate-500 truncate">${sizeMb.toFixed(2)} MB${largeHint}${it.note ? ' • ' + escapeHtml(it.note) : ''}</p>
                ${bookBadgeHtml}
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${!isRunning && it.status === 'pending' ? `<button type="button" data-bq-add-soln="${escapeHtml(it.id)}" class="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-violet-100 text-slate-700 hover:text-violet-700 text-[10px] font-semibold transition" title="Attach one or more Solutions/Key PDFs to this Question PDF">+ Soln</button><button type="button" data-bq-add-syl="${escapeHtml(it.id)}" class="px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-semibold transition" title="Attach a Syllabus PDF or Image for this specific test">+ Syl</button>` : ''}
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeFor(it.status)}">${escapeHtml(it.statusLabel || it.status)}</span>
                ${!isRunning && it.status === 'pending' ? `<button type="button" data-bq-rm="${escapeHtml(it.id)}" class="p-1 text-slate-400 hover:text-rose-600" title="Remove">✕</button>` : ''}
              </div>
            </div>
            ${pickerHtml}
            ${(Array.isArray(it.solnFiles) && it.solnFiles.length > 0 ? it.solnFiles : (it.solnFile ? [{ file: it.solnFile, name: it.solnName || it.solnFile.name }] : [])).map((sf, sfIdx) => `
              <div class="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[10px] text-emerald-800">
                <span class="truncate font-semibold">📎 Soln ${sfIdx + 1}: ${escapeHtml(sf.name)}</span>
                ${!isRunning && it.status === 'pending' ? `<button type="button" data-bq-detach-soln="${escapeHtml(it.id)}" data-bq-detach-idx="${sfIdx}" class="text-emerald-700 hover:text-rose-600 font-bold shrink-0" title="Detach Solutions PDF">✕</button>` : ''}
              </div>`).join('')}
            ${it.sylFile ? `
              <div class="flex items-center justify-between gap-2 rounded-lg bg-blue-50 border border-blue-200 px-2 py-1 text-[10px] text-blue-800">
                <span class="truncate font-semibold">📘 Syllabus: ${escapeHtml(it.sylName || it.sylFile.name)}</span>
                ${!isRunning && it.status === 'pending' ? `<button type="button" data-bq-detach-syl="${escapeHtml(it.id)}" class="text-blue-700 hover:text-rose-600 font-bold shrink-0" title="Detach Syllabus">✕</button>` : ''}
              </div>` : (globalSyllabusFile ? `
              <div class="flex items-center justify-between gap-2 rounded-lg bg-blue-50/50 border border-dashed border-blue-200 px-2 py-0.5 text-[10px] text-blue-700/80">
                <span class="truncate">📘 Syllabus (Global): ${escapeHtml(globalSyllabusFile.name)}</span>
              </div>` : '')}
          </div>`;
        }).join('');

        const pendingQs = queueItems.filter((q) => q.status === 'pending');
        const unlinkedHtml = unlinkedSolns.map((s) => `
          <div class="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="font-semibold text-amber-900 truncate">${escapeHtml(s.name)}</p>
                <p class="text-[10px] text-amber-700">Detected as Solutions/Key PDF — pick which Question PDF it belongs to:</p>
              </div>
              <button type="button" data-bq-rm-soln="${escapeHtml(s.id)}" class="p-1 text-amber-600 hover:text-rose-600 shrink-0" title="Remove">✕</button>
            </div>
            <div class="flex items-center gap-1.5">
              <select data-bq-link-soln="${escapeHtml(s.id)}" class="flex-1 px-2 py-1 rounded-lg border border-amber-300 bg-white text-[10px] font-semibold text-slate-700">
                <option value="">Select Question PDF...</option>
                ${pendingQs.map((q) => `<option value="${escapeHtml(q.id)}">${escapeHtml(q.name)}</option>`).join('')}
              </select>
              <button type="button" data-bq-make-q="${escapeHtml(s.id)}" class="px-2 py-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-[10px] font-semibold text-amber-900 shrink-0" title="Treat this file as a standalone Question PDF instead">Treat as Q PDF</button>
            </div>
          </div>`).join('');

        const unlinkedSylHtml = unlinkedSyllabi.map((sy) => `
          <div class="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="font-semibold text-blue-900 truncate">📘 ${escapeHtml(sy.name)}</p>
                <p class="text-[10px] text-blue-700">Detected as Syllabus PDF — assign to a test or apply to all:</p>
              </div>
              <button type="button" data-bq-rm-syl="${escapeHtml(sy.id)}" class="p-1 text-blue-600 hover:text-rose-600 shrink-0" title="Remove">✕</button>
            </div>
            <div class="flex items-center gap-1.5">
              <select data-bq-link-syl="${escapeHtml(sy.id)}" class="flex-1 px-2 py-1 rounded-lg border border-blue-300 bg-white text-[10px] font-semibold text-slate-700">
                <option value="">Select Test PDF...</option>
                ${pendingQs.map((q) => `<option value="${escapeHtml(q.id)}">${escapeHtml(q.name)}</option>`).join('')}
              </select>
              <button type="button" data-bq-make-global-syl="${escapeHtml(sy.id)}" class="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold shrink-0">Use for All</button>
            </div>
          </div>`).join('');

        listEl.innerHTML = qHtml + unlinkedHtml + unlinkedSylHtml;

        listEl.querySelectorAll('[data-bq-subj]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const it = queueItems.find((x) => x.id === sel.dataset.bqSubj);
            if (it) {
              it.manualSubject = sel.value;
              const validChaps = getChaptersFlatForSubject(it.manualSubject);
              if (it.manualChapter && !validChaps.includes(it.manualChapter)) it.manualChapter = '';
              renderQueueList();
            }
          });
        });
        listEl.querySelectorAll('[data-bq-chap]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const it = queueItems.find((x) => x.id === sel.dataset.bqChap);
            if (it) {
              it.manualChapter = sel.value === '__new_from_pdf__' ? cleanPdfChapterTitle(it.name) : sel.value;
              if (sel.value === '__new_from_pdf__') renderQueueList();
            }
          });
        });
        listEl.querySelectorAll('[data-bq-rm]').forEach((b) => {
          b.addEventListener('click', () => {
            queueItems = queueItems.filter((x) => x.id !== b.dataset.bqRm);
            renderQueueList();
          });
        });
        listEl.querySelectorAll('[data-bq-add-soln]').forEach((b) => {
          b.addEventListener('click', () => {
            pendingRowSolnId = b.dataset.bqAddSoln;
            rowSolnInput?.click();
          });
        });
        listEl.querySelectorAll('[data-bq-detach-soln]').forEach((b) => {
          b.addEventListener('click', () => {
            const it = queueItems.find((x) => x.id === b.dataset.bqDetachSoln);
            const idx = parseInt(b.dataset.bqDetachIdx || '0', 10);
            if (it) {
              if (Array.isArray(it.solnFiles) && it.solnFiles.length > 0) {
                it.solnFiles.splice(idx, 1);
                it.solnFile = it.solnFiles[0]?.file || null;
                it.solnName = it.solnFiles.map((sf) => sf.name).join(' + ');
              } else {
                it.solnFile = null; it.solnName = '';
              }
            }
            renderQueueList();
          });
        });
        listEl.querySelectorAll('[data-bq-rm-soln]').forEach((b) => {
          b.addEventListener('click', () => {
            unlinkedSolns = unlinkedSolns.filter((x) => x.id !== b.dataset.bqRmSoln);
            renderQueueList();
          });
        });
        listEl.querySelectorAll('[data-bq-link-soln]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const qId = sel.value;
            if (!qId) return;
            const sEntry = unlinkedSolns.find((x) => x.id === sel.dataset.bqLinkSoln);
            const qItem = queueItems.find((x) => x.id === qId);
            if (sEntry && qItem) {
              attachSolnToQueueItem(qItem, sEntry.file, sEntry.name);
              unlinkedSolns = unlinkedSolns.filter((x) => x.id !== sEntry.id);
              renderQueueList();
            }
          });
        });
        listEl.querySelectorAll('[data-bq-make-q]').forEach((b) => {
          b.addEventListener('click', () => {
            const sEntry = unlinkedSolns.find((x) => x.id === b.dataset.bqMakeQ);
            if (!sEntry) return;
            unlinkedSolns = unlinkedSolns.filter((x) => x.id !== sEntry.id);
            queueItems.push({
              id: 'bq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              file: sEntry.file,
              name: sEntry.name,
              sizeBytes: sEntry.file.size || 0,
              solnFile: null,
              solnName: '',
              status: 'pending',
              statusLabel: 'Pending',
              note: ''
            });
            tryAutoPairSolutions();
            tryAutoPairSyllabi();
            renderQueueList();
          });
        });
        listEl.querySelectorAll('[data-bq-add-syl]').forEach((b) => {
          b.addEventListener('click', () => {
            const qItem = queueItems.find((x) => x.id === b.dataset.bqAddSyl);
            if (!qItem) return;
            const inp = document.createElement('input');
            inp.type = 'file';
            inp.accept = '.pdf,application/pdf,image/*';
            inp.onchange = () => {
              const f = inp.files?.[0];
              if (f) {
                attachSyllabusToQueueItem(qItem, f, f.name);
                renderQueueList();
              }
            };
            inp.click();
          });
        });
        listEl.querySelectorAll('[data-bq-detach-syl]').forEach((b) => {
          b.addEventListener('click', () => {
            const qItem = queueItems.find((x) => x.id === b.dataset.bqDetachSyl);
            if (qItem) { qItem.sylFile = null; qItem.sylName = ''; qItem.sylMimeType = ''; renderQueueList(); }
          });
        });
        listEl.querySelectorAll('[data-bq-rm-syl]').forEach((b) => {
          b.addEventListener('click', () => {
            unlinkedSyllabi = unlinkedSyllabi.filter((x) => x.id !== b.dataset.bqRmSyl);
            renderQueueList();
          });
        });
        listEl.querySelectorAll('[data-bq-link-syl]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const sy = unlinkedSyllabi.find((x) => x.id === sel.dataset.bqLinkSyl);
            const qItem = queueItems.find((x) => x.id === sel.value);
            if (sy && qItem) {
              attachSyllabusToQueueItem(qItem, sy.file, sy.name);
              unlinkedSyllabi = unlinkedSyllabi.filter((x) => x.id !== sy.id);
              renderQueueList();
            }
          });
        });
        listEl.querySelectorAll('[data-bq-make-global-syl]').forEach((b) => {
          b.addEventListener('click', () => {
            const sy = unlinkedSyllabi.find((x) => x.id === b.dataset.bqMakeGlobalSyl);
            if (sy) {
              unlinkedSyllabi = unlinkedSyllabi.filter((x) => x.id !== sy.id);
              setGlobalSyllabusFile(sy.file);
            }
          });
        });
      }

      function enqueueFiles(files) {
        const pdfs = Array.from(files || []).filter((f) => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')));
        if (pdfs.length === 0) {
          showToast('Please select PDF files for the Batch Queue.', 'info');
          return;
        }
        const allNames = [...queueItems.map((q) => q.name), ...unlinkedSolns.map((s) => s.name), ...pdfs.map((f) => f.name || '')];
        for (const f of pdfs) {
          const fname = f.name || 'document.pdf';
          if (isLikelySyllabusPdfName(fname)) {
            unlinkedSyllabi.push({
              id: 'bqsy_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              file: f,
              name: fname,
              mimeType: f.type || 'application/pdf'
            });
          } else if (isLikelySolutionsPdfName(fname, allNames)) {
            unlinkedSolns.push({
              id: 'bqs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              file: f,
              name: fname
            });
          } else {
            const guessMeta = detectPdfMetadata(`${window._efLastDroppedFolderName || ''} ${fname}`.trim(), '');
            queueItems.push({
              id: 'bq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              file: f,
              name: fname,
              sizeBytes: f.size || 0,
              solnFile: null,
              solnName: '',
              sylFile: null,
              sylName: '',
              sylMimeType: '',
              manualSubject: guessMeta.subject || 'Physics',
              manualChapter: guessMeta.chapter || '',
              status: 'pending',
              statusLabel: 'Pending',
              note: ''
            });
          }
        }
        tryAutoPairSolutions();
        tryAutoPairSyllabi();
        renderGlobalSyllabusUi();
        if (modal) modal.classList.remove('hidden');
        renderQueueList();
        if (window.lucide) lucide.createIcons();
      }
      window._efEnqueueBatchFiles = enqueueFiles;
      window._efIsLikelySolutionsPdfName = isLikelySolutionsPdfName;

      // Direct drag-and-drop of files OR folders onto the Batch Queue modal
      async function extractDroppedPdfsRecursive(dataTransfer) {
        const out = [];
        const items = Array.from(dataTransfer?.items || []);
        const readEntry = async (entry) => {
          if (!entry) return;
          if (entry.isFile) {
            await new Promise((resolve) => {
              entry.file((file) => {
                if (file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''))) out.push(file);
                resolve();
              }, () => resolve());
            });
          } else if (entry.isDirectory) {
            const reader = entry.createReader();
            const readBatch = () => new Promise((resolve) => {
              reader.readEntries(async (entries) => {
                if (!entries || entries.length === 0) return resolve();
                for (const child of entries) await readEntry(child);
                await readBatch();
                resolve();
              }, () => resolve());
            });
            await readBatch();
          }
        };
        const entries = items.map((it) => (typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null)).filter(Boolean);
        const dirEntries = entries.filter((ent) => ent && ent.isDirectory && ent.name);
        if (dirEntries.length === 1) {
          window._efLastDroppedFolderName = String(dirEntries[0].name).trim();
          if (batchFolderInput && !batchFolderInput.value.trim()) {
            batchFolderInput.value = window._efLastDroppedFolderName;
          }
        }
        if (entries.length > 0) {
          for (const ent of entries) await readEntry(ent);
        } else {
          for (const f of Array.from(dataTransfer?.files || [])) {
            if (f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''))) out.push(f);
          }
        }
        out.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
        return out;
      }
      window._efExtractDroppedPdfsRecursive = extractDroppedPdfsRecursive;

      if (modal) {
        const modalCard = modal.firstElementChild;
        modal.addEventListener('dragover', (e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          modalCard?.classList.add('ring-4', 'ring-violet-400');
        });
        modal.addEventListener('dragleave', (e) => {
          if (!modal.contains(e.relatedTarget)) modalCard?.classList.remove('ring-4', 'ring-violet-400');
        });
        modal.addEventListener('drop', async (e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          if (e.target.closest('#bq-global-syl-box')) return;
          e.preventDefault();
          e.stopPropagation();
          modalCard?.classList.remove('ring-4', 'ring-violet-400');
          const pdfs = await extractDroppedPdfsRecursive(e.dataTransfer);
          if (pdfs.length > 0) {
            enqueueFiles(pdfs);
            showToast(`Added ${pdfs.length} PDF${pdfs.length === 1 ? '' : 's'} to Batch Queue!`, 'success');
          } else {
            showToast('No PDF files found in the dropped item(s).', 'info');
          }
        });
      }

      // Direct drag-and-drop of files OR folders onto PDF2CBT Normal Mode (#view-import) -> 1 PDF opens here, 2+ PDFs open Batch Queue!
      window._efExtractDroppedPdfsRecursive = extractDroppedPdfsRecursive;
      const pdfViewEl = document.getElementById('view-import');
      if (pdfViewEl) {
        let pdfDropOverlay = null;
        const showPdfDropOverlay = (show) => {
          if (show) {
            if (!pdfDropOverlay) {
              pdfDropOverlay = document.createElement('div');
              pdfDropOverlay.className = 'fixed inset-0 z-[65] pointer-events-none bg-blue-600/15 backdrop-blur-[1px] flex items-center justify-center p-6';
              pdfDropOverlay.innerHTML = `<div class="bg-white/95 border-2 border-dashed border-blue-500 rounded-2xl shadow-2xl px-8 py-6 text-center space-y-1.5 max-w-md"><p class="text-base font-extrabold text-blue-900">Drop PDF(s) or Folder here</p><p class="text-xs text-slate-600">1 PDF opens directly in PDF2CBT Studio • Multiple PDFs or a folder automatically open Batch Queue</p></div>`;
              document.body.appendChild(pdfDropOverlay);
            }
          } else if (pdfDropOverlay) {
            pdfDropOverlay.remove();
            pdfDropOverlay = null;
          }
        };
        window._efHidePdfDropOverlay = () => showPdfDropOverlay(false);
        window.addEventListener('drop', () => showPdfDropOverlay(false), true);
        window.addEventListener('dragend', () => showPdfDropOverlay(false), true);
        pdfViewEl.addEventListener('dragover', (e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          if (modal && !modal.classList.contains('hidden')) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          showPdfDropOverlay(true);
        });
        pdfViewEl.addEventListener('dragleave', (e) => {
          if (!pdfViewEl.contains(e.relatedTarget)) showPdfDropOverlay(false);
        });
        pdfViewEl.addEventListener('drop', async (e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          if (modal && !modal.classList.contains('hidden')) return;
          e.preventDefault();
          e.stopPropagation();
          showPdfDropOverlay(false);
          const pdfs = await extractDroppedPdfsRecursive(e.dataTransfer);
          if (pdfs.length === 0) {
            showToast('No PDF files found in the dropped item(s).', 'info');
            return;
          }
          if (pdfs.length === 1) {
            const f = pdfs[0];
            const u8 = new Uint8Array(await f.arrayBuffer());
            const targetSlot = (state.docs?.questions?.pdfDoc && isLikelySolutionsPdfName(f.name || '', [state.docs.questions.name || '', f.name || ''])) ? 'solutions' : 'questions';
            await loadPdfBytesIntoSlot(u8, f.name || 'document.pdf', targetSlot);
            showToast(`Loaded "${f.name}" as ${targetSlot === 'solutions' ? 'Solutions' : 'Questions'} PDF!`, 'success');
          } else {
            enqueueFiles(pdfs);
            showToast(`Opened Batch Queue with ${pdfs.length} PDFs!`, 'success');
          }
        });
      }

      window._efOpenBatchPdfQueue = enqueueFiles;

      async function releaseCurrentPdfMemory() {
        try { await state.docs.questions.pdfDoc?.destroy?.(); } catch {}
        try { await state.docs.solutions.pdfDoc?.destroy?.(); } catch {}
        state.docs.questions.pdfDoc = null;
        state.docs.questions.rawBytes = null;
        state.docs.questions.name = '';
        state.docs.questions.pageCount = 0;
        clearSolutionsPdfSlot();
        state.staged = [];
        const streamEl = document.getElementById('pdf-pages-stream');
        if (streamEl) {
          streamEl.querySelectorAll('canvas').forEach((c) => { c.width = 0; c.height = 0; });
          streamEl.innerHTML = '';
        }
        renderStagedQueue();
        updateDocSwitcherUI();
        await bgYield();
      }

      async function saveStagedDirectlyFromQueue(destMode, catMode, pdfName, solnName, autoSaveCleanMode = false, chapterOverride = null, syllabusAttachment = null, batchFolderName = '') {
        const allItems = [...state.staged];
        if (!Array.isArray(state.batchReportArchive)) state.batchReportArchive = [];
        // v3.3.44: Dedicated Books (Eduniti PYQs, Selected HCV, Chemistry Consolidates) ALWAYS route to Question Bank -> Bookshelf (never dump into Tests tab!)
        const _earlyBookMeta = window.detectChemConsolidateMeta?.(pdfName, '') || window.detectEdunitiMeta?.(pdfName, '') || null;
        if ((_earlyBookMeta || allItems.some((x) => x.bookName)) && !/(?:mock|full|part|minor|major|score)\s*test/i.test(pdfName)) {
          destMode = 'bank';
        }
        const cleanItems = allItems.filter((it) => getStagedQuestionFaults(it).length === 0);
        const faultItems = allItems.filter((it) => getStagedQuestionFaults(it).length > 0);
        const answered = (destMode === 'bank' && autoSaveCleanMode) ? cleanItems : allItems.filter(hasStagedAnswer);
        const unanswered = (destMode === 'bank' && autoSaveCleanMode) ? faultItems : allItems.filter((it) => !hasStagedAnswer(it));

        const rec = detectRecommendedTestCategory(pdfName, '', allItems);
        const testCat = catMode === 'auto' ? rec.testCat : catMode;
        const forceManualOrPerPdf = Boolean(chapterOverride && (chapterOverride.mode === 'manual' || chapterOverride.mode === 'per_pdf'));
        const folderMeta = batchFolderName ? detectPdfMetadata(batchFolderName, '') : { subject: '' };
        const studioSubj = (document.getElementById('batch-cat-0')?.value || '').trim();
        const studioChap = (document.getElementById('batch-cat-1')?.value || '').trim();
        const subjVal = (
          (forceManualOrPerPdf && chapterOverride.subject)
            ? chapterOverride.subject
            : (folderMeta.subject || rec.subject || studioSubj || 'Physics')
        ).trim();
        const safeStudioChap = (studioSubj && studioSubj === subjVal) ? studioChap : '';
        const chapVal = (chapterOverride?.mode === 'per_pdf'
          ? cleanPdfChapterTitle(pdfName)
          : (chapterOverride?.mode === 'manual' && chapterOverride.chapter
              ? chapterOverride.chapter
              : (rec.chapter || safeStudioChap || ''))).trim();
        const modVal = (document.getElementById('batch-cat-2')?.value || rec.meta?.moduleType || '').trim();
        // v3.3.44: Never overwrite auto-detected per-chapter topics on Multi-Chapter Books (Eduniti PYQs / Rank Booster / Chemistry Consolidates) with the raw PDF filename!
        const isMultiChapAutoBook = Boolean(_earlyBookMeta && !_earlyBookMeta.chapter) && (!chapVal || chapVal === '__auto_chapters__' || /challenge\s*\d+|top\s*\d+|all\s*pyqs|rank\s*booster|consolidat/i.test(chapVal));
        if (forceManualOrPerPdf && chapVal && chapVal !== '__auto_chapters__' && !isMultiChapAutoBook) {
          for (const it of allItems) {
            it.subject = subjVal;
            it.topic = chapVal;
          }
        }

        const distinctSectionsInBatch = new Set(
          allItems.map((it) => normalizeSectionName(it.section) || String(it.section || '').trim()).filter(Boolean)
        );
        const batchHasMultiSections = distinctSectionsInBatch.size > 1;
        const studioExRaw = (document.getElementById('batch-cat-3')?.value || '').trim();
        const chemConsBatchMeta = window.detectChemConsolidateMeta?.(pdfName, '') || null;
        const edunitiBatchMeta = chemConsBatchMeta || window.detectEdunitiMeta?.(pdfName, '') || null;
        let autoBookFolderId = '';
        const targetBookName = destMode === 'bank' ? (edunitiBatchMeta?.bookName || (allItems.find((x) => x.bookName)?.bookName || '')) : '';
        if (destMode === 'bank') {
          if (targetBookName && typeof window.ensureBookFolderInDB === 'function') {
            const bk = await window.ensureBookFolderInDB(
              targetBookName,
              edunitiBatchMeta?.bookIcon || '📘',
              edunitiBatchMeta?.bookTheme || 'indigo',
              edunitiBatchMeta?.bookSubtitle || ''
            );
            if (bk) autoBookFolderId = bk.id;
          }
        }

        const buildRec = (item, qid, assignedTestId, idxOrder) => {
          const secKey = normalizeSectionName(item.section) || item.section;
          const detectedSec = state.detectedTestMeta?.sectionSchemes?.[secKey];
          const defMark = getDefaultMarkingForQuestionType(item);
          const itemCollection = item.collection || edunitiBatchMeta?.collection || '';
          const resolvedEx = destMode === 'bank'
            ? (itemCollection || window.resolveExerciseLabelForBank(item, studioExRaw, batchHasMultiSections))
            : (item.exercise || '');
          return {
            id: qid,
            subject: item.subject || edunitiBatchMeta?.subject || subjVal || 'Physics',
            topic: item.topic || edunitiBatchMeta?.chapter || chapVal || '',
            module: item.module || edunitiBatchMeta?.bookName || modVal || '',
            exercise: resolvedEx,
            collection: itemCollection,
            type: item.type,
            text: item.text,
            imageDataUrl: item.imageDataUrl,
            correctAnswer: item.correctAnswer,
            solution: item.solution || '',
            solutionImageDataUrl: item.solutionImageDataUrl || '',
            solutionCropRect: item.solutionCropRect || null,
            solutionPageNum: item.solutionPageNum || (item.solutionCropRect ? (item.pageNum || 1) : 0),
            paragraphTitle: item.paragraphTitle || '',
            paragraphImageDataUrl: item.paragraphImageDataUrl || '',
            paragraphText: item.paragraphText || '',
            section: item.section || '',
            origQNum: item.origQNum || item.qNum,
            qNum: item.qNum,
            orderIndex: idxOrder,
            sourcePdfName: pdfName,
            sourcePdf: pdfName,
            sourcePdfId: state.docs?.questions?.dbPdfId || '',
            solutionPdfId: state.docs?.solutions?.dbPdfId || '',
            pageNum: item.pageNum || 1,
            cropRect: item.cropRect || (item.overlays?.[0] ? { l: item.overlays[0].l, r: item.overlays[0].r, t: item.overlays[0].t, b: item.overlays[0].b } : null),
            continuationRect: item.continuationRect || ((() => { const co = Array.isArray(item.overlays) ? item.overlays.find((o) => o && o.isContinuation) : null; return co ? { l: co.l, r: co.r, t: co.t, b: co.b } : null; })()),
            continuationPage: item.continuationPage || ((() => { const co = Array.isArray(item.overlays) ? item.overlays.find((o) => o && o.isContinuation) : null; return co ? (co.page || item.pageNum || 1) : 0; })()),
            folderId: autoBookFolderId || '',
            folderIds: autoBookFolderId ? [autoBookFolderId] : [],
            bookName: targetBookName || item.bookName || '',
            bookOnly: Boolean(autoBookFolderId || targetBookName || item.bookName),
            extraImages: Array.isArray(item.extraImages) ? item.extraImages : [],
            isTestOnly: destMode === 'test' && item.type !== 'Subjective',
            savedTestId: assignedTestId || '',
            marksPos: (detectedSec && typeof detectedSec.pos === 'number') ? detectedSec.pos : defMark.pos,
            marksNeg: (detectedSec && typeof detectedSec.neg === 'number') ? detectedSec.neg : defMark.neg,
            partialMarking: (detectedSec && typeof detectedSec.partialMarking === 'boolean') ? detectedSec.partialMarking : defMark.partialMarking,
            attempts: 0,
            correctAttempts: 0,
            createdAt: Date.now()
          };
        };

        const collectFaults = (items, targetTestId = '', targetFolderId = '') => {
          if (!Array.isArray(items) || items.length === 0) return;
          for (const it of items) {
            batchFaults.push({
              id: 'bf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              qNum: it.qNum,
              origQNum: it.origQNum || it.qNum,
              type: it.type || 'MCQ',
              text: it.text || '',
              imageDataUrl: it.imageDataUrl || '',
              correctAnswer: it.correctAnswer || '',
              solution: it.solution || '',
              solutionImageDataUrl: it.solutionImageDataUrl || '',
              paragraphTitle: it.paragraphTitle || '',
              paragraphImageDataUrl: it.paragraphImageDataUrl || '',
              paragraphText: it.paragraphText || '',
              section: it.section || '',
              testGroup: it.testGroup || '',
              pageNum: it.pageNum || 1,
              solutionPageNum: it.solutionPageNum || 0,
              hasMcqOptions: !!it.hasMcqOptions,
              overlays: it.overlays ? it.overlays.map((o) => ({ ...o })) : [],
              cropRect: it.overlays?.[0] ? { l: it.overlays[0].l, r: it.overlays[0].r, t: it.overlays[0].t, b: it.overlays[0].b } : null,
              subject: it.subject || subjVal || 'Physics',
              topic: it.topic || chapVal || '',
              module: it.module || modVal || '',
              exercise: window.resolveExerciseLabelForBank(it, studioExRaw, batchHasMultiSections),
              faultReasons: getStagedQuestionFaults(it),
              sourcePdfName: pdfName,
              sourceSolnPdfName: solnName || '',
              destMode,
              targetTestId,
              targetFolderId,
              testCat,
              subjVal,
              chapVal,
              modVal
            });
          }
        };

        let savedCount = 0;
        let duplicateCount = 0;
        let testsCreated = 0;
        const baseTs = Date.now();
        const bqDupIndex = buildQuestionDuplicateIndex(state.questions);

        const archiveBatchItems = (items, wasSaved) => {
          for (const it of (items || [])) {
            state.batchReportArchive.push({
              qNum: it.qNum,
              origQNum: it.origQNum || it.qNum,
              type: it.type || 'MCQ',
              section: it.section || '',
              testGroup: it.testGroup || '',
              subject: it.subject || subjVal || 'Physics',
              topic: it.topic || chapVal || '',
              pageNum: it.pageNum || 1,
              solutionPageNum: it.solutionPageNum || 0,
              correctAnswer: it.correctAnswer || '',
              hasAnswer: hasStagedAnswer(it),
              savedToDb: Boolean(wasSaved),
              destMode,
              faultReasons: getStagedQuestionFaults(it),
              cropRect: it.cropRect || (it.overlays?.[0] ? { l: it.overlays[0].l, r: it.overlays[0].r, t: it.overlays[0].t, b: it.overlays[0].b } : null),
              sourcePdfName: pdfName,
              sourceSolnPdfName: solnName || ''
            });
                  window.persistErrorArchiveToIdb?.();
          }
        };

        if (destMode === 'bank') {
          for (let i = 0; i < answered.length; i++) {
            const it = answered[i];
            if (bqDupIndex.isDuplicate(it, pdfName)) {
              duplicateCount++;
              archiveBatchItems([it], false);
              continue;
            }
            const qid = 'q_' + (baseTs + i) + '_' + it.qNum + '_' + Math.random().toString(36).slice(2, 5);
            const recObj = buildRec(it, qid, '', i);
            await saveQuestionToDB(recObj);
            registerCategoryPath(recObj.subject, recObj.topic, recObj.module, recObj.exercise);
            bqDupIndex.remember(recObj, pdfName);
            archiveBatchItems([it], true);
            savedCount++;
          }
          archiveBatchItems(unanswered, false);
          collectFaults(unanswered, '', '');
          return { savedCount, skippedCount: unanswered.length, answeredCount: answered.length, totalCropped: allItems.length, duplicateCount, testsCreated: 0 };
        }

        const groups = getStagedTestGroups(allItems);
        const scope = getTestsScopeForSave(testCat, subjVal, chapVal);
        const cleanTestTitle = pdfName.replace(/\.pdf$/i, '').trim() || 'Batch Test';
        const folderName = String(batchFolderName || '').trim() || cleanTestTitle;
        const chapNorm = testCat === 'chapter' ? chapVal : '';
        let fld = state.testFolders.find((f) =>
          (f.scope || 'all') === scope && !(f.parentId) && (!chapNorm || String(f.chapter || '').trim() === chapNorm) &&
          String(f.name || '').trim().toLowerCase() === folderName.toLowerCase()
        );
        if (!fld) {
          fld = { id: 'tf_' + baseTs + '_' + Math.random().toString(36).slice(2, 6), name: folderName, scope, chapter: chapNorm, parentId: '', createdAt: baseTs };
          state.testFolders.push(fld);
          persistTestFolders();
        }

        const normTestTitleKey = (t) => String(t || '').replace(/\.pdf$/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
        const existingTestTitles = new Set((state.savedTests || []).filter((t) => Array.isArray(t.questionIds) && t.questionIds.length > 0).map((t) => normTestTitleKey(t.title)));

        // Strict Mock Test Gate: NEVER save a Mock Test unless 100% of its questions have answer keys!
        if (groups.length >= 2) {
          for (let gi = 0; gi < groups.length; gi++) {
            const grp = groups[gi];
            const objItems = grp.items.filter((x) => x.type !== 'Subjective');
            const grpMissing = objItems.filter((x) => !hasStagedAnswer(x));
            if (objItems.length === 0 || grpMissing.length > 0) {
              archiveBatchItems(grp.items, false);
              if (grpMissing.length > 0) collectFaults(grp.items, '', fld.id);
              continue;
            }
            if (existingTestTitles.has(normTestTitleKey(grp.name))) {
              duplicateCount += objItems.length;
              archiveBatchItems(grp.items, false);
              continue;
            }
            existingTestTitles.add(normTestTitleKey(grp.name));
            const grpTestId = 'st_' + (baseTs + gi) + '_' + Math.random().toString(36).slice(2, 6);
            const qIds = [];
            for (let qi = 0; qi < objItems.length; qi++) {
              const qid = 'q_' + (baseTs + savedCount) + '_' + objItems[qi].qNum + '_' + Math.random().toString(36).slice(2, 5);
              qIds.push(qid);
              await saveQuestionToDB(buildRec(objItems[qi], qid, grpTestId, savedCount));
              savedCount++;
            }
            archiveBatchItems(grp.items, true);
            if (qIds.length > 0) {
              state.savedTests.unshift({
                id: grpTestId,
                title: grp.name,
                category: testCat,
                subject: (testCat === 'part' || testCat === 'full') ? 'All Subjects (PCM)' : subjVal,
                topic: testCat === 'chapter' ? chapVal : '',
                module: modVal,
                folderId: fld.id,
                durationMin: Math.max(1, Math.round(Math.max(1, qIds.length) * state.testMinsPerQ)),
                marksPos: 4,
                marksNeg: 1,
                questionIds: qIds,
                ...(syllabusAttachment ? { syllabusAttachment: { ...syllabusAttachment } } : {}),
                createdAt: baseTs + gi
              });
              testsCreated++;
            }
          }
        } else if (allItems.length > 0 && unanswered.filter((x) => x.type !== 'Subjective').length === 0) {
          const objItems = allItems.filter((x) => x.type !== 'Subjective' && hasStagedAnswer(x));
          if (existingTestTitles.has(normTestTitleKey(cleanTestTitle))) {
            duplicateCount += objItems.length;
            archiveBatchItems(allItems, false);
            return { savedCount: 0, skippedCount: 0, answeredCount: answered.length, totalCropped: allItems.length, duplicateCount, testsCreated: 0 };
          }
          existingTestTitles.add(normTestTitleKey(cleanTestTitle));
          const testId = 'st_' + baseTs + '_' + Math.random().toString(36).slice(2, 6);
          const qIds = [];
          for (let qi = 0; qi < objItems.length; qi++) {
            const qid = 'q_' + (baseTs + savedCount) + '_' + objItems[qi].qNum + '_' + Math.random().toString(36).slice(2, 5);
            qIds.push(qid);
            await saveQuestionToDB(buildRec(objItems[qi], qid, testId, savedCount));
            savedCount++;
          }
          archiveBatchItems(allItems, true);
          if (qIds.length > 0) {
            state.savedTests.unshift({
              id: testId,
              title: cleanTestTitle,
              category: testCat,
              subject: (testCat === 'part' || testCat === 'full')
                ? (Array.from(new Set(objItems.map((q) => q.partSubject || q.subject).filter((s) => s === 'Physics' || s === 'Chemistry' || s === 'Mathematics'))).join(', ') || 'All Subjects (PCM)')
                : subjVal,
              topic: testCat === 'chapter' ? chapVal : '',
              module: modVal,
              folderId: fld.id,
              durationMin: Math.max(1, Math.round(Math.max(1, qIds.length) * state.testMinsPerQ)),
              marksPos: 4,
              marksNeg: 1,
              questionIds: qIds,
              ...(syllabusAttachment ? { syllabusAttachment: { ...syllabusAttachment } } : {}),
              createdAt: baseTs
            });
            testsCreated++;
          }
        } else if (allItems.length > 0) {
          // Incomplete Mock Test: do NOT save until 100% of questions have answer keys — hold all its questions in Staged Crops!
          archiveBatchItems(allItems, false);
          collectFaults(allItems, '', fld.id);
        }
        persistSavedTests();
        return { savedCount, skippedCount: unanswered.length, answeredCount: answered.length, totalCropped: allItems.length, duplicateCount, testsCreated };
      }

      reviewFaultsBtn?.addEventListener('click', loadBatchFaultsIntoStagedPanel);

      async function runQueue() {
        const pending = queueItems.filter((x) => x.status === 'pending');
        if (pending.length === 0 || isRunning) return;
        isRunning = true;
        stopRequested = false;
        abortRequested = false;
        window._efAbortBatchNow = false;
        window._efBatchAbortController = typeof AbortController === 'function' ? new AbortController() : null;
        const isBatchAborted = () => Boolean(abortRequested || window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted);
        const autoSaveCleanMode = Boolean(autoCleanToggle?.checked);
        renderQueueList();

        const destMode = destSel?.value || 'test';
        const catMode = catOverride?.value || 'auto';
        const chapMode = getBatchChapterMode();
        const totalCount = pending.length;
        const defaultBatchDate = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const batchFolderName = destMode === 'test'
          ? ((batchFolderInput?.value || '').trim() || (window._efLastDroppedFolderName || '').trim() || (totalCount > 1 ? `Batch Tests — ${defaultBatchDate}` : ''))
          : '';
        let doneCount = 0;
        let skippedScannedCount = 0;
        window._efBatchOfflineToastShown = false;
        window._efDeferredBigScannedWarn = null;
        let localOcrUsedCount = 0;
        let totalDuplicatesSkipped = 0;
        const localOcrCfg = getLocalOcrSettings();
        let localOcrReady = localOcrCfg.enabled ? (await checkLocalOcrHealth(localOcrCfg.url)).ok : false;
        const ensureLocalOcrReady = async () => {
          const cfg = getLocalOcrSettings();
          if (!cfg.enabled) { localOcrReady = false; return false; }
          if (localOcrReady) return true;
          localOcrReady = (await checkLocalOcrHealth(cfg.url)).ok;
          return localOcrReady;
        };

        await runWithBackgroundKeepAlive('Batch PDF Queue', async () => {
          for (const item of pending) {
            if (stopRequested) break;
            // Fast pre-skip: if destination is Mock Test and this PDF's test is already saved in state.savedTests, skip cropping & AI instantly!
            if (destMode === 'test') {
              const normTitle = String(item.name || '').replace(/\.pdf$/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
              const alreadySavedTest = (state.savedTests || []).find((t) =>
                Array.isArray(t.questionIds) && t.questionIds.length > 0 &&
                String(t.title || '').replace(/\.pdf$/i, '').replace(/\s+/g, ' ').trim().toLowerCase() === normTitle
              );
              if (alreadySavedTest) {
                item.status = 'done';
                item.statusLabel = `Already in Tests (${alreadySavedTest.questionIds.length} Qs) ✓`;
                item.note = 'Skipped duplicate test';
                totalDuplicatesSkipped += alreadySavedTest.questionIds.length;
                doneCount++;
                renderQueueList();
                continue;
              }
            }
            item.status = 'running';
            item.statusLabel = 'Processing...';
            renderQueueList();
            setQueueProgress(true, `Processing ${doneCount + 1}/${totalCount}: ${item.name}`, (doneCount / totalCount) * 100, 'Loading PDF into memory...');

            window.efPipelineLog?.(item.name, 'batch_item_start', `Processing ${doneCount + 1}/${totalCount} (${item.sizeMb || '?'} MB)`, 'info', { soln: item.solnName || '' });
            try {
              state.batchSourceFiles.set(item.name, {
                qFile: item.file,
                solnFile: item.solnFile || null,
                solnName: item.solnName || (item.solnFile ? item.solnFile.name : '')
              });
              const buf = await item.file.arrayBuffer();
              const u8 = new Uint8Array(buf);
              await loadPdfBytesIntoSlot(u8, item.name, 'questions');
              window._efSkipBrowserOcrForCurrentDoc = false;
              const coverage = typeof window.inspectPdfTextCoverage === 'function'
                ? await window.inspectPdfTextCoverage(state.docs.questions.pdfDoc)
                : { totalPages: state.docs.questions.pageCount || 0, textPages: [], zeroTextPages: [], isAllZeroText: await detectIfPdfIsImageOnly(state.docs.questions.pdfDoc), isMixed: false };
              const isScannedImageOnly = coverage.isAllZeroText;
              const isMixedVectorPdf = coverage.isMixed && coverage.zeroTextPages.length >= 5;
              const pairedSolns = (Array.isArray(item.solnFiles) && item.solnFiles.length > 0)
                ? item.solnFiles
                : (item.solnFile ? [{ file: item.solnFile, name: item.solnName || item.solnFile.name }] : []);
              let handledByFullAiScan = false;
              const isOnlineNow = (typeof navigator === 'undefined' || navigator.onLine !== false);
              const qPageCountNow = state.docs.questions.pageCount || 0;
              const bqKey = (document.getElementById('ai-api-key')?.value || state.savedGeminiApiKey || '').trim();
              // v3.3.44: Allow up to 450p vector-outlined PDFs (e.g. 168p Organic Consolidate & 309p Physical vector pages) via checkpointed AI Vision Scan!
              const isHugeScannedPdf = isScannedImageOnly && qPageCountNow > 450;
              if (isScannedImageOnly) {
                if (bqKey && isOnlineNow && !isHugeScannedPdf && typeof window.runV30AiScanAndRepair === 'function') {
                  if (pairedSolns.length > 0) {
                    const sBuf = await pairedSolns[0].file.arrayBuffer();
                    await loadPdfBytesIntoSlot(new Uint8Array(sBuf), pairedSolns[0].name, 'solutions');
                  }
                  const pgRangeInp = document.getElementById('ai-pages-range');
                  if (pgRangeInp) pgRangeInp.value = `1-${qPageCountNow || 1}`;
                  item.statusLabel = `AI Vision Scanning (${qPageCountNow}p)...`;
                  renderQueueList();
                  setQueueProgress(true, `AI Scanning ${doneCount + 1}/${totalCount}: ${item.name}`, ((doneCount + 0.35) / totalCount) * 100, `No selectable text — routing ${qPageCountNow}p directly to AI Scan & Chapter Categorizer...`);
                  const allScanPages = Array.from({ length: qPageCountNow || 1 }, (_, k) => k + 1);
                  await window.runV30AiScanAndRepair(allScanPages);
                  handledByFullAiScan = true;
                } else {
                  skippedScannedCount++;
                  item.status = 'skipped';
                  item.statusLabel = !isOnlineNow ? 'Offline — Skipped Scanned PDF' : (isHugeScannedPdf ? `Huge Scanned PDF (${qPageCountNow}p)` : 'No Text Layer — Add Gemini Key');
                  item.note = !isOnlineNow
                    ? 'You are offline — vector-outlined PDF skipped because AI Scan requires internet.'
                    : (isHugeScannedPdf
                      ? `Skipped ${qPageCountNow}-page scanned PDF in batch. Open individually and AI Scan in chunks.`
                      : 'Vector-outlined PDF (no selectable text) — add your free Gemini API key in AI Scan & Repair so Batch Queue can auto-scan & categorize it.');
                  continue;
                }
              }
              if (!handledByFullAiScan) {
                setQueueProgress(true, `Cropping ${doneCount + 1}/${totalCount}: ${item.name}`, ((doneCount + 0.25) / totalCount) * 100, isMixedVectorPdf ? `Hybrid PDF: offline-cropping ${coverage.textPages.length} text pages...` : 'Auto-cropping questions...');
              }
              const bqAiRepairOn = Boolean(document.getElementById('bq-ai-repair-toggle')?.checked);
              const bqApiKey = bqKey;
              const preferAiOverBrowserOcr = Boolean(bqAiRepairOn && bqApiKey && isOnlineNow);
              if (isMixedVectorPdf && coverage.textPages.length > 0) {
                const patPgInp = document.getElementById('pat-pages');
                if (patPgInp) patPgInp.value = window.formatCompactPageRanges?.(coverage.textPages) || `1-${qPageCountNow}`;
              }
              const cropped = handledByFullAiScan ? 0 : await runPatternQuestionCrop('questions', {
                suppressToast: true,
                skipCoverageCheck: true,
                batchMode: true,
                onProgress: (pgIdx, pgTotal, qFound) => {
                  const subFrac = pgTotal > 0 ? (0.15 + 0.45 * (pgIdx / pgTotal)) : 0.25;
                  setQueueProgress(true, `Cropping ${doneCount + 1}/${totalCount}: ${item.name}`, ((doneCount + subFrac) / totalCount) * 100, `Page ${pgIdx}/${pgTotal} (${qFound || 0} Qs found)...`);
                }
              });
              if (isMixedVectorPdf && coverage.zeroTextPages.length > 0) {
                if (bqKey && isOnlineNow && coverage.zeroTextPages.length <= 450 && typeof window.runV30AiScanAndRepair === 'function') {
                  item.statusLabel = `Hybrid AI Scan (${coverage.zeroTextPages.length} vector p.)...`;
                  renderQueueList();
                  setQueueProgress(true, `Hybrid AI Scan ${doneCount + 1}/${totalCount}: ${item.name}`, ((doneCount + 0.55) / totalCount) * 100, `Offline extracted ${cropped} Qs from ${coverage.textPages.length}p — now AI-scanning ${coverage.zeroTextPages.length} vector-outlined pages...`);
                  await window.runV30AiScanAndRepair(coverage.zeroTextPages);
                } else {
                  item.note = `Offline extracted ${coverage.textPages.length} text pages; ${coverage.zeroTextPages.length} vector-outlined pages (${window.formatCompactPageRanges?.(coverage.zeroTextPages)}) need Gemini API key for AI Vision Scan.`;
                }
              }
              if (cropped > 0) {
                if (pairedSolns.length === 0) {
                  setQueueProgress(true, `Matching Keys ${doneCount + 1}/${totalCount}: ${item.name}`, ((doneCount + 0.65) / totalCount) * 100, 'Linking embedded answer keys...');
                  window._efSkipBrowserOcrForCurrentDoc = preferAiOverBrowserOcr;
                  try {
                    await runAutoOfflineSolutionMatch({ closeModal: false, quietIfNone: true });
                  } finally {
                    window._efSkipBrowserOcrForCurrentDoc = false;
                  }
                } else {
                  for (let si = 0; si < pairedSolns.length; si++) {
                    const sf = pairedSolns[si];
                    const frac = 0.55 + (0.38 * (si + 1) / pairedSolns.length);
                    setQueueProgress(true, `Matching Soln ${si + 1}/${pairedSolns.length} (${doneCount + 1}/${totalCount})`, ((doneCount + frac) / totalCount) * 100, sf.name);
                    const solBuf = await sf.file.arrayBuffer();
                    let solU8 = new Uint8Array(solBuf);
                    await loadPdfBytesIntoSlot(solU8, sf.name, 'solutions');
                    const solnHasScanned = await detectIfPdfNeedsLocalOcr(state.docs.solutions.pdfDoc);
                    let skipBrowserOcrHere = preferAiOverBrowserOcr;
                    if (solnHasScanned && !preferAiOverBrowserOcr && await ensureLocalOcrReady()) {
                      setQueueProgress(true, `Local OCR Soln ${si + 1}/${pairedSolns.length} (${doneCount + 1}/${totalCount})`, ((doneCount + frac - 0.05) / totalCount) * 100, `Local OCR on ${sf.name}...`);
                      const sOcr = await runLocalOcrCompanion(solU8, sf.name, (msg) => setQueueProgress(true, `Local OCR Soln ${si + 1}/${pairedSolns.length} (${doneCount + 1}/${totalCount})`, ((doneCount + frac - 0.04) / totalCount) * 100, `${sf.name}: ${msg}`));
                      if (sOcr.ok && sOcr.bytes?.length) {
                        localOcrUsedCount++;
                        window.efPipelineLog?.(sf.name, 'local_ocr_soln', `Local OCR on solution PDF succeeded`, 'info');
                        skipBrowserOcrHere = true;
                        await loadPdfBytesIntoSlot(sOcr.bytes, sf.name, 'solutions');
                      } else {
                        window.efPipelineLog?.(sf.name, 'local_ocr_soln_fail', `Local OCR on solution PDF failed: ${sOcr.error || 'unknown'}`, 'warn');
                      }
                    }
                    if (solnHasScanned && preferAiOverBrowserOcr) {
                      window.efPipelineLog?.(sf.name, 'skip_browser_ocr_for_ai', `Skipped slow browser OCR on scanned solution PDF — deferring to AI Scan & Repair`, 'info');
                    }
                    window._efSkipBrowserOcrForCurrentDoc = skipBrowserOcrHere;
                    try {
                      await runAutoOfflineSolutionMatch({ closeModal: false, quietIfNone: true });
                    } finally {
                      window._efSkipBrowserOcrForCurrentDoc = false;
                    }
                    await bgYield();
                  }
                }
              }
              // v3.3.44: Video-Solution-Only PDF safeguard (e.g. Eduniti Rank Booster 260 — no printed Answer Key in PDF)
              // Prevents burning 30+ Gemini Vision calls guessing keys when every question already links to an official YouTube video solution.
              if (Array.isArray(state.staged) && state.staged.length >= 10) {
                const answeredCount = state.staged.filter((sq) => sq.correctAnswer && String(sq.correctAnswer).trim()).length;
                const videoOnlyCount = state.staged.filter((sq) => !sq.correctAnswer && /^Video\s+Solution\s*:\s*https?:\/\//i.test(String(sq.solution || '').trim())).length;
                if (answeredCount === 0 && videoOnlyCount >= Math.ceil(state.staged.length * 0.75)) {
                  for (const sq of state.staged) {
                    if (!sq.correctAnswer && /^Video\s+Solution\s*:\s*https?:\/\//i.test(String(sq.solution || '').trim())) {
                      sq.type = 'Subjective';
                      sq.correctAnswer = 'See Video Solution';
                    }
                  }
                  renderStagedQueue();
                }
              }
              if (isBatchAborted()) {
                item.status = 'error';
                item.statusLabel = 'Aborted';
                item.note = 'Aborted by user — staged crops kept in PDF2CBT';
                renderQueueList();
                break;
              }
              // Auto-fix leftover errors with AI Scan & Repair when checked in Batch Queue (while PDF is still loaded!)
              if (bqAiRepairOn && bqApiKey && typeof window.auditStagedIssues === 'function' && typeof window.runSurgicalAiRepair === 'function') {
                try {
                  const bqAudit = window.auditStagedIssues();
                  if (bqAudit && bqAudit.totalIssues > 0 && !isOnlineNow) {
                    item.statusLabel = 'Offline — Skipped AI Auto-Fix';
                    item.note = `You are offline — skipped AI Auto-Fix for ${bqAudit.totalIssues} leftover issue(s). Offline-extracted questions were saved normally.`;
                    if (!window._efBatchOfflineToastShown) {
                      window._efBatchOfflineToastShown = true;
                      showToast('You are offline — skipped AI Auto-Fix in Batch Queue. All offline-extracted questions are still being saved.', 'info');
                    }
                  } else if (bqAudit && bqAudit.totalIssues > 0) {
                    if (Array.isArray(bqAudit.gapPages) && bqAudit.gapPages.length > 6) {
                      bqAudit.gapPages = bqAudit.gapPages.slice(0, 6);
                    }
                    const issueParts = [];
                    if (bqAudit.gapPages?.length) issueParts.push(`${bqAudit.gapPages.length} gap page${bqAudit.gapPages.length === 1 ? '' : 's'}`);
                    if (bqAudit.missingKeyItems?.length) issueParts.push(`${bqAudit.missingKeyItems.length} missing key${bqAudit.missingKeyItems.length === 1 ? '' : 's'}`);
                    const issueSummary = issueParts.join(' + ') || `${bqAudit.totalIssues} issue(s)`;
                    item.statusLabel = `AI Repairing (${issueSummary})...`;
                    renderQueueList();
                    const repairBasePct = ((doneCount + 0.92) / totalCount) * 100;
                    setQueueProgress(true, `AI Repair ${doneCount + 1}/${totalCount}: ${item.name}`, repairBasePct, `Fixing ${issueSummary}...`);
                    await window.runSurgicalAiRepair(bqAudit, (stepMsg) => {
                      if (!stepMsg) return;
                      item.statusLabel = stepMsg.length > 46 ? stepMsg.slice(0, 44) + '…' : stepMsg;
                      renderQueueList();
                      setQueueProgress(true, `AI Repair ${doneCount + 1}/${totalCount}: ${item.name}`, repairBasePct, stepMsg);
                    });
                    await bgYield();
                  }
                } catch (aiRepErr) {
                  window.logAiDebug?.('batch_ai_repair_err', `Batch AI repair failed on ${item.name}`, aiRepErr?.message || String(aiRepErr));
                }
              }

              let itemSylAtt = null;
              const sylSrc = item.sylFile ? { file: item.sylFile, name: item.sylName || item.sylFile.name, mimeType: item.sylMimeType || item.sylFile.type || 'application/pdf' } : globalSyllabusFile;
              if (sylSrc?.file && destMode === 'test') {
                try {
                  if (!sylSrc._savedPdfId) {
                    const sb = new Uint8Array(await sylSrc.file.arrayBuffer());
                    sylSrc._savedPdfId = await savePdfToDB('syllabus', sylSrc.name, sylSrc.mimeType || 'application/pdf', sb);
                  }
                  itemSylAtt = { pdfId: sylSrc._savedPdfId, name: sylSrc.name, mimeType: sylSrc.mimeType || 'application/pdf' };
                } catch (sErr) {
                  console.warn('Could not save syllabus PDF:', sErr);
                }
              }
              const res = await saveStagedDirectlyFromQueue(destMode, catMode, item.name, item.solnName || '', autoSaveCleanMode, {
                mode: chapMode,
                subject: item.manualSubject || '',
                chapter: item.manualChapter || ''
              }, itemSylAtt, batchFolderName);
              window.efPipelineLog?.(item.name, 'batch_item_done', `Saved=${res.savedCount}, Faults=${res.skippedCount}, Dupes=${res.duplicateCount || 0}, Tests=${res.testsCreated || 0}`, res.skippedCount > 0 ? 'warn' : 'info');
              const dupCnt = res.duplicateCount || 0;
              totalDuplicatesSkipped += dupCnt;
              const dupTag = dupCnt > 0 ? ` • ${dupCnt} dupe${dupCnt === 1 ? '' : 's'} skipped` : '';
              if (autoSaveCleanMode) {
                const isHeldMockTest = destMode === 'test' && res.savedCount === 0 && res.skippedCount > 0;
                item.status = isHeldMockTest ? 'partial' : (res.skippedCount > 0 ? ((res.savedCount > 0 || dupCnt > 0) ? 'partial' : 'error') : 'done');
                item.statusLabel = isHeldMockTest
                  ? `Held: ${res.answeredCount || 0}/${res.totalCropped || 0} keyed (${res.skippedCount} missing)`
                  : (res.skippedCount > 0
                      ? `Saved ${res.savedCount} (${res.skippedCount} fault${res.skippedCount === 1 ? '' : 's'})${dupTag}`
                      : (res.savedCount === 0 && dupCnt > 0 ? `All ${dupCnt} dupes skipped ✓` : `Saved ${res.savedCount} Qs ✓${dupTag}`));
                item.note = isHeldMockTest
                  ? 'Not saved — fix missing keys in Staged Crops'
                  : (res.skippedCount > 0 ? 'Faults queued for Staged Crops' : (res.testsCreated > 0 ? `${res.testsCreated} test(s) added` : (dupCnt > 0 && res.savedCount === 0 ? 'Already in Bank' : 'Added to Bank')));
              } else {
                item.status = (res.savedCount > 0 || dupCnt > 0) ? (res.skippedCount > 0 ? 'partial' : 'done') : 'error';
                item.statusLabel = (res.savedCount === 0 && dupCnt > 0 && res.skippedCount === 0)
                  ? `All ${dupCnt} dupes skipped ✓`
                  : (res.savedCount > 0 || dupCnt > 0
                      ? (res.skippedCount > 0 ? `Saved ${res.savedCount} (${res.skippedCount} no key)${dupTag}` : `Saved ${res.savedCount} Qs ✓${dupTag}`)
                      : ((res.answeredCount || 0) > 0 ? `Skipped (${res.answeredCount}/${res.totalCropped || 0} keyed, ${res.skippedCount} missing)` : 'No keys found'));
                item.note = res.skippedCount > 0 && res.savedCount === 0
                  ? 'Faults queued for Staged Crops'
                  : (res.testsCreated > 0 ? `${res.testsCreated} test(s) added` : (res.savedCount > 0 ? 'Added to Bank' : (dupCnt > 0 ? 'Already in Bank' : 'Skipped')));
              }
            } catch (err) {
              item.status = 'error';
              item.statusLabel = 'Failed';
              item.note = err?.message || 'Error';
              window.efPipelineLog?.(item.name, 'batch_item_error', err?.message || String(err), 'error');
            } finally {
              await releaseCurrentPdfMemory();
            }

            doneCount++;
            renderQueueList();
          }
        });

        isRunning = false;
        window._efAbortBatchNow = false;
        window._efBatchAbortController = null;
        syncFloatingPill();
        refreshGlobalCountsAndSelects();
        renderBank();
        renderTestsHub();
        const faultMsg = batchFaults.length > 0 ? ` • ${batchFaults.length} fault(s) loaded into Staged Crops` : '';
        const dupMsg = totalDuplicatesSkipped > 0 ? ` • ${totalDuplicatesSkipped} duplicate Q(s) skipped` : '';
        const ocrMsg = localOcrUsedCount > 0 ? ` • ${localOcrUsedCount} via Local OCR` : '';
        const scanMsg = skippedScannedCount > 0 ? ` • ${skippedScannedCount} image-only PDF(s) skipped (enable Local OCR or use AI Auto)` : '';
        setQueueProgress(true, abortRequested ? 'Queue Aborted' : (stopRequested ? 'Queue Stopped' : 'Batch Queue Complete!'), 100, `Processed ${doneCount}/${totalCount} PDF(s)${ocrMsg}${dupMsg}${scanMsg}${faultMsg}.`);
        playExamForgeSound('pdf_done');
        showToast(`Batch Queue finished: ${doneCount - skippedScannedCount} processed${ocrMsg}${dupMsg}${scanMsg}${faultMsg}!`, (skippedScannedCount > 0 || totalDuplicatesSkipped > 0) ? 'info' : 'success');
        if (window._efDeferredBigScannedWarn && typeof window.checkAndPromptScannedPdf === 'function') {
          const warnInfo = window._efDeferredBigScannedWarn;
          window._efDeferredBigScannedWarn = null;
          const choice = await window.checkAndPromptScannedPdf(warnInfo.pageCount, warnInfo.name);
          if (choice === 'ai') document.getElementById('open-ai-extract-btn')?.click();
        }
        renderQueueList();
        if (batchFaults.length > 0) {
          loadBatchFaultsIntoStagedPanel();
        }
      }

      rowSolnInput?.addEventListener('change', (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0 && pendingRowSolnId) {
          const it = queueItems.find((x) => x.id === pendingRowSolnId);
          if (it) {
            for (const f of files) attachSolnToQueueItem(it, f, f.name || 'solutions.pdf');
            renderQueueList();
          }
        }
        pendingRowSolnId = '';
        e.target.value = '';
      });
      document.getElementById('pdf-batch-queue-input')?.addEventListener('change', (e) => {
        if (e.target.files?.length) enqueueFiles(e.target.files);
        e.target.value = '';
      });
      document.getElementById('bq-add-more-input')?.addEventListener('change', (e) => {
        if (e.target.files?.length) enqueueFiles(e.target.files);
        e.target.value = '';
      });
      document.getElementById('bq-add-folder-input')?.addEventListener('change', (e) => {
        const pdfs = Array.from(e.target.files || [])
          .filter((f) => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')))
          .sort((a, b) => (a.webkitRelativePath || a.name || '').localeCompare(b.webkitRelativePath || b.name || '', undefined, { numeric: true, sensitivity: 'base' }));
        if (pdfs.length === 0) {
          showToast('No PDF files found in the selected folder.', 'info');
        } else {
          enqueueFiles(pdfs);
          showToast(`Added ${pdfs.length} PDF(s) from folder to Batch Queue!`, 'success');
        }
        e.target.value = '';
      });
      function closeOrMinimizeBatchModal() {
        modal?.classList.add('hidden');
        if (isRunning) {
          syncFloatingPill(document.getElementById('bq-progress-title')?.textContent || 'Batch running...');
          showToast('Batch Queue minimized — you can browse PDF2CBT Studio while it runs.', 'info');
        }
      }
      function triggerImmediateAbort() {
        if (!isRunning) return;
        abortRequested = true;
        stopRequested = true;
        window._efAbortBatchNow = true;
        try { window._efBatchAbortController?.abort('User clicked Abort Now'); } catch {}
        if (abortBtn) abortBtn.disabled = true;
        if (stopBtn) stopBtn.disabled = true;
        showToast('Aborting Batch Queue now — current staged questions will stay in PDF2CBT Studio.', 'info');
      }
      document.getElementById('bq-close-btn')?.addEventListener('click', closeOrMinimizeBatchModal);
      modal?.addEventListener('click', (e) => {
        if (e.target === modal) closeOrMinimizeBatchModal();
      });
      floatingOpenBtn?.addEventListener('click', () => {
        modal?.classList.remove('hidden');
        syncFloatingPill();
      });
      floatingAbortBtn?.addEventListener('click', triggerImmediateAbort);
      abortBtn?.addEventListener('click', triggerImmediateAbort);
      clearBtn?.addEventListener('click', () => { if (!isRunning) { queueItems = []; unlinkedSolns = []; batchFaults = []; setQueueProgress(false); renderQueueList(); } });
      startBtn?.addEventListener('click', runQueue);
      stopBtn?.addEventListener('click', () => { stopRequested = true; if (stopBtn) stopBtn.disabled = true; showToast('Stopping after the current PDF finishes...', 'info'); });
      destSel?.addEventListener('change', () => {
        const isTest = destSel.value === 'test';
        if (catWrap) catWrap.classList.toggle('hidden', !isTest);
        if (batchFolderWrap) batchFolderWrap.classList.toggle('hidden', !isTest);
      });
    })();

  