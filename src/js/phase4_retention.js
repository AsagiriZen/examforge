    // ==================== PHASE 4: JEE RETENTION, SPEED & POWER FEATURES (Items 19–24) ====================
    const SRS_INTERVAL_DAYS = [1, 3, 7, 21];
    const SRS_DAY_MS = 86400000;
    const HIDE_SOLVED_DUPS_KEY = 'fp_hide_solved_dups';

    const ERROR_REASON_TAGS = [
      { id: 'concept_gap', label: 'Concept Gap', short: 'Concept', badgeCls: 'bg-rose-50 text-rose-700 border-rose-200', activeCls: 'bg-rose-600 text-white border-rose-600' },
      { id: 'formula_forgot', label: 'Formula Forgot', short: 'Formula', badgeCls: 'bg-amber-50 text-amber-800 border-amber-200', activeCls: 'bg-amber-600 text-white border-amber-600' },
      { id: 'silly_calc', label: 'Silly / Calc Error', short: 'Silly / Calc', badgeCls: 'bg-purple-50 text-purple-700 border-purple-200', activeCls: 'bg-purple-600 text-white border-purple-600' },
      { id: 'misread', label: 'Misread Question', short: 'Misread', badgeCls: 'bg-sky-50 text-sky-700 border-sky-200', activeCls: 'bg-sky-600 text-white border-sky-600' }
    ];
    const ERROR_REASON_MAP = new Map(ERROR_REASON_TAGS.map((t) => [t.id, t]));

    // ---- Item 19: Spaced-Repetition Scheduler (1d -> 3d -> 7d -> 21d) ----
    function getEndOfLocalDayMs(nowMs = Date.now()) {
      const d = new Date(nowMs);
      d.setHours(23, 59, 59, 999);
      return d.getTime();
    }

    function computeNextSrsState(prevSrs, outcome, nowMs = Date.now()) {
      const hasPrev = Boolean(prevSrs && typeof prevSrs === 'object' && Number.isFinite(Number(prevSrs.dueAt)));
      if (outcome === 'wrong') {
        const intervalDays = SRS_INTERVAL_DAYS[0];
        return {
          stage: 0,
          intervalDays,
          dueAt: nowMs + intervalDays * SRS_DAY_MS,
          lastReviewedAt: nowMs,
          reps: (prevSrs?.reps || 0) + 1,
          lapses: (prevSrs?.lapses || 0) + 1
        };
      }
      if (outcome === 'correct') {
        if (!hasPrev) return null;
        const curStage = Number.isFinite(Number(prevSrs.stage)) ? Number(prevSrs.stage) : 0;
        const nextStage = Math.min(SRS_INTERVAL_DAYS.length - 1, Math.max(0, curStage + 1));
        const intervalDays = SRS_INTERVAL_DAYS[nextStage];
        return {
          stage: nextStage,
          intervalDays,
          dueAt: nowMs + intervalDays * SRS_DAY_MS,
          lastReviewedAt: nowMs,
          reps: (prevSrs?.reps || 0) + 1,
          lapses: prevSrs?.lapses || 0
        };
      }
      if (outcome === 'schedule') {
        if (hasPrev) return prevSrs;
        const intervalDays = SRS_INTERVAL_DAYS[0];
        return {
          stage: 0,
          intervalDays,
          dueAt: nowMs + intervalDays * SRS_DAY_MS,
          lastReviewedAt: nowMs,
          reps: 0,
          lapses: 0
        };
      }
      return prevSrs || null;
    }

    function updateQuestionSrsInMemory(q, outcome, nowMs = Date.now()) {
      if (!q) return false;
      const next = computeNextSrsState(q.srs, outcome, nowMs);
      let changed = false;
      if (next) {
        q.srs = next;
        changed = true;
      }
      if (outcome === 'wrong') {
        q.lastStatus = 'WRONG';
        changed = true;
      } else if (outcome === 'correct') {
        q.lastStatus = 'CORRECT';
        changed = true;
      }
      return changed;
    }

    function getSrsDueQuestions(list = (typeof state !== 'undefined' ? state.questions : []), nowMs = Date.now()) {
      const endToday = getEndOfLocalDayMs(nowMs);
      return (list || [])
        .filter((q) => q && q.srs && Number.isFinite(Number(q.srs.dueAt)) && Number(q.srs.dueAt) <= endToday)
        .sort((a, b) => {
          const da = Number(a.srs.dueAt) || 0;
          const db = Number(b.srs.dueAt) || 0;
          if (da !== db) return da - db;
          return (b.srs.lapses || 0) - (a.srs.lapses || 0);
        });
    }

    function getSrsSummary(list = (typeof state !== 'undefined' ? state.questions : []), nowMs = Date.now()) {
      const endToday = getEndOfLocalDayMs(nowMs);
      const byStage = [0, 0, 0, 0];
      let dueToday = 0;
      let totalTracked = 0;
      let upcoming = 0;
      for (const q of (list || [])) {
        if (!q || !q.srs || !Number.isFinite(Number(q.srs.dueAt))) continue;
        totalTracked++;
        const st = Math.max(0, Math.min(3, Number(q.srs.stage) || 0));
        byStage[st]++;
        if (Number(q.srs.dueAt) <= endToday) dueToday++;
        else upcoming++;
      }
      return { dueToday, totalTracked, upcoming, byStage };
    }

    // ---- Item 20: 1-Tap Error-Reason Tags & Post-Mortem Analytics ----
    function applyErrorReasonTagToQuestion(q, reasonId, prevSelectedForAttempt = '') {
      if (!q || !ERROR_REASON_MAP.has(reasonId)) return '';
      q.errorReasons = (q.errorReasons && typeof q.errorReasons === 'object') ? { ...q.errorReasons } : {};
      if (prevSelectedForAttempt && ERROR_REASON_MAP.has(prevSelectedForAttempt) && (q.errorReasons[prevSelectedForAttempt] || 0) > 0) {
        q.errorReasons[prevSelectedForAttempt]--;
        if (q.errorReasons[prevSelectedForAttempt] <= 0) delete q.errorReasons[prevSelectedForAttempt];
      }
      if (prevSelectedForAttempt === reasonId) {
        if (q.lastErrorReason === reasonId) q.lastErrorReason = '';
        return '';
      }
      q.errorReasons[reasonId] = (q.errorReasons[reasonId] || 0) + 1;
      q.lastErrorReason = reasonId;
      return reasonId;
    }

    function buildErrorReasonAnalytics(questions = (typeof state !== 'undefined' ? state.questions : []), tests = (typeof state !== 'undefined' ? state.tests : [])) {
      const totalsByReason = {};
      ERROR_REASON_TAGS.forEach((t) => { totalsByReason[t.id] = 0; });
      const chapterMap = new Map();
      const qById = new Map((questions || []).filter(Boolean).map((q) => [q.id, q]));

      const addHit = (subject, topic, qId, reasonId, count = 1) => {
        if (!ERROR_REASON_MAP.has(reasonId) || count <= 0) return;
        totalsByReason[reasonId] = (totalsByReason[reasonId] || 0) + count;
        const subj = subject || 'General';
        const ch = topic || 'General';
        const key = `${subj} › ${ch}`;
        if (!chapterMap.has(key)) {
          chapterMap.set(key, {
            key,
            subject: subj,
            topic: ch,
            counts: { concept_gap: 0, formula_forgot: 0, silly_calc: 0, misread: 0 },
            total: 0,
            questionIds: new Set()
          });
        }
        const rec = chapterMap.get(key);
        rec.counts[reasonId] = (rec.counts[reasonId] || 0) + count;
        rec.total += count;
        if (qId) rec.questionIds.add(qId);
      };

      for (const q of (questions || [])) {
        if (!q) continue;
        const er = q.errorReasons;
        let countedFromMap = false;
        if (er && typeof er === 'object') {
          for (const tag of ERROR_REASON_TAGS) {
            const c = Number(er[tag.id] || 0);
            if (c > 0) {
              addHit(q.subject, q.topic, q.id, tag.id, c);
              countedFromMap = true;
            }
          }
        }
        if (!countedFromMap && q.lastErrorReason && ERROR_REASON_MAP.has(q.lastErrorReason)) {
          addHit(q.subject, q.topic, q.id, q.lastErrorReason, 1);
        }
      }

      for (const t of (tests || [])) {
        for (const it of (t?.items || [])) {
          if (!it || !it.errorReason || !ERROR_REASON_MAP.has(it.errorReason)) continue;
          if (it.questionId && qById.has(it.questionId)) continue;
          addHit(it.subject, it.topic, it.questionId, it.errorReason, 1);
        }
      }

      const totalTagged = Object.values(totalsByReason).reduce((a, b) => a + b, 0);
      const chapterRows = Array.from(chapterMap.values())
        .map((rec) => {
          let domId = '';
          let domCnt = -1;
          for (const tag of ERROR_REASON_TAGS) {
            if (rec.counts[tag.id] > domCnt) {
              domCnt = rec.counts[tag.id];
              domId = tag.id;
            }
          }
          return {
            ...rec,
            questionIds: Array.from(rec.questionIds),
            dominantReason: domId
          };
        })
        .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));

      return { totalsByReason, totalTagged, chapterRows };
    }

    function renderErrorReasonAnalyticsSection() {
      const wrap = document.getElementById('analytics-error-reasons-wrap');
      if (!wrap) return;
      const data = buildErrorReasonAnalytics();
      const total = data.totalTagged;

      const reasonCards = ERROR_REASON_TAGS.map((tag) => {
        const cnt = data.totalsByReason[tag.id] || 0;
        const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
        return `
          <div class="rounded-xl border p-3 ${tag.badgeCls} flex flex-col justify-between gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-extrabold uppercase tracking-wider">${escapeHtml(tag.label)}</span>
              <span class="text-xs font-mono font-bold">${pct}%</span>
            </div>
            <div class="flex items-end justify-between gap-2">
              <span class="text-xl font-black tabular-nums">${cnt}</span>
              ${cnt > 0 ? `<button type="button" data-an-drill-reason="${escapeHtml(tag.id)}" class="px-2 py-0.5 rounded-md bg-white/80 hover:bg-white text-[11px] font-bold border border-current/20 transition">Practice →</button>` : '<span class="text-[10px] opacity-70">No tags yet</span>'}
            </div>
          </div>`;
      }).join('');

      const rowsHtml = data.chapterRows.length === 0
        ? '<p class="text-xs text-slate-500 py-3">Tag wrong answers in Practice Mode or Test Review using the 4 quick reason pills to unlock your per-chapter post-mortem breakdown.</p>'
        : `
          <div class="overflow-x-auto">
            <table class="w-full text-xs text-left min-w-[520px]">
              <thead class="text-[10px] uppercase text-slate-400 border-b border-slate-100">
                <tr>
                  <th class="py-2 pr-2">Chapter</th>
                  <th class="py-2 px-2 text-center">Concept</th>
                  <th class="py-2 px-2 text-center">Formula</th>
                  <th class="py-2 px-2 text-center">Silly / Calc</th>
                  <th class="py-2 px-2 text-center">Misread</th>
                  <th class="py-2 px-2 text-center">Total</th>
                  <th class="py-2 pl-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${data.chapterRows.map((row) => {
                  const dom = ERROR_REASON_MAP.get(row.dominantReason);
                  return `
                    <tr>
                      <td class="py-2 pr-2">
                        <div class="font-bold text-slate-800">${escapeHtml(row.key)}</div>
                        ${dom ? `<span class="inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${dom.badgeCls}">Top: ${escapeHtml(dom.label)}</span>` : ''}
                      </td>
                      <td class="py-2 px-2 text-center font-semibold text-rose-700">${row.counts.concept_gap || 0}</td>
                      <td class="py-2 px-2 text-center font-semibold text-amber-700">${row.counts.formula_forgot || 0}</td>
                      <td class="py-2 px-2 text-center font-semibold text-purple-700">${row.counts.silly_calc || 0}</td>
                      <td class="py-2 px-2 text-center font-semibold text-sky-700">${row.counts.misread || 0}</td>
                      <td class="py-2 px-2 text-center font-extrabold text-slate-900">${row.total}</td>
                      <td class="py-2 pl-2 text-right">
                        <button type="button" data-an-drill-chap="${escapeHtml(row.subject)}|||${escapeHtml(row.topic)}" class="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] transition">Drill (${row.questionIds.length})</button>
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>`;

      wrap.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-bold text-slate-900">Post-Mortem Error-Reason Breakdown</h2>
            <p class="text-[11px] text-slate-500">${total} tagged mistake${total === 1 ? '' : 's'} across ${data.chapterRows.length} chapter${data.chapterRows.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">${reasonCards}</div>
        ${rowsHtml}`;

      wrap.querySelectorAll('[data-an-drill-reason]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rid = btn.dataset.anDrillReason;
          const tag = ERROR_REASON_MAP.get(rid);
          const list = (state.questions || []).filter((q) => q && (q.lastErrorReason === rid || Number(q.errorReasons?.[rid] || 0) > 0));
          if (list.length === 0) return;
          startPracticeWithList(list, `${tag?.label || rid} Mistakes (${list.length} Qs)`);
        });
      });
      wrap.querySelectorAll('[data-an-drill-chap]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [subj, topic] = (btn.dataset.anDrillChap || '').split('|||');
          const list = (state.questions || []).filter((q) => q && (q.subject || 'General') === subj && (q.topic || 'General') === topic && (q.lastErrorReason || Object.keys(q.errorReasons || {}).some((k) => Number(q.errorReasons[k]) > 0)));
          if (list.length === 0) return;
          startPracticeWithList(list, `${subj} › ${topic} — Tagged Mistakes`);
        });
      });
    }

    function renderPracticeErrorReasonPillsHtml(q, selectedTag = '') {
      const activeTag = selectedTag || q?.lastErrorReason || '';
      return `
        <div id="prac-error-reason-bar" class="rounded-xl bg-white/95 border border-rose-200/90 p-3 space-y-2 shadow-2xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-slate-800">Why did you miss this? <span class="text-[11px] font-normal text-slate-500">(1-tap post-mortem tag)</span></span>
            <span id="prac-error-reason-status" class="text-[11px] font-semibold text-rose-600">${activeTag && ERROR_REASON_MAP.has(activeTag) ? `Tagged: ${escapeHtml(ERROR_REASON_MAP.get(activeTag).label)}` : ''}</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${ERROR_REASON_TAGS.map((tag) => {
              const isOn = activeTag === tag.id;
              return `<button type="button" data-err-tag="${escapeHtml(tag.id)}" class="px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${isOn ? tag.activeCls : tag.badgeCls + ' hover:opacity-90'}">${escapeHtml(tag.label)}</button>`;
            }).join('')}
          </div>
        </div>`;
    }

    function wirePracticeErrorReasonPills(q, scopeEl) {
      if (!q || !scopeEl) return;
      scopeEl.querySelectorAll('[data-err-tag]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rid = btn.dataset.errTag;
          const prev = state.practiceCurrentAttemptErrTag || '';
          const next = applyErrorReasonTagToQuestion(q, rid, prev);
          state.practiceCurrentAttemptErrTag = next;
          if (typeof saveQuestionToDB === 'function') await saveQuestionToDB(q);
          const statusEl = scopeEl.querySelector('#prac-error-reason-status');
          if (statusEl) {
            statusEl.textContent = next && ERROR_REASON_MAP.has(next) ? `Tagged: ${ERROR_REASON_MAP.get(next).label}` : '';
          }
          scopeEl.querySelectorAll('[data-err-tag]').forEach((b) => {
            const tag = ERROR_REASON_MAP.get(b.dataset.errTag);
            if (!tag) return;
            const isOn = next === tag.id;
            b.className = `px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${isOn ? tag.activeCls : tag.badgeCls + ' hover:opacity-90'}`;
          });
          if (typeof showToast === 'function') {
            const tag = ERROR_REASON_MAP.get(next);
            showToast(tag ? `Tagged: ${tag.label}` : 'Error tag cleared', 'info');
          }
        });
      });
    }

    // ---- Item 21: 1-Line Takeaway Notes -> Auto Chapter Revision Sheet ----
    function renderTakeawayNoteBarHtml(q) {
      const note = String(q?.notes || '').trim();
      return `
        <div id="prac-takeaway-bar" class="rounded-xl bg-white/95 border border-slate-200/90 p-2.5 sm:p-3 space-y-1.5 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <label for="prac-takeaway-input" class="text-xs font-bold text-slate-800 flex items-center gap-x-1.5 min-w-0 truncate">
              <span class="whitespace-nowrap truncate">📝 <span class="hidden sm:inline">1-Line </span>Takeaway<span class="hidden sm:inline"> / Formula</span> Note</span>
              <span class="hidden sm:inline text-[10px] font-normal text-slate-400">(auto-added to Chapter Revision Sheet)</span>
            </label>
            <button type="button" id="prac-open-rev-sheet-btn" class="text-[11px] font-semibold text-blue-600 hover:underline whitespace-nowrap shrink-0"><span class="hidden sm:inline">View </span>Revision Sheet →</button>
          </div>
          <div class="flex items-center gap-2">
            <input id="prac-takeaway-input" type="text" maxlength="280" value="${escapeHtml(note)}" placeholder="e.g. Key formula or trap..." class="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            <button type="button" id="prac-takeaway-save-btn" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 transition">Save Note</button>
          </div>
        </div>`;
    }

    function wireTakeawayNoteBar(q, scopeEl) {
      if (!q || !scopeEl) return;
      const inp = scopeEl.querySelector('#prac-takeaway-input');
      const saveBtn = scopeEl.querySelector('#prac-takeaway-save-btn');
      const openBtn = scopeEl.querySelector('#prac-open-rev-sheet-btn');
      const commit = async () => {
        if (!inp) return;
        const val = inp.value.trim();
        q.notes = val;
        if (typeof saveQuestionToDB === 'function') await saveQuestionToDB(q);
        if (typeof showToast === 'function') {
          showToast(val ? 'Takeaway note saved to Chapter Revision Sheet!' : 'Takeaway note cleared.', val ? 'success' : 'info');
        }
      };
      saveBtn?.addEventListener('click', commit);
      inp?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          commit();
          inp.blur();
        }
      });
      openBtn?.addEventListener('click', () => {
        openChapterRevisionSheetModal({ subject: q.subject || 'ALL', chapter: q.topic || 'ALL' });
      });
    }

    function compileChapterRevisionSheet(questions = (typeof state !== 'undefined' ? state.questions : []), { subject = 'ALL', chapter = 'ALL', query = '' } = {}) {
      const qLower = String(query || '').trim().toLowerCase();
      const groupsMap = new Map();
      let totalNotes = 0;

      for (const q of (questions || [])) {
        if (!q) continue;
        const note = String(q.notes || '').trim();
        if (!note) continue;
        const subj = q.subject || 'General';
        const ch = q.topic || 'General';
        if (subject !== 'ALL' && subj !== subject) continue;
        if (chapter !== 'ALL' && ch !== chapter) continue;
        if (qLower) {
          const hay = `${note} ${subj} ${ch} ${q.subtopic || ''} ${q.pyqYear || ''} ${q.module || ''}`.toLowerCase();
          if (!hay.includes(qLower)) continue;
        }
        const key = `${subj} › ${ch}`;
        if (!groupsMap.has(key)) groupsMap.set(key, { key, subject: subj, topic: ch, items: [] });
        groupsMap.get(key).items.push(q);
        totalNotes++;
      }

      const groups = Array.from(groupsMap.values()).sort((a, b) => a.key.localeCompare(b.key));
      return { totalNotes, groups };
    }

    function compileRevisionFlashcards(questions = (typeof state !== 'undefined' ? state.questions : []), filters = {}) {
      const sheet = compileChapterRevisionSheet(questions, filters);
      const cards = [];
      for (const grp of sheet.groups) {
        for (const q of grp.items) {
          cards.push({
            id: q.id,
            subject: grp.subject,
            topic: grp.topic,
            note: String(q.notes || '').trim(),
            text: String(q.text || '').trim(),
            imageDataUrl: q.imageDataUrl || '',
            qNum: q.qNum || 0,
            pyqYear: q.pyqYear || '',
            subtopic: q.subtopic || ''
          });
        }
      }
      return cards;
    }

    function openChapterRevisionSheetModal({ subject = 'ALL', chapter = 'ALL' } = {}) {
      const modal = document.getElementById('fp-revision-sheet-modal');
      if (!modal) return;
      const subjSel = document.getElementById('fp-rev-subj-filter');
      const chapSel = document.getElementById('fp-rev-chap-filter');
      const searchInp = document.getElementById('fp-rev-search');
      const listEl = document.getElementById('fp-rev-list');
      const countEl = document.getElementById('fp-rev-count');

      const notedQs = (state.questions || []).filter((q) => q && String(q.notes || '').trim().length > 0);
      const subjects = Array.from(new Set(notedQs.map((q) => q.subject || 'General'))).sort();
      if (subjSel) {
        subjSel.innerHTML = `<option value="ALL">All Subjects</option>` + subjects.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        subjSel.value = subjects.includes(subject) ? subject : 'ALL';
      }

      const syncChapters = () => {
        if (!chapSel) return;
        const curSubj = subjSel?.value || 'ALL';
        const chaps = Array.from(new Set(
          notedQs.filter((q) => curSubj === 'ALL' || (q.subject || 'General') === curSubj).map((q) => q.topic || 'General')
        )).sort();
        const prev = chapSel.value || chapter;
        chapSel.innerHTML = `<option value="ALL">All Chapters</option>` + chaps.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        chapSel.value = chaps.includes(prev) ? prev : (chaps.includes(chapter) ? chapter : 'ALL');
      };

      let flashcardMode = false;
      let flashcardIdx = 0;
      let flashcardFlipped = false;

      const fcView = document.getElementById('fp-rev-flashcard-view');
      const fcBtn = document.getElementById('fp-rev-flashcard-btn');
      const fcProg = document.getElementById('fp-fc-progress');
      const fcMeta = document.getElementById('fp-fc-meta');
      const fcPrompt = document.getElementById('fp-fc-prompt');
      const fcAnswerBox = document.getElementById('fp-fc-answer-box');
      const fcNote = document.getElementById('fp-fc-note');
      const fcFlipBtn = document.getElementById('fp-fc-flip-btn');
      const fcPrevBtn = document.getElementById('fp-fc-prev-btn');
      const fcNextBtn = document.getElementById('fp-fc-next-btn');
      const fcOpenQBtn = document.getElementById('fp-fc-open-q-btn');

      const getCurrentFilters = () => ({
        subject: subjSel?.value || 'ALL',
        chapter: chapSel?.value || 'ALL',
        query: searchInp?.value || ''
      });

      const renderFlashcards = () => {
        const cards = compileRevisionFlashcards(state.questions, getCurrentFilters());
        if (fcView) fcView.classList.toggle('hidden', !flashcardMode);
        if (listEl) listEl.classList.toggle('hidden', flashcardMode);
        if (fcBtn) fcBtn.textContent = flashcardMode ? 'List View' : 'Flashcard Drill';
        if (!flashcardMode) return;
        if (cards.length === 0) {
          if (fcProg) fcProg.textContent = '0 / 0';
          if (fcMeta) fcMeta.textContent = '';
          if (fcPrompt) fcPrompt.innerHTML = '<p class="text-slate-500">No takeaway notes match this filter yet.</p>';
          if (fcAnswerBox) fcAnswerBox.classList.add('hidden');
          if (fcOpenQBtn) fcOpenQBtn.disabled = true;
          return;
        }
        flashcardIdx = Math.max(0, Math.min(cards.length - 1, flashcardIdx));
        const card = cards[flashcardIdx];
        if (fcProg) fcProg.textContent = `Card ${flashcardIdx + 1} / ${cards.length}`;
        if (fcMeta) fcMeta.textContent = [card.subject, card.topic, card.pyqYear, card.subtopic].filter(Boolean).join(' › ');
        if (fcPrompt) {
          fcPrompt.innerHTML = card.imageDataUrl
            ? `<img src="${card.imageDataUrl}" class="fp-crop-img max-h-56 mx-auto rounded-lg border border-slate-200 object-contain" alt="Flashcard question" />`
            : `<p class="leading-relaxed">${escapeHtml(card.text || `${card.subject} › ${card.topic} (Q${card.qNum || flashcardIdx + 1})`)}</p>`;
        }
        if (fcNote) fcNote.textContent = card.note;
        if (fcAnswerBox) fcAnswerBox.classList.toggle('hidden', !flashcardFlipped);
        if (fcFlipBtn) fcFlipBtn.textContent = flashcardFlipped ? 'Hide Takeaway (Space)' : 'Reveal Takeaway (Space)';
        if (fcPrevBtn) fcPrevBtn.disabled = flashcardIdx === 0;
        if (fcNextBtn) fcNextBtn.disabled = flashcardIdx >= cards.length - 1;
        if (fcOpenQBtn) {
          fcOpenQBtn.disabled = false;
          fcOpenQBtn.onclick = () => {
            const targetQ = (state.questions || []).find((x) => x.id === card.id);
            if (!targetQ) return;
            modal.classList.add('hidden');
            startPracticeWithList([targetQ], `${card.subject} › ${card.topic}`);
          };
        }
      };

      const render = () => {
        const filters = getCurrentFilters();
        const sheet = compileChapterRevisionSheet(state.questions, filters);
        if (countEl) countEl.textContent = `${sheet.totalNotes} takeaway note${sheet.totalNotes === 1 ? '' : 's'} across ${sheet.groups.length} chapter${sheet.groups.length === 1 ? '' : 's'}`;
        if (flashcardMode) {
          renderFlashcards();
          return;
        }
        if (!listEl) return;
        if (sheet.groups.length === 0) {
          listEl.innerHTML = `<div class="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">No 1-line takeaway notes saved yet for this filter. Solve a question in Practice Mode and save a short takeaway/formula note to build your revision sheet automatically.</div>`;
          return;
        }
        listEl.innerHTML = sheet.groups.map((grp) => `
          <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h4 class="text-xs font-extrabold text-slate-900 uppercase tracking-wider">${escapeHtml(grp.key)}</h4>
              <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">${grp.items.length} note${grp.items.length === 1 ? '' : 's'}</span>
            </div>
            <div class="space-y-2">
              ${grp.items.map((q, idx) => `
                <div class="rounded-lg bg-white border border-slate-200 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div class="min-w-0 space-y-1">
                    <p class="text-xs sm:text-sm font-medium text-slate-900 leading-snug">${escapeHtml(q.notes)}</p>
                    <div class="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                      <span class="font-mono font-bold bg-slate-100 px-1.5 py-0.5 rounded">Q${q.qNum || idx + 1}</span>
                      ${q.module ? `<span>${escapeHtml(q.module)}</span>` : ''}
                      ${q.pyqYear ? `<span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">${escapeHtml(q.pyqYear)}</span>` : ''}
                      ${q.subtopic ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">${escapeHtml(q.subtopic)}</span>` : ''}
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-rev-open-q="${escapeHtml(q.id)}" class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition">Open Q →</button>
                    <button type="button" data-rev-del-note="${escapeHtml(q.id)}" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-semibold transition" title="Clear note">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        `).join('');

        listEl.querySelectorAll('[data-rev-open-q]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const qId = btn.dataset.revOpenQ;
            const targetQ = (state.questions || []).find((x) => x.id === qId);
            if (!targetQ) return;
            const chapQs = notedQs.filter((x) => (x.subject || 'General') === (targetQ.subject || 'General') && (x.topic || 'General') === (targetQ.topic || 'General'));
            const startIdx = Math.max(0, chapQs.findIndex((x) => x.id === qId));
            modal.classList.add('hidden');
            startPracticeWithList(chapQs.length ? chapQs : [targetQ], `${targetQ.subject || 'General'} › ${targetQ.topic || 'Revision'}`, false, startIdx);
          });
        });
        listEl.querySelectorAll('[data-rev-del-note]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const targetQ = (state.questions || []).find((x) => x.id === btn.dataset.revDelNote);
            if (!targetQ) return;
            targetQ.notes = '';
            if (typeof saveQuestionToDB === 'function') await saveQuestionToDB(targetQ);
            render();
            if (typeof showToast === 'function') showToast('Takeaway note removed.', 'info');
          });
        });
      };

      syncChapters();
      render();

      if (fcBtn) {
        fcBtn.onclick = () => {
          flashcardMode = !flashcardMode;
          flashcardIdx = 0;
          flashcardFlipped = false;
          render();
        };
      }
      if (fcFlipBtn) {
        fcFlipBtn.onclick = () => {
          flashcardFlipped = !flashcardFlipped;
          renderFlashcards();
        };
      }
      if (fcPrevBtn) {
        fcPrevBtn.onclick = () => {
          if (flashcardIdx > 0) {
            flashcardIdx--;
            flashcardFlipped = false;
            renderFlashcards();
          }
        };
      }
      if (fcNextBtn) {
        fcNextBtn.onclick = () => {
          const cards = compileRevisionFlashcards(state.questions, getCurrentFilters());
          if (flashcardIdx < cards.length - 1) {
            flashcardIdx++;
            flashcardFlipped = false;
            renderFlashcards();
          }
        };
      }

      if (subjSel) subjSel.onchange = () => { syncChapters(); flashcardIdx = 0; flashcardFlipped = false; render(); };
      if (chapSel) chapSel.onchange = () => { flashcardIdx = 0; flashcardFlipped = false; render(); };
      if (searchInp) searchInp.oninput = () => { flashcardIdx = 0; flashcardFlipped = false; render(); };

      const onFcKey = (e) => {
        if (modal.classList.contains('hidden') || !flashcardMode) return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
        if (e.key === ' ') { e.preventDefault(); fcFlipBtn?.click(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); fcPrevBtn?.click(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); fcNextBtn?.click(); }
      };
      modal._fcKeyHandler && document.removeEventListener('keydown', modal._fcKeyHandler);
      modal._fcKeyHandler = onFcKey;
      document.addEventListener('keydown', onFcKey);

      const closeBtn = document.getElementById('fp-rev-close-btn');
      if (closeBtn) closeBtn.onclick = () => { flashcardMode = false; modal.classList.add('hidden'); };
      const exportBtn = document.getElementById('fp-rev-export-md-btn');
      if (exportBtn) {
        exportBtn.onclick = () => {
          const sheet = compileChapterRevisionSheet(state.questions, {
            subject: subjSel?.value || 'ALL',
            chapter: chapSel?.value || 'ALL',
            query: searchInp?.value || ''
          });
          if (sheet.totalNotes === 0) {
            showToast('No takeaway notes to export.', 'info');
            return;
          }
          const lines = ['# ForgePrep — Chapter Revision Sheet', `Generated: ${new Date().toLocaleString()}`, ''];
          for (const g of sheet.groups) {
            lines.push(`## ${g.key}`, '');
            for (const q of g.items) {
              const tags = [q.qNum ? `Q${q.qNum}` : '', q.pyqYear || '', q.subtopic || ''].filter(Boolean).join(' • ');
              lines.push(`- ${q.notes}${tags ? ` *(${tags})*` : ''}`);
            }
            lines.push('');
          }
          const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'ForgePrep_Revision_Sheet.md';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1200);
          showToast('Exported Chapter Revision Sheet (.md)!', 'success');
        };
      }

      modal.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    // ---- Item 23: 1-Click "Weak-Spot Timed Sprint" (Never includes Subjective!) ----
    function selectWeakSpotSprintQuestions(questions = (typeof state !== 'undefined' ? state.questions : []), targetCount = 15, subjectFilter = 'ALL') {
      const pool = (questions || []).filter((q) => {
        if (!q || q.type === 'Subjective') return false;
        if (subjectFilter && subjectFilter !== 'ALL' && (q.subject || 'General') !== subjectFilter) return false;
        return true;
      });
      if (pool.length === 0) return [];

      // Prefer questions that have an answer key so sprint grading is meaningful
      const keyed = pool.filter((q) => String(q.correctAnswer || '').trim() !== '');
      const workingPool = keyed.length >= Math.min(targetCount, pool.length) ? keyed : pool;

      const chapBuckets = new Map();
      for (const q of workingPool) {
        const ck = `${q.subject || 'General'}|||${q.topic || 'General'}`;
        if (!chapBuckets.has(ck)) chapBuckets.set(ck, { key: ck, qs: [], att: 0, cor: 0 });
        const b = chapBuckets.get(ck);
        b.qs.push(q);
        b.att += (q.stats?.attempts || 0);
        b.cor += (q.stats?.correct || 0);
      }

      const rankedChapters = Array.from(chapBuckets.values()).map((b) => {
        const acc = b.att > 0 ? (b.cor / b.att) : null;
        // Priority tier: 0 = weak (<60%), 1 = unattempted, 2 = medium/strong (>=60%)
        const tier = acc !== null && acc < 0.6 ? 0 : (acc === null ? 1 : 2);
        return { ...b, acc, tier };
      }).sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        if (a.tier === 0) return (a.acc ?? 0) - (b.acc ?? 0);
        if (a.tier === 1) return b.qs.length - a.qs.length;
        return (a.acc ?? 1) - (b.acc ?? 1);
      });

      const scoreQPriority = (q) => {
        const att = q.stats?.attempts || 0;
        const cor = q.stats?.correct || 0;
        if (q.lastStatus === 'WRONG' || (att > 0 && cor < att)) return 30;
        if (q.srs && Number(q.srs.dueAt) <= getEndOfLocalDayMs()) return 25;
        if (att === 0) return 20;
        return 5;
      };

      rankedChapters.forEach((ch) => {
        ch.qs.sort((a, b) => scoreQPriority(b) - scoreQPriority(a) || (a.stats?.attempts || 0) - (b.stats?.attempts || 0));
      });

      // Round-robin pick across weak & unattempted chapters for balanced weak-spot coverage
      const selected = [];
      const usedIds = new Set();
      let round = 0;
      while (selected.length < targetCount) {
        let addedInRound = false;
        for (const ch of rankedChapters) {
          if (selected.length >= targetCount) break;
          if (round < ch.qs.length) {
            const q = ch.qs[round];
            if (q && q.type !== 'Subjective' && !usedIds.has(q.id)) {
              usedIds.add(q.id);
              selected.push(q);
              addedInRound = true;
            }
          }
        }
        if (!addedInRound) break;
        round++;
      }
      return selected;
    }

    async function launchWeakSpotTimedSprint(targetCount = 15, durationMin = 30, subjectFilter = 'ALL') {
      const selected = selectWeakSpotSprintQuestions(state.questions, targetCount, subjectFilter)
        .filter((q) => q && q.type !== 'Subjective');
      if (selected.length === 0) {
        if (typeof showToast === 'function') showToast('No objective/numerical questions available for a Timed Sprint yet!', 'info');
        return;
      }
      if (typeof hydrateQuestionsBatch === 'function') {
        await hydrateQuestionsBatch(selected.map((q) => q.id));
      }
      const hydrated = selected
        .map((q) => (state.questions || []).find((x) => x.id === q.id) || q)
        .filter((q) => q && q.type !== 'Subjective');
      const subjLbl = subjectFilter && subjectFilter !== 'ALL' ? ` (${subjectFilter})` : '';
      window.launchCbtFromQuestionSet(
        `Weak-Spot Sprint${subjLbl} — ${hydrated.length} Qs / ${durationMin}m`,
        hydrated,
        durationMin
      );
    }

    // ---- Item 24: Cross-Book Duplicate PYQ Detector + Perceptual dHash ----
    function hammingDistanceHex64(h1, h2) {
      if (!h1 || !h2 || h1.length !== 16 || h2.length !== 16) return 999;
      let dist = 0;
      for (let i = 0; i < 16; i++) {
        const x = (parseInt(h1[i], 16) ^ parseInt(h2[i], 16)) & 0xF;
        if (x) dist += ((x & 1) + ((x >> 1) & 1) + ((x >> 2) & 1) + ((x >> 3) & 1));
      }
      return dist;
    }

    async function computePerceptualDHashFromDataUrl(dataUrl) {
      if (!dataUrl || typeof document === 'undefined' || typeof Image === 'undefined') return '';
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = dataUrl;
        });
        const c = document.createElement('canvas');
        c.width = 9;
        c.height = 8;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return '';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 9, 8);
        ctx.drawImage(img, 0, 0, 9, 8);
        const data = ctx.getImageData(0, 0, 9, 8).data;
        let bits = '';
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            const idxL = (y * 9 + x) * 4;
            const idxR = (y * 9 + x + 1) * 4;
            const gL = data[idxL] * 0.299 + data[idxL + 1] * 0.587 + data[idxL + 2] * 0.114;
            const gR = data[idxR] * 0.299 + data[idxR + 1] * 0.587 + data[idxR + 2] * 0.114;
            bits += gL < gR ? '1' : '0';
          }
        }
        let hex = '';
        for (let i = 0; i < 64; i += 4) {
          hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
        }
        return hex;
      } catch {
        return '';
      }
    }

    function detectBookSourceFamily(q) {
      const hay = `${q?.bookName || ''} ${q?.sourcePdf || ''} ${q?.module || ''} ${q?.exercise || ''}`.toLowerCase();
      if (/eduniti|mohit\s*goenka|challenge\s*\d+|rank\s*booster/.test(hay)) return 'Eduniti';
      if (/consolidate|block-\d+/i.test(hay)) return 'Consolidates';
      if (/allen|kota|exercise-?j[ma]|o-1|s-1|race|grp/i.test(hay)) return 'Allen';
      return 'Bank';
    }

    function extractDupPyqYearKey(q) {
      const raw = `${q?.pyqYear || ''} ${q?.collection || ''} ${q?.exercise || ''} ${q?.text || ''} ${q?.sourcePdf || ''}`;
      const m = raw.match(/\b(20[0-2]\d)\b/);
      if (!m) return '';
      const yr = m[1];
      if (/\b(?:adv(?:anced)?|ja)\b/i.test(raw)) return `${yr}-ADV`;
      if (/\b(?:main|jm)\b/i.test(raw)) return `${yr}-MAIN`;
      return yr;
    }

    function normalizeDupChapterName(topic) {
      const raw = String(topic || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
      if (!raw) return '';
      if (/kinematics|motion\s+in\s+a\s+straight|motion\s+in\s+a\s+plane|rectilinear|projectile/.test(raw)) return 'kinematics';
      if (/alternating\s+current|\bac\b/.test(raw)) return 'alternating current';
      if (/rotational|rigid\s+body|moment\s+of\s+inertia/.test(raw)) return 'rotational motion';
      if (/electrostatic|gauss|electric\s+field/.test(raw)) return 'electrostatics';
      if (/current\s+electricity|circuits?/.test(raw)) return 'current electricity';
      if (/magnet(?:ic|ism)|emi|electromagnetic\s+induction/.test(raw)) return raw.includes('induction') ? 'emi' : 'magnetism';
      if (/geometrical\s+optics|ray\s+optics/.test(raw)) return 'ray optics';
      if (/chemical\s+bonding|molecular\s+structure/.test(raw)) return 'chemical bonding';
      if (/coordination\s+compound/.test(raw)) return 'coordination compounds';
      if (/definite\s+integr/.test(raw)) return 'definite integration';
      return raw.replace(/\b(?:and|the|of|in|for|part|unit|chapter)\b/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function normalizeDupAnswerKey(q) {
      if (!q || q.type === 'Subjective') return '';
      const ans = String(q.correctAnswer || '').trim().toUpperCase();
      if (!ans) return '';
      if (typeof isOptionBasedType === 'function' && isOptionBasedType(q.type)) {
        const mc = typeof normalizeMultiCorrect === 'function' ? normalizeMultiCorrect(ans) : '';
        if (mc) return mc;
      }
      if (/^[A-D](?:\s*,\s*[A-D])*$/.test(ans)) {
        return ans.replace(/\s+/g, '').split(',').sort().join(',');
      }
      if (/^[1-4](?:\s*,\s*[1-4])*$/.test(ans)) {
        const dMap = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
        return Array.from(new Set(ans.replace(/\s+/g, '').split(',').map((d) => dMap[d]).filter(Boolean))).sort().join(',');
      }
      const n = parseFloat(ans);
      if (Number.isFinite(n) && /^-?\d+(?:\.\d+)?$/.test(ans)) return String(n);
      return ans.replace(/\s+/g, '');
    }

    function getQuestionDistinctSourceBucket(q) {
      return `${detectBookSourceFamily(q)}|${String(q?.bookName || q?.sourcePdf || q?.module || '').trim().toLowerCase()}`;
    }

    function areQuestionsCrossBookDuplicates(a, b) {
      if (!a || !b || a.id === b.id) return null;
      const srcA = getQuestionDistinctSourceBucket(a);
      const srcB = getQuestionDistinctSourceBucket(b);
      if (srcA === srcB) return null;
      if (a.subject && b.subject && a.subject !== b.subject) return null;

      const keyA = normalizeDupAnswerKey(a);
      const keyB = normalizeDupAnswerKey(b);
      const yrA = extractDupPyqYearKey(a);
      const yrB = extractDupPyqYearKey(b);
      const yrBaseA = yrA.slice(0, 4);
      const yrBaseB = yrB.slice(0, 4);
      const sameYear = Boolean(yrBaseA && yrBaseB && yrBaseA === yrBaseB);
      const chA = normalizeDupChapterName(a.topic);
      const chB = normalizeDupChapterName(b.topic);
      const sameChap = Boolean(chA && chB && (chA === chB || chA.includes(chB) || chB.includes(chA)));
      const hasHashes = Boolean(a.pHash && b.pHash && a.pHash.length === 16 && b.pHash.length === 16);
      const pDist = hasHashes ? hammingDistanceHex64(a.pHash, b.pHash) : 999;

      const txtA = String(a.text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const txtB = String(b.text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const sameText = txtA.length >= 30 && txtB.length >= 30 && txtA.slice(0, 140) === txtB.slice(0, 140);

      if (hasHashes && pDist > 18 && !sameText) return null;

      const reasons = [];
      if (sameText) reasons.push('Text Match');
      if (hasHashes && pDist <= 10) reasons.push(`Visual ${Math.round(((64 - pDist) / 64) * 100)}%`);
      if (sameYear) reasons.push(`PYQ ${yrBaseA}`);
      if (sameChap) reasons.push('Same Chapter');
      if (keyA && keyB && keyA === keyB) reasons.push(`Key ${keyA}`);

      if (sameText) return { score: 100, reasons };
      if (hasHashes && pDist <= 6 && ((keyA && keyB && keyA === keyB) || sameChap)) {
        return { score: 95 - pDist, reasons };
      }
      if (keyA && keyB && keyA === keyB && sameYear && sameChap && (!hasHashes || pDist <= 14)) {
        return { score: hasHashes ? (90 - pDist) : 78, reasons };
      }
      if (hasHashes && pDist <= 10 && keyA && keyB && keyA === keyB && (sameYear || sameChap)) {
        return { score: 88 - pDist, reasons };
      }
      return null;
    }

    function findCrossBookPyqDuplicates(questions = (typeof state !== 'undefined' ? state.questions : [])) {
      const pool = (questions || []).filter((q) => q && !q.isTestOnly && !q.savedTestId && !q.sourceTestId);
      // Pre-bucket by Subject + AnswerKey (or text prefix) to stay O(N) fast on 5,000+ Qs
      const buckets = new Map();
      for (const q of pool) {
        const subj = q.subject || 'General';
        const key = normalizeDupAnswerKey(q);
        const bk = key ? `${subj}::${key}` : `${subj}::__nokey__`;
        if (!buckets.has(bk)) buckets.set(bk, []);
        buckets.get(bk).push(q);
      }

      const parent = new Map();
      const findRoot = (id) => {
        let cur = id;
        while (parent.get(cur) !== cur) cur = parent.get(cur);
        let p = id;
        while (p !== cur) { const nxt = parent.get(p); parent.set(p, cur); p = nxt; }
        return cur;
      };
      const union = (a, b) => {
        const ra = findRoot(a), rb = findRoot(b);
        if (ra !== rb) parent.set(rb, ra);
      };
      const pairReasonMap = new Map();

      for (const group of buckets.values()) {
        if (group.length < 2) continue;
        for (let i = 0; i < group.length; i++) {
          const qi = group[i];
          if (!parent.has(qi.id)) parent.set(qi.id, qi.id);
          for (let j = i + 1; j < group.length; j++) {
            const qj = group[j];
            if (!parent.has(qj.id)) parent.set(qj.id, qj.id);
            const match = areQuestionsCrossBookDuplicates(qi, qj);
            if (match) {
              union(qi.id, qj.id);
              pairReasonMap.set(`${qi.id}|${qj.id}`, match);
            }
          }
        }
      }

      const clusterMap = new Map();
      for (const q of pool) {
        if (!parent.has(q.id)) continue;
        const root = findRoot(q.id);
        if (!clusterMap.has(root)) clusterMap.set(root, []);
        clusterMap.get(root).push(q);
      }

      const clusters = [];
      const hiddenDuplicateIds = new Set();
      for (const members of clusterMap.values()) {
        if (members.length < 2) continue;
        const solvedMembers = members.filter((m) => (m.stats?.attempts || 0) > 0);
        const hasSolved = solvedMembers.length > 0;
        const primary = solvedMembers[0] || members[0];
        if (hasSolved) {
          for (const m of members) {
            if (m.id !== primary.id) hiddenDuplicateIds.add(m.id);
          }
        }
        const firstMatch = pairReasonMap.get(`${members[0].id}|${members[1].id}`) || pairReasonMap.get(`${members[1].id}|${members[0].id}`);
        clusters.push({
          id: primary.id,
          primaryId: primary.id,
          members,
          hasSolved,
          sources: Array.from(new Set(members.map((m) => detectBookSourceFamily(m)))),
          reasons: firstMatch?.reasons || ['Cross-Book PYQ Match']
        });
      }

      const result = { clusters, hiddenDuplicateIds, scannedCount: pool.length };
      if (typeof window !== 'undefined') window._crossBookDupCache = result;
      return result;
    }

    function isHideSolvedDuplicatesEnabled() {
      try { return localStorage.getItem(HIDE_SOLVED_DUPS_KEY) === '1'; }
      catch { return false; }
    }

    function setHideSolvedDuplicatesEnabled(enabled) {
      const val = Boolean(enabled);
      try { localStorage.setItem(HIDE_SOLVED_DUPS_KEY, val ? '1' : '0'); } catch {}
      if (typeof storageMode !== 'undefined' && storageMode === 'indexeddb' && typeof idbPut === 'function') {
        idbPut('meta', { key: 'hide_solved_duplicates', value: val }).catch(() => {});
      }
      if (typeof window !== 'undefined') window._crossBookDupCache = null;
      syncHideSolvedDuplicatesTogglesUI();
      return val;
    }

    function getHiddenSolvedDuplicateIdSet() {
      if (!isHideSolvedDuplicatesEnabled()) return new Set();
      const cache = (typeof window !== 'undefined' && window._crossBookDupCache)
        ? window._crossBookDupCache
        : findCrossBookPyqDuplicates(typeof state !== 'undefined' ? state.questions : []);
      return cache?.hiddenDuplicateIds || new Set();
    }

    function syncHideSolvedDuplicatesTogglesUI() {
      const on = isHideSolvedDuplicatesEnabled();
      document.querySelectorAll('[data-hide-solved-dups-toggle]').forEach((el) => {
        if (el.type === 'checkbox') el.checked = on;
      });
    }

    async function backfillQuestionPerceptualHashes(onProgress = null) {
      const candidates = (state.questions || []).filter((q) => q && !q.pHash && (q.imageDataUrl || q._hasImage) && !q.isTestOnly);
      if (candidates.length === 0) return { updated: 0 };
      let updated = 0;
      const BATCH = 25;
      for (let i = 0; i < candidates.length; i += BATCH) {
        const slice = candidates.slice(i, i + BATCH);
        if (typeof idbGetBatchByKeys === 'function' && storageMode === 'indexeddb') {
          const fullRecs = await idbGetBatchByKeys('questions', slice.map((q) => q.id));
          const toPut = [];
          for (const rec of fullRecs) {
            if (!rec || rec.pHash || !rec.imageDataUrl) continue;
            const pHash = await computePerceptualDHashFromDataUrl(rec.imageDataUrl);
            if (pHash) {
              rec.pHash = pHash;
              toPut.push(rec);
              const mem = (state.questions || []).find((x) => x.id === rec.id);
              if (mem) mem.pHash = pHash;
              updated++;
            }
          }
          if (toPut.length > 0 && typeof idbPutBatch === 'function') {
            await idbPutBatch('questions', toPut);
          }
        } else {
          for (const q of slice) {
            if (q.imageDataUrl) {
              const pHash = await computePerceptualDHashFromDataUrl(q.imageDataUrl);
              if (pHash) { q.pHash = pHash; updated++; }
            }
          }
        }
        if (typeof onProgress === 'function') onProgress(Math.min(candidates.length, i + BATCH), candidates.length, updated);
        await new Promise((r) => setTimeout(r, 0));
      }
      if (updated > 0 && typeof flushQuestionsLightIndexNow === 'function') {
        await flushQuestionsLightIndexNow();
      }
      if (typeof window !== 'undefined') window._crossBookDupCache = null;
      return { updated };
    }

    function openCrossBookDuplicateModal() {
      const modal = document.getElementById('fp-dup-pyq-modal');
      if (!modal) return;
      const listEl = document.getElementById('fp-dup-list');
      const summaryEl = document.getElementById('fp-dup-summary');
      const hideChk = document.getElementById('fp-dup-hide-solved-chk');
      const scanBtn = document.getElementById('fp-dup-scan-phash-btn');
      const closeBtn = document.getElementById('fp-dup-close-btn');

      if (hideChk) {
        hideChk.checked = isHideSolvedDuplicatesEnabled();
        hideChk.onchange = () => {
          setHideSolvedDuplicatesEnabled(hideChk.checked);
          if (typeof renderBank === 'function') renderBank();
          if (typeof renderPracticeHub === 'function') renderPracticeHub();
          showToast(hideChk.checked ? 'Hiding already-solved duplicate PYQs across books.' : 'Showing all duplicate PYQs.', 'info');
        };
      }

      const renderDups = () => {
        const res = findCrossBookPyqDuplicates(state.questions);
        const missingPHash = (state.questions || []).filter((q) => q && !q.pHash && (q.imageDataUrl || q._hasImage) && !q.isTestOnly).length;
        if (summaryEl) {
          summaryEl.textContent = `${res.clusters.length} cross-book duplicate PYQ group${res.clusters.length === 1 ? '' : 's'} found • ${res.hiddenDuplicateIds.size} redundant cop${res.hiddenDuplicateIds.size === 1 ? 'y' : 'ies'} with an already-solved twin${missingPHash > 0 ? ` (${missingPHash} Qs pending visual hash)` : ''}`;
        }
        if (!listEl) return;
        if (res.clusters.length === 0) {
          listEl.innerHTML = `<div class="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">No cross-book duplicate PYQs matched yet. Click <strong>Scan Visual Image Hashes</strong> above to compute 64-bit perceptual hashes across Eduniti, Allen, and Consolidates.</div>`;
          return;
        }
        listEl.innerHTML = res.clusters.slice(0, 60).map((cl) => `
          <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span class="font-extrabold text-slate-900">${escapeHtml(cl.members[0].subject || 'Physics')} › ${escapeHtml(cl.members[0].topic || 'Chapter')}</span>
                ${cl.reasons.map((r) => `<span class="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">${escapeHtml(r)}</span>`).join('')}
              </div>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${cl.hasSolved ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'}">${cl.hasSolved ? 'Solved Copy Exists ✓' : 'Unsolved'}</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${cl.members.map((m) => {
                const fam = detectBookSourceFamily(m);
                const att = m.stats?.attempts || 0;
                return `
                  <div class="rounded-lg bg-white border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <div class="min-w-0">
                      <p class="font-bold text-slate-800 truncate">${escapeHtml(fam)} • ${escapeHtml(m.bookName || m.sourcePdf || m.module || 'Question Bank')}</p>
                      <p class="text-[10px] text-slate-500 truncate">${escapeHtml(m.topic || '')} ${m.exercise ? `• ${escapeHtml(m.exercise)}` : ''} • Q${m.qNum || '?'} • ${att > 0 ? `${att}× solved` : 'Unattempted'}</p>
                    </div>
                    <button type="button" data-dup-open-q="${escapeHtml(m.id)}" class="px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold shrink-0">Open →</button>
                  </div>`;
              }).join('')}
            </div>
          </div>
        `).join('');

        listEl.querySelectorAll('[data-dup-open-q]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const q = (state.questions || []).find((x) => x.id === btn.dataset.dupOpenQ);
            if (!q) return;
            modal.classList.add('hidden');
            startPracticeWithList([q], `${q.subject || ''} › ${q.topic || 'Duplicate PYQ'}`);
          });
        });
      };

      if (scanBtn) {
        scanBtn.onclick = async () => {
          scanBtn.disabled = true;
          const origTxt = scanBtn.textContent;
          scanBtn.textContent = 'Hashing images...';
          const res = await backfillQuestionPerceptualHashes((done, total) => {
            scanBtn.textContent = `Hashing ${done}/${total}...`;
          });
          scanBtn.disabled = false;
          scanBtn.textContent = origTxt;
          renderDups();
          showToast(`Visual pHash scan complete (${res.updated} image${res.updated === 1 ? '' : 's'} indexed).`, 'success');
        };
      }
      if (closeBtn) closeBtn.onclick = () => modal.classList.add('hidden');

      renderDups();
      modal.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    // ---- Dashboard Rendering for Item 19 (Due Today) & Item 23 (Weak-Spot Timed Sprint) ----
    function renderHomeSrsAndSprintCards() {
      const srsCard = document.getElementById('home-srs-card');
      if (srsCard) {
        const srs = getSrsSummary(state.questions);
        const dueQs = getSrsDueQuestions(state.questions);
        srsCard.innerHTML = `
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Spaced Repetition (1d → 3d → 7d → 21d)</p>
              <h2 class="text-base font-bold text-slate-900 mt-0.5"><span id="home-srs-due-count">${srs.dueToday}</span> Due Today</h2>
              <p class="text-[11px] text-slate-500 mt-0.5">${srs.totalTracked} tracked • ${srs.upcoming} upcoming</p>
            </div>
            <button type="button" id="home-srs-start-btn" ${dueQs.length === 0 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold shadow-2xs shrink-0 transition">
              ${dueQs.length > 0 ? `Review Due (${dueQs.length}) →` : 'All Caught Up ✓'}
            </button>
          </div>
          <div class="grid grid-cols-4 gap-2 pt-3 mt-3 border-t border-slate-100 text-center text-[11px]">
            ${SRS_INTERVAL_DAYS.map((d, idx) => `
              <div class="rounded-lg bg-slate-50 border border-slate-200/70 py-1.5 px-1">
                <p class="text-[10px] font-bold text-slate-400 uppercase">${d}d Cycle</p>
                <p class="text-sm font-extrabold text-slate-800 tabular-nums">${srs.byStage[idx]}</p>
              </div>
            `).join('')}
          </div>
          <p class="text-[11px] text-slate-500 mt-2.5">${srs.totalTracked === 0 ? 'Wrong answers & Hard/bookmarked questions auto-schedule here.' : 'Getting a due question right advances it to the next interval.'}</p>
        `;
        document.getElementById('home-srs-start-btn')?.addEventListener('click', () => {
          const list = getSrsDueQuestions(state.questions);
          if (list.length > 0) startPracticeWithList(list, `Spaced Repetition: Due Today (${list.length} Qs)`);
        });
      }

      const sprintCard = document.getElementById('home-weak-sprint-card');
      if (sprintCard) {
        const subjSel = document.getElementById('home-sprint-subject')?.value || 'ALL';
        const avail15 = selectWeakSpotSprintQuestions(state.questions, 15, subjSel);
        const avail25 = selectWeakSpotSprintQuestions(state.questions, 25, subjSel);
        sprintCard.innerHTML = `
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p class="text-[11px] font-bold uppercase tracking-wider text-rose-600">1-Click Weak-Spot Timed Sprint</p>
              <h2 class="text-base font-bold text-slate-900 mt-0.5">Targeted CBT Speed Drill</h2>
              <p class="text-[11px] text-slate-500 mt-0.5">Pulls objective &amp; numerical Qs from weakest &amp; unattempted chapters (never Subjective).</p>
            </div>
            <select id="home-sprint-subject" class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700">
              <option value="ALL" ${subjSel === 'ALL' ? 'selected' : ''}>All PCM</option>
              <option value="Physics" ${subjSel === 'Physics' ? 'selected' : ''}>Physics</option>
              <option value="Chemistry" ${subjSel === 'Chemistry' ? 'selected' : ''}>Chemistry</option>
              <option value="Mathematics" ${subjSel === 'Mathematics' ? 'selected' : ''}>Mathematics</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2.5 pt-3 mt-3 border-t border-slate-100">
            <button type="button" id="home-sprint-15-btn" ${avail15.length === 0 ? 'disabled' : ''} class="px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold shadow-2xs transition flex items-center justify-between gap-1.5">
              <span>15 Qs / 30 min</span>
              <span class="opacity-85">→</span>
            </button>
            <button type="button" id="home-sprint-25-btn" ${avail25.length === 0 ? 'disabled' : ''} class="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold shadow-2xs transition flex items-center justify-between gap-1.5">
              <span>25 Qs / 60 min</span>
              <span class="opacity-85">→</span>
            </button>
          </div>
          <div class="flex items-center justify-between gap-2 mt-2.5 text-[11px] text-slate-500">
            <span>Ready: <strong>${avail25.length}</strong> objective Qs matched</span>
            <button type="button" id="home-open-rev-sheet-btn" class="text-blue-600 hover:underline font-semibold">Revision Sheet →</button>
          </div>
        `;
        document.getElementById('home-sprint-subject')?.addEventListener('change', () => renderHomeSrsAndSprintCards());
        document.getElementById('home-sprint-15-btn')?.addEventListener('click', () => {
          const s = document.getElementById('home-sprint-subject')?.value || 'ALL';
          launchWeakSpotTimedSprint(15, 30, s);
        });
        document.getElementById('home-sprint-25-btn')?.addEventListener('click', () => {
          const s = document.getElementById('home-sprint-subject')?.value || 'ALL';
          launchWeakSpotTimedSprint(25, 60, s);
        });
        document.getElementById('home-open-rev-sheet-btn')?.addEventListener('click', () => {
          openChapterRevisionSheetModal();
        });
      }
    }

    // Expose key Phase 4 helpers globally for cross-module & test access
    window.SRS_INTERVAL_DAYS = SRS_INTERVAL_DAYS;
    window.computeNextSrsState = computeNextSrsState;
    window.updateQuestionSrsInMemory = updateQuestionSrsInMemory;
    window.getSrsDueQuestions = getSrsDueQuestions;
    window.getSrsSummary = getSrsSummary;
    window.ERROR_REASON_TAGS = ERROR_REASON_TAGS;
    window.applyErrorReasonTagToQuestion = applyErrorReasonTagToQuestion;
    window.buildErrorReasonAnalytics = buildErrorReasonAnalytics;
    window.renderErrorReasonAnalyticsSection = renderErrorReasonAnalyticsSection;
    window.compileChapterRevisionSheet = compileChapterRevisionSheet;
    window.openChapterRevisionSheetModal = openChapterRevisionSheetModal;
    window.selectWeakSpotSprintQuestions = selectWeakSpotSprintQuestions;
    window.launchWeakSpotTimedSprint = launchWeakSpotTimedSprint;
    window.hammingDistanceHex64 = hammingDistanceHex64;
    window.computePerceptualDHashFromDataUrl = computePerceptualDHashFromDataUrl;
    window.findCrossBookPyqDuplicates = findCrossBookPyqDuplicates;
    window.isHideSolvedDuplicatesEnabled = isHideSolvedDuplicatesEnabled;
    window.setHideSolvedDuplicatesEnabled = setHideSolvedDuplicatesEnabled;
    window.getHiddenSolvedDuplicateIdSet = getHiddenSolvedDuplicateIdSet;
    window.openCrossBookDuplicateModal = openCrossBookDuplicateModal;
    window.renderHomeSrsAndSprintCards = renderHomeSrsAndSprintCards;
