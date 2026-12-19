    async function persistSavedTests() {
      const list = state.savedTests || [];
      const cnt = list.length;
      const b1 = document.getElementById('nav-tests-count');
      const b2 = document.getElementById('nav-tests-count-mobile');
      if (b1) b1.textContent = String(cnt);
      if (b2) b2.textContent = String(cnt);
      if (state.dbHydrated) {
        try { localStorage.setItem('examforge_saved_tests_v1', JSON.stringify(list)); } catch {}
        if (storageMode === 'indexeddb') {
          try { await idbPut('meta', { key: 'saved_tests', value: list }); } catch {}
        }
      }
    }

    function getSavedTestQuestions(testObj) {
      if (!testObj) return [];
      const qIds = testObj.questionIds || [];
      const ordered = [];
      for (let i = 0; i < qIds.length; i++) {
        const q = getQuestionByIdFast(qIds[i]);
        if (q) ordered.push(q);
      }
      if (ordered.length > 0) return ordered;
      const idSet = new Set(qIds);
      return state.questions.filter((q) => q.savedTestId === testObj.id || idSet.has(q.id));
    }

    function renderPendingSyllabusAttachmentBadge() {
      const badge = document.getElementById('pdf-test-syl-file-badge');
      const nameEl = document.getElementById('pdf-test-syl-file-name');
      if (!badge || !nameEl) return;
      if (state.pendingTestSyllabusAttachment) {
        nameEl.textContent = state.pendingTestSyllabusAttachment.name;
        badge.classList.remove('hidden');
      } else {
        nameEl.textContent = '';
        badge.classList.add('hidden');
      }
    }

    function renderSyllabusModalAttachment() {
      const wrap = document.getElementById('syllabus-modal-attachment-wrap');
      if (!wrap) return;
      const att = state.modalSyllabusAttachment;
      if (!att || (!att.dataUrl && !att.pdfId)) {
        wrap.classList.add('hidden');
        wrap.innerHTML = '';
        return;
      }
      wrap.classList.remove('hidden');
      const isImg = (att.mimeType || '').startsWith('image/') || /^data:image\//i.test(att.dataUrl || '');
      if (isImg && att.dataUrl) {
        wrap.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold text-blue-800 truncate">${escapeHtml(att.name || 'Syllabus Image')}</span>
            <button type="button" id="syl-modal-remove-att-btn" class="text-[11px] font-semibold text-rose-600 hover:text-rose-700">Remove</button>
          </div>
          <img src="${att.dataUrl}" alt="Syllabus" title="Click to zoom" class="max-w-full max-h-64 h-auto mx-auto rounded-lg border border-blue-200 bg-white cursor-zoom-in" id="syl-modal-img-preview" />`;
        document.getElementById('syl-modal-img-preview')?.addEventListener('click', () => openImageZoomModal(att.dataUrl, att.name || 'Syllabus'));
      } else {
        wrap.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <i data-lucide="file-text" class="w-4 h-4 text-blue-600 shrink-0"></i>
              <span class="text-xs font-semibold text-blue-900 truncate">${escapeHtml(att.name || 'Syllabus.pdf')}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" id="syl-modal-open-pdf-btn" class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold">Open ${isImg ? 'Image' : 'PDF'}</button>
              <button type="button" id="syl-modal-remove-att-btn" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-semibold">Remove</button>
            </div>
          </div>`;
        document.getElementById('syl-modal-open-pdf-btn')?.addEventListener('click', async () => {
          try {
            if (att.pdfId && !att.dataUrl) {
              const rec = await idbGet('pdfs', att.pdfId);
              if (rec?.bytes) {
                const u8 = rec.bytes instanceof Uint8Array ? rec.bytes : new Uint8Array(rec.bytes);
                const blobUrl = URL.createObjectURL(new Blob([u8], { type: att.mimeType || rec.mimeType || 'application/pdf' }));
                window.open(blobUrl, '_blank');
                return;
              }
              showToast('Syllabus file not found in local IndexedDB.', 'error');
              return;
            }
            const parts = (att.dataUrl || '').split(',');
            const bin = atob(parts[1] || '');
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            const blobUrl = URL.createObjectURL(new Blob([bytes], { type: att.mimeType || 'application/pdf' }));
            window.open(blobUrl, '_blank');
          } catch {
            if (att.dataUrl) window.open(att.dataUrl, '_blank');
          }
        });
      }
      document.getElementById('syl-modal-remove-att-btn')?.addEventListener('click', () => {
        state.modalSyllabusAttachment = null;
        renderSyllabusModalAttachment();
      });
      if (window.lucide) lucide.createIcons();
    }

    function openSyllabusModal(testOrId) {
      const testObj = typeof testOrId === 'string'
        ? state.savedTests.find((x) => x.id === testOrId)
        : testOrId;
      if (!testObj) return;
      document.getElementById('syllabus-edit-test-id').value = testObj.id;
      document.getElementById('syllabus-modal-title').innerHTML = `<i data-lucide="book-open" class="w-4 h-4 text-blue-600"></i><span>Syllabus — ${escapeHtml(testObj.title)}</span>`;
      document.getElementById('syllabus-modal-text').value = testObj.syllabus || '';
      state.modalSyllabusAttachment = testObj.syllabusAttachment ? { ...testObj.syllabusAttachment } : null;
      renderSyllabusModalAttachment();
      document.getElementById('syllabus-modal').classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    function launchSavedTest(testOrId, mode = 'cbt', bypassPrompt = false, ntaMode = false) {
      const testObj = typeof testOrId === 'string'
        ? state.savedTests.find((x) => x.id === testOrId)
        : testOrId;
      if (!testObj) return;
      let qs = getSavedTestQuestions(testObj);
      if (qs.length === 0) { showToast('No questions found in this saved test.', 'error'); return; }
      if (testObj.sectionOverrides && typeof testObj.sectionOverrides === 'object') {
        qs = qs.map((q) => testObj.sectionOverrides[q.id] ? { ...q, sectionLabel: testObj.sectionOverrides[q.id] } : q);
      }
      if (mode === 'practice') {
        startPracticeWithList(qs, testObj.title);
        return;
      }
      const orderedQs = testObj.preserveOrder ? qs : orderQuestionsByCbtSections(qs);
      hydrateQuestionsBatch(orderedQs.map((x) => x.id));
      const pos = testObj.marksPos ?? 4;
      const neg = testObj.marksNeg ?? 1;
      const durationMin = testObj.durationMin || 60;
      if (!bypassPrompt) {
        const estMax = testObj.maxMarks || Math.round(orderedQs.length * pos);
        openPretestPromptModal({
          title: testObj.title,
          qCount: orderedQs.length,
          durationMin,
          maxMarks: estMax,
          allowPractice: true,
          onPractice: () => launchSavedTest(testObj, 'practice', true, false),
          onStart: (useNta) => launchSavedTest(testObj, 'cbt', true, useNta)
        });
        return;
      }
      doSwitchTab('cbt');
      state.cbtActive = {
        id: 'attempt_' + Date.now(),
        savedTestId: testObj.id,
        title: testObj.title,
        ntaMode: Boolean(ntaMode),
        pendingResponse: '',
        durationSec: durationMin * 60,
        remainingSec: durationMin * 60,
        marking: {
          pos,
          neg,
          preset: testObj.markingPreset || '',
          isCustom: testObj.category === 'custom'
        },
        questions: orderedQs,
        currentIndex: 0,
        filterSubject: 'ALL',
        statuses: qs.map((_, idx) => (idx === 0 ? 'not_answered' : 'not_visited')),
        responses: qs.map(() => ''),
        timeSpent: qs.map(() => 0)
      };
      if (ntaMode) {
        showNtaPrefaceScreen();
        return;
      }
      beginActiveCbtSession();
      document.getElementById('active-cbt-title').textContent = testObj.title;
      const hasPerSec = qs.some((q) => typeof q.posMarks === 'number');
      document.getElementById('active-cbt-meta').textContent = `${qs.length} Questions${testObj.maxMarks ? ` • M.M. ${testObj.maxMarks}` : ''} • ${hasPerSec ? 'Per-Section Marking' : `+${pos} / -${neg} Marking`}`;
      clearInterval(state.cbtTimerId);
      state.cbtTimerId = setInterval(() => {
        if (!state.cbtActive || state.cbtActive.paused) return;
        state.cbtActive.remainingSec--;
        state.cbtActive.timeSpent[state.cbtActive.currentIndex]++;
        updateCbtTimerUI();
        if (state.cbtActive.remainingSec <= 0) {
          clearInterval(state.cbtTimerId);
          showToast('Time is up! Submitting test automatically.', 'info');
          finalizeCbtTest();
        }
      }, 1000);
      updateCbtTimerUI();
      renderCbtSubjectTabs();
      renderCbtQuestion();
      renderCbtPalette();
    }

    function renderSavedTestBarHtml(t) {
      const qs = getSavedTestQuestions(t);
      const catNames = { chapter: 'Chapter Test', subject: 'Subject Test', part: 'Part Test', full: 'Full Test', custom: 'Custom Test' };
      const catBadge = catNames[t.category] || 'Mock Test';
      const attempts = state.tests.filter((rec) => rec.savedTestId === t.id || rec.title === t.title);
      const hasAttempt = attempts.length > 0;
      const latest = attempts[0];
      const maxMarks = Math.round(qs.length * (t.marksPos || 4));
      const dt = new Date(t.createdAt || Date.now());
      const mon = dt.toLocaleString('en-US', { month: 'short' }).toUpperCase();
      const day = dt.getDate();
      return `
        <div draggable="true" data-test-drag-id="${escapeHtml(t.id)}" class="bg-white rounded-xl border ${state.testsSelectedIds.has(t.id) ? 'border-indigo-400 ring-2 ring-indigo-100 bg-indigo-50/30' : 'border-slate-200 hover:border-blue-300'} px-4 py-3 shadow-2xs hover:shadow-sm transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-grab active:cursor-grabbing">
          <div class="flex items-center gap-3 min-w-0">
            <input type="checkbox" data-test-select="${escapeHtml(t.id)}" ${state.testsSelectedIds.has(t.id) ? 'checked' : ''} class="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0" title="Select test for bulk Move / Copy / Cut / Delete" />
            <span class="text-slate-300 hover:text-slate-500 shrink-0 hidden sm:inline-flex" title="Drag onto a folder or breadcrumb to move"><i data-lucide="grip-vertical" class="w-3.5 h-3.5"></i></span>
            <div class="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex flex-col items-center justify-center shrink-0">
              <span class="text-[9px] font-bold text-blue-600 leading-none">${mon}</span>
              <span class="text-sm font-extrabold text-slate-800 leading-tight">${day}</span>
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <h3 class="font-bold text-slate-900 text-xs sm:text-sm truncate">${escapeHtml(t.title)}</h3>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">${catBadge}</span>
                ${hasAttempt ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700" title="Latest score &amp; accuracy">${latest.score}/${latest.maxScore} (${latest.accuracy}%)</span>` : ''}
              </div>
              <div class="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 truncate">
                <span>${qs.length} Qs</span>
                <span>•</span>
                <span>${t.durationMin || 60}m</span>
                <span>•</span>
                <span>${maxMarks}m (+${t.marksPos || 4}/-${t.marksNeg ?? 1})</span>
                ${t.subject && t.category !== 'full' && t.category !== 'part' ? `<span class="hidden md:inline text-slate-400 truncate">• ${escapeHtml(t.subject)}${t.topic ? ` › ${escapeHtml(t.topic)}` : ''}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-1.5 w-full sm:w-auto pt-2 sm:pt-0 border-t border-slate-100 sm:border-t-0 shrink-0">
            <div class="flex items-center gap-1.5 w-full sm:w-auto sm:contents">
              <button type="button" data-st-syllabus="${escapeHtml(t.id)}" class="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border ${(t.syllabus || t.syllabusAttachment) ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100' : 'border-slate-200 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 text-slate-700'} text-[11px] font-semibold whitespace-nowrap transition" title="${(t.syllabus || t.syllabusAttachment) ? 'View / Edit Attached Syllabus' : 'View / Edit Syllabus'}">${t.syllabusAttachment ? 'Syllabus ✓' : 'Syllabus'}</button>
              ${(t.sourcePdfId || qs[0]?.sourcePdfId) ? `<button type="button" data-st-qpdf="${escapeHtml(t.id)}" class="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold whitespace-nowrap transition" title="Open Question PDF">Q PDF</button>` : ''}
              ${(t.solutionPdfId || qs[0]?.solutionPdfId) ? `<button type="button" data-st-solpdf="${escapeHtml(t.id)}" class="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold whitespace-nowrap transition" title="Open Solution PDF">Sol PDF</button>` : ''}
              ${hasAttempt ? `<button type="button" data-st-analytics="${escapeHtml(t.id)}" class="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition" title="View past attempt analytics &amp; progress">📊 <span class="hidden sm:inline">Analytics </span>(${attempts.length})</button>` : ''}
              <button type="button" data-st-report="${escapeHtml(t.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error in this Test (Send to Dev)">
                <i data-lucide="flag" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" data-st-del="${escapeHtml(t.id)}" class="ml-auto sm:ml-0 sm:order-last p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Delete Test">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2 w-full sm:contents">
              <button type="button" data-st-take="${escapeHtml(t.id)}" class="px-3.5 py-2 sm:py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs text-center whitespace-nowrap transition">${hasAttempt ? 'Reattempt' : 'Take Test'}</button>
              <button type="button" data-st-prac="${escapeHtml(t.id)}" class="px-3 py-2 sm:py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold text-center whitespace-nowrap transition">Practice</button>
            </div>
          </div>
        </div>`;
    }

    function bindSavedTestBarButtons(container) {
      container.querySelectorAll('[data-st-analytics]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.stAnalytics);
        if (!t) return;
        const matching = (state.tests || []).filter((rec) => rec.savedTestId === t.id || rec.title === t.title);
        if (matching.length > 0) {
          doSwitchTab('cbt');
          showCbtResult(matching[0]);
        }
      }));
      container.querySelectorAll('[data-st-report]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.stReport);
        if (t) {
          openReportIssueModal('Other PDF Parsing Issue', {
            kind: 'saved_test',
            label: `Test: ${t.title} (${(t.questionIds || []).length} Qs)`,
            affectedLabel: t.title,
            testId: t.id,
            subject: t.subject || '',
            topic: t.topic || '',
            module: t.module || '',
            sourcePdf: t.sourcePdf || ''
          });
        }
      }));
      container.querySelectorAll('[data-st-take]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.stTake);
        if (t) launchSavedTest(t);
      }));
      container.querySelectorAll('[data-st-prac]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.stPrac);
        if (t) startPracticeWithList(getSavedTestQuestions(t), t.title);
      }));
      container.querySelectorAll('[data-st-syllabus]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.stSyllabus);
        if (t) openSyllabusModal(t);
      }));
      container.querySelectorAll('[data-st-qpdf]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.stQpdf);
        const qs = getSavedTestQuestions(t);
        if (t) openQuestionPdfModal({ sourcePdfId: t.sourcePdfId || qs[0]?.sourcePdfId, pageNum: 1, sourcePdf: t.sourcePdf || t.title });
      }));
      container.querySelectorAll('[data-st-solpdf]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.stSolpdf);
        const qs = getSavedTestQuestions(t);
        if (t) openSolutionPdfModal({ solutionPdfId: t.solutionPdfId || qs[0]?.solutionPdfId, pageNum: 1 });
      }));
      container.querySelectorAll('[data-st-del]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.stDel);
        if (!t) return;
        openModal('Delete Saved Test?', `Delete "${t.title}"? Test-only questions exclusive to this test and any unused source PDFs will also be removed (shared Practice Bank questions stay intact).`, 'Delete', async () => {
          await deleteSavedTestsByIds([t.id]);
          renderTestsHub();
          renderBank();
          showToast('Deleted test', 'info');
        }, true);
      }));
    }

    function persistTestFolders() {
      if (!state.dbHydrated) return;
      const list = state.testFolders || [];
      if (storageMode === 'indexeddb') idbPut('meta', { key: 'test_folders', value: list }).catch(() => {});
      try { localStorage.setItem('examforge_test_folders_v1', JSON.stringify(list)); } catch {}
    }

    function compareTestsNaturally(a, b, mode = 'natural_asc') {
      const ta = String(a?.title || '');
      const tb = String(b?.title || '');
      if (mode === 'natural_asc') return ta.localeCompare(tb, undefined, { numeric: true, sensitivity: 'base' });
      if (mode === 'natural_desc') return tb.localeCompare(ta, undefined, { numeric: true, sensitivity: 'base' });
      if (mode === 'newest') return (b?.createdAt || 0) - (a?.createdAt || 0);
      if (mode === 'oldest') return (a?.createdAt || 0) - (b?.createdAt || 0);
      if (mode === 'alpha_asc') return ta.toLowerCase().localeCompare(tb.toLowerCase());
      return ta.localeCompare(tb, undefined, { numeric: true, sensitivity: 'base' });
    }

    function getTestFolderDescendantIds(folderId) {
      const ids = new Set([folderId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const f of state.testFolders) {
          if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
            ids.add(f.id);
            changed = true;
          }
        }
      }
      return ids;
    }

    function getTestFolderPath(folderId) {
      const path = [];
      let cur = state.testFolders.find((f) => f.id === folderId);
      const guard = new Set();
      while (cur && !guard.has(cur.id)) {
        guard.add(cur.id);
        path.unshift(cur);
        cur = cur.parentId ? state.testFolders.find((f) => f.id === cur.parentId) : null;
      }
      return path;
    }

    function openTestFolderModal({ mode = 'create', folderId = '', initialName = '', message = '' } = {}) {
      const modal = document.getElementById('test-folder-modal');
      const titleEl = document.getElementById('tfm-title');
      const descEl = document.getElementById('tfm-desc');
      const inputEl = document.getElementById('tfm-input');
      const submitBtn = document.getElementById('tfm-submit');
      const cancelBtn = document.getElementById('tfm-cancel');
      const closeBtn = document.getElementById('tfm-close');
      if (!modal) return;

      const close = () => modal.classList.add('hidden');
      closeBtn.onclick = close;
      cancelBtn.onclick = close;
      modal.onclick = (e) => { if (e.target === modal) close(); };

      if (mode === 'delete') {
        titleEl.textContent = 'Delete Folder';
        descEl.textContent = message || 'Tests and subfolders inside will move up to its parent.';
        descEl.classList.remove('hidden');
        inputEl.classList.add('hidden');
        submitBtn.textContent = 'Delete';
        submitBtn.className = 'px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-2xs';
        submitBtn.onclick = () => {
          const f = state.testFolders.find((x) => x.id === folderId);
          if (f) {
            const parentId = f.parentId || '';
            state.savedTests.forEach((t) => { if (t.folderId === f.id) t.folderId = parentId; });
            state.testFolders.forEach((cf) => { if (cf.parentId === f.id) cf.parentId = parentId; });
            state.testFolders = state.testFolders.filter((x) => x.id !== f.id);
            persistSavedTests();
            persistTestFolders();
            renderTestsHub();
            showToast(`Deleted folder "${f.name}"`);
          }
          close();
        };
      } else {
        titleEl.textContent = mode === 'rename' ? 'Rename Folder' : 'New Folder';
        descEl.classList.add('hidden');
        inputEl.classList.remove('hidden');
        inputEl.value = initialName || '';
        submitBtn.textContent = mode === 'rename' ? 'Rename' : 'Create Folder';
        submitBtn.className = 'px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs';
        const doSave = () => {
          const val = inputEl.value.trim();
          if (!val) return;
          if (mode === 'rename') {
            const f = state.testFolders.find((x) => x.id === folderId);
            if (f) {
              f.name = val;
              persistTestFolders();
              renderTestsHub();
              showToast(`Renamed folder to "${val}"`);
            }
          } else {
            const folder = {
              id: 'tf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              name: val,
              scope: state.testsHubNav || 'all',
              parentId: state.testsOpenFolderId || '',
              createdAt: Date.now()
            };
            state.testFolders.push(folder);
            persistTestFolders();
            renderTestsHub();
            showToast(`Created folder "${folder.name}"`);
          }
          close();
        };
        submitBtn.onclick = doSave;
        inputEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } };
      }

      modal.classList.remove('hidden');
      if (mode !== 'delete') setTimeout(() => { inputEl.focus(); inputEl.select(); }, 30);
    }

    function createTestFolderInCurrentScope() {
      openTestFolderModal({ mode: 'create' });
    }

    function getTestsScopeForSave(testCat, subjVal, chapVal = '') {
      if (testCat === 'chapter' && subjVal) return `subj:${subjVal}`;
      if (testCat === 'subject') return 'cat:subject';
      if (testCat === 'part') return 'cat:part';
      if (testCat === 'full') return 'cat:full';
      return 'all';
    }

    function getDefaultAutoFolderNameForPdf() {
      const rawName = (state.docs.questions.name || '').replace(/\.pdf$/i, '').trim();
      const titleInput = (document.getElementById('pdf-test-title')?.value || '').trim();
      return rawName || titleInput || 'Imported Tests';
    }

    function populatePdfTestFolderSelect() {
      const sel = document.getElementById('pdf-test-folder-select');
      if (!sel) return;
      const prev = sel.value || '__auto__';
      const testCat = document.getElementById('pdf-test-cat')?.value || 'chapter';
      const subjVal = (document.getElementById('batch-cat-0')?.value || '').trim() || 'Physics';
      const scope = getTestsScopeForSave(testCat, subjVal);
      const autoName = getDefaultAutoFolderNameForPdf();
      const scopeFolders = state.testFolders.filter((f) => (f.scope || 'all') === scope);

      const opts = [
        `<option value="__auto__">Auto: New folder "${escapeHtml(autoName)}"</option>`,
        `<option value="__none__">None (Root — no folder)</option>`
      ];
      const addTree = (parentId, depth) => {
        const kids = scopeFolders
          .filter((f) => (f.parentId || '') === parentId)
          .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
        for (const k of kids) {
          const pad = depth > 0 ? '\u00A0\u00A0'.repeat(depth) + '↳ ' : '📁 ';
          opts.push(`<option value="${escapeHtml(k.id)}">${pad}${escapeHtml(k.name)}</option>`);
          addTree(k.id, depth + 1);
        }
      };
      addTree('', 0);
      sel.innerHTML = opts.join('');
      if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
      else sel.value = '__auto__';
    }

    function resolveTargetFolderIdForSave(testCat, subjVal, chapVal = '') {
      const sel = document.getElementById('pdf-test-folder-select');
      const choice = sel ? sel.value : '__auto__';
      if (choice === '__none__') return '';
      const scope = getTestsScopeForSave(testCat, subjVal, chapVal);
      if (choice && choice !== '__auto__') {
        const exists = state.testFolders.find((f) => f.id === choice);
        if (exists) return exists.id;
      }
      const autoName = getDefaultAutoFolderNameForPdf();
      const chapNorm = testCat === 'chapter' ? String(chapVal || '').trim() : '';
      let existing = state.testFolders.find((f) =>
        (f.scope || 'all') === scope &&
        !(f.parentId) &&
        (!chapNorm || String(f.chapter || '').trim() === chapNorm) &&
        String(f.name || '').trim().toLowerCase() === autoName.toLowerCase()
      );
      if (!existing) {
        existing = {
          id: 'tf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          name: autoName,
          scope,
          chapter: chapNorm,
          parentId: '',
          createdAt: Date.now()
        };
        state.testFolders.push(existing);
        persistTestFolders();
      }
      return existing.id;
    }

    function openMoveSelectedTestsModal(testIds) {
      const modal = document.getElementById('test-move-modal');
      const listEl = document.getElementById('tmm-list');
      const titleEl = document.getElementById('tmm-title');
      const closeBtn = document.getElementById('tmm-close');
      const newNameEl = document.getElementById('tmm-new-name');
      const createMoveBtn = document.getElementById('tmm-create-move');
      if (!modal || !listEl) return;

      const nav = state.testsHubNav || 'all';
      const scopeFolders = state.testFolders.filter((f) => (f.scope || 'all') === nav);
      titleEl.textContent = `Move ${testIds.length} Selected Test${testIds.length === 1 ? '' : 's'} to Folder`;
      newNameEl.value = '';

      const close = () => modal.classList.add('hidden');
      closeBtn.onclick = close;
      modal.onclick = (e) => { if (e.target === modal) close(); };

      const doMove = (targetFolderId, label) => {
        const idSet = new Set(testIds);
        state.savedTests.forEach((t) => { if (idSet.has(t.id)) t.folderId = targetFolderId || ''; });
        state.testsSelectedIds.clear();
        persistSavedTests();
        renderTestsHub();
        showToast(`Moved ${testIds.length} test${testIds.length === 1 ? '' : 's'} to ${label}`);
        close();
      };

      const rows = [
        `<button type="button" data-tmm-fid="" class="w-full px-3 py-2 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-left text-xs font-semibold text-slate-700 flex items-center gap-2 transition">
          <i data-lucide="home" class="w-3.5 h-3.5 text-slate-400"></i>
          <span>Root (No Folder)</span>
        </button>`
      ];
      const addFolderBtns = (parentId, depth) => {
        const kids = scopeFolders
          .filter((f) => (f.parentId || '') === parentId)
          .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
        for (const k of kids) {
          rows.push(`
            <button type="button" data-tmm-fid="${escapeHtml(k.id)}" style="padding-left:${12 + depth * 18}px" class="w-full pr-3 py-2 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-left text-xs font-semibold text-slate-800 flex items-center gap-2 transition">
              <i data-lucide="folder" class="w-3.5 h-3.5 text-indigo-500 shrink-0"></i>
              <span class="truncate">${escapeHtml(k.name)}</span>
            </button>`);
          addFolderBtns(k.id, depth + 1);
        }
      };
      addFolderBtns('', 0);
      listEl.innerHTML = rows.join('');
      listEl.querySelectorAll('[data-tmm-fid]').forEach((b) => {
        b.addEventListener('click', () => {
          const fid = b.dataset.tmmFid || '';
          const lbl = fid ? (state.testFolders.find((x) => x.id === fid)?.name || 'Folder') : 'Root';
          doMove(fid, lbl);
        });
      });

      const createAndMove = () => {
        const nm = newNameEl.value.trim();
        if (!nm) return;
        const nf = {
          id: 'tf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          name: nm,
          scope: nav,
          parentId: state.testsOpenFolderId || '',
          createdAt: Date.now()
        };
        state.testFolders.push(nf);
        persistTestFolders();
        doMove(nf.id, `"${nf.name}"`);
      };
      createMoveBtn.onclick = createAndMove;
      newNameEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); createAndMove(); } };

      modal.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    function pasteTestsFromClipboard() {
      const cb = state.testsClipboard;
      if (!cb || !cb.ids || cb.ids.length === 0) return;
      const targetFolderId = state.testsOpenFolderId || '';
      const targetName = targetFolderId ? (state.testFolders.find((f) => f.id === targetFolderId)?.name || 'Folder') : 'Root';
      if (cb.mode === 'cut') {
        const idSet = new Set(cb.ids);
        let moved = 0;
        state.savedTests.forEach((t) => {
          if (idSet.has(t.id)) { t.folderId = targetFolderId; moved++; }
        });
        state.testsClipboard = null;
        state.testsSelectedIds.clear();
        persistSavedTests();
        renderTestsHub();
        showToast(`Moved ${moved} cut test${moved === 1 ? '' : 's'} into ${targetName}`);
      } else if (cb.mode === 'copy') {
        const baseTs = Date.now();
        let copied = 0;
        cb.ids.forEach((origId, idx) => {
          const orig = state.savedTests.find((t) => t.id === origId);
          if (!orig) return;
          const sameFolder = (orig.folderId || '') === targetFolderId;
          const clone = {
            ...orig,
            id: 'st_' + (baseTs + idx) + '_' + Math.random().toString(36).slice(2, 6),
            title: sameFolder ? `${orig.title} (Copy)` : orig.title,
            folderId: targetFolderId,
            questionIds: [...(orig.questionIds || [])],
            createdAt: baseTs + idx
          };
          state.savedTests.unshift(clone);
          copied++;
        });
        state.testsSelectedIds.clear();
        persistSavedTests();
        renderTestsHub();
        showToast(`Copied ${copied} test${copied === 1 ? '' : 's'} into ${targetName}`);
      }
    }

    function deleteSelectedTestsBatch(testIds) {
      const modal = document.getElementById('test-folder-modal');
      const titleEl = document.getElementById('tfm-title');
      const descEl = document.getElementById('tfm-desc');
      const inputEl = document.getElementById('tfm-input');
      const submitBtn = document.getElementById('tfm-submit');
      const cancelBtn = document.getElementById('tfm-cancel');
      const closeBtn = document.getElementById('tfm-close');
      if (!modal) return;
      const close = () => modal.classList.add('hidden');
      closeBtn.onclick = close;
      cancelBtn.onclick = close;
      modal.onclick = (e) => { if (e.target === modal) close(); };
      titleEl.textContent = `Delete ${testIds.length} Test${testIds.length === 1 ? '' : 's'}?`;
      descEl.textContent = `Permanently remove ${testIds.length} selected mock test${testIds.length === 1 ? '' : 's'}, their exclusive test-only questions, and any unused source PDFs? Shared Practice Bank questions stay intact.`;
      descEl.classList.remove('hidden');
      inputEl.classList.add('hidden');
      submitBtn.textContent = `Delete (${testIds.length})`;
      submitBtn.className = 'px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-2xs';
      submitBtn.onclick = async () => {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Deleting...';
        try {
          await deleteSavedTestsByIds(testIds);
          state.testsSelectedIds.clear();
          renderTestsHub();
          renderBank();
          showToast(`Deleted ${testIds.length} test${testIds.length === 1 ? '' : 's'}`);
          close();
        } catch (err) {
          showToast('Delete failed: ' + (err?.message || err), 'error');
        } finally {
          submitBtn.disabled = false;
        }
      };
      modal.classList.remove('hidden');
    }

    function moveTestToFolder(testId, targetFolderId) {
      const t = state.savedTests.find((x) => x.id === testId);
      if (!t) return;
      t.folderId = targetFolderId || '';
      persistSavedTests();
      renderTestsHub();
      const targetName = targetFolderId ? (state.testFolders.find((f) => f.id === targetFolderId)?.name || 'Folder') : 'Root';
      showToast(`Moved "${t.title}" to ${targetName}`);
    }

    function moveTestFolderToParent(folderId, targetParentId) {
      const fld = state.testFolders.find((f) => f.id === folderId);
      if (!fld) return;
      if (folderId === targetParentId) return;
      if (targetParentId) {
        const desc = getTestFolderDescendantIds(folderId);
        if (desc.has(targetParentId)) {
          showToast('Cannot move a folder inside itself or its own subfolder.', 'error');
          return;
        }
      }
      fld.parentId = targetParentId || '';
      persistTestFolders();
      renderTestsHub();
      const targetName = targetParentId ? (state.testFolders.find((f) => f.id === targetParentId)?.name || 'Folder') : 'Root';
      showToast(`Moved folder "${fld.name}" to ${targetName}`);
    }

    function renderTestsHub() {
      const subjEl = document.getElementById('tests-sidebar-subjects');
      const catEl = document.getElementById('tests-sidebar-categories');
      const listEl = document.getElementById('tests-list-container');
      const headingEl = document.getElementById('tests-main-heading');
      const crumbEl = document.getElementById('tests-breadcrumbs');
      const sortSel = document.getElementById('tests-sort-select');
      if (!subjEl || !catEl || !listEl) return;

      if (sortSel) {
        sortSel.value = state.testsSort || 'natural_asc';
        if (!sortSel.dataset.bound) {
          sortSel.dataset.bound = '1';
          sortSel.addEventListener('change', () => { state.testsSort = sortSel.value; renderTestsHub(); });
        }
      }
      const newFldBtn = document.getElementById('tests-new-folder-btn');
      if (newFldBtn && !newFldBtn.dataset.bound) {
        newFldBtn.dataset.bound = '1';
        newFldBtn.addEventListener('click', createTestFolderInCurrentScope);
      }

      const subjects = Array.from(new Set(['Physics', 'Chemistry', 'Mathematics', ...state.savedTests.filter((t) => t.category === 'chapter' || t.category === 'subject').map((t) => t.subject).filter(Boolean)]));
      const nav = state.testsHubNav || 'all';

      // Validate currently open folder belongs to this scope
      if (state.testsOpenFolderId) {
        const openFld = state.testFolders.find((f) => f.id === state.testsOpenFolderId && (f.scope || 'all') === nav);
        if (!openFld) state.testsOpenFolderId = '';
      }

      const sideItem = (key, label, count) => {
        const active = nav === key;
        return `
          <button type="button" data-tests-nav="${escapeHtml(key)}" class="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition ${active ? 'bg-blue-50 text-blue-700 border-l-4 border-blue-600' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}">
            <span class="truncate">${escapeHtml(label)}</span>
            <span class="text-[11px] ${active ? 'text-blue-600 font-bold' : 'text-slate-400'}">${count} ›</span>
          </button>`;
      };

      subjEl.innerHTML = subjects.map((s) => {
        const c = state.savedTests.filter((t) => (t.category === 'chapter' || t.category === 'subject') && t.subject === s).length;
        return sideItem(`subj:${s}`, s, c);
      }).join('');

      const cntSubj = state.savedTests.filter((t) => t.category === 'subject').length;
      const cntPart = state.savedTests.filter((t) => t.category === 'part').length;
      const cntFull = state.savedTests.filter((t) => t.category === 'full').length;
      const cntCustom = state.savedTests.filter((t) => t.category === 'custom').length;
      catEl.innerHTML = [
        sideItem('cat:subject', 'Subject Tests', cntSubj),
        sideItem('cat:part', 'Part Tests', cntPart),
        sideItem('cat:full', 'Full Tests', cntFull),
        sideItem('cat:custom', 'Custom Tests', cntCustom),
        sideItem('all', 'All Tests', state.savedTests.length)
      ].join('');

      const moveItemsToNavScope = (targetNav, { testIds = [], folderId = '' }) => {
        const scopeMeta = (nv) => {
          if (nv.startsWith('subj:')) return { category: 'chapter', subject: nv.slice(5), label: nv.slice(5) };
          if (nv === 'cat:subject') return { category: 'subject', subject: '', label: 'Subject Tests' };
          if (nv === 'cat:part') return { category: 'part', subject: '', label: 'Part Tests' };
          if (nv === 'cat:full') return { category: 'full', subject: '', label: 'Full Tests' };
          if (nv === 'cat:custom') return { category: 'custom', subject: '', label: 'Custom Tests' };
          return { category: '', subject: '', label: 'All Tests' };
        };
        const meta = scopeMeta(targetNav);
        if (folderId) {
          const fld = state.testFolders.find((f) => f.id === folderId);
          if (!fld) return;
          const descIds = getTestFolderDescendantIds(folderId);
          state.testFolders.forEach((f) => {
            if (descIds.has(f.id)) f.scope = targetNav;
          });
          fld.parentId = '';
          let movedTests = 0;
          state.savedTests.forEach((t) => {
            if (t.folderId && descIds.has(t.folderId)) {
              if (meta.category) t.category = meta.category;
              if (meta.subject) t.subject = meta.subject;
              movedTests++;
            }
          });
          persistTestFolders();
          persistSavedTests();
          if (state.testsOpenFolderId && descIds.has(state.testsOpenFolderId)) state.testsOpenFolderId = '';
          renderTestsHub();
          showToast(`Moved folder "${fld.name}"${movedTests > 0 ? ` & ${movedTests} test(s)` : ''} to ${meta.label}!`);
          return;
        }
        if (testIds.length > 0) {
          const idSet = new Set(testIds);
          let moved = 0;
          state.savedTests.forEach((t) => {
            if (!idSet.has(t.id)) return;
            if (targetNav.startsWith('subj:')) {
              t.subject = meta.subject;
              const hasChap = Boolean((t.topic || '').trim());
              // Keep as Subject Test if no chapter topic exists (prevents vanishing from chapter grid!)
              t.category = hasChap ? 'chapter' : 'subject';
              if (hasChap) {
                const st = loadSubjectSectionsStore();
                if (st.deletedChapters[`${meta.subject}::${t.topic}`]) {
                  delete st.deletedChapters[`${meta.subject}::${t.topic}`];
                  saveSubjectSectionsStore(st);
                }
              }
            } else {
              if (meta.category) t.category = meta.category;
              if (meta.subject) t.subject = meta.subject;
            }
            t.folderId = '';
            moved++;
          });
          state.testsSelectedIds.clear();
          persistSavedTests();
          renderTestsHub();
          showToast(`Moved ${moved} test${moved === 1 ? '' : 's'} to ${meta.label}!`);
        }
      };

      const bindNavButtonAndDrop = (b) => {
        b.addEventListener('click', () => { state.testsHubNav = b.dataset.testsNav; state.testsOpenFolderId = ''; state.testsOpenChapter = ''; renderTestsHub(); });
        b.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          b.classList.add('ring-2', 'ring-blue-500', 'bg-blue-50', 'text-blue-700');
        });
        b.addEventListener('dragleave', () => {
          b.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50', 'text-blue-700');
        });
        b.addEventListener('drop', (e) => {
          e.preventDefault();
          e.stopPropagation();
          b.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50', 'text-blue-700');
          const targetNav = b.dataset.testsNav;
          const bulkIdsRaw = e.dataTransfer.getData('text/examforge-test-ids-bulk');
          const dragTestId = e.dataTransfer.getData('text/examforge-test-id');
          const dragFolderId = e.dataTransfer.getData('text/examforge-test-folder-id');
          if (bulkIdsRaw) {
            try { moveItemsToNavScope(targetNav, { testIds: JSON.parse(bulkIdsRaw) }); } catch {}
          } else if (dragTestId) {
            moveItemsToNavScope(targetNav, { testIds: [dragTestId] });
          } else if (dragFolderId) {
            moveItemsToNavScope(targetNav, { folderId: dragFolderId });
          }
        });
      };

      subjEl.querySelectorAll('[data-tests-nav]').forEach(bindNavButtonAndDrop);
      catEl.querySelectorAll('[data-tests-nav]').forEach(bindNavButtonAndDrop);

      const qSearch = (document.getElementById('tests-search-input')?.value || '').trim().toLowerCase();
      let scopeLabel = 'All Tests';
      let scopeTests = [...state.savedTests];
      const openSubj = nav.startsWith('subj:') ? nav.slice(5) : '';
      const openChap = openSubj ? (state.testsOpenChapter || '') : '';
      if (openSubj) {
        scopeLabel = openChap ? `${openSubj} › ${openChap}` : `${openSubj} — Chapters & Subject Tests`;
        scopeTests = scopeTests.filter((t) => {
          if (t.subject !== openSubj) return false;
          if (openChap) return t.category === 'chapter' && (t.topic || '') === openChap;
          return t.category === 'chapter' || t.category === 'subject';
        });
      } else if (nav === 'cat:subject') {
        scopeLabel = 'Subject Tests';
        scopeTests = scopeTests.filter((t) => t.category === 'subject');
      } else if (nav === 'cat:part') {
        scopeLabel = 'Part Tests (Multi-Subject)';
        scopeTests = scopeTests.filter((t) => t.category === 'part');
      } else if (nav === 'cat:full') {
        scopeLabel = 'Full Tests (All 3 Subjects)';
        scopeTests = scopeTests.filter((t) => t.category === 'full');
      } else if (nav === 'cat:custom') {
        scopeLabel = 'Custom Tests (Saved from Builder)';
        scopeTests = scopeTests.filter((t) => t.category === 'custom');
      } else {
        scopeLabel = `All Tests (${state.savedTests.length})`;
      }
      headingEl.textContent = scopeLabel;

      let filtered = [...scopeTests];
      if (state.testsStatusFilter === 'attempted') {
        filtered = filtered.filter((t) => state.tests.some((r) => r.savedTestId === t.id || r.title === t.title));
      } else if (state.testsStatusFilter === 'available') {
        filtered = filtered.filter((t) => !state.tests.some((r) => r.savedTestId === t.id || r.title === t.title));
      }
      if (qSearch) {
        filtered = filtered.filter((t) => `${t.title} ${t.subject} ${t.topic} ${t.module} ${t.syllabus}`.toLowerCase().includes(qSearch));
      }

      // Sort tests using selected comparator (default: natural 1 -> N!)
      filtered.sort((a, b) => compareTestsNaturally(a, b, state.testsSort || 'natural_asc'));

      document.querySelectorAll('.tests-status-pill').forEach((p) => {
        const active = p.dataset.testsStatus === state.testsStatusFilter;
        p.className = active
          ? 'tests-status-pill px-3 py-1 rounded-lg bg-blue-50 text-blue-700'
          : 'tests-status-pill px-3 py-1 rounded-lg text-slate-600 hover:text-slate-900';
      });

      // Folders inside current scope & current parentId
      const scopeFolders = state.testFolders.filter((f) => (f.scope || 'all') === nav);
      const validScopeFolderIds = new Set(scopeFolders.map((f) => f.id));
      const curFolderId = state.testsOpenFolderId || '';

      // Category-wise Chapter Grid inside Physics / Chemistry / Mathematics (mirrors Practice Bank!)
      if (openSubj && !openChap && !curFolderId) {
        if (crumbEl) { crumbEl.classList.add('hidden'); crumbEl.classList.remove('flex'); crumbEl.innerHTML = ''; }
        const bulkBar = document.getElementById('tests-bulk-bar');
        if (bulkBar) { bulkBar.classList.add('hidden'); bulkBar.classList.remove('flex'); bulkBar.innerHTML = ''; }

        const subjAllTests = state.savedTests.filter((t) => t.subject === openSubj && (t.category === 'chapter' || t.category === 'subject'));
        const extraChaps = Array.from(new Set([
          ...Object.keys(state.categories?.tree?.[openSubj] || {}),
          ...subjAllTests.filter((t) => t.category === 'chapter').map((t) => t.topic).filter(Boolean)
        ]));
        const sections = getSubjectChapterSections(openSubj, extraChaps);
        const accent = getBarAccentClass(openSubj, 'chapter');
        const _chapStore = loadSubjectSectionsStore();
        const subjOnlyTests = subjAllTests.filter((t) => {
          if (t.category === 'subject') return true;
          const tp = (t.topic || '').trim();
          if (!tp || _chapStore.deletedChapters[`${openSubj}::${tp}`]) {
            // Auto-recover orphaned tests that previously lost their chapter
            t.category = 'subject';
            t.topic = '';
            return true;
          }
          return false;
        });
        const testsBulkSt = getBulkChapState('tests', openSubj);
        const testsVisibleChaps = [];
        const testsEmptyChaps = [];

        const chapSectionsHtml = sections.map((sec, secIdx) => {
          const filteredChaps = qSearch
            ? sec.chapters.filter((ch) => ch.toLowerCase().includes(qSearch))
            : sec.chapters;
          if (qSearch && filteredChaps.length === 0) return '';
          const cards = filteredChaps.map((ch) => {
            const chTests = filtered.filter((t) => t.category === 'chapter' && (t.topic || '') === ch);
            const chFolders = scopeFolders.filter((f) => (f.chapter || '') === ch && !(f.parentId));
            const attemptedCnt = chTests.filter((t) => state.tests.some((r) => r.savedTestId === t.id || r.title === t.title)).length;
            testsVisibleChaps.push(ch);
            if (chTests.length === 0 && chFolders.length === 0) testsEmptyChaps.push(ch);
            const isSel = testsBulkSt.active && testsBulkSt.selected.has(ch);
            return `
              <div draggable="${testsBulkSt.active ? 'false' : 'true'}" data-hf-card="1" data-hf-level="chapter" data-hf-subj="${escapeHtml(openSubj)}" data-hf-chap="${escapeHtml(ch)}" data-chap-sec-id="${escapeHtml(sec.id)}" class="group rounded-xl border ${isSel ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-300' : 'bg-white border-slate-200 hover:border-blue-400'} px-3.5 py-3 shadow-2xs hover:shadow-sm transition cursor-pointer flex items-center justify-between gap-2.5" data-tests-open-chap="${escapeHtml(ch)}">
                <div class="flex items-center gap-2.5 min-w-0">
                  ${testsBulkSt.active ? `<input type="checkbox" data-tests-chap-chk="${escapeHtml(ch)}" ${isSel ? 'checked' : ''} class="w-4 h-4 rounded accent-blue-600 shrink-0 cursor-pointer" />` : ''}
                  <span class="w-1 h-8 rounded-full ${accent} shrink-0"></span>
                  <div class="min-w-0">
                    <h3 class="font-bold text-slate-900 text-sm truncate group-hover:text-blue-700 transition">${escapeHtml(ch)}</h3>
                    <p class="text-[11px] text-slate-500 mt-0.5 truncate">${chFolders.length ? `${chFolders.length} folder${chFolders.length > 1 ? 's' : ''} • ` : ''}${attemptedCnt > 0 ? `${attemptedCnt}/${chTests.length} attempted` : (chTests.length > 0 ? 'Tap to view tests' : 'No tests yet')}</p>
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${chTests.length > 0 ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-slate-100 text-slate-400'}">${chTests.length} Test${chTests.length === 1 ? '' : 's'}</span>
                  ${testsBulkSt.active ? '' : `
                  <button type="button" data-tests-rep-chap="${escapeHtml(ch)}" class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error in ${escapeHtml(ch)} tests">
                    <i data-lucide="flag" class="w-3.5 h-3.5"></i>
                  </button>
                  <span class="text-slate-400 group-hover:text-blue-600 font-bold text-base transition">›</span>`}
                </div>
              </div>`;
          }).join('');
          if (!cards && !sec.isCustom) return '';
          return `
            <div class="space-y-2.5 rounded-xl p-1.5 -m-1.5 transition" data-chap-sec-wrap="${escapeHtml(sec.id)}" data-chap-drop-sec="${escapeHtml(sec.id)}">
              <div class="flex items-center justify-between gap-2 px-1" data-sec-header="${escapeHtml(sec.id)}">
                <div class="flex items-center gap-2 cursor-grab active:cursor-grabbing" draggable="true" data-tests-sec-drag="${escapeHtml(sec.id)}" title="Drag to reorder category">
                  <i data-lucide="grip-vertical" class="w-3.5 h-3.5 text-slate-300 hover:text-slate-500"></i>
                  <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-500">${escapeHtml(sec.name)}</h3>
                  <span class="text-[11px] font-semibold text-slate-400">(${filteredChaps.length})</span>
                </div>
                <div class="flex items-center gap-1">
                  <button type="button" data-tests-rename-sec="${escapeHtml(sec.id)}" data-tests-rename-cur="${escapeHtml(sec.name)}" class="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition" title="Rename category"><i data-lucide="pencil" class="w-3 h-3"></i></button>
                  ${sec.id !== 'other' ? `<button type="button" data-tests-del-sec="${escapeHtml(sec.id)}" data-tests-del-name="${escapeHtml(sec.name)}" class="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Delete category (chapters move to Other Chapters)"><i data-lucide="trash-2" class="w-3 h-3"></i></button>` : ''}
                </div>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">${cards || '<div class="col-span-full text-[11px] text-slate-400 italic px-2 py-2 border border-dashed border-slate-200 rounded-xl">Drop chapters here...</div>'}</div>
            </div>`;
        }).join('');

        const chapToolsBarHtml = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[11px] text-slate-400">Drag chapter onto center of another to merge (purple) • Drag edge/category to reorder • Right-click for Rename/Merge/Delete</span>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="tests-chap-select-toggle" class="px-2.5 py-1.5 rounded-lg ${testsBulkSt.active ? 'bg-blue-600 text-white border border-blue-600' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'} text-xs font-semibold transition flex items-center gap-1.5">
                <i data-lucide="check-square" class="w-3.5 h-3.5"></i> ${testsBulkSt.active ? 'Cancel Select' : 'Select Chapters'}
              </button>
              <button type="button" id="tests-add-category-btn" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold transition">+ Add Category</button>
              <button type="button" data-hf-add="chapter" data-hf-subj="${escapeHtml(openSubj)}" class="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition">+ Add Chapter</button>
            </div>
          </div>
          ${renderBulkChapterBarHtml('tests', openSubj, testsVisibleChaps, testsEmptyChaps)}
          <div id="tests-add-category-bar" class="hidden bg-white rounded-xl border border-blue-300 p-3 shadow-2xs flex flex-wrap items-center gap-2">
            <input type="text" id="tests-new-category-input" placeholder="Category name (e.g. Mechanics, Organic Chemistry, Calculus...)" class="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            <button type="button" id="tests-new-category-save" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">Add Category</button>
            <button type="button" id="tests-new-category-cancel" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold">Cancel</button>
          </div>`;

        const subjTestsBanner = subjOnlyTests.length > 0 ? `
          <div class="bg-white rounded-xl border border-indigo-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div class="flex items-center gap-2.5">
              <span class="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center"><i data-lucide="layers" class="w-4 h-4"></i></span>
              <div>
                <p class="text-xs font-bold text-slate-900">${escapeHtml(openSubj)} Subject Tests (${subjOnlyTests.length})</p>
                <p class="text-[11px] text-slate-500">Multi-chapter / full-subject tests (e.g. RACE, Revision)</p>
              </div>
            </div>
            <button type="button" id="tests-jump-subj-cat" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition">View Subject Tests ›</button>
          </div>` : '';

        listEl.innerHTML = `<div class="space-y-5">${subjTestsBanner}${chapToolsBarHtml}${chapSectionsHtml || '<div class="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">No matching chapters found.</div>'}</div>`;
        listEl.querySelectorAll('[data-tests-rep-chap]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const ch = btn.dataset.testsRepChap || '';
            openReportIssueModal('Other PDF Parsing Issue', {
              kind: 'test_chapter',
              label: `Tests Chapter: ${openSubj} › ${ch}`,
              affectedLabel: `${openSubj} › ${ch}`,
              subject: openSubj,
              chapter: ch
            });
          });
        });
        bindBulkChapterBarEvents('tests', openSubj, testsVisibleChaps, testsEmptyChaps, renderTestsHub);
        listEl.querySelectorAll('[data-tests-chap-chk]').forEach((chk) => {
          chk.addEventListener('click', (e) => {
            e.stopPropagation();
            const ch = chk.dataset.testsChapChk || '';
            if (chk.checked) testsBulkSt.selected.add(ch);
            else testsBulkSt.selected.delete(ch);
            renderTestsHub();
          });
        });
        listEl.querySelectorAll('[data-tests-open-chap]').forEach((card) => {
          card.addEventListener('click', () => {
            const ch = card.dataset.testsOpenChap || '';
            if (testsBulkSt.active) {
              if (testsBulkSt.selected.has(ch)) testsBulkSt.selected.delete(ch);
              else testsBulkSt.selected.add(ch);
              renderTestsHub();
              return;
            }
            state.testsOpenChapter = ch;
            state.testsOpenFolderId = '';
            renderTestsHub();
          });
        });
        // + Add Category bar in Tests chapter grid
        const tAddCatBtn = document.getElementById('tests-add-category-btn');
        const tAddCatBar = document.getElementById('tests-add-category-bar');
        const tAddCatInp = document.getElementById('tests-new-category-input');
        const commitTestsNewCat = () => {
          const val = (tAddCatInp?.value || '').trim();
          if (!val) { showToast('Enter a category name.', 'error'); return; }
          addCategoryToSubject(openSubj, val);
          renderTestsHub();
          renderBank();
          renderPracticeHub();
          showToast(`Added category "${val}"!`, 'success');
        };
        tAddCatBtn?.addEventListener('click', () => { tAddCatBar?.classList.remove('hidden'); tAddCatInp?.focus(); });
        document.getElementById('tests-new-category-cancel')?.addEventListener('click', () => { if (tAddCatInp) tAddCatInp.value = ''; tAddCatBar?.classList.add('hidden'); });
        document.getElementById('tests-new-category-save')?.addEventListener('click', commitTestsNewCat);
        tAddCatInp?.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); commitTestsNewCat(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); tAddCatBar?.classList.add('hidden'); }
        });
        // Rename & Delete category in Tests chapter grid
        listEl.querySelectorAll('[data-tests-rename-sec]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const secId = btn.dataset.testsRenameSec;
            const curName = btn.dataset.testsRenameCur || '';
            const hdr = listEl.querySelector(`[data-sec-header="${CSS.escape(secId)}"]`);
            if (!hdr) return;
            hdr.innerHTML = `
              <input type="text" class="px-2.5 py-1 rounded-lg border border-blue-400 bg-white text-xs font-bold uppercase tracking-wider text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" value="${escapeHtml(curName)}" data-tsec-inp="${escapeHtml(secId)}" />
              <div class="flex items-center gap-1">
                <button type="button" data-tsec-save="${escapeHtml(secId)}" class="px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold">Save</button>
                <button type="button" data-tsec-cancel="${escapeHtml(secId)}" class="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold">Cancel</button>
              </div>`;
            const inp = hdr.querySelector(`[data-tsec-inp="${CSS.escape(secId)}"]`);
            if (inp) { inp.focus(); inp.select(); }
            const commit = () => {
              const nv = (inp?.value || '').trim();
              if (nv && nv !== curName) renameCategoryInSubject(openSubj, secId, nv);
              renderTestsHub();
              renderBank();
              renderPracticeHub();
            };
            hdr.querySelector(`[data-tsec-save="${CSS.escape(secId)}"]`)?.addEventListener('click', commit);
            hdr.querySelector(`[data-tsec-cancel="${CSS.escape(secId)}"]`)?.addEventListener('click', () => renderTestsHub());
            inp?.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
              else if (ev.key === 'Escape') { ev.preventDefault(); renderTestsHub(); }
            });
          });
        });
        listEl.querySelectorAll('[data-tests-del-sec]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const secId = btn.dataset.testsDelSec;
            const secName = btn.dataset.testsDelName || 'Category';
            const secObj = (typeof getSubjectChapterSections === 'function')
              ? getSubjectChapterSections(openSubj, []).find((s) => s.id === secId)
              : null;
            const secChaps = new Set(secObj?.chapters || []);
            const affTests = (state.savedTests || []).filter((t) => (t.subject || '') === openSubj && secChaps.has(t.topic || '')).length;
            const affQs = (state.questions || []).filter((q) => (q.subject || '') === openSubj && secChaps.has(q.topic || '')).length;
            openModal(
              `Delete Category "${secName}"?`,
              `This action is irreversible. Permanently delete category "${secName}" (${secChaps.size} chapter(s), ${affTests} test(s), ${affQs} question(s))? Chapters will move to Other Chapters (no tests or questions will be deleted).`,
              'Delete Category',
              () => {
                deleteCategoryInSubject(openSubj, secId);
                renderTestsHub();
                renderBank();
                renderPracticeHub();
                showToast(`Deleted category "${secName}".`, 'info');
              },
              true
            );
          });
        });
        // Category drag-reorder in Tests chapter grid
        let draggedTestSecId = null;
        listEl.querySelectorAll('[data-tests-sec-drag]').forEach((hdr) => {
          hdr.addEventListener('dragstart', (e) => {
            if (e.target.closest('[data-hf-card]')) return;
            draggedTestSecId = hdr.dataset.testsSecDrag;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/examforge-sec', draggedTestSecId);
            hdr.closest('[data-chap-sec-wrap]')?.classList.add('opacity-50');
          });
          hdr.addEventListener('dragend', () => {
            draggedTestSecId = null;
            listEl.querySelectorAll('[data-chap-sec-wrap]').forEach((w) => w.classList.remove('opacity-50', 'ring-2', 'ring-blue-400', 'bg-blue-50/40'));
          });
        });
        listEl.querySelectorAll('[data-chap-sec-wrap]').forEach((wrap) => {
          wrap.addEventListener('dragover', (e) => {
            if (draggedTestSecId && wrap.dataset.chapSecWrap !== draggedTestSecId) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              wrap.classList.add('ring-2', 'ring-blue-400', 'bg-blue-50/40');
            }
          });
          wrap.addEventListener('drop', (e) => {
            wrap.classList.remove('ring-2', 'ring-blue-400', 'bg-blue-50/40');
            if (!draggedTestSecId) return;
            const dstId = wrap.dataset.chapSecWrap;
            if (dstId && dstId !== draggedTestSecId) {
              e.preventDefault();
              e.stopPropagation();
              const rect = wrap.getBoundingClientRect();
              const after = e.clientY > rect.top + rect.height / 2;
              if (reorderCategoryInSubject(openSubj, draggedTestSecId, dstId, after)) {
                renderTestsHub();
                renderBank();
                renderPracticeHub();
              }
            }
            draggedTestSecId = null;
          });
        });
        document.getElementById('tests-jump-subj-cat')?.addEventListener('click', () => {
          state.testsHubNav = 'cat:subject';
          state.testsOpenChapter = '';
          state.testsOpenFolderId = '';
          renderTestsHub();
        });
        if (window.lucide) lucide.createIcons();
        return;
      }

      // Breadcrumbs (also drop zones so you can drag tests/folders up to parent or root!)
      if (crumbEl) {
        if (curFolderId || openChap) {
          const path = curFolderId ? getTestFolderPath(curFolderId) : [];
          crumbEl.classList.remove('hidden');
          crumbEl.classList.add('flex');
          const rootLabel = openSubj ? `${openSubj} Chapters` : scopeLabel.replace(/\s*\(\d+\)$/, '');
          crumbEl.innerHTML = [
            `<button type="button" data-test-crumb-root="1" data-test-crumb-id="" data-test-crumb-drop="" class="px-2 py-1 rounded-lg font-semibold text-blue-700 hover:bg-blue-50 transition">${escapeHtml(rootLabel)}</button>`,
            ...(openChap ? [`<span class="text-slate-400">›</span><button type="button" data-test-crumb-id="" data-test-crumb-drop="" class="px-2 py-1 rounded-lg font-semibold transition ${path.length === 0 ? 'bg-blue-50 text-blue-800' : 'text-blue-700 hover:bg-blue-50'}">${escapeHtml(openChap)}</button>`] : []),
            ...path.map((pf, idx) => `
              <span class="text-slate-400">›</span>
              <button type="button" data-test-crumb-id="${escapeHtml(pf.id)}" data-test-crumb-drop="${escapeHtml(pf.id)}" class="px-2 py-1 rounded-lg font-semibold transition ${idx === path.length - 1 ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-200/70'}">${escapeHtml(pf.name)}</button>`)
          ].join('') + `<span class="ml-auto text-[10px] text-slate-400 hidden sm:inline">Tip: Drag onto another test/folder center to merge, or onto a folder/breadcrumb to move</span>`;
          crumbEl.querySelectorAll('[data-test-crumb-id]').forEach((b) => {
            b.addEventListener('click', () => { if (b.dataset.testCrumbRoot) state.testsOpenChapter = ''; state.testsOpenFolderId = b.dataset.testCrumbId || ''; renderTestsHub(); });
            b.addEventListener('dragover', (e) => { e.preventDefault(); b.classList.add('ring-2', 'ring-blue-500', 'bg-blue-50'); });
            b.addEventListener('dragleave', () => b.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50'));
            b.addEventListener('drop', (e) => {
              e.preventDefault();
              b.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50');
              const bulkIdsRaw = e.dataTransfer.getData('text/examforge-test-ids-bulk');
              const dragTestId = e.dataTransfer.getData('text/examforge-test-id');
              const dragFolderId = e.dataTransfer.getData('text/examforge-test-folder-id');
              const targetId = b.dataset.testCrumbDrop || '';
              if (bulkIdsRaw) {
                try {
                  const ids = JSON.parse(bulkIdsRaw);
                  const idSet = new Set(ids);
                  state.savedTests.forEach((t) => { if (idSet.has(t.id)) t.folderId = targetId; });
                  state.testsSelectedIds.clear();
                  persistSavedTests();
                  renderTestsHub();
                  const lbl = targetId ? (state.testFolders.find((x) => x.id === targetId)?.name || 'Folder') : 'Root';
                  showToast(`Moved ${ids.length} test(s) to ${lbl}`);
                } catch {}
              } else if (dragTestId) moveTestToFolder(dragTestId, targetId);
              else if (dragFolderId) moveTestFolderToParent(dragFolderId, targetId);
            });
          });
        } else {
          crumbEl.classList.add('hidden');
          crumbEl.classList.remove('flex');
          crumbEl.innerHTML = '';
        }
      }

      const childFolders = qSearch ? [] : scopeFolders
        .filter((f) => (f.parentId || '') === curFolderId && (!openChap || curFolderId || !f.chapter || f.chapter === openChap))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }));

      // Filter tests by current folder (unless searching across all tests in scope)
      const visibleTests = qSearch
        ? filtered
        : filtered.filter((t) => {
            const tfid = (t.folderId && validScopeFolderIds.has(t.folderId)) ? t.folderId : '';
            return tfid === curFolderId;
          });

      // Render Bulk Multi-Select & Clipboard Action Bar
      const bulkBar = document.getElementById('tests-bulk-bar');
      if (bulkBar) {
        const visibleIds = visibleTests.map((t) => t.id);
        const selCount = state.testsSelectedIds.size;
        const cb = state.testsClipboard;
        if (selCount > 0 || (cb && cb.ids.length > 0)) {
          bulkBar.classList.remove('hidden');
          bulkBar.classList.add('flex');
          bulkBar.innerHTML = `
            <div class="flex flex-wrap items-center gap-2">
              ${selCount > 0 ? `<span class="font-bold text-indigo-800">${selCount} selected</span>` : ''}
              ${visibleIds.length > 0 ? `<button type="button" id="tbulk-select-all" class="px-2 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-semibold transition">${visibleIds.every((id) => state.testsSelectedIds.has(id)) ? 'Deselect All' : `Select All (${visibleIds.length})`}</button>` : ''}
              ${selCount > 0 ? `<button type="button" id="tbulk-clear" class="text-slate-500 hover:text-slate-800 font-semibold">Clear</button>` : ''}
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${selCount > 0 ? `
                <button type="button" id="tbulk-move" class="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-100 text-indigo-700 font-semibold flex items-center gap-1 transition"><i data-lucide="folder-input" class="w-3.5 h-3.5"></i><span>Move</span></button>
                <button type="button" id="tbulk-cut" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1 transition"><i data-lucide="scissors" class="w-3.5 h-3.5"></i><span>Cut</span></button>
                <button type="button" id="tbulk-copy" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1 transition"><i data-lucide="copy" class="w-3.5 h-3.5"></i><span>Copy</span></button>
                <button type="button" id="tbulk-delete" class="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold flex items-center gap-1 transition"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i><span>Delete</span></button>
              ` : ''}
              ${cb && cb.ids.length > 0 ? `
                <button type="button" id="tbulk-paste" class="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1 shadow-2xs transition"><i data-lucide="clipboard-paste" class="w-3.5 h-3.5"></i><span>Paste Here (${cb.ids.length} ${cb.mode === 'cut' ? 'cut' : 'copied'})</span></button>
                <button type="button" id="tbulk-cb-cancel" class="px-2 py-1 rounded-lg text-slate-500 hover:text-slate-800 font-semibold">Cancel</button>
              ` : ''}
            </div>`;
          document.getElementById('tbulk-select-all')?.addEventListener('click', () => {
            const allSel = visibleIds.every((id) => state.testsSelectedIds.has(id));
            if (allSel) visibleIds.forEach((id) => state.testsSelectedIds.delete(id));
            else visibleIds.forEach((id) => state.testsSelectedIds.add(id));
            renderTestsHub();
          });
          document.getElementById('tbulk-clear')?.addEventListener('click', () => { state.testsSelectedIds.clear(); renderTestsHub(); });
          document.getElementById('tbulk-move')?.addEventListener('click', () => openMoveSelectedTestsModal(Array.from(state.testsSelectedIds)));
          document.getElementById('tbulk-cut')?.addEventListener('click', () => {
            state.testsClipboard = { mode: 'cut', ids: Array.from(state.testsSelectedIds) };
            renderTestsHub();
            showToast(`Cut ${state.testsClipboard.ids.length} test(s) — open any folder and click Paste Here`);
          });
          document.getElementById('tbulk-copy')?.addEventListener('click', () => {
            state.testsClipboard = { mode: 'copy', ids: Array.from(state.testsSelectedIds) };
            renderTestsHub();
            showToast(`Copied ${state.testsClipboard.ids.length} test(s) — open any folder and click Paste Here`);
          });
          document.getElementById('tbulk-delete')?.addEventListener('click', () => deleteSelectedTestsBatch(Array.from(state.testsSelectedIds)));
          document.getElementById('tbulk-paste')?.addEventListener('click', pasteTestsFromClipboard);
          document.getElementById('tbulk-cb-cancel')?.addEventListener('click', () => { state.testsClipboard = null; renderTestsHub(); });
        } else {
          bulkBar.classList.add('hidden');
          bulkBar.classList.remove('flex');
          bulkBar.innerHTML = '';
        }
      }

      const folderCardsHtml = childFolders.map((f) => {
        const descIds = getTestFolderDescendantIds(f.id);
        const subFolderCount = scopeFolders.filter((x) => x.parentId === f.id).length;
        const testCount = scopeTests.filter((t) => t.folderId && descIds.has(t.folderId)).length;
        return `
          <div draggable="true" data-test-folder-id="${escapeHtml(f.id)}" class="bg-white rounded-xl border border-slate-200 hover:border-indigo-300 px-4 py-3 shadow-2xs hover:shadow-sm transition flex items-center justify-between gap-3 cursor-pointer group">
            <div class="flex items-center gap-3 min-w-0">
              <span class="text-slate-300 group-hover:text-slate-400 shrink-0 hidden sm:inline-flex" title="Drag folder into another folder"><i data-lucide="grip-vertical" class="w-3.5 h-3.5"></i></span>
              <div class="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                <i data-lucide="folder" class="w-5 h-5"></i>
              </div>
              <div class="min-w-0">
                <h3 class="font-bold text-slate-900 text-xs sm:text-sm truncate">${escapeHtml(f.name)}</h3>
                <p class="text-[11px] text-slate-500">${testCount} test${testCount === 1 ? '' : 's'}${subFolderCount > 0 ? ` • ${subFolderCount} subfolder${subFolderCount === 1 ? '' : 's'}` : ''}</p>
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-tf-report="${escapeHtml(f.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error in this Test Folder (Send to Dev)">
                <i data-lucide="flag" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" data-tf-rename="${escapeHtml(f.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition" title="Rename Folder">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" data-tf-del="${escapeHtml(f.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Delete Folder (tests move to parent)">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
              <span class="text-slate-400 pl-1"><i data-lucide="chevron-right" class="w-4 h-4"></i></span>
            </div>
          </div>`;
      }).join('');

      if (childFolders.length === 0 && visibleTests.length === 0) {
        listEl.innerHTML = `
          <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
            <p class="text-sm font-bold text-slate-700">${curFolderId ? 'This folder is empty' : 'No saved tests here yet'}</p>
            <p class="text-xs text-slate-500">${curFolderId ? 'Drag tests or folders here, or click <strong>+ New Folder</strong> to create a subfolder.' : 'Open <strong>PDF2CBT</strong>, load a test PDF, switch Save Destination to <strong>Mock Test</strong>, and click <strong>Save as Mock Test</strong>.'}</p>
            ${!curFolderId ? `<div class="pt-1"><button type="button" id="tests-scan-recover-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold transition"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i><span>Scan &amp; Recover Missing Tests from Database</span></button></div>` : ''}
          </div>`;
        document.getElementById('tests-scan-recover-btn')?.addEventListener('click', async () => {
          const btn = document.getElementById('tests-scan-recover-btn');
          if (btn) { btn.disabled = true; btn.textContent = 'Scanning IndexedDB...'; }
          try {
            const allDbQs = storageMode === 'indexeddb' ? await loadLightQuestionsIndexFromIdb() : (state.questions || []);
            if (Array.isArray(allDbQs) && allDbQs.length > 0) {
              state.questions = allDbQs;
              state.dbHydrated = true;
              if (storageMode === 'indexeddb') idbPut('meta', { key: 'questions_light_index_v1', value: allDbQs }).catch(() => {});
            }
            const testTaggedQs = (state.questions || []).filter((q) => q.savedTestId || q.sourceTestId || q.isTestOnly);
            const recCount = recoverMissingSavedTestsFromQuestions();
            refreshGlobalCountsAndSelects();
            renderTestsHub();
            if (recCount > 0) {
              showToast(`Recovered ${recCount} test(s) from ${testTaggedQs.length} test questions in IndexedDB!`, 'success');
            } else {
              showToast(`Scanned ${state.questions.length} Qs in IndexedDB (${testTaggedQs.length} test-tagged Qs found). If your tests were on another device or backup ZIP, import/sync from there.`, 'info');
            }
          } catch (err) {
            showToast('Scan failed: ' + (err?.message || err), 'error');
          }
        });
      } else {
        listEl.innerHTML = folderCardsHtml + visibleTests.map(renderSavedTestBarHtml).join('');
        bindSavedTestBarButtons(listEl);

        // Bind folder click, rename, delete, and drag-and-drop
        listEl.querySelectorAll('[data-test-folder-id]').forEach((el) => {
          const fid = el.dataset.testFolderId;
          el.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            state.testsOpenFolderId = fid;
            renderTestsHub();
          });
          el.addEventListener('dragstart', (e) => {
            e.stopPropagation();
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/examforge-test-folder-id', fid);
            el.classList.add('opacity-50');
          });
          el.addEventListener('dragend', () => el.classList.remove('opacity-50'));
          el.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            const isFolderDrag = Array.from(e.dataTransfer?.types || []).includes('text/examforge-test-folder-id');
            const rect = el.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
            const isMergeZone = isFolderDrag && relX >= 0.20 && relX <= 0.80;
            el.classList.toggle('ring-2', true);
            el.classList.toggle('ring-violet-500', isMergeZone);
            el.classList.toggle('bg-violet-50/80', isMergeZone);
            el.classList.toggle('ring-indigo-500', !isMergeZone);
            el.classList.toggle('bg-indigo-50/70', !isMergeZone);
          });
          el.addEventListener('dragleave', (e) => {
            if (!el.contains(e.relatedTarget)) {
              el.classList.remove('ring-2', 'ring-indigo-500', 'bg-indigo-50/70', 'ring-violet-500', 'bg-violet-50/80');
            }
          });
          el.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            el.classList.remove('ring-2', 'ring-indigo-500', 'bg-indigo-50/70', 'ring-violet-500', 'bg-violet-50/80');
            const bulkIdsRaw = e.dataTransfer.getData('text/examforge-test-ids-bulk');
            const dragTestId = e.dataTransfer.getData('text/examforge-test-id');
            const dragFolderId = e.dataTransfer.getData('text/examforge-test-folder-id');
            if (bulkIdsRaw) {
              try {
                const ids = JSON.parse(bulkIdsRaw);
                const idSet = new Set(ids);
                state.savedTests.forEach((t) => { if (idSet.has(t.id)) t.folderId = fid; });
                state.testsSelectedIds.clear();
                persistSavedTests();
                renderTestsHub();
                const fn = state.testFolders.find((x) => x.id === fid)?.name || 'Folder';
                showToast(`Moved ${ids.length} test(s) into "${fn}"`);
              } catch {}
            } else if (dragTestId) moveTestToFolder(dragTestId, fid);
            else if (dragFolderId && dragFolderId !== fid) {
              const rect = el.getBoundingClientRect();
              const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
              const srcFld = state.testFolders.find((x) => x.id === dragFolderId);
              const dstFld = state.testFolders.find((x) => x.id === fid);
              if (srcFld && dstFld && relX >= 0.20 && relX <= 0.80) {
                const descIds = getTestFolderDescendantIds(dragFolderId);
                if (descIds.has(fid)) {
                  showToast('Cannot merge a parent folder into its own subfolder.', 'warning');
                  return;
                }
                const movedTests = state.savedTests.filter((t) => t.folderId === dragFolderId);
                const movedSubs = state.testFolders.filter((f) => f.parentId === dragFolderId);
                openModal(
                  `Merge folder "${srcFld.name}" into "${dstFld.name}"?`,
                  `Move ${movedTests.length} test(s)${movedSubs.length ? ` and ${movedSubs.length} subfolder(s)` : ''} into "${dstFld.name}" and delete "${srcFld.name}"?`,
                  'Merge Folders',
                  () => {
                    movedTests.forEach((t) => { t.folderId = fid; });
                    movedSubs.forEach((f) => { f.parentId = fid; });
                    state.testFolders = state.testFolders.filter((f) => f.id !== dragFolderId);
                    if (state.testsOpenFolderId === dragFolderId) state.testsOpenFolderId = fid;
                    persistTestFolders();
                    persistSavedTests();
                    renderTestsHub();
                    showToast(`Merged "${srcFld.name}" into "${dstFld.name}"!`, 'success');
                  },
                  false
                );
              } else {
                moveTestFolderToParent(dragFolderId, fid);
              }
            }
          });
        });

        listEl.querySelectorAll('[data-tf-report]').forEach((b) => {
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            const fld = state.testFolders.find((x) => x.id === b.dataset.tfReport);
            if (fld) {
              openReportIssueModal('Other PDF Parsing Issue', {
                kind: 'test_folder',
                label: `Test Folder: ${fld.name}`,
                affectedLabel: fld.name,
                folderId: fld.id
              });
            }
          });
        });
        listEl.querySelectorAll('[data-tf-rename]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const f = state.testFolders.find((x) => x.id === btn.dataset.tfRename);
            if (f) openTestFolderModal({ mode: 'rename', folderId: f.id, initialName: f.name });
          });
        });

        listEl.querySelectorAll('[data-tf-del]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const f = state.testFolders.find((x) => x.id === btn.dataset.tfDel);
            if (f) {
              const directTests = (state.savedTests || []).filter((t) => t.folderId === f.id);
              const qCount = directTests.reduce((sum, t) => sum + (Array.isArray(t.questionIds) ? t.questionIds.length : 0), 0);
              openTestFolderModal({
                mode: 'delete',
                folderId: f.id,
                message: `This action is irreversible. Permanently delete folder "${f.name}" (${directTests.length} test(s), ${qCount} question(s))? Tests and subfolders inside will move up to its parent.`
              });
            }
          });
        });

        // Bind multi-select checkboxes on Test bars
        listEl.querySelectorAll('[data-test-select]').forEach((cb) => {
          cb.addEventListener('click', (e) => e.stopPropagation());
          cb.addEventListener('change', () => {
            const tid = cb.dataset.testSelect;
            if (cb.checked) state.testsSelectedIds.add(tid);
            else state.testsSelectedIds.delete(tid);
            renderTestsHub();
          });
        });

        // Bind drag-and-drop (move + drag-onto-test to MERGE!) on Test bars
        let activeDragTestIds = [];
        const clearTestBarHighlights = () => {
          listEl.querySelectorAll('[data-test-drag-id]').forEach((c) => c.classList.remove('opacity-50', 'ring-2', 'ring-violet-500', 'bg-violet-50/80'));
        };
        listEl.querySelectorAll('[data-test-drag-id]').forEach((el) => {
          const tid = el.dataset.testDragId;
          el.addEventListener('dragstart', (e) => {
            e.dataTransfer.effectAllowed = 'move';
            if (state.testsSelectedIds.has(tid) && state.testsSelectedIds.size > 1) {
              activeDragTestIds = Array.from(state.testsSelectedIds);
              e.dataTransfer.setData('text/examforge-test-ids-bulk', JSON.stringify(activeDragTestIds));
            } else {
              activeDragTestIds = [tid];
              e.dataTransfer.setData('text/examforge-test-id', tid);
            }
            el.classList.add('opacity-50');
          });
          el.addEventListener('dragend', () => {
            activeDragTestIds = [];
            clearTestBarHighlights();
          });
          el.addEventListener('dragover', (e) => {
            if (!activeDragTestIds.length || activeDragTestIds.includes(tid)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            listEl.querySelectorAll('[data-test-drag-id]').forEach((c) => {
              if (c !== el) c.classList.remove('ring-2', 'ring-violet-500', 'bg-violet-50/80');
            });
            el.classList.add('ring-2', 'ring-violet-500', 'bg-violet-50/80');
          });
          el.addEventListener('drop', (e) => {
            const bulkIdsRaw = e.dataTransfer.getData('text/examforge-test-ids-bulk');
            const singleId = e.dataTransfer.getData('text/examforge-test-id');
            let srcIds = [];
            if (bulkIdsRaw) { try { srcIds = JSON.parse(bulkIdsRaw); } catch {} }
            else if (singleId) srcIds = [singleId];
            else srcIds = [...activeDragTestIds];
            srcIds = srcIds.filter((id) => id && id !== tid);
            activeDragTestIds = [];
            clearTestBarHighlights();
            if (!srcIds.length) return;
            e.preventDefault();
            e.stopPropagation();
            const dstTest = state.savedTests.find((t) => t.id === tid);
            const srcTests = srcIds.map((id) => state.savedTests.find((t) => t.id === id)).filter(Boolean);
            if (!dstTest || !srcTests.length) return;
            const addedQIds = [];
            const seenQ = new Set(dstTest.questionIds || []);
            for (const st of srcTests) {
              for (const qid of (st.questionIds || [])) {
                if (!seenQ.has(qid)) {
                  seenQ.add(qid);
                  addedQIds.push(qid);
                }
              }
            }
            const srcLabel = srcTests.length === 1 ? `"${srcTests[0].title}"` : `${srcTests.length} selected tests`;
            openModal(
              `Merge ${srcLabel} into "${dstTest.title}"?`,
              `Combine ${addedQIds.length} additional question(s) into "${dstTest.title}" (total ${seenQ.size} Qs) and remove ${srcTests.length === 1 ? 'the merged test' : `those ${srcTests.length} tests`}?`,
              'Merge Tests',
              async () => {
                dstTest.questionIds = Array.from(seenQ);
                dstTest.durationMin = Math.max(10, Math.round(dstTest.questionIds.length * (state.testMinsPerQ || 2.4)));
                const movedQSet = new Set(addedQIds);
                const removeSet = new Set(srcIds);
                for (const q of (state.questions || [])) {
                  if (movedQSet.has(q.id) || removeSet.has(q.savedTestId) || removeSet.has(q.sourceTestId)) {
                    q.savedTestId = dstTest.id;
                    if (removeSet.has(q.sourceTestId)) q.sourceTestId = dstTest.id;
                    await saveQuestionToDB(q);
                  }
                }
                state.savedTests = state.savedTests.filter((t) => !removeSet.has(t.id));
                state.testsSelectedIds.clear();
                await persistSavedTests();
                if (typeof flushQuestionsLightIndexNow === 'function') await flushQuestionsLightIndexNow();
                refreshGlobalCountsAndSelects();
                renderTestsHub();
                showToast(`Merged into "${dstTest.title}" (${dstTest.questionIds.length} Qs total)!`, 'success');
              },
              false
            );
          });
        });
      }
      if (window.lucide) lucide.createIcons();
    }
