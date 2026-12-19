    // ==================== EVENT WIRING ====================
    function wireEvents() {
      document.querySelectorAll('.nav-tab, .nav-tab-mobile').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetTab = btn.dataset.tab;
          if (targetTab === 'bank') {
            // Always reset Bank & Practice back to the root All Subjects view when clicking top nav!
            state.bankOpenSubject = '';
            state.bankOpenChapter = '';
            state.bankOpenModule = '';
            state.bankOpenExercise = '';
            state.bankOpenFolderId = '';
            state.bankSubTab = 'subjects';
            clearInterval(state.practiceTimerId);
            document.getElementById('practice-solver-view')?.classList.add('hidden');
          } else if (targetTab === 'tests') {
            state.testsSearch = '';
            state.testsFilter = 'ALL';
          }
          switchTab(targetTab);
        });
      });
      // mobile sidebar handled in initStudioEnhancements

      document.getElementById('modal-cancel-btn').addEventListener('click', closeModal);
      document.getElementById('modal-confirm-btn').addEventListener('click', () => { const cb = modalConfirmCallback; closeModal(); if (cb) cb(); });

      // Categories Modal
      const openCats = () => { renderCategoryEditor(); document.getElementById('categories-modal').classList.remove('hidden'); if (window.lucide) lucide.createIcons(); };
      document.getElementById('open-categories-btn')?.addEventListener('click', openCats);
      document.getElementById('staged-manage-cat-btn').addEventListener('click', openCats);
      document.getElementById('bank-manage-cat-btn').addEventListener('click', openCats);

      // Practice Bank "Manage & Data" dropdown menu
      (() => {
        const toolsBtn = document.getElementById('bank-tools-menu-btn');
        const toolsDrop = document.getElementById('bank-tools-dropdown');
        if (toolsBtn && toolsDrop) {
          toolsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = toolsDrop.classList.toggle('hidden');
            toolsBtn.setAttribute('aria-expanded', open ? 'false' : 'true');
          });
          toolsDrop.addEventListener('click', (e) => {
            if (e.target.closest('button, label')) {
              toolsDrop.classList.add('hidden');
              toolsBtn.setAttribute('aria-expanded', 'false');
            }
          });
          document.addEventListener('click', (e) => {
            if (!e.target.closest('#bank-tools-wrap')) {
              toolsDrop.classList.add('hidden');
              toolsBtn.setAttribute('aria-expanded', 'false');
            }
            if (!e.target.closest('#bank-chap-new-wrap')) {
              document.getElementById('bank-chap-new-menu')?.classList.add('hidden');
            }
          });
        }
      })();
      document.getElementById('close-categories-btn').addEventListener('click', () => document.getElementById('categories-modal').classList.add('hidden'));
      document.getElementById('save-categories-btn').addEventListener('click', async () => {
        state.categories.levels = [0, 1, 2, 3].map((i) => document.getElementById(`cat-lvl-name-${i}`).value.trim() || DEFAULT_CATEGORIES.levels[i]);
        await saveCategoriesToDB();
        document.getElementById('categories-modal').classList.add('hidden');
        showToast('Categories saved');
      });

      [0, 1, 2, 3].forEach((lvl) => {
        document.getElementById(`cat-add-btn-${lvl}`).addEventListener('click', async () => {
          const inp = document.getElementById(`cat-add-${lvl}`), val = inp.value.trim();
          if (!val) return;
          const tree = state.categories.tree, sel = state.catEditorSel;
          if (lvl === 0) { if (!tree[val]) tree[val] = {}; sel.l0 = val; }
          else if (lvl === 1) { if (!sel.l0) return showToast('Add/select a Subject first.', 'info'); if (!tree[sel.l0][val]) tree[sel.l0][val] = {}; sel.l1 = val; }
          else if (lvl === 2) { if (!sel.l0 || !sel.l1) return showToast('Select Subject and Chapter first.', 'info'); if (!tree[sel.l0][sel.l1][val]) tree[sel.l0][sel.l1][val] = []; sel.l2 = val; }
          else if (lvl === 3) { if (!sel.l0 || !sel.l1 || !sel.l2) return showToast('Select Subject, Chapter, and Module first.', 'info'); if (!tree[sel.l0][sel.l1][sel.l2].includes(val)) tree[sel.l0][sel.l1][sel.l2].push(val); }
          inp.value = '';
          await saveCategoriesToDB();
          renderCategoryEditor();
        });
      });

      document.getElementById('categories-modal').addEventListener('click', async (e) => {
        const delBtn = e.target.closest('[data-cat-del]');
        if (delBtn) {
          e.stopPropagation();
          const lvl = parseInt(delBtn.dataset.catDel, 10), val = delBtn.dataset.val;
          const tree = state.categories.tree, sel = state.catEditorSel;
          if (lvl === 0) delete tree[val];
          else if (lvl === 1 && sel.l0) delete tree[sel.l0][val];
          else if (lvl === 2 && sel.l0 && sel.l1) delete tree[sel.l0][sel.l1][val];
          else if (lvl === 3 && sel.l0 && sel.l1 && sel.l2) tree[sel.l0][sel.l1][sel.l2] = tree[sel.l0][sel.l1][sel.l2].filter((x) => x !== val);
          await saveCategoriesToDB();
          renderCategoryEditor();
          return;
        }
        const selEl = e.target.closest('[data-cat-sel]');
        if (selEl) {
          const lvl = parseInt(selEl.dataset.catSel, 10);
          if (lvl === 0) state.catEditorSel.l0 = selEl.dataset.val;
          else if (lvl === 1) state.catEditorSel.l1 = selEl.dataset.val;
          else if (lvl === 2) state.catEditorSel.l2 = selEl.dataset.val;
          renderCategoryEditor();
        }
      });

      // Dual PDF uploads & switcher
      const qFileInp = document.getElementById('pdf-file-input');
      const sFileInp = document.getElementById('sol-viewer-file-input');
      const fFolderInp = document.getElementById('pdf-folder-input');
      const filterAndSortPdfs = (fileList) => Array.from(fileList || [])
        .filter((f) => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')))
        .sort((a, b) => (a.webkitRelativePath || a.name || '').localeCompare(b.webkitRelativePath || b.name || '', undefined, { numeric: true, sensitivity: 'base' }));

      qFileInp.addEventListener('change', (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 1) {
          handleFileUpload(files[0], 'questions');
        } else if (files.length > 1) {
          const pdfs = filterAndSortPdfs(files);
          if (pdfs.length > 1 && typeof window._efOpenBatchPdfQueue === 'function') {
            window._efOpenBatchPdfQueue(pdfs);
            showToast(`Opened Batch Queue with ${pdfs.length} PDFs!`, 'success');
          } else if (pdfs.length === 1) {
            handleFileUpload(pdfs[0], 'questions');
          } else {
            handleFileUpload(files[0], 'questions');
          }
        }
        e.target.value = '';
      });
      fFolderInp?.addEventListener('change', (e) => {
        const pdfs = filterAndSortPdfs(e.target.files);
        if (pdfs.length === 0) {
          showToast('No PDF files found in the selected folder.', 'info');
        } else if (pdfs.length === 1) {
          handleFileUpload(pdfs[0], 'questions');
        } else if (typeof window._efOpenBatchPdfQueue === 'function') {
          window._efOpenBatchPdfQueue(pdfs);
          showToast(`Opened Batch Queue with ${pdfs.length} PDFs from folder!`, 'success');
        }
        e.target.value = '';
      });
      sFileInp.addEventListener('change', (e) => { if (e.target.files?.[0]) handleFileUpload(e.target.files[0], 'solutions'); e.target.value = ''; });
      document.getElementById('trigger-upload-btn')?.addEventListener('click', () => qFileInp.click());
      document.getElementById('trigger-folder-btn')?.addEventListener('click', () => fFolderInp?.click());
      document.getElementById('view-doc-questions').addEventListener('click', () => switchActiveDoc('questions'));
      document.getElementById('view-doc-solutions').addEventListener('click', () => switchActiveDoc('solutions'));

      const dropzone = document.getElementById('pdf-dropzone');
      dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('ring-2', 'ring-blue-500'); });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('ring-2', 'ring-blue-500'));
      dropzone.addEventListener('drop', async (e) => {
        e.preventDefault(); dropzone.classList.remove('ring-2', 'ring-blue-500');
        window._efHidePdfDropOverlay?.();
        const dtItems = Array.from(e.dataTransfer?.items || []);
        const hasDir = dtItems.some((it) => {
          try { return typeof it.webkitGetAsEntry === 'function' && it.webkitGetAsEntry()?.isDirectory; } catch { return false; }
        });
        if ((hasDir || (e.dataTransfer?.files?.length || 0) > 1) && typeof window._efExtractDroppedPdfsRecursive === 'function') {
          e.stopPropagation();
          const pdfs = await window._efExtractDroppedPdfsRecursive(e.dataTransfer);
          if (pdfs.length === 0) {
            showToast('No PDF files found in the dropped folder/items.', 'info');
            return;
          }
          if (pdfs.length === 1) {
            handleFileUpload(pdfs[0], state.activeDocKey);
          } else if (typeof window._efOpenBatchPdfQueue === 'function') {
            window._efOpenBatchPdfQueue(pdfs);
            showToast(`Opened Batch Queue with ${pdfs.length} PDFs!`, 'success');
          }
          return;
        }
        if (e.dataTransfer?.files?.length > 1 && typeof window._efOpenBatchPdfQueue === 'function') {
          e.stopPropagation();
          window._efOpenBatchPdfQueue(e.dataTransfer.files);
        } else if (e.dataTransfer?.files?.[0]) {
          e.stopPropagation();
          handleFileUpload(e.dataTransfer.files[0], state.activeDocKey);
        }
      });

      document.getElementById('pdf-zoom-in').addEventListener('click', () => { state.zoom = Math.min(2.4, Math.round((state.zoom + 0.2) * 10) / 10); rebuildInfinitePdfStream(); });
      document.getElementById('pdf-zoom-out').addEventListener('click', () => { state.zoom = Math.max(0.6, Math.round((state.zoom - 0.2) * 10) / 10); rebuildInfinitePdfStream(); });
      document.getElementById('pdf-extract-text-btn').addEventListener('click', extractPdfPageText);

      // Mode & Right-pane tab toggles
      document.getElementById('one-click-offline-btn').addEventListener('click', runOneClickOfflineProcess);

      // Reset PDF2CBT button
      document.getElementById('reset-cropper-btn').addEventListener('click', () => {
        state.staged = [];
        state.batchReportArchive = [];
        if (state.batchSourceFiles instanceof Map) state.batchSourceFiles.clear();
        if (Array.isArray(window._efPipelineTimeline)) window._efPipelineTimeline.length = 0;
        clearSolutionsPdfSlot();
        document.getElementById('crop-next-qnum').value = '1';
        ['batch-cat-0', 'batch-cat-1', 'batch-cat-2', 'batch-cat-3'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        resetLineState();
        resetQuestionForm(false);
        setRightTab('staged');
        renderAllVisibleOverlays();
        renderStagedQueue();
        if (typeof pruneOrphanedPdfs === 'function') {
          pruneOrphanedPdfs().catch(() => {});
        }
        showToast('PDF2CBT reset (staged crops & Solutions PDF cleared)!', 'info');
      });

      // Live-sync Default Category Path edits to all currently Staged Questions!
      [
        { id: 'batch-cat-0', field: 'subject', allowEmpty: false },
        { id: 'batch-cat-1', field: 'topic', allowEmpty: true },
        { id: 'batch-cat-2', field: 'module', allowEmpty: true },
        { id: 'batch-cat-3', field: 'exercise', allowEmpty: true }
      ].forEach(({ id, field, allowEmpty }) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', () => {
          const val = el.value.trim();
          if (!val && !allowEmpty) return;
          if (state.staged.length > 0) {
            state.staged.forEach((s) => {
              if (field === 'exercise') {
                s.exercise = isSuppressedExercise(val) ? '-' : val;
              } else {
                s[field] = val || (field === 'subject' ? 'General' : '');
              }
            });
            renderStagedQueue();
          }
        });
      });
      document.getElementById('mode-manual-btn').addEventListener('click', () => setImportMode(state.importMode === 'manual' ? 'pdf' : 'manual'));
      document.getElementById('right-tab-staged').addEventListener('click', () => setRightTab('staged'));
      document.getElementById('right-tab-single').addEventListener('click', () => setRightTab('single'));

      document.getElementById('crop-mode-line').addEventListener('click', () => setCropMode('line'));
      document.getElementById('crop-mode-box').addEventListener('click', () => setCropMode('box'));
      document.getElementById('crop-mode-pattern').addEventListener('click', () => setCropMode('pattern'));
      document.getElementById('line-reset-btn').addEventListener('click', resetLineState);
      document.getElementById('line-skip-top-btn').addEventListener('click', () => { state.lineState.forceNewTop = true; updateLineStepHint(); renderLineGuides(); });
      document.getElementById('run-pattern-crop-btn').addEventListener('click', runPatternQuestionCrop);
      document.getElementById('snip-target-question').addEventListener('click', () => setSnipTarget('question'));
      document.getElementById('snip-target-paragraph').addEventListener('click', () => setSnipTarget('paragraph'));
      document.getElementById('snip-target-solution').addEventListener('click', () => setSnipTarget('solution'));

      setupDelegatedSnippingEvents();

      // Solution Matcher Modal (auto-uses already-loaded Solutions PDF without asking to re-upload)
      function syncSolMatcherModalUI() {
        const hasSol = !!(state.docs.solutions.pdfDoc || state.docs.solutions.imageLoaded);
        const banner = document.getElementById('sol-loaded-banner');
        const inputWrap = document.getElementById('sol-file-input-wrap');
        const nameEl = document.getElementById('sol-modal-loaded-name');
        if (hasSol) {
          nameEl.textContent = `${state.docs.solutions.name} (${state.docs.solutions.pageCount}p)`;
          banner.classList.remove('hidden');
          inputWrap.classList.add('hidden');
          if (state.solSourceMode === 'file') {
            document.getElementById('sol-pages-range').value = `1-${state.docs.solutions.pageCount}`;
          }
        } else {
          banner.classList.add('hidden');
          inputWrap.classList.remove('hidden');
        }
        const modeVal = document.getElementById('sol-parse-mode').value;
        document.getElementById('sol-detailed-opts').classList.toggle('hidden', modeVal !== 'detailed' && modeVal !== 'both');
        document.getElementById('sol-grid-combo-opts').classList.toggle('hidden', modeVal !== 'both');
        const qPages = state.docs.questions.pageCount;
        if (qPages > 0 && document.getElementById('sol-grid-source-type').value === 'questions-pdf') {
          document.getElementById('sol-grid-pages-range').value = `${qPages}-${qPages}`;
        }
      }

      const openSolMatcherModal = () => {
        document.getElementById('sol-status-msg').classList.add('hidden');
        document.getElementById('sol-parse-mode').value = 'auto';
        syncSolMatcherModalUI();
        const hwDocSel = document.getElementById('ocr-hw-key-doc');
        const hwPageInp = document.getElementById('ocr-hw-key-page');
        const hasSol = Boolean(state.docs.solutions?.pdfDoc);
        const defDoc = hasSol ? 'solutions' : 'questions';
        if (hwDocSel) hwDocSel.value = defDoc;
        if (hwPageInp) {
          const defMax = (defDoc === 'solutions' ? state.docs.solutions?.pageCount : state.docs.questions?.pageCount) || 1;
          hwPageInp.value = String(defMax);
        }
        document.getElementById('sol-matcher-modal').classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
      };
      document.getElementById('open-sol-matcher-btn').addEventListener('click', openSolMatcherModal);
      document.getElementById('menu-ocr-hw-key-btn')?.addEventListener('click', () => {
        document.getElementById('manual-pdf-tools-menu')?.classList.add('hidden');
        openSolMatcherModal();
        document.getElementById('ocr-hw-key-page')?.focus();
      });
      document.getElementById('ocr-hw-key-doc')?.addEventListener('change', (e) => {
        const docKey = e.target.value === 'solutions' ? 'solutions' : 'questions';
        const pCnt = (docKey === 'solutions' ? state.docs.solutions?.pageCount : state.docs.questions?.pageCount) || 1;
        const hwPageInp = document.getElementById('ocr-hw-key-page');
        if (hwPageInp) hwPageInp.value = String(pCnt);
      });
      document.getElementById('run-ocr-hw-key-btn')?.addEventListener('click', async () => {
        const btn = document.getElementById('run-ocr-hw-key-btn');
        const docKey = document.getElementById('ocr-hw-key-doc')?.value === 'solutions' ? 'solutions' : 'questions';
        const pageNum = parseInt(document.getElementById('ocr-hw-key-page')?.value || '1', 10) || 1;
        if (btn) btn.disabled = true;
        try {
          await window.ocrHandwrittenKeyPageWithAi?.({ docKey, pageNum });
        } finally {
          if (btn) btn.disabled = false;
        }
      });
      document.getElementById('sol-replace-pdf-btn').addEventListener('click', () => {
        document.getElementById('sol-file-input-wrap').classList.remove('hidden');
        document.getElementById('sol-pdf-input').click();
      });
      document.getElementById('close-sol-matcher-btn').addEventListener('click', () => document.getElementById('sol-matcher-modal').classList.add('hidden'));
      document.getElementById('cancel-sol-matcher-btn').addEventListener('click', () => document.getElementById('sol-matcher-modal').classList.add('hidden'));
      document.getElementById('sol-parse-mode').addEventListener('change', syncSolMatcherModalUI);
      document.getElementById('sol-grid-source-type').addEventListener('change', (e) => {
        const isExtra = e.target.value === 'extra-pdf';
        document.getElementById('sol-grid-extra-wrap').classList.toggle('hidden', !isExtra);
        if (!isExtra && state.docs.questions.pageCount > 0) {
          document.getElementById('sol-grid-pages-range').value = `${state.docs.questions.pageCount}-${state.docs.questions.pageCount}`;
        } else if (isExtra && state.extraGridPdfDoc) {
          document.getElementById('sol-grid-pages-range').value = `1-${state.extraGridPdfDoc.numPages}`;
        }
      });
      document.getElementById('sol-grid-extra-input').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file || !window.pdfjsLib) return;
        try {
          const buf = await file.arrayBuffer();
          const pdfDoc = await window.pdfjsLib.getDocument({ data: buf }).promise;
          state.extraGridPdfDoc = pdfDoc;
          document.getElementById('sol-grid-extra-name').textContent = `Loaded: ${file.name} (${pdfDoc.numPages}p)`;
          document.getElementById('sol-grid-pages-range').value = `1-${pdfDoc.numPages}`;
        } catch {
          showToast('Could not read Answer Key Grid PDF.', 'error');
        }
      });
      document.getElementById('sol-src-main-btn').addEventListener('click', () => {
        state.solSourceMode = 'main';
        document.getElementById('sol-src-main-btn').className = 'flex-1 py-2 px-3 rounded-xl border-2 border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold';
        document.getElementById('sol-src-file-btn').className = 'flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium';
        document.getElementById('sol-upload-box').classList.add('hidden');
        if (state.docs.questions.pageCount > 0) {
          document.getElementById('sol-pages-range').value = `${state.docs.questions.pageCount}-${state.docs.questions.pageCount}`;
        }
      });
      document.getElementById('sol-src-file-btn').addEventListener('click', () => {
        state.solSourceMode = 'file';
        document.getElementById('sol-src-file-btn').className = 'flex-1 py-2 px-3 rounded-xl border-2 border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold';
        document.getElementById('sol-src-main-btn').className = 'flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium';
        document.getElementById('sol-upload-box').classList.remove('hidden');
        syncSolMatcherModalUI();
      });
      document.getElementById('sol-pdf-input').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
          state.extraSolutionFiles = files.slice(1);
          await handleFileUpload(files[0], 'solutions');
          syncSolMatcherModalUI();
          if (files.length > 1) {
            showToast(`Loaded ${files.length} Solution/Key PDFs — all ${files.length} will be matched automatically!`, 'info');
          }
        }
      });
      document.getElementById('run-sol-matcher-btn').addEventListener('click', runAutoMatchSolutions);

      // One-Click AI Processor Modal (auto-restocks working models from user's saved key)
      document.getElementById('open-ai-extract-btn').addEventListener('click', () => {
        if (state.docs.questions.pageCount > 0) document.getElementById('ai-pages-range').value = `1-${state.docs.questions.pageCount}`;
        document.getElementById('ai-error-msg').classList.add('hidden');
        document.getElementById('ai-extract-modal').classList.remove('hidden');
        if (typeof window.refreshAiModalModeUI === 'function') {
          const audit = typeof window.auditStagedIssues === 'function' ? window.auditStagedIssues() : { totalIssues: 0 };
          window.refreshAiModalModeUI((state.staged.length > 0 && audit.totalIssues > 0) ? 'repair' : 'scan');
        }
        if (document.getElementById('ai-api-key').value.trim()) fetchAvailableGeminiModels(true);
        if (window.lucide) lucide.createIcons();
      });
      document.getElementById('close-ai-modal-btn').addEventListener('click', () => document.getElementById('ai-extract-modal').classList.add('hidden'));
      document.getElementById('cancel-ai-modal-btn').addEventListener('click', () => document.getElementById('ai-extract-modal').classList.add('hidden'));
      document.getElementById('ai-model').addEventListener('change', async (e) => {
        document.getElementById('ai-custom-model').classList.toggle('hidden', e.target.value !== 'custom');
        if (e.target.value !== 'custom') {
          state.savedGeminiModel = e.target.value;
          await idbPut('meta', { key: 'gemini_model', value: e.target.value });
        }
      });
      document.getElementById('ai-api-key').addEventListener('input', (e) => {
        const val = e.target.value.trim();
        state.savedGeminiApiKey = val;
        if (val.length >= 25 && document.getElementById('ai-remember-key')?.checked) persistApiKey(val);
      });
      document.getElementById('ai-api-key').addEventListener('change', (e) => {
        const val = e.target.value.trim();
        state.savedGeminiApiKey = val;
        if (document.getElementById('ai-remember-key')?.checked && val) persistApiKey(val);
        if (val.length >= 25) fetchAvailableGeminiModels(true);
      });
      document.getElementById('ai-remember-key')?.addEventListener('change', async (e) => {
        const val = (document.getElementById('ai-api-key')?.value || '').trim();
        const cb2 = document.getElementById('setup-ai-remember-key');
        if (cb2) cb2.checked = e.target.checked;
        if (e.target.checked) {
          if (val) {
            await persistApiKey(val, { force: true });
            showToast('API key saved locally on this device only.', 'success');
          }
        } else {
          await clearPersistedApiKey();
          showToast('API key removed from local storage (active for this session only).', 'info');
        }
        if (typeof syncSettingsApiKeyUI === 'function') syncSettingsApiKeyUI();
      });
      document.getElementById('ai-fetch-models-btn').addEventListener('click', () => fetchAvailableGeminiModels(false));
      document.getElementById('run-ai-extract-btn').addEventListener('click', runOneClickAiProcess);
      document.getElementById('close-verify-sol-pdf-btn').addEventListener('click', () => {
        state.pdfModalToken++;
        document.getElementById('verify-sol-pdf-modal').classList.add('hidden');
      });
      document.getElementById('res-verify-sol-btn').addEventListener('click', () => {
        const firstItem = state.cbtViewingResult?.items?.[0];
        const q = firstItem ? state.questions.find((x) => x.id === firstItem.questionId) : null;
        openSolutionPdfModal(q);
      });

      // PDF Splicer Modal events
      document.getElementById('open-pdf-merger-btn').addEventListener('click', () => {
        document.getElementById('merger-add-loaded-q-btn').classList.toggle('hidden', !state.docs.questions.pdfDoc);
        document.getElementById('merger-add-loaded-s-btn').classList.toggle('hidden', !state.docs.solutions.pdfDoc);
        renderMergerList();
        document.getElementById('pdf-merger-modal').classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
      });
      document.getElementById('close-pdf-merger-btn').addEventListener('click', () => document.getElementById('pdf-merger-modal').classList.add('hidden'));
      document.getElementById('merger-file-input').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        for (const f of files) {
          const buf = await f.arrayBuffer();
          await addPdfToMerger(f.name, new Uint8Array(buf));
        }
        e.target.value = '';
      });
      document.getElementById('merger-add-loaded-q-btn').addEventListener('click', async () => {
        if (!state.docs.questions.pdfDoc) return;
        const bytes = await state.docs.questions.pdfDoc.getData();
        await addPdfToMerger(state.docs.questions.name || 'Questions.pdf', bytes);
      });
      document.getElementById('merger-add-loaded-s-btn').addEventListener('click', async () => {
        if (!state.docs.solutions.pdfDoc) return;
        const bytes = await state.docs.solutions.pdfDoc.getData();
        await addPdfToMerger(state.docs.solutions.name || 'Solutions.pdf', bytes);
      });
      document.getElementById('merger-clear-btn').addEventListener('click', () => {
        mergerState.files = [];
        renderMergerList();
      });
      document.getElementById('merger-download-btn').addEventListener('click', () => executePdfMerge('download'));
      document.getElementById('merger-load-q-btn').addEventListener('click', () => executePdfMerge('questions'));
      document.getElementById('merger-load-s-btn').addEventListener('click', () => executePdfMerge('solutions'));

      document.getElementById('open-pdf-splicer-btn').addEventListener('click', openPdfSplicerModal);
      document.getElementById('close-pdf-splicer-btn').addEventListener('click', () => document.getElementById('pdf-splicer-modal').classList.add('hidden'));
      document.getElementById('cancel-pdf-splicer-btn').addEventListener('click', () => document.getElementById('pdf-splicer-modal').classList.add('hidden'));
      document.getElementById('splicer-file-input').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const buf = await file.arrayBuffer();
        await initSplicerFromBytes(new Uint8Array(buf), file.name);
        e.target.value = '';
      });
      document.getElementById('splicer-split-slider').addEventListener('input', (e) => applySplicerSplitPoint(e.target.value));
      document.getElementById('splicer-split-num').addEventListener('change', (e) => applySplicerSplitPoint(e.target.value));
      document.getElementById('splicer-q-range').addEventListener('change', () => updateSplicerRangesAndPreviews(false));
      document.getElementById('splicer-s-range').addEventListener('change', () => updateSplicerRangesAndPreviews(false));
      document.getElementById('splicer-q-prev').addEventListener('click', () => { if (splicerState.qIdx > 0) { splicerState.qIdx--; renderSplicerHalf('q'); } });
      document.getElementById('splicer-q-next').addEventListener('click', () => { if (splicerState.qIdx < splicerState.qPages.length - 1) { splicerState.qIdx++; renderSplicerHalf('q'); } });
      document.getElementById('splicer-s-prev').addEventListener('click', () => { if (splicerState.sIdx > 0) { splicerState.sIdx--; renderSplicerHalf('s'); } });
      document.getElementById('splicer-s-next').addEventListener('click', () => { if (splicerState.sIdx < splicerState.sPages.length - 1) { splicerState.sIdx++; renderSplicerHalf('s'); } });
      document.getElementById('pdf-splicer-modal').addEventListener('click', (e) => {
        const pill = e.target.closest('[data-splicer-pill]');
        if (!pill) return;
        const side = pill.dataset.splicerPill;
        const idx = parseInt(pill.dataset.idx, 10) || 0;
        if (side === 'q') { splicerState.qIdx = idx; renderSplicerHalf('q'); }
        else { splicerState.sIdx = idx; renderSplicerHalf('s'); }
      });
      document.getElementById('splicer-apply-btn').addEventListener('click', applyPdfSplice);

      // Staged Queue actions
      document.getElementById('staged-list').addEventListener('click', async (e) => {
        const toggleSolBtn = e.target.closest('[data-staged-toggle-sol]');
        if (toggleSolBtn) {
          const qNum = parseInt(toggleSolBtn.dataset.stagedToggleSol, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) { item._solOpen = !item._solOpen; renderStagedQueue(); }
          return;
        }
        const cropParaBtn = e.target.closest('[data-staged-crop-para]');
        if (cropParaBtn) {
          const qNum = parseInt(cropParaBtn.dataset.stagedCropPara, 10);
          const nextExists = state.staged.some((s) => s.qNum === qNum + 1);
          document.getElementById('para-target-qnums').value = nextExists ? `${qNum}-${qNum + 1}` : `${qNum}`;
          if (state.docs.questions.pdfDoc || state.docs.questions.imageLoaded) {
            await switchActiveDoc('questions');
          }
          setSnipTarget('paragraph');
          setCropMode('box');
          showToast(`Draw a box around the Paragraph on the left — it will pair with Q#s "${document.getElementById('para-target-qnums').value}" (editable above)!`, 'info');
          return;
        }
        const shareParaBtn = e.target.closest('[data-staged-share-para]');
        if (shareParaBtn) {
          const qNum = parseInt(shareParaBtn.dataset.stagedSharePara, 10);
          const srcItem = state.staged.find((s) => s.qNum === qNum);
          if (srcItem && (srcItem.paragraphImageDataUrl || srcItem.paragraphText)) {
            const suggested = `${qNum}-${qNum + 1}`;
            const rangeInput = window.prompt('Enter the staged Q#s to bundle this paragraph with (e.g. 17-18 or 19,20,21):', suggested);
            if (rangeInput && rangeInput.trim()) {
              const maxQ = Math.max(200, state.staged.reduce((m, s) => Math.max(m, s.qNum), 1));
              const targets = parsePageRange(rangeInput.trim(), maxQ);
              let count = 0;
              for (const tNum of targets) {
                const targetItem = state.staged.find((s) => s.qNum === tNum);
                if (targetItem) {
                  targetItem.type = (targetItem.type === 'Numerical' || targetItem.type === 'Subjective') ? targetItem.type : (targetItem.type === 'Multiple Correct' || targetItem.type === 'Paragraph (Multiple Correct)' ? 'Paragraph (Multiple Correct)' : 'Paragraph (Single Correct)');
                  targetItem.paragraphTitle = srcItem.paragraphTitle || `Para Q${targets[0]}-${targets[targets.length - 1]}`;
                  targetItem.paragraphText = srcItem.paragraphText || '';
                  targetItem.paragraphImageDataUrl = srcItem.paragraphImageDataUrl || '';
                  count++;
                }
              }
              renderStagedQueue();
              showToast(`Paired paragraph with ${count} staged question(s)!`);
            }
          }
          return;
        }
        const delParaBtn = e.target.closest('[data-staged-del-para]');
        if (delParaBtn) {
          const qNum = parseInt(delParaBtn.dataset.stagedDelPara, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) {
            item.paragraphTitle = '';
            item.paragraphText = '';
            item.paragraphImageDataUrl = '';
            if (isParagraphType(item.type)) item.type = item.type === 'Paragraph (Multiple Correct)' ? 'Multiple Correct' : 'MCQ';
            item.overlays = (item.overlays || []).filter((o) => o.target !== 'paragraph');
            renderAllVisibleOverlays();
            renderStagedQueue();
          }
          return;
        }
        const cropSolBtn = e.target.closest('[data-staged-crop-sol]');
        if (cropSolBtn) {
          const qNum = parseInt(cropSolBtn.dataset.stagedCropSol, 10);
          document.getElementById('crop-next-qnum').value = String(qNum);
          if (state.docs.solutions.pdfDoc || state.docs.solutions.imageLoaded) {
            await switchActiveDoc('solutions');
          } else {
            setSnipTarget('solution');
          }
          setCropMode('box');
          showToast(`Draw a box around the answer/solution for Q${qNum} to bundle it!`, 'info');
          return;
        }
        const keyBtn = e.target.closest('[data-staged-key]');
        if (keyBtn) {
          const qNum = parseInt(keyBtn.dataset.stagedKey, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) {
            const letter = keyBtn.dataset.val;
            if (item.type === 'Multiple Correct' || item.type === 'Paragraph (Multiple Correct)') {
              const cur = new Set(normalizeMultiCorrect(item.correctAnswer).split(',').filter(Boolean));
              if (cur.has(letter)) cur.delete(letter);
              else cur.add(letter);
              item.correctAnswer = Array.from(cur).sort().join(',');
            } else {
              item.correctAnswer = letter;
            }
            renderStagedQueue();
          }
          return;
        }
        const typeBtn = e.target.closest('[data-staged-type]');
        if (typeBtn) {
          const qNum = parseInt(typeBtn.dataset.stagedType, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) {
            const order = ['MCQ', 'Multiple Correct', 'Matrix Match', 'Paragraph (Single Correct)', 'Paragraph (Multiple Correct)', 'Numerical', 'Subjective'];
            item.type = order[(order.indexOf(item.type) + 1) % order.length];
            if (item.type === 'Subjective') {
              item.correctAnswer = '';
            }
            renderStagedQueue();
          }
          return;
        }
        const nudgeBtn = e.target.closest('[data-staged-nudge]');
        if (nudgeBtn) {
          const qNum = parseInt(nudgeBtn.dataset.stagedNudge, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) recropStagedOverlayFromPdf(item, nudgeBtn.dataset.edge, parseFloat(nudgeBtn.dataset.delta));
          return;
        }
        const recropBtn = e.target.closest('[data-staged-recrop]');
        if (recropBtn) {
          const qNum = parseInt(recropBtn.dataset.stagedRecrop, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) {
            state.recropStagedTarget = { qNum: item.qNum, target: 'question' };
            state.practiceRecropTarget = null;
            state.snipTarget = 'question';
            if (state.cropMode === 'pattern') setCropMode('line');
            state.lineState.top = null;
            state.lineState.topPage = null;
            state.lineState.forceNewTop = false;
            sanitizeLineState();
            updateLineStepHint();
            renderLineGuides();
            if (typeof updateSnipTargetUI === 'function') updateSnipTargetUI();
            updateRecropBanner();
            (async () => {
              if (state.activeDocKey !== 'questions') await switchActiveDoc('questions');
              const pg = item.pageNum || 1;
              await scrollPdfToPage(pg);
              highlightStagedOverlay(item.qNum, 'question', pg, 4500);
              renderLineGuides();
            })();
            showToast(`Draw a new Line or Box crop on Page ${item.pageNum || 1} to replace Q${item.qNum}`);
          }
          return;
        }
        const repStagedBtn = e.target.closest('[data-staged-report]');
        if (repStagedBtn) {
          const qNum = parseInt(repStagedBtn.dataset.stagedReport, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) {
            openReportIssueModal(!hasStagedAnswer(item) ? 'Missing or Wrong Answer Key' : 'Question Cropping / Split Error', {
              kind: 'staged_question',
              label: `Staged Q${item.qNum} (${item.sourcePdfName || state.docs.questions.name || 'PDF'}, p.${item.pageNum || 1})`,
              affectedLabel: `Q${item.qNum} (Orig #${item.origQNum || item.qNum}, p.${item.pageNum || 1})`,
              qNum: item.qNum,
              origQNum: item.origQNum,
              pageNum: item.pageNum,
              sourcePdfName: item.sourcePdfName || state.docs.questions.name || '',
              testGroup: item.testGroup || '',
              section: item.section || '',
              faultReasons: item.faultReasons || []
            });
          }
          return;
        }
        const editFormBtn = e.target.closest('[data-staged-edit-form]');
        if (editFormBtn) {
          loadStagedIntoForm(parseInt(editFormBtn.dataset.stagedEditForm, 10));
          return;
        }
        const editBtn = e.target.closest('[data-staged-edit]');
        if (editBtn) {
          const qNum = parseInt(editBtn.dataset.stagedEdit, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) {
            item._editBoxOpen = !item._editBoxOpen;
            renderStagedQueue();
            if (item._editBoxOpen && item.pageNum) {
              if (state.activeDocKey !== 'questions') switchActiveDoc('questions');
              setTimeout(() => scrollPdfToPage(item.pageNum), 60);
            }
          }
          return;
        }
        const delBtn = e.target.closest('[data-staged-del]');
        if (delBtn) {
          const qNum = parseInt(delBtn.dataset.stagedDel, 10);
          const delItem = state.staged.find((s) => s.qNum === qNum);
          if (delItem) {
            state.lastDeletedStagedMeta = {
              qNum: delItem.qNum,
              origQNum: delItem.origQNum,
              testGroup: delItem.testGroup || '',
              section: delItem.section || '',
              pageNum: delItem.pageNum
            };
          }
          state.staged = state.staged.filter((s) => s.qNum !== qNum);
          renumberStagedQuestions();
        }
      });
      const recropCancelBtn = document.getElementById('recrop-banner-cancel-btn');
      if (recropCancelBtn) {
        recropCancelBtn.addEventListener('click', () => {
          const pt = state.practiceRecropTarget;
          state.recropStagedTarget = null;
          if (pt) {
            returnFromPracticeRecrop(pt);
          } else {
            state.practiceRecropTarget = null;
            updateRecropBanner();
          }
          showToast('Re-crop cancelled', 'info');
        });
      }
      const stagedListEl = document.getElementById('staged-list');
      stagedListEl.addEventListener('change', (e) => {
        const qEdit = e.target.closest('[data-staged-qnum-edit]');
        if (!qEdit) return;
        const oldQ = parseInt(qEdit.dataset.stagedQnumEdit, 10);
        const newQ = parseInt(qEdit.value, 10);
        if (Number.isNaN(newQ) || newQ < 1 || newQ === oldQ) {
          qEdit.value = String(oldQ);
          return;
        }
        const oldIdx = state.staged.findIndex((s) => s.qNum === oldQ);
        if (oldIdx === -1) return;
        const [item] = state.staged.splice(oldIdx, 1);
        const targetIdx = Math.min(state.staged.length, Math.max(0, newQ - 1));
        const neighbor = state.staged[targetIdx] || state.staged[targetIdx - 1];
        if (neighbor) {
          if (neighbor.testGroup) item.testGroup = neighbor.testGroup;
          if (!item.section && neighbor.section) item.section = neighbor.section;
        }
        state.staged.splice(targetIdx, 0, item);
        renumberStagedQuestions();
        showToast(`Moved Q${oldQ} → Q${targetIdx + 1}${item.testGroup ? ` (${item.testGroup})` : ''}`);
      });

      let dragSrcQNum = null;
      stagedListEl.addEventListener('dragstart', (e) => {
        const card = e.target.closest('[data-staged-card]');
        if (!card || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        dragSrcQNum = parseInt(card.dataset.stagedCard, 10);
        card.classList.add('opacity-50');
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      });
      stagedListEl.addEventListener('dragend', (e) => {
        const card = e.target.closest('[data-staged-card]');
        if (card) card.classList.remove('opacity-50');
        stagedListEl.querySelectorAll('.staged-card').forEach((c) => c.classList.remove('ring-2', 'ring-blue-500'));
        dragSrcQNum = null;
      });
      stagedListEl.addEventListener('dragover', (e) => {
        if (dragSrcQNum === null) return;
        e.preventDefault();
        const card = e.target.closest('[data-staged-card]');
        stagedListEl.querySelectorAll('.staged-card').forEach((c) => c.classList.remove('ring-2', 'ring-blue-500'));
        if (card && parseInt(card.dataset.stagedCard, 10) !== dragSrcQNum) {
          card.classList.add('ring-2', 'ring-blue-500');
        }
      });
      stagedListEl.addEventListener('drop', (e) => {
        if (dragSrcQNum === null) return;
        e.preventDefault();
        const targetCard = e.target.closest('[data-staged-card]');
        if (!targetCard) return;
        const targetQNum = parseInt(targetCard.dataset.stagedCard, 10);
        if (targetQNum === dragSrcQNum) return;
        const fromIdx = state.staged.findIndex((s) => s.qNum === dragSrcQNum);
        const toIdx = state.staged.findIndex((s) => s.qNum === targetQNum);
        if (fromIdx === -1 || toIdx === -1) return;
        const [moved] = state.staged.splice(fromIdx, 1);
        state.staged.splice(toIdx, 0, moved);
        // Sequentially renumber 1..N in the new order
        state.staged.forEach((s, idx) => {
          s.qNum = idx + 1;
          if (!s.section) s.origQNum = idx + 1;
        });
        document.getElementById('crop-next-qnum').value = String(state.staged.length + 1);
        dragSrcQNum = null;
        renderAllVisibleOverlays();
        renderStagedQueue();
        showToast('Reordered & renumbered staged questions!');
      });

      stagedListEl.addEventListener('input', (e) => {
        const numInp = e.target.closest('[data-staged-num]');
        if (numInp) {
          const qNum = parseInt(numInp.dataset.stagedNum, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) item.correctAnswer = numInp.value;
          return;
        }
        const solTa = e.target.closest('[data-staged-sol]');
        if (solTa) {
          const qNum = parseInt(solTa.dataset.stagedSol, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          if (item) item.solution = solTa.value;
        }
      });

      document.getElementById('staged-filter-missing-btn')?.addEventListener('click', () => {
        const missingCount = state.staged.filter((it) => !hasStagedAnswer(it)).length;
        if (missingCount === 0) {
          state.stagedFilterMissingOnly = false;
          state.stagedFilterTestGroup = '';
          showToast('All staged questions already have answer keys!', 'info');
        } else {
          state.stagedFilterMissingOnly = !state.stagedFilterMissingOnly;
          if (!state.stagedFilterMissingOnly) state.stagedFilterTestGroup = '';
        }
        renderStagedQueue();
        document.getElementById('staged-list')?.scrollTo({ top: 0, behavior: 'smooth' });
      });

      document.getElementById('staged-open-report-btn')?.addEventListener('click', () => openReportIssueModal('Question Cropping / Split Error'));
      const closeReportModal = () => {
        clearReportScreenshots();
        document.getElementById('report-issue-modal')?.classList.add('hidden');
      };
      document.getElementById('report-modal-x')?.addEventListener('click', closeReportModal);
      document.getElementById('report-modal-cancel')?.addEventListener('click', closeReportModal);
      document.getElementById('report-add-screenshots-btn')?.addEventListener('click', () => document.getElementById('report-screenshots-input')?.click());
      document.getElementById('report-screenshots-input')?.addEventListener('change', async (e) => {
        await addReportScreenshotFiles(e.target.files);
        e.target.value = '';
      });
      document.addEventListener('paste', async (e) => {
        const modal = document.getElementById('report-issue-modal');
        if (!modal || modal.classList.contains('hidden')) return;
        const items = Array.from(e.clipboardData?.items || []);
        const imgFiles = items.filter((it) => it.type && it.type.startsWith('image/')).map((it) => it.getAsFile()).filter(Boolean);
        if (imgFiles.length > 0) {
          e.preventDefault();
          await addReportScreenshotFiles(imgFiles);
        }
      });
      document.getElementById('report-modal-download-btn')?.addEventListener('click', () => submitDeveloperIssueReport('download'));
      document.getElementById('report-modal-send-btn')?.addEventListener('click', () => submitDeveloperIssueReport('upload'));

      document.getElementById('clear-staged-btn').addEventListener('click', () => {
        state.staged = [];
        document.getElementById('crop-next-qnum').value = '1';
        renderAllVisibleOverlays();
        renderStagedQueue();
      });

      document.getElementById('save-all-staged-btn').addEventListener('click', async () => {
        if (state.staged.length === 0) return;
        const hasBatchFaults = state.staged.some((it) => it && it.isBatchFault);
        if (hasBatchFaults) {
          const readyFaults = state.staged.filter(hasStagedAnswer);
          const stillUnanswered = state.staged.filter((it) => !hasStagedAnswer(it));
          if (readyFaults.length === 0) {
            state.stagedFilterMissingOnly = true;
            renderStagedQueue();
            showToast(`None of the ${stillUnanswered.length} staged fault(s) have an answer yet — fix the red cards first!`, 'error');
            return;
          }
          let savedFaults = 0;
          const nowTs = Date.now();
          for (let i = 0; i < readyFaults.length; i++) {
            const it = readyFaults[i];
            const qid = 'q_' + (nowTs + i) + '_' + it.qNum + '_' + Math.random().toString(36).slice(2, 5);
            const defMark = getDefaultMarkingForQuestionType(it);
            const toTest = it.batchDestMode === 'test' && it.type !== 'Subjective' && Boolean(it.batchTargetTestId);
            await saveQuestionToDB({
              id: qid,
              subject: it.subject || 'Physics',
              topic: it.topic || '',
              module: it.module || '',
              exercise: it.exercise || '',
              qNum: it.origQNum || it.qNum || (i + 1),
              isTestOnly: toTest,
              savedTestId: toTest ? it.batchTargetTestId : '',
              difficulty: it.difficulty || 'Medium',
              type: it.type || 'MCQ',
              text: it.text || '',
              imageDataUrl: it.imageDataUrl || '',
              paragraphTitle: it.paragraphTitle || '',
              paragraphText: it.paragraphText || '',
              paragraphImageDataUrl: it.paragraphImageDataUrl || '',
              options: it.options || ['', '', '', ''],
              correctAnswer: it.correctAnswer || '',
              solution: it.solution || '',
              solutionImageDataUrl: it.solutionImageDataUrl || '',
              answerKeyImageDataUrl: it.answerKeyImageDataUrl || '',
              sourcePdf: it.sourcePdfName || 'Batch Import',
              sourcePdfId: '',
              solutionPdfId: '',
              pageNum: it.pageNum || 1,
              solutionPageNum: it.solutionPageNum || 0,
              section: it.section || '',
              sectionLabel: shortSectionLabel(it.section) || '',
              posMarks: defMark.pos,
              negMarks: defMark.neg,
              partialMarking: defMark.partialMarking,
              folderId: '',
              bookName: '',
              bookmarked: false,
              stats: { attempts: 0, correct: 0 },
              createdAt: nowTs + i
            });
            if (toTest) {
              const tObj = state.savedTests.find((t) => t.id === it.batchTargetTestId);
              if (tObj) {
                if (!Array.isArray(tObj.questionIds)) tObj.questionIds = [];
                tObj.questionIds.push(qid);
                tObj.durationMin = Math.max(1, Math.round(tObj.questionIds.length * state.testMinsPerQ));
              }
            }
            savedFaults++;
          }
          persistSavedTests();
          state.staged = stillUnanswered;
          if (stillUnanswered.length === 0) {
            state.stagedFilterMissingOnly = false;
            state.stagedFilterPdf = '';
          }
          renderStagedQueue();
          refreshGlobalCountsAndSelects();
          renderBank();
          renderTestsHub();
          showToast(`Saved ${savedFaults} fixed question(s) into their target test/bank${stillUnanswered.length ? ` (${stillUnanswered.length} remaining)` : '!'}`);
          return;
        }
        const isMockTestMode = state.pdfSaveMode === 'test';
        const allGroups = isMockTestMode ? getStagedTestGroups(state.staged) : [];
        const doMultiSplit = isMockTestMode && allGroups.length >= 2 && Boolean(document.getElementById('pdf-multitest-split-chk')?.checked);
        let readyToSave = [];
        let remainingAfterSave = [];
        let splitGroups = [];
        let incompleteTestCount = 0;

        if (isMockTestMode && doMultiSplit) {
          // Only save tests where 100% of that test's questions have answers; keep incomplete tests intact in Staged Crops!
          splitGroups = allGroups.filter((g) => g.items.every(hasStagedAnswer));
          const incompleteGroups = allGroups.filter((g) => !g.items.every(hasStagedAnswer));
          incompleteTestCount = incompleteGroups.length;
          if (splitGroups.length === 0) {
            const missCnt = state.staged.filter((it) => !hasStagedAnswer(it)).length;
            state.stagedFilterMissingOnly = true;
            state.stagedFilterTestGroup = '';
            renderStagedQueue();
            document.getElementById('staged-list')?.scrollTo({ top: 0, behavior: 'smooth' });
            showToast(`None of the ${allGroups.length} tests are complete (${missCnt} missing key(s)). Fix the red cards first!`, 'error');
            return;
          }
          const savedQNumSet = new Set(splitGroups.flatMap((g) => g.items.map((it) => it.qNum)));
          readyToSave = state.staged.filter((it) => savedQNumSet.has(it.qNum));
          remainingAfterSave = state.staged.filter((it) => !savedQNumSet.has(it.qNum));
        } else if (isMockTestMode) {
          const missingAns = state.staged.filter((it) => !hasStagedAnswer(it));
          if (missingAns.length > 0) {
            state.stagedFilterMissingOnly = true;
            state.stagedFilterTestGroup = '';
            renderStagedQueue();
            document.getElementById('staged-list')?.scrollTo({ top: 0, behavior: 'smooth' });
            showToast(`Cannot save Mock Test: ${missingAns.length} question(s) still have No Answer. Fix all red cards first!`, 'error');
            return;
          }
          readyToSave = [...state.staged];
          remainingAfterSave = [];
        } else {
          readyToSave = state.staged.filter(hasStagedAnswer);
          remainingAfterSave = state.staged.filter((it) => !hasStagedAnswer(it));
          if (readyToSave.length === 0) {
            showToast(`None of the ${remainingAfterSave.length} staged question(s) have an answer yet — fix the red cards first!`, 'error');
            return;
          }
        }
        const missingAns = remainingAfterSave;
        const testCat = document.getElementById('pdf-test-cat')?.value || 'chapter';
        const posM = parseFloat(document.getElementById('pdf-test-pos')?.value) || 4;
        const negM = Math.max(0, parseFloat(document.getElementById('pdf-test-neg')?.value) || 1);
        const syl = (document.getElementById('pdf-test-syllabus')?.value || '').trim();
        const sylAtt = state.pendingTestSyllabusAttachment ? { ...state.pendingTestSyllabusAttachment } : null;
        const subjVal = (document.getElementById('batch-cat-0')?.value || readyToSave[0]?.subject || 'General').trim();
        const chapVal = (document.getElementById('batch-cat-1')?.value || readyToSave[0]?.topic || '').trim();
        const modVal = (document.getElementById('batch-cat-2')?.value || readyToSave[0]?.module || '').trim();
        const exRaw = (document.getElementById('batch-cat-3')?.value || '').trim();
        const exVal = isSuppressedExercise(exRaw) ? '' : exRaw;

        let targetBookFolderId = '';
        let targetBookName = '';
        const buildQuestionRecord = (item, qid, assignedTestId, idxOrder) => {
          const secKey = normalizeSectionName(item.section) || item.section;
          const detectedSec = state.detectedTestMeta?.sectionSchemes?.[secKey];
          const defMark = getDefaultMarkingForQuestionType(item);
          const resolvedPos = (detectedSec && typeof detectedSec.pos === 'number') ? detectedSec.pos : defMark.pos;
          const resolvedNeg = (detectedSec && typeof detectedSec.neg === 'number') ? detectedSec.neg : defMark.neg;
          const resolvedPartial = detectedSec && typeof detectedSec.partialMarking === 'boolean'
            ? detectedSec.partialMarking
            : defMark.partialMarking;
          return {
            id: qid,
            subject: item.subject || subjVal || 'General',
            topic: item.topic || chapVal || '',
            module: item.module || modVal || '',
            exercise: window.resolveExerciseLabelForBank(item, exVal, false),
            qNum: item.qNum || (idxOrder + 1),
            isTestOnly: isMockTestMode,
            savedTestId: assignedTestId,
            difficulty: item.difficulty || 'Medium', type: item.type || 'MCQ', text: item.text || '',
            imageDataUrl: item.imageDataUrl || '',
            paragraphTitle: item.paragraphTitle || '', paragraphText: item.paragraphText || '', paragraphImageDataUrl: item.paragraphImageDataUrl || '',
            options: item.options || ['', '', '', ''],
            correctAnswer: item.correctAnswer || '',
            solution: item.solution || '', solutionImageDataUrl: item.solutionImageDataUrl || '', solutionCropRect: item.solutionCropRect || null, answerKeyImageDataUrl: item.answerKeyImageDataUrl || '',
            sourcePdf: state.docs.questions.name || 'PDF Import', sourcePdfName: state.docs.questions.name || 'PDF Import', sourcePdfId: state.docs.questions.dbPdfId || '', solutionPdfId: state.docs.solutions.dbPdfId || '', pageNum: item.pageNum || 1, solutionPageNum: item.solutionPageNum || (item.solutionCropRect ? (item.pageNum || 1) : 0), origQNum: item.origQNum || item.qNum || (idxOrder + 1), cropRect: item.cropRect || (item.overlays?.[0] ? { l: item.overlays[0].l, r: item.overlays[0].r, t: item.overlays[0].t, b: item.overlays[0].b } : null),
            continuationRect: item.continuationRect || ((() => { const co = Array.isArray(item.overlays) ? item.overlays.find((o) => o && o.isContinuation) : null; return co ? { l: co.l, r: co.r, t: co.t, b: co.b } : null; })()),
            continuationPage: item.continuationPage || ((() => { const co = Array.isArray(item.overlays) ? item.overlays.find((o) => o && o.isContinuation) : null; return co ? (co.page || item.pageNum || 1) : 0; })()),
            section: item.section || '',
            sectionLabel: (detectedSec?.label) || shortSectionLabel(item.section) || '',
            posMarks: resolvedPos,
            negMarks: resolvedNeg,
            partialMarking: resolvedPartial,
            folderId: targetBookFolderId || item.folderId || '',
            folderIds: targetBookFolderId
              ? [targetBookFolderId]
              : (Array.isArray(item.folderIds) ? [...item.folderIds] : (item.folderId ? [item.folderId] : [])),
            bookName: targetBookName || item.bookName || '',
            bookOnly: Boolean(targetBookFolderId || targetBookName || item.bookName),
            collection: item.collection || '',
            extraImages: Array.isArray(item.extraImages) ? item.extraImages : [],
            bookmarked: false, stats: { attempts: 0, correct: 0 }, createdAt: Date.now() + idxOrder
          };
        };

        const saveBtn = document.getElementById('save-all-staged-btn');
        const saveLabel = document.getElementById('save-all-staged-label');
        const saveFill = document.getElementById('save-all-staged-progress-fill');
        const totalToSave = readyToSave.length;
        const saveT0 = performance.now();
        const updateSaveProgress = async (doneCount, extraText = '') => {
          const pct = totalToSave > 0 ? Math.min(100, Math.round((doneCount / totalToSave) * 100)) : 100;
          const eta = doneCount >= 2 && doneCount < totalToSave
            ? formatEtaShort(((performance.now() - saveT0) / doneCount) * (totalToSave - doneCount))
            : '';
          const etaSuffix = eta ? ` • ${eta}` : '';
          if (saveFill) saveFill.style.width = `${pct}%`;
          if (saveLabel) saveLabel.textContent = extraText ? `${extraText} (${pct}%)${etaSuffix}` : `Saving ${doneCount}/${totalToSave} Qs (${pct}%)${etaSuffix}`;
          setBgProgressTitle(`Saving ${pct}%`);
          await bgYield();
        };
        if (saveBtn) saveBtn.disabled = true;
        if (saveFill) saveFill.style.width = '4%';
        if (saveLabel) saveLabel.textContent = `Starting save (0/${totalToSave})...`;
        await bgYield();

        let saved = 0;
        let duplicateSkipped = 0;
        const manualDupIndex = buildQuestionDuplicateIndex(state.questions);
        try {
        const autoDetectedBookName = !isMockTestMode ? (readyToSave.find((x) => x.bookName)?.bookName || '') : '';
        const saveAsBook = !isMockTestMode && (Boolean(document.getElementById('pdf-to-book-toggle')?.checked) || Boolean(autoDetectedBookName));
        if (saveAsBook) {
          const selBook = document.getElementById('pdf-to-book-select')?.value || '__new__';
          if (selBook !== '__new__' && state.folders.some((f) => f.id === selBook)) {
            const bf = state.folders.find((f) => f.id === selBook);
            targetBookFolderId = bf.id;
            targetBookName = bf.name;
          } else {
            const rawBookTitle = (document.getElementById('pdf-to-book-name')?.value || '').trim()
              || autoDetectedBookName
              || (state.docs.questions.name || 'Imported Book').replace(/\.pdf$/i, '');
            const existingBook = state.folders.find((f) => f.isBook && f.name.toLowerCase() === rawBookTitle.toLowerCase());
            if (existingBook) {
              targetBookFolderId = existingBook.id;
              targetBookName = existingBook.name;
            } else {
              const newBook = {
                id: 'book_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                name: rawBookTitle,
                parentId: '',
                isBook: true,
                icon: '📘',
                createdAt: Date.now()
              };
              state.folders.push(newBook);
              if (typeof persistFolders === 'function') persistFolders();
              else localStorage.setItem('examforge_folders', JSON.stringify(state.folders));
              targetBookFolderId = newBook.id;
              targetBookName = newBook.name;
            }
          }
        }
        const ensurePracticeSubjectiveFolder = (folderLabel) => {
          const cleanName = (folderLabel || 'Subjective Questions').trim();
          let existing = (state.folders || []).find((f) => !f.isBook && f.name.toLowerCase() === cleanName.toLowerCase());
          if (!existing) {
            existing = {
              id: 'fld_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
              name: cleanName,
              parentId: '',
              isBook: false,
              icon: '📝',
              createdAt: Date.now()
            };
            state.folders.push(existing);
            if (typeof persistFolders === 'function') persistFolders();
            else localStorage.setItem('examforge_folders', JSON.stringify(state.folders));
          }
          return existing;
        };

        const targetSaveFolderId = isMockTestMode ? resolveTargetFolderIdForSave(testCat, subjVal, chapVal) : '';
        if (doMultiSplit) {
          const baseTs = Date.now();
          let createdTests = 0;
          let movedSubjCount = 0;
          for (let gi = 0; gi < splitGroups.length; gi++) {
            const grp = splitGroups[gi];
            const grpTestId = 'st_' + (baseTs + gi) + '_' + Math.random().toString(36).slice(2, 6);
            const grpTitle = subjVal && !grp.name.toLowerCase().includes(subjVal.toLowerCase())
              ? `${subjVal} — ${grp.name}`
              : grp.name;
            const grpObjItems = grp.items.filter((it) => it.type !== 'Subjective');
            const grpSubjItems = grp.items.filter((it) => it.type === 'Subjective');
            const grpQIds = [];
            for (let qi = 0; qi < grpObjItems.length; qi++) {
              const item = grpObjItems[qi];
              const qid = 'q_' + (baseTs + saved) + '_' + item.qNum + '_' + Math.random().toString(36).slice(2, 5);
              grpQIds.push(qid);
              await saveQuestionToDB(buildQuestionRecord(item, qid, grpTestId, saved));
              saved++;
              if (saved % 5 === 0 || saved === totalToSave) {
                await updateSaveProgress(saved, `Saving Test ${gi + 1}/${splitGroups.length} • ${saved}/${totalToSave} Qs`);
              }
            }
            if (grpSubjItems.length > 0) {
              const subjFld = ensurePracticeSubjectiveFolder(`${grpTitle} (Subjective)`);
              for (const sItem of grpSubjItems) {
                const qid = 'q_' + (baseTs + saved) + '_' + sItem.qNum + '_' + Math.random().toString(36).slice(2, 5);
                const rec = buildQuestionRecord(sItem, qid, '', saved);
                rec.isTestOnly = false;
                rec.savedTestId = '';
                rec.folderId = subjFld.id; rec.folderIds = [subjFld.id];
                rec.module = rec.module || grpTitle;
                await saveQuestionToDB(rec);
                saved++;
                movedSubjCount++;
                if (saved % 5 === 0 || saved === totalToSave) {
                  await updateSaveProgress(saved, `Routing Subjective Qs to Practice Bank • ${saved}/${totalToSave}`);
                }
              }
            }
            if (grpQIds.length > 0) {
              const grpDur = Math.max(1, Math.round(grpQIds.length * state.testMinsPerQ));
              state.savedTests.unshift({
                id: grpTestId,
                title: grpTitle,
                folderId: targetSaveFolderId,
                category: testCat,
                subject: subjVal,
                topic: chapVal,
                module: modVal,
                exercise: exVal,
                durationMin: grpDur,
                marksPos: posM,
                maxMarks: 0,
                sectionMarkingSchemes: state.detectedTestMeta?.sectionSchemes || {},
                marksNeg: negM,
                syllabus: syl,
                syllabusAttachment: sylAtt,
                questionIds: grpQIds,
                sourcePdf: state.docs.questions.name || '',
                sourcePdfId: state.docs.questions.dbPdfId || '',
                solutionPdfId: state.docs.solutions.dbPdfId || '',
                createdAt: baseTs + gi
              });
              createdTests++;
            }
          }
          persistSavedTests();
          const subjSuffix = movedSubjCount > 0 ? ` (${movedSubjCount} Subjective Q${movedSubjCount > 1 ? 's' : ''} moved to Practice Bank!)` : '';
          showToast(incompleteTestCount > 0
            ? `Saved ${createdTests} complete Mock Test${createdTests > 1 ? 's' : ''}!${subjSuffix} ${incompleteTestCount} incomplete test${incompleteTestCount > 1 ? 's' : ''} kept to fix.`
            : `Auto-split & saved ${createdTests} Mock Test${createdTests > 1 ? 's' : ''}!${subjSuffix}`);
        } else {
          const defaultTitle = (state.docs.questions.name || 'Mock Test').replace(/\.pdf$/i, '');
          const testTitle = (document.getElementById('pdf-test-title')?.value || '').trim() || defaultTitle;
          const savedTestId = isMockTestMode ? ('st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)) : '';
          const savedQIds = [];
          let movedSubjCount = 0;
          let subjFolderName = '';
          const subjItemsInTest = isMockTestMode ? readyToSave.filter((it) => it.type === 'Subjective') : [];
          const subjFld = subjItemsInTest.length > 0 ? ensurePracticeSubjectiveFolder(`${testTitle} (Subjective)`) : null;
          if (subjFld) subjFolderName = subjFld.name;

          const curPdfName = state.docs.questions.name || '';
          let processedIdx = 0;
          for (const item of readyToSave) {
            processedIdx++;
            if (!isMockTestMode && manualDupIndex.isDuplicate(item, curPdfName)) {
              duplicateSkipped++;
              if (processedIdx % 8 === 0 || processedIdx === totalToSave) {
                await updateSaveProgress(processedIdx, `Checking & Saving • ${saved} new, ${duplicateSkipped} dupes`);
              }
              continue;
            }
            const qid = 'q_' + Date.now() + '_' + item.qNum + '_' + Math.random().toString(36).slice(2, 5);
            if (isMockTestMode && item.type === 'Subjective') {
              const rec = buildQuestionRecord(item, qid, '', saved);
              rec.isTestOnly = false;
              rec.savedTestId = '';
              if (subjFld) { rec.folderId = subjFld.id; rec.folderIds = [subjFld.id]; } rec.folderIds = [subjFld.id];
              rec.module = rec.module || testTitle;
              if (manualDupIndex.isDuplicate(rec, curPdfName)) {
                duplicateSkipped++;
                continue;
              }
              await saveQuestionToDB(rec);
              manualDupIndex.remember(rec, curPdfName);
              movedSubjCount++;
            } else {
              const rec = buildQuestionRecord(item, qid, savedTestId, saved);
              savedQIds.push(qid);
              await saveQuestionToDB(rec);
              manualDupIndex.remember(rec, curPdfName);
            }
            saved++;
            if (processedIdx % 4 === 0 || processedIdx === totalToSave) {
              await updateSaveProgress(processedIdx, isMockTestMode ? `Saving Mock Test • ${saved}/${totalToSave} Qs` : `Saving to Bank • ${saved}/${totalToSave} Qs`);
            }
          }
          if (isMockTestMode && savedQIds.length > 0) {
            const durMin = Math.max(1, parseInt(document.getElementById('pdf-test-duration')?.value, 10) || Math.round(savedQIds.length * state.testMinsPerQ));
            const resolvedTestSubj = (testCat === 'part' || testCat === 'full')
              ? (Array.from(new Set(readyToSave.map((q) => q.partSubject || q.subject).filter((s) => s === 'Physics' || s === 'Chemistry' || s === 'Mathematics'))).join(', ') || 'All Subjects (PCM)')
              : subjVal;
            const resolvedTestTopic = testCat === 'chapter' ? chapVal : '';
            state.savedTests.unshift({
              id: savedTestId,
              title: testTitle,
              folderId: targetSaveFolderId,
              category: testCat,
              subject: resolvedTestSubj,
              topic: resolvedTestTopic,
              module: modVal,
              exercise: exVal,
              durationMin: durMin,
              marksPos: posM,
              maxMarks: state.detectedTestMeta?.maxMarks || 0,
              sectionMarkingSchemes: state.detectedTestMeta?.sectionSchemes || {},
              marksNeg: negM,
              syllabus: syl,
              syllabusAttachment: sylAtt,
              questionIds: savedQIds,
              sourcePdf: state.docs.questions.name || '',
              sourcePdfId: state.docs.questions.dbPdfId || '',
              solutionPdfId: state.docs.solutions.dbPdfId || '',
              createdAt: Date.now()
            });
            persistSavedTests();
            showToast(movedSubjCount > 0
              ? `Saved Mock Test "${testTitle}" (${savedQIds.length} Qs). ${movedSubjCount} Subjective Q${movedSubjCount > 1 ? 's' : ''} moved to Practice Bank → "${subjFolderName}"!`
              : `Saved Mock Test "${testTitle}" (${savedQIds.length} Qs) to Tests!`);
          } else if (isMockTestMode && movedSubjCount > 0) {
            showToast(`All ${movedSubjCount} Subjective Q${movedSubjCount > 1 ? 's' : ''} were saved to Practice Bank → "${subjFolderName}" (Subjective Qs are excluded from Mock Tests).`, 'info');
          }
        }
        if (isMockTestMode && !state.persistTestSyllabus) {
          const sylEl = document.getElementById('pdf-test-syllabus');
          if (sylEl) sylEl.value = '';
          state.pendingTestSyllabusAttachment = null;
          renderPendingSyllabusAttachmentBadge();
        }
        renderMultiTestSplitBanner();
        state.staged = missingAns;
        document.getElementById('crop-next-qnum').value = String(state.staged.length > 0 ? Math.max(...state.staged.map((s) => s.qNum)) + 1 : 1);
        renderAllVisibleOverlays();
        renderStagedQueue();
        if (saveFill) saveFill.style.width = '100%';
        if (saveLabel) saveLabel.textContent = `Saved ${saved} Qs (100%) ✓`;
        await new Promise((r) => setTimeout(r, 350));
        const dupNote = duplicateSkipped > 0 ? ` • Skipped ${duplicateSkipped} duplicate${duplicateSkipped === 1 ? '' : 's'} already in DB` : '';
        if (saved === 0 && duplicateSkipped > 0 && missingAns.length === 0) {
          showToast(`All ${duplicateSkipped} staged question(s) already exist in your database — 0 duplicates added.`, 'info');
        } else if (missingAns.length > 0) {
          showToast(`Saved ${saved} new question(s)${dupNote}. ${missingAns.length} unanswered kept in red.`, 'info');
        } else {
          showToast(`Saved ${saved} new question${saved === 1 ? '' : 's'} into your database${dupNote}!`);
        }
        } finally {
          if (saveFill) saveFill.style.width = '0%';
          if (saveLabel) saveLabel.textContent = state.pdfSaveMode === 'test' ? 'Save as Mock Test' : 'Save All Staged to Database';
          if (saveBtn) saveBtn.disabled = state.staged.length === 0;
          renderStagedQueue();
        }
      });

      // Single Form controls
      document.getElementById('type-mcq-btn').addEventListener('click', () => setDraftType('MCQ'));
      document.getElementById('type-msq-btn').addEventListener('click', () => setDraftType('Multiple Correct'));
      document.getElementById('type-matrix-btn').addEventListener('click', () => setDraftType('Matrix Match'));
      document.getElementById('type-para-single-btn').addEventListener('click', () => setDraftType('Paragraph (Single Correct)'));
      document.getElementById('type-para-multi-btn').addEventListener('click', () => setDraftType('Paragraph (Multiple Correct)'));
      document.getElementById('type-num-btn').addEventListener('click', () => setDraftType('Numerical'));
      document.getElementById('type-subj-btn').addEventListener('click', () => setDraftType('Subjective'));
      document.querySelectorAll('.ans-pill').forEach((btn) => btn.addEventListener('click', () => {
        if (state.draftType === 'Multiple Correct' || state.draftType === 'Paragraph (Multiple Correct)') {
          const cur = new Set(normalizeMultiCorrect(state.draftCorrect).split(',').filter(Boolean));
          const ans = btn.dataset.ans;
          if (cur.has(ans) && cur.size > 1) cur.delete(ans);
          else cur.add(ans);
          setDraftCorrectAns(Array.from(cur).sort().join(','));
        } else {
          setDraftCorrectAns(btn.dataset.ans);
        }
      }));
      document.getElementById('clear-q-img-btn').addEventListener('click', () => { state.draftQImg = ''; document.getElementById('q-img-preview-box').classList.add('hidden'); });
      document.getElementById('clear-sol-img-btn').addEventListener('click', () => { state.draftSolImg = ''; document.getElementById('sol-img-preview-box').classList.add('hidden'); });
      document.getElementById('clear-para-img-btn').addEventListener('click', () => { state.draftParaImg = ''; document.getElementById('para-img-preview-box').classList.add('hidden'); });
      document.getElementById('reset-form-btn').addEventListener('click', () => resetQuestionForm(true));

      document.getElementById('question-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = document.getElementById('q-text').value.trim();
        if (!text && !state.draftQImg) { showToast('Please snip a question from the PDF or enter question text.', 'error'); return; }
        const rawMatrixAns = document.getElementById('q-matrix-answer').value.trim();
        const correctAnswer = isOptionBasedType(state.draftType) ? state.draftCorrect
          : state.draftType === 'Matrix Match' ? (formatMatrixAnswer(parseMatrixAnswer(rawMatrixAns)) || rawMatrixAns)
          : state.draftType === 'Numerical' ? document.getElementById('q-num-answer').value.trim() : '';
        if (state.draftType === 'Numerical' && !correctAnswer) { showToast('Please enter the correct numerical answer.', 'error'); return; }
        if (state.draftType === 'Matrix Match' && !correctAnswer) { showToast('Please enter the Matrix Match answer key (e.g. P-A,B Q-A,B,C).', 'error'); return; }

        const editId = document.getElementById('edit-question-id').value;
        if (editId && editId.startsWith('__staged__')) {
          const targetQNum = parseInt(editId.replace('__staged__', ''), 10);
          const stagedItem = state.staged.find((s) => s.qNum === targetQNum);
          if (stagedItem) {
            stagedItem.subject = document.getElementById('q-subject').value.trim() || 'General';
            stagedItem.topic = document.getElementById('q-topic').value.trim();
            stagedItem.module = document.getElementById('q-module').value.trim();
            stagedItem.exercise = document.getElementById('q-exercise').value.trim();
            stagedItem.difficulty = document.getElementById('q-difficulty').value;
            stagedItem.type = state.draftType;
            stagedItem.text = text;
            stagedItem.imageDataUrl = state.draftQImg;
            stagedItem.paragraphTitle = document.getElementById('q-para-title').value.trim();
            stagedItem.paragraphText = document.getElementById('q-para-text').value.trim();
            stagedItem.paragraphImageDataUrl = state.draftParaImg;
            stagedItem.options = [document.getElementById('opt-a').value.trim(), document.getElementById('opt-b').value.trim(), document.getElementById('opt-c').value.trim(), document.getElementById('opt-d').value.trim()];
            stagedItem.correctAnswer = correctAnswer;
            stagedItem.solution = document.getElementById('q-solution').value.trim();
            stagedItem.solutionImageDataUrl = state.draftSolImg;
            resetQuestionForm(false);
            setRightTab('staged');
            renderStagedQueue();
            showToast(`Updated Staged Q#${targetQNum}!`);
            return;
          }
        }
        const existing = editId ? state.questions.find((q) => q.id === editId) : null;
        await saveQuestionToDB({
          id: editId || ('q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
          subject: document.getElementById('q-subject').value.trim() || 'General',
          topic: document.getElementById('q-topic').value.trim(),
          module: document.getElementById('q-module').value.trim(),
          exercise: document.getElementById('q-exercise').value.trim(),
          difficulty: document.getElementById('q-difficulty').value,
          type: state.draftType, text, imageDataUrl: state.draftQImg,
          paragraphTitle: document.getElementById('q-para-title').value.trim(),
          paragraphText: document.getElementById('q-para-text').value.trim(),
          paragraphImageDataUrl: state.draftParaImg,
          options: [document.getElementById('opt-a').value.trim(), document.getElementById('opt-b').value.trim(), document.getElementById('opt-c').value.trim(), document.getElementById('opt-d').value.trim()],
          correctAnswer, solution: document.getElementById('q-solution').value.trim(), solutionImageDataUrl: state.draftSolImg,
          sourcePdf: existing ? existing.sourcePdf : (state.docs.questions.name || 'Manual Entry'),
          sourcePdfId: existing ? (existing.sourcePdfId || '') : (state.docs.questions.dbPdfId || ''),
          solutionPdfId: existing ? (existing.solutionPdfId || '') : (state.docs.solutions.dbPdfId || ''),
          pageNum: existing ? existing.pageNum : state.visiblePage,
          bookmarked: existing ? existing.bookmarked : false,
          stats: existing ? existing.stats : { attempts: 0, correct: 0 },
          createdAt: existing ? existing.createdAt : Date.now()
        });
        showToast(editId ? 'Question updated in database!' : 'Question saved to database!');
        resetQuestionForm(true);
      });

      // Bank subtabs, Books/Folders, Subjects & All Questions actions
      document.querySelectorAll('.bank-subtab').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.bankSubtab;
          state.bankSubTab = target;
          if (target === 'subjects') {
            state.bankOpenSubject = '';
            state.bankOpenChapter = '';
            state.bankOpenModule = '';
            state.bankOpenExercise = '';
          } else if (target === 'books') {
            state.bankOpenFolderId = '';
          }
          renderBank();
        });
      });
      document.getElementById('bank-new-folder-btn').addEventListener('click', () => openFolderModal(null, state.bankSubTab === 'books' ? state.bankOpenFolderId : ''));
      ['bank-search', 'bank-filter-subject', 'bank-filter-chapter', 'bank-filter-module', 'bank-filter-exercise', 'bank-filter-difficulty', 'bank-filter-type', 'bank-all-sort', 'bank-filter-bookmarked', 'bank-show-answers']
        .forEach((id) => document.getElementById(id).addEventListener('input', renderBank));

      const updateBankBulkBar = () => {
        const bar = document.getElementById('bank-bulk-bar');
        const cnt = state.bankSelectedIds.size;
        document.getElementById('bank-bulk-count').textContent = String(cnt);
        bar.classList.toggle('hidden', cnt === 0);
      };

      const openBulkMoveModal = (mode) => {
        if (state.bankSelectedIds.size === 0) return;
        document.getElementById('bulk-move-mode').value = mode;
        document.getElementById('bulk-move-title').textContent = mode === 'copy'
          ? `Copy ${state.bankSelectedIds.size} Question(s)`
          : `Move ${state.bankSelectedIds.size} Question(s)`;
        document.getElementById('bulk-move-submit-btn').textContent = mode === 'copy' ? 'Copy Selected' : 'Move Selected';
        document.getElementById('bulk-subject').value = '';
        document.getElementById('bulk-module').value = '';
        document.getElementById('bulk-topic').value = '';
        document.getElementById('bulk-exercise').value = '';
        const fSel = document.getElementById('bulk-folder-id');
        fSel.innerHTML = `<option value="">-- Don't change Book / Folder --</option>` +
          state.folders.map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(buildFolderPathText(f.id))}</option>`).join('');
        document.getElementById('bulk-move-modal').classList.remove('hidden');
      };

      document.getElementById('bank-bulk-select-all').addEventListener('click', () => {
        state.bankLastVisibleIds.forEach((id) => state.bankSelectedIds.add(id));
        updateBankBulkBar();
        renderBank();
      });
      document.getElementById('bank-bulk-clear').addEventListener('click', () => {
        state.bankSelectedIds.clear();
        updateBankBulkBar();
        renderBank();
      });
      document.getElementById('bank-bulk-practice').addEventListener('click', () => {
        const list = state.questions.filter((q) => state.bankSelectedIds.has(q.id));
        startPracticeWithList(list, `Selected (${list.length} Qs)`);
      });
      document.getElementById('bank-bulk-move').addEventListener('click', () => openBulkMoveModal('move'));
      document.getElementById('bank-bulk-copy').addEventListener('click', () => openBulkMoveModal('copy'));
      document.getElementById('bank-bulk-delete').addEventListener('click', () => {
        const ids = Array.from(state.bankSelectedIds);
        if (ids.length === 0) return;
        openModal(`Delete ${ids.length} Question(s)?`, `Permanently delete ${ids.length} selected question(s) from your Question Bank?`, 'Delete All', async () => {
          for (const id of ids) await deleteQuestionFromDB(id);
          state.bankSelectedIds.clear();
          updateBankBulkBar();
          renderBank();
          showToast(`Deleted ${ids.length} question(s).`, 'info');
        }, true);
      });

      document.getElementById('close-bulk-move-btn').addEventListener('click', () => document.getElementById('bulk-move-modal').classList.add('hidden'));
      document.getElementById('cancel-bulk-move-btn').addEventListener('click', () => document.getElementById('bulk-move-modal').classList.add('hidden'));
      document.getElementById('bulk-move-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const mode = document.getElementById('bulk-move-mode').value;
        const newSubj = document.getElementById('bulk-subject').value.trim();
        const newMod = document.getElementById('bulk-module').value.trim();
        const newTopic = document.getElementById('bulk-topic').value.trim();
        const newEx = document.getElementById('bulk-exercise').value.trim();
        const newFolderId = document.getElementById('bulk-folder-id').value;
        const ids = Array.from(state.bankSelectedIds);
        let count = 0;
        for (const id of ids) {
          const orig = state.questions.find((q) => q.id === id);
          if (!orig) continue;
          const target = mode === 'copy'
            ? { ...structuredClone(orig), id: 'q_' + Date.now() + '_' + count + '_' + Math.random().toString(36).slice(2, 5), createdAt: Date.now() + count }
            : orig;
          if (newSubj) target.subject = newSubj;
          if (newMod) target.module = newMod;
          if (newTopic) target.topic = newTopic;
          if (newEx) target.exercise = newEx;
          if (newFolderId) {
            const curFolders = Array.isArray(target.folderIds) ? [...target.folderIds] : [];
            if (mode === 'move') target.folderIds = [newFolderId];
            else if (!curFolders.includes(newFolderId)) target.folderIds = [...curFolders, newFolderId];
          }
          await saveQuestionToDB(target);
          count++;
        }
        document.getElementById('bulk-move-modal').classList.add('hidden');
        state.bankSelectedIds.clear();
        updateBankBulkBar();
        renderBank();
        showToast(`${mode === 'copy' ? 'Copied' : 'Moved'} ${count} question(s)!`);
      });

      // Global Image Lightbox handlers (Staged Questions, Practice Mode, Active CBT Test Mode & Review)
      document.addEventListener('click', (e) => {
        const img = e.target.closest('img[data-lightbox-src], #practice-container img, #cbt-q-body img, #cbt-result-view img');
        if (img && img.src && !img.closest('#image-lightbox-modal')) {
          e.stopPropagation();
          openImageLightbox(img.src, img.dataset.lightboxCap || img.alt || '');
        }
      });


      // ==================== RIGHT-CLICK CONTEXT MENU FOR FOLDER CONTROLS ====================
      let activeCtxFolder = null;
      const folderCtxMenu = document.getElementById('folder-context-menu');
      const hideFolderCtxMenu = () => {
        if (folderCtxMenu) folderCtxMenu.classList.add('hidden');
        activeCtxFolder = null;
      };

      // Global smooth edge auto-scroll during ANY drag-and-drop (top & bottom edges of viewport or scrollable panel)
      let efDragScrollRaf = null;
      let efDragScrollVel = 0;
      let efDragScrollTarget = null;
      const stopEfDragAutoScroll = () => {
        efDragScrollVel = 0;
        efDragScrollTarget = null;
        if (efDragScrollRaf) {
          cancelAnimationFrame(efDragScrollRaf);
          efDragScrollRaf = null;
        }
      };
      const tickEfDragAutoScroll = () => {
        if (!efDragScrollVel) {
          efDragScrollRaf = null;
          return;
        }
        if (efDragScrollTarget && efDragScrollTarget !== window) {
          efDragScrollTarget.scrollTop += efDragScrollVel;
        } else {
          window.scrollBy(0, efDragScrollVel);
        }
        efDragScrollRaf = requestAnimationFrame(tickEfDragAutoScroll);
      };
      const findNearestScrollableY = (el) => {
        let cur = el && el.nodeType === 1 ? el : null;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const st = getComputedStyle(cur);
          if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 8) {
            return cur;
          }
          cur = cur.parentElement;
        }
        return window;
      };
      document.addEventListener('dragover', (e) => {
        const y = e.clientY;
        const vh = window.innerHeight || document.documentElement.clientHeight;
        const edge = 95;
        let vel = 0;
        let target = window;
        const scroller = findNearestScrollableY(e.target);
        if (scroller !== window) {
          const r = scroller.getBoundingClientRect();
          if (y - r.top < 65 && scroller.scrollTop > 0) {
            vel = -Math.max(6, Math.round(((65 - (y - r.top)) / 65) * 20));
            target = scroller;
          } else if (r.bottom - y < 65 && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight) {
            vel = Math.max(6, Math.round(((65 - (r.bottom - y)) / 65) * 20));
            target = scroller;
          }
        }
        if (!vel) {
          if (y < edge) {
            vel = -Math.max(7, Math.round(((edge - y) / edge) * 26));
            target = window;
          } else if (vh - y < edge) {
            vel = Math.max(7, Math.round(((edge - (vh - y)) / edge) * 26));
            target = window;
          }
        }
        efDragScrollVel = vel;
        efDragScrollTarget = target;
        if (vel && !efDragScrollRaf) {
          efDragScrollRaf = requestAnimationFrame(tickEfDragAutoScroll);
        } else if (!vel && efDragScrollRaf) {
          stopEfDragAutoScroll();
        }
      }, true);
      document.addEventListener('dragend', stopEfDragAutoScroll, true);
      document.addEventListener('drop', stopEfDragAutoScroll, true);

      // Drag-and-drop moving/merging for Bank & Practice folders ([data-hf-card])
      let hfDragPayload = null;
      let activeHfDragCard = null;
      let activeHfDropSec = null;
      const clearHfDragHighlights = () => {
        if (activeHfDragCard) {
          activeHfDragCard.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50/70', 'ring-violet-500', 'bg-violet-50/80');
          activeHfDragCard = null;
        }
        if (activeHfDropSec) {
          activeHfDropSec.classList.remove('ring-2', 'ring-blue-400', 'bg-blue-50/40');
          activeHfDropSec = null;
        }
        document.querySelectorAll('[data-hf-card]').forEach((el) => el.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50/70', 'ring-violet-500', 'bg-violet-50/80'));
        document.querySelectorAll('[data-chap-drop-sec]').forEach((el) => el.classList.remove('ring-2', 'ring-blue-400', 'bg-blue-50/40'));
      };
      document.addEventListener('dragstart', (e) => {
        const card = e.target.closest('[data-hf-card]');
        if (!card) return;
        hfDragPayload = {
          level: card.dataset.hfLevel,
          subj: card.dataset.hfSubj || '',
          chap: card.dataset.hfChap || '',
          mod: card.dataset.hfMod || '',
          ex: card.dataset.hfEx || ''
        };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/examforge-hf', JSON.stringify(hfDragPayload));
        card.classList.add('opacity-50');
      });
      document.addEventListener('dragend', (e) => {
        document.querySelectorAll('[data-hf-card].opacity-50').forEach((c) => c.classList.remove('opacity-50'));
        clearHfDragHighlights();
        hfDragPayload = null;
      });
      document.addEventListener('dragover', (e) => {
        if (!hfDragPayload) return;
        const card = e.target.closest('[data-hf-card]');
        if (card && card.dataset.hfLevel === hfDragPayload.level) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (activeHfDropSec) {
            activeHfDropSec.classList.remove('ring-2', 'ring-blue-400', 'bg-blue-50/40');
            activeHfDropSec = null;
          }
          if (activeHfDragCard && activeHfDragCard !== card) {
            activeHfDragCard.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50/70', 'ring-violet-500', 'bg-violet-50/80');
          }
          activeHfDragCard = card;
          if (hfDragPayload.level === 'chapter' && card.dataset.hfSubj === hfDragPayload.subj && (card.dataset.hfChap || '') !== hfDragPayload.chap) {
            const rect = card.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
            const isMergeZone = relX >= 0.20 && relX <= 0.80;
            card.classList.toggle('ring-2', true);
            card.classList.toggle('ring-violet-500', isMergeZone);
            card.classList.toggle('bg-violet-50/80', isMergeZone);
            card.classList.toggle('ring-blue-500', !isMergeZone);
            card.classList.toggle('bg-blue-50/70', !isMergeZone);
          } else {
            card.classList.add('ring-2', 'ring-blue-500', 'bg-blue-50/70');
          }
          return;
        }
        if (activeHfDragCard) {
          activeHfDragCard.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50/70', 'ring-violet-500', 'bg-violet-50/80');
          activeHfDragCard = null;
        }
        if (hfDragPayload.level === 'chapter') {
          const dropSec = e.target.closest('[data-chap-drop-sec]');
          if (dropSec) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (activeHfDropSec && activeHfDropSec !== dropSec) {
              activeHfDropSec.classList.remove('ring-2', 'ring-blue-400', 'bg-blue-50/40');
            }
            activeHfDropSec = dropSec;
            dropSec.classList.add('ring-2', 'ring-blue-400', 'bg-blue-50/40');
            return;
          }
        }
        if (activeHfDropSec) {
          activeHfDropSec.classList.remove('ring-2', 'ring-blue-400', 'bg-blue-50/40');
          activeHfDropSec = null;
        }
      });
      document.addEventListener('dragleave', (e) => {
        if (!hfDragPayload) return;
        if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
          clearHfDragHighlights();
        }
      });
      document.addEventListener('drop', async (e) => {
        if (!hfDragPayload) return;
        const srcF = hfDragPayload;
        const card = e.target.closest('[data-hf-card]');
        clearHfDragHighlights();
        document.querySelectorAll('[data-hf-card].opacity-50').forEach((c) => c.classList.remove('opacity-50'));

        // Chapter drag-and-drop -> center drop merges chapters; edge drop reorders within/across categories
        if (srcF.level === 'chapter') {
          if (card && card.dataset.hfLevel === 'chapter' && card.dataset.hfSubj === srcF.subj) {
            const dstChap = card.dataset.hfChap || '';
            const dstSecId = card.dataset.chapSecId || card.closest('[data-chap-drop-sec]')?.dataset.chapDropSec || '';
            if (dstChap && dstChap !== srcF.chap) {
              e.preventDefault();
              const rect = card.getBoundingClientRect();
              const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
              if (relX >= 0.20 && relX <= 0.80) {
                const moveQs = state.questions.filter((q) => (q.subject || 'Physics') === srcF.subj && (q.topic || '') === srcF.chap);
                const moveTests = (state.savedTests || []).filter((t) => (t.subject || '') === srcF.subj && (t.topic || '') === srcF.chap);
                openModal(
                  `Merge "${srcF.chap}" into "${dstChap}"?`,
                  `Move ${moveQs.length} question(s)${moveTests.length ? ` and ${moveTests.length} test(s)` : ''} from "${srcF.chap}" into "${dstChap}" and remove the empty "${srcF.chap}" chapter?`,
                  'Merge Chapters',
                  async () => {
                    for (const q of moveQs) {
                      q.topic = dstChap;
                      await saveQuestionToDB(q);
                    }
                    if (moveTests.length > 0) {
                      for (const t of moveTests) t.topic = dstChap;
                      persistSavedTests();
                    }
                    const moveTestFlds = (state.testFolders || []).filter((f) => (f.scope || '') === `subj:${srcF.subj}` && (f.chapter || '') === srcF.chap);
                    if (moveTestFlds.length > 0) {
                      for (const tf of moveTestFlds) tf.chapter = dstChap;
                      persistTestFolders();
                    }
                    if (state.categories?.tree?.[srcF.subj] && srcF.chap in state.categories.tree[srcF.subj]) {
                      const srcMods = state.categories.tree[srcF.subj][srcF.chap] || {};
                      if (!state.categories.tree[srcF.subj][dstChap]) state.categories.tree[srcF.subj][dstChap] = {};
                      Object.assign(state.categories.tree[srcF.subj][dstChap], srcMods);
                      delete state.categories.tree[srcF.subj][srcF.chap];
                      if (typeof saveCategoriesToDB === 'function') await saveCategoriesToDB();
                    }
                    const secStore = loadSubjectSectionsStore();
                    secStore.deletedChapters[`${srcF.subj}::${srcF.chap}`] = true;
                    if (secStore.subjects?.[srcF.subj]) {
                      secStore.subjects[srcF.subj].forEach((s) => {
                        s.chapters = (s.chapters || []).filter((c) => c !== srcF.chap);
                      });
                    }
                    saveSubjectSectionsStore(secStore);
                    state.hierFolders = state.hierFolders.filter((f) => !(f.level === 'chapter' && (f.subject || '') === srcF.subj && (f.topic || '') === srcF.chap));
                    for (const f of state.hierFolders) {
                      if ((f.subject || '') === srcF.subj && (f.topic || '') === srcF.chap) f.topic = dstChap;
                    }
                    persistHierFolders();
                    refreshGlobalCountsAndSelects();
                    renderBank();
                    renderPracticeHub();
                    renderTestsHub();
                    showToast(`Merged "${srcF.chap}" into "${dstChap}" (${moveQs.length} Qs${moveTests.length ? `, ${moveTests.length} test(s)` : ''} moved)!`, 'success');
                  },
                  false
                );
                return;
              }
              if (dstSecId) {
                const insertAfter = relX > 0.5;
                reorderChapterInSubject(srcF.subj, srcF.chap, dstSecId, dstChap, insertAfter);
                renderBank();
                renderPracticeHub();
                renderTestsHub();
                return;
              }
            }
          }
          const dropSec = e.target.closest('[data-chap-drop-sec]');
          if (dropSec) {
            const dstSecId = dropSec.dataset.chapDropSec;
            if (dstSecId) {
              e.preventDefault();
              reorderChapterInSubject(srcF.subj, srcF.chap, dstSecId, null, true);
              renderBank();
              renderPracticeHub();
              renderTestsHub();
              return;
            }
          }
          return;
        }

        if (!card || card.dataset.hfLevel !== hfDragPayload.level) return;
        const dstF = {
          level: card.dataset.hfLevel,
          subj: card.dataset.hfSubj || '',
          chap: card.dataset.hfChap || '',
          mod: card.dataset.hfMod || '',
          ex: card.dataset.hfEx || ''
        };
        if (srcF.subj === dstF.subj && srcF.chap === dstF.chap && srcF.mod === dstF.mod && srcF.ex === dstF.ex) return;
        e.preventDefault();
        const qs = getMatchingQsForFolder(srcF.level, srcF.subj, srcF.chap, srcF.mod, srcF.ex);
        for (const q of qs) {
          q.subject = dstF.subj || q.subject;
          if (srcF.level === 'module') { q.topic = dstF.chap; q.module = dstF.mod; }
          else if (srcF.level === 'exercise') { q.topic = dstF.chap; q.module = dstF.mod; q.exercise = dstF.ex; }
          await saveQuestionToDB(q);
        }
        state.hierFolders = state.hierFolders.filter((f) => !(f.level === srcF.level && (f.subject || '') === srcF.subj && (f.topic || '') === srcF.chap && (f.module || '') === srcF.mod && (f.exercise || '') === srcF.ex));
        persistHierFolders();
        refreshGlobalCountsAndSelects();
        renderBank();
        renderPracticeHub();
        const dstLabel = dstF.ex || dstF.mod || dstF.chap || dstF.subj;
        showToast(`Moved ${qs.length} question(s) into "${dstLabel}"!`);
      });

      function setFolderCtxMenuMode(isHierFolder) {
        if (!folderCtxMenu) return;
        folderCtxMenu.querySelectorAll('[data-fcm-act="move"], [data-fcm-act="merge"], [data-fcm-act="split"], [data-fcm-act="delete"]').forEach((el) => {
          el.classList.toggle('hidden', !isHierFolder);
        });
      }

      function showFolderCtxMenuAt(clientX, clientY, headerLabel, ctxObj, isHierFolder) {
        if (!folderCtxMenu) return;
        activeCtxFolder = ctxObj;
        setFolderCtxMenuMode(isHierFolder);
        const hdr = document.getElementById('fcm-header');
        if (hdr) hdr.textContent = headerLabel || 'Folder Actions';
        folderCtxMenu.classList.remove('hidden');
        const mw = folderCtxMenu.offsetWidth || 200;
        const mh = folderCtxMenu.offsetHeight || 220;
        const left = Math.min(clientX, window.innerWidth - mw - 10);
        const top = Math.min(clientY, window.innerHeight - mh - 10);
        folderCtxMenu.style.left = `${Math.max(8, left)}px`;
        folderCtxMenu.style.top = `${Math.max(8, top)}px`;
      }

      // Safe Reset Modal controller (Backup prompt + Type-to-confirm safeguard)
      let pendingResetTask = null;
      function closeBankResetModal() {
        document.getElementById('bank-reset-modal')?.classList.add('hidden');
        pendingResetTask = null;
      }

      function openBankResetModal({ title, scopeHtml, requiredPhrase, questionIds }) {
        const ids = Array.from(new Set((questionIds || []).filter(Boolean)));
        if (ids.length === 0) {
          showToast('No questions found here to reset.', 'info');
          return;
        }
        const modal = document.getElementById('bank-reset-modal');
        const titleEl = document.getElementById('brm-title');
        const subEl = document.getElementById('brm-subtitle');
        const scopeEl = document.getElementById('brm-scope-summary');
        const phraseEl = document.getElementById('brm-required-phrase');
        const inpEl = document.getElementById('brm-confirm-input');
        const hintEl = document.getElementById('brm-match-hint');
        const confirmBtn = document.getElementById('brm-confirm-btn');
        const bkStatus = document.getElementById('brm-backup-status');
        if (!modal || !inpEl || !confirmBtn) return;

        const cleanPhrase = String(requiredPhrase || 'RESET ALL').trim();
        pendingResetTask = { ids, requiredPhrase: cleanPhrase, title };

        if (titleEl) titleEl.textContent = title || 'Reset Questions?';
        if (subEl) subEl.textContent = `Permanently deletes ${ids.length} question${ids.length === 1 ? '' : 's'} — cannot be undone.`;
        if (scopeEl) scopeEl.innerHTML = scopeHtml || '';
        if (phraseEl) phraseEl.textContent = cleanPhrase;
        inpEl.value = '';
        inpEl.placeholder = `Type "${cleanPhrase}" to confirm...`;
        confirmBtn.disabled = true;
        confirmBtn.textContent = `Permanently Delete ${ids.length} Q${ids.length === 1 ? '' : 's'}`;
        if (hintEl) {
          hintEl.textContent = 'Type the exact phrase above to enable the Reset button.';
          hintEl.className = 'text-[11px] text-slate-500';
        }
        if (bkStatus) bkStatus.classList.add('hidden');
        modal.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
        setTimeout(() => inpEl.focus(), 60);
      }

      async function executePendingBankReset() {
        if (!pendingResetTask) return;
        const { ids } = pendingResetTask;
        const confirmBtn = document.getElementById('brm-confirm-btn');
        if (confirmBtn) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = 'Deleting...';
        }
        try {
          const idSet = new Set(ids);
          if (storageMode === 'indexeddb') {
            for (let i = 0; i < ids.length; i += 200) {
              await idbDeleteBatch('questions', ids.slice(i, i + 200));
            }
          } else {
            for (const id of ids) await idbDelete('questions', id);
          }
          state.questions = state.questions.filter((q) => !idSet.has(q.id));
          if (storageMode === 'indexeddb') {
            clearTimeout(_lightIndexSaveTimer);
            const updatedStubs = state.questions.map(toLightQuestionStub);
            await idbPut('meta', { key: 'questions_light_index_v1', value: updatedStubs });
          }
          if (state.bankSelectedIds instanceof Set) {
            ids.forEach((id) => state.bankSelectedIds.delete(id));
          }
          // Clean deleted question IDs from bookmark groups
          if (typeof getBookmarkGroups === 'function' && typeof saveBookmarkGroups === 'function') {
            const groups = getBookmarkGroups();
            let changed = false;
            groups.forEach((g) => {
              const before = (g.questionIds || []).length;
              g.questionIds = (g.questionIds || []).filter((qid) => !idSet.has(qid));
              if (g.questionIds.length !== before) changed = true;
            });
            if (changed) saveBookmarkGroups(groups);
          }
          syncFallbackStorage();
          const pdfPruneRes = typeof pruneOrphanedPdfs === 'function'
            ? await pruneOrphanedPdfs()
            : { removedCount: 0 };
          closeBankResetModal();
          refreshGlobalCountsAndSelects();
          updateBankBulkBar();
          renderBank();
          if (state.activeTab === 'home' && typeof renderHomeDashboard === 'function') renderHomeDashboard();
          if (typeof renderBookmarksView === 'function') renderBookmarksView();
          const pdfNote = pdfPruneRes.removedCount > 0 ? ` + ${pdfPruneRes.removedCount} unused PDF${pdfPruneRes.removedCount === 1 ? '' : 's'}` : '';
          showToast(`Reset complete — permanently removed ${ids.length} question${ids.length === 1 ? '' : 's'}${pdfNote}.`, 'info');
        } catch (err) {
          showToast('Reset failed: ' + (err?.message || 'Unknown error'), 'error');
          if (confirmBtn) confirmBtn.disabled = false;
        }
      }

      function promptResetForCtxFolder(ctx) {
        if (!ctx) return;
        const practiceOnly = (q) => !q.isTestOnly;
        if (ctx.level === 'subject') {
          const matching = state.questions.filter((q) => practiceOnly(q) && (q.subject || 'General') === ctx.subj);
          const phrase = ctx.subj.length <= 18 ? `RESET ${ctx.subj.toUpperCase()}` : 'RESET SUBJECT';
          openBankResetModal({
            title: `Reset Subject "${ctx.subj}"?`,
            scopeHtml: `This will permanently delete all <strong>${matching.length}</strong> Practice Bank question(s) inside <strong>${escapeHtml(ctx.subj)}</strong> (every chapter, module &amp; exercise under it). Your folder structure and Mock Tests stay intact.`,
            requiredPhrase: phrase,
            questionIds: matching.map((q) => q.id)
          });
          return;
        }
        if (ctx.level === 'bookFolder') {
          const f = state.folders.find((x) => x.id === ctx.folderId);
          const fName = f?.name || 'Folder';
          const descIds = getFolderDescendantIds(ctx.folderId);
          const matching = state.questions.filter((q) => practiceOnly(q) && Array.isArray(q.folderIds) && q.folderIds.some((fid) => descIds.has(fid)));
          const phrase = fName.length <= 18 ? `RESET ${fName.toUpperCase()}` : 'RESET FOLDER';
          openBankResetModal({
            title: `Reset "${fName}"?`,
            scopeHtml: `This will permanently delete all <strong>${matching.length}</strong> question(s) inside <strong>${escapeHtml(fName)}</strong> (including any nested subfolders inside it). The empty book/folder itself stays intact.`,
            requiredPhrase: phrase,
            questionIds: matching.map((q) => q.id)
          });
          return;
        }
        // Hierarchical chapter / module / exercise
        const matching = getMatchingQsForFolder(ctx.level, ctx.subj, ctx.chap, ctx.mod, ctx.ex).filter(practiceOnly);
        const pathParts = [ctx.subj, ctx.chap, ctx.mod, ctx.ex].filter(Boolean);
        const label = ctx.level === 'chapter' ? ctx.chap : (ctx.level === 'module' ? ctx.mod : ctx.ex);
        const levelLabel = ctx.level === 'chapter' ? 'Chapter' : (ctx.level === 'module' ? 'Module' : 'Exercise');
        const phrase = label && label.length <= 18 ? `RESET ${label.toUpperCase()}` : `RESET ${levelLabel.toUpperCase()}`;
        openBankResetModal({
          title: `Reset ${levelLabel} "${label}"?`,
          scopeHtml: `This will permanently delete all <strong>${matching.length}</strong> question(s) inside <strong>${escapeHtml(pathParts.join(' › '))}</strong>${ctx.level !== 'exercise' ? ' (including all modules/exercises inside it)' : ''}. The folder structure stays intact.`,
          requiredPhrase: phrase,
          questionIds: matching.map((q) => q.id)
        });
      }

      // Wire Reset All Practice Bank button & Safe Reset Modal controls
      document.getElementById('bank-reset-all-btn')?.addEventListener('click', () => {
        const allPracticeQs = state.questions.filter((q) => !q.isTestOnly);
        openBankResetModal({
          title: 'Reset Entire Practice Bank?',
          scopeHtml: `This will permanently delete all <strong>${allPracticeQs.length}</strong> question(s) across <strong>every Subject, Chapter, Module, Exercise, and Book</strong> in your Practice Bank. Your saved Mock Tests and folder hierarchy will remain intact.`,
          requiredPhrase: 'RESET PRACTICE BANK',
          questionIds: allPracticeQs.map((q) => q.id)
        });
      });

      document.getElementById('brm-close-btn')?.addEventListener('click', closeBankResetModal);
      document.getElementById('brm-cancel-btn')?.addEventListener('click', closeBankResetModal);
      document.getElementById('bank-reset-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'bank-reset-modal') closeBankResetModal();
      });
      document.getElementById('brm-backup-btn')?.addEventListener('click', () => {
        const exportBtn = document.getElementById('export-db-btn');
        if (exportBtn) exportBtn.click();
        document.getElementById('brm-backup-status')?.classList.remove('hidden');
      });
      document.getElementById('brm-confirm-input')?.addEventListener('input', (e) => {
        if (!pendingResetTask) return;
        const typed = String(e.target.value || '').trim().toUpperCase();
        const req = pendingResetTask.requiredPhrase.toUpperCase();
        const matched = typed === req;
        const btn = document.getElementById('brm-confirm-btn');
        const hint = document.getElementById('brm-match-hint');
        if (btn) btn.disabled = !matched;
        if (hint) {
          hint.textContent = matched ? '✓ Phrase matched — you can now confirm deletion.' : 'Type the exact phrase above to enable the Reset button.';
          hint.className = matched ? 'text-[11px] font-semibold text-emerald-600' : 'text-[11px] text-slate-500';
        }
      });
      document.getElementById('brm-confirm-input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const btn = document.getElementById('brm-confirm-btn');
          if (btn && !btn.disabled) executePendingBankReset();
        }
      });
      document.getElementById('brm-confirm-btn')?.addEventListener('click', executePendingBankReset);

      document.addEventListener('contextmenu', (e) => {
        const card = e.target.closest('[data-hf-card]');
        if (card) {
          e.preventDefault();
          e.stopPropagation();
          const level = card.dataset.hfLevel || 'chapter';
          const subj = card.dataset.hfSubj || '';
          const chap = card.dataset.hfChap || '';
          const mod = card.dataset.hfMod || '';
          const ex = card.dataset.hfEx || '';
          const label = level === 'chapter' ? chap : (level === 'module' ? mod : ex);
          showFolderCtxMenuAt(e.clientX, e.clientY, label, { level, subj, chap, mod, ex, inPractice: !!card.closest('#view-practice') }, true);
          return;
        }
        const subjCard = e.target.closest('#view-bank [data-bank-subj]');
        if (subjCard) {
          e.preventDefault();
          e.stopPropagation();
          const subj = subjCard.dataset.bankSubj || '';
          if (!subj) return;
          showFolderCtxMenuAt(e.clientX, e.clientY, subj, { level: 'subject', subj, inPractice: false }, false);
          return;
        }
        const bookCard = e.target.closest('#view-bank [data-open-folder][data-folder-ctx="bank"]');
        if (bookCard && bookCard.dataset.openFolder && bookCard.tagName !== 'BUTTON') {
          e.preventDefault();
          e.stopPropagation();
          const folderId = bookCard.dataset.openFolder;
          const fObj = state.folders.find((x) => x.id === folderId);
          showFolderCtxMenuAt(e.clientX, e.clientY, fObj?.name || 'Folder', { level: 'bookFolder', folderId, inPractice: false }, false);
          return;
        }
      });

      folderCtxMenu?.querySelectorAll('[data-fcm-act]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!activeCtxFolder) return;
          const ctx = activeCtxFolder;
          const { level, subj, chap, mod, ex, folderId, inPractice } = ctx;
          const act = btn.dataset.fcmAct;
          hideFolderCtxMenu();

          if (act === 'open') {
            if (level === 'subject') {
              state.bankOpenSubject = subj;
              state.bankOpenChapter = '';
              state.bankOpenModule = '';
              state.bankOpenExercise = '';
              renderBank();
              return;
            }
            if (level === 'bookFolder') {
              state.bankFolderId = folderId;
              renderBank();
              return;
            }
            if (inPractice) {
              if (level === 'chapter') { state.pracOpenChapter = chap; state.pracOpenModule = ''; }
              else if (level === 'module') { state.pracOpenModule = mod; }
              else {
                const modQs = state.questions.filter((q) => (q.subject || 'General') === subj && (q.topic || '') === chap && (q.module || '') === mod && (q.exercise || '') === ex);
                startPracticeWithList(sortAndFilterQuestions(modQs, 'prac'), `${subj} › ${chap} › ${mod} › ${ex}`);
                return;
              }
              renderPracticeHubSubjects();
            } else {
              if (level === 'chapter') { state.bankOpenChapter = chap; state.bankOpenModule = ''; state.bankOpenExercise = ''; }
              else if (level === 'module') { state.bankOpenModule = mod; state.bankOpenExercise = ''; }
              else { state.bankOpenExercise = ex; }
              renderBank();
            }
          } else if (act === 'autocat') {
            if (typeof window.autoCategorizeExerciseSubfolders === 'function') {
              const qs = getMatchingQsForFolder(level, subj, chap, mod, ex);
              window.autoCategorizeExerciseSubfolders(qs);
            }
          } else if (act === 'rerender-hd') {
            const qs = folderId ? getQuestionsInFolder(folderId, true) : getMatchingQsForFolder(level, subj, chap, mod, ex);
            const scopeLbl = [subj, chap, mod, ex].filter(Boolean).join(' › ') || 'Folder';
            window.rerenderQuestionCropsInHd?.(qs, { scopeLabel: scopeLbl });
          } else if (act === 'reparse-pdf') {
            const qs = folderId ? getQuestionsInFolder(folderId, true) : getMatchingQsForFolder(level, subj, chap, mod, ex);
            const scopeLbl = [subj, chap, mod, ex].filter(Boolean).join(' › ') || 'Folder';
            window.promptReparseScopeStoredPdfs?.(qs, scopeLbl);
          } else if (act === 'reset') {
            promptResetForCtxFolder(ctx);
          } else if (act === 'delete') {
            deleteHierFolderSafe(level, subj, chap, mod, ex);
          } else {
            openHierFolderModal(act, level, subj, chap, mod, ex);
          }
        });
      });

      document.addEventListener('click', (e) => {
        if (folderCtxMenu && !folderCtxMenu.classList.contains('hidden') && !e.target.closest('#folder-context-menu')) {
          hideFolderCtxMenu();
        }
      });
      document.addEventListener('scroll', hideFolderCtxMenu, true);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { hideFolderCtxMenu(); closeBankResetModal(); } });

      // ==================== HOLD RIGHT-CLICK (DESKTOP) & LONG-PRESS (MOBILE) TO OPEN PDF / MANAGE ====================
      let rcHoldTimer = null;
      let rcHoldTriggered = false;
      let rcSuppressCtxUntil = 0;
      let rcStartX = 0, rcStartY = 0;

      const cancelRcHold = () => {
        if (rcHoldTimer) { clearTimeout(rcHoldTimer); rcHoldTimer = null; }
      };

      const executeHoldPdfAction = async (targetEl) => {
        if (!targetEl) return false;
        const stagedSolBox = targetEl.closest('[data-staged-sol-box]');
        const pracSolBlock = targetEl.closest('#practice-feedback');
        const cbtRevSol = targetEl.closest('[data-cbt-rev-sol]');
        const cbtSolverArea = targetEl.closest('#cbt-q-body');
        const bankCard = targetEl.closest('[data-bank-qcard]');
        const pracPrevCard = targetEl.closest('[data-prac-qid]');
        const pracSolverArea = targetEl.closest('#practice-container');
        const stagedCard = targetEl.closest('[data-staged-card]');
        if (!stagedSolBox && !pracSolBlock && !cbtRevSol && !cbtSolverArea && !bankCard && !pracPrevCard && !pracSolverArea && !stagedCard) return false;

        // 1. Solution PDF targets
        if (stagedSolBox) {
          const qNum = parseInt(stagedSolBox.dataset.stagedSolBox, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          const targetDocKey = state.docs.solutions.pdfDoc ? 'solutions' : 'questions';
          const solPage = item?.solutionPageNum || 1;
          if (state.docs[targetDocKey].pdfDoc) {
            if (state.activeDocKey !== targetDocKey) await switchActiveDoc(targetDocKey);
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const pgCard = document.querySelector(`#pdf-pages-stream .pdf-page-card[data-page="${solPage}"]`);
            const dropzone = document.getElementById('pdf-dropzone');
            if (pgCard) {
              await renderSinglePdfPageInStream(solPage);
              if (dropzone) {
                const targetTop = pgCard.getBoundingClientRect().top - dropzone.getBoundingClientRect().top + dropzone.scrollTop - 16;
                dropzone.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
              } else {
                pgCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
              if (item) highlightStagedOverlay(item.qNum, 'solution', solPage, 3800);
              const hlSolOv = pgCard.querySelector('.saved-overlay.highlight-overlay');
              if (hlSolOv && dropzone) {
                const ovTop = hlSolOv.getBoundingClientRect().top - dropzone.getBoundingClientRect().top + dropzone.scrollTop - Math.max(40, dropzone.clientHeight * 0.25);
                dropzone.scrollTo({ top: Math.max(0, ovTop), behavior: 'smooth' });
              }
              const wrap = pgCard.querySelector('.pdf-canvas-wrap') || pgCard;
              wrap.classList.add('ring-4', 'ring-amber-400');
              setTimeout(() => wrap.classList.remove('ring-4', 'ring-amber-400'), 2000);
              showToast(`Teleported to ${targetDocKey === 'solutions' ? 'Solutions' : 'Questions'} PDF — Page ${solPage}`, 'info');
            }
          } else {
            showToast('No Solution/Question PDF loaded to jump to.', 'info');
          }
          return true;
        }
        if (pracSolBlock) {
          const q = state.practiceList && state.practiceList[state.practiceIndex];
          if (q) openSolutionPdfModal(q);
          return true;
        }
        if (cbtRevSol) {
          const qid = cbtRevSol.dataset.cbtRevSol;
          const it = state.cbtViewingResult?.items?.find((x) => x.questionId === qid);
          const dbQ = state.questions.find((x) => x.id === qid);
          if (it || dbQ) openSolutionPdfModal(it || dbQ);
          return true;
        }

        // 2. Question PDF targets
        if (cbtSolverArea) {
          const q = state.cbtActive?.questions?.[state.cbtActive.currentIndex];
          if (q) openQuestionPdfModal(q);
          return true;
        }
        if (bankCard) {
          const q = state.questions.find((x) => x.id === bankCard.dataset.bankQcard);
          if (q) openQuestionPdfModal(q);
          return true;
        }
        if (pracPrevCard) {
          const q = state.questions.find((x) => x.id === pracPrevCard.dataset.pracQid);
          if (q) openQuestionPdfModal(q);
          return true;
        }
        if (pracSolverArea) {
          const q = state.practiceList && state.practiceList[state.practiceIndex];
          if (q) openQuestionPdfModal(q);
          return true;
        }
        if (stagedCard) {
          const qNum = parseInt(stagedCard.dataset.stagedCard, 10);
          const item = state.staged.find((s) => s.qNum === qNum);
          const targetPage = item?.pageNum || 1;
          if (item && item.sourcePdfName && state.docs.questions.name !== item.sourcePdfName && typeof window._efLoadBatchPdfIntoViewer === 'function' && state.batchSourceFiles?.has(item.sourcePdfName)) {
            showToast(`Loading "${item.sourcePdfName}" to jump to Q${item.qNum}...`, 'info');
            await window._efLoadBatchPdfIntoViewer(item.sourcePdfName);
          }
          if (item && state.docs.questions.pdfDoc) {
            if (state.activeDocKey !== 'questions') {
              await switchActiveDoc('questions');
            }
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const pgCard = document.querySelector(`#pdf-pages-stream .pdf-page-card[data-page="${targetPage}"]`);
            const dropzone = document.getElementById('pdf-dropzone');
            if (pgCard) {
              await renderSinglePdfPageInStream(targetPage);
              if (dropzone) {
                const targetTop = pgCard.getBoundingClientRect().top - dropzone.getBoundingClientRect().top + dropzone.scrollTop - 16;
                dropzone.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
              } else {
                pgCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
              highlightStagedOverlay(item.qNum, 'question', targetPage, 3800);
              const hlOv = pgCard.querySelector('.saved-overlay.highlight-overlay');
              if (hlOv && dropzone) {
                const ovTop = hlOv.getBoundingClientRect().top - dropzone.getBoundingClientRect().top + dropzone.scrollTop - Math.max(40, dropzone.clientHeight * 0.25);
                dropzone.scrollTo({ top: Math.max(0, ovTop), behavior: 'smooth' });
              }
              const wrap = pgCard.querySelector('.pdf-canvas-wrap') || pgCard;
              wrap.classList.add('ring-4', 'ring-amber-400');
              setTimeout(() => wrap.classList.remove('ring-4', 'ring-amber-400'), 2000);
              showToast(`Teleported to Q${item.qNum} — Page ${targetPage} (highlighted in yellow)`, 'info');
            }
          } else {
            showToast('No Question PDF loaded to jump to.', 'info');
          }
          return true;
        }
        return false;
      };

      // Desktop right-click hold (button === 2)
      document.addEventListener('mousedown', (e) => {
        if (e.button !== 2) return;
        if (e.target.closest('[data-hf-card], .saved-overlay')) return;
        const holdTarget = e.target.closest('[data-staged-sol-box], #practice-feedback, [data-cbt-rev-sol], #cbt-q-body, [data-bank-qcard], [data-prac-qid], #practice-container, [data-staged-card]');
        if (!holdTarget) return;

        rcHoldTriggered = false;
        rcStartX = e.clientX;
        rcStartY = e.clientY;
        cancelRcHold();
        const origTarget = e.target;

        rcHoldTimer = setTimeout(async () => {
          rcHoldTimer = null;
          rcHoldTriggered = true;
          rcSuppressCtxUntil = Date.now() + 800;
          await executeHoldPdfAction(origTarget);
        }, 260);
      });

      document.addEventListener('mousemove', (e) => {
        if (!rcHoldTimer) return;
        if (Math.hypot(e.clientX - rcStartX, e.clientY - rcStartY) > 18) cancelRcHold();
      });
      document.addEventListener('mouseup', (e) => { if (e.button === 2) cancelRcHold(); });

      // Mobile / Touch long-press support (zero effect on desktop mouse users!)
      let touchHoldTimer = null;
      let touchStartX = 0, touchStartY = 0;
      const cancelTouchHold = () => {
        if (touchHoldTimer) { clearTimeout(touchHoldTimer); touchHoldTimer = null; }
      };
      document.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) { cancelTouchHold(); return; }
        const t = e.touches[0];
        const targetEl = e.target;
        if (targetEl.closest('input, textarea, select, button, a')) return;

        const ovEl = targetEl.closest('.saved-overlay');
        const hfCard = targetEl.closest('[data-hf-card]');
        const subjOrBookTouch = targetEl.closest('#view-bank [data-bank-subj], #view-bank [data-open-folder][data-folder-ctx="bank"]');
        const pdfHoldTarget = targetEl.closest('[data-staged-sol-box], #practice-feedback, [data-cbt-rev-sol], #cbt-q-body, [data-bank-qcard], [data-prac-qid], #practice-container, [data-staged-card]');
        if (!ovEl && !hfCard && !subjOrBookTouch && !pdfHoldTarget) return;

        touchStartX = t.clientX;
        touchStartY = t.clientY;
        cancelTouchHold();

        touchHoldTimer = setTimeout(async () => {
          touchHoldTimer = null;
          rcSuppressCtxUntil = Date.now() + 900;
          if (navigator.vibrate) { try { navigator.vibrate(25); } catch {} }

          if (ovEl) {
            const labelTxt = ovEl.dataset.ovQnum ? `Q${ovEl.dataset.ovQnum}` : 'crop';
            removeOverlayByDataset(ovEl);
            showToast(`Deleted ${labelTxt} & renumbered`, 'info');
            return;
          }
          if (hfCard) {
            const level = hfCard.dataset.hfLevel || 'chapter';
            const subj = hfCard.dataset.hfSubj || '';
            const chap = hfCard.dataset.hfChap || '';
            const mod = hfCard.dataset.hfMod || '';
            const ex = hfCard.dataset.hfEx || '';
            const label = level === 'chapter' ? chap : (level === 'module' ? mod : ex);
            showFolderCtxMenuAt(touchStartX, touchStartY, label, { level, subj, chap, mod, ex, inPractice: !!hfCard.closest('#view-practice') }, true);
            return;
          }
          const subjTouch = targetEl.closest('#view-bank [data-bank-subj]');
          if (subjTouch && subjTouch.dataset.bankSubj) {
            showFolderCtxMenuAt(touchStartX, touchStartY, subjTouch.dataset.bankSubj, { level: 'subject', subj: subjTouch.dataset.bankSubj, inPractice: false }, false);
            return;
          }
          const bookTouch = targetEl.closest('#view-bank [data-open-folder][data-folder-ctx="bank"]');
          if (bookTouch && bookTouch.dataset.openFolder && bookTouch.tagName !== 'BUTTON') {
            const fid = bookTouch.dataset.openFolder;
            const fObj = state.folders.find((x) => x.id === fid);
            showFolderCtxMenuAt(touchStartX, touchStartY, fObj?.name || 'Folder', { level: 'bookFolder', folderId: fid, inPractice: false }, false);
            return;
          }
          await executeHoldPdfAction(targetEl);
        }, 420);
      }, { passive: true });
      document.addEventListener('touchmove', (e) => {
        if (!touchHoldTimer || e.touches.length !== 1) return;
        const t = e.touches[0];
        if (Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY) > 12) cancelTouchHold();
      }, { passive: true });
      document.addEventListener('touchend', cancelTouchHold, { passive: true });
      document.addEventListener('touchcancel', cancelTouchHold, { passive: true });

      document.addEventListener('contextmenu', (e) => {
        if (rcHoldTriggered || rcHoldTimer || Date.now() < rcSuppressCtxUntil || e.target.closest('[data-staged-card] img, [data-staged-sol-box] img, #practice-container img, [data-bank-qcard] img')) {
          e.preventDefault();
          if (rcHoldTriggered) rcHoldTriggered = false;
        }
      });


      // ==================== KEYBOARD NAVIGATION & ANSWERING (PRACTICE + CBT TEST MODE) ====================
      state.kbMatrixActiveRow = '';

      function highlightActiveMatrixRow(containerEl, attrName, rowKey) {
        if (!containerEl) return;
        containerEl.querySelectorAll(`[${attrName}]`).forEach((el) => {
          const isAct = el.getAttribute(attrName) === rowKey;
          el.classList.toggle('ring-2', isAct);
          el.classList.toggle('ring-indigo-500', isAct);
          el.classList.toggle('bg-indigo-50/70', isAct);
        });
      }

      document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        // Skip if any modal is open
        const anyModalOpen = Array.from(document.querySelectorAll('.fixed.inset-0')).some((m) => !m.classList.contains('hidden'));
        if (anyModalOpen) return;

        const inPractice = !document.getElementById('view-practice')?.classList.contains('hidden')
          && !document.getElementById('practice-solver-view')?.classList.contains('hidden')
          && state.practiceList && state.practiceList.length > 0;
        const inCbt = !document.getElementById('view-cbt')?.classList.contains('hidden')
          && !document.getElementById('cbt-active-view')?.classList.contains('hidden')
          && state.cbtActive;

        if (!inPractice && !inCbt) return;

        const activeTag = (document.activeElement?.tagName || '').toLowerCase();
        const isTypingText = activeTag === 'textarea' || (activeTag === 'input' && document.activeElement.id !== 'practice-num-input' && document.activeElement.id !== 'cbt-num-input');
        if (isTypingText) return;

        const q = inPractice
          ? state.practiceList[state.practiceIndex]
          : state.cbtActive.questions[state.cbtActive.currentIndex];
        if (!q) return;

        // 1. Arrow Key Navigation
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          state.kbMatrixActiveRow = '';
          if (inPractice) {
            if (state.practiceIndex > 0) { state.practiceIndex--; loadPracticeQuestion(); }
          } else {
            if (state.cbtActive.currentIndex > 0) jumpToCbtQuestion(state.cbtActive.currentIndex - 1);
          }
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          state.kbMatrixActiveRow = '';
          if (inPractice) {
            if (state.practiceIndex < state.practiceList.length - 1) { state.practiceIndex++; loadPracticeQuestion(); }
          } else {
            if (state.cbtActive.currentIndex < state.cbtActive.questions.length - 1) jumpToCbtQuestion(state.cbtActive.currentIndex + 1);
          }
          return;
        }

        // 2. Enter Key: Submit / Check -> Next Question (Practice) or Save & Next / Save & Submit (CBT)
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
            document.activeElement.blur();
          }
          state.kbMatrixActiveRow = '';
          if (inPractice) {
            if (!state.practiceChecked) {
              const chkBtn = document.getElementById('practice-check-btn');
              if (chkBtn) { chkBtn.click(); chkBtn.blur(); }
            } else if (state.practiceIndex < state.practiceList.length - 1) {
              state.practiceIndex++;
              loadPracticeQuestion();
            }
          } else {
            document.getElementById('cbt-save-next-btn')?.click();
          }
          return;
        }

        const keyUpper = e.key.toUpperCase();

        if (inPractice) {
          if (keyUpper === 'R') {
            e.preventDefault();
            if (e.shiftKey && state.practiceChecked) {
              document.getElementById('practice-reattempt-btn')?.click();
            } else {
              document.getElementById('practice-reset-timer-btn')?.click();
              showToast('Timer reset to 00:00', 'info');
            }
            return;
          }
          if (keyUpper === 'B' && (e.shiftKey || state.practiceChecked || !isOptionBasedType(q.type))) {
            e.preventDefault();
            window.togglePracticeQuestionBookmark?.(q);
            return;
          }
          if (keyUpper === 'S') {
            e.preventDefault();
            if (state.practiceWrongPending) {
              document.getElementById('practice-check-btn')?.click();
            } else if (state.practiceChecked) {
              document.getElementById('prac-toggle-sol-btn')?.click();
            } else if (q.type === 'Subjective') {
              document.getElementById('practice-check-btn')?.click();
            } else if (typeof revealPracticeObjectiveSolution === 'function') {
              revealPracticeObjectiveSolution(q, true, true);
            }
            return;
          }
          if (state.practiceChecked) return;
        }

        // 3. MCQ / Multiple Correct / Paragraph MCQ: 1-4 or A-D
        if (isOptionBasedType(q.type)) {
          const map14 = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', 'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D' };
          const opt = map14[keyUpper];
          if (opt) {
            e.preventDefault();
            if (inPractice) {
              document.querySelector(`#practice-container .practice-opt-btn[data-opt="${opt}"]`)?.click();
            } else {
              document.querySelector(`#cbt-q-body .cbt-opt-btn[data-cbt-opt="${opt}"]`)?.click();
            }
          }
          return;
        }

        // 4. Numerical: Auto-capture digits, decimal, minus, backspace without clicking the input
        if (q.type === 'Numerical') {
          const numInp = document.getElementById(inPractice ? 'practice-num-input' : 'cbt-num-input');
          if (!numInp) return;
          if (/^[0-9.\-]$/.test(e.key)) {
            if (document.activeElement !== numInp) {
              e.preventDefault();
              numInp.value = (numInp.value || '') + e.key;
              numInp.dispatchEvent(new Event('input', { bubbles: true }));
            }
          } else if (e.key === 'Backspace') {
            if (document.activeElement !== numInp) {
              e.preventDefault();
              numInp.value = (numInp.value || '').slice(0, -1);
              numInp.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }
          return;
        }

        // 5. Matrix Match: 2-key combo (Row key -> Col key)
        if (q.type === 'Matrix Match') {
          const schema = getMatrixSchema(q);
          const containerEl = document.getElementById(inPractice ? 'practice-container' : 'cbt-q-body');
          const rowAttr = inPractice ? 'data-matrix-row-wrap' : 'data-cbt-matrix-row-wrap';
          const btnSel = (r, c) => inPractice
            ? `.practice-matrix-btn[data-matrix-row="${r}"][data-matrix-col="${c}"]`
            : `.cbt-matrix-btn[data-cbt-matrix-row="${r}"][data-cbt-matrix-col="${c}"]`;

          // Check if key matches a row (direct row letter or 1..N when no row selected yet)
          if (schema.rows.includes(keyUpper)) {
            e.preventDefault();
            state.kbMatrixActiveRow = keyUpper;
            highlightActiveMatrixRow(containerEl, rowAttr, keyUpper);
            return;
          }
          if (!state.kbMatrixActiveRow && /^[1-9]$/.test(e.key)) {
            const rIdx = parseInt(e.key, 10) - 1;
            if (schema.rows[rIdx]) {
              e.preventDefault();
              state.kbMatrixActiveRow = schema.rows[rIdx];
              highlightActiveMatrixRow(containerEl, rowAttr, state.kbMatrixActiveRow);
              return;
            }
          }
          // Check if key matches a column when a row is active (direct col letter or 1..N)
          if (state.kbMatrixActiveRow) {
            let targetCol = '';
            if (schema.cols.includes(keyUpper)) targetCol = keyUpper;
            else if (/^[1-9]$/.test(e.key)) {
              const cIdx = parseInt(e.key, 10) - 1;
              if (schema.cols[cIdx]) targetCol = schema.cols[cIdx];
            }
            if (targetCol) {
              e.preventDefault();
              const activeR = state.kbMatrixActiveRow;
              containerEl?.querySelector(btnSel(activeR, targetCol))?.click();
              // Re-highlight active row after CBT re-render
              setTimeout(() => {
                const freshEl = document.getElementById(inPractice ? 'practice-container' : 'cbt-q-body');
                highlightActiveMatrixRow(freshEl, rowAttr, activeR);
              }, 0);
            }
          }
        }
      });

      // Hierarchy Folder Modal (Add / Move / Merge / Split)
      const closeHierModal = () => document.getElementById('hier-folder-modal').classList.add('hidden');
      document.getElementById('close-hier-modal-btn')?.addEventListener('click', closeHierModal);
      document.getElementById('cancel-hier-modal-btn')?.addEventListener('click', closeHierModal);
      document.getElementById('hier-split-by')?.addEventListener('change', (e) => {
        const v = e.target.value;
        document.getElementById('hier-split-range-wrap').classList.toggle('hidden', v !== 'range');
        document.getElementById('hier-split-type-wrap').classList.toggle('hidden', v !== 'type');
      });

      document.getElementById('hier-folder-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const mode = document.getElementById('hier-action-mode').value;
        const level = document.getElementById('hier-level').value;
        const origSubj = document.getElementById('hier-orig-subj').value;
        const origChap = document.getElementById('hier-orig-chap').value;
        const origMod = document.getElementById('hier-orig-mod').value;
        const origEx = document.getElementById('hier-orig-ex').value;

        if (mode === 'add') {
          const nChap = document.getElementById('hier-inp-chap').value.trim();
          const nMod = document.getElementById('hier-inp-mod').value.trim();
          const nEx = document.getElementById('hier-inp-ex').value.trim();
          if (level === 'chapter') {
            if (!nChap) { showToast('Enter a chapter name.', 'error'); return; }
            const chosenSec = document.getElementById('hier-inp-sec')?.value || '';
            addHierFolderEntry({ level: 'chapter', subject: origSubj, topic: nChap, module: '', exercise: '' });
            registerCategoryPath(origSubj, nChap, '', '');
            addChapterToStore(origSubj, nChap, chosenSec);
          } else if (level === 'module') {
            if (!nMod) { showToast('Enter a folder name.', 'error'); return; }
            addHierFolderEntry({ level: 'module', subject: origSubj, topic: origChap, module: nMod, exercise: '' });
            registerCategoryPath(origSubj, origChap, nMod, '');
          } else {
            if (!nEx) { showToast('Enter a sub-folder name.', 'error'); return; }
            addHierFolderEntry({ level: 'exercise', subject: origSubj, topic: origChap, module: origMod, exercise: nEx });
            registerCategoryPath(origSubj, origChap, origMod, nEx);
          }
          await saveCategoriesToDB();
          closeHierModal();
          refreshGlobalCountsAndSelects();
          renderBank();
          renderPracticeHub();
          showToast('Folder created!');
          return;
        }

        if (mode === 'move') {
          const newSubj = document.getElementById('hier-inp-subj').value.trim() || origSubj;
          const newChap = document.getElementById('hier-inp-chap').value.trim();
          const newMod = document.getElementById('hier-inp-mod').value.trim();
          const newEx = document.getElementById('hier-inp-ex').value.trim();
          const qs = getMatchingQsForFolder(level, origSubj, origChap, origMod, origEx);
          for (const q of qs) {
            q.subject = newSubj;
            if (level === 'chapter') {
              q.topic = newChap;
            } else if (level === 'module') {
              q.topic = newChap;
              q.module = newMod;
            } else {
              q.topic = newChap;
              q.module = newMod;
              q.exercise = newEx;
            }
            await idbPut('questions', q);
          }
          state.hierFolders.forEach((f) => {
            if ((f.subject || '') !== origSubj) return;
            if (level === 'chapter' && (f.topic || '') === origChap) { f.subject = newSubj; f.topic = newChap; }
            else if (level === 'module' && (f.topic || '') === origChap && (f.module || '') === origMod) { f.subject = newSubj; f.topic = newChap; f.module = newMod; }
            else if (level === 'exercise' && (f.topic || '') === origChap && (f.module || '') === origMod && (f.exercise || '') === origEx) { f.subject = newSubj; f.topic = newChap; f.module = newMod; f.exercise = newEx; }
          });
          persistHierFolders();
          if (level === 'chapter') {
            renameChapterInStore(origSubj, origChap, newSubj, newChap);
            await saveCategoriesToDB();
          }
          await flushQuestionsLightIndexNow();
          closeHierModal();
          refreshGlobalCountsAndSelects();
          renderBank();
          renderPracticeHub();
          showToast(`Moved/renamed folder (${qs.length} Qs updated)!`);
          return;
        }

        if (mode === 'merge') {
          const customTarget = document.getElementById('hier-merge-target-input').value.trim();
          const selectTarget = document.getElementById('hier-merge-target-select').value.trim();
          const targetName = customTarget || selectTarget;
          if (!targetName) { showToast('Choose or type a target folder name.', 'error'); return; }
          const qs = getMatchingQsForFolder(level, origSubj, origChap, origMod, origEx);
          for (const q of qs) {
            if (level === 'chapter') q.topic = targetName;
            else if (level === 'module') q.module = targetName;
            else q.exercise = targetName;
            await idbPut('questions', q);
          }
          state.hierFolders = state.hierFolders.filter((f) => {
            if ((f.subject || '') !== origSubj) return true;
            if (level === 'chapter') return (f.topic || '') !== origChap;
            if (level === 'module') return !((f.topic || '') === origChap && (f.module || '') === origMod);
            return !((f.topic || '') === origChap && (f.module || '') === origMod && (f.exercise || '') === origEx);
          });
          persistHierFolders();
          if (level === 'chapter' && origChap !== targetName) {
            removeChapterFromStore(origSubj, origChap);
            addChapterToStore(origSubj, targetName);
            await saveCategoriesToDB();
          }
          await flushQuestionsLightIndexNow();
          closeHierModal();
          refreshGlobalCountsAndSelects();
          renderBank();
          renderPracticeHub();
          showToast(`Merged ${qs.length} Qs into "${targetName}"!`);
          return;
        }

        if (mode === 'split') {
          const newName = document.getElementById('hier-split-new-name').value.trim();
          if (!newName) { showToast('Enter a name for the new split folder.', 'error'); return; }
          const splitBy = document.getElementById('hier-split-by').value;
          const qs = sortAndFilterQuestions(getMatchingQsForFolder(level, origSubj, origChap, origMod, origEx), 'bank');
          let toMove = [];
          if (splitBy === 'range') {
            const picked = parsePositionRange(document.getElementById('hier-split-range').value, qs.length);
            toMove = qs.filter((_, idx) => picked.has(idx + 1));
          } else if (splitBy === 'half') {
            toMove = qs.slice(Math.ceil(qs.length / 2));
          } else if (splitBy === 'type') {
            const tVal = document.getElementById('hier-split-type').value;
            toMove = qs.filter((q) => (q.type || 'MCQ') === tVal);
          }
          if (toMove.length === 0) { showToast('No questions matched that split rule.', 'error'); return; }
          for (const q of toMove) {
            if (level === 'chapter') q.topic = newName;
            else if (level === 'module') q.module = newName;
            else q.exercise = newName;
            await idbPut('questions', q);
          }
          addHierFolderEntry({
            level,
            subject: origSubj,
            topic: level === 'chapter' ? newName : origChap,
            module: level === 'module' ? newName : (level === 'exercise' ? origMod : ''),
            exercise: level === 'exercise' ? newName : ''
          });
          await flushQuestionsLightIndexNow();
          closeHierModal();
          refreshGlobalCountsAndSelects();
          renderBank();
          renderPracticeHub();
          showToast(`Split ${toMove.length} Qs into "${newName}"!`);
        }
      });

      document.getElementById('close-lightbox-btn').addEventListener('click', () => document.getElementById('image-lightbox-modal').classList.add('hidden'));
      document.getElementById('image-lightbox-modal').addEventListener('click', (e) => {
        if (e.target.id === 'image-lightbox-modal') e.currentTarget.classList.add('hidden');
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') document.getElementById('image-lightbox-modal').classList.add('hidden');
      });

      // Delegated clicks inside Bank (Books, Subjects, Question Cards, Multi-Select, Click-to-Practice)
      document.getElementById('view-bank').addEventListener('click', async (e) => {
        const selChk = e.target.closest('input[data-bank-select-q]');
        if (selChk) {
          e.stopPropagation();
          const qid = selChk.dataset.bankSelectQ;
          if (selChk.checked) state.bankSelectedIds.add(qid);
          else state.bankSelectedIds.delete(qid);
          updateBankBulkBar();
          const card = selChk.closest('[data-bank-qcard]');
          if (card) {
            card.classList.toggle('border-blue-500', selChk.checked);
            card.classList.toggle('ring-2', selChk.checked);
            card.classList.toggle('ring-blue-200', selChk.checked);
          }
          return;
        }

        const recMissingBtn = e.target.closest('[data-recover-qimg]');
        if (recMissingBtn) {
          e.stopPropagation();
          const qid = recMissingBtn.dataset.recoverQimg;
          const qObj = getQuestionByIdFast(qid);
          if (qObj && typeof window.recoverMissingQuestionImagesFromStoredPdfs === 'function') {
            recMissingBtn.disabled = true;
            recMissingBtn.textContent = 'Recovering...';
            const res = await window.recoverMissingQuestionImagesFromStoredPdfs([qObj]);
            if (res.recovered > 0) {
              showToast('Recovered question image from stored PDF!', 'success');
              renderBank();
              renderPracticeHub();
            } else {
              recMissingBtn.disabled = false;
              recMissingBtn.textContent = 'Recover from PDF';
              showToast('Could not auto-recover — click Edit to re-crop or re-import source PDF.', 'info');
            }
          }
          return;
        }
        const recBatchBtn = e.target.closest('[data-recover-missing-batch]');
        if (recBatchBtn) {
          e.stopPropagation();
          const ids = String(recBatchBtn.dataset.recoverIds || '').split(',').filter(Boolean);
          const targets = ids.map((id) => getQuestionByIdFast(id)).filter(Boolean);
          if (targets.length > 0 && typeof window.recoverMissingQuestionImagesFromStoredPdfs === 'function') {
            recBatchBtn.disabled = true;
            const res = await window.recoverMissingQuestionImagesFromStoredPdfs(targets, (done, total) => {
              recBatchBtn.textContent = `Repairing ${done}/${total}...`;
            });
            showToast(`Recovered ${res.recovered} image(s)${res.failed > 0 ? ` (${res.failed} could not be recovered)` : ''}!`, res.recovered > 0 ? 'success' : 'info');
            renderBank();
            renderPracticeHub();
          }
          return;
        }
        const autocatChapBtn = e.target.closest('[data-autocat-chap]');
        if (autocatChapBtn) {
          e.stopPropagation();
          const qs = getMatchingQsForFolder('chapter', state.bankOpenSubject, state.bankOpenChapter, '', '');
          if (typeof window.autoCategorizeExerciseSubfolders === 'function') {
            autocatChapBtn.disabled = true;
            await window.autoCategorizeExerciseSubfolders(qs);
            autocatChapBtn.disabled = false;
          }
          return;
        }
        const autocatModBtn = e.target.closest('[data-autocat-mod]');
        if (autocatModBtn) {
          e.stopPropagation();
          const qs = getMatchingQsForFolder('module', state.bankOpenSubject, state.bankOpenChapter, state.bankOpenModule, '');
          if (typeof window.autoCategorizeExerciseSubfolders === 'function') {
            autocatModBtn.disabled = true;
            await window.autoCategorizeExerciseSubfolders(qs);
            autocatModBtn.disabled = false;
          }
          return;
        }
        const hfAdd = e.target.closest('[data-hf-add]');
        if (hfAdd) {
          e.stopPropagation();
          openHierFolderModal('add', hfAdd.dataset.hfAdd, hfAdd.dataset.hfSubj || '', hfAdd.dataset.hfChap || '', hfAdd.dataset.hfMod || '', '');
          return;
        }
        const hfAct = e.target.closest('[data-hf-act]');
        if (hfAct) {
          e.stopPropagation();
          const act = hfAct.dataset.hfAct;
          const lvl = hfAct.dataset.hfLevel;
          const s = hfAct.dataset.hfSubj || '';
          const c = hfAct.dataset.hfChap || '';
          const m = hfAct.dataset.hfMod || '';
          const ex = hfAct.dataset.hfEx || '';
          if (act === 'delete') deleteHierFolderSafe(lvl, s, c, m, ex);
          else openHierFolderModal(act, lvl, s, c, m, ex);
          return;
        }
        const navBtn = e.target.closest('[data-bank-nav]');
        if (navBtn) {
          const lvl = navBtn.dataset.bankNav;
          if (lvl === 'root') { state.bankOpenSubject = ''; state.bankOpenChapter = ''; state.bankOpenModule = ''; state.bankOpenExercise = ''; }
          else if (lvl === 'subj') { state.bankOpenChapter = ''; state.bankOpenModule = ''; state.bankOpenExercise = ''; }
          else if (lvl === 'chap') { state.bankOpenModule = ''; state.bankOpenExercise = ''; }
          else if (lvl === 'mod') { state.bankOpenExercise = ''; }
          renderBank();
          return;
        }
        const repHierBtn = e.target.closest('[data-report-hier]');
        if (repHierBtn) {
          e.stopPropagation();
          const subj = repHierBtn.dataset.repSubj || '';
          const chap = repHierBtn.dataset.repChap || '';
          const mod = repHierBtn.dataset.repMod || '';
          const ex = repHierBtn.dataset.repEx || '';
          const label = [subj, chap, mod, ex].filter(Boolean).join(' › ');
          openReportIssueModal('Other PDF Parsing Issue', {
            kind: repHierBtn.dataset.reportHier || 'hierarchy_folder',
            label,
            affectedLabel: label,
            subject: subj,
            chapter: chap,
            module: mod,
            exercise: ex
          });
          return;
        }
        const repFldBtn = e.target.closest('[data-report-folder]');
        if (repFldBtn) {
          e.stopPropagation();
          const f = state.folders.find((x) => x.id === repFldBtn.dataset.reportFolder);
          if (f) {
            const qs = getQuestionsInFolder(f.id, true);
            openReportIssueModal('Other PDF Parsing Issue', {
              kind: 'book_folder',
              label: `${f.isBook ? 'Book' : 'Folder'}: ${f.name} (${qs.length} Qs)`,
              affectedLabel: f.name,
              folderId: f.id,
              questionCount: qs.length
            });
          }
          return;
        }
        const pracFld = e.target.closest('[data-prac-folder]');
        if (pracFld) {
          e.stopPropagation();
          const f = state.folders.find((x) => x.id === pracFld.dataset.pracFolder);
          if (f) startPracticeWithList(getQuestionsInFolder(f.id, true), `${f.icon || ''} ${f.name}`);
          return;
        }
        const openFld = e.target.closest('[data-open-folder]');
        if (openFld && openFld.dataset.folderCtx === 'bank') {
          state.bankOpenFolderId = openFld.dataset.openFolder;
          renderBank();
          return;
        }
        const bankSubj = e.target.closest('[data-bank-subj]');
        if (bankSubj) {
          state.bankOpenSubject = bankSubj.dataset.bankSubj;
          state.bankOpenModule = ''; state.bankOpenChapter = ''; state.bankOpenExercise = '';
          renderBank();
          return;
        }
        const btn = e.target.closest('button[data-action]');
        if (btn) {
          e.stopPropagation();
          const q = state.questions.find((item) => item.id === btn.dataset.id);
          if (!q) return;
          if (btn.dataset.action === 'bookmark') { openBookmarkGroupModal(q, () => renderBank()); }
          else if (btn.dataset.action === 'assign-folder') openAssignFolderModal(q.id);
          else if (btn.dataset.action === 'view-q-pdf') openQuestionPdfModal(q);
          else if (btn.dataset.action === 'verify-sol') openSolutionPdfModal(q);
          else if (btn.dataset.action === 'report') {
            openReportIssueModal('Question Cropping / Split Error', {
              kind: 'bank_question',
              label: `${[q.subject, q.topic, q.module, q.exercise].filter(Boolean).join(' › ') || 'Question'} (${q.sourcePdf || 'Manual'}, p.${q.pageNum || 1})`,
              affectedLabel: `${q.sourcePdf || 'Bank Q'} p.${q.pageNum || 1}`,
              questionId: q.id,
              subject: q.subject || '',
              topic: q.topic || '',
              module: q.module || '',
              exercise: q.exercise || '',
              sourcePdf: q.sourcePdf || '',
              pageNum: q.pageNum || 1,
              type: q.type || 'MCQ',
              correctAnswer: q.correctAnswer || ''
            });
          }
          else if (btn.dataset.action === 'edit') loadQuestionIntoForm(q);
          else if (btn.dataset.action === 'delete') {
            openModal('Delete Question?', 'This will permanently remove the question from your local database.', 'Delete', async () => {
              state.bankSelectedIds.delete(q.id);
              await deleteQuestionFromDB(q.id); updateBankBulkBar(); renderBank(); showToast('Question deleted', 'info');
            }, true);
          }
          return;
        }
        // Clicking anywhere on a question card opens it directly in Practice Mode!
        const qCard = e.target.closest('[data-bank-qcard]');
        if (qCard) {
          const qid = qCard.dataset.bankQcard;
          const visibleQs = state.bankLastVisibleIds.map((id) => state.questions.find((x) => x.id === id)).filter(Boolean);
          const list = visibleQs.some((x) => x.id === qid) ? visibleQs : state.questions.filter((x) => x.id === qid);
          const startIdx = Math.max(0, list.findIndex((x) => x.id === qid));
          const q = list[startIdx];
          const title = [q?.subject, q?.module, q?.topic, q?.exercise].filter(Boolean).join(' › ') || 'Question Practice';
          startPracticeWithList(list, title, false, startIdx);
        }
      });

      // Folder Modal events
      document.getElementById('close-folder-modal-btn').addEventListener('click', () => document.getElementById('folder-modal').classList.add('hidden'));
      document.getElementById('cancel-folder-modal-btn').addEventListener('click', () => document.getElementById('folder-modal').classList.add('hidden'));
      document.getElementById('fld-kind-book').addEventListener('click', () => setFolderDraftKind(true));
      document.getElementById('fld-kind-folder').addEventListener('click', () => setFolderDraftKind(false));
      document.getElementById('fld-cover-input').addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          state.folderDraftCover = ev.target.result;
          const prev = document.getElementById('fld-cover-preview');
          prev.src = state.folderDraftCover;
          prev.classList.remove('hidden');
          document.getElementById('fld-clear-cover-btn').classList.remove('hidden');
        };
        reader.readAsDataURL(file);
      });
      document.getElementById('fld-clear-cover-btn').addEventListener('click', () => {
        state.folderDraftCover = '';
        document.getElementById('fld-cover-preview').classList.add('hidden');
        document.getElementById('fld-clear-cover-btn').classList.add('hidden');
        document.getElementById('fld-cover-input').value = '';
      });
      document.getElementById('folder-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const editId = document.getElementById('fld-edit-id').value;
        const existing = editId ? state.folders.find((f) => f.id === editId) : null;
        const folderObj = {
          id: editId || ('fld_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
          name: document.getElementById('fld-name').value.trim(),
          subtitle: document.getElementById('fld-subtitle').value.trim(),
          parentId: document.getElementById('fld-parent').value,
          isBook: state.folderDraftIsBook,
          icon: document.getElementById('fld-icon').value.trim() || (state.folderDraftIsBook ? '📘' : '📁'),
          theme: document.getElementById('fld-theme').value,
          coverImageDataUrl: state.folderDraftCover,
          createdAt: existing ? existing.createdAt : Date.now()
        };
        await saveFolderToDB(folderObj);
        document.getElementById('folder-modal').classList.add('hidden');
        renderBank();
        showToast(editId ? 'Updated Book / Folder!' : 'Created Book / Folder!');
      });

      // Assign-to-Folder Modal events
      document.getElementById('close-assign-folder-btn').addEventListener('click', () => document.getElementById('assign-folder-modal').classList.add('hidden'));
      document.getElementById('save-assign-folder-btn').addEventListener('click', async () => {
        const q = state.questions.find((x) => x.id === state.assignTargetQId);
        if (q) {
          const checked = Array.from(document.querySelectorAll('#assign-folder-list input[data-assign-fid]:checked')).map((el) => el.dataset.assignFid);
          q.folderIds = checked;
          await saveQuestionToDB(q);
          renderBank();
          showToast('Updated question folders!');
        }
        document.getElementById('assign-folder-modal').classList.add('hidden');
      });

      const _dbTransferEta = createEtaTracker({ alpha: 0.3, minUnits: 2, minElapsedMs: 2500 });
      let _dbTransferLastT0 = 0;
      const updateDbTransferUI = async (title, done, total, detail, t0) => {
        const modal = document.getElementById('db-transfer-modal');
        if (modal) modal.classList.remove('hidden');
        const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 100;
        if (t0 && t0 !== _dbTransferLastT0) {
          _dbTransferLastT0 = t0;
          _dbTransferEta.reset(t0);
        }
        const eta = (done > 0 && done < total && t0)
          ? _dbTransferEta.update(done, total)
          : '';
        const tEl = document.getElementById('db-transfer-title');
        const pEl = document.getElementById('db-transfer-pct');
        const bEl = document.getElementById('db-transfer-bar');
        const dEl = document.getElementById('db-transfer-detail');
        const eEl = document.getElementById('db-transfer-eta');
        if (tEl) tEl.textContent = title;
        if (pEl) pEl.textContent = `${pct}%`;
        if (bEl) bEl.style.width = `${pct}%`;
        if (dEl) dEl.textContent = detail;
        if (eEl) eEl.textContent = eta ? `ETA ${eta}` : '';
        setBgProgressTitle(`${title.replace(/\.\.\.$/, '')} ${pct}%`);
        await bgYield();
      };
      const hideDbTransferUI = () => document.getElementById('db-transfer-modal')?.classList.add('hidden');

      async function runBackupZipExport({ includePdfs = false, fileWritable = null } = {}) {
        const defaultFilename = `forgeprep-${includePdfs ? 'full-archive' : 'compact-backup'}-${new Date().toISOString().slice(0, 10)}.zip`;
        await runWithBackgroundKeepAlive('Exporting Backup', async () => {
        const t0 = performance.now();
        try {
          await updateDbTransferUI('Exporting Backup ZIP...', 0, 100, fileWritable ? 'Streaming directly to disk (low-RAM mode)...' : 'Preparing chunked backup...', t0);
          const enc = new TextEncoder();
          const writer = new StreamingZipWriter(fileWritable);

          const allPdfKeys = (includePdfs && storageMode === 'indexeddb') ? await idbGetAllKeys('pdfs') : [];
          let pdfKeys = allPdfKeys;
          if (includePdfs && storageMode === 'indexeddb' && typeof getReferencedPdfIdsSet === 'function') {
            if (typeof ensureStoredPdfsIndexLoaded === 'function') await ensureStoredPdfsIndexLoaded();
            const refSet = getReferencedPdfIdsSet({ includeActiveSlots: false });
            pdfKeys = allPdfKeys.filter((id) => refSet.has(id));
          }
          const qKeys = (storageMode === 'indexeddb') ? await idbGetAllKeys('questions') : [];
          const Q_CHUNK_SIZE = 50;
          const totalQCount = (storageMode === 'indexeddb') ? qKeys.length : (state.questions || []).length;
          const totalQChunks = Math.max(1, Math.ceil(totalQCount / Q_CHUNK_SIZE));
          const totalSteps = pdfKeys.length + totalQChunks + 1;
          let stepDone = 0;

          // 1. Stream PDFs one by one from IndexedDB directly to ZIP (only when Full Archive is chosen)
          const pdfManifest = [];
          for (let pi = 0; pi < pdfKeys.length; pi++) {
            const p = await idbGet('pdfs', pdfKeys[pi]);
            if (p && p.id) {
              const rawVal = p.data !== undefined ? p.data : (p.bytes !== undefined ? p.bytes : p.dataUrl);
              if (rawVal) {
                let binData = null;
                let isDataUrl = false;
                if (rawVal instanceof Uint8Array) binData = rawVal;
                else if (rawVal instanceof ArrayBuffer) binData = new Uint8Array(rawVal);
                else if (ArrayBuffer.isView(rawVal)) binData = new Uint8Array(rawVal.buffer, rawVal.byteOffset, rawVal.byteLength);
                else if (typeof Blob !== 'undefined' && rawVal instanceof Blob) binData = new Uint8Array(await rawVal.arrayBuffer());
                else if (typeof rawVal === 'string') { binData = enc.encode(rawVal); isDataUrl = true; }
                if (binData && binData.byteLength > 0) {
                  const ext = isDataUrl ? 'txt' : 'pdf';
                  const entryName = `pdfs/${p.id}.${ext}`;
                  await writer.addEntry(entryName, binData);
                  pdfManifest.push({ id: p.id, role: p.role, name: p.name, mimeType: p.mimeType || 'application/pdf', createdAt: p.createdAt, isDataUrl, file: entryName });
                }
              }
            }
            stepDone++;
            await updateDbTransferUI('Exporting Backup ZIP...', stepDone, totalSteps, `Streaming PDF ${pi + 1}/${pdfKeys.length}...`, t0);
          }

          // Helper: write a dataUrl crop as raw binary WebP inside images/ and return zip path
          const exportImageEntry = async (dataUrl, baseName) => {
            if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
            const conv = (typeof convertDataUrlToWebp === 'function')
              ? await convertDataUrlToWebp(dataUrl, 0.92)
              : null;
            if (!conv || !conv.bytes || conv.bytes.byteLength === 0) return null;
            const zipPath = `images/${baseName}.${conv.ext || 'webp'}`;
            await writer.addEntry(zipPath, conv.bytes);
            return { zipPath, mime: conv.mime || 'image/webp' };
          };

          // 2. Stream Questions in RAM-safe 50-question chunks + raw binary WebP files in images/
          const questionChunks = [];
          let exportedQs = 0;
          let exportedImgs = 0;
          for (let ci = 0; ci < totalQChunks; ci++) {
            const start = ci * Q_CHUNK_SIZE;
            let batch = [];
            if (storageMode === 'indexeddb') {
              const sliceKeys = qKeys.slice(start, start + Q_CHUNK_SIZE);
              batch = sliceKeys.length ? await idbGetBatchByKeys('questions', sliceKeys) : [];
            } else {
              batch = (state.questions || []).slice(start, start + Q_CHUNK_SIZE);
            }
            if (batch.length > 0) {
              const chunkOut = [];
              for (let qi = 0; qi < batch.length; qi++) {
                const srcQ = batch[qi];
                if (!srcQ) continue;
                const qClone = stripGeminiApiKeyFromBackupObj({ ...srcQ });
                const safeId = String(qClone.id || `q_${start + qi}`).replace(/[^a-zA-Z0-9_-]/g, '_');

                if (qClone.imageDataUrl && qClone.imageDataUrl.startsWith('data:image/')) {
                  const resImg = await exportImageEntry(qClone.imageDataUrl, `${safeId}_q`);
                  if (resImg) {
                    qClone.imageZipPath = resImg.zipPath;
                    qClone.imageMime = resImg.mime;
                    delete qClone.imageDataUrl;
                    exportedImgs++;
                  }
                }
                if (qClone.solutionImageDataUrl && qClone.solutionImageDataUrl.startsWith('data:image/')) {
                  const resSol = await exportImageEntry(qClone.solutionImageDataUrl, `${safeId}_sol`);
                  if (resSol) {
                    qClone.solutionImageZipPath = resSol.zipPath;
                    qClone.solutionImageMime = resSol.mime;
                    delete qClone.solutionImageDataUrl;
                    exportedImgs++;
                  }
                }
                if (qClone.paragraphImageDataUrl && qClone.paragraphImageDataUrl.startsWith('data:image/')) {
                  const resPara = await exportImageEntry(qClone.paragraphImageDataUrl, `${safeId}_para`);
                  if (resPara) {
                    qClone.paragraphImageZipPath = resPara.zipPath;
                    qClone.paragraphImageMime = resPara.mime;
                    delete qClone.paragraphImageDataUrl;
                    exportedImgs++;
                  }
                }
                if (qClone.answerKeyImageDataUrl && qClone.answerKeyImageDataUrl.startsWith('data:image/')) {
                  const resAk = await exportImageEntry(qClone.answerKeyImageDataUrl, `${safeId}_ak`);
                  if (resAk) {
                    qClone.answerKeyImageZipPath = resAk.zipPath;
                    qClone.answerKeyImageMime = resAk.mime;
                    delete qClone.answerKeyImageDataUrl;
                    exportedImgs++;
                  }
                }
                if (Array.isArray(qClone.extraImages) && qClone.extraImages.length > 0) {
                  const nextExtra = [];
                  for (let ei = 0; ei < qClone.extraImages.length; ei++) {
                    const exItem = qClone.extraImages[ei];
                    const exUrl = typeof exItem === 'string' ? exItem : (exItem?.dataUrl || '');
                    if (exUrl && exUrl.startsWith('data:image/')) {
                      const resEx = await exportImageEntry(exUrl, `${safeId}_ex_${ei}`);
                      if (resEx) {
                        nextExtra.push(typeof exItem === 'string'
                          ? { zipPath: resEx.zipPath, mime: resEx.mime }
                          : { ...exItem, dataUrl: '', zipPath: resEx.zipPath, mime: resEx.mime });
                        exportedImgs++;
                        continue;
                      }
                    }
                    nextExtra.push(exItem);
                  }
                  qClone.extraImages = nextExtra;
                }
                chunkOut.push(qClone);
              }
              const chunkName = `questions/chunk_${String(ci).padStart(4, '0')}.json`;
              await writer.addEntry(chunkName, JSON.stringify(chunkOut));
              questionChunks.push(chunkName);
              exportedQs += chunkOut.length;
            }
            stepDone++;
            await updateDbTransferUI('Exporting Backup ZIP...', stepDone, totalSteps, `Streaming Qs ${exportedQs.toLocaleString()}/${totalQCount.toLocaleString()} (${exportedImgs.toLocaleString()} WebP)...`, t0);
          }

          // 3. Write compact manifest.json (version 4 — raw binary WebP images in images/ + optional PDFs, strictly no API key)
          const manifestPayload = stripGeminiApiKeyFromBackupObj({
            version: 4,
            format: 'forgeprep-chunked-v4',
            compactNoPdfs: !includePdfs,
            totalQuestions: exportedQs,
            totalImages: exportedImgs,
            questionChunks,
            tests: state.tests,
            savedTests: state.savedTests,
            testFolders: state.testFolders,
            categories: state.categories,
            folders: state.folders,
            hierFolders: state.hierFolders,
            homeSettings: getHomeSettings(),
            activityDays: getActivityMap(),
            bookmarkGroups: getBookmarkGroups(),
            practiceSettings: getPracticeSettings(),
            chapterSections: getChapterSectionOverrides(),
            subjectSections: loadSubjectSectionsStore(),
            theme: localStorage.getItem('examforge_theme') || 'light',
            pdfs: pdfManifest
          });
          await writer.addEntry('manifest.json', JSON.stringify(manifestPayload));
          const zipBlob = await writer.finish();
          if (zipBlob) {
            const url = URL.createObjectURL(zipBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = defaultFilename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
          }
          await updateDbTransferUI('Export Complete!', totalSteps, totalSteps, fileWritable ? 'Saved directly to disk!' : 'Download started', t0);
          setTimeout(hideDbTransferUI, 500);
          playExamForgeSound('pdf_done');
          showToast(`Exported ${includePdfs ? 'Full Archive' : 'Compact Backup'} (${exportedQs.toLocaleString()} Qs, ${exportedImgs.toLocaleString()} WebP images${includePdfs ? `, ${pdfManifest.length} PDFs` : ''})!`, 'success');
        } catch (err) {
          try { if (fileWritable) await fileWritable.abort(); } catch {}
          hideDbTransferUI();
          showToast('Export failed: ' + (err?.message || err), 'error');
        }
        });
      }

      (function wireExportBackupModal() {
        const modal = document.getElementById('export-backup-modal');
        if (!modal) return;
        const closeEbm = () => modal.classList.add('hidden');
        document.getElementById('ebm-close-btn')?.addEventListener('click', closeEbm);
        document.getElementById('ebm-cancel-btn')?.addEventListener('click', closeEbm);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeEbm(); });
        modal.querySelectorAll('input[name="ebm-backup-mode"]').forEach((r) => {
          r.addEventListener('change', () => {
            modal.querySelectorAll('[data-ebm-card]').forEach((card) => {
              const active = card.querySelector('input[type="radio"]')?.checked;
              card.className = active
                ? 'flex items-start gap-3 p-3 rounded-xl border-2 border-blue-500 bg-blue-50/50 cursor-pointer transition'
                : 'flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-300 cursor-pointer transition';
            });
          });
        });
        document.getElementById('ebm-confirm-export-btn')?.addEventListener('click', async () => {
          const modeVal = modal.querySelector('input[name="ebm-backup-mode"]:checked')?.value || 'compact';
          const includePdfs = modeVal === 'full';
          closeEbm();
          const defaultFilename = `forgeprep-${includePdfs ? 'full-archive' : 'compact-backup'}-${new Date().toISOString().slice(0, 10)}.zip`;
          let fileWritable = null;
          if (typeof window.showSaveFilePicker === 'function') {
            try {
              const handle = await window.showSaveFilePicker({
                suggestedName: defaultFilename,
                types: [{ description: 'ForgePrep Backup ZIP', accept: { 'application/zip': ['.zip'] } }]
              });
              fileWritable = await handle.createWritable();
            } catch (pickErr) {
              if (pickErr && pickErr.name === 'AbortError') return;
              fileWritable = null;
            }
          }
          await runBackupZipExport({ includePdfs, fileWritable });
        });
      })();

      document.getElementById('bank-rerender-hd-btn')?.addEventListener('click', () => {
        window.rerenderQuestionCropsInHd?.(null, { scopeLabel: 'All Questions' });
      });
      document.getElementById('bank-open-rev-sheet-btn')?.addEventListener('click', () => {
        window.openChapterRevisionSheetModal?.();
      });
      document.getElementById('bank-open-dup-pyq-btn')?.addEventListener('click', () => {
        window.openCrossBookDuplicateModal?.();
      });
      document.getElementById('bank-hide-solved-dups-toggle')?.addEventListener('change', (ev) => {
        window.setHideSolvedDuplicatesEnabled?.(ev.target.checked);
        renderBank();
        if (typeof renderPracticeHub === 'function') renderPracticeHub();
      });
      window.syncHideSolvedDuplicatesTogglesUI?.();

      const refreshExportModalStats = async () => {
        const modal = document.getElementById('export-backup-modal');
        if (!modal) return;
        const statsEl = document.getElementById('ebm-stats-line');
        const orphanBar = document.getElementById('ebm-orphan-bar');
        const orphanTxt = document.getElementById('ebm-orphan-text');
        const qCount = (state.questions || []).length;
        const pdfCount = (state.storedPdfs || []).length;
        if (statsEl) {
          statsEl.textContent = `${qCount.toLocaleString()} Question(s) • ${pdfCount} Stored Source PDF(s) • ${state.savedTests?.length || 0} Mock Test(s)`;
        }
        if (orphanBar) orphanBar.classList.add('hidden');
        if (typeof window.computeIndexedDbStorageStats === 'function') {
          try {
            const st = await window.computeIndexedDbStorageStats({ fastEstimate: true });
            if (!st || modal.classList.contains('hidden')) return;
            const fmtMb = (b) => `${(b / (1024 * 1024)).toFixed(1)} MB`;
            if (statsEl) {
              const pdfSummary = st.orphanPdfCount > 0
                ? `${st.linkedPdfCount} linked PDF(s) (~${fmtMb(st.linkedPdfBytes)}) + ${st.orphanPdfCount} unused (~${fmtMb(st.orphanPdfBytes)})`
                : `${st.pdfCount} Stored PDF(s) (~${fmtMb(st.pdfBytes)})`;
              statsEl.textContent = `${st.qCount.toLocaleString()} Qs (~${fmtMb(st.qBytes)}) • ${pdfSummary}`;
            }
            if (orphanBar && orphanTxt) {
              if (st.orphanPdfCount > 0) {
                orphanTxt.textContent = `${st.orphanPdfCount} unused/orphaned PDF${st.orphanPdfCount === 1 ? '' : 's'} (~${fmtMb(st.orphanPdfBytes)}) found — excluded from Full Archive.`;
                orphanBar.classList.remove('hidden');
              } else {
                orphanBar.classList.add('hidden');
              }
            }
          } catch {}
        }
      };

      document.getElementById('ebm-prune-orphans-btn')?.addEventListener('click', (ev) => {
        if (typeof window.pruneOrphanedPdfsWithConfirm === 'function') {
          window.pruneOrphanedPdfsWithConfirm(async () => {
            await refreshExportModalStats();
          }, ev.currentTarget);
        }
      });

      document.getElementById('export-db-btn').addEventListener('click', async () => {
        const modal = document.getElementById('export-backup-modal');
        if (!modal) {
          await runBackupZipExport({ includePdfs: false });
          return;
        }
        modal.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
        refreshExportModalStats();
      });

      document.getElementById('import-db-input').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        await runWithBackgroundKeepAlive('Importing Backup', async () => {
        const impT0 = performance.now();
        try {
          await updateDbTransferUI('Importing Backup...', 0, 100, `Indexing ${file.name}...`, impT0);
          const dec = new TextDecoder();
          let parsed = null;
          let restoredPdfs = 0;
          let added = 0;
          const isZip = file.name.toLowerCase().endsWith('.zip') || file.type.includes('zip');
          let zipIndex = null;

          if (isZip) {
            zipIndex = await parseZipDirectoryFromFile(file);
            if (zipIndex['manifest.json']) {
              const rawManifest = await readZipEntryFromFile(file, zipIndex['manifest.json']);
              parsed = JSON.parse(dec.decode(rawManifest));
            } else if (zipIndex['database.json']) {
              const rawDb = await readZipEntryFromFile(file, zipIndex['database.json']);
              parsed = JSON.parse(dec.decode(rawDb));
            } else {
              throw new Error('Missing manifest.json or database.json in ZIP');
            }
          } else {
            parsed = JSON.parse(await file.text());
          }
          parsed = stripGeminiApiKeyFromBackupObj(parsed);

          if (parsed.subjectSections && typeof parsed.subjectSections === 'object') {
            saveSubjectSectionsStore(parsed.subjectSections);
          }
          if (parsed.chapterSections && typeof parsed.chapterSections === 'object') {
            for (const [k, v] of Object.entries(parsed.chapterSections)) saveChapterSectionOverride(k, v);
          }
          if (parsed.categories?.tree) {
            state.categories = parsed.categories;
            mergeDefaultJeeChaptersIntoCategories();
          }
          if (Array.isArray(parsed.folders)) { for (const f of parsed.folders) await saveFolderToDB(f); }
          if (Array.isArray(parsed.hierFolders)) {
            for (const hf of parsed.hierFolders) addHierFolderEntry(hf);
          }
          if (Array.isArray(parsed.savedTests)) {
            for (const st of parsed.savedTests) {
              if (st && st.id && !state.savedTests.some((x) => x.id === st.id)) state.savedTests.push(st);
            }
            persistSavedTests();
          }
          if (Array.isArray(parsed.testFolders)) {
            for (const tf of parsed.testFolders) {
              if (tf && tf.id && !state.testFolders.some((x) => x.id === tf.id)) state.testFolders.push(tf);
            }
            persistTestFolders();
          }
          if (Array.isArray(parsed.tests)) {
            for (const t of parsed.tests) {
              if (t && t.id && !state.tests.some((x) => x.id === t.id)) {
                state.tests.push(t);
                await idbPut('tests', t);
              }
            }
          }

          const pdfList = Array.isArray(parsed.pdfs) ? parsed.pdfs : [];
          const chunkNames = Array.isArray(parsed.questionChunks) ? parsed.questionChunks : [];
          const legacyQs = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.questions) ? parsed.questions : []);
          const estTotalQs = parsed.totalQuestions || legacyQs.length || (chunkNames.length * 50);
          const impTotal = Math.max(1, pdfList.length + estTotalQs);

          // Restore PDFs one-by-one via File.slice (zero full-ZIP RAM load!)
          if (isZip && zipIndex && pdfList.length > 0) {
            for (const pm of pdfList) {
              const entry = zipIndex[pm.file];
              if (!entry) continue;
              const raw = await readZipEntryFromFile(file, entry);
              if (!raw) continue;
              const payload = pm.isDataUrl ? dec.decode(raw) : raw;
              const rec = { id: pm.id, role: pm.role, name: pm.name, mimeType: pm.mimeType || 'application/pdf', data: payload, createdAt: pm.createdAt || Date.now() };
              await idbPut('pdfs', rec);
              restoredPdfs++;
              await updateDbTransferUI('Importing Backup...', restoredPdfs, impTotal, `Restoring PDF ${restoredPdfs}/${pdfList.length}...`, impT0);
            }
            state.storedPdfs = await loadLightPdfIndexFromIdb();
          }

          const hydrateZipImageField = async (zipPath, fallbackMime = 'image/webp') => {
            if (!isZip || !zipIndex || !zipPath || !zipIndex[zipPath]) return '';
            const rawBytes = await readZipEntryFromFile(file, zipIndex[zipPath]);
            if (!rawBytes || !rawBytes.byteLength) return '';
            const extMime = zipPath.endsWith('.png') ? 'image/png' : (zipPath.endsWith('.jpg') || zipPath.endsWith('.jpeg') ? 'image/jpeg' : fallbackMime);
            return uint8ArrayToDataUrl(rawBytes, extMime);
          };

          // Helper to batch-restore a slice of questions into IndexedDB + light stubs in RAM (50 Qs per batch)
          const existingIdxMap = new Map(state.questions.map((q, idx) => [q.id, idx]));
          const importQuestionBatch = async (batch) => {
            const valid = [];
            for (const rawQ of batch) {
              if (!rawQ || !rawQ.id) continue;
              const q = stripGeminiApiKeyFromBackupObj({ ...rawQ });
              if (!q.imageDataUrl && q.imageZipPath) {
                q.imageDataUrl = await hydrateZipImageField(q.imageZipPath, q.imageMime || 'image/webp');
                delete q.imageZipPath;
                delete q.imageMime;
              }
              if (!q.solutionImageDataUrl && q.solutionImageZipPath) {
                q.solutionImageDataUrl = await hydrateZipImageField(q.solutionImageZipPath, q.solutionImageMime || 'image/webp');
                delete q.solutionImageZipPath;
                delete q.solutionImageMime;
              }
              if (!q.paragraphImageDataUrl && q.paragraphImageZipPath) {
                q.paragraphImageDataUrl = await hydrateZipImageField(q.paragraphImageZipPath, q.paragraphImageMime || 'image/webp');
                delete q.paragraphImageZipPath;
                delete q.paragraphImageMime;
              }
              if (!q.answerKeyImageDataUrl && q.answerKeyImageZipPath) {
                q.answerKeyImageDataUrl = await hydrateZipImageField(q.answerKeyImageZipPath, q.answerKeyImageMime || 'image/webp');
                delete q.answerKeyImageZipPath;
                delete q.answerKeyImageMime;
              }
              if (Array.isArray(q.extraImages) && q.extraImages.length > 0) {
                const resolvedExtra = [];
                for (const exItem of q.extraImages) {
                  if (exItem && typeof exItem === 'object' && exItem.zipPath) {
                    const exUrl = await hydrateZipImageField(exItem.zipPath, exItem.mime || 'image/webp');
                    if (exUrl) {
                      if (Object.keys(exItem).every((k) => k === 'zipPath' || k === 'mime')) resolvedExtra.push(exUrl);
                      else { const copyEx = { ...exItem, dataUrl: exUrl }; delete copyEx.zipPath; delete copyEx.mime; resolvedExtra.push(copyEx); }
                    }
                  } else {
                    resolvedExtra.push(exItem);
                  }
                }
                q.extraImages = resolvedExtra;
              }
              if (!q.text && !q.imageDataUrl) continue;
              q._isLightStub = false;
              q._hasImage = Boolean(q.imageDataUrl);
              q._hasSolImg = Boolean(q.solutionImageDataUrl);
              q._hasParaImg = Boolean(q.paragraphImageDataUrl);
              q._hasAnsKeyImg = Boolean(q.answerKeyImageDataUrl);
              registerCategoryPath(q.subject, q.topic, q.module, q.exercise);
              valid.push(q);
            }
            if (valid.length === 0) return;
            if (storageMode === 'indexeddb') {
              for (let bi = 0; bi < valid.length; bi += 50) {
                const sub = valid.slice(bi, bi + 50);
                await idbPutBatch('questions', sub);
                for (const q of sub) {
                  const stub = toLightQuestionStub(q);
                  const idx = existingIdxMap.get(q.id);
                  if (idx !== undefined) state.questions[idx] = stub;
                  else { existingIdxMap.set(q.id, state.questions.length); state.questions.push(stub); }
                }
              }
            } else {
              for (const q of valid) {
                const idx = existingIdxMap.get(q.id);
                if (idx !== undefined) state.questions[idx] = q;
                else { existingIdxMap.set(q.id, state.questions.length); state.questions.push(q); }
              }
            }
            added += valid.length;
          };

          if (isZip && zipIndex && chunkNames.length > 0) {
            for (let ci = 0; ci < chunkNames.length; ci++) {
              const entry = zipIndex[chunkNames[ci]];
              if (!entry) continue;
              const raw = await readZipEntryFromFile(file, entry);
              if (!raw) continue;
              const chunkArr = JSON.parse(dec.decode(raw));
              if (Array.isArray(chunkArr)) await importQuestionBatch(chunkArr);
              await updateDbTransferUI('Importing Backup...', restoredPdfs + added, impTotal, `Restoring Qs ${added.toLocaleString()}/${estTotalQs.toLocaleString()}...`, impT0);
            }
          } else if (legacyQs.length > 0) {
            for (let i = 0; i < legacyQs.length; i += 50) {
              await importQuestionBatch(legacyQs.slice(i, i + 50));
              await updateDbTransferUI('Importing Backup...', restoredPdfs + added, impTotal, `Restoring Qs ${added.toLocaleString()}/${legacyQs.length.toLocaleString()}...`, impT0);
            }
          }

          await saveCategoriesToDB();
          scheduleSaveQuestionsLightIndex();

          if (parsed.homeSettings && typeof parsed.homeSettings === 'object') {
            localStorage.setItem('examforge_home_settings', JSON.stringify(parsed.homeSettings));
          }
          if (Array.isArray(parsed.bookmarkGroups)) {
            const curG = getBookmarkGroups();
            const mapG = new Map(curG.map((g) => [g.id, g]));
            parsed.bookmarkGroups.forEach((g) => { if (g && g.id) mapG.set(g.id, g); });
            saveBookmarkGroups(Array.from(mapG.values()));
          }
          if (parsed.practiceSettings && typeof parsed.practiceSettings === 'object') {
            savePracticeSettings({ ...getPracticeSettings(), ...parsed.practiceSettings });
          }
          if (parsed.theme === 'dark' || parsed.theme === 'light' || parsed.theme === 'soft') {
            localStorage.setItem('examforge_theme', parsed.theme);
            if (typeof syncThemeForActiveMode === 'function') syncThemeForActiveMode();
          }
          if (parsed.activityDays && typeof parsed.activityDays === 'object') {
            const mergedAct = { ...getActivityMap() };
            for (const [day, cnt] of Object.entries(parsed.activityDays)) {
              const n = parseInt(cnt, 10) || 0;
              if (n > (mergedAct[day] || 0)) mergedAct[day] = n;
            }
            localStorage.setItem('examforge_activity_days', JSON.stringify(mergedAct));
          }
          refreshGlobalCountsAndSelects();
          if (state.activeTab === 'home') renderHomeDashboard();
          renderBank();
          renderTestsHub();
          await updateDbTransferUI('Import Complete!', 100, 100, `Restored ${added.toLocaleString()} Qs${restoredPdfs ? ` + ${restoredPdfs} PDFs` : ''}`, impT0);
          setTimeout(hideDbTransferUI, 500);
          playExamForgeSound('pdf_done');
          showToast(`Imported ${added.toLocaleString()} Qs${restoredPdfs ? ` + ${restoredPdfs} PDF(s)` : ''} successfully!`, 'success');
        } catch (err) {
          hideDbTransferUI();
          showToast('Invalid backup file: ' + (err?.message || err), 'error');
        }
        e.target.value = '';
        });
      });

      // Practice Hub & Solver events
      document.querySelectorAll('.prac-hub-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.pracTab;
          state.pracHubTab = target;
          if (target === 'subjects') {
            state.pracOpenSubject = '';
            state.pracOpenChapter = '';
            state.pracOpenModule = '';
            state.pracOpenExercise = '';
          }
          renderPracticeHub();
        });
      });
      document.getElementById('view-practice').addEventListener('click', (e) => {
        const pNav = e.target.closest('[data-prac-nav]');
        if (pNav) {
          const lvl = pNav.dataset.pracNav;
          if (lvl === 'root') { state.pracOpenSubject = ''; state.pracOpenChapter = ''; state.pracOpenModule = ''; state.pracOpenExercise = ''; }
          else if (lvl === 'subj') { state.pracOpenChapter = ''; state.pracOpenModule = ''; state.pracOpenExercise = ''; }
          else if (lvl === 'chap') { state.pracOpenModule = ''; state.pracOpenExercise = ''; }
          renderPracticeHub();
          return;
        }
        const pracFld = e.target.closest('[data-prac-folder]');
        if (pracFld) {
          e.stopPropagation();
          const f = state.folders.find((x) => x.id === pracFld.dataset.pracFolder);
          if (f) startPracticeWithList(getQuestionsInFolder(f.id, true), `${f.icon || ''} ${f.name}`);
          return;
        }
        const openFld = e.target.closest('[data-open-folder]');
        if (openFld && openFld.dataset.folderCtx === 'practice') {
          state.pracOpenFolderId = openFld.dataset.openFolder;
          renderPracticeHubBooks();
          return;
        }
        const openSubj = e.target.closest('[data-prac-open-subj]');
        if (openSubj) {
          state.pracOpenSubject = openSubj.dataset.pracOpenSubj;
          state.pracSelectedChapters.clear();
          renderPracticeHubSubjects();
        }
      });
      ['practice-subject', 'practice-chapter', 'practice-module', 'practice-difficulty', 'practice-type', 'practice-filter-mode', 'practice-custom-sort']
        .forEach((id) => document.getElementById(id).addEventListener('change', updatePracticeCustomCount));
      document.getElementById('practice-start-custom-btn').addEventListener('click', () => {
        const list = getCustomPracticeList();
        const shuffle = document.getElementById('practice-custom-shuffle').checked;
        startPracticeWithList(list, 'Custom Practice Set', shuffle);
      });
      document.getElementById('practice-back-hub-btn').addEventListener('click', () => { clearInterval(state.practiceTimerId); doSwitchTab('bank'); });
      document.getElementById('practice-shuffle-btn').addEventListener('click', () => {
        state.practiceList = [...state.practiceList].sort(() => Math.random() - 0.5);
        state.practiceIndex = 0;
        loadPracticeQuestion();
        showToast('Questions shuffled', 'info');
      });


      // PDF2CBT Save Mode Toggle (Question Bank vs Mock Test)
      const setPdfSaveMode = (mode) => {
        state.pdfSaveMode = mode;
        const bBank = document.getElementById('save-mode-bank-btn');
        const bTest = document.getElementById('save-mode-test-btn');
        const cfgBox = document.getElementById('pdf-test-config-box');
        const lbl = document.getElementById('save-all-staged-label');
        if (bBank) bBank.className = mode === 'bank' ? 'px-2.5 py-1 rounded-md bg-blue-600 text-white transition' : 'px-2.5 py-1 rounded-md text-slate-600 hover:text-slate-900 transition';
        if (bTest) bTest.className = mode === 'test' ? 'px-2.5 py-1 rounded-md bg-indigo-600 text-white transition' : 'px-2.5 py-1 rounded-md text-slate-600 hover:text-slate-900 transition';
        if (cfgBox) cfgBox.classList.toggle('hidden', mode !== 'test');
        if (lbl) lbl.textContent = mode === 'test' ? 'Save as Mock Test' : 'Save All Staged to Database';
        if (mode === 'test') {
          const tInp = document.getElementById('pdf-test-title');
          if (tInp && !tInp.value.trim() && state.docs.questions.name) {
            tInp.value = state.docs.questions.name.replace(/\.pdf$/i, '');
          }
        }
      };
      document.getElementById('save-mode-bank-btn')?.addEventListener('click', () => setPdfSaveMode('bank'));
      document.getElementById('save-mode-test-btn')?.addEventListener('click', () => setPdfSaveMode('test'));
      document.getElementById('tests-create-from-pdf-btn')?.addEventListener('click', () => {
        switchTab('import');
        setPdfSaveMode('test');
      });
      function openTestsResetModal() {
        const modal = document.getElementById('tests-reset-modal');
        if (!modal) return;
        const closeBtn = document.getElementById('trm-close');
        const cancelBtn = document.getElementById('trm-cancel');
        const confirmBtn = document.getElementById('trm-confirm');
        const secWrap = document.getElementById('trm-section-wrap');
        const secSel = document.getElementById('trm-section-select');
        const chapWrap = document.getElementById('trm-chapter-wrap');
        const chapSubjSel = document.getElementById('trm-chap-subj-select');
        const chapSel = document.getElementById('trm-chap-select');
        const impactBox = document.getElementById('trm-impact-box');
        const scopeBtns = Array.from(modal.querySelectorAll('.trm-scope-btn'));
        const modeRadios = Array.from(modal.querySelectorAll('input[name="trm-mode"]'));

        const close = () => modal.classList.add('hidden');
        closeBtn.onclick = close;
        cancelBtn.onclick = close;
        modal.onclick = (e) => { if (e.target === modal) close(); };

        // Populate Section choices (Subjects + Mock Test Categories)
        const allSubjs = Array.from(new Set([
          'Physics', 'Chemistry', 'Mathematics',
          ...Object.keys(state.categories?.tree || {}),
          ...(state.savedTests || []).map((t) => t.subject).filter((s) => s && !s.includes('All Subjects'))
        ])).filter(Boolean);
        const sectionOptions = [
          ...allSubjs.map((s) => ({ val: `subj:${s}`, label: `${s} (Subject & Chapter Tests)` })),
          { val: 'cat:subject', label: 'Subject Tests' },
          { val: 'cat:part', label: 'Part Tests' },
          { val: 'cat:full', label: 'Full Tests' },
          { val: 'cat:custom', label: 'Custom Tests' }
        ];
        secSel.innerHTML = sectionOptions.map((o) => `<option value="${escapeHtml(o.val)}">${escapeHtml(o.label)}</option>`).join('');

        // Populate Chapter Subject choices
        chapSubjSel.innerHTML = allSubjs.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');

        const populateChaptersForSubj = (subjVal, preselectChap = '') => {
          const testChaps = (state.savedTests || [])
            .filter((t) => t.subject === subjVal && t.category === 'chapter' && t.topic)
            .map((t) => t.topic);
          const storeChaps = getSubjectChapterSections(subjVal, Object.keys(state.categories?.tree?.[subjVal] || {}))
            .flatMap((s) => s.chapters);
          const uniq = Array.from(new Set([...testChaps, ...storeChaps])).filter(Boolean);
          if (uniq.length === 0) {
            chapSel.innerHTML = '<option value="">No chapters found</option>';
          } else {
            chapSel.innerHTML = uniq.map((c) => {
              const cnt = (state.savedTests || []).filter((t) => t.subject === subjVal && t.category === 'chapter' && (t.topic || '') === c).length;
              return `<option value="${escapeHtml(c)}" ${c === preselectChap ? 'selected' : ''}>${escapeHtml(c)} (${cnt} test${cnt === 1 ? '' : 's'})</option>`;
            }).join('');
          }
        };

        // Determine smart initial scope based on current Tests Hub view
        const curNav = state.testsHubNav || 'all';
        let activeScope = 'all';
        if (curNav.startsWith('subj:') && state.testsOpenChapter) {
          activeScope = 'chapter';
          const curSubj = curNav.slice(5);
          chapSubjSel.value = allSubjs.includes(curSubj) ? curSubj : allSubjs[0];
          populateChaptersForSubj(chapSubjSel.value, state.testsOpenChapter);
        } else if (curNav !== 'all') {
          activeScope = 'section';
          if (sectionOptions.some((o) => o.val === curNav)) secSel.value = curNav;
          populateChaptersForSubj(chapSubjSel.value || allSubjs[0], '');
        } else {
          activeScope = 'all';
          populateChaptersForSubj(chapSubjSel.value || allSubjs[0], '');
        }

        const getMatchedTargets = () => {
          const allSaved = state.savedTests || [];
          let matchedTests = [];
          let matchedFolders = [];
          let scopeLabel = 'All Tests';

          if (activeScope === 'all') {
            matchedTests = [...allSaved];
            matchedFolders = [...(state.testFolders || [])];
            scopeLabel = 'All Tests';
          } else if (activeScope === 'section') {
            const sv = secSel.value || '';
            scopeLabel = secSel.options[secSel.selectedIndex]?.textContent || sv;
            if (sv.startsWith('subj:')) {
              const sName = sv.slice(5);
              matchedTests = allSaved.filter((t) => t.subject === sName && (t.category === 'chapter' || t.category === 'subject'));
              matchedFolders = (state.testFolders || []).filter((f) => (f.scope || '') === sv);
            } else if (sv.startsWith('cat:')) {
              const cat = sv.slice(4);
              matchedTests = allSaved.filter((t) => t.category === cat);
              matchedFolders = (state.testFolders || []).filter((f) => (f.scope || '') === sv);
            }
          } else if (activeScope === 'chapter') {
            const sName = chapSubjSel.value || '';
            const cName = chapSel.value || '';
            scopeLabel = `${sName} › ${cName || '(none)'}`;
            if (sName && cName) {
              matchedTests = allSaved.filter((t) => t.subject === sName && t.category === 'chapter' && (t.topic || '') === cName);
              matchedFolders = (state.testFolders || []).filter((f) => (f.scope || '') === `subj:${sName}` && (f.chapter || '') === cName);
            }
          }

          const testIds = new Set(matchedTests.map((t) => t.id));
          const testTitles = new Set(matchedTests.map((t) => t.title).filter(Boolean));
          const matchedAttempts = (state.tests || []).filter((r) =>
            (activeScope === 'all') ||
            (r.savedTestId && testIds.has(r.savedTestId)) ||
            (r.title && testTitles.has(r.title))
          );

          // Test-only questions belonging to matchedTests
          const testOnlyQIds = new Set();
          const qById = new Map((state.questions || []).map((q) => [q.id, q]));
          for (const t of matchedTests) {
            for (const qid of (t.questionIds || [])) {
              const q = qById.get(qid);
              if (q && q.isTestOnly) testOnlyQIds.add(qid);
            }
          }
          for (const q of (state.questions || [])) {
            if (q && q.isTestOnly && q.savedTestId && testIds.has(q.savedTestId)) {
              testOnlyQIds.add(q.id);
            }
          }
          return { matchedTests, matchedFolders, matchedAttempts, testOnlyQIds, scopeLabel };
        };

        const backupBtn = document.getElementById('trm-backup-btn');
        const backupStatus = document.getElementById('trm-backup-status');
        const phraseSpan = document.getElementById('trm-required-phrase');
        const phraseInput = document.getElementById('trm-confirm-input');
        const matchHint = document.getElementById('trm-match-hint');
        const safeguardWrap = document.getElementById('trm-safeguard-wrap');
        if (phraseInput) phraseInput.value = '';
        if (backupStatus) backupStatus.classList.add('hidden');
        if (backupBtn) {
          backupBtn.onclick = () => {
            document.getElementById('export-db-btn')?.click();
            backupStatus?.classList.remove('hidden');
          };
        }

        let currentRequiredPhrase = 'RESET ALL TESTS';
        let currentNothingToReset = false;

        const syncPhraseUnlock = () => {
          const typed = String(phraseInput?.value || '').trim().toUpperCase();
          const matched = typed === currentRequiredPhrase.toUpperCase();
          confirmBtn.disabled = currentNothingToReset || !matched;
          if (matchHint) {
            matchHint.textContent = matched
              ? '✓ Phrase matched — you can now confirm.'
              : `Type "${currentRequiredPhrase}" above to enable the Reset button.`;
            matchHint.className = matched ? 'text-[11px] font-semibold text-emerald-600' : 'text-[11px] text-slate-500';
          }
        };
        if (phraseInput) {
          phraseInput.oninput = syncPhraseUnlock;
          phraseInput.onkeydown = (ev) => {
            if (ev.key === 'Enter' && !confirmBtn.disabled) { ev.preventDefault(); confirmBtn.click(); }
          };
        }

        const refreshUi = () => {
          scopeBtns.forEach((b) => {
            const isAct = b.dataset.trmScope === activeScope;
            b.className = `trm-scope-btn px-2.5 py-2 rounded-xl border text-xs font-bold transition ${
              isAct ? 'bg-rose-50 border-rose-400 text-rose-700 ring-1 ring-rose-300' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`;
          });
          secWrap.classList.toggle('hidden', activeScope !== 'section');
          chapWrap.classList.toggle('hidden', activeScope !== 'chapter');

          const mode = modal.querySelector('input[name="trm-mode"]:checked')?.value || 'delete_tests';
          const { matchedTests, matchedFolders, matchedAttempts, testOnlyQIds, scopeLabel } = getMatchedTargets();

          if (mode === 'delete_tests') {
            currentRequiredPhrase = activeScope === 'all' ? 'RESET ALL TESTS' : (activeScope === 'section' ? 'RESET SECTION' : 'RESET CHAPTER');
            currentNothingToReset = matchedTests.length === 0 && matchedFolders.length === 0 && matchedAttempts.length === 0;
            impactBox.innerHTML = currentNothingToReset
              ? `<span class="text-slate-400">No saved tests or folders found in <strong>${escapeHtml(scopeLabel)}</strong>.</span>`
              : `Scope: <strong class="text-slate-800">${escapeHtml(scopeLabel)}</strong><br/>Will permanently delete <strong class="text-rose-700">${matchedTests.length} test${matchedTests.length === 1 ? '' : 's'}</strong>, <strong>${matchedFolders.length} folder${matchedFolders.length === 1 ? '' : 's'}</strong>, <strong>${testOnlyQIds.size.toLocaleString()} test-only Q${testOnlyQIds.size === 1 ? '' : 's'}</strong>, and <strong>${matchedAttempts.length} attempt${matchedAttempts.length === 1 ? '' : 's'}</strong>.`;
            confirmBtn.textContent = `Delete ${matchedTests.length} Test${matchedTests.length === 1 ? '' : 's'}`;
            confirmBtn.className = 'px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-2xs transition';
          } else {
            currentRequiredPhrase = 'RESET ATTEMPTS';
            currentNothingToReset = matchedAttempts.length === 0;
            impactBox.innerHTML = currentNothingToReset
              ? `<span class="text-slate-400">No attempt records to reset in <strong>${escapeHtml(scopeLabel)}</strong> (all ${matchedTests.length} test${matchedTests.length === 1 ? '' : 's'} are already Unattempted).</span>`
              : `Scope: <strong class="text-slate-800">${escapeHtml(scopeLabel)}</strong><br/>Will clear <strong class="text-blue-700">${matchedAttempts.length} attempt record${matchedAttempts.length === 1 ? '' : 's'}</strong> across ${matchedTests.length} saved test${matchedTests.length === 1 ? '' : 's'}. All tests stay intact.`;
            confirmBtn.textContent = `Reset ${matchedAttempts.length} Attempt${matchedAttempts.length === 1 ? '' : 's'}`;
            confirmBtn.className = 'px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-2xs transition';
          }
          if (phraseSpan) phraseSpan.textContent = currentRequiredPhrase;
          if (phraseInput) phraseInput.placeholder = `Type "${currentRequiredPhrase}" to confirm...`;
          safeguardWrap?.classList.toggle('hidden', currentNothingToReset);
          syncPhraseUnlock();
        };

        scopeBtns.forEach((b) => {
          b.onclick = () => { activeScope = b.dataset.trmScope; refreshUi(); };
        });
        secSel.onchange = refreshUi;
        chapSubjSel.onchange = () => { populateChaptersForSubj(chapSubjSel.value, ''); refreshUi(); };
        chapSel.onchange = refreshUi;
        modeRadios.forEach((r) => { r.onchange = refreshUi; });

        confirmBtn.onclick = async () => {
          const mode = modal.querySelector('input[name="trm-mode"]:checked')?.value || 'delete_tests';
          const { matchedTests, matchedFolders, matchedAttempts, testOnlyQIds, scopeLabel } = getMatchedTargets();
          confirmBtn.disabled = true;
          confirmBtn.textContent = 'Working...';

          try {
            const attemptIds = new Set(matchedAttempts.map((r) => r.id));
            if (attemptIds.size > 0) {
              state.tests = (state.tests || []).filter((r) => !attemptIds.has(r.id));
              if (storageMode === 'indexeddb') {
                const arr = Array.from(attemptIds);
                for (let i = 0; i < arr.length; i += 200) await idbDeleteBatch('tests', arr.slice(i, i + 200));
              }
            }

            if (mode === 'delete_tests') {
              const delTestIds = matchedTests.map((t) => t.id);
              const delFolderIds = new Set(matchedFolders.map((f) => f.id));
              if (delTestIds.length > 0 && typeof deleteSavedTestsByIds === 'function') {
                await deleteSavedTestsByIds(delTestIds);
              } else if (testOnlyQIds.size > 0) {
                state.questions = (state.questions || []).filter((q) => !testOnlyQIds.has(q.id));
                if (storageMode === 'indexeddb') {
                  const arr = Array.from(testOnlyQIds);
                  for (let i = 0; i < arr.length; i += 200) await idbDeleteBatch('questions', arr.slice(i, i + 200));
                  clearTimeout(_lightIndexSaveTimer);
                  await idbPut('meta', { key: 'questions_light_index_v1', value: state.questions.map(toLightQuestionStub) });
                }
                if (typeof pruneOrphanedPdfs === 'function') await pruneOrphanedPdfs();
              }
              if (delFolderIds.size > 0) {
                state.testFolders = (state.testFolders || []).filter((f) => !delFolderIds.has(f.id));
                persistTestFolders();
              }
              if (state.testsOpenFolderId && delFolderIds.has(state.testsOpenFolderId)) state.testsOpenFolderId = '';
              state.testsSelectedIds?.clear?.();
              showToast(`Cleared ${matchedTests.length} test${matchedTests.length === 1 ? '' : 's'} from ${scopeLabel}!`, 'success');
            } else {
              showToast(`Reset ${matchedAttempts.length} attempt${matchedAttempts.length === 1 ? '' : 's'} in ${scopeLabel}!`, 'success');
            }

            syncFallbackStorage();
            refreshGlobalCountsAndSelects();
            renderTestsHub();
            renderBank();
            if (state.activeTab === 'home') renderHomeDashboard();
            if (state.activeTab === 'analytics') renderAnalytics();
            close();
          } catch (err) {
            showToast('Reset failed: ' + (err?.message || err), 'error');
            refreshUi();
          }
        };

        refreshUi();
        modal.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
      }
      document.getElementById('tests-reset-open-btn')?.addEventListener('click', openTestsResetModal);


      // Tests Hub search & status pills
      document.getElementById('tests-search-input')?.addEventListener('input', renderTestsHub);
      document.querySelectorAll('.tests-status-pill').forEach((p) => {
        p.addEventListener('click', () => { state.testsStatusFilter = p.dataset.testsStatus; renderTestsHub(); });
      });

      // Syllabus Modal events
      const closeSyllabusModal = () => document.getElementById('syllabus-modal')?.classList.add('hidden');
      document.getElementById('close-syllabus-modal-btn')?.addEventListener('click', closeSyllabusModal);
      document.getElementById('cancel-syllabus-modal-btn')?.addEventListener('click', closeSyllabusModal);
      document.getElementById('save-syllabus-modal-btn')?.addEventListener('click', () => {
        const tid = document.getElementById('syllabus-edit-test-id').value;
        const txt = document.getElementById('syllabus-modal-text').value.trim();
        const t = state.savedTests.find((x) => x.id === tid);
        if (t) {
          t.syllabus = txt;
          t.syllabusAttachment = state.modalSyllabusAttachment ? { ...state.modalSyllabusAttachment } : null;
          persistSavedTests();
          showToast('Syllabus saved!');
        }
        closeSyllabusModal();
      });

      // Initialize Custom Test Builder
      initCustomTestBuilder();

      // Active CBT: Q PDF button (ONLY Q PDF shown while solving!)
      document.getElementById('cbt-fullscreen-btn')?.addEventListener('click', () => {
        if (document.fullscreenElement) exitTestFullscreen();
        else enterTestFullscreen();
      });
      document.getElementById('cbt-active-q-pdf-btn')?.addEventListener('click', () => {
        const q = state.cbtActive?.questions?.[state.cbtActive.currentIndex];
        if (q) openQuestionPdfModal(q);
      });

      document.getElementById('cbt-prev-btn').addEventListener('click', () => { if (state.cbtActive && state.cbtActive.currentIndex > 0) jumpToCbtQuestion(state.cbtActive.currentIndex - 1); });
      document.getElementById('cbt-clear-btn').addEventListener('click', () => {
        const cbt = state.cbtActive; if (!cbt) return;
        cbt.pendingResponse = '';
        cbt.responses[cbt.currentIndex] = '';
        cbt.statuses[cbt.currentIndex] = 'not_answered';
        renderCbtQuestion();
        renderCbtPalette();
      });
      document.getElementById('cbt-save-next-btn').addEventListener('click', () => {
        const cbt = state.cbtActive; if (!cbt) return;
        const idx = cbt.currentIndex;
        if (cbt.ntaMode) cbt.responses[idx] = cbt.pendingResponse ?? '';
        cbt.statuses[idx] = (cbt.responses[idx] || '').trim() ? 'answered' : 'not_answered';
        if (idx < cbt.questions.length - 1) {
          jumpToCbtQuestion(idx + 1);
        } else {
          renderCbtPalette();
          openCbtSubmitModal();
        }
      });
      document.getElementById('cbt-mark-next-btn').addEventListener('click', () => {
        const cbt = state.cbtActive; if (!cbt) return;
        const idx = cbt.currentIndex;
        if (cbt.ntaMode) cbt.responses[idx] = cbt.pendingResponse ?? '';
        cbt.statuses[idx] = (cbt.responses[idx] || '').trim() ? 'answered_marked' : 'marked';
        if (idx < cbt.questions.length - 1) jumpToCbtQuestion(idx + 1); else renderCbtPalette();
      });
      document.getElementById('cbt-submit-btn').addEventListener('click', () => {
        openCbtSubmitModal();
      });
      const closeCbtSubModal = () => document.getElementById('cbt-submit-confirm-modal')?.classList.add('hidden');
      document.getElementById('cbt-confirm-submit-x-btn')?.addEventListener('click', closeCbtSubModal);
      document.getElementById('cbt-confirm-submit-cancel-btn')?.addEventListener('click', closeCbtSubModal);
      document.getElementById('cbt-confirm-submit-go-btn')?.addEventListener('click', () => {
        closeCbtSubModal();
        finalizeCbtTest();
      });

      // Time-per-question slider & duration manual edit tracking
      document.getElementById('pdf-test-duration')?.addEventListener('input', () => {
        state.userEditedTestDuration = true;
      });
      document.getElementById('pdf-test-mins-per-q')?.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value) || 2.4;
        state.testMinsPerQ = val;
        const valEl = document.getElementById('pdf-test-mins-per-q-val');
        if (valEl) valEl.textContent = `${val} min/Q`;
        const qCount = state.staged.length || 10;
        const durEl = document.getElementById('pdf-test-duration');
        if (durEl && !state.detectedTestMeta?.hasExplicitTime) {
          state.userEditedTestDuration = false;
          durEl.value = String(Math.max(1, Math.round(qCount * val)));
        }
        renderMultiTestSplitBanner();
      });
      document.getElementById('pdf-multitest-split-chk')?.addEventListener('change', renderMultiTestSplitBanner);

      // Mock Test Syllabus PDF/Image attachment + Persist toggle
      document.getElementById('pdf-test-syl-persist')?.addEventListener('change', (e) => {
        state.persistTestSyllabus = Boolean(e.target.checked);
      });
      document.getElementById('pdf-test-syl-attach-btn')?.addEventListener('click', () => {
        document.getElementById('pdf-test-syl-file')?.click();
      });
      document.getElementById('pdf-test-syl-file')?.addEventListener('change', (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          state.pendingTestSyllabusAttachment = { name: f.name, mimeType: f.type || 'application/octet-stream', dataUrl: reader.result };
          renderPendingSyllabusAttachmentBadge();
          showToast(`Attached syllabus: ${f.name}`);
        };
        reader.readAsDataURL(f);
        e.target.value = '';
      });
      document.getElementById('pdf-test-syl-file-clear')?.addEventListener('click', () => {
        state.pendingTestSyllabusAttachment = null;
        renderPendingSyllabusAttachmentBadge();
      });
      document.getElementById('pdf-test-syl-reset-btn')?.addEventListener('click', () => {
        const sylEl = document.getElementById('pdf-test-syllabus');
        if (sylEl) sylEl.value = '';
        state.pendingTestSyllabusAttachment = null;
        state.persistTestSyllabus = false;
        const pChk = document.getElementById('pdf-test-syl-persist');
        if (pChk) pChk.checked = false;
        renderPendingSyllabusAttachmentBadge();
        showToast('Syllabus cleared.');
      });
      document.getElementById('syllabus-modal-file')?.addEventListener('change', (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          state.modalSyllabusAttachment = { name: f.name, mimeType: f.type || 'application/octet-stream', dataUrl: reader.result };
          renderSyllabusModalAttachment();
        };
        reader.readAsDataURL(f);
        e.target.value = '';
      });
      document.getElementById('res-back-btn').addEventListener('click', () => {
        try { sessionStorage.removeItem('forgeprep_active_result_id'); } catch {}
        document.getElementById('cbt-result-view').classList.add('hidden');
        document.getElementById('cbt-setup-view').classList.remove('hidden');
        if (state.cbtViewingResult?.savedTestId) {
          doSwitchTab('tests');
        } else {
          renderCbtHistory();
        }
      });
      document.getElementById('res-review-filters').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-rfilter]');
        if (!btn) return;
        state.cbtReviewFilter = btn.dataset.rfilter;
        renderResultReviewList();
      });
    }

    // ==================== BOOTSTRAP ====================
