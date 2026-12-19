    // ==================== SIDEBAR, HOME, ANALYTICS, REAL CBT MODE & ANALYSIS ====================
    function getTodayIsoDate() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function getActivityMap() {
      try { return JSON.parse(localStorage.getItem('examforge_activity_days') || '{}') || {}; }
      catch { return {}; }
    }

    function recordActivitySolve(count = 1) {
      const map = getActivityMap();
      const today = getTodayIsoDate();
      map[today] = (map[today] || 0) + Math.max(1, count);
      localStorage.setItem('examforge_activity_days', JSON.stringify(map));
    }

    function getHomeSettings() {
      try {
        const saved = JSON.parse(localStorage.getItem('examforge_home_settings') || '{}') || {};
        return {
          examTitle: saved.examTitle || 'JEE Main (Session 1)',
          examDate: saved.examDate || '2027-01-22T09:00',
          dailyGoal: Math.max(1, parseInt(saved.dailyGoal, 10) || 25)
        };
      } catch {
        return { examTitle: 'JEE Main (Session 1)', examDate: '2027-01-22T09:00', dailyGoal: 25 };
      }
    }

    function closeMobileSidebar() {
      const sb = document.getElementById('app-sidebar');
      const bd = document.getElementById('sidebar-backdrop');
      if (sb && window.innerWidth < 1024) sb.classList.add('-translate-x-full');
      if (bd) bd.classList.add('hidden');
    }

    function applySidebarCollapseState(collapsed) {
      const sb = document.getElementById('app-sidebar');
      if (!sb) return;
      document.documentElement.classList.toggle('fp-sidebar-init-collapsed', !!collapsed);
      sb.classList.toggle('w-60', !collapsed);
      sb.classList.toggle('w-16', collapsed);
      sb.querySelectorAll('.sidebar-label').forEach((el) => el.classList.toggle('hidden', collapsed));
      const icon = document.querySelector('#sidebar-collapse-btn i');
      if (icon) icon.setAttribute('data-lucide', collapsed ? 'panel-left-open' : 'panel-left-close');
      if (window.lucide) lucide.createIcons();
    }

    function updateJeeCountdownUI() {
      const cfg = getHomeSettings();
      const titleEl = document.getElementById('home-exam-title');
      if (titleEl) titleEl.textContent = cfg.examTitle;
      const targetMs = new Date(cfg.examDate).getTime();
      const diff = Math.max(0, (Number.isFinite(targetMs) ? targetMs : Date.now()) - Date.now());
      const days = Math.floor(diff / 86400000);
      const hrs = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      const dEl = document.getElementById('home-cd-days');
      const hEl = document.getElementById('home-cd-hms');
      const lblEl = document.getElementById('home-cd-date-label');
      const hrsEl = document.getElementById('home-cd-hrs');
      const minsEl = document.getElementById('home-cd-mins');
      const secsEl = document.getElementById('home-cd-secs');
      if (dEl) dEl.textContent = String(days);
      if (hrsEl) hrsEl.textContent = String(hrs).padStart(2, '0');
      if (minsEl) minsEl.textContent = String(mins).padStart(2, '0');
      if (secsEl) secsEl.textContent = String(secs).padStart(2, '0');
      if (hEl) hEl.textContent = `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
      if (lblEl) lblEl.textContent = `Target: ${new Date(cfg.examDate).toLocaleString()}`;
      const dRing = document.getElementById('home-cd-days-ring');
      const hRing = document.getElementById('home-cd-hrs-ring');
      const mRing = document.getElementById('home-cd-mins-ring');
      const sRing = document.getElementById('home-cd-secs-ring');
      if (dRing) dRing.setAttribute('stroke-dashoffset', String((263.89 * (1 - Math.min(1, days / 365))).toFixed(2)));
      if (hRing) hRing.setAttribute('stroke-dashoffset', String((188.5 * (1 - hrs / 24)).toFixed(2)));
      if (mRing) mRing.setAttribute('stroke-dashoffset', String((188.5 * (1 - mins / 60)).toFixed(2)));
      if (sRing) sRing.setAttribute('stroke-dashoffset', String((188.5 * (1 - secs / 60)).toFixed(2)));
    }

    function computeActivityStreakDays(actMap = {}, now = new Date()) {
      let streak = 0;
      const d = new Date(now);
      const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      if ((actMap[iso(d)] || 0) === 0) {
        d.setDate(d.getDate() - 1);
      }
      for (let i = 0; i < 365; i++) {
        if ((actMap[iso(d)] || 0) > 0) {
          streak++;
          d.setDate(d.getDate() - 1);
        } else {
          break;
        }
      }
      return streak;
    }

    function renderHomeDashboard() {
      const cfg = getHomeSettings();
      updateJeeCountdownUI();
      const actMap = getActivityMap();
      const todayCount = actMap[getTodayIsoDate()] || 0;
      const pct = Math.min(100, Math.round((todayCount / cfg.dailyGoal) * 100));
      document.getElementById('home-today-solved').textContent = todayCount;
      document.getElementById('home-daily-goal').textContent = cfg.dailyGoal;
      document.getElementById('home-goal-bar').style.width = `${pct}%`;
      document.getElementById('home-goal-pct').textContent = `${pct}% completed`;
      document.getElementById('home-goal-rem').textContent = todayCount >= cfg.dailyGoal ? 'Goal achieved today!' : `${cfg.dailyGoal - todayCount} remaining today`;
      const streakEl = document.getElementById('home-streak-badge');
      if (streakEl) {
        const streakDays = computeActivityStreakDays(actMap);
        streakEl.textContent = `${streakDays}d streak`;
      }

      const qs = state.questions || [];
      const totalAtt = qs.reduce((s, q) => s + (q.stats?.attempts || 0), 0);
      const totalCor = qs.reduce((s, q) => s + (q.stats?.correct || 0), 0);
      const solvedQsCount = qs.filter((q) => (q.stats?.attempts || 0) > 0).length;

      const topicMap = new Map();
      qs.forEach((q) => {
        const key = `${q.subject || 'General'} › ${q.topic || 'General'}`;
        if (!topicMap.has(key)) topicMap.set(key, { solved: 0, total: 0 });
        const rec = topicMap.get(key);
        rec.total++;
        if ((q.stats?.attempts || 0) > 0) rec.solved++;
      });
      let topicsDone = 0, topicsLeft = 0;
      topicMap.forEach((v) => { if (v.solved > 0) topicsDone++; else topicsLeft++; });

      document.getElementById('home-kpi-solved').textContent = solvedQsCount;
      document.getElementById('home-kpi-topics-done').textContent = topicsDone;
      document.getElementById('home-kpi-topics-left').textContent = topicsLeft;
      document.getElementById('home-kpi-accuracy').textContent = totalAtt > 0 ? `${Math.round((totalCor / totalAtt) * 100)}%` : '—';
      document.getElementById('home-days-active').textContent = Object.values(actMap).filter((v) => v > 0).length;

      // PCM Subject Balance Bar (solved distribution across Physics, Chemistry, Mathematics)
      const balWrap = document.getElementById('home-subject-balance-wrap');
      if (balWrap) {
        const pcmMeta = [
          { name: 'Physics', short: 'Phy', cls: 'bg-blue-500', txt: 'text-blue-700' },
          { name: 'Chemistry', short: 'Chem', cls: 'bg-emerald-500', txt: 'text-emerald-700' },
          { name: 'Mathematics', short: 'Math', cls: 'bg-violet-500', txt: 'text-violet-700' }
        ];
        const pcmCounts = pcmMeta.map((m) => ({
          ...m,
          solved: qs.filter((q) => (q.subject || '') === m.name && (q.stats?.attempts || 0) > 0).length
        }));
        const totalPcmSolved = pcmCounts.reduce((a, b) => a + b.solved, 0);
        if (totalPcmSolved > 0) {
          balWrap.innerHTML = `
            <div class="flex items-center justify-between text-[10px] text-slate-500 font-semibold">
              <span>Subject Balance</span>
              <span class="flex items-center gap-2">${pcmCounts.map((c) => `<span class="${c.txt}">${c.short}: ${c.solved}</span>`).join('')}</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden flex">
              ${pcmCounts.map((c) => {
                const w = Math.round((c.solved / totalPcmSolved) * 100);
                return w > 0 ? `<div class="${c.cls} h-full" style="width:${w}%" title="${c.name}: ${c.solved} solved (${w}%)"></div>` : '';
              }).join('')}
            </div>`;
        } else {
          balWrap.innerHTML = `<p class="text-[10px] text-slate-400">Solve questions across Physics, Chemistry &amp; Math to see your subject balance.</p>`;
        }
      }

      // 90-day activity grid
      const grid = document.getElementById('home-activity-grid');
      if (grid) {
        const cells = [];
        for (let i = 89; i >= 0; i--) {
          const dt = new Date();
          dt.setDate(dt.getDate() - i);
          const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
          const cnt = actMap[iso] || 0;
          const cls = cnt === 0 ? 'bg-slate-100' : cnt < 10 ? 'bg-emerald-200' : cnt < 25 ? 'bg-emerald-400' : 'bg-emerald-600';
          cells.push(`<div title="${iso}: ${cnt} Qs" class="w-full aspect-square rounded-sm ${cls}"></div>`);
        }
        grid.innerHTML = cells.join('');
      }

      // Subject Bento Header cards (Circular Progress Ring + Accuracy + Resume)
      const subjGrid = document.getElementById('home-subjects-grid');
      if (subjGrid) {
        const subjects = getOrderedSubjects(qs.map((q) => q.subject).filter(Boolean)).slice(0, 6);
        subjGrid.innerHTML = subjects.map((s) => {
          const sqs = qs.filter((q) => (q.subject || 'General') === s && !q.isTestOnly && !q.savedTestId);
          const solved = sqs.filter((q) => (q.stats?.attempts || 0) > 0).length;
          const sAtt = sqs.reduce((a, q) => a + (q.stats?.attempts || 0), 0);
          const sCor = sqs.reduce((a, q) => a + (q.stats?.correct || 0), 0);
          const accPct = sAtt > 0 ? Math.round((sCor / sAtt) * 100) : null;
          const chapSet = new Set(sqs.map((q) => q.topic).filter(Boolean));
          const p = sqs.length > 0 ? Math.round((solved / sqs.length) * 100) : 0;
          const circ = 163.36;
          const offset = (circ * (1 - p / 100)).toFixed(2);
          return `
            <div data-home-subj="${escapeHtml(s)}" role="button" tabindex="0" class="group cursor-pointer bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-sm p-4 shadow-2xs flex flex-col justify-between gap-3 transition">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <h3 class="font-extrabold text-slate-900 group-hover:text-blue-700 text-sm sm:text-base truncate transition">${escapeHtml(s)}</h3>
                  <p class="text-[11px] text-slate-500 mt-0.5">${chapSet.size} Chapters • ${sqs.length} Qs</p>
                  <div class="flex items-center gap-2 mt-2 text-[11px]">
                    <span class="font-bold text-slate-800 tabular-nums">${solved} / ${sqs.length} solved</span>
                    ${accPct !== null ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">${accPct}% Acc</span>` : ''}
                  </div>
                </div>
                <div class="relative w-14 h-14 shrink-0 flex items-center justify-center">
                  <svg class="fp-ring-svg w-full h-full" viewBox="0 0 60 60">
                    <circle class="fp-ring-track" cx="30" cy="30" r="26" stroke-width="5"></circle>
                    <circle class="fp-ring-fill" cx="30" cy="30" r="26" stroke-width="5" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
                  </svg>
                  <span class="absolute text-[11px] font-extrabold text-slate-800 tabular-nums">${p}%</span>
                </div>
              </div>
              <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                <span class="text-[11px] text-slate-500 truncate">${sqs.length - solved} remaining</span>
                <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold group-hover:opacity-90 transition">Resume →</span>
              </div>
            </div>`;
        }).join('');
        subjGrid.querySelectorAll('[data-home-subj]').forEach((card) => {
          const openSubj = () => {
            state.bankSubTab = 'subjects';
            state.bankOpenSubject = card.dataset.homeSubj;
            state.bankOpenChapter = ''; state.bankOpenModule = ''; state.bankOpenExercise = '';
            doSwitchTab('bank');
          };
          card.addEventListener('click', openSubj);
          card.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openSubj(); }
          });
        });
      }

      // Recent Tests
      const recEl = document.getElementById('home-recent-tests');
      if (recEl) {
        const recTests = (state.tests || []).slice(0, 5);
        recEl.innerHTML = recTests.length === 0
          ? '<p class="text-xs text-slate-500 py-3">No completed tests yet. Take a Mock Test or Custom Test to see your history here.</p>'
          : recTests.map((t) => `
              <div data-home-res-id="${escapeHtml(t.id)}" class="cursor-pointer rounded-xl border border-slate-200 hover:border-blue-300 px-3.5 py-2.5 flex items-center justify-between gap-3 transition">
                <div class="min-w-0">
                  <p class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHtml(t.title)}</p>
                  <p class="text-[11px] text-slate-500">${new Date(t.date).toLocaleDateString()} • Accuracy ${t.accuracy}%</p>
                </div>
                <span class="text-xs font-extrabold text-blue-600 shrink-0">${t.score}/${t.maxScore}</span>
              </div>`).join('');
        recEl.querySelectorAll('[data-home-res-id]').forEach((el) => {
          el.addEventListener('click', () => {
            const rec = (state.tests || []).find((x) => x.id === el.dataset.homeResId);
            if (rec) { doSwitchTab('cbt'); showCbtResult(rec); }
          });
        });
      }
      if (typeof window.renderHomeSrsAndSprintCards === 'function') window.renderHomeSrsAndSprintCards();
    }

    function renderAnalyticsPage() {
      const tests = state.tests || [];
      const qs = state.questions || [];
      const totalAtt = qs.reduce((s, q) => s + (q.stats?.attempts || 0), 0);
      const totalCor = qs.reduce((s, q) => s + (q.stats?.correct || 0), 0);
      const acc = totalAtt > 0 ? Math.round((totalCor / totalAtt) * 100) : 0;

      // Chapter stats across bank & tests
      const chapMap = new Map();
      qs.forEach((q) => {
        const key = `${q.subject || 'General'} › ${q.topic || 'General'}`;
        if (!chapMap.has(key)) chapMap.set(key, { key, subj: q.subject || 'General', topic: q.topic || '', att: 0, cor: 0, total: 0 });
        const c = chapMap.get(key);
        c.total++;
        c.att += (q.stats?.attempts || 0);
        c.cor += (q.stats?.correct || 0);
      });
      const weakList = Array.from(chapMap.values())
        .map((c) => ({ ...c, acc: c.att > 0 ? Math.round((c.cor / c.att) * 100) : null }))
        .sort((a, b) => (a.acc ?? -1) - (b.acc ?? -1));

      document.getElementById('analytics-kpis').innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 p-4"><p class="text-xs text-slate-500">Tests Completed</p><p class="text-2xl font-extrabold text-slate-900 mt-1">${tests.length}</p></div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4"><p class="text-xs text-slate-500">Overall Accuracy</p><p class="text-2xl font-extrabold text-emerald-600 mt-1">${acc}%</p></div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4"><p class="text-xs text-slate-500">Total Attempts</p><p class="text-2xl font-extrabold text-blue-600 mt-1">${totalAtt}</p></div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4"><p class="text-xs text-slate-500">Weak Chapters (&lt;60%)</p><p class="text-2xl font-extrabold text-rose-600 mt-1">${weakList.filter((w) => w.acc !== null && w.acc < 60).length}</p></div>`;

      const weakEl = document.getElementById('analytics-weak-chapters');
      weakEl.innerHTML = weakList.length === 0
        ? '<p class="text-xs text-slate-500">No chapters available yet.</p>'
        : weakList.slice(0, 20).map((w) => `
            <div class="rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(w.key)}</p>
                <p class="text-[11px] text-slate-500">${w.att} attempts • ${w.total} Qs in DB</p>
              </div>
              <span class="text-xs font-extrabold px-2 py-0.5 rounded-full ${w.acc === null ? 'bg-slate-100 text-slate-500' : w.acc < 50 ? 'bg-rose-100 text-rose-700' : w.acc < 75 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">${w.acc === null ? 'Unattempted' : `${w.acc}%`}</span>
            </div>`).join('');

      const listEl = document.getElementById('analytics-tests-list');
      listEl.innerHTML = tests.length === 0
        ? '<p class="text-xs text-slate-500">No completed tests yet.</p>'
        : tests.map((t) => `
            <div data-an-test-id="${escapeHtml(t.id)}" class="cursor-pointer rounded-xl border border-slate-200 hover:border-blue-400 px-3.5 py-2.5 flex items-center justify-between gap-3 transition">
              <div class="min-w-0">
                <p class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHtml(t.title)}</p>
                <p class="text-[11px] text-slate-500">${new Date(t.date).toLocaleString()} • ${t.correct}✓ ${t.wrong}✗ ${t.unattempted}–</p>
              </div>
              <div class="text-right shrink-0">
                <p class="text-xs font-extrabold text-blue-600">${t.score}/${t.maxScore}</p>
                <p class="text-[10px] font-semibold text-emerald-700">${t.accuracy}% acc</p>
              </div>
            </div>`).join('');
      listEl.querySelectorAll('[data-an-test-id]').forEach((el) => {
        el.addEventListener('click', () => {
          const rec = tests.find((x) => x.id === el.dataset.anTestId);
          if (rec) { doSwitchTab('cbt'); showCbtResult(rec); }
        });
      });
      if (typeof window.renderErrorReasonAnalyticsSection === 'function') window.renderErrorReasonAnalyticsSection();
    }

    function attachPracticeDifficultyBar(q) {
      const fb = document.getElementById('practice-feedback');
      if (!fb || !q) return;
      let bar = document.getElementById('practice-diff-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'practice-diff-bar';
        bar.className = 'flex flex-nowrap sm:flex-wrap items-center justify-between gap-2 pt-2.5 mt-2 border-t border-slate-200/70';
        fb.appendChild(bar);
      }
      const cur = q.difficulty || 'Medium';
      const levels = [
        { k: 'Easy', cls: 'bg-emerald-600 text-white border-emerald-600' },
        { k: 'Medium', cls: 'bg-amber-500 text-white border-amber-500' },
        { k: 'Hard', cls: 'bg-rose-600 text-white border-rose-600' }
      ];
      bar.innerHTML = `
        <span class="text-xs font-semibold text-slate-700 whitespace-nowrap"><span class="hidden sm:inline">Recategorize </span>Difficulty:</span>
        <div class="flex items-center gap-1.5">
          ${levels.map((lv) => `<button type="button" data-set-diff="${lv.k}" class="px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${cur === lv.k ? lv.cls : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'}">${lv.k}</button>`).join('')}
        </div>`;
      bar.querySelectorAll('[data-set-diff]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          q.difficulty = btn.dataset.setDiff;
          if (q.difficulty === 'Hard' && typeof updateQuestionSrsInMemory === 'function') {
            updateQuestionSrsInMemory(q, 'schedule');
          }
          await saveQuestionToDB(q);
          attachPracticeDifficultyBar(q);
          showToast(q.difficulty === 'Hard' ? 'Difficulty set to Hard (scheduled in SRS 1d cycle)' : `Difficulty updated to ${q.difficulty}`);
        });
      });
    }

    function isHardModeEnabled() {
      return localStorage.getItem('examforge_hard_mode') === '1';
    }
    function setHardModeEnabled(val) {
      localStorage.setItem('examforge_hard_mode', val ? '1' : '0');
    }
    function isTabSwitchDetectionEnabled() {
      return localStorage.getItem('examforge_tab_switch_detect') !== '0';
    }
    function setTabSwitchDetectionEnabled(val) {
      localStorage.setItem('examforge_tab_switch_detect', val ? '1' : '0');
    }
    function formatNtaTodayDate() {
      const d = new Date();
      return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    }
    function updateHardModeGateStatusUI() {
      const pill = document.getElementById('hard-mode-status-pill');
      if (!pill) return;
      if (navigator.onLine) {
        pill.className = 'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold';
        pill.innerHTML = '<span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span><span>Currently Online — Disconnect internet</span>';
      } else {
        pill.className = 'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold';
        pill.innerHTML = '<span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span><span>Offline Detected — Ready to start!</span>';
      }
    }
    function openHardModeGateModal() {
      updateHardModeGateStatusUI();
      document.getElementById('hard-mode-gate-modal')?.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    let pendingPretestConfig = null;
    function openPretestPromptModal(cfg) {
      pendingPretestConfig = cfg;
      document.getElementById('pretest-modal-title').textContent = cfg.title || 'Mock Test';
      document.getElementById('pretest-modal-sub').textContent = `${cfg.qCount} Questions`;
      document.getElementById('pretest-modal-dur').textContent = `${cfg.durationMin} min`;
      document.getElementById('pretest-modal-marks').textContent = String(cfg.maxMarks);
      document.getElementById('pretest-modal-qcnt').textContent = String(cfg.qCount);
      const pracBtn = document.getElementById('pretest-modal-practice');
      if (pracBtn) pracBtn.classList.toggle('hidden', !cfg.allowPractice);
      document.getElementById('pretest-hard-mode-badge')?.classList.toggle('hidden', !isHardModeEnabled());
      document.getElementById('pretest-prompt-modal').classList.remove('hidden');
    }

    function setTestChromeHidden(hidden) {
      document.getElementById('app-sidebar')?.classList.toggle('hidden', hidden);
      document.getElementById('main-header')?.classList.toggle('hidden', hidden);
    }

    function showNtaPrefaceScreen() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      if (isHardModeEnabled() && navigator.onLine) {
        openHardModeGateModal();
        return;
      }
      doSwitchTab('cbt');
      setTestChromeHidden(true);
      syncThemeForActiveMode();
      document.getElementById('cbt-setup-view').classList.add('hidden');
      document.getElementById('cbt-active-view').classList.add('hidden');
      document.getElementById('cbt-result-view').classList.add('hidden');
      document.getElementById('nta-preface-view').classList.remove('hidden');
      const dateStr = formatNtaTodayDate();
      const prefDateEl = document.getElementById('nta-pref-date');
      if (prefDateEl) prefDateEl.textContent = dateStr;
      document.getElementById('nta-pref-title').textContent = cbt.title;
      document.getElementById('nta-pref-duration').textContent = `${Math.round(cbt.durationSec / 60)} Minutes`;
      document.getElementById('nta-pref-qcount').textContent = String(cbt.questions.length);
      const chk = document.getElementById('nta-pref-agree-chk');
      const btn = document.getElementById('nta-pref-begin-btn');
      if (chk) chk.checked = false;
      if (btn) btn.disabled = true;
      if (window.lucide) lucide.createIcons();
      enterTestFullscreen();
    }

    function beginActiveCbtSession() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      if (cbt.ntaMode && isHardModeEnabled() && navigator.onLine) {
        document.getElementById('nta-preface-view')?.classList.add('hidden');
        setTestChromeHidden(false);
        syncThemeForActiveMode();
        openHardModeGateModal();
        return;
      }
      setTestChromeHidden(true);
      syncThemeForActiveMode();
      document.getElementById('cbt-setup-view').classList.add('hidden');
      document.getElementById('nta-preface-view').classList.add('hidden');
      document.getElementById('cbt-result-view').classList.add('hidden');
      enterTestFullscreen();

      if (cbt.ntaMode) {
        document.getElementById('cbt-active-view').classList.add('hidden');
        document.getElementById('nta-active-view').classList.remove('hidden');
        const hdrDateEl = document.getElementById('nta-hdr-date');
        if (hdrDateEl) hdrDateEl.textContent = formatNtaTodayDate();
        document.getElementById('nta-hdr-title').textContent = cbt.title;
        cbt.pendingResponse = cbt.responses[cbt.currentIndex] || '';
        cbt.ntaViewMode = 'exam';
        cbt.ntaQpSection = null;
        setNtaSubView('exam');
        clearInterval(state.cbtTimerId);
        state.cbtTimerId = setInterval(() => {
          if (!state.cbtActive || state.cbtActive.paused) return;
          state.cbtActive.remainingSec--;
          state.cbtActive.timeSpent[state.cbtActive.currentIndex]++;
          updateNtaTimerUI();
          if (state.cbtActive.remainingSec <= 0) {
            clearInterval(state.cbtTimerId);
            document.getElementById('nta-submit-modal')?.classList.add('hidden');
            showToast('Time is up! Submitting test automatically.', 'info');
            finalizeCbtTest();
          }
        }, 1000);
        updateNtaTimerUI();
        renderNtaSubjectTabs();
        renderNtaQuestion();
        renderNtaPalette();
        if (window.lucide) lucide.createIcons();
        return;
      }

      document.getElementById('nta-active-view').classList.add('hidden');
      document.getElementById('cbt-active-view').classList.remove('hidden');
      document.getElementById('active-cbt-title').textContent = cbt.title;
      const hasPerSec = cbt.questions.some((q) => typeof q.posMarks === 'number');
      document.getElementById('active-cbt-meta').textContent = `${cbt.questions.length} Questions • ${hasPerSec ? 'Per-Section Marking' : `+${cbt.marking.pos} / -${cbt.marking.neg} Marking`}`;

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

    function renderDetailedTestAnalysis(record) {
      const total = record.items.length || 1;
      const posNeg = record.items.reduce((acc, it) => {
        if (it.status === 'WRONG') acc += (record.marking?.neg ?? 1);
        return acc;
      }, 0);
      const negEl = document.getElementById('res-neg-marks');
      if (negEl) negEl.textContent = `Negative: -${Math.round(posNeg * 100) / 100}`;

      const potEl = document.getElementById('res-potential-score-pill');
      if (potEl) {
        const defaultPos = record.marking?.pos ?? 4;
        const defaultNeg = record.marking?.neg ?? 1;
        let sillyGain = 0;
        let sillyCnt = 0;
        record.items.forEach((it) => {
          if (it.status === 'WRONG' && (it.timeSpent || 0) > 0 && (it.timeSpent || 0) < 30) {
            sillyCnt++;
            sillyGain += defaultPos + Math.abs(defaultNeg);
          }
        });
        if (sillyCnt > 0) {
          const potScore = Math.round(((record.score || 0) + sillyGain) * 100) / 100;
          potEl.textContent = `Without ${sillyCnt} <30s slip${sillyCnt === 1 ? '' : 's'}: ${potScore}/${record.maxScore} (+${Math.round(sillyGain * 100) / 100})`;
          potEl.classList.remove('hidden');
        } else {
          potEl.classList.add('hidden');
        }
      }

      const ovEl = document.getElementById('res-overview-bars');
      if (ovEl) {
        const rows = [
          { lbl: 'Correct', val: record.correct, cls: 'bg-emerald-500', txt: 'text-emerald-700' },
          { lbl: 'Wrong', val: record.wrong, cls: 'bg-rose-500', txt: 'text-rose-700' },
          { lbl: 'Unattempted', val: record.unattempted, cls: 'bg-slate-400', txt: 'text-slate-600' }
        ];
        ovEl.innerHTML = rows.map((r) => {
          const p = Math.round((r.val / total) * 100);
          return `
            <div class="space-y-1">
              <div class="flex justify-between text-xs font-semibold"><span class="${r.txt}">${r.lbl}</span><span>${r.val}/${total} (${p}%)</span></div>
              <div class="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full ${r.cls} rounded-full" style="width:${p}%"></div></div>
            </div>`;
        }).join('');
      }

      const tblWrap = document.getElementById('res-subject-table-wrap');
      if (tblWrap) {
        const subjs = Object.keys(record.subjectBreakdown || {});
        tblWrap.innerHTML = `
          <div class="overflow-x-auto -mx-1 px-1"><table class="w-full min-w-[320px] text-xs text-left">
            <thead class="text-[11px] uppercase text-slate-400 border-b border-slate-100">
              <tr><th class="py-1.5 pr-2">Subject</th><th class="py-1.5 px-2">Correct</th><th class="py-1.5 px-2">Wrong</th><th class="py-1.5 px-2">Skip</th><th class="py-1.5 pl-2">Accuracy</th></tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${subjs.map((s) => {
                const d = record.subjectBreakdown[s];
                const att = d.correct + d.wrong;
                const a = att > 0 ? Math.round((d.correct / att) * 100) : 0;
                return `<tr><td class="py-2 pr-2 font-bold text-slate-800">${escapeHtml(s)}</td><td class="py-2 px-2 text-emerald-600 font-semibold">${d.correct}</td><td class="py-2 px-2 text-rose-600 font-semibold">${d.wrong}</td><td class="py-2 px-2 text-slate-500">${d.skipped}</td><td class="py-2 pl-2 font-bold">${a}%</td></tr>`;
              }).join('')}
            </tbody>
          </table></div>`;
      }

      // Chapter-wise breakdown & Weak chapters
      const chapMap = new Map();
      const typeMap = new Map();
      record.items.forEach((it) => {
        const ck = `${it.subject || 'General'} › ${it.topic || 'General'}`;
        if (!chapMap.has(ck)) chapMap.set(ck, { name: ck, cor: 0, wrg: 0, skp: 0, time: 0 });
        const cr = chapMap.get(ck);
        cr.time += (it.timeSpent || 0);
        if (it.status === 'CORRECT' || it.status === 'PARTIAL') cr.cor++;
        else if (it.status === 'WRONG') cr.wrg++;
        else cr.skp++;

        const tk = it.type || 'MCQ';
        if (!typeMap.has(tk)) typeMap.set(tk, { name: tk, cor: 0, wrg: 0, skp: 0, time: 0 });
        const tr = typeMap.get(tk);
        tr.time += (it.timeSpent || 0);
        if (it.status === 'CORRECT' || it.status === 'PARTIAL') tr.cor++;
        else if (it.status === 'WRONG') tr.wrg++;
        else tr.skp++;
      });

      const weakSorted = Array.from(chapMap.values())
        .map((c) => ({ ...c, att: c.cor + c.wrg, acc: (c.cor + c.wrg) > 0 ? Math.round((c.cor / (c.cor + c.wrg)) * 100) : 0 }))
        .sort((a, b) => (b.wrg - a.wrg) || (a.acc - b.acc));

      const weakEl = document.getElementById('res-weak-chapters');
      if (weakEl) {
        weakEl.innerHTML = weakSorted.map((c) => `
          <div class="rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <p class="font-bold text-slate-800 truncate">${escapeHtml(c.name)}</p>
              <p class="text-[11px] text-slate-500">${c.cor}✓ ${c.wrg}✗ ${c.skp}– • ${formatTime(c.time)}</p>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${c.acc < 50 ? 'bg-rose-100 text-rose-700' : c.acc < 75 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">${c.acc}%</span>
          </div>`).join('');
      }

      const renderAdv = (tab) => {
        const list = tab === 'type' ? Array.from(typeMap.values()) : weakSorted;
        const body = document.getElementById('res-adv-body');
        if (!body) return;
        body.innerHTML = list.map((x) => {
          const att = x.cor + x.wrg;
          const a = att > 0 ? Math.round((x.cor / att) * 100) : 0;
          return `
            <div class="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span class="font-semibold text-slate-800 truncate">${escapeHtml(x.name)}</span>
              <span class="text-[11px] text-slate-600 shrink-0">${x.cor}✓ / ${x.wrg}✗ / ${x.skp}– • <strong>${a}%</strong></span>
            </div>`;
        }).join('');
      };
      renderAdv('chapter');
      document.querySelectorAll('.res-adv-tab').forEach((b) => {
        b.onclick = () => {
          document.querySelectorAll('.res-adv-tab').forEach((x) => {
            x.className = x === b ? 'res-adv-tab px-2 py-1 rounded-md font-semibold bg-white shadow-2xs text-slate-900' : 'res-adv-tab px-2 py-1 rounded-md font-medium text-slate-600';
          });
          renderAdv(b.dataset.advTab);
        };
      });

      const pracWrongBtn = document.getElementById('res-practice-mistakes-btn');
      if (pracWrongBtn) {
        const wrongIds = new Set(record.items.filter((it) => it.status === 'WRONG').map((it) => it.questionId));
        pracWrongBtn.classList.toggle('hidden', wrongIds.size === 0);
        pracWrongBtn.onclick = () => {
          const wrongQs = state.questions.filter((q) => wrongIds.has(q.id));
          if (wrongQs.length > 0) startPracticeWithList(wrongQs, `${record.title} (Mistakes)`);
        };
      }
      const pracMissedBtn = document.getElementById('res-practice-missed-btn');
      if (pracMissedBtn) {
        const missedIds = new Set(record.items.filter((it) => it.status === 'WRONG' || it.status === 'SKIPPED').map((it) => it.questionId));
        pracMissedBtn.classList.toggle('hidden', missedIds.size === 0);
        pracMissedBtn.onclick = () => {
          const missedQs = state.questions.filter((q) => missedIds.has(q.id));
          if (missedQs.length > 0) startPracticeWithList(missedQs, `${record.title} (Wrong + Skipped)`);
        };
      }

      const mapEl = document.getElementById('res-question-map');
      if (mapEl) {
        mapEl.innerHTML = record.items.map((it, idx) => {
          const cls = it.status === 'CORRECT' || it.status === 'PARTIAL'
            ? 'bg-emerald-500 text-white'
            : it.status === 'WRONG'
              ? 'bg-rose-500 text-white'
              : 'bg-slate-200 text-slate-700';
          return `<button type="button" data-jump-res="${idx}" class="w-8 h-8 rounded-lg font-bold text-xs ${cls} hover:opacity-90 transition">${idx + 1}</button>`;
        }).join('');
        mapEl.querySelectorAll('[data-jump-res]').forEach((btn) => {
          btn.addEventListener('click', () => {
            openTestReviewInPractice(record, parseInt(btn.dataset.jumpRes, 10) || 0);
          });
        });
      }
    }

    function canStepBackInApp() {
      if (state.activeTab === 'practice') return true;
      if (state.activeTab === 'bank') {
        return Boolean(state.bankOpenSubject || state.bankOpenFolderId);
      }
      if (state.activeTab === 'tests') {
        return Boolean(state.testsOpenFolderId);
      }
      if (state.activeTab === 'cbt') {
        return !document.getElementById('cbt-result-view')?.classList.contains('hidden') || true;
      }
      return state.activeTab !== 'home';
    }

    function performStepBack() {
      if (state.activeTab === 'practice') {
        if (state.practiceReviewContext?.record) {
          const rec = state.practiceReviewContext.record;
          state.practiceReviewContext = null;
          doSwitchTab('cbt');
          showCbtResult(rec);
          return true;
        }
        doSwitchTab('bank');
        return true;
      }
      if (state.activeTab === 'bank') {
        if (state.bankSubTab === 'books' && state.bankOpenFolderId) {
          const cur = state.folders.find((f) => f.id === state.bankOpenFolderId);
          state.bankOpenFolderId = cur?.parentId || '';
          renderBank();
          return true;
        }
        if (state.bankOpenExercise) { state.bankOpenExercise = ''; renderBank(); return true; }
        if (state.bankOpenModule) { state.bankOpenModule = ''; renderBank(); return true; }
        if (state.bankOpenChapter) { state.bankOpenChapter = ''; renderBank(); return true; }
        if (state.bankOpenSubject) { state.bankOpenSubject = ''; renderBank(); return true; }
        doSwitchTab('home');
        return true;
      }
      if (state.activeTab === 'tests') {
        if (state.testsOpenFolderId) {
          const cur = (state.testFolders || []).find((f) => f.id === state.testsOpenFolderId);
          state.testsOpenFolderId = cur?.parentId || '';
          renderTestsHub();
          return true;
        }
        if (state.testsOpenChapter) {
          state.testsOpenChapter = '';
          renderTestsHub();
          return true;
        }
        doSwitchTab('home');
        return true;
      }
      if (state.activeTab === 'cbt') {
        if (!document.getElementById('cbt-result-view')?.classList.contains('hidden')) {
          document.getElementById('cbt-result-view').classList.add('hidden');
          document.getElementById('cbt-setup-view').classList.remove('hidden');
          updateGlobalBackButton();
          return true;
        }
        if (!state.cbtActive) { doSwitchTab('home'); return true; }
      }
      if (state.activeTab !== 'home') {
        doSwitchTab('home');
        return true;
      }
      return false;
    }

    function updateGlobalBackButton() {
      const btn = document.getElementById('global-back-btn');
      if (!btn) return;
      const show = state.activeTab !== 'home' && !state.cbtActive;
      btn.classList.toggle('hidden', !show);
    }

    function refreshPdfToBookDropdown() {
      const sel = document.getElementById('pdf-to-book-select');
      if (!sel) return;
      const books = (state.folders || []).filter((f) => f.isBook);
      sel.innerHTML = `<option value="__new__">+ Create New Book</option>` + books.map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.icon || '📘')} ${escapeHtml(b.name)}</option>`).join('');
    }

    function initStudioEnhancements() {
      // Sidebar collapse & mobile drawer
      const collapsed = localStorage.getItem('examforge_sidebar_collapsed') === '1';
      applySidebarCollapseState(collapsed);
      document.getElementById('sidebar-collapse-btn')?.addEventListener('click', () => {
        const next = !(localStorage.getItem('examforge_sidebar_collapsed') === '1');
        localStorage.setItem('examforge_sidebar_collapsed', next ? '1' : '0');
        applySidebarCollapseState(next);
      });
      document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
        document.getElementById('app-sidebar')?.classList.toggle('-translate-x-full');
        document.getElementById('sidebar-backdrop')?.classList.toggle('hidden');
      });
      document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);
      document.getElementById('global-back-btn')?.addEventListener('click', performStepBack);

      // Home quick buttons & countdown ticker
      document.querySelectorAll('[data-home-go]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.homeGo)));
      setInterval(() => { if (state.activeTab === 'home') updateJeeCountdownUI(); }, 1000);

      const openGoalModal = () => {
        const cfg = getHomeSettings();
        document.getElementById('home-cfg-exam').value = cfg.examTitle;
        document.getElementById('home-cfg-date').value = cfg.examDate;
        document.getElementById('home-cfg-goal').value = cfg.dailyGoal;
        document.getElementById('home-goal-modal').classList.remove('hidden');
      };
      document.getElementById('home-edit-goals-btn')?.addEventListener('click', openGoalModal);
      document.getElementById('home-edit-goal-btn2')?.addEventListener('click', openGoalModal);
      const closeGoalModal = () => document.getElementById('home-goal-modal').classList.add('hidden');
      document.getElementById('home-goal-x')?.addEventListener('click', closeGoalModal);
      document.getElementById('home-goal-cancel')?.addEventListener('click', closeGoalModal);
      document.getElementById('home-goal-save')?.addEventListener('click', () => {
        const next = {
          examTitle: document.getElementById('home-cfg-exam').value.trim() || 'JEE Main (Session 1)',
          examDate: document.getElementById('home-cfg-date').value || '2027-01-22T09:00',
          dailyGoal: Math.max(1, parseInt(document.getElementById('home-cfg-goal').value, 10) || 25)
        };
        localStorage.setItem('examforge_home_settings', JSON.stringify(next));
        closeGoalModal();
        renderHomeDashboard();
        showToast('Target & daily goal updated!');
      });

      // PDF-to-Book toggle
      const bookToggle = document.getElementById('pdf-to-book-toggle');
      const bookOpts = document.getElementById('pdf-to-book-options');
      const bookSel = document.getElementById('pdf-to-book-select');
      const bookNewWrap = document.getElementById('pdf-to-book-new-wrap');
      bookToggle?.addEventListener('change', () => {
        refreshPdfToBookDropdown();
        bookOpts?.classList.toggle('hidden', !bookToggle.checked);
        const inp = document.getElementById('pdf-to-book-name');
        if (bookToggle.checked && inp && !inp.value.trim() && state.docs.questions?.name) {
          inp.value = state.docs.questions.name.replace(/\.pdf$/i, '');
        }
      });
      bookSel?.addEventListener('change', () => {
        bookNewWrap?.classList.toggle('hidden', bookSel.value !== '__new__');
      });

      // Pre-test Modal & Real CBT Preface
      const closePretest = () => document.getElementById('pretest-prompt-modal').classList.add('hidden');
      document.getElementById('pretest-modal-x')?.addEventListener('click', closePretest);
      document.getElementById('pretest-modal-cancel')?.addEventListener('click', closePretest);
      document.getElementById('pretest-modal-practice')?.addEventListener('click', () => {
        const cfg = pendingPretestConfig; closePretest(); cfg?.onPractice?.();
      });
      document.getElementById('pretest-modal-start')?.addEventListener('click', () => {
        const useNta = Boolean(document.getElementById('pretest-nta-toggle')?.checked);
        const cfg = pendingPretestConfig; closePretest(); cfg?.onStart?.(useNta);
      });
      document.getElementById('nta-pref-agree-chk')?.addEventListener('change', (e) => {
        document.getElementById('nta-pref-begin-btn').disabled = !e.target.checked;
      });
      document.getElementById('nta-pref-begin-btn')?.addEventListener('click', beginActiveCbtSession);
      wireOfficialNtaControls();
      document.getElementById('bank-all-include-tests')?.addEventListener('change', () => renderBankAllQuestions());
      document.getElementById('nta-pref-back-btn')?.addEventListener('click', () => {
        state.cbtActive = null;
        setTestChromeHidden(false);
      syncThemeForActiveMode();
        document.getElementById('nta-preface-view').classList.add('hidden');
        document.getElementById('cbt-setup-view').classList.remove('hidden');
        exitTestFullscreen();
      });

      // Strict Real CBT Keyboard Blocker (capture phase) + ArrowLeft back navigation on non-practice/non-question pages
      document.addEventListener('keydown', (e) => {
        const inActiveNta = Boolean(state.cbtActive?.ntaMode)
          && (!document.getElementById('nta-active-view')?.classList.contains('hidden') || !document.getElementById('cbt-active-view')?.classList.contains('hidden'));
        const inNtaPreface = !document.getElementById('nta-preface-view')?.classList.contains('hidden');
        if (inActiveNta || inNtaPreface) {
          if (document.activeElement?.id === 'nta-subj-input') return;
          if (e.key !== 'Escape') {
            e.preventDefault();
            e.stopPropagation();
          }
          return;
        }
        if (e.key === 'ArrowLeft' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const anyModal = Array.from(document.querySelectorAll('.fixed.inset-0')).some((m) => !m.classList.contains('hidden'));
          if (anyModal) return;
          const tag = (document.activeElement?.tagName || '').toLowerCase();
          if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
          const inPractice = state.activeTab === 'practice';
          const inCbtActive = state.activeTab === 'cbt' && !document.getElementById('cbt-active-view')?.classList.contains('hidden');
          if (inPractice || inCbtActive) return;
          if (canStepBackInApp()) {
            e.preventDefault();
            performStepBack();
          }
        }
      }, true);
    }


    // ==================== FULL-PAGE PRACTICE REVIEW, ATTEMPT PROGRESS & REAL CBT UI ====================
    function openTestReviewInPractice(record, startIdx = 0) {
      if (!record || !record.items || record.items.length === 0) return;
      const mappedQs = record.items.map((it) => {
        const dbQ = state.questions.find((q) => q.id === it.questionId);
        return dbQ || {
          id: it.questionId || ('rev_' + Math.random().toString(36).slice(2, 7)),
          subject: it.subject || 'General',
          topic: it.topic || '',
          module: '',
          exercise: '',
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
          sourcePdfId: it.sourcePdfId || '',
          solutionPdfId: it.solutionPdfId || '',
          pageNum: it.pageNum || 1,
          solutionPageNum: it.solutionPageNum || 0,
          difficulty: 'Medium'
        };
      });
      startPracticeWithList(mappedQs, `${record.title} — Paper Review`, false, startIdx, { record, items: record.items });
    }

    function renderPracticeTestReviewSolvedState(q, revItem) {
      state.practiceChecked = true;
      state.practiceSelected = revItem.userAnswer || '';
      state.practiceTimerSec = revItem.timeSpent || 0;
      const timerEl = document.getElementById('practice-timer');
      if (timerEl) timerEl.textContent = formatTime(state.practiceTimerSec);

      const chkBtn = document.getElementById('practice-check-btn');
      if (chkBtn) chkBtn.classList.add('hidden');

      const correctSet = new Set(normalizeMultiCorrect(q.correctAnswer).split(',').filter(Boolean));
      const userSet = new Set(normalizeMultiCorrect(revItem.userAnswer || '').split(',').filter(Boolean));
      if (isOptionBasedType(q.type)) {
        document.querySelectorAll('.practice-opt-btn').forEach((b) => {
          const opt = b.dataset.opt;
          if (correctSet.has(opt)) b.className = 'practice-opt-btn text-left p-3.5 rounded-xl border-2 border-emerald-500 bg-emerald-50 flex items-start gap-3';
          else if (userSet.has(opt) && !correctSet.has(opt)) b.className = 'practice-opt-btn text-left p-3.5 rounded-xl border-2 border-rose-500 bg-rose-50 flex items-start gap-3';
        });
      }
      const numInp = document.getElementById('practice-num-input');
      if (numInp) { numInp.value = revItem.userAnswer || ''; numInp.readOnly = true; }

      const fb = document.getElementById('practice-feedback');
      if (!fb) return;
      const st = revItem.status || 'SKIPPED';
      const isCor = st === 'CORRECT' || st === 'PARTIAL';
      const isWrg = st === 'WRONG';
      fb.classList.remove('hidden');
      fb.className = isCor
        ? 'rounded-xl p-4 border border-emerald-200 bg-emerald-50 text-emerald-900 space-y-3'
        : isWrg
          ? 'rounded-xl p-4 border border-rose-200 bg-rose-50 text-rose-900 space-y-3'
          : 'rounded-xl p-4 border border-slate-200 bg-slate-50 text-slate-800 space-y-3';

      const statusBanner = isCor
        ? `Correct in Paper (Your Answer: ${escapeHtml(revItem.userAnswer || '—')})`
        : isWrg
          ? `Wrong in Paper (Your Answer: ${escapeHtml(revItem.userAnswer || '—')} • Correct: ${escapeHtml(q.correctAnswer || '—')})`
          : `Unattempted in Paper (Correct Answer: ${escapeHtml(q.correctAnswer || '—')})`;

      fb.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-bold text-sm">${statusBanner}</span>
          <div class="flex items-center gap-2">
            <span class="text-xs font-mono opacity-80">Time in Paper: ${formatTime(revItem.timeSpent || 0)}</span>
            <button type="button" id="rev-back-analysis-btn" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold">← Back to Analysis</button>
          </div>
        </div>
        <div class="rounded-xl bg-white/95 border border-slate-200/90 p-3.5 text-slate-800 space-y-2.5 shadow-2xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-slate-900">Worked Solution &amp; Answer Key</span>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="fb-recrop-q-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300">✂ Edit Q Crop</button>
              <button type="button" id="fb-recrop-sol-btn" class="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300">✂ Edit Sol Crop</button>
            </div>
          </div>
          ${q.answerKeyImageDataUrl ? `<img src="${q.answerKeyImageDataUrl}" alt="Answer Key" class="max-w-full max-h-24 h-auto rounded-lg border border-violet-200 bg-white p-1" />` : ''}
          ${q.solutionImageDataUrl ? `<img src="${q.solutionImageDataUrl}" alt="Worked Solution" class="max-w-full h-auto rounded-lg border border-slate-200 bg-white" />` : ''}
          ${q.solution ? `<p class="text-xs sm:text-sm leading-relaxed whitespace-pre-line">${(window.formatSolutionHtml ? window.formatSolutionHtml(q.solution) : escapeHtml(q.solution))}</p>` : ''}
          ${(!q.solution && !q.solutionImageDataUrl && !q.answerKeyImageDataUrl) ? `<p class="text-xs text-slate-500 italic">No worked solution image/text attached yet. Use Solution PDF above to verify.</p>` : ''}
        </div>
        ${isWrg && typeof renderPracticeErrorReasonPillsHtml === 'function' ? renderPracticeErrorReasonPillsHtml(q, revItem.errorReason || state.practiceCurrentAttemptErrTag) : ''}
        ${typeof renderTakeawayNoteBarHtml === 'function' ? renderTakeawayNoteBarHtml(q) : ''}`;

      if (isWrg && typeof wirePracticeErrorReasonPills === 'function') wirePracticeErrorReasonPills(q, fb);
      if (typeof wireTakeawayNoteBar === 'function') wireTakeawayNoteBar(q, fb);

      document.getElementById('rev-back-analysis-btn')?.addEventListener('click', () => {
        const rec = state.practiceReviewContext?.record;
        state.practiceReviewContext = null;
        if (rec) { doSwitchTab('cbt'); showCbtResult(rec); }
      });
      document.getElementById('fb-recrop-q-btn')?.addEventListener('click', () => openPracticeRecropInPdf2Cbt(q, 'question'));
      document.getElementById('fb-recrop-sol-btn')?.addEventListener('click', () => openPracticeRecropInPdf2Cbt(q, 'solution'));
      attachPracticeDifficultyBar(q);
    }

    function renderAttemptComparison(record) {
      const allMatching = (state.tests || [])
        .filter((t) => (record.savedTestId && t.savedTestId === record.savedTestId) || t.title === record.title)
        .sort((a, b) => (a.date || 0) - (b.date || 0));

      const card = document.getElementById('res-attempt-comparison-card');
      const sel = document.getElementById('res-attempt-select');
      const pill = document.getElementById('res-attempt-count-pill');
      const deltasEl = document.getElementById('res-attempt-deltas');
      const chartWrap = document.getElementById('res-progress-chart-wrap');
      if (!card || !sel) return;

      card.classList.toggle('hidden', allMatching.length === 0);
      if (allMatching.length === 0) return;

      if (pill) pill.textContent = `${allMatching.length} Attempt${allMatching.length > 1 ? 's' : ''}`;
      sel.innerHTML = allMatching.map((a, i) => `
        <option value="${escapeHtml(a.id)}" ${a.id === record.id ? 'selected' : ''}>
          Attempt #${i + 1} (${new Date(a.date).toLocaleDateString()} • ${a.score}/${a.maxScore}, ${a.accuracy}%)
        </option>`).join('');
      sel.onchange = () => {
        const chosen = allMatching.find((x) => x.id === sel.value);
        if (chosen) showCbtResult(chosen);
      };

      // Wire View All Questions & Reattempt buttons
      const viewAllBtn = document.getElementById('res-view-all-prac-btn');
      if (viewAllBtn) viewAllBtn.onclick = () => openTestReviewInPractice(record, 0);

      const reattemptBtn = document.getElementById('res-reattempt-btn');
      if (reattemptBtn) {
        reattemptBtn.onclick = () => {
          if (record.savedTestId) {
            const st = state.savedTests.find((x) => x.id === record.savedTestId);
            if (st) { launchSavedTest(st, 'cbt'); return; }
          }
          // Reattempt Custom Test with exact same questions
          const qs = record.items.map((it) => state.questions.find((q) => q.id === it.questionId)).filter(Boolean);
          if (qs.length === 0) { showToast('Original questions are no longer in DB.', 'error'); return; }
          const durMin = Math.max(1, Math.round((record.durationSec || 3600) / 60));
          openPretestPromptModal({
            title: record.title,
            qCount: qs.length,
            durationMin: durMin,
            maxMarks: record.maxScore || Math.round(qs.length * (record.marking?.pos || 4)),
            allowPractice: true,
            onPractice: () => startPracticeWithList(qs, record.title),
            onStart: (useNta) => {
              state.cbtActive = {
                id: 'attempt_' + Date.now(),
                savedTestId: record.savedTestId || '',
                title: record.title,
                ntaMode: Boolean(useNta),
                pendingResponse: '',
                durationSec: durMin * 60,
                remainingSec: durMin * 60,
                marking: record.marking || { pos: 4, neg: 1 },
                questions: orderQuestionsByCbtSections(qs),
                currentIndex: 0,
                filterSubject: 'ALL',
                statuses: qs.map((_, idx) => (idx === 0 ? 'not_answered' : 'not_visited')),
                responses: qs.map(() => ''),
                timeSpent: qs.map(() => 0)
              };
              if (useNta) showNtaPrefaceScreen();
              else beginActiveCbtSession();
            }
          });
        };
      }

      // Multi-attempt deltas + Progress Chart
      if (allMatching.length >= 2) {
        const curIdx = allMatching.findIndex((a) => a.id === record.id);
        const prev = curIdx > 0 ? allMatching[curIdx - 1] : allMatching[0];
        if (curIdx > 0 && deltasEl) {
          const dScore = Math.round((record.score - prev.score) * 100) / 100;
          const dAcc = record.accuracy - prev.accuracy;
          const dTime = (record.timeTakenSec || 0) - (prev.timeTakenSec || 0);
          const badge = (label, val, unit, invert = false) => {
            const good = invert ? val <= 0 : val >= 0;
            const sign = val > 0 ? '+' : '';
            const arrow = val === 0 ? '• Same' : good ? '↑ Improved' : '↓ Dropped';
            const cls = val === 0 ? 'bg-slate-100 text-slate-600' : good ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200';
            return `<span class="px-2.5 py-1 rounded-lg font-semibold ${cls}">${label}: ${sign}${val}${unit} (${arrow})</span>`;
          };
          deltasEl.innerHTML = `
            <span class="text-slate-500 font-semibold">vs Attempt #${curIdx}:</span>
            ${badge('Score', dScore, '')}
            ${badge('Accuracy', dAcc, '%')}
            ${badge('Time', Math.round(dTime / 60), 'm', true)}`;
          deltasEl.classList.remove('hidden');
        } else if (deltasEl) {
          deltasEl.classList.add('hidden');
        }

        if (chartWrap && window.Chart) {
          chartWrap.classList.remove('hidden');
          if (state.charts.progress) state.charts.progress.destroy();
          state.charts.progress = new Chart(document.getElementById('res-progress-chart').getContext('2d'), {
            type: 'line',
            data: {
              labels: allMatching.map((_, i) => `Attempt #${i + 1}`),
              datasets: [
                {
                  label: 'Score',
                  data: allMatching.map((a) => a.score),
                  borderColor: '#2563eb',
                  backgroundColor: 'rgba(37,99,235,0.12)',
                  tension: 0.25,
                  fill: true,
                  yAxisID: 'y'
                },
                {
                  label: 'Accuracy %',
                  data: allMatching.map((a) => a.accuracy),
                  borderColor: '#16a34a',
                  backgroundColor: 'transparent',
                  borderDash: [4, 3],
                  tension: 0.25,
                  yAxisID: 'y1'
                }
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { position: 'bottom' } },
              scales: {
                y: { type: 'linear', position: 'left', beginAtZero: true, title: { display: true, text: 'Score' } },
                y1: { type: 'linear', position: 'right', beginAtZero: true, max: 100, grid: { drawOnChartArea: false }, title: { display: true, text: 'Accuracy %' } }
              }
            }
          });
        }
      } else {
        deltasEl?.classList.add('hidden');
        chartWrap?.classList.add('hidden');
      }
    }

    // ==================== FORGEPREP REAL CBT ACTIVE INTERFACE ENGINE ====================
    function formatNtaMinSecLeft(totalSec) {
      const s = Math.max(0, Math.floor(totalSec));
      const mins = Math.floor(s / 60);
      const secs = s % 60;
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} minutes left`;
    }

    function updateNtaTimerUI() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      const formatted = formatNtaMinSecLeft(cbt.remainingSec);
      const pill = document.getElementById('nta-timer-pill');
      if (pill) {
        pill.textContent = formatted;
        pill.className = cbt.remainingSec <= 300
          ? 'font-mono font-bold text-xs sm:text-[13px] text-rose-600 tabular-nums animate-pulse'
          : 'font-mono font-bold text-xs sm:text-[13px] text-slate-900 tabular-nums';
      }
      // Keep the Submit Confirmation modal's "Time Left" live-updating every second while open
      const subTimeEl = document.getElementById('nta-sub-time-left');
      if (subTimeEl) {
        subTimeEl.textContent = formatted;
        subTimeEl.classList.toggle('text-rose-600', cbt.remainingSec <= 300);
      }
    }

    function getNtaStructuredSections(cbt) {
      if (!cbt || !cbt.questions) return [];
      const rawOrder = [];
      const rawMap = new Map();
      cbt.questions.forEach((q, idx) => {
        const key = getCbtQuestionSectionKey(q);
        if (!rawMap.has(key)) {
          rawMap.set(key, { rawKey: key, subject: q.subject || 'General', indices: [] });
          rawOrder.push(key);
        }
        rawMap.get(key).indices.push(idx);
      });

      const subjOrder = [];
      const subjSecCount = {};
      const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];

      return rawOrder.map((key) => {
        const entry = rawMap.get(key);
        const subj = (entry.subject || 'General').toUpperCase();
        if (!subjOrder.includes(subj)) subjOrder.push(subj);
        const partNum = subjOrder.indexOf(subj) + 1;
        subjSecCount[subj] = (subjSecCount[subj] || 0) + 1;
        const secNum = subjSecCount[subj];
        const secRoman = roman[secNum - 1] || String(secNum);
        const displayLabel = /^PART[-\s]?\d+/i.test(key)
          ? key.toUpperCase()
          : `PART-${partNum} : ${subj}(SECTION-${secRoman})`;
        return {
          rawKey: key,
          displayLabel,
          subject: entry.subject || 'General',
          indices: entry.indices
        };
      });
    }

    function getNtaQuestionTypeLabel(q) {
      if (!q) return 'Single correct';
      if (q.type === 'Numerical') return 'Integer type multiple digit';
      if (q.type === 'Multiple Correct') return 'Multiple correct';
      if (q.type === 'Matrix Match') return 'Matrix Match';
      if (q.type === 'Paragraph (Multiple Correct)') return 'Paragraph (Multiple correct)';
      if (q.type === 'Paragraph (Single Correct)') return 'Paragraph (Single correct)';
      if (q.type === 'Paragraph') {
        return normalizeMultiCorrect(q.correctAnswer).includes(',')
          ? 'Paragraph (Multiple correct)'
          : 'Paragraph (Single correct)';
      }
      if (q.type === 'Subjective') return 'Subjective (Self-Review)';
      return 'Single correct';
    }

    function setNtaSubView(mode) {
      const cbt = state.cbtActive;
      if (!cbt) return;
      cbt.ntaViewMode = mode;
      const examWs = document.getElementById('nta-exam-workspace');
      const qpView = document.getElementById('nta-qp-view');
      const instView = document.getElementById('nta-inst-view');
      const tabsBar = document.getElementById('nta-sec-tabs-bar');
      const ind = document.getElementById('nta-view-mode-indicator');

      examWs?.classList.toggle('hidden', mode !== 'exam');
      qpView?.classList.toggle('hidden', mode !== 'qp');
      instView?.classList.toggle('hidden', mode !== 'inst');
      tabsBar?.classList.toggle('hidden', mode === 'inst');

      if (ind) {
        ind.textContent = mode === 'qp' ? 'Question Paper' : mode === 'inst' ? 'Instructions' : 'Exam View';
      }

      if (mode === 'qp') {
        const curSecKey = getCbtQuestionSectionKey(cbt.questions[cbt.currentIndex]);
        cbt.ntaQpSection = cbt.ntaQpSection || curSecKey;
        renderNtaSubjectTabs();
        renderNtaQuestionPaperView();
      } else if (mode === 'inst') {
        renderNtaInstructionsOverlay();
      } else {
        cbt.ntaQpSection = null;
        renderNtaSubjectTabs();
      }
      if (window.lucide) lucide.createIcons();
    }

    function jumpToNtaQuestion(idx) {
      const cbt = state.cbtActive;
      if (!cbt || idx < 0 || idx >= cbt.questions.length) return;
      cbt.currentIndex = idx;
      cbt.pendingResponse = cbt.responses[idx] || '';
      if (cbt.statuses[idx] === 'not_visited') cbt.statuses[idx] = 'not_answered';
      if (cbt.ntaViewMode !== 'exam') setNtaSubView('exam');
      renderNtaSubjectTabs();
      renderNtaQuestion();
      renderNtaPalette();
      closeNtaMobilePalette();
      const sc = document.getElementById('nta-q-scroll');
      if (sc) sc.scrollTop = 0;
    }

    function renderNtaSubjectTabs() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      const sections = getNtaStructuredSections(cbt);
      const activeKey = cbt.ntaViewMode === 'qp'
        ? (cbt.ntaQpSection || getCbtQuestionSectionKey(cbt.questions[cbt.currentIndex]))
        : getCbtQuestionSectionKey(cbt.questions[cbt.currentIndex]);

      const el = document.getElementById('nta-subject-tabs');
      if (!el) return;
      el.innerHTML = sections.map((sec) => {
        const isActive = sec.rawKey === activeKey;
        return `<button type="button" data-nta-sec="${escapeHtml(sec.rawKey)}" class="nta-sec-tab ${isActive ? 'active' : ''}">${escapeHtml(sec.displayLabel)}</button>`;
      }).join('');

      el.querySelectorAll('[data-nta-sec]').forEach((b) => {
        b.addEventListener('click', () => {
          const targetKey = b.dataset.ntaSec;
          if (cbt.ntaViewMode === 'qp') {
            cbt.ntaQpSection = targetKey;
            renderNtaSubjectTabs();
            renderNtaQuestionPaperView();
            return;
          }
          const firstIdx = cbt.questions.findIndex((q) => getCbtQuestionSectionKey(q) === targetKey);
          if (firstIdx !== -1) jumpToNtaQuestion(firstIdx);
        });
      });
    }

    function renderNtaQuestion() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      const idx = cbt.currentIndex;
      const q = cbt.questions[idx];
      const curAns = cbt.pendingResponse ?? cbt.responses[idx] ?? '';
      const qMark = getCbtQuestionMarking(q, cbt);

      document.getElementById('nta-q-number').textContent = `Question No ${idx + 1}`;
      document.getElementById('nta-q-type').textContent = getNtaQuestionTypeLabel(q);
      const marksEl = document.getElementById('nta-q-marks');
      if (marksEl) {
        marksEl.innerHTML = q.type === 'Subjective'
          ? 'Self-Review Question'
          : `Marks for correct answer : <span class="text-emerald-700 font-bold">+${qMark.pos}</span> | Negative Mark : <span class="text-rose-600 font-bold">-${qMark.neg}</span>`;
      }
      document.getElementById('nta-unsaved-pill')?.classList.toggle('hidden', curAns === (cbt.responses[idx] || ''));

      const qPdfBtn = document.getElementById('nta-q-pdf-btn');
      if (qPdfBtn) qPdfBtn.classList.toggle('hidden', !q.sourcePdfId);

      const backBtn = document.getElementById('nta-back-btn');
      if (backBtn) {
        backBtn.disabled = idx === 0;
        backBtn.classList.toggle('opacity-50', idx === 0);
        backBtn.classList.toggle('cursor-not-allowed', idx === 0);
      }

      const labels = ['A', 'B', 'C', 'D'];
      const isMulti = isMultipleCorrectQuestion(q);
      const selSet = new Set(normalizeMultiCorrect(curAns).split(',').filter(Boolean));
      const markingNote = q.type === 'Subjective'
        ? 'Subjective Question — Self-evaluation (not auto-graded). Solve on rough paper and compare with the solution after submitting.'
        : q.type === 'Numerical'
          ? `Integer / Numerical Value Question — Use the on-screen virtual keypad below. +${qMark.pos} for correct, -${qMark.neg} for incorrect.`
          : isMulti
            ? `${isParagraphType(q.type) ? 'Paragraph Multiple Correct Question' : 'Multiple Correct Question'} — One or more options may be correct. +${qMark.pos} full marks${qMark.partialMarking ? ' (partial marking applies)' : ''}, -${qMark.neg} for incorrect.`
            : q.type === 'Matrix Match'
              ? `Matrix Match Question — Match each row with the corresponding column(s). +${qMark.pos} for correct, -${qMark.neg} for incorrect.`
              : `${isParagraphType(q.type) ? 'Paragraph Single Choice Question' : 'Single Choice Question'} — Only ONE option is correct. +${qMark.pos} for correct, -${qMark.neg} for incorrect.`;

      const body = document.getElementById('nta-q-body');
      body.innerHTML = `
        <div class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded px-3 py-1.5 font-medium">
          ${escapeHtml(markingNote)}
        </div>
        ${(q.paragraphImageDataUrl || q.paragraphText) ? `
          <div class="rounded border border-slate-300 bg-slate-50 p-3.5 space-y-2">
            <p class="text-xs font-bold text-[#3730a3] uppercase tracking-wide">${escapeHtml(q.paragraphTitle || 'Comprehension Passage')}</p>
            ${q.paragraphImageDataUrl ? `<img src="${q.paragraphImageDataUrl}" alt="Passage" class="max-w-full h-auto bg-white border border-slate-200" />` : ''}
            ${q.paragraphText ? `<p class="text-sm text-slate-900 leading-relaxed whitespace-pre-line">${escapeHtml(q.paragraphText)}</p>` : ''}
          </div>` : ''}
        ${q.imageDataUrl ? `<div class="py-1"><img src="${q.imageDataUrl}" alt="Question" class="max-w-full h-auto bg-white" /></div>` : ''}
        ${q.text ? `<p class="text-sm sm:text-[15px] text-slate-900 leading-relaxed whitespace-pre-line">${escapeHtml(q.text)}</p>` : ''}
        ${isOptionBasedType(q.type) ? `
          <div class="pt-3 border-t border-slate-100 space-y-2">
            <div class="space-y-2 max-w-2xl">
              ${labels.map((L, i) => {
                const checked = isMulti ? selSet.has(L) : (curAns === L);
                return `
                  <button type="button" data-nta-opt="${L}" class="w-full text-left px-3.5 py-2.5 rounded border flex items-center gap-3 transition ${checked ? 'border-[#3730a3] bg-[#eef2ff]/70' : 'border-slate-200 bg-white hover:bg-slate-50'}">
                    <span class="w-4 h-4 ${isMulti ? 'rounded-[3px]' : 'rounded-full'} border-2 flex items-center justify-center shrink-0 ${checked ? 'border-[#3730a3] bg-[#3730a3]' : 'border-slate-400 bg-white'}">
                      ${checked ? (isMulti ? '<span class="text-white text-[10px] font-bold leading-none">✓</span>' : '<span class="w-1.5 h-1.5 rounded-full bg-white"></span>') : ''}
                    </span>
                    <span class="font-bold text-xs sm:text-sm text-slate-900">${L})</span>
                    ${q.options?.[i] ? `<span class="text-xs sm:text-sm text-slate-800">${escapeHtml(q.options[i])}</span>` : `<span class="text-xs sm:text-sm text-slate-600">Option ${L}</span>`}
                  </button>`;
              }).join('')}
            </div>
          </div>` : ''}
        ${q.type === 'Numerical' ? `
          <div class="pt-4 border-t border-slate-100 flex justify-center w-full">
            <div class="w-[230px] mx-auto space-y-2">
              <label class="block text-xs font-semibold text-slate-700 text-center">Answer:</label>
              <input id="nta-num-input" type="text" readonly value="${escapeHtml(curAns)}" placeholder="Use keypad below" class="w-full px-3 py-2 border border-slate-400 rounded-[3px] bg-white font-mono text-sm font-bold text-slate-900 text-center focus:outline-none focus:border-[#3730a3] cursor-default" />
              <div class="nta-numpad-box space-y-1.5">
                <button type="button" data-nta-pad="BACKSPACE" class="nta-numpad-key w-full text-xs">Backspace</button>
                <div class="grid grid-cols-3 gap-1.5">
                  ${['7','8','9','4','5','6','1','2','3','0','.','-'].map((k) => `<button type="button" data-nta-pad="${k}" class="nta-numpad-key">${k}</button>`).join('')}
                </div>
                <div class="grid grid-cols-2 gap-1.5">
                  <button type="button" data-nta-pad="LEFT" class="nta-numpad-key text-xs" title="Move cursor left">←</button>
                  <button type="button" data-nta-pad="RIGHT" class="nta-numpad-key text-xs" title="Move cursor right">→</button>
                </div>
                <button type="button" data-nta-pad="CLEAR" class="nta-numpad-key w-full text-xs text-rose-700 hover:bg-rose-50 hover:border-rose-400 hover:text-rose-700">Clear All</button>
              </div>
            </div>
          </div>` : ''}
        ${q.type === 'Subjective' ? `
          <div class="pt-3 border-t border-slate-100 space-y-2 max-w-2xl">
            <div class="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Subjective Question:</strong> This question has no objective options. You can note your final answer or steps below, then click <strong>Save &amp; Next</strong>.
            </div>
            <textarea id="nta-subj-input" rows="3" placeholder="Optional notes / final answer for self-review..." class="w-full px-3 py-2 border border-slate-300 rounded text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-[#3730a3]">${escapeHtml(curAns)}</textarea>
          </div>` : ''}
        ${q.type === 'Matrix Match' ? (() => {
          const schema = getMatrixSchema(q);
          const curMap = parseMatrixAnswer(curAns);
          return `
            <div class="pt-3 border-t border-slate-100">
              <div class="inline-block max-w-full overflow-x-auto border border-slate-300 rounded bg-white">
                <div class="bg-slate-100 border-b border-slate-300 px-3 py-1.5 flex items-center justify-between gap-4 text-xs font-bold text-slate-700">
                  <span>Matrix Match Grid</span>
                  <span class="font-mono text-[#3730a3]">${escapeHtml(curAns || 'None')}</span>
                </div>
                <table class="text-xs text-center border-collapse">
                  <thead>
                    <tr class="bg-slate-50 border-b border-slate-200">
                      <th class="px-3 py-1.5 border-r border-slate-200 text-slate-500">Row \ Col</th>
                      ${schema.cols.map((c) => `<th class="px-3 py-1.5 font-bold text-slate-800">${escapeHtml(c)}</th>`).join('')}
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-200">
                    ${schema.rows.map((r) => `
                      <tr>
                        <td class="px-3 py-2 font-bold text-slate-900 bg-slate-50 border-r border-slate-200">${escapeHtml(r)}</td>
                        ${schema.cols.map((c) => {
                          const act = (curMap[r] || []).includes(c);
                          return `<td class="px-2 py-1.5"><button type="button" data-nta-mrow="${escapeHtml(r)}" data-nta-mcol="${escapeHtml(c)}" class="w-6 h-6 rounded-[3px] border-2 inline-flex items-center justify-center text-[11px] font-bold transition ${act ? 'bg-[#3730a3] border-[#3730a3] text-white' : 'bg-white border-slate-300 text-transparent hover:border-[#3730a3]'}">✓</button></td>`;
                        }).join('')}
                      </tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>`;
        })() : ''}`;

      // Stage selections ONLY into pendingResponse (no auto-save until Save & Next / Mark for Review & Next)
      body.querySelectorAll('[data-nta-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const opt = btn.dataset.ntaOpt;
          if (isMulti) {
            const cur = new Set(normalizeMultiCorrect(cbt.pendingResponse ?? '').split(',').filter(Boolean));
            if (cur.has(opt)) cur.delete(opt); else cur.add(opt);
            cbt.pendingResponse = Array.from(cur).sort().join(',');
          } else {
            cbt.pendingResponse = opt;
          }
          renderNtaQuestion();
        });
      });

      body.querySelectorAll('[data-nta-mrow]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const map = parseMatrixAnswer(cbt.pendingResponse ?? '');
          const r = btn.dataset.ntaMrow, c = btn.dataset.ntaMcol;
          map[r] = map[r] || [];
          const p = map[r].indexOf(c);
          if (p >= 0) map[r].splice(p, 1); else map[r].push(c);
          map[r].sort();
          cbt.pendingResponse = formatMatrixAnswer(map);
          renderNtaQuestion();
        });
      });

      const subjInp = document.getElementById('nta-subj-input');
      if (subjInp) {
        subjInp.addEventListener('input', (e) => {
          cbt.pendingResponse = e.target.value;
          document.getElementById('nta-unsaved-pill')?.classList.toggle('hidden', e.target.value === (cbt.responses[idx] || ''));
        });
      }

      let caret = (cbt.pendingResponse || '').length;
      const numInp = document.getElementById('nta-num-input');
      body.querySelectorAll('[data-nta-pad]').forEach((kb) => {
        kb.addEventListener('click', () => {
          const k = kb.dataset.ntaPad;
          let val = String(cbt.pendingResponse ?? '');
          if (caret > val.length) caret = val.length;
          if (k === 'CLEAR') { val = ''; caret = 0; }
          else if (k === 'BACKSPACE') { if (caret > 0) { val = val.slice(0, caret - 1) + val.slice(caret); caret--; } }
          else if (k === 'LEFT') { caret = Math.max(0, caret - 1); }
          else if (k === 'RIGHT') { caret = Math.min(val.length, caret + 1); }
          else {
            if (k === '-' && (caret !== 0 || val.includes('-'))) return;
            if (k === '.' && val.includes('.')) return;
            val = val.slice(0, caret) + k + val.slice(caret);
            caret++;
          }
          cbt.pendingResponse = val;
          if (numInp) {
            numInp.value = val;
            try { numInp.focus(); numInp.setSelectionRange(caret, caret); } catch {}
          }
          document.getElementById('nta-unsaved-pill')?.classList.toggle('hidden', val === (cbt.responses[idx] || ''));
        });
      });
    }

    function renderNtaPalette() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      const sections = getNtaStructuredSections(cbt);
      const curSecKey = getCbtQuestionSectionKey(cbt.questions[cbt.currentIndex]);
      const activeSec = sections.find((s) => s.rawKey === curSecKey) || sections[0];

      // Counts for active section (Real CBT palette)
      let nv = 0, na = 0, ans = 0, mk = 0, amk = 0;
      const indicesToCount = activeSec ? activeSec.indices : cbt.questions.map((_, i) => i);
      indicesToCount.forEach((i) => {
        const s = cbt.statuses[i] || 'not_visited';
        if (s === 'not_visited') nv++;
        else if (s === 'not_answered') na++;
        else if (s === 'answered') ans++;
        else if (s === 'marked') mk++;
        else if (s === 'answered_marked') amk++;
      });

      document.getElementById('nta-cnt-nv').textContent = nv;
      document.getElementById('nta-cnt-na').textContent = na;
      document.getElementById('nta-cnt-ans').textContent = ans;
      document.getElementById('nta-cnt-mk').textContent = mk;
      document.getElementById('nta-cnt-amk').textContent = amk;

      const secNameEl = document.getElementById('nta-palette-sec-name');
      if (secNameEl && activeSec) secNameEl.textContent = activeSec.displayLabel;

      const clsMap = {
        not_visited: 'nta-not-visited',
        not_answered: 'nta-not-answered',
        answered: 'nta-answered',
        marked: 'nta-marked',
        answered_marked: 'nta-answered-marked'
      };
      const grid = document.getElementById('nta-palette-grid');
      if (!grid) return;
      grid.innerHTML = indicesToCount.map((i) => {
        const st = cbt.statuses[i] || 'not_visited';
        const cur = i === cbt.currentIndex ? 'nta-current-ring' : '';
        return `<button type="button" data-nta-pidx="${i}" class="nta-qbtn ${clsMap[st]} ${cur}">${i + 1}</button>`;
      }).join('');
      grid.querySelectorAll('[data-nta-pidx]').forEach((b) => {
        b.addEventListener('click', () => jumpToNtaQuestion(parseInt(b.dataset.ntaPidx, 10)));
      });
    }

    function renderNtaQuestionPaperView() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      const sections = getNtaStructuredSections(cbt);
      const targetKey = cbt.ntaQpSection || getCbtQuestionSectionKey(cbt.questions[cbt.currentIndex]);
      const sec = sections.find((s) => s.rawKey === targetKey) || sections[0];
      if (!sec) return;

      const titleEl = document.getElementById('nta-qp-sec-title');
      const cntEl = document.getElementById('nta-qp-sec-count');
      if (titleEl) titleEl.textContent = sec.displayLabel;
      if (cntEl) cntEl.textContent = `${sec.indices.length} Questions`;

      const statusBadge = {
        not_visited: ['Not Visited', 'bg-slate-100 text-slate-600 border-slate-200'],
        not_answered: ['Not Answered', 'bg-rose-50 text-rose-700 border-rose-200'],
        answered: ['Answered', 'bg-emerald-50 text-emerald-700 border-emerald-200'],
        marked: ['Marked for Review', 'bg-violet-50 text-violet-700 border-violet-200'],
        answered_marked: ['Answered & Marked', 'bg-violet-50 text-emerald-700 border-violet-300']
      };

      const listEl = document.getElementById('nta-qp-list');
      if (!listEl) return;
      listEl.innerHTML = sec.indices.map((i) => {
        const q = cbt.questions[i];
        const qm = getCbtQuestionMarking(q, cbt);
        const st = cbt.statuses[i] || 'not_visited';
        const [stLabel, stCls] = statusBadge[st] || statusBadge.not_visited;
        return `
          <div data-qp-jump="${i}" class="max-w-5xl mx-auto bg-white border border-slate-200 hover:border-[#3730a3] rounded shadow-2xs overflow-hidden cursor-pointer transition">
            <div class="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2">
                <span class="font-bold text-[#3730a3]">Q.${i + 1}</span>
                <span class="text-slate-500 font-medium">${escapeHtml(getNtaQuestionTypeLabel(q))}</span>
                <span class="text-[11px] font-semibold text-emerald-700">+${qm.pos} / -${qm.neg}</span>
              </div>
              <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${stCls}">${stLabel}</span>
            </div>
            <div class="p-4 space-y-2.5">
              ${(q.paragraphImageDataUrl || q.paragraphText) ? `
                <div class="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1.5">
                  <p class="font-bold text-slate-700">${escapeHtml(q.paragraphTitle || 'Passage')}</p>
                  ${q.paragraphImageDataUrl ? `<img src="${q.paragraphImageDataUrl}" alt="Passage" class="max-w-full h-auto bg-white" />` : ''}
                  ${q.paragraphText ? `<p class="text-slate-800 whitespace-pre-line">${escapeHtml(q.paragraphText)}</p>` : ''}
                </div>` : ''}
              ${q.imageDataUrl ? `<img src="${q.imageDataUrl}" alt="Q${i + 1}" class="max-w-full h-auto bg-white" />` : ''}
              ${q.text ? `<p class="text-sm text-slate-900 leading-relaxed whitespace-pre-line">${escapeHtml(q.text)}</p>` : ''}
              ${(q.options && q.options.some(Boolean)) ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs text-slate-700">
                  ${['A','B','C','D'].map((L, oi) => q.options[oi] ? `<div><strong>(${L})</strong> ${escapeHtml(q.options[oi])}</div>` : '').join('')}
                </div>` : ''}
            </div>
          </div>`;
      }).join('');

      listEl.querySelectorAll('[data-qp-jump]').forEach((card) => {
        card.addEventListener('click', () => {
          jumpToNtaQuestion(parseInt(card.dataset.qpJump, 10));
        });
      });
    }

    function renderNtaInstructionsOverlay() {
      const cbt = state.cbtActive;
      const box = document.getElementById('nta-inst-content');
      if (!box || !cbt) return;
      box.innerHTML = `
        <div class="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-base sm:text-lg font-bold text-slate-900">General Instructions</h3>
          <div class="text-xs font-semibold text-slate-600">
            Duration: <strong class="text-[#3730a3]">${Math.round(cbt.durationSec / 60)} Minutes</strong> &nbsp;|&nbsp;
            Questions: <strong class="text-[#3730a3]">${cbt.questions.length}</strong>
          </div>
        </div>
        <ol class="list-decimal pl-5 space-y-2.5 leading-relaxed">
          <li>The countdown timer at the top right corner displays remaining time. When it reaches zero, the exam auto-submits.</li>
          <li>
            Question Palette Status Symbols:
            <div class="mt-2.5 space-y-2 pl-1 text-xs">
              <div class="flex items-center gap-3"><span class="nta-qbtn nta-not-visited shrink-0" style="width:28px;height:24px;cursor:default;">1</span> <span>You have not visited the question yet.</span></div>
              <div class="flex items-center gap-3"><span class="nta-qbtn nta-not-answered shrink-0" style="width:28px;height:24px;cursor:default;">2</span> <span>You have not answered the question.</span></div>
              <div class="flex items-center gap-3"><span class="nta-qbtn nta-answered shrink-0" style="width:28px;height:24px;cursor:default;">3</span> <span>You have answered the question.</span></div>
              <div class="flex items-center gap-3"><span class="nta-qbtn nta-marked shrink-0" style="width:26px;height:26px;cursor:default;">4</span> <span>You have NOT answered the question, but have marked it for review.</span></div>
              <div class="flex items-center gap-3"><span class="nta-qbtn nta-answered-marked shrink-0" style="width:26px;height:26px;cursor:default;">5</span> <span>Answered &amp; Marked for Review (will be considered for evaluation).</span></div>
            </div>
          </li>
          <li>Click <strong>Save &amp; Next</strong> to record your response and proceed. Clicking a palette number without clicking Save &amp; Next will discard unsaved selections.</li>
          <li>Click <strong>Mark for Review &amp; Next</strong> to save your current response (if selected), mark the question for review, and advance.</li>
          <li>Use the on-screen virtual keypad for Numerical / Integer questions. Keyboard input is disabled in Real CBT Mode.</li>
        </ol>`;
    }

    function openNtaSubmitModal() {
      const cbt = state.cbtActive;
      if (!cbt) return;
      const sections = getNtaStructuredSections(cbt);
      const tbody = document.getElementById('nta-sub-summary-body');
      const timeEl = document.getElementById('nta-sub-time-left');
      if (timeEl) timeEl.textContent = formatNtaMinSecLeft(cbt.remainingSec);

      let totQ = 0, totAns = 0, totNa = 0, totMk = 0, totNv = 0;
      const rows = sections.map((sec) => {
        let a = 0, na = 0, mk = 0, nv = 0;
        sec.indices.forEach((i) => {
          const st = cbt.statuses[i] || 'not_visited';
          if (st === 'answered') a++;
          else if (st === 'not_answered') na++;
          else if (st === 'marked' || st === 'answered_marked') mk++;
          else nv++;
        });
        totQ += sec.indices.length; totAns += a; totNa += na; totMk += mk; totNv += nv;
        return `
          <tr>
            <td class="px-3 py-2 font-semibold text-slate-800">${escapeHtml(sec.displayLabel)}</td>
            <td class="px-2 py-2 text-center font-bold">${sec.indices.length}</td>
            <td class="px-2 py-2 text-center font-bold text-emerald-700">${a}</td>
            <td class="px-2 py-2 text-center font-bold text-rose-600">${na}</td>
            <td class="px-2 py-2 text-center font-bold text-violet-700">${mk}</td>
            <td class="px-2 py-2 text-center font-semibold text-slate-500">${nv}</td>
          </tr>`;
      });
      rows.push(`
        <tr class="bg-slate-50 font-extrabold">
          <td class="px-3 py-2 text-slate-900">TOTAL</td>
          <td class="px-2 py-2 text-center">${totQ}</td>
          <td class="px-2 py-2 text-center text-emerald-700">${totAns}</td>
          <td class="px-2 py-2 text-center text-rose-600">${totNa}</td>
          <td class="px-2 py-2 text-center text-violet-700">${totMk}</td>
          <td class="px-2 py-2 text-center text-slate-600">${totNv}</td>
        </tr>`);
      if (tbody) tbody.innerHTML = rows.join('');
      document.getElementById('nta-submit-modal')?.classList.remove('hidden');
    }

    function openNtaMobilePalette() {
      document.getElementById('nta-palette-aside')?.classList.add('nta-mobile-open');
      document.getElementById('nta-mobile-palette-backdrop')?.classList.remove('hidden');
    }
    function closeNtaMobilePalette() {
      document.getElementById('nta-palette-aside')?.classList.remove('nta-mobile-open');
      document.getElementById('nta-mobile-palette-backdrop')?.classList.add('hidden');
    }

    function wireOfficialNtaControls() {
      document.getElementById('nta-save-next-btn')?.addEventListener('click', () => {
        const cbt = state.cbtActive; if (!cbt) return;
        const idx = cbt.currentIndex;
        cbt.responses[idx] = cbt.pendingResponse ?? '';
        cbt.statuses[idx] = (cbt.responses[idx] || '').trim() ? 'answered' : 'not_answered';
        if (idx < cbt.questions.length - 1) jumpToNtaQuestion(idx + 1);
        else { renderNtaQuestion(); renderNtaPalette(); }
      });
      document.getElementById('nta-mark-next-btn')?.addEventListener('click', () => {
        const cbt = state.cbtActive; if (!cbt) return;
        const idx = cbt.currentIndex;
        cbt.responses[idx] = cbt.pendingResponse ?? '';
        cbt.statuses[idx] = (cbt.responses[idx] || '').trim() ? 'answered_marked' : 'marked';
        if (idx < cbt.questions.length - 1) jumpToNtaQuestion(idx + 1);
        else { renderNtaQuestion(); renderNtaPalette(); }
      });
      document.getElementById('nta-clear-btn')?.addEventListener('click', () => {
        const cbt = state.cbtActive; if (!cbt) return;
        const idx = cbt.currentIndex;
        cbt.pendingResponse = '';
        cbt.responses[idx] = '';
        cbt.statuses[idx] = 'not_answered';
        renderNtaQuestion();
        renderNtaPalette();
      });
      document.getElementById('nta-back-btn')?.addEventListener('click', () => {
        const cbt = state.cbtActive; if (cbt && cbt.currentIndex > 0) jumpToNtaQuestion(cbt.currentIndex - 1);
      });
      document.getElementById('nta-submit-btn')?.addEventListener('click', () => {
        closeNtaMobilePalette();
        openNtaSubmitModal();
      });
      document.getElementById('nta-sub-cancel-btn')?.addEventListener('click', () => {
        document.getElementById('nta-submit-modal')?.classList.add('hidden');
      });
      document.getElementById('nta-sub-confirm-btn')?.addEventListener('click', () => {
        document.getElementById('nta-submit-modal')?.classList.add('hidden');
        finalizeCbtTest();
      });

      // Top dark bar: Question Paper, Instructions, Exit
      document.getElementById('nta-qp-btn')?.addEventListener('click', () => {
        const cbt = state.cbtActive; if (!cbt) return;
        setNtaSubView(cbt.ntaViewMode === 'qp' ? 'exam' : 'qp');
      });
      document.getElementById('nta-qp-back-btn')?.addEventListener('click', () => setNtaSubView('exam'));
      document.getElementById('nta-inst-btn')?.addEventListener('click', () => {
        const cbt = state.cbtActive; if (!cbt) return;
        setNtaSubView(cbt.ntaViewMode === 'inst' ? 'exam' : 'inst');
      });
      document.getElementById('nta-inst-back-btn')?.addEventListener('click', () => setNtaSubView('exam'));
      document.getElementById('nta-exit-btn')?.addEventListener('click', () => {
        document.getElementById('nta-exit-confirm-modal')?.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
      });
      document.getElementById('nta-exit-stay-btn')?.addEventListener('click', () => {
        document.getElementById('nta-exit-confirm-modal')?.classList.add('hidden');
      });
      document.getElementById('nta-exit-submit-btn')?.addEventListener('click', () => {
        document.getElementById('nta-exit-confirm-modal')?.classList.add('hidden');
        openNtaSubmitModal();
      });
      document.getElementById('nta-exit-discard-btn')?.addEventListener('click', () => {
        document.getElementById('nta-exit-confirm-modal')?.classList.add('hidden');
        clearInterval(state.cbtTimerId);
        state.cbtActive = null;
        setTestChromeHidden(false);
        syncThemeForActiveMode();
        document.getElementById('nta-active-view')?.classList.add('hidden');
        document.getElementById('nta-preface-view')?.classList.add('hidden');
        document.getElementById('cbt-setup-view')?.classList.remove('hidden');
        exitTestFullscreen();
        showToast('Exam discarded.', 'info');
      });

      // Q PDF & Fullscreen
      document.getElementById('nta-q-pdf-btn')?.addEventListener('click', () => {
        const q = state.cbtActive?.questions?.[state.cbtActive.currentIndex];
        if (q) openQuestionPdfModal(q);
      });
      document.getElementById('nta-fullscreen-btn')?.addEventListener('click', () => {
        if (document.fullscreenElement) exitTestFullscreen(); else enterTestFullscreen();
      });

      // Desktop & Mobile Palette Toggles
      document.getElementById('nta-palette-toggle-btn')?.addEventListener('click', (e) => {
        const aside = document.getElementById('nta-palette-aside');
        if (!aside) return;
        const isCollapsed = aside.classList.toggle('md:hidden');
        aside.classList.toggle('md:flex', !isCollapsed);
        e.currentTarget.textContent = isCollapsed ? '‹' : '›';
      });
      document.getElementById('nta-mobile-palette-btn')?.addEventListener('click', openNtaMobilePalette);
      document.getElementById('nta-mobile-palette-close')?.addEventListener('click', closeNtaMobilePalette);
      document.getElementById('nta-mobile-palette-backdrop')?.addEventListener('click', closeNtaMobilePalette);

      // Hard Mode Gate Modal Controls + Live online/offline listener
      window.addEventListener('online', updateHardModeGateStatusUI);
      window.addEventListener('offline', updateHardModeGateStatusUI);
      document.getElementById('hard-mode-cancel-btn')?.addEventListener('click', () => {
        document.getElementById('hard-mode-gate-modal')?.classList.add('hidden');
        state.cbtActive = null;
      });
      document.getElementById('hard-mode-settings-btn')?.addEventListener('click', () => {
        document.getElementById('hard-mode-gate-modal')?.classList.add('hidden');
        state.cbtActive = null;
        openPracticeSettingsModal();
      });
      document.getElementById('hard-mode-retry-btn')?.addEventListener('click', () => {
        updateHardModeGateStatusUI();
        if (navigator.onLine) {
          showToast('Still online! Turn off Wi-Fi and Mobile Data to start an offline Real CBT test.', 'error');
          return;
        }
        document.getElementById('hard-mode-gate-modal')?.classList.add('hidden');
        if (state.cbtActive) showNtaPrefaceScreen();
      });

      // Real CBT Mode Window / Tab / App Switch Detection
      let lastViolationTs = 0;
      const triggerNtaLeaveViolation = () => {
        if (!isTabSwitchDetectionEnabled()) return;
        const cbt = state.cbtActive;
        if (!cbt || !cbt.ntaMode || cbt.paused) return;
        const ntaOpen = !document.getElementById('nta-active-view')?.classList.contains('hidden');
        if (!ntaOpen) return;
        const now = Date.now();
        if (now - lastViolationTs < 1200) return;
        lastViolationTs = now;

        cbt.violations = (cbt.violations || 0) + 1;
        if (cbt.violations >= 3) {
          cbt.paused = false;
          document.getElementById('nta-pause-modal')?.classList.add('hidden');
          showToast('3rd window-switch violation detected. Test auto-submitted.', 'error');
          finalizeCbtTest();
          return;
        }
        cbt.paused = true;
        const warnEl = document.getElementById('nta-pause-warning-text');
        if (warnEl) {
          warnEl.textContent = `Warning ${cbt.violations} of 2. On the 3rd violation the test will be auto-submitted.`;
        }
        document.getElementById('nta-pause-modal')?.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
      };

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) triggerNtaLeaveViolation();
      });
      window.addEventListener('pagehide', () => {
        triggerNtaLeaveViolation();
      });
      window.addEventListener('blur', () => {
        setTimeout(() => {
          if (!document.hasFocus() || document.hidden) triggerNtaLeaveViolation();
        }, 80);
      });
      document.getElementById('nta-pause-return-btn')?.addEventListener('click', () => {
        document.getElementById('nta-pause-modal')?.classList.add('hidden');
        if (state.cbtActive) state.cbtActive.paused = false;
        enterTestFullscreen();
      });
    }

