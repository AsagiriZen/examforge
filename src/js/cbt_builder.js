    // ==================== VIEW 4: CUSTOM TEST BUILDER ====================
    const ctbState = {
      source: 'all',           // 'all' (Practice Bank) | 'tests' (Saved Tests) | 'bookmarks'
      bmGroupId: 'ALL',        // 'ALL' or bookmark group ID
      selectedSubjects: new Set(),
      selectedChapters: new Set(), // key: "Subject|||Chapter" (or "Subject|||TestTitle" in tests source)
      chapSearch: '',
      statuses: new Set(),     // 'new' | 'mistakes' | 'solved'
      difficulties: new Set(), // 'Easy' | 'Medium' | 'Hard'
      types: new Set(),        // objective types
      pattern: 'custom',       // 'custom' | 'jeemain' | 'jeeadv'
      markingPreset: 'jeemain', // 'jeemain' | 'jeeadv' | 'noneg' | 'custom'
      qCount: 25,
      timePerQ: 2.4,
      order: 'random',         // 'random' | 'mistakes' | 'newest'
      initialized: false
    };

    function isJeeMainSingleType(q) {
      if (!q) return false;
      if (q.type === 'MCQ' || q.type === 'Paragraph (Single Correct)') return true;
      if (q.type === 'Paragraph' && !normalizeMultiCorrect(q.correctAnswer).includes(',')) return true;
      return false;
    }

    function isJeeMainEligibleQuestion(q) {
      if (!q) return false;
      return isJeeMainSingleType(q) || q.type === 'Numerical';
    }

    function getCtbBaseQuestions() {
      let pool = (state.questions || []).filter((q) => q.type !== 'Subjective');
      if (ctbState.source === 'all') {
        // Strictly Practice Bank questions — never mix Saved Test questions into Chapters!
        pool = pool.filter((q) => !q.isTestOnly);
      } else if (ctbState.source === 'tests') {
        // Dedicated Saved Tests source tab
        const savedTestQIds = new Set();
        (state.savedTests || []).forEach((t) => {
          if (t.category === 'custom') return;
          (t.questionIds || []).forEach((id) => savedTestQIds.add(id));
        });
        pool = pool.filter((q) => q.isTestOnly || savedTestQIds.has(q.id));
      } else if (ctbState.source === 'bookmarks') {
        if (ctbState.bmGroupId === 'ALL') {
          const bmIds = new Set(getAllBookmarkedQuestionIds());
          pool = pool.filter((q) => bmIds.has(q.id));
        } else {
          const grp = getBookmarkGroups().find((g) => g.id === ctbState.bmGroupId);
          const gIds = new Set(grp?.questionIds || []);
          pool = pool.filter((q) => gIds.has(q.id));
        }
      }
      // In JEE Main mode, automatically filter counts & chapters to ONLY Single Correct (MCQ + Para Single) & Numericals!
      if (ctbState.pattern === 'jeemain') {
        pool = pool.filter(isJeeMainEligibleQuestion);
      }
      return pool;
    }

    function getCtbQuestionStatus(q) {
      const att = q.stats?.attempts || 0;
      const cor = q.stats?.correct || 0;
      if (att === 0) return 'new';
      if (cor < att) return 'mistakes';
      return 'solved';
    }

    function getCtbFilteredQuestions() {
      let pool = getCtbBaseQuestions();
      if (ctbState.selectedSubjects.size === 0) return [];
      pool = pool.filter((q) => ctbState.selectedSubjects.has(q.subject || 'General'));

      // Chapter filter: if user selected specific chapters for a subject, filter to them
      const selectedBySubj = new Map();
      ctbState.selectedChapters.forEach((k) => {
        const [s, c] = k.split('|||');
        if (!selectedBySubj.has(s)) selectedBySubj.set(s, new Set());
        selectedBySubj.get(s).add(c);
      });
      pool = pool.filter((q) => {
        const s = q.subject || 'General';
        const cSet = selectedBySubj.get(s);
        if (!cSet || cSet.size === 0) return false;
        return cSet.has(q.topic || 'General');
      });

      if (ctbState.statuses.size > 0) {
        pool = pool.filter((q) => ctbState.statuses.has(getCtbQuestionStatus(q)));
      }
      if (ctbState.difficulties.size > 0) {
        pool = pool.filter((q) => ctbState.difficulties.has(q.difficulty || 'Medium'));
      }
      if (ctbState.pattern === 'custom' && ctbState.types.size > 0) {
        pool = pool.filter((q) => {
          if (ctbState.types.has(q.type)) return true;
          if (q.type === 'Paragraph') {
            const multi = normalizeMultiCorrect(q.correctAnswer).includes(',');
            return ctbState.types.has(multi ? 'Paragraph (Multiple Correct)' : 'Paragraph (Single Correct)');
          }
          return false;
        });
      }
      return pool;
    }

    function sortCtbPool(list) {
      const arr = [...list];
      if (ctbState.order === 'newest') {
        arr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } else if (ctbState.order === 'mistakes') {
        arr.sort((a, b) => {
          const sa = getCtbQuestionStatus(a) === 'mistakes' ? 0 : getCtbQuestionStatus(a) === 'new' ? 1 : 2;
          const sb = getCtbQuestionStatus(b) === 'mistakes' ? 0 : getCtbQuestionStatus(b) === 'new' ? 1 : 2;
          return sa - sb || (Math.random() - 0.5);
        });
      } else {
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
      }
      return arr;
    }

    function buildCtbSelectionPlan() {
      const matched = getCtbFilteredQuestions();
      const isPatterned = ctbState.pattern === 'jeemain' || ctbState.pattern === 'jeeadv';
      if (ctbState.pattern === 'jeemain') {
        const subjs = Array.from(ctbState.selectedSubjects);
        const selected = [];
        const sectionOverrides = {};
        const breakdown = [];
        subjs.forEach((subj, sIdx) => {
          const partNum = sIdx + 1;
          const subjUpper = subj.toUpperCase();
          const subjPool = matched.filter((q) => (q.subject || 'General') === subj);
          const singles = sortCtbPool(subjPool.filter(isJeeMainSingleType)).slice(0, 20);
          const nums = sortCtbPool(subjPool.filter((q) => q.type === 'Numerical')).slice(0, 5);
          const sec1Label = `PART-${partNum} : ${subjUpper}(SECTION-I)`;
          const sec2Label = `PART-${partNum} : ${subjUpper}(SECTION-II)`;
          singles.forEach((q) => {
            selected.push({ ...q, sectionLabel: sec1Label });
            sectionOverrides[q.id] = sec1Label;
          });
          nums.forEach((q) => {
            selected.push({ ...q, sectionLabel: sec2Label });
            sectionOverrides[q.id] = sec2Label;
          });
          breakdown.push({ subj, singles: singles.length, nums: nums.length });
        });
        return { matchedCount: matched.length, selected, sectionOverrides, breakdown, preserveOrder: true };
      }
      if (ctbState.pattern === 'jeeadv') {
        const subjs = Array.from(ctbState.selectedSubjects);
        const selected = [];
        const sectionOverrides = {};
        const breakdown = [];
        subjs.forEach((subj, sIdx) => {
          const partNum = sIdx + 1;
          const subjUpper = subj.toUpperCase();
          const subjPool = matched.filter((q) => (q.subject || 'General') === subj && q.type !== 'Subjective');
          const singles = sortCtbPool(subjPool.filter(isJeeMainSingleType)).slice(0, 6);
          const multis = sortCtbPool(subjPool.filter(isMultipleCorrectQuestion)).slice(0, 6);
          const pickedIds = new Set([...singles, ...multis].map((q) => q.id));
          const nums = sortCtbPool(subjPool.filter((q) => !pickedIds.has(q.id) && (q.type === 'Numerical' || q.type === 'Matrix Match'))).slice(0, 6);
          const sec1Label = `PART-${partNum} : ${subjUpper} (SEC-I SINGLE)`;
          const sec2Label = `PART-${partNum} : ${subjUpper} (SEC-II MULTI)`;
          const sec3Label = `PART-${partNum} : ${subjUpper} (SEC-III NUM/MATRIX)`;
          singles.forEach((q) => { selected.push({ ...q, sectionLabel: sec1Label }); sectionOverrides[q.id] = sec1Label; });
          multis.forEach((q) => { selected.push({ ...q, sectionLabel: sec2Label }); sectionOverrides[q.id] = sec2Label; });
          nums.forEach((q) => { selected.push({ ...q, sectionLabel: sec3Label }); sectionOverrides[q.id] = sec3Label; });
          breakdown.push({ subj, singles: singles.length, multis: multis.length, nums: nums.length });
        });
        return { matchedCount: matched.length, selected, sectionOverrides, breakdown, preserveOrder: true };
      }
      if (isPatterned) return { matchedCount: 0, selected: [], sectionOverrides: null, breakdown: [], preserveOrder: true };
      const req = Math.max(1, Math.min(ctbState.qCount, matched.length));
      const selected = orderQuestionsByCbtSections(sortCtbPool(matched).slice(0, req));
      return { matchedCount: matched.length, selected, sectionOverrides: null, breakdown: [], preserveOrder: false };
    }

    function renderCustomTestBuilder() {
      const basePool = getCtbBaseQuestions();
      const subjCounts = new Map();
      const chapMap = new Map(); // subj -> Map(chap -> count)
      basePool.forEach((q) => {
        const s = q.subject || 'General';
        const c = q.topic || 'General';
        subjCounts.set(s, (subjCounts.get(s) || 0) + 1);
        if (!chapMap.has(s)) chapMap.set(s, new Map());
        chapMap.get(s).set(c, (chapMap.get(s).get(c) || 0) + 1);
      });
      const allSubjects = Array.from(subjCounts.keys()).sort((a, b) => {
        const pref = ['Physics', 'Chemistry', 'Mathematics'];
        const ia = pref.indexOf(a), ib = pref.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      });

      if (!ctbState.initialized && allSubjects.length > 0) {
        ctbState.initialized = true;
        allSubjects.forEach((s) => {
          ctbState.selectedSubjects.add(s);
          (chapMap.get(s) || new Map()).forEach((_, c) => ctbState.selectedChapters.add(`${s}|||${c}`));
        });
      }

      // Saved Custom Tests count badge
      const savedCustomCnt = (state.savedTests || []).filter((t) => t.category === 'custom').length;
      const cntBadge = document.getElementById('ctb-saved-custom-count');
      if (cntBadge) cntBadge.textContent = String(savedCustomCnt);

      // Source buttons & Bookmark groups
      const srcAll = document.getElementById('ctb-src-all');
      const srcTests = document.getElementById('ctb-src-tests');
      const srcBm = document.getElementById('ctb-src-bm');
      const activeSrcCls = 'px-3 py-2 rounded-xl text-xs font-bold border transition bg-blue-50 border-blue-400 text-blue-700';
      const idleSrcCls = 'px-3 py-2 rounded-xl text-xs font-semibold border transition bg-white border-slate-200 text-slate-600 hover:bg-slate-50';
      if (srcAll) srcAll.className = ctbState.source === 'all' ? activeSrcCls : idleSrcCls;
      if (srcTests) srcTests.className = ctbState.source === 'tests' ? activeSrcCls : idleSrcCls;
      if (srcBm) srcBm.className = ctbState.source === 'bookmarks' ? activeSrcCls : idleSrcCls;

      // Update Step 3 label dynamically (Chapters vs Saved Tests)
      const chapHeading = document.getElementById('ctb-chap-heading');
      const chapSub = document.getElementById('ctb-chap-sub');
      const chapSearchEl = document.getElementById('ctb-chap-search');
      if (ctbState.source === 'tests') {
        if (chapHeading) chapHeading.textContent = 'Saved Tests';
        if (chapSub) chapSub.textContent = ctbState.pattern === 'jeemain'
          ? 'Choose saved tests to pull Single Correct & Numerical questions from.'
          : 'Choose specific saved tests, or leave all selected per subject.';
        if (chapSearchEl) chapSearchEl.placeholder = 'Search saved tests...';
      } else {
        if (chapHeading) chapHeading.textContent = 'Chapters';
        if (chapSub) chapSub.textContent = ctbState.pattern === 'jeemain'
          ? 'Counts show only JEE Main eligible questions (Single Correct + Numerical).'
          : 'Choose specific chapters, or leave all selected per subject.';
        if (chapSearchEl) chapSearchEl.placeholder = 'Search chapters...';
      }
      const bmWrap = document.getElementById('ctb-bm-groups-wrap');
      if (bmWrap) {
        if (ctbState.source === 'bookmarks') {
          bmWrap.classList.remove('hidden');
          const groups = getBookmarkGroups();
          const allBmCnt = getAllBookmarkedQuestionIds().length;
          bmWrap.innerHTML = [
            `<button type="button" data-ctb-bmgrp="ALL" class="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${ctbState.bmGroupId === 'ALL' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'}">All Bookmarks (${allBmCnt})</button>`,
            ...groups.map((g) => `<button type="button" data-ctb-bmgrp="${escapeHtml(g.id)}" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${ctbState.bmGroupId === g.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'}">${escapeHtml(g.name)} (${(g.questionIds || []).length})</button>`)
          ].join('');
          bmWrap.querySelectorAll('[data-ctb-bmgrp]').forEach((b) => {
            b.addEventListener('click', () => {
              ctbState.bmGroupId = b.dataset.ctbBmgrp;
              ctbState.initialized = false;
              ctbState.selectedSubjects.clear();
              ctbState.selectedChapters.clear();
              renderCustomTestBuilder();
            });
          });
        } else {
          bmWrap.classList.add('hidden');
        }
      }

      // Subject Chips
      const subjWrap = document.getElementById('ctb-subjects-wrap');
      if (subjWrap) {
        if (allSubjects.length === 0) {
          subjWrap.innerHTML = `<p class="text-xs text-slate-400">No objective questions available in this source yet.</p>`;
        } else {
          subjWrap.innerHTML = allSubjects.map((s) => {
            const active = ctbState.selectedSubjects.has(s);
            const cnt = subjCounts.get(s) || 0;
            return `<button type="button" data-ctb-subj="${escapeHtml(s)}" class="px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-2 transition ${active ? 'bg-blue-50 border-blue-500 text-blue-700 shadow-2xs' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
              <span>${escapeHtml(s)}</span>
              <span class="px-1.5 py-0.5 rounded-md text-[10px] ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}">${cnt}</span>
            </button>`;
          }).join('');
          subjWrap.querySelectorAll('[data-ctb-subj]').forEach((b) => {
            b.addEventListener('click', () => {
              const s = b.dataset.ctbSubj;
              if (ctbState.selectedSubjects.has(s)) {
                ctbState.selectedSubjects.delete(s);
              } else {
                ctbState.selectedSubjects.add(s);
                const chaps = chapMap.get(s) || new Map();
                const hasAny = Array.from(chaps.keys()).some((c) => ctbState.selectedChapters.has(`${s}|||${c}`));
                if (!hasAny) chaps.forEach((_, c) => ctbState.selectedChapters.add(`${s}|||${c}`));
              }
              renderCustomTestBuilder();
            });
          });
        }
      }

      const toggleAllSubjBtn = document.getElementById('ctb-subj-toggle-all');
      if (toggleAllSubjBtn) {
        const allSel = allSubjects.length > 0 && allSubjects.every((s) => ctbState.selectedSubjects.has(s));
        toggleAllSubjBtn.textContent = allSel ? 'Clear All' : 'Select All';
        toggleAllSubjBtn.onclick = () => {
          if (allSel) {
            ctbState.selectedSubjects.clear();
          } else {
            allSubjects.forEach((s) => {
              ctbState.selectedSubjects.add(s);
              (chapMap.get(s) || new Map()).forEach((_, c) => ctbState.selectedChapters.add(`${s}|||${c}`));
            });
          }
          renderCustomTestBuilder();
        };
      }

      // Chapters Grid grouped by Selected Subjects
      const chapsWrap = document.getElementById('ctb-chapters-wrap');
      if (chapsWrap) {
        const qSrch = (ctbState.chapSearch || '').trim().toLowerCase();
        const activeSubjs = allSubjects.filter((s) => ctbState.selectedSubjects.has(s));
        if (activeSubjs.length === 0) {
          chapsWrap.innerHTML = `<p class="text-xs text-slate-400 py-2">Select one or more subjects above to choose chapters.</p>`;
        } else {
          chapsWrap.innerHTML = activeSubjs.map((s) => {
            const cMap = chapMap.get(s) || new Map();
            const allChaps = Array.from(cMap.keys()).sort((a, b) => a.localeCompare(b));
            const visibleChaps = qSrch ? allChaps.filter((c) => c.toLowerCase().includes(qSrch)) : allChaps;
            const selCount = allChaps.filter((c) => ctbState.selectedChapters.has(`${s}|||${c}`)).length;
            return `
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-extrabold text-slate-800">${escapeHtml(s)}</span>
                    <span class="text-[11px] text-slate-500">${selCount} of ${allChaps.length} ${ctbState.source === 'tests' ? 'tests' : 'chapters'}</span>
                  </div>
                  <div class="flex items-center gap-2 text-[11px]">
                    <button type="button" data-ctb-chap-all="${escapeHtml(s)}" class="font-bold text-blue-600 hover:text-blue-800">Select All</button>
                    <span class="text-slate-300">|</span>
                    <button type="button" data-ctb-chap-none="${escapeHtml(s)}" class="font-semibold text-slate-500 hover:text-slate-800">Clear</button>
                  </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  ${visibleChaps.map((c) => {
                    const key = `${s}|||${c}`;
                    const checked = ctbState.selectedChapters.has(key);
                    const cnt = cMap.get(c) || 0;
                    return `
                      <button type="button" data-ctb-chap="${escapeHtml(key)}" class="text-left px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition ${checked ? 'border-blue-400 bg-blue-50/50 text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}">
                        <div class="flex items-center gap-2 min-w-0">
                          <span class="w-4 h-4 rounded border flex items-center justify-center shrink-0 text-[10px] font-bold ${checked ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white text-transparent'}">✓</span>
                          <span class="text-xs font-semibold truncate">${escapeHtml(c)}</span>
                        </div>
                        <span class="text-[11px] font-mono font-semibold text-slate-500 shrink-0">${cnt}</span>
                      </button>`;
                  }).join('')}
                </div>
              </div>`;
          }).join('');

          chapsWrap.querySelectorAll('[data-ctb-chap]').forEach((b) => {
            b.addEventListener('click', () => {
              const k = b.dataset.ctbChap;
              if (ctbState.selectedChapters.has(k)) ctbState.selectedChapters.delete(k);
              else ctbState.selectedChapters.add(k);
              renderCustomTestBuilder();
            });
          });
          chapsWrap.querySelectorAll('[data-ctb-chap-all]').forEach((b) => {
            b.addEventListener('click', () => {
              const s = b.dataset.ctbChapAll;
              (chapMap.get(s) || new Map()).forEach((_, c) => ctbState.selectedChapters.add(`${s}|||${c}`));
              renderCustomTestBuilder();
            });
          });
          chapsWrap.querySelectorAll('[data-ctb-chap-none]').forEach((b) => {
            b.addEventListener('click', () => {
              const s = b.dataset.ctbChapNone;
              (chapMap.get(s) || new Map()).forEach((_, c) => ctbState.selectedChapters.delete(`${s}|||${c}`));
              renderCustomTestBuilder();
            });
          });
        }
      }

      // Focus Filter Pills
      const statusEl = document.getElementById('ctb-status-pills');
      if (statusEl) {
        const items = [['new', 'New (Unattempted)'], ['mistakes', 'Mistakes'], ['solved', 'Solved']];
        statusEl.innerHTML = items.map(([val, lbl]) => {
          const act = ctbState.statuses.has(val);
          return `<button type="button" data-ctb-st="${val}" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${act ? 'bg-blue-50 border-blue-400 text-blue-700 font-bold' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">${lbl}</button>`;
        }).join('');
        statusEl.querySelectorAll('[data-ctb-st]').forEach((b) => b.addEventListener('click', () => {
          const v = b.dataset.ctbSt;
          if (ctbState.statuses.has(v)) ctbState.statuses.delete(v); else ctbState.statuses.add(v);
          renderCustomTestBuilder();
        }));
      }
      const diffEl = document.getElementById('ctb-diff-pills');
      if (diffEl) {
        diffEl.innerHTML = ['Easy', 'Medium', 'Hard'].map((d) => {
          const act = ctbState.difficulties.has(d);
          return `<button type="button" data-ctb-df="${d}" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${act ? 'bg-blue-50 border-blue-400 text-blue-700 font-bold' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">${d}</button>`;
        }).join('');
        diffEl.querySelectorAll('[data-ctb-df]').forEach((b) => b.addEventListener('click', () => {
          const v = b.dataset.ctbDf;
          if (ctbState.difficulties.has(v)) ctbState.difficulties.delete(v); else ctbState.difficulties.add(v);
          renderCustomTestBuilder();
        }));
      }
      const typeRow = document.getElementById('ctb-type-filter-row');
      const typeEl = document.getElementById('ctb-type-pills');
      if (typeRow) typeRow.classList.toggle('hidden', ctbState.pattern === 'jeemain');
      if (typeEl) {
        const tList = ['MCQ', 'Multiple Correct', 'Paragraph (Single Correct)', 'Paragraph (Multiple Correct)', 'Numerical', 'Matrix Match'];
        typeEl.innerHTML = tList.map((t) => {
          const act = ctbState.types.has(t);
          return `<button type="button" data-ctb-tp="${escapeHtml(t)}" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${act ? 'bg-blue-50 border-blue-400 text-blue-700 font-bold' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">${escapeHtml(t)}</button>`;
        }).join('');
        typeEl.querySelectorAll('[data-ctb-tp]').forEach((b) => b.addEventListener('click', () => {
          const v = b.dataset.ctbTp;
          if (ctbState.types.has(v)) ctbState.types.delete(v); else ctbState.types.add(v);
          renderCustomTestBuilder();
        }));
      }

      // Pattern Toggle UI
      const isLockPattern = ctbState.pattern === 'jeemain' || ctbState.pattern === 'jeeadv';
      const patCustomBtn = document.getElementById('ctb-pat-custom');
      const patJeeBtn = document.getElementById('ctb-pat-jeemain');
      const patAdvBtn = document.getElementById('ctb-pat-jeeadv');
      if (patCustomBtn && patJeeBtn) {
        patCustomBtn.className = ctbState.pattern === 'custom'
          ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-blue-700 shadow-2xs transition'
          : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
        patJeeBtn.className = ctbState.pattern === 'jeemain'
          ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white shadow-2xs transition'
          : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
        if (patAdvBtn) {
          patAdvBtn.className = ctbState.pattern === 'jeeadv'
            ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-violet-600 text-white shadow-2xs transition'
            : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
        }
      }
      document.getElementById('ctb-jeemain-info')?.classList.toggle('hidden', ctbState.pattern !== 'jeemain');
      document.getElementById('ctb-jeeadv-info')?.classList.toggle('hidden', ctbState.pattern !== 'jeeadv');
      document.getElementById('ctb-custom-qcount-wrap')?.classList.toggle('hidden', isLockPattern);
      document.getElementById('ctb-custom-time-wrap')?.classList.toggle('hidden', isLockPattern);
      document.getElementById('ctb-jeemain-time-wrap')?.classList.toggle('hidden', !isLockPattern);

      // Compute Live Selection Plan & Sync Sliders
      const matched = getCtbFilteredQuestions();
      const maxAvail = matched.length;
      if (ctbState.pattern === 'custom') {
        if (maxAvail > 0 && ctbState.qCount > maxAvail) ctbState.qCount = maxAvail;
        if (ctbState.qCount < 1) ctbState.qCount = 1;
        const slider = document.getElementById('ctb-qcount-slider');
        const inp = document.getElementById('ctb-qcount-input');
        const maxLbl = document.getElementById('ctb-qcount-max-lbl');
        if (slider) {
          slider.max = String(Math.max(1, maxAvail));
          slider.value = String(Math.min(ctbState.qCount, Math.max(1, maxAvail)));
          slider.disabled = maxAvail === 0;
        }
        if (inp) {
          inp.max = String(Math.max(1, maxAvail));
          inp.value = String(maxAvail === 0 ? 0 : ctbState.qCount);
          inp.disabled = maxAvail === 0;
        }
        if (maxLbl) maxLbl.textContent = `/ ${maxAvail} available`;
      }

      const plan = buildCtbSelectionPlan();
      const plannedCount = plan.selected.length;
      const selectedSubjCount = allSubjects.filter((s) => ctbState.selectedSubjects.has(s)).length;
      const totalDurMin = isLockPattern
        ? Math.max(60, selectedSubjCount * 60)
        : Math.max(1, Math.round(plannedCount * ctbState.timePerQ));

      if (ctbState.pattern === 'jeemain') {
        const bdEl = document.getElementById('ctb-jeemain-breakdown');
        if (bdEl) {
          bdEl.innerHTML = plan.breakdown.map((b) => {
            const full = b.singles === 20 && b.nums === 5;
            return `<span class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${full ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-indigo-200 text-indigo-900'}">${escapeHtml(b.subj)}: <strong>${b.singles}/20</strong> Sec-1 + <strong>${b.nums}/5</strong> Sec-2</span>`;
          }).join('');
        }
      } else if (ctbState.pattern === 'jeeadv') {
        const advEl = document.getElementById('ctb-jeeadv-breakdown');
        if (advEl) {
          advEl.innerHTML = plan.breakdown.map((b) => {
            const full = b.singles === 6 && b.multis === 6 && b.nums === 6;
            return `<span class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${full ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-violet-200 text-violet-900'}">${escapeHtml(b.subj)}: <strong>${b.singles}/6</strong> Single + <strong>${b.multis}/6</strong> Multi + <strong>${b.nums}/6</strong> Num</span>`;
          }).join('');
        }
      }
      if (isLockPattern) {
        const jmDurBadge = document.getElementById('ctb-jeemain-dur-badge');
        if (jmDurBadge) {
          jmDurBadge.textContent = `${selectedSubjCount * 60} min (${selectedSubjCount} subject${selectedSubjCount === 1 ? '' : 's'})`;
        }
      }

      const tpqVal = document.getElementById('ctb-timeperq-val');
      const durBadge = document.getElementById('ctb-total-dur-badge');
      if (tpqVal) tpqVal.textContent = `${ctbState.timePerQ} min/Q`;
      if (durBadge) durBadge.textContent = `Total: ${plannedCount > 0 ? totalDurMin : 0} min`;

      const matchSum = document.getElementById('ctb-match-summary');
      const planSum = document.getElementById('ctb-plan-summary');
      const startBtn = document.getElementById('ctb-create-start-btn');
      const saveOnlyBtn = document.getElementById('ctb-save-only-btn');
      if (matchSum) matchSum.textContent = `${matched.length} question${matched.length === 1 ? '' : 's'} match`;
      if (planSum) {
        const patLabel = ctbState.pattern === 'jeemain'
          ? `JEE Main Pattern • ${plannedCount} Qs • ${totalDurMin} min (60 min/subject)`
          : ctbState.pattern === 'jeeadv'
            ? `JEE Advanced Pattern • ${plannedCount} Qs • ${totalDurMin} min (60 min/subject)`
            : `Custom Pattern • ${plannedCount} Qs • ${totalDurMin} min (${ctbState.timePerQ} min/Q)`;
        planSum.textContent = plannedCount > 0 ? patLabel : 'Select subjects & chapters with available questions to continue';
      }
      if (startBtn) startBtn.disabled = plannedCount === 0;
      if (saveOnlyBtn) saveOnlyBtn.disabled = plannedCount === 0;
      if (window.lucide) lucide.createIcons();
    }

    function createAndSaveCustomTest(startImmediately = true) {
      const plan = buildCtbSelectionPlan();
      if (plan.selected.length === 0) {
        showToast('No matching objective questions found. Adjust your filters.', 'error');
        return;
      }
      const subjs = Array.from(ctbState.selectedSubjects);
      const customName = (document.getElementById('ctb-title')?.value || '').trim();
      const autoName = ctbState.pattern === 'jeemain'
        ? `JEE Main Custom (${subjs.join(', ')})`
        : ctbState.pattern === 'jeeadv'
          ? `JEE Adv Mock (${subjs.join(', ')})`
          : `Custom Test — ${subjs.slice(0, 2).join(' + ')}${subjs.length > 2 ? ' +' : ''} (${plan.selected.length} Qs)`;
      const title = customName || autoName;
      const isLockPattern = ctbState.pattern === 'jeemain' || ctbState.pattern === 'jeeadv';
      const durationMin = isLockPattern
        ? Math.max(60, subjs.length * 60)
        : Math.max(1, Math.round(plan.selected.length * ctbState.timePerQ));
      const pos = parseFloat(document.getElementById('ctb-pos-marks')?.value) || 4;
      const negRaw = parseFloat(document.getElementById('ctb-neg-marks')?.value);
      const neg = Number.isFinite(negRaw) ? Math.max(0, negRaw) : 1;

      const savedTestObj = {
        id: 'st_custom_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        title,
        folderId: '',
        category: 'custom',
        pattern: ctbState.pattern,
        markingPreset: ctbState.markingPreset || 'custom',
        subject: subjs.length === 1 ? subjs[0] : 'All Subjects (PCM)',
        topic: '',
        module: ctbState.pattern === 'jeemain' ? 'JEE Main Pattern' : ctbState.pattern === 'jeeadv' ? 'JEE Advanced Pattern' : 'Custom Builder',
        exercise: '',
        durationMin,
        marksPos: pos,
        marksNeg: neg,
        maxMarks: Math.round(plan.selected.length * pos),
        sectionOverrides: plan.sectionOverrides || null,
        preserveOrder: Boolean(plan.preserveOrder),
        syllabus: isLockPattern
          ? `Subjects: ${subjs.join(', ')} • ${plan.selected.length} Qs • ${durationMin} min (60 min/subject)`
          : `Subjects: ${subjs.join(', ')} • ${plan.selected.length} Qs • ${ctbState.timePerQ} min/Q`,
        questionIds: plan.selected.map((q) => q.id),
        createdAt: Date.now()
      };

      state.savedTests.unshift(savedTestObj);
      persistSavedTests();
      renderCustomTestBuilder();

      if (!startImmediately) {
        showToast(`Saved "${title}" to Tests › Custom Tests!`);
        return;
      }
      showToast(`Saved "${title}" to Custom Tests!`);
      launchSavedTest(savedTestObj, 'cbt');
    }

    function applyCtbMarkingPreset(preset) {
      ctbState.markingPreset = preset || 'custom';
      const posEl = document.getElementById('ctb-pos-marks');
      const negEl = document.getElementById('ctb-neg-marks');
      if (preset === 'jeemain') {
        if (posEl) posEl.value = '4';
        if (negEl) negEl.value = '1';
      } else if (preset === 'jeeadv') {
        if (posEl) posEl.value = '3';
        if (negEl) negEl.value = '1';
      } else if (preset === 'noneg') {
        if (posEl) posEl.value = '4';
        if (negEl) negEl.value = '0';
      }
      document.querySelectorAll('[data-ctb-mark-preset]').forEach((btn) => {
        const act = btn.dataset.ctbMarkPreset === ctbState.markingPreset;
        btn.className = act
          ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-blue-50 border-blue-400 text-blue-700 transition'
          : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold border bg-white border-slate-200 text-slate-600 hover:bg-slate-50 transition';
      });
    }

    function activateFullPcmMockPreset(pattern) {
      ctbState.pattern = pattern === 'jeeadv' ? 'jeeadv' : 'jeemain';
      ctbState.source = 'all';
      ctbState.statuses.clear();
      ctbState.difficulties.clear();
      ctbState.types.clear();
      ctbState.selectedSubjects.clear();
      ctbState.selectedChapters.clear();
      const basePool = getCtbBaseQuestions();
      const pcmSet = new Set(['Physics', 'Chemistry', 'Mathematics']);
      const availableSubjs = new Set(basePool.map((q) => q.subject || 'General'));
      const targetSubjs = ['Physics', 'Chemistry', 'Mathematics'].filter((s) => availableSubjs.has(s));
      const finalSubjs = targetSubjs.length > 0 ? targetSubjs : Array.from(availableSubjs).filter((s) => !pcmSet.size || s);
      finalSubjs.forEach((s) => ctbState.selectedSubjects.add(s));
      basePool.forEach((q) => {
        const s = q.subject || 'General';
        if (ctbState.selectedSubjects.has(s)) ctbState.selectedChapters.add(`${s}|||${q.topic || 'General'}`);
      });
      ctbState.initialized = true;
      applyCtbMarkingPreset(ctbState.pattern === 'jeeadv' ? 'jeeadv' : 'jeemain');
      renderCustomTestBuilder();
      showToast(ctbState.pattern === 'jeeadv' ? 'Loaded 1-Click JEE Advanced PCM Mock!' : 'Loaded 1-Click JEE Main PCM Mock!', 'info');
    }

    function initCustomTestBuilder() {
      document.getElementById('ctb-go-saved-custom-btn')?.addEventListener('click', () => {
        state.testsHubNav = 'cat:custom';
        state.testsOpenFolderId = '';
        switchTab('tests');
      });
      document.getElementById('ctb-src-all')?.addEventListener('click', () => {
        ctbState.source = 'all';
        ctbState.initialized = false;
        ctbState.selectedSubjects.clear();
        ctbState.selectedChapters.clear();
        renderCustomTestBuilder();
      });
      document.getElementById('ctb-src-tests')?.addEventListener('click', () => {
        ctbState.source = 'tests';
        ctbState.initialized = false;
        ctbState.selectedSubjects.clear();
        ctbState.selectedChapters.clear();
        renderCustomTestBuilder();
      });
      document.getElementById('ctb-src-bm')?.addEventListener('click', () => {
        ctbState.source = 'bookmarks';
        ctbState.bmGroupId = 'ALL';
        ctbState.initialized = false;
        ctbState.selectedSubjects.clear();
        ctbState.selectedChapters.clear();
        renderCustomTestBuilder();
      });
      document.getElementById('ctb-chap-search')?.addEventListener('input', (e) => {
        ctbState.chapSearch = e.target.value || '';
        renderCustomTestBuilder();
      });
      document.getElementById('ctb-pat-custom')?.addEventListener('click', () => {
        ctbState.pattern = 'custom';
        renderCustomTestBuilder();
      });
      document.getElementById('ctb-pat-jeemain')?.addEventListener('click', () => {
        ctbState.pattern = 'jeemain';
        applyCtbMarkingPreset('jeemain');
        renderCustomTestBuilder();
      });
      document.getElementById('ctb-pat-jeeadv')?.addEventListener('click', () => {
        ctbState.pattern = 'jeeadv';
        applyCtbMarkingPreset('jeeadv');
        renderCustomTestBuilder();
      });
      document.getElementById('ctb-preset-jeemain-full')?.addEventListener('click', () => activateFullPcmMockPreset('jeemain'));
      document.getElementById('ctb-preset-jeeadv-full')?.addEventListener('click', () => activateFullPcmMockPreset('jeeadv'));
      document.querySelectorAll('[data-ctb-mark-preset]').forEach((btn) => {
        btn.addEventListener('click', () => applyCtbMarkingPreset(btn.dataset.ctbMarkPreset));
      });
      document.getElementById('ctb-pos-marks')?.addEventListener('input', () => applyCtbMarkingPreset('custom'));
      document.getElementById('ctb-neg-marks')?.addEventListener('input', () => applyCtbMarkingPreset('custom'));
      document.getElementById('ctb-qcount-slider')?.addEventListener('input', (e) => {
        ctbState.qCount = Math.max(1, parseInt(e.target.value, 10) || 1);
        renderCustomTestBuilder();
      });
      document.getElementById('ctb-qcount-input')?.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (!Number.isNaN(v) && v >= 1) {
          ctbState.qCount = v;
          renderCustomTestBuilder();
        }
      });
      document.getElementById('ctb-timeperq-slider')?.addEventListener('input', (e) => {
        ctbState.timePerQ = parseFloat(e.target.value) || 2.4;
        renderCustomTestBuilder();
      });
      document.querySelectorAll('[data-ctb-order]').forEach((b) => {
        b.addEventListener('click', () => {
          ctbState.order = b.dataset.ctbOrder;
          document.querySelectorAll('[data-ctb-order]').forEach((x) => {
            const act = x.dataset.ctbOrder === ctbState.order;
            x.className = act
              ? 'px-3 py-1.5 rounded-lg text-xs font-bold border bg-blue-50 border-blue-400 text-blue-700 transition'
              : 'px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white border-slate-200 text-slate-600 hover:bg-slate-50 transition';
          });
        });
      });
      document.getElementById('ctb-save-only-btn')?.addEventListener('click', () => createAndSaveCustomTest(false));
      document.getElementById('ctb-create-start-btn')?.addEventListener('click', () => createAndSaveCustomTest(true));
      renderCustomTestBuilder();
    }

    function updateCbtAvailableHint() {
      renderCustomTestBuilder();
    }

    function renderCbtHistory() {
      const el = document.getElementById('cbt-history-list');
      if (state.tests.length === 0) {
        el.innerHTML = `<div class="text-center py-8 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200"><p class="text-xs font-semibold text-slate-600 mb-1">No mock tests taken yet</p><p class="text-[11px] text-slate-400">Configure and start your first CBT exam on the left to track scores and accuracy.</p></div>`;
        return;
      }
      el.innerHTML = state.tests.map((t) => `
        <div class="p-3 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50/50 flex items-center justify-between gap-3 transition">
          <div class="min-w-0">
            <p class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHtml(t.title)}</p>
            <p class="text-[11px] text-slate-500 mt-0.5">${new Date(t.date).toLocaleDateString()} • Score: <strong class="text-blue-600">${t.score}/${t.maxScore}</strong> • Acc: <strong class="text-emerald-600">${t.accuracy}%</strong></p>
          </div>
          <button data-view-test="${escapeHtml(t.id)}" class="shrink-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-blue-50 hover:text-blue-700 text-xs font-semibold text-slate-700">Scorecard</button>
        </div>
      `).join('');
      el.querySelectorAll('[data-view-test]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = state.tests.find((t) => t.id === btn.dataset.viewTest);
          if (found) showCbtResult(found);
        });
      });
    }


    function enterTestFullscreen() {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      } catch {}
    }

    function exitTestFullscreen() {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      } catch {}
    }

    function getCbtQuestionSectionKey(q) {
      const subj = (q.subject || '').trim();
      const baseSec = (q.sectionLabel || (q.section ? (shortSectionLabel(q.section) || q.section) : '')).trim();
      if (baseSec) {
        if (subj && !baseSec.toLowerCase().includes(subj.toLowerCase())) {
          return `${subj} — ${baseSec}`;
        }
        return baseSec;
      }
      const typeShort = q.type === 'Numerical' ? 'Numerical'
        : q.type === 'Multiple Correct' ? 'Multi-Correct'
        : q.type === 'Matrix Match' ? 'Matrix'
        : q.type === 'Paragraph (Multiple Correct)' ? 'Para (Multi)'
        : isParagraphType(q.type) ? 'Para (Single)'
        : 'MCQ';
      return `${q.subject || 'General'} - ${typeShort}`;
    }

    function getDefaultMarkingForQuestionType(q) {
      const isMulti = isMultipleCorrectQuestion(q);
      if (isMulti) return { pos: 4, neg: 2, partialMarking: true };
      return { pos: 4, neg: 1, partialMarking: false };
    }

    function getCbtQuestionMarking(q, cbt) {
      const hasExplicitPos = q && typeof q.posMarks === 'number' && !Number.isNaN(q.posMarks);
      const hasExplicitNeg = q && typeof q.negMarks === 'number' && !Number.isNaN(q.negMarks);
      if (hasExplicitPos || hasExplicitNeg) {
        const def = getDefaultMarkingForQuestionType(q);
        return {
          pos: hasExplicitPos ? q.posMarks : def.pos,
          neg: hasExplicitNeg ? q.negMarks : def.neg,
          partialMarking: typeof q.partialMarking === 'boolean' ? q.partialMarking : def.partialMarking
        };
      }
      const def = getDefaultMarkingForQuestionType(q);
      const preset = cbt?.marking?.preset || '';
      if (preset === 'noneg') {
        return { pos: cbt?.marking?.pos ?? 4, neg: 0, partialMarking: false };
      }
      if (preset === 'jeeadv') {
        if (def.partialMarking) return { pos: 4, neg: 2, partialMarking: true };
        return { pos: cbt?.marking?.pos ?? 3, neg: cbt?.marking?.neg ?? 1, partialMarking: false };
      }
      // For Saved Mock Tests (non-custom) without an explicit PDF marking scheme, apply JEE default rules per question type
      if (cbt?.savedTestId && !cbt?.marking?.isCustom) return def;
      // For Custom Tests, respect custom test pos/neg while enabling JEE Advanced partial marking for Multiple Correct
      if (def.partialMarking) return { pos: cbt?.marking?.pos ?? 4, neg: Math.max(2, cbt?.marking?.neg ?? 2), partialMarking: true };
      return { pos: cbt?.marking?.pos ?? 4, neg: cbt?.marking?.neg ?? 1, partialMarking: false };
    }

    function scoreCbtQuestion(q, resp, qm) {
      if (!resp) return { marks: 0, status: 'SKIPPED' };
      if (qm.partialMarking) {
        const correctOpts = normalizeMultiCorrect(q.correctAnswer).split(',').filter(Boolean);
        const chosenOpts = normalizeMultiCorrect(resp).split(',').filter(Boolean);
        if (chosenOpts.length === 0) return { marks: 0, status: 'SKIPPED' };
        const cSet = new Set(correctOpts);
        const hasWrong = chosenOpts.some((o) => !cSet.has(o));
        if (hasWrong) return { marks: -qm.neg, status: 'WRONG' };
        if (chosenOpts.length === cSet.size) return { marks: qm.pos, status: 'CORRECT' };
        // JEE Advanced Partial Marking: +3 (3 of 4), +2 (2 of >=3), +1 (1 of >=2)
        if (cSet.size === 4 && chosenOpts.length === 3) return { marks: 3, status: 'PARTIAL' };
        if (cSet.size >= 3 && chosenOpts.length === 2) return { marks: 2, status: 'PARTIAL' };
        if (cSet.size >= 2 && chosenOpts.length === 1) return { marks: 1, status: 'PARTIAL' };
        return { marks: Math.min(qm.pos, chosenOpts.length), status: 'PARTIAL' };
      }
      if (isAnswerCorrect(q, resp)) return { marks: qm.pos, status: 'CORRECT' };
      return { marks: -qm.neg, status: 'WRONG' };
    }

    function openCbtSubmitModal() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      let attempted = 0, marked = 0, attemptedMaxMarks = 0, totalMaxMarks = 0;
      cbt.questions.forEach((q, i) => {
        const hasResp = String(cbt.responses[i] || '').trim() !== '';
        const st = cbt.statuses[i];
        if (hasResp) attempted++;
        if (st === 'marked' || st === 'answered_marked') marked++;
        if (q.type !== 'Subjective') {
          const qm = getCbtQuestionMarking(q, cbt);
          totalMaxMarks += qm.pos;
          if (hasResp) attemptedMaxMarks += qm.pos;
        }
      });
      const notAttempted = cbt.questions.length - attempted;
      const rem = Math.max(0, cbt.remainingSec || 0);
      const hh = String(Math.floor(rem / 3600)).padStart(2, '0');
      const mm = String(Math.floor((rem % 3600) / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      document.getElementById('cbt-sub-time-left').textContent = `${hh}:${mm}:${ss}`;
      document.getElementById('cbt-sub-attempted').textContent = String(attempted);
      document.getElementById('cbt-sub-not-attempted').textContent = String(notAttempted);
      document.getElementById('cbt-sub-marked').textContent = String(marked);
      document.getElementById('cbt-sub-max-marks').textContent = `${Math.round(attemptedMaxMarks * 100) / 100}/${Math.round(totalMaxMarks * 100) / 100}`;
      document.getElementById('cbt-submit-confirm-modal').classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    function startCbtTest(e, bypassPrompt = false, ntaMode = false) {
      if (e && e.preventDefault) e.preventDefault();
      const title = document.getElementById('cbt-title').value.trim() || 'Mock Test';
      const reqCount = Math.max(1, parseInt(document.getElementById('cbt-count').value, 10) || 10);
      const durationMin = Math.max(1, parseInt(document.getElementById('cbt-duration').value, 10) || 15);
      const pos = parseFloat(document.getElementById('cbt-pos-marks').value) || 4;
      const neg = Math.max(0, parseFloat(document.getElementById('cbt-neg-marks').value) || 0);
      const shuffle = document.getElementById('cbt-shuffle').checked;

      let pool = getCbtFilteredPool();
      if (pool.length === 0) { showToast('No questions available for the selected category filter.', 'error'); return; }
      if (shuffle) pool = [...pool].sort(() => Math.random() - 0.5);
      const selected = orderQuestionsByCbtSections(pool.slice(0, Math.min(reqCount, pool.length)));

      if (!bypassPrompt) {
        openPretestPromptModal({
          title,
          qCount: selected.length,
          durationMin,
          maxMarks: Math.round(selected.length * pos),
          allowPractice: false,
          onStart: (useNta) => startCbtTest(null, true, useNta)
        });
        return;
      }

      state.cbtActive = {
        id: 'test_' + Date.now(), title, ntaMode: Boolean(ntaMode), pendingResponse: '',
        durationSec: durationMin * 60, remainingSec: durationMin * 60,
        marking: { pos, neg }, questions: selected, currentIndex: 0, filterSubject: 'ALL',
        statuses: selected.map((_, idx) => (idx === 0 ? 'not_answered' : 'not_visited')),
        responses: selected.map(() => ''), timeSpent: selected.map(() => 0)
      };

      if (ntaMode) {
        showNtaPrefaceScreen();
        return;
      }
      beginActiveCbtSession();

      document.getElementById('active-cbt-title').textContent = title;
      document.getElementById('active-cbt-meta').textContent = `${selected.length} Questions • +${pos} / -${neg} Marking`;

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

    function updateCbtTimerUI() {
      if (!state.cbtActive) return;
      const sec = state.cbtActive.remainingSec;
      document.getElementById('cbt-timer-display').textContent = formatTime(sec);
      const box = document.getElementById('cbt-timer-box');
      if (sec <= 60) box.className = 'flex items-center gap-2 bg-rose-600 border border-rose-500 px-3 py-1.5 rounded-xl font-mono text-sm sm:text-base font-bold animate-pulse';
      else if (sec <= 300) box.className = 'flex items-center gap-2 bg-amber-600 border border-amber-500 px-3 py-1.5 rounded-xl font-mono text-sm sm:text-base font-bold';
      else box.className = 'flex items-center gap-2 bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-xl font-mono text-sm sm:text-base font-bold';
    }

    function orderQuestionsByCbtSections(qs) {
      const secOrder = [];
      const buckets = new Map();
      const metaMap = new Map();
      for (const q of (qs || [])) {
        const k = getCbtQuestionSectionKey(q);
        if (!buckets.has(k)) {
          buckets.set(k, []);
          secOrder.push(k);
          metaMap.set(k, { subject: q.subject || 'General', section: q.section || k });
        }
        buckets.get(k).push(q);
      }
      const subjRank = (s) => {
        const low = String(s || '').toLowerCase();
        if (low.startsWith('phys')) return 0;
        if (low.startsWith('chem')) return 1;
        if (low.startsWith('math')) return 2;
        if (low.startsWith('bio')) return 3;
        return 10;
      };
      const secRank = (s) => {
        const str = String(s || '');
        const m = str.match(/(?:SECTION|SEC)[\s\-]*([IVX]+|\d+)(?:\s*\(([ivx]+|\d+)\))?/i);
        if (!m) return 999;
        const tok = m[1].toUpperCase();
        const map = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 };
        const mainNum = map[tok] || parseInt(tok, 10) || 999;
        let subNum = 0;
        if (m[2]) {
          const st = m[2].toUpperCase();
          subNum = (map[st] || parseInt(st, 10) || 0) * 0.01;
        }
        return mainNum + subNum;
      };
      secOrder.sort((a, b) => {
        const ma = metaMap.get(a), mb = metaMap.get(b);
        const sr = subjRank(ma.subject) - subjRank(mb.subject);
        if (sr !== 0) return sr;
        const sc = secRank(ma.section) - secRank(mb.section);
        if (sc !== 0) return sc;
        return a.localeCompare(b);
      });
      return secOrder.flatMap((k) => buckets.get(k));
    }

    function renderCbtSubjectTabs() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      const curSec = getCbtQuestionSectionKey(cbt.questions[cbt.currentIndex]);
      const sections = [];
      cbt.questions.forEach((q) => {
        const sk = getCbtQuestionSectionKey(q);
        if (!sections.includes(sk)) sections.push(sk);
      });
      const el = document.getElementById('cbt-subject-tabs');
      el.innerHTML = sections.map((sec) => {
        const isActive = sec === curSec;
        const secCount = cbt.questions.filter((q) => getCbtQuestionSectionKey(q) === sec).length;
        return `
          <button data-cbt-sec="${escapeHtml(sec)}" class="px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition border ${isActive ? 'bg-blue-50 text-blue-700 border-blue-300 shadow-2xs' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'}">
            ${escapeHtml(sec)} <span class="ml-1 text-[10px] opacity-75">(${secCount})</span>
          </button>`;
      }).join('');
      el.querySelectorAll('[data-cbt-sec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetSec = btn.dataset.cbtSec;
          const firstIdx = cbt.questions.findIndex((q) => getCbtQuestionSectionKey(q) === targetSec);
          if (firstIdx !== -1) jumpToCbtQuestion(firstIdx);
          renderCbtSubjectTabs();
          renderCbtPalette();
        });
      });
    }

    function jumpToCbtQuestion(idx) {
      const cbt = state.cbtActive;
      if (!cbt || idx < 0 || idx >= cbt.questions.length) return;
      cbt.currentIndex = idx;
      cbt.pendingResponse = cbt.responses[idx] || '';
      if (cbt.statuses[idx] === 'not_visited') cbt.statuses[idx] = 'not_answered';
      renderCbtQuestion();
      renderCbtPalette();
    }

    function renderCbtQuestion() {
      const cbt = state.cbtActive;
      const idx = cbt.currentIndex;
      const q = cbt.questions[idx];
      if (q && q._isLightStub) {
        const prefetch = [q.id, cbt.questions[idx + 1]?.id, cbt.questions[idx + 2]?.id].filter(Boolean);
        const bodyEl = document.getElementById('cbt-q-body');
        if (bodyEl) bodyEl.innerHTML = `<div class="p-8 text-center text-xs text-slate-500 animate-pulse">Loading question...</div>`;
        hydrateQuestionsBatch(prefetch).then(() => {
          if (state.cbtActive === cbt && state.cbtActive.currentIndex === idx) renderCbtQuestion();
        });
        return;
      }
      const nextCbtIds = [cbt.questions[idx + 1]?.id, cbt.questions[idx + 2]?.id].filter(Boolean);
      if (nextCbtIds.length > 0) hydrateQuestionsBatch(nextCbtIds);
      const isNta = Boolean(cbt.ntaMode);
      const currentAns = isNta ? (cbt.pendingResponse ?? cbt.responses[idx] ?? '') : cbt.responses[idx];
      const labels = ['A', 'B', 'C', 'D'];
      const ntaBanner = document.getElementById('cbt-nta-banner');
      if (ntaBanner) ntaBanner.classList.toggle('hidden', !isNta);
      const pendBadge = document.getElementById('cbt-nta-pending-badge');
      if (pendBadge) pendBadge.classList.toggle('hidden', !isNta || currentAns === (cbt.responses[idx] || ''));

      document.getElementById('cbt-q-number').textContent = `Question ${idx + 1} of ${cbt.questions.length}`;
      document.getElementById('cbt-q-subject-badge').textContent = q.subject;
      document.getElementById('cbt-q-type-badge').textContent = q.type;
      const qMark = getCbtQuestionMarking(q, cbt);
      document.getElementById('cbt-q-marks-badge').textContent = q.type === 'Subjective'
        ? 'Self-Review'
        : `+${qMark.pos}, -${qMark.neg}${qMark.partialMarking ? ' (Partial)' : ''}`;
      const saveNextBtn = document.getElementById('cbt-save-next-btn');
      if (saveNextBtn) {
        const isLastQ = idx === cbt.questions.length - 1;
        saveNextBtn.textContent = isLastQ ? 'Save & Submit' : 'Save & Next';
        saveNextBtn.className = isLastQ
          ? 'px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition'
          : 'px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition';
      }
      renderCbtSubjectTabs();

      const body = document.getElementById('cbt-q-body');
      body.innerHTML = `
        ${(q.paragraphImageDataUrl || q.paragraphText) ? `
          <div class="rounded-xl border-2 border-violet-200 bg-violet-50/50 p-3.5 space-y-2 mb-3">
            <p class="text-xs font-bold text-violet-800">${escapeHtml(q.paragraphTitle || 'Comprehension Paragraph / Passage')}</p>
            ${q.paragraphImageDataUrl ? `<img src="${q.paragraphImageDataUrl}" alt="Passage" title="Left-click to enlarge" class="max-w-full h-auto rounded-lg border border-violet-200 mx-auto bg-white cursor-zoom-in hover:ring-2 hover:ring-violet-400 transition" />` : ''}
            ${q.paragraphText ? `<p class="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">${escapeHtml(q.paragraphText)}</p>` : ''}
          </div>` : ''}
        ${q.imageDataUrl ? `<img src="${q.imageDataUrl}" alt="Question" title="Left-click to enlarge • Hold right-click to open Question PDF page" class="max-w-full h-auto rounded-xl border border-slate-200 mx-auto bg-white cursor-zoom-in hover:ring-2 hover:ring-blue-400 transition" />` : ''}
        ${q.text ? `<p class="text-sm sm:text-base text-slate-900 leading-relaxed whitespace-pre-line">${escapeHtml(q.text)}</p>` : ''}
        ${(() => {
          const isMultiCbt = isMultipleCorrectQuestion(q);
          if (isOptionBasedType(q.type)) {
            const selSet = new Set(normalizeMultiCorrect(currentAns).split(',').filter(Boolean));
            return `
              <div class="space-y-2 pt-2">
                ${isMultiCbt ? `<p class="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-lg inline-block">Multiple Correct — select all that apply</p>` : ''}
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  ${labels.map((L, i) => {
                    const sel = isMultiCbt ? selSet.has(L) : (currentAns === L);
                    return `
                      <button data-cbt-opt="${L}" class="cbt-opt-btn text-left p-3.5 rounded-xl border flex items-start gap-3 transition ${sel ? 'border-2 border-blue-600 bg-blue-50' : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50'}">
                        <span class="w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 ${sel ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}">${L}</span>
                        <span class="text-xs sm:text-sm text-slate-800 pt-1">${escapeHtml(q.options?.[i] || `Option ${L}`)}</span>
                      </button>`;
                  }).join('')}
                </div>
              </div>`;
          }
          if (q.type === 'Matrix Match') {
            const schema = getMatrixSchema(q);
            const curMap = parseMatrixAnswer(currentAns);
            return `
              <div class="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2 mt-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-bold text-indigo-900">Matrix Match</span>
                  <span class="text-[11px] font-mono text-indigo-700 bg-white px-2 py-0.5 rounded border border-indigo-200">${escapeHtml(currentAns || 'No matches selected')}</span>
                </div>
                <div class="space-y-1.5">
                  ${schema.rows.map((r) => `
                    <div data-cbt-matrix-row-wrap="${r}" class="flex flex-wrap items-center gap-2 bg-white rounded-lg border border-indigo-100 px-3 py-1.5 transition">
                      <span class="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">${r}</span>
                      <span class="text-slate-400 text-xs font-bold">→</span>
                      <div class="flex flex-wrap gap-1.5">
                        ${schema.cols.map((c) => {
                          const active = (curMap[r] || []).includes(c);
                          return `<button type="button" data-cbt-matrix-row="${r}" data-cbt-matrix-col="${c}" class="cbt-matrix-btn w-8 h-8 rounded-lg border text-xs font-bold transition ${active ? 'border-2 border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400'}">${c}</button>`;
                        }).join('')}
                      </div>
                    </div>
                  `).join('')}
                </div>
                <p class="text-[10px] text-indigo-700/80 pt-1">⌨️ Keyboard: Press <strong>${schema.rows[0]}–${schema.rows[schema.rows.length - 1]}</strong> to select row, then <strong>${schema.cols[0]}–${schema.cols[schema.cols.length - 1]}</strong> (or 1–${schema.cols.length}) to toggle match</p>
              </div>`;
          }
          return '';
        })()}
        ${q.type === 'Numerical' ? `
          <div class="max-w-xs pt-2 space-y-2.5">
            <label class="block text-xs font-semibold text-slate-700">Numerical Response</label>
            <input id="cbt-num-input" type="text" value="${escapeHtml(currentAns)}" ${isNta ? 'readonly' : ''} placeholder="${isNta ? 'Use keypad below...' : 'Enter numerical value...'}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm ${isNta ? 'bg-slate-50 cursor-default select-none' : 'focus:outline-none focus:ring-2 focus:ring-blue-500'}" />
            ${isNta ? `
              <div id="nta-num-keypad" class="bg-slate-100 border border-slate-300 rounded-xl p-2.5 w-60 select-none shadow-inner space-y-1.5">
                <button type="button" data-nta-key="BACKSPACE" class="w-full py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 shadow-2xs">Backspace</button>
                <div class="grid grid-cols-3 gap-1.5">
                  ${['7','8','9','4','5','6','1','2','3','0','.','-'].map((k) => `<button type="button" data-nta-key="${k}" class="py-2 rounded-lg bg-white border border-slate-300 hover:bg-blue-50 text-sm font-bold text-slate-900 shadow-2xs">${k}</button>`).join('')}
                </div>
                <div class="grid grid-cols-2 gap-1.5">
                  <button type="button" data-nta-key="LEFT" class="py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 shadow-2xs">←</button>
                  <button type="button" data-nta-key="RIGHT" class="py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 shadow-2xs">→</button>
                </div>
                <button type="button" data-nta-key="CLEAR" class="w-full py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-50 text-xs font-bold text-rose-700 shadow-2xs">Clear All</button>
              </div>
            ` : ''}
          </div>
        ` : q.type === 'Subjective' ? `
          <div class="pt-2">
            <label class="block text-xs font-semibold text-slate-700 mb-1.5">Subjective Response (compare with bundled answer after submitting)</label>
            <textarea id="cbt-subj-input" rows="4" placeholder="Write your answer or notes..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">${escapeHtml(currentAns)}</textarea>
          </div>
        ` : ''}
      `;

      const isMultiCbtClick = isMultipleCorrectQuestion(q);
      body.querySelectorAll('.cbt-opt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const curStr = isNta ? (cbt.pendingResponse ?? '') : (cbt.responses[idx] || '');
          let nextVal = '';
          if (isMultiCbtClick) {
            const cur = new Set(normalizeMultiCorrect(curStr).split(',').filter(Boolean));
            const opt = btn.dataset.cbtOpt;
            if (cur.has(opt)) cur.delete(opt);
            else cur.add(opt);
            nextVal = Array.from(cur).sort().join(',');
          } else {
            nextVal = btn.dataset.cbtOpt;
          }
          if (isNta) {
            cbt.pendingResponse = nextVal;
            renderCbtQuestion();
            return;
          }
          cbt.responses[idx] = nextVal;
          const hasAns = String(nextVal).trim() !== '';
          if (hasAns) cbt.statuses[idx] = cbt.statuses[idx] === 'marked' || cbt.statuses[idx] === 'answered_marked' ? 'answered_marked' : 'answered';
          else cbt.statuses[idx] = cbt.statuses[idx] === 'answered_marked' ? 'marked' : 'not_answered';
          renderCbtQuestion();
          renderCbtPalette();
        });
      });

      body.querySelectorAll('.cbt-matrix-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const curStr = isNta ? (cbt.pendingResponse ?? '') : (cbt.responses[idx] || '');
          const map = parseMatrixAnswer(curStr);
          const r = btn.dataset.cbtMatrixRow;
          const c = btn.dataset.cbtMatrixCol;
          map[r] = map[r] || [];
          const i = map[r].indexOf(c);
          if (i >= 0) map[r].splice(i, 1);
          else map[r].push(c);
          map[r].sort();
          const nextVal = formatMatrixAnswer(map);
          if (isNta) {
            cbt.pendingResponse = nextVal;
            renderCbtQuestion();
            return;
          }
          cbt.responses[idx] = nextVal;
          const hasAns = String(nextVal).trim() !== '';
          if (hasAns) cbt.statuses[idx] = cbt.statuses[idx] === 'marked' || cbt.statuses[idx] === 'answered_marked' ? 'answered_marked' : 'answered';
          else cbt.statuses[idx] = cbt.statuses[idx] === 'answered_marked' ? 'marked' : 'not_answered';
          renderCbtQuestion();
          renderCbtPalette();
        });
      });

      if (isNta) {
        let ntaCaret = (cbt.pendingResponse || '').length;
        const numInp = document.getElementById('cbt-num-input');
        body.querySelectorAll('[data-nta-key]').forEach((kbtn) => {
          kbtn.addEventListener('click', () => {
            const k = kbtn.dataset.ntaKey;
            let val = String(cbt.pendingResponse ?? '');
            if (ntaCaret > val.length) ntaCaret = val.length;
            if (k === 'CLEAR') { val = ''; ntaCaret = 0; }
            else if (k === 'BACKSPACE') {
              if (ntaCaret > 0) { val = val.slice(0, ntaCaret - 1) + val.slice(ntaCaret); ntaCaret--; }
            } else if (k === 'LEFT') { ntaCaret = Math.max(0, ntaCaret - 1); }
            else if (k === 'RIGHT') { ntaCaret = Math.min(val.length, ntaCaret + 1); }
            else {
              if (k === '-' && (ntaCaret !== 0 || val.includes('-'))) return;
              if (k === '.' && val.includes('.')) return;
              val = val.slice(0, ntaCaret) + k + val.slice(ntaCaret);
              ntaCaret++;
            }
            cbt.pendingResponse = val;
            if (numInp) numInp.value = val;
            const pb = document.getElementById('cbt-nta-pending-badge');
            if (pb) pb.classList.toggle('hidden', val === (cbt.responses[idx] || ''));
          });
        });
      } else {
        const textInp = document.getElementById('cbt-num-input') || document.getElementById('cbt-subj-input');
        if (textInp) {
          textInp.addEventListener('input', (e) => {
            cbt.responses[idx] = e.target.value;
            const hasVal = e.target.value.trim() !== '';
            if (hasVal) cbt.statuses[idx] = cbt.statuses[idx] === 'marked' || cbt.statuses[idx] === 'answered_marked' ? 'answered_marked' : 'answered';
            else cbt.statuses[idx] = cbt.statuses[idx] === 'answered_marked' ? 'marked' : 'not_answered';
            renderCbtPalette();
          });
        }
      }
    }

    function renderCbtPalette() {
      const cbt = state.cbtActive;
      let ans = 0, notAns = 0, notVis = 0, marked = 0;
      cbt.statuses.forEach((s) => {
        if (s === 'answered') ans++;
        else if (s === 'not_answered') notAns++;
        else if (s === 'not_visited') notVis++;
        else if (s === 'marked' || s === 'answered_marked') marked++;
      });

      document.getElementById('cnt-answered').textContent = ans;
      document.getElementById('cnt-not-answered').textContent = notAns;
      document.getElementById('cnt-not-visited').textContent = notVis;
      document.getElementById('cnt-marked').textContent = marked;

      const statusClass = { not_visited: 'palette-not-visited', not_answered: 'palette-not-answered', answered: 'palette-answered', marked: 'palette-marked', answered_marked: 'palette-answered-marked' };
      const grid = document.getElementById('cbt-palette-grid');
      grid.className = 'space-y-3.5 max-h-[540px] overflow-y-auto scrollbar-thin p-1.5 pr-2';

      // Group questions by section (Question Map)
      const secGroups = [];
      const secIndexMap = new Map();
      cbt.questions.forEach((q, idx) => {
        const sk = getCbtQuestionSectionKey(q);
        if (!secIndexMap.has(sk)) {
          secIndexMap.set(sk, secGroups.length);
          secGroups.push({ name: sk, items: [] });
        }
        secGroups[secIndexMap.get(sk)].items.push({ q, idx, st: cbt.statuses[idx] });
      });

      grid.innerHTML = secGroups.map((grp) => {
        let gAns = 0, gMk = 0, gNotAns = 0, gNotVis = 0;
        grp.items.forEach((it) => {
          if (it.st === 'answered') gAns++;
          else if (it.st === 'marked' || it.st === 'answered_marked') gMk++;
          else if (it.st === 'not_answered') gNotAns++;
          else gNotVis++;
        });
        const firstMark = getCbtQuestionMarking(grp.items[0].q, cbt);
        return `
          <div class="space-y-2 pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-800 truncate">${escapeHtml(grp.name)}</span>
              <span class="text-[10px] font-mono text-slate-400 shrink-0">+${firstMark.pos}/-${firstMark.neg}</span>
            </div>
            <div class="flex items-center gap-2.5 text-[10px] text-slate-500">
              <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>${gAns}</span>
              <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-purple-600"></span>${gMk}</span>
              <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span>${gNotAns}</span>
              <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-slate-300"></span>${gNotVis}</span>
            </div>
            <div class="flex flex-wrap gap-2 p-0.5">
              ${grp.items.map((it, localIdx) => {
                const isCurrent = it.idx === cbt.currentIndex ? 'palette-current' : '';
                return `<button data-pidx="${it.idx}" class="palette-btn ${statusClass[it.st]} ${isCurrent}" title="Q${it.idx + 1}">${localIdx + 1}</button>`;
              }).join('')}
            </div>
          </div>`;
      }).join('');
      grid.querySelectorAll('[data-pidx]').forEach((btn) => btn.addEventListener('click', () => jumpToCbtQuestion(parseInt(btn.dataset.pidx, 10))));
    }

    async function finalizeCbtTest() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      clearInterval(state.cbtTimerId);

      let correct = 0, wrong = 0, unattempted = 0, score = 0, gradableCount = 0, maxScoreAcc = 0;
      const subjectMap = {};
      const items = [];

      for (let i = 0; i < cbt.questions.length; i++) {
        const q = cbt.questions[i];
        const resp = (cbt.responses[i] || '').trim();
        if (!subjectMap[q.subject]) subjectMap[q.subject] = { correct: 0, wrong: 0, skipped: 0, total: 0 };
        subjectMap[q.subject].total++;

        let status = 'SKIPPED';
        if (q.type === 'Subjective') {
          status = resp ? 'REVIEW' : 'SKIPPED';
          if (!resp) unattempted++;
        } else {
          const qm = getCbtQuestionMarking(q, cbt);
          gradableCount++;
          maxScoreAcc += qm.pos;
          const scored = scoreCbtQuestion(q, resp, qm);
          status = scored.status;
          score += scored.marks;
          if (status === 'SKIPPED') { unattempted++; subjectMap[q.subject].skipped++; }
          else if (status === 'CORRECT' || status === 'PARTIAL') { correct++; subjectMap[q.subject].correct++; }
          else { wrong++; subjectMap[q.subject].wrong++; }
        }

        const dbQ = state.questions.find((item) => item.id === q.id);
        if (dbQ && (status === 'CORRECT' || status === 'WRONG')) {
          dbQ.stats = dbQ.stats || { attempts: 0, correct: 0 };
          dbQ.stats.attempts++;
          if (status === 'CORRECT') dbQ.stats.correct++;
          if (typeof updateQuestionSrsInMemory === 'function') {
            updateQuestionSrsInMemory(dbQ, status === 'WRONG' ? 'wrong' : 'correct');
          }
          await saveQuestionToDB(dbQ);
        }

        items.push({
          questionId: q.id, subject: q.subject, topic: q.topic, text: q.text, imageDataUrl: q.imageDataUrl,
          paragraphTitle: q.paragraphTitle || '', paragraphText: q.paragraphText || '', paragraphImageDataUrl: q.paragraphImageDataUrl || '',
          options: q.options, type: q.type, correctAnswer: q.correctAnswer, solution: q.solution,
          solutionImageDataUrl: q.solutionImageDataUrl, userAnswer: resp, status, timeSpent: cbt.timeSpent[i] || 0,
          sourcePdfId: q.sourcePdfId || '', solutionPdfId: q.solutionPdfId || '', pageNum: q.pageNum || 0, solutionPageNum: q.solutionPageNum || 0
        });
      }

      const attempted = correct + wrong;
      const maxScore = maxScoreAcc || (gradableCount * cbt.marking.pos);
      const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

      const testRecord = {
        id: cbt.id, savedTestId: cbt.savedTestId || '', title: cbt.title, date: Date.now(), durationSec: cbt.durationSec,
        timeTakenSec: cbt.durationSec - Math.max(0, cbt.remainingSec), marking: cbt.marking,
        score: Math.round(score * 100) / 100, maxScore: Math.round(maxScore * 100) / 100,
        accuracy, correct, wrong, unattempted, subjectBreakdown: subjectMap, items
      };

      state.cbtActive = null;
      recordActivitySolve(Math.max(1, attempted));
      await saveTestToDB(testRecord);
      showCbtResult(testRecord);
    }

    function showCbtResult(record) {
      state.cbtViewingResult = record;
      state.cbtReviewFilter = 'ALL';
      try { if (record?.id) sessionStorage.setItem('forgeprep_active_result_id', String(record.id)); } catch {}
      setTestChromeHidden(false);
      syncThemeForActiveMode();
      document.getElementById('nta-pause-modal')?.classList.add('hidden');
      document.getElementById('nta-submit-modal')?.classList.add('hidden');
      document.getElementById('nta-exit-confirm-modal')?.classList.add('hidden');
      document.getElementById('cbt-setup-view').classList.add('hidden');
      document.getElementById('cbt-active-view').classList.add('hidden');
      document.getElementById('nta-preface-view')?.classList.add('hidden');
      document.getElementById('nta-active-view')?.classList.add('hidden');
      document.getElementById('cbt-result-view').classList.remove('hidden');

      document.getElementById('res-title').textContent = record.title;
      document.getElementById('res-subtitle').textContent = `Completed on ${new Date(record.date).toLocaleString()} • Marking: +${record.marking.pos} / -${record.marking.neg}`;
      document.getElementById('res-score').textContent = `${record.score} / ${record.maxScore}`;
      document.getElementById('res-accuracy').textContent = `${record.accuracy}%`;
      document.getElementById('res-counts').innerHTML = `<span class="text-emerald-600">${record.correct}</span> / <span class="text-rose-600">${record.wrong}</span> / <span class="text-slate-400">${record.unattempted}</span>`;
      document.getElementById('res-time').textContent = formatTime(record.timeTakenSec);

      renderResultCharts(record);
      renderAttemptComparison(record);
      renderDetailedTestAnalysis(record);
      renderResultReviewList();
      if (window.lucide) lucide.createIcons();
    }

    function renderResultCharts(record) {
      if (!window.Chart) return;
      if (state.charts.breakdown) state.charts.breakdown.destroy();
      if (state.charts.subject) state.charts.subject.destroy();

      state.charts.breakdown = new Chart(document.getElementById('res-breakdown-chart').getContext('2d'), {
        type: 'doughnut',
        data: { labels: ['Correct', 'Wrong', 'Unattempted'], datasets: [{ data: [record.correct, record.wrong, record.unattempted], backgroundColor: ['#16a34a', '#ef4444', '#cbd5e1'], borderWidth: 0 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
      });

      const subjects = Object.keys(record.subjectBreakdown || {});
      const accValues = subjects.map((s) => {
        const d = record.subjectBreakdown[s], att = d.correct + d.wrong;
        return att > 0 ? Math.round((d.correct / att) * 100) : 0;
      });
      state.charts.subject = new Chart(document.getElementById('res-subject-chart').getContext('2d'), {
        type: 'bar',
        data: { labels: subjects, datasets: [{ label: 'Accuracy %', data: accValues, backgroundColor: '#2563eb', borderRadius: 6 }] },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } }, plugins: { legend: { display: false } } }
      });
    }

    function renderResultReviewList() {
      const record = state.cbtViewingResult;
      if (!record) return;
      const filter = state.cbtReviewFilter;
      document.querySelectorAll('.res-filter-btn').forEach((btn) => {
        const active = btn.dataset.rfilter === filter;
        btn.className = active ? 'res-filter-btn px-2.5 py-1 rounded-md font-semibold bg-white shadow-sm text-slate-900' : 'res-filter-btn px-2.5 py-1 rounded-md font-medium text-slate-600';
      });
      const items = record.items.filter((it) => filter === 'ALL' || it.status === filter);
      const el = document.getElementById('res-review-list');
      if (items.length === 0) { el.innerHTML = '<p class="text-xs text-slate-500 text-center py-6">No questions in this category.</p>'; return; }

      const badgeMap = { CORRECT: 'bg-emerald-100 text-emerald-700', WRONG: 'bg-rose-100 text-rose-700', SKIPPED: 'bg-slate-100 text-slate-600', REVIEW: 'bg-blue-100 text-blue-700' };
      el.innerHTML = items.map((it, idx) => {
        const origIdx = record.items.indexOf(it);
        return `
        <div id="res-q-card-${idx}" data-open-rev-idx="${origIdx >= 0 ? origIdx : idx}" class="rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-xs transition cursor-pointer p-4 space-y-2.5 scroll-mt-20" title="Click to open full-page in Practice Mode">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-xs font-bold text-slate-900">#${idx + 1}</span>
              <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">${escapeHtml(it.subject)}</span>
              <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${badgeMap[it.status] || badgeMap.SKIPPED}">${it.status}</span>
            </div>
            <span class="text-[11px] font-mono text-slate-500">Time: ${formatTime(it.timeSpent)}</span>
          </div>
          ${(it.paragraphImageDataUrl || it.paragraphText) ? `
            <div class="rounded-lg border border-violet-200 bg-violet-50/50 p-2.5 space-y-1.5">
              <p class="text-[11px] font-bold text-violet-800">${escapeHtml(it.paragraphTitle || 'Comprehension Paragraph / Passage')}</p>
              ${it.paragraphImageDataUrl ? `<img src="${it.paragraphImageDataUrl}" alt="Passage" class="max-w-full max-h-40 h-auto rounded border border-violet-200 bg-white" />` : ''}
              ${it.paragraphText ? `<p class="text-xs text-slate-700 whitespace-pre-line">${escapeHtml(it.paragraphText)}</p>` : ''}
            </div>` : ''}
          ${it.imageDataUrl ? `<img src="${it.imageDataUrl}" alt="Question" class="max-w-full max-h-48 h-auto rounded-lg border border-slate-200 bg-white" />` : ''}
          ${it.text ? `<p class="text-xs sm:text-sm text-slate-800">${escapeHtml(it.text)}</p>` : ''}
          <div class="flex flex-wrap gap-3 text-xs pt-1">
            <span>Your Answer: <strong class="${it.status === 'CORRECT' ? 'text-emerald-700' : it.status === 'WRONG' ? 'text-rose-600' : 'text-slate-500'}">${escapeHtml(it.userAnswer || 'Not Answered')}</strong></span>
            ${it.type !== 'Subjective' ? `<span>Correct Answer: <strong class="text-emerald-700">${escapeHtml(it.correctAnswer)}</strong></span>` : ''}
          </div>
          ${it.status === 'WRONG' && typeof ERROR_REASON_TAGS !== 'undefined' ? `
            <div class="flex flex-wrap items-center gap-1.5 pt-1">
              <span class="text-[11px] font-semibold text-slate-500 mr-0.5">Error Reason:</span>
              ${ERROR_REASON_TAGS.map((tag) => {
                const active = it.errorReason === tag.id;
                return `<button type="button" data-cbt-rev-err-idx="${origIdx >= 0 ? origIdx : idx}" data-cbt-rev-err-tag="${escapeHtml(tag.id)}" class="px-2 py-0.5 rounded-md border text-[11px] font-semibold transition ${active ? tag.activeCls : tag.badgeCls + ' hover:opacity-90'}">${escapeHtml(tag.label)}</button>`;
              }).join('')}
            </div>` : ''}
          ${(it.solution || it.solutionImageDataUrl) ? `
            <div data-cbt-rev-sol="${escapeHtml(it.questionId)}" class="mt-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5" title="Left-click image to enlarge • Hold right-click to open Solutions PDF">
              <p class="font-semibold text-slate-800">Bundled Answer / Solution:</p>
              ${it.solution ? `<p class="whitespace-pre-line">${escapeHtml(it.solution)}</p>` : ''}
              ${it.solutionImageDataUrl ? `<img src="${it.solutionImageDataUrl}" alt="Solution" class="max-w-full h-auto rounded border border-slate-200 bg-white cursor-zoom-in hover:ring-2 hover:ring-emerald-400 transition" />` : ''}
            </div>` : ''}
        </div>`;
      }).join('');
      el.querySelectorAll('[data-open-rev-idx]').forEach((card) => {
        card.addEventListener('click', (ev) => {
          if (ev.target.closest('button, a, img')) return;
          openTestReviewInPractice(record, parseInt(card.dataset.openRevIdx, 10) || 0);
        });
      });
      el.querySelectorAll('[data-cbt-rev-err-tag]').forEach((btn) => {
        btn.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const itemIdx = parseInt(btn.dataset.cbtRevErrIdx, 10);
          const tagId = btn.dataset.cbtRevErrTag;
          const it = record.items[itemIdx];
          if (!it) return;
          const prevTag = it.errorReason || '';
          const nextTag = prevTag === tagId ? '' : tagId;
          it.errorReason = nextTag;
          const dbQ = state.questions.find((x) => x.id === it.questionId);
          if (dbQ && typeof applyErrorReasonTagToQuestion === 'function') {
            applyErrorReasonTagToQuestion(dbQ, tagId, prevTag);
            await saveQuestionToDB(dbQ);
          }
          if (typeof idbPut === 'function') await idbPut('tests', record);
          renderResultReviewList();
        });
      });
    }

    // ==================== PDF SPLICER (SPLIT COMBINED PDF INTO QUESTIONS + SOLUTIONS) ====================
    const mergerState = { files: [] }; // [{ id, name, bytes, pageCount }]

    function renderMergerList() {
      const listEl = document.getElementById('merger-file-list');
      const totalBadge = document.getElementById('merger-total-badge');
      const totalPages = mergerState.files.reduce((acc, f) => acc + f.pageCount, 0);
      totalBadge.textContent = `${mergerState.files.length} file(s) • ${totalPages} page(s)`;

      const canMerge = mergerState.files.length >= 2;
      document.getElementById('merger-download-btn').disabled = !canMerge;
      document.getElementById('merger-load-q-btn').disabled = !canMerge;
      document.getElementById('merger-load-s-btn').disabled = !canMerge;

      if (mergerState.files.length === 0) {
        listEl.innerHTML = '<p class="text-center text-slate-400 py-8">No PDFs added yet. Click <strong>Add PDF Files</strong> above to select 2 or more PDFs.</p>';
        return;
      }

      listEl.innerHTML = mergerState.files.map((f, idx) => `
        <div class="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-2xs">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-5 h-5 rounded-full bg-cyan-100 text-cyan-700 font-bold text-[11px] flex items-center justify-center shrink-0">${idx + 1}</span>
            <span class="font-semibold text-slate-800 truncate">${escapeHtml(f.name)}</span>
            <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] shrink-0">${f.pageCount}p</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" onclick="moveMergerFile(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} class="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30" title="Move Up">↑</button>
            <button type="button" onclick="moveMergerFile(${idx}, 1)" ${idx === mergerState.files.length - 1 ? 'disabled' : ''} class="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30" title="Move Down">↓</button>
            <button type="button" onclick="removeMergerFile(${idx})" class="p-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50" title="Remove">✕</button>
          </div>
        </div>
      `).join('');
    }

    function moveMergerFile(idx, dir) {
      const next = idx + dir;
      if (next < 0 || next >= mergerState.files.length) return;
      [mergerState.files[idx], mergerState.files[next]] = [mergerState.files[next], mergerState.files[idx]];
      renderMergerList();
    }

    function removeMergerFile(idx) {
      mergerState.files.splice(idx, 1);
      renderMergerList();
    }

    async function addPdfToMerger(name, uint8Bytes) {
      if (!window.pdfjsLib) return;
      const copy = new Uint8Array(uint8Bytes);
      const pdfDoc = await window.pdfjsLib.getDocument({ data: copy.slice() }).promise;
      mergerState.files.push({ id: `${Date.now()}_${Math.random()}`, name, bytes: copy, pageCount: pdfDoc.numPages });
      renderMergerList();
    }

    async function executePdfMerge(action) {
      if (mergerState.files.length < 2) { showToast('Add at least 2 PDFs to merge.', 'error'); return; }
      if (!window.PDFLib) { showToast('PDF library still loading — try again in a second.', 'error'); return; }
      try {
        showToast(`Merging ${mergerState.files.length} PDFs...`, 'info');
        const mergedPdf = await window.PDFLib.PDFDocument.create();
        for (const f of mergerState.files) {
          const src = await window.PDFLib.PDFDocument.load(f.bytes);
          const copied = await mergedPdf.copyPages(src, src.getPageIndices());
          copied.forEach((p) => mergedPdf.addPage(p));
        }
        const outBytes = await mergedPdf.save();
        const outName = `merged_${mergerState.files.length}_pdfs.pdf`;

        if (action === 'download') {
          const blob = new Blob([outBytes], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = outName;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast(`Downloaded ${outName}!`);
        } else {
          const file = new File([outBytes], outName, { type: 'application/pdf' });
          await handleFileUpload(file, action === 'questions' ? 'questions' : 'solutions');
          document.getElementById('pdf-merger-modal').classList.add('hidden');
          showToast(`Merged ${mergerState.files.length} PDFs & loaded as ${action === 'questions' ? 'Questions' : 'Solutions'} PDF!`);
        }
      } catch (err) {
        showToast(`PDF Merge failed: ${err.message}`, 'error');
      }
    }

    const splicerState = {
      name: '',
      rawBytes: null,
      pdfDoc: null,
      pageCount: 0,
      qPages: [],
      sPages: [],
      qIdx: 0,
      sIdx: 0
    };


    // ==================== AUTO-EXTRACT TEST HEADER & PER-SECTION MARKING SCHEMES ====================
    async function extractTestMetadataAndSectionSchemes(pdfDoc, fileName) {
      const meta = {
        title: (fileName || 'Mock Test').replace(/\.pdf$/i, '').replace(/_cleaned$/i, '').trim(),
        durationMin: null,
        hasExplicitTime: false,
        maxMarks: 0,
        category: 'chapter',
        sectionSchemes: {} // normSec -> { label, pos, neg, partialMarking, maxMarks }
      };
      if (!pdfDoc) return meta;
      try {
        // 1. Inspect Page 1 header for Time, M.M., Paper Code/Title, Category
        const p1 = await pdfDoc.getPage(1);
        const tc1 = await p1.getTextContent();
        const p1Items = tc1.items.map((it) => (it.str || '').trim()).filter(Boolean);
        const p1Text = p1Items.join(' ');
        const headerText = p1Items.slice(0, 80).join(' ');

        // Duration: "TIME : 45 Min." / "Time: 3 Hours" / "1 Hr 30 Min"
        const hrMinM = headerText.match(/TIME\s*[:\-–]?\s*(\d+)\s*(?:Hr|Hrs|Hour|Hours)\s*(\d+)\s*(?:Min|Mins|Minutes)/i);
        const hrOnlyM = headerText.match(/TIME\s*[:\-–]?\s*(\d+(?:\.\d+)?)\s*(?:Hr|Hrs|Hour|Hours)\b/i);
        const minOnlyM = headerText.match(/TIME\s*[:\-–]?\s*(\d+)\s*(?:Min|Mins|Minutes)\b/i);
        if (hrMinM) { meta.durationMin = parseInt(hrMinM[1], 10) * 60 + parseInt(hrMinM[2], 10); meta.hasExplicitTime = true; }
        else if (hrOnlyM) { meta.durationMin = Math.round(parseFloat(hrOnlyM[1]) * 60); meta.hasExplicitTime = true; }
        else if (minOnlyM) { meta.durationMin = parseInt(minOnlyM[1], 10); meta.hasExplicitTime = true; }

        // Max Marks: "M.M. : 45" / "Maximum Marks : 300"
        const mmM = headerText.match(/(?:M\.?\s*M\.?|Max(?:imum)?\.?\s*Marks)\s*[:\-–]?\s*(\d+)/i);
        if (mmM) meta.maxMarks = parseInt(mmM[1], 10);

        // Clean paper title from header (e.g. "(SET-1)_GRP # 1", "RACE # 12", "ORGANIC CHEMISTRY")
        const subjHeaderM = headerText.match(/\b(ORGANIC\s+CHEMISTRY|INORGANIC\s+CHEMISTRY|PHYSICAL\s+CHEMISTRY|PHYSICS|CHEMISTRY|MATHEMATICS)\b/i);
        const codeHeaderM = headerText.match(/(?:\(SET[-\s]*\d+\)[_\s-]*)?(?:GRP|RACE|SQB|PART\s*TEST|FULL\s*TEST|MAJOR\s*TEST|MINOR\s*TEST|REVIEW\s*TEST|UNIT\s*TEST)\s*(?:#|No\.?|-)?\s*\d*/i);
        if (codeHeaderM && codeHeaderM[0].trim().length >= 3) {
          const codePart = codeHeaderM[0].replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
          const subjPart = subjHeaderM ? subjHeaderM[1].replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\B\w+/g, (w) => w.toLowerCase()) : '';
          meta.title = subjPart && !codePart.toLowerCase().includes(subjPart.toLowerCase())
            ? `${subjPart} — ${codePart}`
            : codePart;
        }

        // Auto-select Test Category
        const catSource = (headerText + ' ' + (fileName || '')).toLowerCase();
        if (/full\s*(?:syllabus|test)|major\s*test|grand\s*test|all\s*india\s*test/.test(catSource) || meta.durationMin >= 150) {
          meta.category = 'full';
        } else if (/part\s*test|minor\s*test|review\s*test|cumulative/.test(catSource)) {
          meta.category = 'part';
        } else if (/subject\s*test|unit\s*test/.test(catSource)) {
          meta.category = 'subject';
        } else {
          meta.category = 'chapter';
        }

        // 2. Scan all pages for per-section marking schemes (e.g. SECTION-I Single Correct Type -> +3, -1; SECTION-II Integer Type -> +3, 0)
        const maxPages = Math.min(pdfDoc.numPages, 35);
        for (let p = 1; p <= maxPages; p++) {
          const pg = await pdfDoc.getPage(p);
          const tc = await pg.getTextContent();
          const vp = pg.getViewport({ scale: 1.0 });
          const rawItems = tc.items.filter((i) => i.str && i.str.trim()).map((i) => {
            const tx = window.pdfjsLib.Util.transform(vp.transform, i.transform);
            return { str: i.str.trim(), x: tx[4], y: tx[5] };
          });
          rawItems.sort((a, b) => a.y - b.y || a.x - b.x);
          const lines = [];
          for (const it of rawItems) {
            const last = lines[lines.length - 1];
            if (last && Math.abs(last.y - it.y) <= 6) last.text += ' ' + it.str;
            else lines.push({ y: it.y, text: it.str });
          }

          for (let li = 0; li < lines.length; li++) {
            const lineTxt = lines[li].text;
            if (detectPartSubjectFromLine(lineTxt)) continue;
            const normSec = normalizeSectionName(lineTxt);
            if (!normSec) continue;
            // Combine this line + up to 10 following instruction lines (stopping at Q1 or next section)
            let blockTxt = lineTxt;
            for (let k = li + 1; k < Math.min(lines.length, li + 12); k++) {
              const nt = lines[k].text;
              if (normalizeSectionName(nt) || /^1\s*[\.\)]\s+/.test(nt)) break;
              blockTxt += ' ' + nt;
            }
            // Extract positive & negative marks (supports [4 M (–1)], [3M(0)], (+4, -1), Full Marks / Negative Marks)
            let pos = null, neg = null;
            const bracketM = blockTxt.match(/\[\s*\+?(\d+(?:\.\d+)?)\s*M(?:arks?)?\s*\(\s*[–—−\-]?\s*(\d+(?:\.\d+)?)\s*\)\s*\]/i);
            const parenM = blockTxt.match(/\(\s*\+?(\d+(?:\.\d+)?)\s*,\s*[–—−\-]\s*(\d+(?:\.\d+)?)\s*\)/);
            const fullM = blockTxt.match(/Full\s*Marks\s*[:\-–—]?\s*\+?(\d+(?:\.\d+)?)/i);
            if (bracketM) { pos = parseFloat(bracketM[1]); neg = parseFloat(bracketM[2]); }
            else if (parenM) { pos = parseFloat(parenM[1]); neg = parseFloat(parenM[2]); }
            else if (fullM) { pos = parseFloat(fullM[1]); }

            if (neg === null) {
              const negM = blockTxt.match(/Negative\s*Marks\s*[:\-–—]?\s*[–—−\-]?\s*(\d+(?:\.\d+)?)/i);
              if (negM) neg = parseFloat(negM[1]);
              else if (/no\s*negative|negative\s*marks\s*[:\-–—]?\s*(?:nil|none|zero|0)/i.test(blockTxt)) neg = 0;
              else if (pos !== null) neg = 0; // Section explicitly stated Full Marks without Negative Marks (e.g., Integer Type)
            }

            // Build clean human-readable section label (e.g. "Sec I — Single Correct")
            let secDesc = '';
            if (/single\s*correct/i.test(blockTxt)) secDesc = 'Single Correct';
            else if (/multiple\s*correct|one\s*or\s*more/i.test(blockTxt)) secDesc = 'Multiple Correct';
            else if (/integer\s*type|numerical/i.test(blockTxt)) secDesc = 'Integer / Numerical';
            else if (/paragraph|comprehension/i.test(blockTxt)) secDesc = 'Paragraph';
            else if (/matrix\s*match|match\s*the\s*(?:column|list)/i.test(blockTxt)) secDesc = 'Matrix Match';

            const secMmM = lineTxt.match(/Maximum\s*Marks\s*[:\-–]?\s*(\d+)/i);
            const shortSec = shortSectionLabel(normSec);
            const label = secDesc ? `${shortSec} — ${secDesc}` : shortSec;
            const prev = meta.sectionSchemes[normSec] || {};
            const hasPartial = /partial\s*marks/i.test(blockTxt);
            meta.sectionSchemes[normSec] = {
              label: secDesc ? label : (prev.label || label),
              pos: pos !== null ? pos : (prev.pos ?? null),
              neg: neg !== null ? neg : (prev.neg ?? null),
              partialMarking: hasPartial || Boolean(prev.partialMarking),
              maxMarks: secMmM ? parseInt(secMmM[1], 10) : (prev.maxMarks || 0)
            };
          }
        }
      } catch (err) {
        console.warn('extractTestMetadataAndSectionSchemes warning:', err);
      }
      return meta;
    }


    function getStagedTestGroups(items = state.staged) {
      const groups = [];
      const map = new Map();
      (items || []).forEach((it) => {
        const key = (it.testGroup || '').trim();
        if (!key) return;
        if (!map.has(key)) {
          const entry = { name: key, items: [] };
          map.set(key, entry);
          groups.push(entry);
        }
        map.get(key).items.push(it);
      });
      return groups;
    }

    function renderMultiTestSplitBanner() {
      const banner = document.getElementById('pdf-multitest-banner');
      const titleEl = document.getElementById('pdf-multitest-title');
      const prevEl = document.getElementById('pdf-multitest-preview');
      const listEl = document.getElementById('pdf-multitest-list');
      const splitChk = document.getElementById('pdf-multitest-split-chk');
      const saveLbl = document.getElementById('save-all-staged-label');
      const saveBtn = document.getElementById('save-all-staged-btn');
      if (!banner) return;

      const groups = getStagedTestGroups(state.staged);
      const totalMissing = state.staged.filter((it) => !hasStagedAnswer(it)).length;
      const subjVal = (document.getElementById('batch-cat-0')?.value || state.staged[0]?.subject || '').trim();

      if (groups.length >= 2) {
        banner.classList.remove('hidden');
        if (titleEl) titleEl.textContent = `Multi-Test PDF Detected (${groups.length} Tests)`;
        const readyTests = groups.filter((g) => g.items.every(hasStagedAnswer)).length;
        if (prevEl) {
          prevEl.textContent = `${readyTests}/${groups.length} ready • ${state.staged.length} total Qs • ~${state.testMinsPerQ} min/Q each${totalMissing > 0 ? ` • ${totalMissing} missing key(s)` : ''}`;
        }
        if (listEl) {
          listEl.innerHTML = groups.map((g) => {
            const qNums = g.items.map((it) => it.qNum).sort((a, b) => a - b);
            const qRange = qNums.length > 1 ? `Q# ${qNums[0]}–${qNums[qNums.length - 1]}` : `Q# ${qNums[0] || 1}`;
            const pages = g.items.map((it) => it.pageNum || 1).sort((a, b) => a - b);
            const pRange = pages[0] === pages[pages.length - 1] ? `p.${pages[0]}` : `p.${pages[0]}–${pages[pages.length - 1]}`;
            const durMin = Math.max(1, Math.round(g.items.length * state.testMinsPerQ));
            const missInGrp = g.items.filter((it) => !hasStagedAnswer(it)).length;

            // Compute per-section (or per-type) marking breakdown + total max marks
            const buckets = new Map();
            let maxMarks = 0;
            g.items.forEach((it) => {
              const secKey = normalizeSectionName(it.section) || it.section || '';
              const detectedSec = secKey ? state.detectedTestMeta?.sectionSchemes?.[secKey] : null;
              const defMark = getDefaultMarkingForQuestionType(it);
              const pos = (detectedSec && typeof detectedSec.pos === 'number') ? detectedSec.pos : defMark.pos;
              const neg = (detectedSec && typeof detectedSec.neg === 'number') ? detectedSec.neg : defMark.neg;
              const partial = detectedSec && typeof detectedSec.partialMarking === 'boolean' ? detectedSec.partialMarking : defMark.partialMarking;
              maxMarks += pos;
              const bLabel = (detectedSec?.label) || shortSectionLabel(secKey) || it.type || 'MCQ';
              const bKey = `${bLabel}|${pos}|${neg}|${partial ? 1 : 0}`;
              if (!buckets.has(bKey)) buckets.set(bKey, { label: bLabel, pos, neg, partial, count: 0 });
              buckets.get(bKey).count++;
            });
            const schemeBadges = Array.from(buckets.values()).map((b) =>
              `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200/80 text-[9px] font-medium">${escapeHtml(b.label)} (${b.count}Q): +${b.pos}/−${b.neg}${b.partial ? ' Partial' : ''}</span>`
            ).join('');

            const displayTitle = subjVal && !g.name.toLowerCase().includes(subjVal.toLowerCase()) ? `${subjVal} — ${g.name}` : g.name;
            return `
              <div class="rounded-lg bg-white border ${missInGrp > 0 ? 'border-rose-300 ring-1 ring-rose-100' : 'border-emerald-200'} p-2 space-y-1">
                <div class="flex items-center justify-between gap-1.5">
                  <button type="button" data-mt-filter-grp="${escapeHtml(g.name)}" class="text-[11px] font-bold text-slate-800 hover:text-blue-600 truncate text-left" title="Click to filter staged cards to ${escapeHtml(g.name)}">${escapeHtml(displayTitle)}</button>
                  ${missInGrp > 0
                    ? `<button type="button" data-mt-fix-grp="${escapeHtml(g.name)}" class="px-1.5 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-700 border border-rose-200 text-[9px] font-bold shrink-0" title="Show missing-answer questions in ${escapeHtml(g.name)}">${missInGrp} No Answer</button>`
                    : `<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px] font-bold shrink-0">Ready ✓</span>`}
                </div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
                  <span class="font-semibold text-slate-700">${qRange}</span>
                  <span>• ${g.items.length} Qs</span>
                  <span>• ${pRange}</span>
                  <span>• ${durMin}m</span>
                  <span>• ${maxMarks} marks</span>
                </div>
                <div class="flex flex-wrap gap-1 pt-0.5">${schemeBadges}</div>
              </div>`;
          }).join('');

          listEl.querySelectorAll('[data-mt-fix-grp]').forEach((btn) => {
            btn.addEventListener('click', () => {
              state.stagedFilterTestGroup = btn.dataset.mtFixGrp;
              state.stagedFilterMissingOnly = true;
              renderStagedQueue();
              document.getElementById('staged-list')?.scrollTo({ top: 0, behavior: 'smooth' });
            });
          });
          listEl.querySelectorAll('[data-mt-filter-grp]').forEach((btn) => {
            btn.addEventListener('click', () => {
              state.stagedFilterTestGroup = btn.dataset.mtFilterGrp;
              state.stagedFilterMissingOnly = false;
              renderStagedQueue();
              document.getElementById('staged-list')?.scrollTo({ top: 0, behavior: 'smooth' });
            });
          });
        }
      } else {
        banner.classList.add('hidden');
        if (listEl) listEl.innerHTML = '';
      }

      // Update Save button label & visual state in Mock Test mode
      if (saveLbl && state.pdfSaveMode === 'test') {
        const isMulti = groups.length >= 2 && splitChk?.checked;
        const readyTestsCnt = isMulti ? groups.filter((g) => g.items.every(hasStagedAnswer)).length : (totalMissing === 0 && state.staged.length > 0 ? 1 : 0);
        const incompleteTestsCnt = isMulti ? (groups.length - readyTestsCnt) : (totalMissing > 0 ? 1 : 0);

        if (isMulti && readyTestsCnt > 0 && incompleteTestsCnt > 0) {
          saveLbl.textContent = `Save ${readyTestsCnt} Ready Mock Test${readyTestsCnt > 1 ? 's' : ''} (${incompleteTestsCnt} Incomplete Kept)`;
          if (saveBtn) {
            saveBtn.classList.remove('bg-amber-600', 'hover:bg-amber-700');
            saveBtn.classList.add('bg-blue-600', 'hover:bg-blue-700');
          }
        } else if (readyTestsCnt === 0 && totalMissing > 0 && state.staged.length > 0) {
          saveLbl.textContent = `Fix ${totalMissing} Missing Key${totalMissing > 1 ? 's' : ''} to Save Mock Test`;
          if (saveBtn) {
            saveBtn.classList.remove('bg-blue-600', 'hover:bg-blue-700');
            saveBtn.classList.add('bg-amber-600', 'hover:bg-amber-700');
          }
        } else {
          saveLbl.textContent = isMulti
            ? `Save All ${groups.length} Separate Mock Tests`
            : 'Save as Mock Test';
          if (saveBtn) {
            saveBtn.classList.remove('bg-amber-600', 'hover:bg-amber-700');
            saveBtn.classList.add('bg-blue-600', 'hover:bg-blue-700');
          }
        }
      } else if (saveBtn) {
        saveBtn.classList.remove('bg-amber-600', 'hover:bg-amber-700');
        saveBtn.classList.add('bg-blue-600', 'hover:bg-blue-700');
      }
    }

    function renderPdfTestSectionSchemes() {
      const wrap = document.getElementById('pdf-test-section-schemes-wrap');
      const list = document.getElementById('pdf-test-section-schemes-list');
      if (!wrap || !list) return;
      state.detectedTestMeta = state.detectedTestMeta || { sectionSchemes: {} };
      state.detectedTestMeta.sectionSchemes = state.detectedTestMeta.sectionSchemes || {};
      const schemes = state.detectedTestMeta.sectionSchemes;
      const defPos = parseFloat(document.getElementById('pdf-test-pos')?.value) || 4;
      const defNeg = Math.max(0, parseFloat(document.getElementById('pdf-test-neg')?.value) || 0);

      // Collect all sections from both PDF scan and currently staged questions
      const secOrder = [];
      const secCounts = {};
      (state.staged || []).forEach((it) => {
        const ns = normalizeSectionName(it.section) || it.section || '';
        if (!ns) return;
        if (!secOrder.includes(ns)) secOrder.push(ns);
        secCounts[ns] = (secCounts[ns] || 0) + 1;
        if (!schemes[ns]) {
          schemes[ns] = { label: shortSectionLabel(ns) || ns, pos: defPos, neg: it.type === 'Numerical' ? 0 : defNeg, maxMarks: 0 };
        }
      });
      // Only include PDF-scanned schemes with 0 staged questions when nothing is staged yet
      if ((state.staged || []).length === 0) {
        Object.keys(schemes).forEach((ns) => {
          if (!secOrder.includes(ns)) secOrder.push(ns);
        });
      }
      const romanRank = (s) => {
        const m = String(s || '').match(/(?:SECTION|SEC)[\s\-]*([IVX]+|\d+)/i);
        if (!m) return 999;
        const tok = m[1].toUpperCase();
        const map = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 };
        return map[tok] || parseInt(tok, 10) || 999;
      };
      secOrder.sort((a, b) => romanRank(a) - romanRank(b) || a.localeCompare(b));

      if (secOrder.length === 0) {
        wrap.classList.add('hidden');
        list.innerHTML = '';
        return;
      }
      wrap.classList.remove('hidden');
      list.innerHTML = secOrder.map((ns) => {
        const sc = schemes[ns] || { label: shortSectionLabel(ns) || ns, pos: defPos, neg: defNeg };
        const pVal = (typeof sc.pos === 'number' && !Number.isNaN(sc.pos)) ? sc.pos : defPos;
        const nVal = (typeof sc.neg === 'number' && !Number.isNaN(sc.neg)) ? sc.neg : defNeg;
        sc.pos = pVal;
        sc.neg = nVal;
        schemes[ns] = sc;
        const qCnt = secCounts[ns] || 0;
        return `
          <div class="flex items-center justify-between gap-2 bg-slate-50 rounded-md px-2 py-1 border border-slate-200/80">
            <div class="min-w-0 flex-1">
              <p class="text-[11px] font-semibold text-slate-800 truncate">${escapeHtml(sc.label || shortSectionLabel(ns) || ns)}${qCnt ? ` <span class="text-slate-400 font-normal">(${qCnt} Q)</span>` : ''}</p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <span class="text-[10px] font-bold text-emerald-700">+</span>
              <input type="number" step="0.25" min="0.25" value="${pVal}" data-sec-scheme-pos="${escapeHtml(ns)}" class="w-12 px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-mono text-center" />
              <span class="text-[10px] font-bold text-rose-600 ml-1">−</span>
              <input type="number" step="0.25" min="0" value="${nVal}" data-sec-scheme-neg="${escapeHtml(ns)}" class="w-12 px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-mono text-center" />
            </div>
          </div>`;
      }).join('');

      list.querySelectorAll('[data-sec-scheme-pos]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const k = inp.dataset.secSchemePos;
          const v = parseFloat(inp.value);
          if (schemes[k] && !Number.isNaN(v)) schemes[k].pos = v;
        });
      });
      list.querySelectorAll('[data-sec-scheme-neg]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const k = inp.dataset.secSchemeNeg;
          const v = parseFloat(inp.value);
          if (schemes[k] && !Number.isNaN(v)) schemes[k].neg = Math.max(0, v);
        });
      });
    }

    async function loadPdfBytesIntoSlot(uint8Bytes, fileName, docKey) {
      const slot = state.docs[docKey];
      const copyForPdfJs = uint8Bytes.slice(0);
      const copyForStorage = uint8Bytes.slice(0);
      const pdfDoc = await window.pdfjsLib.getDocument({ data: copyForPdfJs }).promise;
      slot.name = fileName;
      slot.pdfDoc = pdfDoc;
      slot.imageLoaded = null;
      slot.pageCount = pdfDoc.numPages;
      slot.rawBytes = copyForStorage;
      slot.localOcrApplied = false;
      const prevPdfId = slot.dbPdfId || '';
      slot.dbPdfId = await savePdfToDB(docKey, fileName, 'application/pdf', copyForStorage);
      if (prevPdfId && prevPdfId !== slot.dbPdfId && typeof pruneOrphanedPdfs === 'function') {
        pruneOrphanedPdfs().catch(() => {});
      }

      if (docKey === 'questions') {
        // Auto-reset staged crops, previous Solutions PDF, lines & form on every new Questions PDF
        state.staged = [];
        clearSolutionsPdfSlot();
        document.getElementById('pat-pages').value = `1-${pdfDoc.numPages}`;
        document.getElementById('ai-pages-range').value = `1-${pdfDoc.numPages}`;
        document.getElementById('crop-next-qnum').value = '1';
        const bookTog = document.getElementById('pdf-to-book-toggle');
        if (bookTog) bookTog.checked = false;
        document.getElementById('pdf-to-book-options')?.classList.add('hidden');
        const bookName = document.getElementById('pdf-to-book-name');
        if (bookName) bookName.value = '';
        const folderSel = document.getElementById('pdf-test-folder-select');
        if (folderSel) folderSel.value = '__auto__';
        resetLineState();
        resetQuestionForm(false);
        setRightTab('staged');
        // Refresh Default Category Path cleanly for every new Questions PDF
        let sampleHdr = '';
        try {
          for (let sp = 1; sp <= Math.min(2, pdfDoc.numPages); sp++) {
            const pg = await pdfDoc.getPage(sp);
            const tc = await pg.getTextContent();
            sampleHdr += ' ' + tc.items.slice(0, 45).map((i) => i.str).join(' ');
          }
        } catch {}
        const recTest = detectRecommendedTestCategory(fileName, sampleHdr);
        const meta = recTest.meta;
        const autoBookMeta = window.detectChemConsolidateMeta?.(fileName, sampleHdr) || window.detectEdunitiMeta?.(fileName, sampleHdr) || null;
        document.getElementById('batch-cat-0').value = autoBookMeta?.subject || meta.subject || '';
        document.getElementById('batch-cat-1').value = autoBookMeta?.chapter || meta.canonicalChapter || meta.chapter || '';
        document.getElementById('batch-cat-2').value = autoBookMeta?.bookName || meta.moduleType || '';
        document.getElementById('batch-cat-3').value = autoBookMeta?.collection || autoBookMeta?.defaultBlock || '';
        if (autoBookMeta?.bookName && bookTog) {
          bookTog.checked = true;
          document.getElementById('pdf-to-book-options')?.classList.remove('hidden');
          if (typeof populatePdfToBookSelect === 'function') populatePdfToBookSelect();
          const targetSel = document.getElementById('pdf-to-book-target');
          const existingBk = (state.folders || []).find((f) => !f.parentId && f.isBook && String(f.name || '').trim().toLowerCase() === autoBookMeta.bookName.toLowerCase());
          if (targetSel && existingBk) {
            targetSel.value = existingBk.id;
            if (bookName) bookName.value = '';
          } else {
            if (targetSel) targetSel.value = '__new__';
            if (bookName) bookName.value = autoBookMeta.bookName;
          }
        }
        const testCatSel = document.getElementById('pdf-test-cat');
        if (testCatSel) {
          testCatSel.value = recTest.testCat;
          delete testCatSel.dataset.userEdited;
        }
        if (typeof populatePdfTestFolderSelect === 'function') populatePdfTestFolderSelect();
      } else {
        document.getElementById('sol-pages-range').value = `1-${pdfDoc.numPages}`;
        document.getElementById('sol-modal-loaded-name').textContent = `(${fileName} • ${pdfDoc.numPages}p)`;
      }
      if (docKey === 'questions') {
        renderAllVisibleOverlays();
        renderStagedQueue();
      }
      updateDocSwitcherUI();
    }

    function clearSolutionsPdfSlot() {
      const sol = state.docs.solutions;
      sol.pdfDoc = null;
      sol.imageLoaded = null;
      sol.name = '';
      sol.pageCount = 0;
      sol.rawBytes = null;
      const prevSolPdfId = sol.dbPdfId || '';
      sol.dbPdfId = '';
      if (prevSolPdfId && typeof pruneOrphanedPdfs === 'function') {
        pruneOrphanedPdfs().catch(() => {});
      }
      const solRange = document.getElementById('sol-pages-range');
      if (solRange) solRange.value = '';
      const solName = document.getElementById('sol-modal-loaded-name');
      if (solName) solName.textContent = '';
      const solInput = document.getElementById('sol-pdf-input');
      if (solInput) solInput.value = '';
      if (state.activeDocKey === 'solutions') {
        state.activeDocKey = 'questions';
      }
      updateDocSwitcherUI();
    }

    async function initSplicerFromBytes(uint8Bytes, fileName) {
      if (!window.pdfjsLib) { showToast('PDF engine still loading...', 'error'); return; }
      const copyForPdfJs = uint8Bytes.slice(0);
      const pdfDoc = await window.pdfjsLib.getDocument({ data: copyForPdfJs }).promise;
      splicerState.name = fileName;
      splicerState.rawBytes = uint8Bytes.slice(0);
      splicerState.pdfDoc = pdfDoc;
      splicerState.pageCount = pdfDoc.numPages;

      document.getElementById('splicer-file-badge').textContent = `${fileName} (${pdfDoc.numPages}p)`;
      document.getElementById('splicer-doc-meta').textContent = `Loaded "${fileName}" • ${pdfDoc.numPages} total page(s)`;

      const defaultSplit = pdfDoc.numPages > 1 ? Math.max(1, pdfDoc.numPages - 1) : 1;
      const slider = document.getElementById('splicer-split-slider');
      const numInp = document.getElementById('splicer-split-num');
      slider.min = '1';
      slider.max = String(Math.max(1, pdfDoc.numPages - 1));
      slider.value = String(defaultSplit);
      numInp.min = '1';
      numInp.max = String(Math.max(1, pdfDoc.numPages - 1));
      numInp.value = String(defaultSplit);

      document.getElementById('splicer-empty').classList.add('hidden');
      document.getElementById('splicer-preview-grid').classList.remove('hidden');
      document.getElementById('splicer-apply-btn').disabled = false;

      applySplicerSplitPoint(defaultSplit);
    }

    function applySplicerSplitPoint(splitPage) {
      if (!splicerState.pdfDoc) return;
      const total = splicerState.pageCount;
      const clamped = Math.max(1, Math.min(total > 1 ? total - 1 : 1, parseInt(splitPage, 10) || 1));
      document.getElementById('splicer-split-slider').value = String(clamped);
      document.getElementById('splicer-split-num').value = String(clamped);
      document.getElementById('splicer-split-label').textContent = `After p.${clamped}`;
      document.getElementById('splicer-q-range').value = clamped === 1 ? '1' : `1-${clamped}`;
      document.getElementById('splicer-s-range').value = total > clamped ? (clamped + 1 === total ? `${total}` : `${clamped + 1}-${total}`) : '';
      updateSplicerRangesAndPreviews(true);
    }

    async function renderSplicerHalf(side) {
      const pages = side === 'q' ? splicerState.qPages : splicerState.sPages;
      const idx = side === 'q' ? splicerState.qIdx : splicerState.sIdx;
      const canvas = document.getElementById(`splicer-${side}-canvas`);
      const emptyEl = document.getElementById(`splicer-${side}-empty`);
      const countEl = document.getElementById(`splicer-${side}-count`);
      const posEl = document.getElementById(`splicer-${side}-pos`);
      const prevBtn = document.getElementById(`splicer-${side}-prev`);
      const nextBtn = document.getElementById(`splicer-${side}-next`);
      const pillsEl = document.getElementById(`splicer-${side}-pills`);

      countEl.textContent = `${pages.length}p`;
      if (pages.length === 0 || !splicerState.pdfDoc) {
        canvas.classList.add('hidden');
        emptyEl.classList.remove('hidden');
        posEl.textContent = '0/0';
        prevBtn.disabled = true;
        nextBtn.disabled = true;
        pillsEl.innerHTML = '';
        return;
      }

      canvas.classList.remove('hidden');
      emptyEl.classList.add('hidden');
      const safeIdx = Math.max(0, Math.min(pages.length - 1, idx));
      if (side === 'q') splicerState.qIdx = safeIdx; else splicerState.sIdx = safeIdx;
      const origPageNum = pages[safeIdx];

      posEl.textContent = `${safeIdx + 1}/${pages.length} (p.${origPageNum})`;
      prevBtn.disabled = safeIdx <= 0;
      nextBtn.disabled = safeIdx >= pages.length - 1;

      const activeClass = side === 'q' ? 'bg-blue-600 text-white border-blue-600' : 'bg-emerald-600 text-white border-emerald-600';
      pillsEl.innerHTML = pages.map((pNum, i) => `
        <button type="button" data-splicer-pill="${side}" data-idx="${i}" class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold border transition ${i === safeIdx ? activeClass : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}">p.${pNum}</button>
      `).join('');

      const page = await splicerState.pdfDoc.getPage(origPageNum);
      const vp = page.getViewport({ scale: 0.72 });
      canvas.width = vp.width;
      canvas.height = vp.height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    }

    async function updateSplicerRangesAndPreviews(jumpToBoundary = false) {
      if (!splicerState.pdfDoc) return;
      const qStr = document.getElementById('splicer-q-range').value.trim();
      const sStr = document.getElementById('splicer-s-range').value.trim();
      splicerState.qPages = qStr ? parsePageRange(qStr, splicerState.pageCount) : [];
      splicerState.sPages = sStr ? parsePageRange(sStr, splicerState.pageCount) : [];
      if (jumpToBoundary) {
        // Show the LAST page of Questions and FIRST page of Solutions so the user immediately verifies the split boundary!
        splicerState.qIdx = Math.max(0, splicerState.qPages.length - 1);
        splicerState.sIdx = 0;
      } else {
        splicerState.qIdx = Math.min(splicerState.qIdx, Math.max(0, splicerState.qPages.length - 1));
        splicerState.sIdx = Math.min(splicerState.sIdx, Math.max(0, splicerState.sPages.length - 1));
      }
      await Promise.all([renderSplicerHalf('q'), renderSplicerHalf('s')]);
    }

    async function openPdfSplicerModal() {
      document.getElementById('splicer-status-msg').classList.add('hidden');
      document.getElementById('pdf-splicer-modal').classList.remove('hidden');
      if (window.lucide) lucide.createIcons();

      // Auto-load currently open Questions PDF (or Solutions PDF) if available
      if (!splicerState.pdfDoc) {
        const candidate = state.docs.questions.pdfDoc ? state.docs.questions : (state.docs.solutions.pdfDoc ? state.docs.solutions : null);
        if (candidate) {
          let bytes = candidate.rawBytes;
          if (!bytes && candidate.dbPdfId) {
            const rec = await idbGet('pdfs', candidate.dbPdfId);
            if (rec && rec.data instanceof Uint8Array) bytes = rec.data;
          }
          if (bytes) {
            await initSplicerFromBytes(bytes, candidate.name || 'Combined.pdf');
          }
        }
      }
    }

    async function applyPdfSplice() {
      const statusEl = document.getElementById('splicer-status-msg');
      statusEl.classList.add('hidden');
      if (!splicerState.rawBytes || !splicerState.pdfDoc) {
        showToast('Choose a combined PDF to splice first.', 'error');
        return;
      }
      if (!window.PDFLib) {
        statusEl.className = 'rounded-lg p-2.5 text-xs bg-rose-50 text-rose-700 border border-rose-200';
        statusEl.textContent = 'PDF splitting library is still loading. Please try again in a moment.';
        statusEl.classList.remove('hidden');
        return;
      }
      if (splicerState.qPages.length === 0 && splicerState.sPages.length === 0) {
        statusEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200';
        statusEl.textContent = 'Specify at least one valid page in Questions Pages or Solutions Pages.';
        statusEl.classList.remove('hidden');
        return;
      }

      const btn = document.getElementById('splicer-apply-btn');
      btn.disabled = true;
      statusEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200';
      statusEl.textContent = 'Splicing PDF into separate Questions & Solutions files...';
      statusEl.classList.remove('hidden');

      try {
        const srcDoc = await window.PDFLib.PDFDocument.load(splicerState.rawBytes);
        const baseName = splicerState.name.replace(/\.pdf$/i, '') || 'Document';

        if (splicerState.qPages.length > 0) {
          const qPdf = await window.PDFLib.PDFDocument.create();
          const copiedQ = await qPdf.copyPages(srcDoc, splicerState.qPages.map((p) => p - 1));
          copiedQ.forEach((p) => qPdf.addPage(p));
          const qBytes = await qPdf.save();
          await loadPdfBytesIntoSlot(new Uint8Array(qBytes), `${baseName}_Questions.pdf`, 'questions');
        }

        if (splicerState.sPages.length > 0) {
          const sPdf = await window.PDFLib.PDFDocument.create();
          const copiedS = await sPdf.copyPages(srcDoc, splicerState.sPages.map((p) => p - 1));
          copiedS.forEach((p) => sPdf.addPage(p));
          const sBytes = await sPdf.save();
          await loadPdfBytesIntoSlot(new Uint8Array(sBytes), `${baseName}_Solutions.pdf`, 'solutions');
        }

        await switchActiveDoc(splicerState.qPages.length > 0 ? 'questions' : 'solutions');
        document.getElementById('pdf-splicer-modal').classList.add('hidden');
        showToast(`Spliced PDF: ${splicerState.qPages.length}p Questions + ${splicerState.sPages.length}p Solutions loaded!`);
      } catch (err) {
        statusEl.className = 'rounded-lg p-2.5 text-xs bg-rose-50 text-rose-700 border border-rose-200';
        statusEl.textContent = `Could not splice PDF: ${err.message}`;
      } finally {
        btn.disabled = false;
      }
    }
