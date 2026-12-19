    // ==================== VIEW 3: PRACTICE STUDIO (LOBBY -> GUIDED SOLVER) ====================
    function initPracticeSession() {
      // Opens the Practice Hub lobby instead of throwing the user straight into a question!
      clearInterval(state.practiceTimerId);
      document.getElementById('practice-solver-view').classList.add('hidden');
      document.getElementById('practice-hub-view').classList.remove('hidden');
      renderPracticeHub();
    }

    function renderPracticeHub() {
      document.querySelectorAll('.prac-hub-tab').forEach((btn) => {
        const active = btn.dataset.pracTab === state.pracHubTab;
        btn.className = active
          ? 'prac-hub-tab px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold bg-blue-600 text-white shadow-xs transition'
          : 'prac-hub-tab px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition';
      });

      document.getElementById('prac-hub-subjects').classList.toggle('hidden', state.pracHubTab !== 'subjects');
      document.getElementById('prac-hub-books').classList.toggle('hidden', state.pracHubTab !== 'books');
      document.getElementById('prac-hub-custom').classList.toggle('hidden', state.pracHubTab !== 'custom');

      if (state.pracHubTab === 'subjects') renderPracticeHubSubjects();
      else if (state.pracHubTab === 'books') renderPracticeHubBooks();
      else updatePracticeCustomCount();

      if (window.lucide) lucide.createIcons();
    }

    function renderPracticeHubSubjects() {
      const container = document.getElementById('prac-hub-subjects');
      const subj = state.pracOpenSubject;

      if (!subj) {
        const subjects = getOrderedSubjects([
          ...getUniqueValues('subject'),
          ...state.hierFolders.map((f) => f.subject).filter(Boolean)
        ]);
        container.innerHTML = `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            ${subjects.map((s) => {
              const qs = state.questions.filter((q) => (q.subject || 'General') === s);
              const st = computeGroupStats(qs);
              const sty = getSubjectStyle(s);
              return `
                <div class="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 p-5 shadow-xs hover:shadow-md transition cursor-pointer flex flex-col justify-between gap-4" data-prac-open-subj="${escapeHtml(s)}">
                  <div class="flex items-start gap-3">
                    <div class="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-2xl shrink-0">${sty.icon}</div>
                    <div>
                      <h3 class="font-bold text-slate-900 text-base">${escapeHtml(s)}</h3>
                      <p class="text-xs text-slate-500 mt-0.5">Chapter-wise Questions with Solutions</p>
                    </div>
                  </div>
                  <div class="space-y-2">
                    <div class="flex items-center justify-between text-xs">
                      <div class="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden mr-3">
                        <div class="h-full bg-blue-600 rounded-full" style="width:${st.pctSolved}%"></div>
                      </div>
                      <span class="text-slate-500 font-medium">${st.pctSolved}% completed</span>
                    </div>
                    <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-600">
                      <span>Choose chapter (${st.total} Qs)</span>
                      <span>→</span>
                    </div>
                  </div>
                </div>`;
            }).join('')}
          </div>`;
        return;
      }

      const subjQs = state.questions.filter((q) => (q.subject || 'General') === subj);
      const chap = state.pracOpenChapter;
      const mod = state.pracOpenModule;

      const pracCrumbBar = (items, pracLabel, pracCount) => `
        <div class="hier-crumb-bar bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div class="hier-crumb-trail flex items-center gap-1.5 flex-wrap text-xs">
            <button type="button" data-prac-nav="root" class="font-semibold text-blue-600 hover:underline">All Subjects</button>
            ${items.map((c, idx) => `<span class="text-slate-300">›</span><button type="button" data-prac-nav="${c.nav}" class="font-bold ${idx === items.length - 1 ? 'text-slate-900' : 'text-blue-600 hover:underline'}">${escapeHtml(c.label)}</button>`).join('')}
          </div>
          <button type="button" id="prac-hier-start-btn" class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs whitespace-nowrap">Practice ${escapeHtml(pracLabel)} (${pracCount}) →</button>
        </div>`;

      const renderPracQuestionGrid = (rawList, titleLabel, sectionTitle) => {
        const sortedList = sortAndFilterQuestions(rawList, 'prac');
        if (sortedList.some((q) => !q.imageDataUrl && (q._isLightStub || (!q._missingImageInDb && !String(q.text || '').trim()))) && typeof scheduleHydrateVisibleBankImages === 'function') {
          scheduleHydrateVisibleBankImages();
        }
        return `
          <div class="space-y-2.5 pt-2 border-t border-slate-200">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-bold uppercase tracking-wider text-slate-500">${escapeHtml(sectionTitle)} (${sortedList.length})</p>
              <button type="button" data-prac-start-direct="1" class="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">Practice These (${sortedList.length}) →</button>
            </div>
            ${renderSortFilterBarHtml('prac', rawList.length, sortedList.length)}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              ${sortedList.map((q, idx) => `
                <div data-prac-jump-idx="${idx}" data-prac-qid="${escapeHtml(q.id)}" title="Click to solve • Hold right-click to open Question PDF page" class="bg-white rounded-xl border border-slate-200 hover:border-blue-400 p-3 shadow-xs hover:shadow-sm transition cursor-pointer flex flex-col gap-2">
                  <div class="flex items-center justify-between gap-2 text-[11px]">
                    <div class="flex items-center gap-1.5">
                      <span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">Q${idx + 1}</span>
                      <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">${escapeHtml(q.type || 'MCQ')}</span>
                      <span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-medium">${escapeHtml(q.difficulty || 'Medium')}</span>
                    </div>
                    <span class="text-blue-600 font-semibold">Solve →</span>
                  </div>
                  ${q.imageDataUrl
                    ? `<img src="${q.imageDataUrl}" alt="Q${idx + 1}" class="max-w-full max-h-32 h-auto rounded border border-slate-200 bg-white object-contain" />`
                    : ((q._isLightStub || (!q._missingImageInDb && !String(q.text || '').trim()))
                        ? `<div data-lazy-qimg="${escapeHtml(q.id)}" data-lazy-class="max-w-full max-h-32 h-auto rounded border border-slate-200 bg-white object-contain" class="h-20 rounded border border-slate-200 bg-slate-50 animate-pulse flex items-center justify-center text-[11px] text-slate-400">Loading question image...</div>`
                        : (q._missingImageInDb && !String(q.text || '').trim() && typeof renderMissingQImageFallbackHtml === 'function' ? renderMissingQImageFallbackHtml(q) : ''))}
                  ${q.text ? `<p class="text-xs text-slate-700 line-clamp-2">${escapeHtml(q.text)}</p>` : ''}
                </div>`).join('')}
              ${sortedList.length === 0 ? '<div class="col-span-full bg-white rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">No questions match this filter.</div>' : ''}
            </div>
          </div>`;
      };

      const bindPracDirectGrid = (rawList, titleLabel) => {
        const sortedList = sortAndFilterQuestions(rawList, 'prac');
        const directBtn = container.querySelector('[data-prac-start-direct]');
        if (directBtn) directBtn.addEventListener('click', () => startPracticeWithList(sortedList, titleLabel));
        container.querySelectorAll('[data-prac-jump-idx]').forEach((card) => {
          card.addEventListener('click', async (ev) => {
            const recBtn = ev.target.closest('[data-recover-qimg]');
            if (recBtn) {
              ev.stopPropagation();
              const qid = recBtn.dataset.recoverQimg;
              const qObj = getQuestionByIdFast(qid);
              if (qObj && typeof window.recoverMissingQuestionImagesFromStoredPdfs === 'function') {
                recBtn.disabled = true;
                recBtn.textContent = 'Recovering...';
                const res = await window.recoverMissingQuestionImagesFromStoredPdfs([qObj]);
                if (res.recovered > 0) {
                  showToast('Recovered question image from stored PDF!', 'success');
                  renderPracticeHubSubjects();
                } else {
                  recBtn.disabled = false;
                  recBtn.textContent = 'Recover from PDF';
                  showToast('Could not auto-recover — open question to re-crop.', 'info');
                }
              }
              return;
            }
            const idx = parseInt(card.dataset.pracJumpIdx, 10) || 0;
            startPracticeWithList(sortedList, titleLabel, false, idx);
          });
        });
      };

      // Level 1: Chapters (ABOVE Module / GRP / SQB / RACE) + direct subject questions
      if (!chap) {
        const extraChapters = Array.from(new Set([
          ...Object.keys(state.categories?.tree?.[subj] || {}),
          ...subjQs.map((q) => q.topic).filter(Boolean),
          ...state.hierFolders.filter((f) => f.level === 'chapter' && f.subject === subj).map((f) => f.topic)
        ]));
        const sections = getSubjectChapterSections(subj, extraChapters).filter((s) => s.chapters.length > 0);
        const directSubjQs = subjQs.filter((q) => !q.topic);
        const renderPracChapCard = (ch) => {
          const chQs = subjQs.filter((q) => (q.topic || '') === ch);
          const st = computeGroupStats(chQs);
          const modList = Array.from(new Set(chQs.map((q) => q.module).filter(Boolean))).sort();
          return `
            <div class="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 p-4 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-3" ${hfCardAttrs('chapter', subj, ch, '', '')}>
              <div class="cursor-pointer flex items-start gap-2.5" data-prac-open-ch="${escapeHtml(ch)}">
                <span class="text-2xl">📘</span>
                <div class="min-w-0">
                  <h3 class="font-bold text-slate-900 text-sm truncate">${escapeHtml(ch)}</h3>
                  <p class="text-[11px] text-slate-500 mt-0.5">${st.total} Qs${modList.length ? ` • ${modList.join(', ')}` : ''}</p>
                </div>
              </div>
              <div class="space-y-2">
                <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-blue-600 rounded-full" style="width:${st.pctSolved}%"></div></div>
                <div class="flex items-center gap-2">
                  <button type="button" data-prac-open-ch="${escapeHtml(ch)}" class="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition">Open Folders (${modList.length}) →</button>
                  <button type="button" data-prac-go-ch="${escapeHtml(ch)}" class="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white text-xs font-semibold transition">Practice</button>
                </div>
              </div>
            </div>`;
        };
        container.innerHTML = `
          ${renderSubjectHeaderBanner(subj, subjQs, 'data-prac-nav="root"', 'prac-subj-start-all')}
          <div class="space-y-5">
            ${sections.map((sec) => `
              <div class="space-y-2.5">
                <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500">${escapeHtml(sec.name)} <span class="font-semibold text-slate-400">(${sec.chapters.length})</span></p>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  ${sec.chapters.map(renderPracChapCard).join('')}
                </div>
              </div>`).join('')}
            ${directSubjQs.length > 0 ? renderPracQuestionGrid(directSubjQs, subj, `Questions in ${subj}`) : ''}
          </div>`;
        document.getElementById('prac-subj-start-all').addEventListener('click', () => startPracticeWithList(sortAndFilterQuestions(subjQs, 'prac'), subj));
        container.querySelectorAll('[data-prac-open-ch]').forEach((el) => el.addEventListener('click', () => {
          state.pracOpenChapter = el.dataset.pracOpenCh; state.pracOpenModule = ''; renderPracticeHubSubjects();
        }));
        container.querySelectorAll('[data-prac-go-ch]').forEach((el) => el.addEventListener('click', () => {
          const ch = el.dataset.pracGoCh;
          startPracticeWithList(sortAndFilterQuestions(subjQs.filter((q) => (q.topic || '') === ch), 'prac'), `${subj} › ${ch}`);
        }));
        if (directSubjQs.length > 0) bindPracDirectGrid(directSubjQs, subj);
        bindSortFilterBar(container, 'prac', renderPracticeHubSubjects);
        return;
      }

      const chapQs = subjQs.filter((q) => (q.topic || '') === chap);

      // Level 2: Module / GRP / SQB / RACE inside Chapter ABOVE direct chapter questions
      if (!mod) {
        const modules = Array.from(new Set([
          ...chapQs.map((q) => q.module).filter(Boolean),
          ...state.hierFolders.filter((f) => f.level === 'module' && f.subject === subj && f.topic === chap).map((f) => f.module)
        ])).sort();
        const directChapQs = chapQs.filter((q) => !q.module);
        container.innerHTML = `
          ${pracCrumbBar([{ label: subj, nav: 'subj' }, { label: chap, nav: 'chap' }], chap, chapQs.length)}
          <div class="space-y-4">
            ${modules.length > 0 ? `
              <div>
                <p class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">Folders in ${escapeHtml(chap)} (Module / GRP / SQB / RACE)</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  ${modules.map((m) => {
                    const mQs = chapQs.filter((q) => (q.module || '') === m);
                    const st = computeGroupStats(mQs);
                    const exList = Array.from(new Set(mQs.map((q) => q.exercise).filter(Boolean)));
                    return `
                      <div class="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 p-4 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-3" ${hfCardAttrs('module', subj, chap, m, '')}>
                        <div class="flex items-start gap-2.5 cursor-pointer" data-prac-open-mod="${escapeHtml(m)}">
                          <span class="text-xl">📁</span>
                          <div class="min-w-0">
                            <h3 class="font-bold text-slate-900 text-sm truncate">${escapeHtml(m)}</h3>
                            <p class="text-[11px] text-slate-500 mt-0.5">${st.total} Qs • ${st.solved} solved${exList.length > 0 ? ` • ${exList.join(', ')}` : ''}</p>
                          </div>
                        </div>
                        <div class="space-y-2">
                          <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-emerald-500 rounded-full" style="width:${st.pctSolved}%"></div></div>
                          <div class="flex items-center gap-2">
                            <button type="button" data-prac-open-mod="${escapeHtml(m)}" class="flex-1 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition">${exList.length > 0 ? `Open (${exList.length} sub-folders) →` : 'Browse Qs →'}</button>
                            <button type="button" data-prac-start-mod="${escapeHtml(m)}" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition">Practice →</button>
                          </div>
                        </div>
                      </div>`;
                  }).join('')}
                </div>
              </div>` : ''}
            ${directChapQs.length > 0 ? renderPracQuestionGrid(directChapQs, `${subj} › ${chap}`, `Questions in ${chap}`) : ''}
          </div>`;
        document.getElementById('prac-hier-start-btn').addEventListener('click', () => startPracticeWithList(sortAndFilterQuestions(chapQs, 'prac'), `${subj} › ${chap}`));
        container.querySelectorAll('[data-prac-open-mod]').forEach((btn) => btn.addEventListener('click', () => {
          state.pracOpenModule = btn.dataset.pracOpenMod; renderPracticeHubSubjects();
        }));
        container.querySelectorAll('[data-prac-start-mod]').forEach((btn) => btn.addEventListener('click', () => {
          const m = btn.dataset.pracStartMod;
          startPracticeWithList(sortAndFilterQuestions(chapQs.filter((q) => (q.module || '') === m), 'prac'), `${subj} › ${chap} › ${m}`);
        }));
        if (directChapQs.length > 0) bindPracDirectGrid(directChapQs, `${subj} › ${chap}`);
        bindSortFilterBar(container, 'prac', renderPracticeHubSubjects);
        return;
      }

      // Level 3: Sub-folders / Exercises ABOVE direct questions in this Module/GRP
      const modQs = chapQs.filter((q) => (q.module || '') === mod);
      const exercises = Array.from(new Set([
        ...modQs.map((q) => q.exercise).filter(Boolean),
        ...state.hierFolders.filter((f) => f.level === 'exercise' && f.subject === subj && f.topic === chap && f.module === mod).map((f) => f.exercise)
      ])).sort();
      const directModQs = modQs.filter((q) => !q.exercise);

      container.innerHTML = `
        ${pracCrumbBar([{ label: subj, nav: 'subj' }, { label: chap, nav: 'chap' }, { label: mod, nav: 'mod' }], mod, modQs.length)}
        <div class="space-y-4">
          ${exercises.length > 0 ? `
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">Exercise Sub-folders</p>
              <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
                ${exercises.map((exName) => {
                  const exQs = modQs.filter((q) => (q.exercise || '') === exName);
                  const st = computeGroupStats(exQs);
                  return `
                    <div class="bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 p-4 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-3" ${hfCardAttrs('exercise', subj, chap, mod, exName)}>
                      <div class="flex items-center justify-between gap-2">
                        <span class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-xs border border-indigo-100">📂 ${escapeHtml(exName)}</span>
                        <span class="text-[11px] font-semibold text-slate-500">${st.total} Qs</span>
                      </div>
                      <div class="space-y-2">
                        <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-indigo-600 rounded-full" style="width:${st.pctSolved}%"></div></div>
                        <button type="button" data-prac-go-ex="${escapeHtml(exName)}" class="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition">
                          Practice ${escapeHtml(exName)} →
                        </button>
                      </div>
                    </div>`;
                }).join('')}
              </div>
            </div>` : ''}
          ${directModQs.length > 0 ? renderPracQuestionGrid(directModQs, `${subj} › ${chap} › ${mod}`, `Questions in ${mod}`) : ''}
        </div>`;
      document.getElementById('prac-hier-start-btn').addEventListener('click', () => startPracticeWithList(sortAndFilterQuestions(modQs, 'prac'), `${subj} › ${chap} › ${mod}`));
      container.querySelectorAll('[data-prac-go-ex]').forEach((btn) => btn.addEventListener('click', () => {
        const exName = btn.dataset.pracGoEx;
        startPracticeWithList(sortAndFilterQuestions(modQs.filter((q) => (q.exercise || '') === exName), 'prac'), `${subj} › ${chap} › ${mod} › ${exName}`);
      }));
      if (directModQs.length > 0) bindPracDirectGrid(directModQs, `${subj} › ${chap} › ${mod}`);
      bindSortFilterBar(container, 'prac', renderPracticeHubSubjects);
    }

    function renderPracticeHubBooks() {
      const container = document.getElementById('prac-hub-books');
      const curId = state.pracOpenFolderId;
      const items = state.folders.filter((f) => (f.parentId || '') === curId);
      const crumbs = curId ? buildFolderBreadcrumbs(curId) : [];

      container.innerHTML = `
        ${curId ? `
          <div class="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 flex-wrap text-xs">
              <button type="button" data-open-folder="" data-folder-ctx="practice" class="font-semibold text-blue-600 hover:underline">All Books</button>
              ${crumbs.map((c) => `<span class="text-slate-300">›</span><button type="button" data-open-folder="${escapeHtml(c.id)}" data-folder-ctx="practice" class="font-bold ${c.id === curId ? 'text-slate-900' : 'text-blue-600 hover:underline'}">${escapeHtml(c.icon || '')} ${escapeHtml(c.name)}</button>`).join('')}
            </div>
            <button type="button" data-prac-folder="${escapeHtml(curId)}" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">Practice All Here →</button>
          </div>` : ''}
        ${curId ? '<div id="prac-book-dual-axis-slot" class="mt-3"></div>' : ''}
        ${(items.length > 0 || !curId) ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 ${curId ? 'mt-4' : ''}">
            ${items.map((f) => renderBookCardHtml(f, 'practice')).join('')}
            ${items.length === 0 ? '<div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">No books or subfolders here. Create Books &amp; Folders in the <strong>Question Bank</strong> tab!</div>' : ''}
          </div>` : ''}`;
      if (curId && typeof window.mountBookDualAxisFilterUI === 'function') {
        const curFolder = state.folders.find((f) => f.id === curId);
        if (curFolder) {
          window.mountBookDualAxisFilterUI(document.getElementById('prac-book-dual-axis-slot'), curFolder, getQuestionsInFolder(curId, true), 'practice');
        }
      }
    }

    function getCustomPracticeList() {
      const subj = document.getElementById('practice-subject').value;
      const chap = document.getElementById('practice-chapter').value;
      const mod = document.getElementById('practice-module').value;
      const diff = document.getElementById('practice-difficulty').value;
      const qType = document.getElementById('practice-type')?.value || 'ALL';
      const mode = document.getElementById('practice-filter-mode').value;
      const sortMode = document.getElementById('practice-custom-sort')?.value || 'asc';
      const hiddenDupIds = (typeof getHiddenSolvedDuplicateIdSet === 'function') ? getHiddenSolvedDuplicateIdSet() : null;
      const list = state.questions.filter((q) => {
        if (hiddenDupIds && hiddenDupIds.size > 0 && hiddenDupIds.has(q.id)) return false;
        if (subj !== 'ALL' && q.subject !== subj) return false;
        if (chap !== 'ALL' && q.topic !== chap) return false;
        if (mod !== 'ALL' && q.module !== mod) return false;
        if (diff !== 'ALL' && q.difficulty !== diff) return false;
        if (qType !== 'ALL' && (q.type || 'MCQ') !== qType) return false;
        if (mode === 'UNATTEMPTED' && (q.stats?.attempts || 0) > 0) return false;
        if (mode === 'BOOKMARKED' && !q.bookmarked) return false;
        return true;
      });
      list.sort((a, b) => {
        const qa = getQuestionOrderValue(a), qb = getQuestionOrderValue(b);
        const sameGroup = (a.sourcePdf || '') === (b.sourcePdf || '') && (a.topic || '') === (b.topic || '') && (a.module || '') === (b.module || '') && (a.exercise || '') === (b.exercise || '');
        const cmp = (sameGroup && qa && qb && qa !== qb) ? (qa - qb) : ((a.createdAt || 0) - (b.createdAt || 0));
        return sortMode === 'desc' ? -cmp : cmp;
      });
      return list;
    }

    function updatePracticeCustomCount() {
      const n = getCustomPracticeList().length;
      const el = document.getElementById('practice-custom-match-count');
      if (el) el.textContent = `${n} question${n === 1 ? '' : 's'} matched`;
    }

    function startPracticeWithList(list, title = 'Practice Session', shuffle = false, startIndex = 0, reviewContext = null, initialElapsedByQId = null) {
      if (!list || list.length === 0) {
        showToast('No questions available in this selection.', 'info');
        return;
      }
      state.practiceReviewContext = reviewContext;
      state.elapsedByQId = (initialElapsedByQId && typeof initialElapsedByQId === 'object') ? { ...initialElapsedByQId } : {};
      if (state.activeTab !== 'practice') doSwitchTab('practice');
      state.practiceList = shuffle ? [...list].sort(() => Math.random() - 0.5) : [...list];
      state.practiceIndex = Math.max(0, Math.min(state.practiceList.length - 1, startIndex || 0));
      state.pracSessionTitle = title;
      document.getElementById('practice-session-label').textContent = title;
      document.getElementById('practice-hub-view').classList.add('hidden');
      document.getElementById('practice-solver-view').classList.remove('hidden');
      loadPracticeQuestion();
    }

    function saveActivePracticeSessionState() {
      try {
        if (state.activeTab === 'practice' && Array.isArray(state.practiceList) && state.practiceList.length > 0) {
          sessionStorage.setItem('forgeprep_active_practice_v1', JSON.stringify({
            ids: state.practiceList.map((q) => q?.id).filter(Boolean),
            index: Number(state.practiceIndex || 0),
            title: state.pracSessionTitle || 'Practice Session',
            elapsedByQId: state.elapsedByQId || {}
          }));
          sessionStorage.setItem('forgeprep_last_tab', 'practice');
          if (window.location.hash !== '#practice') history.replaceState(null, '', '#practice');
        }
      } catch {}
    }

    function loadPracticeQuestion() {
      saveActivePracticeSessionState();
      clearInterval(state.practiceTimerId);
      state.practiceSelected = '';
      state.practiceChecked = false;
      state.practiceCurrentAttemptErrTag = '';
      state.practiceSolCollapsed = false;
      state.elapsedByQId = state.elapsedByQId || {};

      const container = document.getElementById('practice-container');
      if (state.practiceList.length === 0) {
        state.practiceTimerSec = 0;
        container.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center"><p class="text-sm font-semibold text-slate-800 mb-1">No questions in this set</p></div>`;
        return;
      }

      const q = state.practiceList[state.practiceIndex];
      if (q && (q._isLightStub || (!q.imageDataUrl && !q._missingImageInDb && !String(q.text || '').trim()))) {
        const prefetch = [q.id, state.practiceList[state.practiceIndex + 1]?.id, state.practiceList[state.practiceIndex + 2]?.id].filter(Boolean);
        container.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500 animate-pulse">Loading question...</div>`;
        hydrateQuestionsBatch(prefetch).then(() => {
          if (state.practiceList[state.practiceIndex]?.id === q.id) loadPracticeQuestion();
        });
        return;
      }
      if (state.practiceForceFresh && q?.id) {
        state.elapsedByQId[q.id] = 0;
      }
      state.practiceTimerSec = (q?.id && Number.isFinite(Number(state.elapsedByQId[q.id])))
        ? Math.max(0, Number(state.elapsedByQId[q.id]))
        : 0;
      const nextIds = [state.practiceList[state.practiceIndex + 1]?.id, state.practiceList[state.practiceIndex + 2]?.id].filter(Boolean);
      if (nextIds.length > 0) hydrateQuestionsBatch(nextIds);
      const labels = ['A', 'B', 'C', 'D'];
      const path = [q.subject, q.topic, q.module, q.exercise].filter(Boolean).join(' › ');

      container.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div id="prac-q-card-header" class="px-4 sm:px-7 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 sm:gap-2 order-1 shrink-0">
              <span class="text-xs font-bold text-slate-900 whitespace-nowrap">Q ${state.practiceIndex + 1} of ${state.practiceList.length}</span>
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0">${escapeHtml(q.type)}</span>
            </div>
            <span id="prac-q-path-pill" class="order-3 sm:order-2 w-full sm:w-auto sm:mr-auto text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700">${escapeHtml(path)}</span>
            <div id="prac-q-tools" class="flex items-center gap-1.5 sm:gap-2 order-2 sm:order-3 ml-auto sm:ml-0 shrink-0">
              <!-- Hold question image/card to jump to original Question PDF -->
              <button id="practice-verify-sol-btn" class="hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition" title="Open stored Solution / Answer Key PDF to cross-verify">
                <i data-lucide="file-check" class="w-3.5 h-3.5"></i>
                <span class="hidden sm:inline">Solution PDF</span>
              </button>
              <span class="inline-flex items-center gap-1 text-xs font-mono font-semibold text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-lg">
                <i data-lucide="timer" class="w-3.5 h-3.5 text-blue-600"></i>
                <span id="practice-timer">${formatTime(state.practiceTimerSec)}</span>
              </span>
              <button type="button" id="practice-reset-timer-btn" class="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-400 hover:text-slate-700 transition" title="Reset Question Timer (R)">
                <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>
              </button>
              <button id="practice-report-btn" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-rose-200 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-xs font-semibold transition" title="Report error on this question (Send to Dev)">
                <i data-lucide="flag" class="w-3.5 h-3.5"></i>
                <span class="hidden sm:inline">Report</span>
              </button>
              <button id="practice-bookmark-btn" class="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 ${q.bookmarked ? 'text-amber-500' : 'text-slate-400'}" title="Bookmark">
                <i data-lucide="bookmark" class="w-4 h-4 ${q.bookmarked ? 'fill-amber-400' : ''}"></i>
              </button>
            </div>
          </div>

          <div class="p-3 sm:p-8 space-y-4 sm:space-y-6">
            ${(q.paragraphImageDataUrl || q.paragraphText) ? `
              <div class="rounded-xl border-2 border-violet-200 bg-violet-50/50 p-4 space-y-2.5">
                <div class="flex items-center gap-1.5 text-xs font-bold text-violet-800">
                  <i data-lucide="book-open" class="w-4 h-4 text-violet-600"></i>
                  <span>${escapeHtml(q.paragraphTitle || 'Comprehension Paragraph / Passage')}</span>
                </div>
                ${q.paragraphImageDataUrl ? `<div class="flex justify-center w-full"><img src="${q.paragraphImageDataUrl}" alt="Passage" title="Left-click to enlarge" class="max-w-full h-auto rounded-lg border border-violet-200 mx-auto bg-white cursor-zoom-in hover:ring-2 hover:ring-violet-400 transition" /></div>` : ''}
                ${q.paragraphText ? `<p class="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">${escapeHtml(q.paragraphText)}</p>` : ''}
              </div>` : ''}
            ${q.imageDataUrl
              ? `<div class="flex justify-center w-full"><img src="${q.imageDataUrl}" alt="Question" title="Left-click to enlarge • Hold right-click to open Question PDF page" class="max-w-full h-auto rounded-xl border border-slate-200 mx-auto bg-white cursor-zoom-in hover:ring-2 hover:ring-blue-400 transition" /></div>`
              : ((!String(q.text || '').trim() || /^\d{1,3}\.?$/.test(String(q.text || '').trim()))
                  ? `<div class="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-center space-y-2">
                       <p class="text-xs font-bold text-amber-900">⚠️ Question image is missing in your local database</p>
                       <p class="text-[11px] text-amber-800">Source: ${escapeHtml(q.sourcePdfName || q.sourcePdf || 'Unknown PDF')}${q.pageNum ? ` (Page ${q.pageNum})` : ''}</p>
                       <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
                         <button type="button" id="prac-recover-qimg-btn" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-2xs">Recover Crop from Stored PDF</button>
                         <button type="button" id="prac-recrop-missing-q-btn" class="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-amber-300 text-xs font-semibold">✂ Open Question PDF to Re-Crop</button>
                       </div>
                     </div>`
                  : '')}
            ${q.text ? `<p class="text-sm sm:text-base text-slate-900 leading-relaxed whitespace-pre-line">${escapeHtml(q.text)}</p>` : ''}

            ${(() => {
              const isMulti = isMultipleCorrectQuestion(q);
              if (isOptionBasedType(q.type)) {
                return `
                  <div class="space-y-2">
                    ${isMulti ? `<p class="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg inline-block">Multiple Correct — select all correct options</p>` : ''}
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5" id="practice-options">
                      ${labels.map((L, idx) => `
                        <button data-opt="${L}" class="practice-opt-btn text-left p-3.5 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 flex items-start gap-3 transition">
                          <span class="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">${L}</span>
                          <span class="text-xs sm:text-sm text-slate-800 pt-1">${escapeHtml(q.options?.[idx] || `Option ${L}`)}</span>
                        </button>
                      `).join('')}
                    </div>
                  </div>`;
              }
              if (q.type === 'Matrix Match') {
                const schema = getMatrixSchema(q);
                return `
                  <div class="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5" id="practice-matrix-grid">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs font-bold text-indigo-900">Matrix Match — click one or more matches per row</span>
                      <span id="practice-matrix-preview" class="text-[11px] font-mono text-indigo-700 bg-white px-2 py-0.5 rounded border border-indigo-200">No matches selected</span>
                    </div>
                    <div class="space-y-2">
                      ${schema.rows.map((r) => `
                        <div data-matrix-row-wrap="${r}" class="flex flex-wrap items-center gap-2 bg-white rounded-lg border border-indigo-100 px-3 py-2 transition">
                          <span class="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">${r}</span>
                          <span class="text-slate-400 text-xs font-bold">→</span>
                          <div class="flex flex-wrap gap-1.5">
                            ${schema.cols.map((c) => `
                              <button type="button" data-matrix-row="${r}" data-matrix-col="${c}" class="practice-matrix-btn w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-400 text-xs font-bold text-slate-700 transition">${c}</button>
                            `).join('')}
                          </div>
                        </div>
                      `).join('')}
                    </div>
                    <p class="text-[10px] text-indigo-700/80 pt-1">⌨️ Keyboard: Press <strong>${schema.rows[0]}–${schema.rows[schema.rows.length - 1]}</strong> to select row, then <strong>${schema.cols[0]}–${schema.cols[schema.cols.length - 1]}</strong> (or 1–${schema.cols.length}) to toggle match</p>
                  </div>`;
              }
              if (q.type === 'Numerical') {
                return `
                  <div class="max-w-xs">
                    <label class="block text-xs font-semibold text-slate-700 mb-1.5">Enter Numerical Answer</label>
                    <input id="practice-num-input" type="text" placeholder="Type your numeric value..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>`;
              }
              return `
                <div class="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs text-amber-900 flex items-center gap-2">
                  <i data-lucide="pen-tool" class="w-4 h-4 text-amber-600 shrink-0"></i>
                  <span>Solve this subjective question on paper, then click <strong>Done Solving — Show Solution</strong> below.</span>
                </div>`;
            })()}

            <div id="practice-feedback" class="hidden rounded-xl p-4 border"></div>
          </div>

          <div id="prac-q-card-footer" class="px-4 sm:px-6 py-2.5 bg-slate-50 border-t border-slate-200">
            <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
              <button id="practice-prev-btn" class="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 disabled:opacity-40 shrink-0" ${state.practiceIndex === 0 ? 'disabled' : ''}>← Prev</button>
              <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button id="practice-reattempt-btn" type="button" class="hidden px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold shadow-2xs shrink-0" title="Shortcut: Shift+R">↻ Solve Again</button>
                <button id="practice-check-btn" class="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs shrink-0">${q.type === 'Subjective' ? 'Show Solution' : 'Check Answer'}</button>
                <button id="practice-next-btn" class="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-2xs disabled:opacity-40 shrink-0" ${state.practiceIndex >= state.practiceList.length - 1 ? 'disabled' : ''}>Next →</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const isMultiPractice = isMultipleCorrectQuestion(q);
      container.querySelectorAll('.practice-opt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (state.practiceChecked) return;
          if (isMultiPractice) {
            const cur = new Set(normalizeMultiCorrect(state.practiceSelected).split(',').filter(Boolean));
            const opt = btn.dataset.opt;
            if (cur.has(opt)) cur.delete(opt);
            else cur.add(opt);
            state.practiceSelected = Array.from(cur).sort().join(',');
          } else {
            state.practiceSelected = btn.dataset.opt;
          }
          const selSet = new Set(normalizeMultiCorrect(state.practiceSelected).split(',').filter(Boolean));
          container.querySelectorAll('.practice-opt-btn').forEach((b) => {
            const sel = isMultiPractice ? selSet.has(b.dataset.opt) : (b.dataset.opt === state.practiceSelected);
            b.className = sel
              ? 'practice-opt-btn text-left p-3.5 rounded-xl border-2 border-blue-600 bg-blue-50 flex items-start gap-3 transition'
              : 'practice-opt-btn text-left p-3.5 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 flex items-start gap-3 transition';
          });
        });
      });

      const matrixSelMap = {};
      container.querySelectorAll('.practice-matrix-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (state.practiceChecked) return;
          const r = btn.dataset.matrixRow;
          const c = btn.dataset.matrixCol;
          matrixSelMap[r] = matrixSelMap[r] || [];
          const idx = matrixSelMap[r].indexOf(c);
          if (idx >= 0) matrixSelMap[r].splice(idx, 1);
          else matrixSelMap[r].push(c);
          matrixSelMap[r].sort();
          state.practiceSelected = formatMatrixAnswer(matrixSelMap);
          const prevEl = document.getElementById('practice-matrix-preview');
          if (prevEl) prevEl.textContent = state.practiceSelected || 'No matches selected';
          container.querySelectorAll('.practice-matrix-btn').forEach((b) => {
            const active = (matrixSelMap[b.dataset.matrixRow] || []).includes(b.dataset.matrixCol);
            b.className = active
              ? 'practice-matrix-btn w-8 h-8 rounded-lg border-2 border-indigo-600 bg-indigo-600 text-white text-xs font-bold transition shadow-2xs'
              : 'practice-matrix-btn w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-400 text-xs font-bold text-slate-700 transition';
          });
        });
      });

      const numInput = document.getElementById('practice-num-input');
      if (numInput) numInput.addEventListener('input', (e) => { state.practiceSelected = e.target.value; });

      document.getElementById('practice-view-q-pdf-btn')?.addEventListener('click', () => openQuestionPdfModal(q));
      document.getElementById('prac-recrop-missing-q-btn')?.addEventListener('click', () => openPracticeRecropInPdf2Cbt(q, 'question'));
      document.getElementById('prac-recover-qimg-btn')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        btn.disabled = true;
        btn.textContent = 'Recovering from PDF...';
        const res = await window.recoverMissingQuestionImagesFromStoredPdfs?.([q]);
        if (res && res.recovered > 0) {
          showToast('Recovered question image from stored PDF!', 'success');
          loadPracticeQuestion();
        } else {
          btn.disabled = false;
          btn.textContent = 'Recover Crop from Stored PDF';
          showToast('Could not auto-recover — try "Open Question PDF to Re-Crop".', 'info');
        }
      });
      document.getElementById('practice-report-btn')?.addEventListener('click', () => {
        openReportIssueModal('Question Cropping / Split Error', {
          kind: 'practice_question',
          label: `Practice Q${state.practiceIndex + 1}/${state.practiceList.length}: ${path || 'Question'} (${q.sourcePdf || 'Manual'}, p.${q.pageNum || 1})`,
          affectedLabel: `${q.sourcePdf || 'Practice Q'} p.${q.pageNum || 1} (Type: ${q.type})`,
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
      });
      document.getElementById('practice-verify-sol-btn').addEventListener('click', () => openSolutionPdfModal(q));
      state.practiceWrongPending = false;
      document.getElementById('practice-bookmark-btn').addEventListener('click', () => {
        openBookmarkGroupModal(q, () => {
          const isBm = isQuestionBookmarked(q);
          const btn = document.getElementById('practice-bookmark-btn');
          if (btn) {
            btn.className = `p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 ${isBm ? 'text-amber-500' : 'text-slate-400'}`;
            btn.innerHTML = `<i data-lucide="bookmark" class="w-4 h-4 ${isBm ? 'fill-amber-400' : ''}"></i>`;
            if (window.lucide) lucide.createIcons();
          }
        });
      });

      const reattemptBtn = document.getElementById('practice-reattempt-btn');
      if (reattemptBtn) {
        reattemptBtn.addEventListener('click', () => {
          state.elapsedByQId = state.elapsedByQId || {};
          if (q?.id) state.elapsedByQId[q.id] = 0;
          state.practiceTimerSec = 0;
          state.practiceForceFresh = true;
          loadPracticeQuestion();
        });
      }
      document.getElementById('practice-reset-timer-btn')?.addEventListener('click', () => {
        state.practiceTimerSec = 0;
        state.elapsedByQId = state.elapsedByQId || {};
        if (q?.id) state.elapsedByQId[q.id] = 0;
        const el = document.getElementById('practice-timer');
        if (el) el.textContent = '00:00';
        saveActivePracticeSessionState();
      });

      document.getElementById('practice-check-btn').addEventListener('click', () => {
        if (state.practiceWrongPending) {
          revealPracticeObjectiveSolution(q, false);
        } else {
          checkPracticeAnswer(q);
        }
      });
      document.getElementById('practice-prev-btn').addEventListener('click', () => {
        if (state.practiceIndex > 0) { state.practiceIndex--; loadPracticeQuestion(); }
      });
      document.getElementById('practice-next-btn').addEventListener('click', () => {
        if (state.practiceIndex < state.practiceList.length - 1) { state.practiceIndex++; loadPracticeQuestion(); }
      });

      const revCtx = state.practiceReviewContext;
      const revItem = revCtx?.items?.[state.practiceIndex] || null;
      const forceFresh = !!state.practiceForceFresh;
      state.practiceForceFresh = false;
      const pSettings = getPracticeSettings();
      if (revItem) {
        renderPracticeTestReviewSolvedState(q, revItem);
      } else if (!forceFresh && pSettings.solutionMode && (q.stats?.attempts || 0) > 0 && q.type !== 'Subjective') {
        renderPracticeSolutionModeState(q);
      } else {
        state.practiceTimerId = setInterval(() => {
          state.practiceTimerSec++;
          if (q?.id) {
            state.elapsedByQId = state.elapsedByQId || {};
            state.elapsedByQId[q.id] = state.practiceTimerSec;
          }
          const el = document.getElementById('practice-timer');
          if (el) el.textContent = formatTime(state.practiceTimerSec);
        }, 1000);
      }
      if (window.lucide) lucide.createIcons();
    }

    function openAiSetupPromptModal() {
      return new Promise((resolve) => {
        const modal = document.getElementById('ai-setup-modal');
        const keyInp = document.getElementById('setup-ai-key');
        const mdlSel = document.getElementById('setup-ai-model');
        const statusEl = document.getElementById('setup-models-status');
        const infoEl = document.getElementById('setup-ai-info');
        const probeBtn = document.getElementById('setup-probe-models-btn');
        const saveBtn = document.getElementById('save-ai-setup-btn');
        const closeBtn = document.getElementById('close-ai-setup-btn');
        const cancelBtn = document.getElementById('cancel-ai-setup-btn');

        keyInp.value = state.savedGeminiApiKey || document.getElementById('ai-api-key')?.value.trim() || '';
        infoEl.classList.add('hidden');
        statusEl.textContent = '';

        const populateModels = (list) => {
          const prev = state.savedGeminiModel || mdlSel.value;
          mdlSel.innerHTML = list.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
          mdlSel.value = list.includes(prev) ? prev : list[0];
        };
        if (state.workingGeminiModels.length > 0) populateModels(state.workingGeminiModels);

        const cleanup = (val) => {
          modal.classList.add('hidden');
          probeBtn.onclick = null; saveBtn.onclick = null; closeBtn.onclick = null; cancelBtn.onclick = null;
          resolve(val);
        };

        probeBtn.onclick = async () => {
          const k = keyInp.value.trim();
          if (!k) { showToast('Enter an API key first.', 'error'); return; }
          probeBtn.disabled = true;
          probeBtn.textContent = 'Checking...';
          statusEl.textContent = '(probing accessible models...)';
          try {
            const models = await probeWorkingModelsForKey(k);
            state.workingGeminiModels = models;
            populateModels(models);
            statusEl.textContent = `(${models.length} accessible)`;
            infoEl.textContent = `Your key has access to: ${models.join(', ')}`;
            infoEl.classList.remove('hidden');
          } catch (err) {
            statusEl.textContent = '';
            infoEl.textContent = `Could not check key: ${err.message}`;
            infoEl.classList.remove('hidden');
          } finally {
            probeBtn.disabled = false;
            probeBtn.textContent = 'Check Access';
          }
        };

        saveBtn.onclick = async () => {
          const k = keyInp.value.trim();
          if (!k) { showToast('Please enter your Gemini API key.', 'error'); return; }
          await persistApiKey(k);
          if (state.workingGeminiModels.length === 0) {
            try {
              const models = await probeWorkingModelsForKey(k);
              state.workingGeminiModels = models;
              populateModels(models);
            } catch {}
          }
          const chosen = mdlSel.value || 'gemini-2.5-flash-lite';
          state.savedGeminiModel = chosen;
          await idbPut('meta', { key: 'gemini_model', value: chosen });
          const mainSel = document.getElementById('ai-model');
          if (mainSel) {
            if (state.workingGeminiModels.length > 0) {
              mainSel.innerHTML = state.workingGeminiModels.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('') +
                '<option value="custom">Custom Model ID...</option>';
            }
            mainSel.value = chosen;
          }
          showToast(`Saved API key & default model (${chosen})!`);
          cleanup({ apiKey: k, model: chosen });
        };

        closeBtn.onclick = () => cleanup(null);
        cancelBtn.onclick = () => cleanup(null);
        modal.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
      });
    }

    async function generateSingleAiSolutionForQuestion(q, btnEl) {
      let apiKey = document.getElementById('ai-api-key')?.value.trim() || state.savedGeminiApiKey || '';
      let model = state.savedGeminiModel || document.getElementById('ai-model')?.value || '';
      if (!apiKey || !model || model === 'custom') {
        const setup = await openAiSetupPromptModal();
        if (!setup) return false;
        apiKey = setup.apiKey;
        model = setup.model;
      }

      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = 'Generating AI Solution...';
      }

      const hasKnownKey = Boolean(String(q.correctAnswer || '').trim()) || q.type === 'Subjective';
      const concisePrompt = hasKnownKey
        ? `JEE tutor. Write a crisp, short step-by-step solution (3-5 brief numbered steps, no filler) leading to${q.correctAnswer ? ` Answer: ${q.correctAnswer}` : ' the final answer'}.\nType: ${q.type}${q.paragraphText ? `\nPassage: ${q.paragraphText}` : ''}${q.text ? `\nQ: ${q.text}` : ''}`
        : `JEE tutor. Solve concisely in 3-5 brief numbered steps (no filler). Return JSON {"correctAnswer":"<exact key>","solution":"<steps>"}.\nType: ${q.type}${q.paragraphText ? `\nPassage: ${q.paragraphText}` : ''}${q.text ? `\nQ: ${q.text}` : ''}`;

      const solveSchema = {
        type: 'OBJECT',
        properties: {
          correctAnswer: { type: 'STRING' },
          solution: { type: 'STRING' }
        },
        required: ['solution']
      };

      try {
        const parts = [{ text: concisePrompt }];
        if (q.paragraphImageDataUrl && q.paragraphImageDataUrl.includes(',')) {
          const pImg = await compressDataUrlForAi(q.paragraphImageDataUrl, 960, 0.76);
          if (pImg.data) parts.push({ inline_data: { mime_type: pImg.mimeType, data: pImg.data } });
        }
        if (q.imageDataUrl && q.imageDataUrl.includes(',')) {
          const qImg = await compressDataUrlForAi(q.imageDataUrl, 960, 0.78);
          if (qImg.data) parts.push({ inline_data: { mime_type: qImg.mimeType, data: qImg.data } });
        }

        const genConfig = {
          temperature: 0.1,
          maxOutputTokens: 750,
          thinkingConfig: { thinkingBudget: 0 }
        };
        if (!hasKnownKey) {
          genConfig.responseMimeType = 'application/json';
          genConfig.responseSchema = solveSchema;
        }

        const data = await callGeminiWithRetryAndFallback(
          apiKey,
          model,
          { contents: [{ parts }], generationConfig: genConfig },
          null,
          { interactiveFast: true }
        );
        const rawTxt = extractGeminiResponseText(data);
        let solText = '';
        let foundAns = '';
        if (hasKnownKey) {
          solText = rawTxt;
        } else {
          const parsed = parseJsonObjectResilient(rawTxt);
          solText = String(parsed?.solution || '').trim() || rawTxt;
          foundAns = String(parsed?.correctAnswer || '').trim().toUpperCase();
        }
        if (solText) {
          q.solution = solText.trim();
          if (!q.correctAnswer && foundAns && q.type !== 'Subjective') {
            q.correctAnswer = foundAns;
          }
          await saveQuestionToDB(q);
          showToast('AI worked solution generated and saved!');
          return true;
        }
        throw new Error('Empty response from Gemini.');
      } catch (err) {
        showToast(`AI solution failed: ${err.message}`, 'error');
        if (btnEl) {
          btnEl.disabled = false;
          btnEl.textContent = '✨ Generate AI Solution';
        }
        return false;
      }
    }

    async function checkPracticeAnswer(q) {
      if (state.practiceChecked) return;
      const fb = document.getElementById('practice-feedback');

      if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
      if (q.type === 'Subjective') {
        state.practiceChecked = true;
        document.getElementById('practice-verify-sol-btn')?.classList.remove('hidden');
        clearInterval(state.practiceTimerId);
        if (q?.id) { state.elapsedByQId = state.elapsedByQId || {}; state.elapsedByQId[q.id] = state.practiceTimerSec; }
        const renderSubjFeedback = () => {
          fb.classList.remove('hidden');
          fb.className = 'rounded-xl p-4 border border-blue-200 bg-blue-50/70 text-slate-900 space-y-3';
          fb.innerHTML = `
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-sm text-blue-900">Worked Solution / Model Answer</span>
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-xs font-mono text-slate-500">Time: ${formatTime(state.practiceTimerSec)}</span>
                <button type="button" id="fb-recrop-q-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300" title="Open Question PDF at this exact page to re-crop the question">✂ Edit Q Crop</button>
                <button type="button" id="fb-recrop-sol-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300" title="Open Solution PDF at this exact page to re-crop the solution">✂ Edit Sol Crop</button>
                ${(!q.solution && !q.solutionImageDataUrl) ? `<button type="button" id="fb-gen-ai-sol-btn" class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white shadow-2xs">✨ Generate AI Solution</button>` : ''}
              </div>
            </div>
            ${q.answerKeyImageDataUrl ? `<img src="${q.answerKeyImageDataUrl}" alt="Answer Key" class="max-w-full max-h-24 h-auto rounded-lg border border-violet-200 bg-white p-1" />` : ''}
            ${q.solutionImageDataUrl ? `<img src="${q.solutionImageDataUrl}" alt="Bundled Answer" class="max-w-full h-auto rounded-lg border border-blue-200 bg-white" />` : ''}
            ${q.solution ? `<p class="text-xs sm:text-sm leading-relaxed whitespace-pre-line">${(window.formatSolutionHtml ? window.formatSolutionHtml(q.solution) : escapeHtml(q.solution))}</p>` : ''}
            ${(!q.solution && !q.solutionImageDataUrl) ? `<p class="text-xs text-slate-500 italic">No solution attached yet. Click <strong>✨ Generate AI Solution</strong> above or check the Solution PDF.</p>` : ''}
            <div class="flex items-center gap-2 pt-2 border-t border-blue-200/70">
              <span class="text-xs font-semibold text-slate-700">How did you do?</span>
              <button type="button" id="subj-eval-right" class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">Correct</button>
              <button type="button" id="subj-eval-wrong" class="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">Wrong</button>
            </div>
            <div id="subj-err-reason-slot" class="hidden"></div>
            ${typeof renderTakeawayNoteBarHtml === 'function' ? renderTakeawayNoteBarHtml(q) : ''}
          `;
          if (typeof wireTakeawayNoteBar === 'function') wireTakeawayNoteBar(q, fb);
          const aiBtn = document.getElementById('fb-gen-ai-sol-btn');
          if (aiBtn) aiBtn.addEventListener('click', async () => {
            if (await generateSingleAiSolutionForQuestion(q, aiBtn)) renderSubjFeedback();
          });
          const recropQBtnSubj = document.getElementById('fb-recrop-q-btn');
          if (recropQBtnSubj) recropQBtnSubj.addEventListener('click', () => openPracticeRecropInPdf2Cbt(q, 'question'));
          const recropSolBtnSubj = document.getElementById('fb-recrop-sol-btn');
          if (recropSolBtnSubj) recropSolBtnSubj.addEventListener('click', () => openPracticeRecropInPdf2Cbt(q, 'solution'));
          document.getElementById('subj-eval-right').addEventListener('click', async (ev) => {
            q.stats = q.stats || { attempts: 0, correct: 0 }; q.stats.attempts++; q.stats.correct++;
            if (typeof updateQuestionSrsInMemory === 'function') updateQuestionSrsInMemory(q, 'correct');
            await saveQuestionToDB(q);
            ev.target.disabled = true;
            document.getElementById('subj-eval-wrong').disabled = true;
            ev.target.classList.add('ring-2', 'ring-emerald-300');
            showToast('Marked as Correct!');
          });
          document.getElementById('subj-eval-wrong').addEventListener('click', async (ev) => {
            q.stats = q.stats || { attempts: 0, correct: 0 }; q.stats.attempts++;
            if (typeof updateQuestionSrsInMemory === 'function') updateQuestionSrsInMemory(q, 'wrong');
            await saveQuestionToDB(q);
            ev.target.disabled = true;
            document.getElementById('subj-eval-right').disabled = true;
            ev.target.classList.add('ring-2', 'ring-rose-300');
            const errSlot = document.getElementById('subj-err-reason-slot');
            if (errSlot && typeof renderPracticeErrorReasonPillsHtml === 'function') {
              errSlot.innerHTML = renderPracticeErrorReasonPillsHtml(q, state.practiceCurrentAttemptErrTag);
              errSlot.classList.remove('hidden');
              if (typeof wirePracticeErrorReasonPills === 'function') wirePracticeErrorReasonPills(q, errSlot);
            }
            showToast('Marked as Wrong — scheduled for 1d SRS review', 'info');
          });
        };
        renderSubjFeedback();
        attachPracticeDifficultyBar(q);
        return;
      }

      if (!String(state.practiceSelected).trim()) { showToast('Select or enter an answer first.', 'info'); return; }
      state.practiceChecked = true;
      clearInterval(state.practiceTimerId);
      if (q?.id) { state.elapsedByQId = state.elapsedByQId || {}; state.elapsedByQId[q.id] = state.practiceTimerSec; }
      const correct = isAnswerCorrect(q, state.practiceSelected);
      const pSettings = getPracticeSettings();

      q.stats = q.stats || { attempts: 0, correct: 0 };
      q.stats.attempts += 1;
      if (correct) q.stats.correct += 1;
      if (typeof updateQuestionSrsInMemory === 'function') {
        updateQuestionSrsInMemory(q, correct ? 'correct' : 'wrong');
      }
      await saveQuestionToDB(q);
      recordActivitySolve(1);

      playExamForgeSound(correct ? 'correct' : 'incorrect');

      const numInp = document.getElementById('practice-num-input');
      if (numInp) numInp.disabled = true;

      if (!correct && pSettings.hideCorrectOnWrong) {
        state.practiceWrongPending = true;
        if (isOptionBasedType(q.type)) {
          const userSet = new Set(normalizeMultiCorrect(state.practiceSelected).split(',').filter(Boolean));
          document.querySelectorAll('.practice-opt-btn').forEach((b) => {
            if (userSet.has(b.dataset.opt)) {
              b.className = 'practice-opt-btn text-left p-3.5 rounded-xl border-2 border-rose-500 bg-rose-50 flex items-start gap-3';
            }
          });
        } else if (numInp) {
          numInp.classList.add('border-rose-500', 'bg-rose-50/40');
        }

        fb.classList.remove('hidden');
        fb.className = 'rounded-xl p-3.5 border border-rose-200 bg-rose-50 text-rose-900 space-y-2.5';
        fb.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="w-5 h-5 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center justify-center shrink-0">✗</span>
              <span class="font-bold text-sm">Your answer is wrong</span>
              <span class="text-xs opacity-75 hidden sm:inline">— try again or reveal the solution.</span>
            </div>
            <span class="text-xs font-mono opacity-75 shrink-0">${formatTime(state.practiceTimerSec)}</span>
          </div>
          ${typeof renderPracticeErrorReasonPillsHtml === 'function' ? renderPracticeErrorReasonPillsHtml(q, state.practiceCurrentAttemptErrTag) : ''}
        `;
        if (typeof wirePracticeErrorReasonPills === 'function') wirePracticeErrorReasonPills(q, fb);

        const chkBtn = document.getElementById('practice-check-btn');
        if (chkBtn) {
          chkBtn.innerHTML = 'Show Answer <span class="hidden sm:inline opacity-75 font-mono text-[10px]">(S)</span>';
          chkBtn.className = 'px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-2xs shrink-0';
        }
        const reBtn = document.getElementById('practice-reattempt-btn');
        if (reBtn) reBtn.classList.remove('hidden');
        return;
      }

      revealPracticeObjectiveSolution(q, correct);
    }

    function revealPracticeObjectiveSolution(q, correct, isSolutionMode = false) {
      state.practiceChecked = true;
      document.getElementById('practice-verify-sol-btn')?.classList.remove('hidden');
      state.practiceWrongPending = false;
      clearInterval(state.practiceTimerId);
      const fb = document.getElementById('practice-feedback');
      const numInp = document.getElementById('practice-num-input');
      if (numInp) numInp.disabled = true;

      if (isOptionBasedType(q.type)) {
        const correctSet = new Set(normalizeMultiCorrect(q.correctAnswer).split(',').filter(Boolean));
        const userSet = new Set(normalizeMultiCorrect(state.practiceSelected).split(',').filter(Boolean));
        document.querySelectorAll('.practice-opt-btn').forEach((b) => {
          const opt = b.dataset.opt;
          if (correctSet.has(opt)) b.className = 'practice-opt-btn text-left p-3.5 rounded-xl border-2 border-emerald-500 bg-emerald-50 flex items-start gap-3';
          else if (!isSolutionMode && userSet.has(opt) && !correctSet.has(opt)) b.className = 'practice-opt-btn text-left p-3.5 rounded-xl border-2 border-rose-500 bg-rose-50 flex items-start gap-3';
        });
      }

      const chkBtn = document.getElementById('practice-check-btn');
      if (chkBtn) chkBtn.classList.add('hidden');
      const reBtn = document.getElementById('practice-reattempt-btn');
      if (reBtn) reBtn.classList.remove('hidden');

      const renderObjectiveFeedback = () => {
        fb.classList.remove('hidden');
        if (isSolutionMode) {
          fb.className = 'rounded-xl p-3 sm:p-4 border border-blue-200 bg-blue-50/80 text-blue-900 space-y-2.5 sm:space-y-3';
        } else {
          fb.className = correct
            ? 'rounded-xl p-3 sm:p-4 border border-emerald-200 bg-emerald-50 text-emerald-900 space-y-2.5 sm:space-y-3'
            : 'rounded-xl p-3 sm:p-4 border border-rose-200 bg-rose-50 text-rose-900 space-y-2.5 sm:space-y-3';
        }
        const displayCorrectAns = isOptionBasedType(q.type) ? (normalizeMultiCorrect(q.correctAnswer) || q.correctAnswer || '—') : (q.correctAnswer || '—');
        const headerLabel = isSolutionMode
          ? `Solution Mode — Correct Answer: ${escapeHtml(displayCorrectAns)} (Previously attempted ${q.stats?.attempts || 1}×)`
          : (correct ? 'Correct Answer!' : `Incorrect — Correct Answer is ${escapeHtml(displayCorrectAns)}`);
        const srsBadge = (q.srs && q.srs.intervalDays)
          ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 shrink-0" title="Spaced Repetition schedule">SRS: ${q.srs.intervalDays}d</span>`
          : '';
        const solCollapsed = Boolean(state.practiceSolCollapsed);
        fb.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-sm">${headerLabel}</span>
            <div class="flex items-center gap-2 shrink-0">
              ${srsBadge}
              <span class="text-xs font-mono opacity-75">${isSolutionMode ? 'Solved earlier' : `Solved in ${formatTime(state.practiceTimerSec)}`}</span>
            </div>
          </div>
          ${(!correct && !isSolutionMode && typeof renderPracticeErrorReasonPillsHtml === 'function') ? renderPracticeErrorReasonPillsHtml(q, state.practiceCurrentAttemptErrTag) : ''}
          <div class="rounded-xl bg-white/95 border border-slate-200/90 p-2.5 sm:p-3.5 text-slate-800 space-y-2 sm:space-y-2.5 shadow-2xs">
            <div class="relative flex flex-nowrap sm:flex-wrap items-center justify-between gap-1.5 sm:gap-2">
              <button type="button" id="prac-toggle-sol-btn" class="flex-1 sm:flex-none text-xs font-bold text-slate-900 flex items-center gap-1.5 hover:text-blue-700 transition min-w-0" title="Toggle Solution (S)">
                <i data-lucide="lightbulb" class="w-3.5 h-3.5 text-amber-500 shrink-0"></i>
                <span class="truncate">Worked Solution<span class="hidden sm:inline"> &amp; Solving Steps</span></span>
                <span id="prac-sol-toggle-label" class="hidden sm:inline text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0 whitespace-nowrap">${solCollapsed ? 'Show' : 'Hide'}<span class="hidden sm:inline"> (S)</span></span>
              </button>
              <div class="flex items-center gap-1 shrink-0 sm:hidden">
                <div id="fb-sol-actions-wrap" class="relative">
                  <button type="button" id="fb-sol-actions-toggle-btn" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-semibold whitespace-nowrap transition" aria-expanded="false" aria-haspopup="true">
                    <i data-lucide="sliders-horizontal" class="w-3 h-3 text-slate-500"></i>
                    <span>Edit</span>
                    <i data-lucide="chevron-down" class="w-3 h-3 text-slate-400"></i>
                  </button>
                </div>
                <button type="button" id="prac-sol-toggle-mobile-btn" class="text-[11px] font-semibold px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 whitespace-nowrap">${solCollapsed ? 'Show' : 'Hide'}</button>
              </div>
              <div id="fb-sol-actions-row" class="hidden sm:flex sm:flex-wrap sm:items-center sm:gap-1.5">
                ${(!q.solution && !q.solutionImageDataUrl) ? `<button type="button" id="fb-gen-ai-sol-btn" class="hidden sm:inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white">✨ Generate AI Solution</button>` : ''}
                <button type="button" id="fb-recrop-q-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300" title="Open Question PDF at this exact page to re-crop the question">✂ Edit Q Crop</button>
                <button type="button" id="fb-recrop-sol-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300" title="Open Solution PDF at this exact page to re-crop the solution">✂ Edit Sol Crop</button>
                <button type="button" id="fb-view-q-pdf-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200">Question PDF</button>
                <button type="button" id="fb-verify-sol-pdf-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200">Solution PDF</button>
                <button type="button" id="fb-edit-sol-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200">${(q.solution || q.solutionImageDataUrl) ? 'Edit Solution' : '+ Add Solution'}</button>
              </div>
            </div>
            ${(!q.solution && !q.solutionImageDataUrl) ? `<button type="button" id="fb-gen-ai-sol-mobile-btn" class="sm:hidden w-full text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white">✨ Generate AI Solution</button>` : ''}
            <div id="prac-sol-body" class="${solCollapsed ? 'hidden' : 'space-y-2'}">
              ${q.solution ? `<p class="text-xs sm:text-sm leading-relaxed whitespace-pre-line text-slate-800">${(window.formatSolutionHtml ? window.formatSolutionHtml(q.solution) : escapeHtml(q.solution))}</p>` : ''}
              ${q.solutionImageDataUrl ? `<img src="${q.solutionImageDataUrl}" alt="Worked Solution" class="max-w-full h-auto rounded-lg border border-slate-200 bg-white" />` : ''}
              ${(!q.solution && !q.solutionImageDataUrl) ? `<p class="text-xs text-slate-500 italic">No worked solution attached yet. Click <strong>✨ Generate AI Solution</strong> above or <strong>+ Add Solution</strong>.</p>` : ''}
            </div>
          </div>
          ${typeof renderTakeawayNoteBarHtml === 'function' ? renderTakeawayNoteBarHtml(q) : ''}
        `;
        if (!correct && !isSolutionMode && typeof wirePracticeErrorReasonPills === 'function') {
          wirePracticeErrorReasonPills(q, fb);
        }
        if (typeof wireTakeawayNoteBar === 'function') wireTakeawayNoteBar(q, fb);
        const syncSolToggle = () => {
          state.practiceSolCollapsed = !state.practiceSolCollapsed;
          const bodyEl = document.getElementById('prac-sol-body');
          if (bodyEl) bodyEl.classList.toggle('hidden', state.practiceSolCollapsed);
          const badgeEl = document.getElementById('prac-sol-toggle-label');
          if (badgeEl) badgeEl.innerHTML = `${state.practiceSolCollapsed ? 'Show' : 'Hide'}<span class="hidden sm:inline"> (S)</span>`;
          const mobBtn = document.getElementById('prac-sol-toggle-mobile-btn');
          if (mobBtn) mobBtn.textContent = state.practiceSolCollapsed ? 'Show' : 'Hide';
        };
        const toggleSolBtn = document.getElementById('prac-toggle-sol-btn');
        if (toggleSolBtn) toggleSolBtn.addEventListener('click', syncSolToggle);
        const toggleSolMobBtn = document.getElementById('prac-sol-toggle-mobile-btn');
        if (toggleSolMobBtn) toggleSolMobBtn.addEventListener('click', syncSolToggle);

        const solActionsToggleBtn = document.getElementById('fb-sol-actions-toggle-btn');
        const solActionsRow = document.getElementById('fb-sol-actions-row');
        if (solActionsToggleBtn && solActionsRow) {
          const closeSolActions = () => {
            solActionsRow.classList.add('hidden');
            solActionsToggleBtn.setAttribute('aria-expanded', 'false');
          };
          solActionsToggleBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const willOpen = solActionsRow.classList.contains('hidden');
            solActionsRow.classList.toggle('hidden', !willOpen);
            solActionsToggleBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
          });
          solActionsRow.addEventListener('click', () => closeSolActions());
          if (window._fpSolActionsDocClose) document.removeEventListener('click', window._fpSolActionsDocClose);
          window._fpSolActionsDocClose = (ev) => {
            if (!ev.target.closest('#fb-sol-actions-wrap') && !ev.target.closest('#fb-sol-actions-row')) closeSolActions();
          };
          document.addEventListener('click', window._fpSolActionsDocClose);
        }
        const aiBtn = document.getElementById('fb-gen-ai-sol-btn');
        if (aiBtn) aiBtn.addEventListener('click', async () => {
          if (await generateSingleAiSolutionForQuestion(q, aiBtn)) renderObjectiveFeedback();
        });
        const aiMobBtn = document.getElementById('fb-gen-ai-sol-mobile-btn');
        if (aiMobBtn) aiMobBtn.addEventListener('click', async () => {
          if (await generateSingleAiSolutionForQuestion(q, aiMobBtn)) renderObjectiveFeedback();
        });
        const fbRecropQBtn = document.getElementById('fb-recrop-q-btn');
        if (fbRecropQBtn) fbRecropQBtn.addEventListener('click', () => openPracticeRecropInPdf2Cbt(q, 'question'));
        const fbRecropSolBtn = document.getElementById('fb-recrop-sol-btn');
        if (fbRecropSolBtn) fbRecropSolBtn.addEventListener('click', () => openPracticeRecropInPdf2Cbt(q, 'solution'));
        const fbViewQBtn = document.getElementById('fb-view-q-pdf-btn');
        if (fbViewQBtn) fbViewQBtn.addEventListener('click', () => openQuestionPdfModal(q));
        const fbVerifyBtn = document.getElementById('fb-verify-sol-pdf-btn');
        if (fbVerifyBtn) fbVerifyBtn.addEventListener('click', () => openSolutionPdfModal(q));
        const fbEditBtn = document.getElementById('fb-edit-sol-btn');
        if (fbEditBtn) fbEditBtn.addEventListener('click', () => loadQuestionIntoForm(q));
        if (window.lucide) lucide.createIcons();
      };
      renderObjectiveFeedback();
      attachPracticeDifficultyBar(q);
    }

    function renderPracticeSolutionModeState(q) {
      if (q.type === 'Numerical') {
        const numInp = document.getElementById('practice-num-input');
        if (numInp) numInp.value = q.correctAnswer || '';
      }
      revealPracticeObjectiveSolution(q, true, true);
    }
