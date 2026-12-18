    function isSuppressedExercise(val) {
      const s = String(val || '').trim().toLowerCase();
      return s === '-' || s === '--' || s === 'na' || s === 'n/a' || s === 'none' || s === 'nil';
    }

    function getQuestionOrderValue(q) {
      if (Number.isFinite(Number(q.qNum)) && Number(q.qNum) > 0) return Number(q.qNum);
      const m = String(q.id || '').match(/^q_\d+_(\d+)_/);
      if (m) return parseInt(m[1], 10);
      return 0;
    }

    function sortAndFilterQuestions(list, ctx = 'bank') {
      const sortMode = ctx === 'prac' ? (state.pracSort || 'asc') : (state.bankSort || 'asc');
      const diffFilter = ctx === 'prac' ? (state.pracFilterDiff || 'ALL') : (state.bankFilterDiff || 'ALL');
      const typeFilter = ctx === 'prac' ? (state.pracFilterType || 'ALL') : (state.bankFilterType || 'ALL');
      const hiddenDupIds = (typeof getHiddenSolvedDuplicateIdSet === 'function') ? getHiddenSolvedDuplicateIdSet() : null;

      const filtered = list.filter((q) => {
        if (hiddenDupIds && hiddenDupIds.size > 0 && hiddenDupIds.has(q.id)) return false;
        if (diffFilter !== 'ALL' && (q.difficulty || 'Medium') !== diffFilter) return false;
        if (typeFilter !== 'ALL' && (q.type || 'MCQ') !== typeFilter) return false;
        return true;
      });

      filtered.sort((a, b) => {
        const qa = getQuestionOrderValue(a);
        const qb = getQuestionOrderValue(b);
        const sameGroup = (a.sourcePdf || '') === (b.sourcePdf || '') && (a.topic || '') === (b.topic || '') && (a.module || '') === (b.module || '') && (a.exercise || '') === (b.exercise || '');
        const cmp = (sameGroup && qa && qb && qa !== qb)
          ? (qa - qb)
          : ((a.createdAt || 0) - (b.createdAt || 0));
        return sortMode === 'desc' ? -cmp : cmp;
      });
      return filtered;
    }

    function persistHierFolders() {
      if (!state.dbHydrated) return;
      const list = state.hierFolders || [];
      if (storageMode === 'indexeddb') idbPut('meta', { key: 'hier_folders', value: list }).catch(() => {});
      try { localStorage.setItem('examforge_hier_folders_v1', JSON.stringify(list)); } catch {}
    }

    function addHierFolderEntry(entry) {
      const exists = state.hierFolders.some((f) =>
        f.level === entry.level &&
        (f.subject || '') === (entry.subject || '') &&
        (f.topic || '') === (entry.topic || '') &&
        (f.module || '') === (entry.module || '') &&
        (f.exercise || '') === (entry.exercise || '')
      );
      if (!exists) {
        state.hierFolders.push(entry);
        persistHierFolders();
      }
    }

    function renderSortFilterBarHtml(ctx, totalRaw, totalFiltered) {
      const sortVal = ctx === 'prac' ? (state.pracSort || 'asc') : (state.bankSort || 'asc');
      const diffVal = ctx === 'prac' ? (state.pracFilterDiff || 'ALL') : (state.bankFilterDiff || 'ALL');
      const typeVal = ctx === 'prac' ? (state.pracFilterType || 'ALL') : (state.bankFilterType || 'ALL');
      return `
        <div class="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Sort &amp; Filter</span>
            <select data-sf-ctrl="${ctx}:sort" class="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
              <option value="asc" ${sortVal === 'asc' ? 'selected' : ''}>Q-1 → Last (Asc)</option>
              <option value="desc" ${sortVal === 'desc' ? 'selected' : ''}>Last → Q-1 (Desc)</option>
            </select>
            <select data-sf-ctrl="${ctx}:diff" class="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700">
              <option value="ALL" ${diffVal === 'ALL' ? 'selected' : ''}>All Difficulty</option>
              <option value="Easy" ${diffVal === 'Easy' ? 'selected' : ''}>Easy</option>
              <option value="Medium" ${diffVal === 'Medium' ? 'selected' : ''}>Medium</option>
              <option value="Hard" ${diffVal === 'Hard' ? 'selected' : ''}>Hard</option>
            </select>
            <select data-sf-ctrl="${ctx}:type" class="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700">
              <option value="ALL" ${typeVal === 'ALL' ? 'selected' : ''}>All Types</option>
              <option value="MCQ" ${typeVal === 'MCQ' ? 'selected' : ''}>Single Correct (MCQ)</option>
              <option value="Multiple Correct" ${typeVal === 'Multiple Correct' ? 'selected' : ''}>Multiple Correct</option>
              <option value="Numerical" ${typeVal === 'Numerical' ? 'selected' : ''}>Numerical</option>
              <option value="Paragraph (Single Correct)" ${typeVal === 'Paragraph (Single Correct)' ? 'selected' : ''}>Paragraph (Single Correct)</option>
              <option value="Paragraph (Multiple Correct)" ${typeVal === 'Paragraph (Multiple Correct)' ? 'selected' : ''}>Paragraph (Multiple Correct)</option>
              <option value="Matrix Match" ${typeVal === 'Matrix Match' ? 'selected' : ''}>Matrix Match</option>
              <option value="Subjective" ${typeVal === 'Subjective' ? 'selected' : ''}>Subjective</option>
            </select>
            <label class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 cursor-pointer px-1.5" title="Hide duplicate PYQs across books when another copy is already solved">
              <input type="checkbox" data-hide-solved-dups-toggle="1" ${(typeof isHideSolvedDuplicatesEnabled === 'function' && isHideSolvedDuplicatesEnabled()) ? 'checked' : ''} class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
              <span>Hide Solved Dups</span>
            </label>
          </div>
          <span class="text-[11px] font-medium text-slate-500">Showing <strong>${totalFiltered}</strong> of ${totalRaw} Qs</span>
        </div>`;
    }

    function bindSortFilterBar(container, ctx, onChangeCb) {
      container.querySelectorAll('[data-sf-ctrl]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const [c, kind] = sel.dataset.sfCtrl.split(':');
          if (c === 'prac') {
            if (kind === 'sort') state.pracSort = sel.value;
            else if (kind === 'diff') state.pracFilterDiff = sel.value;
            else if (kind === 'type') state.pracFilterType = sel.value;
          } else {
            if (kind === 'sort') state.bankSort = sel.value;
            else if (kind === 'diff') state.bankFilterDiff = sel.value;
            else if (kind === 'type') state.bankFilterType = sel.value;
          }
          onChangeCb();
        });
      });
      container.querySelectorAll('[data-hide-solved-dups-toggle]').forEach((chk) => {
        chk.addEventListener('change', () => {
          if (typeof setHideSolvedDuplicatesEnabled === 'function') {
            setHideSolvedDuplicatesEnabled(chk.checked);
          }
          onChangeCb();
        });
      });
    }

    function renderFolderActionsHtml() {
      // File manager controls are hidden by default and appear on right-click!
      return '';
    }

    function hfCardAttrs(level, subj, chap, mod, ex) {
      const tip = level === 'chapter'
        ? 'Drag to reorder or move between categories • Right-click for Rename, Merge, Split, Delete'
        : 'Drag onto another folder to merge/move • Right-click for Move, Merge, Split, Delete';
      return `draggable="true" data-hf-card="1" data-hf-level="${escapeHtml(level)}" data-hf-subj="${escapeHtml(subj || '')}" data-hf-chap="${escapeHtml(chap || '')}" data-hf-mod="${escapeHtml(mod || '')}" data-hf-ex="${escapeHtml(ex || '')}" title="${tip}"`;
    }

    function getMatchingQsForFolder(level, subj, chap, mod, ex) {
      return state.questions.filter((q) => {
        if ((q.subject || 'General') !== subj) return false;
        if (level === 'chapter') return (q.topic || '') === chap;
        if (level === 'module') return (q.topic || '') === chap && (q.module || '') === mod;
        if (level === 'exercise') return (q.topic || '') === chap && (q.module || '') === mod && (q.exercise || '') === ex;
        return false;
      });
    }

    function parsePositionRange(rangeStr, totalLen) {
      const picked = new Set();
      String(rangeStr || '').split(',').forEach((part) => {
        const p = part.trim();
        if (!p) return;
        const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
        if (m) {
          const a = Math.max(1, parseInt(m[1], 10));
          const b = Math.min(totalLen, parseInt(m[2], 10));
          for (let i = Math.min(a, b); i <= Math.max(a, b); i++) picked.add(i);
        } else if (/^\d+$/.test(p)) {
          const n = parseInt(p, 10);
          if (n >= 1 && n <= totalLen) picked.add(n);
        }
      });
      return picked;
    }

    function openHierFolderModal(mode, level, subj, chap = '', mod = '', ex = '') {
      const modal = document.getElementById('hier-folder-modal');
      document.getElementById('hier-action-mode').value = mode;
      document.getElementById('hier-level').value = level;
      document.getElementById('hier-orig-subj').value = subj || '';
      document.getElementById('hier-orig-chap').value = chap || '';
      document.getElementById('hier-orig-mod').value = mod || '';
      document.getElementById('hier-orig-ex').value = ex || '';

      const titleEl = document.getElementById('hier-modal-title');
      const subEl = document.getElementById('hier-modal-subtitle');
      const addMoveBox = document.getElementById('hier-add-move-fields');
      const mergeBox = document.getElementById('hier-merge-fields');
      const splitBox = document.getElementById('hier-split-fields');
      const submitBtn = document.getElementById('submit-hier-modal-btn');

      addMoveBox.classList.add('hidden');
      mergeBox.classList.add('hidden');
      splitBox.classList.add('hidden');

      const wSubj = document.getElementById('hier-field-subj-wrap');
      const wChap = document.getElementById('hier-field-chap-wrap');
      const wSec = document.getElementById('hier-field-sec-wrap');
      const wMod = document.getElementById('hier-field-mod-wrap');
      const wEx = document.getElementById('hier-field-ex-wrap');
      [wSubj, wChap, wSec, wMod, wEx].forEach((w) => w && w.classList.add('hidden'));

      document.getElementById('hier-inp-subj').value = subj || '';
      document.getElementById('hier-inp-chap').value = chap || '';
      document.getElementById('hier-inp-mod').value = mod || '';
      document.getElementById('hier-inp-ex').value = ex || '';

      const folderLabel = level === 'chapter' ? 'Chapter' : (level === 'module' ? 'Folder (Module/GRP/RACE)' : 'Sub-folder (Exercise)');
      const currentName = level === 'chapter' ? chap : (level === 'module' ? mod : ex);

      if (mode === 'add') {
        titleEl.textContent = `Add New ${folderLabel}`;
        subEl.textContent = `Create a new ${folderLabel.toLowerCase()} inside ${[subj, chap, mod].filter(Boolean).join(' › ')}.`;
        addMoveBox.classList.remove('hidden');
        if (level === 'chapter') {
          wChap.classList.remove('hidden');
          document.getElementById('hier-inp-chap').value = '';
          if (wSec) {
            const secs = getSubjectChapterSections(subj, []);
            const secSel = document.getElementById('hier-inp-sec');
            if (secSel) {
              secSel.innerHTML = secs.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
            }
            wSec.classList.remove('hidden');
          }
        }
        else if (level === 'module') { wMod.classList.remove('hidden'); document.getElementById('hier-inp-mod').value = ''; }
        else { wEx.classList.remove('hidden'); document.getElementById('hier-inp-ex').value = ''; }
        submitBtn.textContent = 'Create Folder';
      } else if (mode === 'move') {
        titleEl.textContent = `Move / Rename ${folderLabel}`;
        subEl.textContent = `Update the name or parent path for "${currentName}". All questions inside will move together.`;
        addMoveBox.classList.remove('hidden');
        wSubj.classList.remove('hidden');
        wChap.classList.remove('hidden');
        if (level === 'module' || level === 'exercise') wMod.classList.remove('hidden');
        if (level === 'exercise') wEx.classList.remove('hidden');
        submitBtn.textContent = 'Move / Rename';
      } else if (mode === 'merge') {
        titleEl.textContent = `Merge "${currentName}"`;
        subEl.textContent = `Move all questions from "${currentName}" into another ${folderLabel.toLowerCase()} and remove "${currentName}".`;
        mergeBox.classList.remove('hidden');
        const sel = document.getElementById('hier-merge-target-select');
        let siblings = [];
        if (level === 'chapter') {
          siblings = Array.from(new Set([
            ...state.questions.filter((q) => (q.subject || 'General') === subj).map((q) => q.topic).filter(Boolean),
            ...state.hierFolders.filter((f) => f.level === 'chapter' && f.subject === subj).map((f) => f.topic)
          ])).filter((x) => x !== chap).sort();
        } else if (level === 'module') {
          siblings = Array.from(new Set([
            ...state.questions.filter((q) => (q.subject || 'General') === subj && (q.topic || '') === chap).map((q) => q.module).filter(Boolean),
            ...state.hierFolders.filter((f) => f.level === 'module' && f.subject === subj && f.topic === chap).map((f) => f.module)
          ])).filter((x) => x !== mod).sort();
        } else {
          siblings = Array.from(new Set([
            ...state.questions.filter((q) => (q.subject || 'General') === subj && (q.topic || '') === chap && (q.module || '') === mod).map((q) => q.exercise).filter(Boolean),
            ...state.hierFolders.filter((f) => f.level === 'exercise' && f.subject === subj && f.topic === chap && f.module === mod).map((f) => f.exercise)
          ])).filter((x) => x !== ex).sort();
        }
        sel.innerHTML = siblings.length > 0
          ? siblings.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')
          : '<option value="">(No sibling folders — type a name below)</option>';
        document.getElementById('hier-merge-target-input').value = '';
        submitBtn.textContent = 'Merge Folders';
      } else if (mode === 'split') {
        const qs = sortAndFilterQuestions(getMatchingQsForFolder(level, subj, chap, mod, ex), 'bank');
        titleEl.textContent = `Split "${currentName}" (${qs.length} Qs)`;
        subEl.textContent = `Move a subset of questions from "${currentName}" into a brand-new sibling ${folderLabel.toLowerCase()}.`;
        splitBox.classList.remove('hidden');
        document.getElementById('hier-split-new-name').value = `${currentName} (Part 2)`;
        const halfStart = Math.max(1, Math.ceil(qs.length / 2) + 1);
        document.getElementById('hier-split-range').value = qs.length > 1 ? `${halfStart}-${qs.length}` : '1-1';
        document.getElementById('hier-split-by').value = 'range';
        document.getElementById('hier-split-range-wrap').classList.remove('hidden');
        document.getElementById('hier-split-type-wrap').classList.add('hidden');
        submitBtn.textContent = 'Split Folder';
      }

      modal.classList.remove('hidden');
    }

    async function deleteHierFolderSafe(level, subj, chap, mod, ex) {
      const currentName = level === 'chapter' ? chap : (level === 'module' ? mod : ex);
      const parentName = level === 'chapter' ? subj : (level === 'module' ? chap : mod);
      const matchingQs = getMatchingQsForFolder(level, subj, chap, mod, ex);
      const levelLabel = level === 'chapter' ? 'Chapter' : (level === 'module' ? 'Folder' : 'Sub-folder');

      openModal(
        `Delete ${levelLabel} "${currentName}"?`,
        `This action is irreversible. Permanently delete ${levelLabel.toLowerCase()} "${currentName}"? Its ${matchingQs.length} affected question(s) will NOT be deleted — they will move up directly into "${parentName}".`,
        `Delete ${levelLabel}`,
        async () => {
          for (const q of matchingQs) {
            if (level === 'exercise') {
              q.exercise = '';
            } else if (level === 'module') {
              q.module = '';
              q.exercise = '';
            } else if (level === 'chapter') {
              q.topic = '';
              q.module = '';
              q.exercise = '';
            }
            await idbPut('questions', q);
          }
          // Remove matching custom hierFolders entries (and any nested ones under it)
          state.hierFolders = state.hierFolders.filter((f) => {
            if ((f.subject || '') !== subj) return true;
            if (level === 'chapter') return (f.topic || '') !== chap;
            if (level === 'module') return !((f.topic || '') === chap && (f.module || '') === mod);
            if (level === 'exercise') return !((f.topic || '') === chap && (f.module || '') === mod && (f.exercise || '') === ex);
            return true;
          });
          persistHierFolders();
          if (level === 'chapter') {
            let movedTests = 0;
            (state.savedTests || []).forEach((t) => {
              if ((t.subject || '') === subj && (t.topic || '') === chap) {
                t.topic = '';
                t.category = 'subject';
                t.folderId = '';
                movedTests++;
              }
            });
            if (movedTests > 0) persistSavedTests();
            const beforeTf = (state.testFolders || []).length;
            state.testFolders = (state.testFolders || []).filter((f) => !((f.scope || '') === `subj:${subj}` && (f.chapter || '') === chap));
            if (state.testFolders.length !== beforeTf) persistTestFolders();
            if (state.testsOpenChapter === chap) state.testsOpenChapter = '';
            removeChapterFromStore(subj, chap);
            await saveCategoriesToDB();
          } else if (level === 'module' && state.categories?.tree?.[subj]?.[chap] && mod in state.categories.tree[subj][chap]) {
            delete state.categories.tree[subj][chap][mod];
            await saveCategoriesToDB();
          } else if (level === 'exercise' && Array.isArray(state.categories?.tree?.[subj]?.[chap]?.[mod])) {
            state.categories.tree[subj][chap][mod] = state.categories.tree[subj][chap][mod].filter((e) => e !== ex);
            await saveCategoriesToDB();
          }
          if (level === 'chapter' && state.bankOpenChapter === chap) { state.bankOpenChapter = ''; state.bankOpenModule = ''; state.bankOpenExercise = ''; }
          if (level === 'module' && state.bankOpenModule === mod) { state.bankOpenModule = ''; state.bankOpenExercise = ''; }
          if (level === 'exercise' && state.bankOpenExercise === ex) { state.bankOpenExercise = ''; }
          if (level === 'chapter' && state.pracOpenChapter === chap) { state.pracOpenChapter = ''; state.pracOpenModule = ''; state.pracOpenExercise = ''; }
          if (level === 'module' && state.pracOpenModule === mod) { state.pracOpenModule = ''; state.pracOpenExercise = ''; }
          if (level === 'exercise' && state.pracOpenExercise === ex) { state.pracOpenExercise = ''; }
          refreshGlobalCountsAndSelects();
          renderBank();
          renderPracticeHub();
          if (typeof renderTestsHub === 'function') renderTestsHub();
          showToast(`Deleted "${currentName}". ${matchingQs.length} question(s) moved up to "${parentName}".`);
        },
        true
      );
    }

    function resolveExplicitExerciseTagFromText(rawText = '') {
      const str = String(rawText || '').trim();
      if (!str) return '';
      if (typeof window.normalizeAiExerciseSection === 'function') {
        const aiNorm = window.normalizeAiExerciseSection(str);
        if (aiNorm && !/^SECTION-/i.test(aiNorm)) return aiNorm;
      }
      if (typeof normalizeSectionName === 'function' && typeof shortSectionLabel === 'function') {
        const ns = normalizeSectionName(str);
        if (ns && /^EXERCISE-/i.test(ns)) return shortSectionLabel(ns);
      }
      const m = str.match(/\b(?:EXERCISE\s*(?:#|:|-|\()?\s*(O-[1-6]|S-[1-6]|JM|JA|JEE[\s-]*MAINS?|JEE[\s-]*ADV(?:ANCED)?)|SELECTED\s+PROBLEMS\s+FROM\s+JEE[\s-]*(MAINS?|ADV(?:ANCED)?)|^(O-[1-6]|S-[1-6]|JM|JA)$)\b/i);
      if (m) {
        const raw = (m[1] || m[2] || m[3] || '').toUpperCase().replace(/\s+/g, '');
        if (/MAIN/.test(raw) || raw === 'JM') return 'JM';
        if (/ADV/.test(raw) || raw === 'JA') return 'JA';
        return raw;
      }
      return '';
    }

    window.autoCategorizeExerciseSubfolders = async function autoCategorizeExerciseSubfolders(targetQs, opts = {}) {
      const list = Array.isArray(targetQs) ? targetQs.filter(Boolean) : [];
      if (list.length === 0) {
        showToast('No questions found in this folder to categorize.', 'info');
        return { updated: 0, total: 0 };
      }

      const updates = new Map(); // q.id -> { q, exercise, section }
      const unresolved = [];

      // Tier 1: Zero-cost offline metadata check (q.section, q.sectionLabel, q.text, q.sourcePdf)
      for (const q of list) {
        if (q.exercise && !opts.overwriteExisting && !/^Sec\s*1$/i.test(String(q.exercise).trim())) continue;
        const candidates = [q.section, q.sectionLabel, q.text, q.sourcePdfName, q.sourcePdf].filter(Boolean);
        let foundEx = '';
        for (const c of candidates) {
          foundEx = resolveExplicitExerciseTagFromText(c);
          if (foundEx) break;
        }
        if (foundEx) {
          updates.set(q.id, { q, exercise: foundEx, section: q.section || `EXERCISE-${foundEx}` });
        } else {
          unresolved.push(q);
        }
      }

      // Tier 2: Zero-cost stored PDF text-layer header scan
      const vectorPendingByPdf = new Map(); // pdfId -> { rec, pdfDoc, itemsByPage: Map<pNum, q[]>, zeroPages: Set<pNum> }
      if (unresolved.length > 0 && window.pdfjsLib) {
        const byPdf = new Map();
        for (const q of unresolved) {
          const rec = typeof getStoredPdfRecordForQuestion === 'function' ? getStoredPdfRecordForQuestion(q, 'questions') : null;
          if (!rec) continue;
          if (!byPdf.has(rec.id)) byPdf.set(rec.id, { rec, qs: [] });
          byPdf.get(rec.id).qs.push(q);
        }
        for (const [pdfId, grp] of byPdf.entries()) {
          try {
            const fullRec = (grp.rec._isLightPdf || !grp.rec.data) ? (await idbGet('pdfs', pdfId) || grp.rec) : grp.rec;
            if (!fullRec?.data || (fullRec.mimeType && fullRec.mimeType.startsWith('image/'))) continue;
            const bytes = fullRec.data instanceof Uint8Array ? fullRec.data.slice() : new Uint8Array(fullRec.data);
            const pdfDoc = await window.pdfjsLib.getDocument({ data: bytes }).promise;
            const pageExMap = new Map();
            const zeroPages = new Set();
            let activeEx = '';
            const maxNeededP = Math.min(pdfDoc.numPages, Math.max(...grp.qs.map((q) => Number(q.pageNum || 1))));
            for (let p = 1; p <= maxNeededP; p++) {
              const pg = await pdfDoc.getPage(p);
              const vp = pg.getViewport({ scale: 1.0 });
              const tc = await pg.getTextContent();
              const nonWsChars = tc.items.map((it) => it.str || '').join('').replace(/\s+/g, '').length;
              if (nonWsChars < 20) {
                zeroPages.add(p);
                continue;
              }
              // Group text lines top-to-bottom + check header/banner/margin lines for exercise tags
              const lineBuckets = new Map();
              for (const it of tc.items) {
                const s = (it.str || '').trim();
                if (!s) continue;
                const tx = window.pdfjsLib.Util.transform(vp.transform, it.transform);
                const yKey = Math.round(tx[5] / 5) * 5;
                if (!lineBuckets.has(yKey)) lineBuckets.set(yKey, []);
                lineBuckets.get(yKey).push({ str: s, x: tx[4], y: tx[5] });
              }
              const sortedLines = Array.from(lineBuckets.entries())
                .sort((a, b) => a[0] - b[0])
                .map(([, arr]) => arr.sort((a, b) => a.x - b.x).map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim());
              for (const ln of sortedLines) {
                const tag = resolveExplicitExerciseTagFromText(ln);
                if (tag) activeEx = tag;
              }
              if (activeEx) pageExMap.set(p, activeEx);
            }
            const stillLeft = [];
            for (const q of grp.qs) {
              const pNo = Number(q.pageNum || 1);
              const exTag = pageExMap.get(pNo) || '';
              if (exTag) {
                updates.set(q.id, { q, exercise: exTag, section: q.section || `EXERCISE-${exTag}` });
              } else if (zeroPages.has(pNo)) {
                stillLeft.push(q);
              }
            }
            if (stillLeft.length > 0 && zeroPages.size > 0) {
              vectorPendingByPdf.set(pdfId, { rec: grp.rec, pdfDoc, qs: stillLeft, zeroPages });
            }
          } catch {}
        }
      }

      const commitUpdates = async () => {
        if (updates.size === 0) return 0;
        const dist = {};
        for (const { q, exercise, section } of updates.values()) {
          q.exercise = exercise;
          if (!q.section && section) q.section = section;
          dist[exercise] = (dist[exercise] || 0) + 1;
          await idbPut('questions', q);
          registerCategoryPath(q.subject, q.topic, q.module, exercise);
          if (q.topic && q.module) {
            addHierFolderEntry({ level: 'exercise', subject: q.subject || 'General', topic: q.topic, module: q.module, exercise });
          }
        }
        await saveCategoriesToDB();
        await flushQuestionsLightIndexNow();
        refreshGlobalCountsAndSelects();
        renderBank();
        renderPracticeHub();
        const summary = Object.entries(dist).map(([k, v]) => `${k} (${v})`).join(', ');
        showToast(`Categorized ${updates.size} question(s) into sub-folders: ${summary}`, 'success');
        return updates.size;
      };

      const offlineUpdated = await commitUpdates();

      // Tier 3: Optional low-token AI Header Mapper for vector-outlined PDFs
      const totalVectorLeft = Array.from(vectorPendingByPdf.values()).reduce((s, v) => s + v.qs.length, 0);
      const apiKey = (document.getElementById('ai-api-key')?.value || state.savedGeminiApiKey || '').trim();
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (totalVectorLeft > 0 && apiKey && isOnline && typeof callGeminiWithRetryAndFallback === 'function' && opts.allowAi !== false) {
        const runAiHeaderMapper = async () => {
          const model = document.getElementById('ai-model')?.value || state.savedGeminiModel || 'gemini-2.5-flash-lite';
          const hdrSchema = {
            type: 'OBJECT',
            properties: {
              pages: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    pageNum: { type: 'INTEGER' },
                    exercise: { type: 'STRING' }
                  },
                  required: ['pageNum', 'exercise']
                }
              }
            },
            required: ['pages']
          };
          let aiMatched = 0;
          for (const entry of vectorPendingByPdf.values()) {
            const pagesSorted = Array.from(new Set(entry.qs.map((q) => Number(q.pageNum || 1)))).sort((a, b) => a - b);
            const stripBatch = [];
            for (const pNo of pagesSorted) {
              try {
                const pg = await entry.pdfDoc.getPage(pNo);
                const vp = pg.getViewport({ scale: 1.0 });
                const fullC = document.createElement('canvas');
                fullC.width = vp.width;
                fullC.height = vp.height;
                await pg.render({ canvasContext: fullC.getContext('2d'), viewport: vp }).promise;
                const stripH = Math.max(40, Math.round(fullC.height * 0.14));
                const stripC = document.createElement('canvas');
                stripC.width = fullC.width;
                stripC.height = stripH;
                stripC.getContext('2d').drawImage(fullC, 0, 0, fullC.width, stripH, 0, 0, fullC.width, stripH);
                stripBatch.push({ pNo, b64: stripC.toDataURL('image/jpeg', 0.78).split(',')[1] });
              } catch {}
            }
            if (stripBatch.length === 0) continue;
            const pageExMap = new Map();
            for (let i = 0; i < stripBatch.length; i += 8) {
              const chunk = stripBatch.slice(i, i + 8);
              const parts = [{
                text: `These are top header strips of pages ${chunk.map((c) => c.pNo).join(', ')} from a JEE module. For EACH pageNum, extract ONLY the exercise/section code if printed (e.g. "O-1", "O-2", "S-1", "S-2", "JM", "JA", "Exercise-1"); return "" if none is visible.`
              }];
              for (const c of chunk) {
                parts.push({ text: `Page ${c.pNo}:` });
                parts.push({ inline_data: { mime_type: 'image/jpeg', data: c.b64 } });
              }
              try {
                const data = await callGeminiWithRetryAndFallback(apiKey, model, {
                  contents: [{ parts }],
                  generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: hdrSchema, thinkingConfig: { thinkingBudget: 0 } }
                }, null, { interactiveFast: true });
                const parsed = parseJsonObjectResilient(extractGeminiResponseText(data));
                for (const row of (parsed?.pages || [])) {
                  const tag = resolveExplicitExerciseTagFromText(row.exercise);
                  if (row.pageNum && tag) pageExMap.set(Number(row.pageNum), tag);
                }
              } catch {}
            }
            let carried = '';
            for (const pNo of pagesSorted) {
              if (pageExMap.has(pNo)) carried = pageExMap.get(pNo);
              if (carried) {
                for (const q of entry.qs.filter((x) => Number(x.pageNum || 1) === pNo)) {
                  updates.set(q.id, { q, exercise: carried, section: q.section || `EXERCISE-${carried}` });
                  aiMatched++;
                }
              }
            }
          }
          if (aiMatched > 0) await commitUpdates();
          else showToast('No explicit exercise headers found on scanned pages.', 'info');
        };

        if (opts.skipPrompt) {
          await runAiHeaderMapper();
        } else {
          openModal(
            'Vector-Outlined Pages Detected',
            `${offlineUpdated > 0 ? `Categorized ${offlineUpdated} question(s) offline. ` : ''}${totalVectorLeft} remaining question(s) come from vector-outlined PDF pages with no selectable text. Run the low-token AI Header Mapper (top strips only) to detect O-1 / O-2 / S-1 / S-2 / JM / JA?`,
            'Run Low-Token AI Mapper',
            runAiHeaderMapper,
            false
          );
        }
      } else if (offlineUpdated === 0) {
        showToast('No uncategorized exercise headers (O-1, S-1, JM, JA) detected in offline metadata or stored PDFs.', 'info');
      }

      return { updated: updates.size, total: list.length };
    };
