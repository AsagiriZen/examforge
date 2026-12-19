      // =====================================================================
      // 1. JSON-ONLY DECLARATIVE PROFILES LOADER (Strict Schema, Zero Eval)
      // =====================================================================
      const BUILTIN_EDUNITI_PROFILES = [
        {
          id: 'eduniti-hcv-2col',
          name: 'Eduniti Selected HCV Questions (2-Col Image Body + Handwritten Key)',
          match: { filenamePatterns: ['selected.*hcv', 'hcv.*selected'], textPatterns: ['SELECTED\\s+HCV\\s+QUESTIONS'] },
          layout: { columns: 2, headerCropRatio: 0.075, footerCropRatio: 0.085, questionAnchorPattern: '^(\\d{1,3})\\s*\\.', answerKeyMode: 'universal_fallback', edunitiImageBodyMode: true, edunitiHcvBook: true, skipWatermarkPatterns: ['YouTube\\s+Channel\\s*-\\s*EDUNITI', 'Mohit\\s+Goenka', 'CLICK\\s+FOR\\s+SOLUTION'] }
        },
        {
          id: 'eduniti-graph-slides-16x9',
          name: 'Eduniti Top 100 Graphical Questions (16:9 Dark Lecture Slides)',
          match: { filenamePatterns: ['top\\s*100\\s*graph', 'graphical\\s*questions', 'challenge\\s*13'], textPatterns: ['TOP\\s+100\\s+GRAPH\\s+QUESTIONS'] },
          layout: { columns: 1, headerCropRatio: 0.055, footerCropRatio: 0.085, questionAnchorPattern: '^(\\d{1,3})\\s*\\.', answerKeyMode: 'universal_fallback', edunitiDarkSlideMode: true, skipPagePatterns: ['TOP\\s+100\\s+GRAPH\\s+QUESTIONS'] }
        },
        {
          id: 'eduniti-challenge-2col',
          name: 'Eduniti Challenge PYQs / Rank Booster / Circuits / Experiments (2-Col Image Body)',
          match: { filenamePatterns: ['challenge\\s*\\d+.*(?:pyq|jee|physics|rank\\s*booster|circuit|experiment|theoretical)', 'eduniti.*(?:pyq|physics|experiment|circuit|booster)'], textPatterns: ['Mohit\\s+Goenka\\s*\\|\\s*Founder\\s+of\\s+Eduniti', 'RANK\\s+BOOSTER\\s+SERIES'] },
          layout: { columns: 2, headerCropRatio: 0.075, footerCropRatio: 0.085, questionAnchorPattern: '^(\\d{1,3})\\s*\\.', answerKeyMode: 'vertical_column_pairs', edunitiImageBodyMode: true, skipPagePatterns: ['\\bFILL\\s+YOUR\\s+ANSWER\\b', '^\\s*INTRODUCTION\\b', 'To\\s+Join\\s+Mohit\\s+Sir.{0,20}Full\\s+Physics\\s+Batch'], skipWatermarkPatterns: ['YouTube\\s+Channel\\s*-\\s*EDUNITI', 'Mohit\\s+Goenka', 'Video\\s+Solution\\s+Link', 'CLICK\\s+FOR\\s+SOLUTION', 'SOLUTION\\s+CLICK', '^INDEX$'] }
        }
      ];
      window.FORGEPREP_PROFILES = [...BUILTIN_EDUNITI_PROFILES];
      const ALLOWED_KEY_MODES = new Set(['standard_table', 'pooled_race_blocks', 'lagged_inline_race_box', 'pw_q_paren_key', 'vertical_column_pairs', 'inline_numbered_parens', 'universal_fallback']);

      function isSafeProfileEntry(p) {
        if (!p || typeof p !== 'object') return false;
        if (!/^[a-z0-9-]{3,60}$/.test(p.id || '')) return false;
        const raw = JSON.stringify(p);
        if (/(<script|javascript:|eval\(|Function\(|__proto__|constructor)/i.test(raw)) return false;
        if (!p.layout || !ALLOWED_KEY_MODES.has(p.layout.answerKeyMode)) return false;
        return true;
      }

      async function loadJsonLayoutProfiles() {
        try {
          const res = await fetch('./profiles.json', { cache: 'no-cache' });
          if (!res || !res.ok) return;
          const data = await res.json();
          if (!data || data.schemaVersion !== 1 || !Array.isArray(data.profiles)) return;
          const fetched = data.profiles.filter(isSafeProfileEntry);
          const fetchedIds = new Set(fetched.map((p) => p.id));
          window.FORGEPREP_PROFILES = [...fetched, ...BUILTIN_EDUNITI_PROFILES.filter((b) => !fetchedIds.has(b.id))];
        } catch {}
      }

      // v3.3.44 Dual-Axis Book Filter UI (Multi-select Year/Set pills + Chapter drill-down in ForgePrep's native style)
      window._bookDualAxisState = window._bookDualAxisState || {};
      window.mountBookDualAxisFilterUI = function mountBookDualAxisFilterUI(slotEl, folder, allQs, ctx = 'practice') {
        if (!slotEl || !folder || !Array.isArray(allQs) || allQs.length === 0) return;
        const getColLabel = (q) => String(q.collection || q.exercise || '').trim();
        const collections = [...new Set(allQs.map(getColLabel).filter(Boolean))].sort((a, b) => {
          const ab = /^Block-(\d+)$/i.exec(a);
          const bb = /^Block-(\d+)$/i.exec(b);
          if (ab && bb) return parseInt(ab[1], 10) - parseInt(bb[1], 10);
          if (ab) return -1;
          if (bb) return 1;
          const ay = /^20\d{2}$/.test(a) ? parseInt(a, 10) : -1;
          const by = /^20\d{2}$/.test(b) ? parseInt(b, 10) : -1;
          if (ay > 0 && by > 0) return by - ay;
          if (ay > 0) return -1;
          if (by > 0) return 1;
          return a.localeCompare(b);
        });
        const allChapters = [...new Set(allQs.map((q) => String(q.topic || '').trim()).filter(Boolean))];
        if (collections.length === 0 && allChapters.length < 2) {
          slotEl.innerHTML = '';
          return;
        }
        const stateKey = `${ctx}:${folder.id}`;
        if (!window._bookDualAxisState[stateKey]) {
          window._bookDualAxisState[stateKey] = { selectedCols: new Set() };
        }
        const stObj = window._bookDualAxisState[stateKey];

        const renderDual = () => {
          const activeCols = stObj.selectedCols;
          const hiddenDupIds = (typeof getHiddenSolvedDuplicateIdSet === 'function') ? getHiddenSolvedDuplicateIdSet() : null;
          const visibleAllQs = (hiddenDupIds && hiddenDupIds.size > 0)
            ? allQs.filter((q) => !hiddenDupIds.has(q.id))
            : allQs;
          const filteredQs = activeCols.size === 0
            ? visibleAllQs
            : visibleAllQs.filter((q) => activeCols.has(getColLabel(q)));
          const byChap = new Map();
          for (const q of filteredQs) {
            const ch = String(q.topic || 'General').trim() || 'General';
            if (!byChap.has(ch)) byChap.set(ch, []);
            byChap.get(ch).push(q);
          }
          const chapEntries = [...byChap.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
          const filterDesc = activeCols.size > 0 ? [...activeCols].join(', ') : 'All Sets';

          slotEl.innerHTML = `
            <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-[11px] font-bold uppercase tracking-wider text-blue-600">Dual-Axis Book Filter</p>
                  <p class="text-xs text-slate-500">${escapeHtml(filterDesc)} • <strong>${filteredQs.length}</strong> question${filteredQs.length === 1 ? '' : 's'} across <strong>${chapEntries.length}</strong> chapter${chapEntries.length === 1 ? '' : 's'}</p>
                </div>
                <button type="button" data-dual-prac-all="1" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition">
                  Practice Filtered (${filteredQs.length}) →
                </button>
              </div>
              ${collections.length > 0 ? `
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" data-dual-col="__ALL__" class="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${activeCols.size === 0 ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300'}">All (${allQs.length})</button>
                  ${collections.map((c) => {
                    const cnt = allQs.filter((q) => getColLabel(q) === c).length;
                    const isOn = activeCols.has(c);
                    return `<button type="button" data-dual-col="${escapeHtml(c)}" class="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${isOn ? 'bg-blue-600 text-white border-blue-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'}">${escapeHtml(c)} <span class="opacity-75">(${cnt})</span></button>`;
                  }).join('')}
                </div>` : ''}
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                ${chapEntries.map(([ch, list]) => {
                  const st = computeGroupStats(list);
                  return `
                    <div class="rounded-xl border border-slate-200 hover:border-blue-400 bg-slate-50/50 hover:bg-white p-3 transition flex flex-col justify-between gap-2">
                      <div class="flex items-start justify-between gap-2">
                        <h4 class="text-xs font-bold text-slate-900 leading-snug">${escapeHtml(ch)}</h4>
                        <span class="text-[11px] font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded shrink-0">${list.length} Qs</span>
                      </div>
                      <div class="space-y-1">
                        <div class="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                          <div class="h-full bg-emerald-500 rounded-full" style="width:${st.pctSolved}%"></div>
                        </div>
                        <div class="flex items-center justify-between text-[10px] text-slate-500">
                          <span>${st.pctSolved}% solved</span>
                          <button type="button" data-dual-prac-chap="${escapeHtml(ch)}" class="font-bold text-blue-600 hover:text-blue-800">Practice →</button>
                        </div>
                      </div>
                    </div>`;
                }).join('')}
              </div>
            </div>`;

          slotEl.querySelectorAll('[data-dual-col]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const val = btn.dataset.dualCol;
              if (val === '__ALL__') stObj.selectedCols.clear();
              else if (stObj.selectedCols.has(val)) stObj.selectedCols.delete(val);
              else stObj.selectedCols.add(val);
              renderDual();
            });
          });
          slotEl.querySelector('[data-dual-prac-all]')?.addEventListener('click', () => {
            startPracticeWithList(filteredQs, `${folder.icon || ''} ${folder.name} • ${filterDesc}`);
          });
          slotEl.querySelectorAll('[data-dual-prac-chap]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const ch = btn.dataset.dualPracChap;
              const list = byChap.get(ch) || [];
              startPracticeWithList(list, `${folder.name} › ${ch}${activeCols.size > 0 ? ` (${filterDesc})` : ''}`);
            });
          });
        };
        renderDual();
      };

      window.matchForgePrepProfile = function matchForgePrepProfile(filename = '', sampleText = '') {
        const fname = String(filename || '');
        const txt = String(sampleText || '');
        for (const p of (window.FORGEPREP_PROFILES || [])) {
          try {
            const fHit = (p.match?.filenamePatterns || []).some((pat) => new RegExp(pat, 'i').test(fname));
            const tHit = (p.match?.textPatterns || []).some((pat) => new RegExp(pat, 'i').test(txt));
            if (fHit || tHit) return p;
          } catch {}
        }
        return null;
      };

      // =====================================================================
      // 2. LIVE ONLINE/OFFLINE STATUS PILL & MANUAL UPDATE CHECK
      // =====================================================================
      function updateNetworkPill() {
        const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
        const pill = document.getElementById('fp-net-pill');
        const dot = document.getElementById('fp-net-dot');
        const text = document.getElementById('fp-net-text');
        if (!pill || !dot || !text) return;
        if (online) {
          pill.className = 'inline-flex items-center gap-1.5 font-semibold text-emerald-700 truncate';
          dot.className = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
          text.textContent = 'Online';
        } else {
          pill.className = 'inline-flex items-center gap-1.5 font-semibold text-amber-700 truncate';
          dot.className = 'w-2 h-2 rounded-full bg-amber-500 shrink-0';
          text.textContent = 'Offline Ready';
        }
      }

      async function triggerManualUpdateCheck() {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          if (typeof showToast === 'function') showToast('You are offline — running from local offline cache.', 'info');
          return;
        }
        try {
          const reg = await navigator.serviceWorker?.getRegistration?.();
          if (reg) {
            await reg.update();
            if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            if (reg.active) reg.active.postMessage({ type: 'REFRESH_APP_SHELL' });
          }
          await loadJsonLayoutProfiles();
          if (typeof showToast === 'function') showToast('Checked for updates & refreshed offline shell + JSON profiles!', 'success');
        } catch {
          if (typeof showToast === 'function') showToast('Could not reach update server. Using cached v3.3.55.', 'info');
        }
      }

      // =====================================================================
      // 3. EYE-SAVER NIGHT MODE FOR WHITE PDF CROPS
      // =====================================================================
      const EYE_SAVER_KEY = 'fp_eye_saver_crops';
      const EYE_SAVER_AUTO_DARK_KEY = 'fp_eye_saver_auto_dark';
      const EYE_SAVER_MANUAL_DARK_OFF_KEY = 'fp_eye_saver_dark_manual_off';
      function applyEyeSaverState(enabled, opts = {}) {
        document.documentElement.classList.toggle('fp-eye-saver-crops', Boolean(enabled));
        try {
          localStorage.setItem(EYE_SAVER_KEY, enabled ? '1' : '0');
          if (opts && typeof opts.autoDark === 'boolean') {
            if (opts.autoDark && enabled) localStorage.setItem(EYE_SAVER_AUTO_DARK_KEY, '1');
            else localStorage.removeItem(EYE_SAVER_AUTO_DARK_KEY);
          }
        } catch {}
        const badge = document.getElementById('fp-eye-saver-badge');
        if (badge) {
          badge.textContent = enabled ? 'ON' : 'OFF';
          badge.className = enabled
            ? 'sidebar-label text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-600 text-white'
            : 'sidebar-label text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500';
        }
        const cbtBtn = document.getElementById('cbt-eye-saver-btn');
        if (cbtBtn) {
          cbtBtn.classList.toggle('bg-indigo-600', Boolean(enabled));
          cbtBtn.classList.toggle('border-indigo-500', Boolean(enabled));
          cbtBtn.classList.toggle('bg-slate-800', !enabled);
        }
      }
      window.applyEyeSaverState = applyEyeSaverState;
      function toggleEyeSaver() {
        const next = !document.documentElement.classList.contains('fp-eye-saver-crops');
        const isDarkTheme = (typeof getUserThemePref === 'function' ? getUserThemePref() : localStorage.getItem('examforge_theme')) === 'dark';
        try {
          localStorage.removeItem(EYE_SAVER_AUTO_DARK_KEY);
          if (isDarkTheme) {
            if (next) localStorage.removeItem(EYE_SAVER_MANUAL_DARK_OFF_KEY);
            else localStorage.setItem(EYE_SAVER_MANUAL_DARK_OFF_KEY, '1');
          }
        } catch {}
        applyEyeSaverState(next, { autoDark: false });
        if (typeof showToast === 'function') {
          showToast(next ? 'Eye-Saver Night Mode enabled for PDF crops.' : 'Eye-Saver Night Mode turned off.', 'info');
        }
      }

      // =====================================================================
      // 4. MID-TEST CRASH & REFRESH RECOVERY (IndexedDB Auto-Save Every 5s)
      // =====================================================================
      const CBT_RECOVERY_KEY = 'active_cbt_recovery_v1';

      async function saveActiveCbtSnapshot() {
        if (typeof state === 'undefined' || !state.cbtActive || typeof idbPut !== 'function') return;
        const cbt = state.cbtActive;
        if (!Array.isArray(cbt.questions) || cbt.questions.length === 0) return;
        const snapshot = {
          key: CBT_RECOVERY_KEY,
          id: cbt.id,
          title: cbt.title || 'Mock Test',
          ntaMode: Boolean(cbt.ntaMode),
          durationSec: cbt.durationSec,
          remainingSec: cbt.remainingSec,
          marking: cbt.marking,
          questionIds: cbt.questions.map((q) => q.id),
          currentIndex: cbt.currentIndex || 0,
          filterSubject: cbt.filterSubject || 'ALL',
          statuses: cbt.statuses || [],
          responses: cbt.responses || [],
          timeSpent: cbt.timeSpent || [],
          savedAt: Date.now()
        };
        await idbPut('meta', snapshot);
      }

      async function clearActiveCbtSnapshot() {
        if (typeof idbDelete === 'function') {
          await idbDelete('meta', CBT_RECOVERY_KEY);
        }
      }

      async function checkAndOfferCbtRecovery() {
        if (typeof idbGet !== 'function' || typeof state === 'undefined') return;
        if (state.cbtActive) return;
        const snap = await idbGet('meta', CBT_RECOVERY_KEY);
        if (!snap || !Array.isArray(snap.questionIds) || !snap.questionIds.length) return;
        if (Date.now() - (snap.savedAt || 0) > 24 * 60 * 60 * 1000) {
          await clearActiveCbtSnapshot();
          return;
        }
        const qById = new Map((state.questions || []).map((q) => [q.id, q]));
        const restoredQs = snap.questionIds.map((id) => qById.get(id)).filter(Boolean);
        if (restoredQs.length === 0) {
          await clearActiveCbtSnapshot();
          return;
        }

        const modal = document.getElementById('fp-cbt-recovery-modal');
        const summary = document.getElementById('fp-cbt-recovery-summary');
        const metaEl = document.getElementById('fp-cbt-recovery-meta');
        if (!modal || !summary) return;
        const answeredCount = (snap.responses || []).filter((r) => String(r || '').trim() !== '').length;
        const minsLeft = Math.max(0, Math.floor((snap.remainingSec || 0) / 60));
        const secsLeft = Math.max(0, (snap.remainingSec || 0) % 60);
        if (metaEl) metaEl.textContent = `Saved ${new Date(snap.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        summary.innerHTML = `
          <div><strong>Test:</strong> ${escapeHtml(snap.title || 'Mock Test')}</div>
          <div><strong>Progress:</strong> ${answeredCount} / ${restoredQs.length} answered • <strong>Time Left:</strong> ${minsLeft}m ${secsLeft}s</div>
        `;
        modal.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();

        document.getElementById('fp-cbt-recovery-discard-btn').onclick = async () => {
          modal.classList.add('hidden');
          await clearActiveCbtSnapshot();
        };
        document.getElementById('fp-cbt-recovery-resume-btn').onclick = () => {
          modal.classList.add('hidden');
          state.cbtActive = {
            id: snap.id || ('test_' + Date.now()),
            title: snap.title || 'Resumed Mock Test',
            ntaMode: Boolean(snap.ntaMode),
            pendingResponse: '',
            durationSec: snap.durationSec || 1800,
            remainingSec: Math.max(10, snap.remainingSec || 600),
            marking: snap.marking || { pos: 4, neg: 1 },
            questions: restoredQs,
            currentIndex: Math.min(snap.currentIndex || 0, restoredQs.length - 1),
            filterSubject: snap.filterSubject || 'ALL',
            statuses: restoredQs.map((_, i) => snap.statuses?.[i] || (i === 0 ? 'not_answered' : 'not_visited')),
            responses: restoredQs.map((_, i) => snap.responses?.[i] || ''),
            timeSpent: restoredQs.map((_, i) => Number(snap.timeSpent?.[i]) || 0)
          };
          if (typeof beginActiveCbtSession === 'function') beginActiveCbtSession();
          const tEl = document.getElementById('active-cbt-title');
          const mEl = document.getElementById('active-cbt-meta');
          if (tEl) tEl.textContent = state.cbtActive.title;
          if (mEl) mEl.textContent = `${restoredQs.length} Questions • +${state.cbtActive.marking.pos} / -${state.cbtActive.marking.neg} Marking (Resumed)`;
          clearInterval(state.cbtTimerId);
          state.cbtTimerId = setInterval(() => {
            if (!state.cbtActive || state.cbtActive.paused) return;
            state.cbtActive.remainingSec--;
            state.cbtActive.timeSpent[state.cbtActive.currentIndex]++;
            if (typeof updateCbtTimerUI === 'function') updateCbtTimerUI();
            if (state.cbtActive.remainingSec <= 0) {
              clearInterval(state.cbtTimerId);
              if (typeof finalizeCbtTest === 'function') finalizeCbtTest();
            }
          }, 1000);
          if (typeof updateCbtTimerUI === 'function') updateCbtTimerUI();
          if (typeof renderCbtSubjectTabs === 'function') renderCbtSubjectTabs();
          if (typeof renderCbtQuestion === 'function') renderCbtQuestion();
          if (typeof renderCbtPalette === 'function') renderCbtPalette();
          if (typeof showToast === 'function') showToast('Interrupted mock test resumed!', 'success');
        };
      }

      // Hook finalizeCbtTest to clear recovery snapshot
      if (typeof window.finalizeCbtTest === 'function') {
        const origFinalize = window.finalizeCbtTest;
        window.finalizeCbtTest = async function patchedFinalizeCbtTest(...args) {
          await clearActiveCbtSnapshot();
          return origFinalize.apply(this, args);
        };
      }

      // Periodic 5s auto-save during active CBT + beforeunload flush
      setInterval(() => {
        if (typeof state !== 'undefined' && state.cbtActive && !state.cbtActive.paused) {
          saveActiveCbtSnapshot();
        }
      }, 5000);
      window.addEventListener('beforeunload', () => {
        if (typeof state !== 'undefined' && state.cbtActive) saveActiveCbtSnapshot();
      });

      // =====================================================================
      // 5. 3-LAYER MICRO-CONCEPT / SUB-TOPIC & PYQ YEAR AUTO-TAGGER
      // =====================================================================
      const JEE_MICRO_CONCEPTS = [
        ['VSEPR Theory', /\b(?:vsepr|lone\s*pair|hybridi[sz]ation|bond\s*angle|tetrahedral|trigonal\s*bipyramidal|octahedral)\b/i],
        ['Molecular Orbital Theory (MOT)', /\b(?:molecular\s*orbital|bond\s*order|paramagnetic|diamagnetic|homo|lumo)\b/i],
        ['Gauss Law & Flux', /\b(?:gauss['’]?s?\s*law|electric\s*flux|enclosed\s*charge|gaussian\s*surface)\b/i],
        ['Capacitors & Dielectrics', /\b(?:capacit(?:or|ance)|dielectric|rc\s*circuit|parallel\s*plate)\b/i],
        ['Rotational Dynamics', /\b(?:moment\s*of\s*inertia|angular\s*momentum|torque|rolling\s*without\s*slipping|radius\s*of\s*gyration)\b/i],
        ['Ray Optics & Lenses', /\b(?:snell['’]?s?\s*law|total\s*internal\s*reflection|prism|focal\s*length|lens\s*maker|concave\s*mirror)\b/i],
        ['Thermodynamics & Entropy', /\b(?:adiabatic|isothermal|carnot|enthalpy|entropy|gibbs\s*free\s*energy|hess['’]?s?\s*law)\b/i],
        ['Electrochemistry & Nernst', /\b(?:nernst\s*equation|faraday['’]?s?\s*law|conductance|emf\s*of\s*cell|galvanic)\b/i],
        ['Chemical Equilibrium', /\b(?:le\s*chatelier|k_?p|k_?c|equilibrium\s*constant|degree\s*of\s*dissociation)\b/i],
        ['Definite Integration', /\b(?:definite\s*integral|king['’]?s?\s*property|leibniz\s*rule|area\s*under\s*the?\s*curve)\b/i],
        ['Matrices & Determinants', /\b(?:adjoint|eigenvalue|cramer['’]?s?\s*rule|skew[-\s]*symmetric|orthogonal\s*matrix|determinant)\b/i],
        ['Conic Sections', /\b(?:parabola|ellipse|hyperbola|eccentricity|latus\s*rectum|directrix|tangent\s*and\s*normal)\b/i],
        ['Organic Reaction Mechanisms', /\b(?:sn1|sn2|e1|e2|aldol|cannizzaro|grignard|friedel[-\s]*crafts|ozonolysis|hoffmann)\b/i],
        ['Coordination Compounds', /\b(?:cft|crystal\s*field|chelate|ligand|isomerism|werner['’]?s?\s*theory)\b/i]
      ];

      window.extractPyqYearTag = function extractPyqYearTag(text = '') {
        const m = String(text || '').match(/\b(JEE\s*(?:Main|Adv(?:anced)?)\s*\d{4}|(?:20[0-2]\d)\s*(?:JEE\s*(?:Main|Adv)))\b/i);
        return m ? m[1].replace(/\s+/g, ' ').trim() : '';
      };

      window.inferMicroConcept = function inferMicroConcept(text = '', headingHint = '') {
        if (headingHint && String(headingHint).trim().length >= 4 && String(headingHint).trim().length <= 64) {
          return String(headingHint).trim();
        }
        const src = String(text || '');
        for (const [label, rx] of JEE_MICRO_CONCEPTS) {
          if (rx.test(src)) return label;
        }
        return '';
      };

      function openTagEditorForQuestion(q) {
        if (!q) return;
        const modal = document.getElementById('fp-tag-editor-modal');
        const subIn = document.getElementById('fp-tag-subtopic-input');
        const pyqIn = document.getElementById('fp-tag-pyq-input');
        const diffSel = document.getElementById('fp-tag-diff-select');
        if (!modal || !subIn || !pyqIn || !diffSel) return;
        subIn.value = q.subtopic || '';
        pyqIn.value = q.pyqYear || '';
        diffSel.value = q.difficulty || '';
        modal.classList.remove('hidden');

        const close = () => modal.classList.add('hidden');
        document.getElementById('fp-tag-close-btn').onclick = close;
        document.getElementById('fp-tag-cancel-btn').onclick = close;
        document.getElementById('fp-tag-save-btn').onclick = async () => {
          q.subtopic = subIn.value.trim();
          q.pyqYear = pyqIn.value.trim();
          q.difficulty = diffSel.value;
          if (typeof idbPut === 'function') await idbPut('questions', q);
          close();
          if (typeof renderBankAllQuestions === 'function') renderBankAllQuestions();
          if (typeof showToast === 'function') showToast('Saved sub-topic & PYQ tags!', 'success');
        };
      }
      window.openTagEditorForQuestion = openTagEditorForQuestion;

      // =====================================================================
      // 6. INTERACTIVE QUESTION BOUNDARY NUDGER (Direct PDF Re-Crop)
      // =====================================================================
      let nudgeCtx = null;

      async function renderNudgedPreview() {
        if (!nudgeCtx || !nudgeCtx.pdfPage) return;
        const statusEl = document.getElementById('fp-nudge-status');
        const imgEl = document.getElementById('fp-nudge-preview-img');
        const vp = nudgeCtx.pdfPage.getViewport({ scale: 2.0 });
        const fullCanvas = document.createElement('canvas');
        fullCanvas.width = Math.round(vp.width);
        fullCanvas.height = Math.round(vp.height);
        await nudgeCtx.pdfPage.render({ canvasContext: fullCanvas.getContext('2d'), viewport: vp }).promise;

        const b = nudgeCtx.bounds;
        const x = Math.max(0, Math.round(b.x * fullCanvas.width));
        const y = Math.max(0, Math.round(b.y * fullCanvas.height));
        const w = Math.max(40, Math.min(fullCanvas.width - x, Math.round(b.w * fullCanvas.width)));
        const h = Math.max(40, Math.min(fullCanvas.height - y, Math.round(b.h * fullCanvas.height)));

        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = w;
        cropCanvas.height = h;
        cropCanvas.getContext('2d').drawImage(fullCanvas, x, y, w, h, 0, 0, w, h);
        nudgeCtx.latestDataUrl = cropCanvas.toDataURL('image/jpeg', 0.9);
        if (imgEl) imgEl.src = nudgeCtx.latestDataUrl;
        if (statusEl) statusEl.textContent = `Page ${nudgeCtx.pageNum} • Top ${Math.round(b.y * 100)}% • Bottom ${Math.round((b.y + b.h) * 100)}%`;
      }

      window.openInteractiveNudgeCrop = async function openInteractiveNudgeCrop(q) {
        if (!q) return;
        const modal = document.getElementById('fp-nudge-crop-modal');
        const imgEl = document.getElementById('fp-nudge-preview-img');
        const statusEl = document.getElementById('fp-nudge-status');
        if (!modal) return;

        // Try active PDF doc in memory or stored PDF in IndexedDB
        let pdfDoc = (typeof activePdfDoc !== 'undefined' && activePdfDoc) ? activePdfDoc : null;
        const pageNum = Number(q.sourcePage || q.pageNum || 1);
        if (!pdfDoc && q.sourcePdfId && typeof idbGet === 'function' && window.pdfjsLib) {
          try {
            const rec = await idbGet('pdfs', q.sourcePdfId);
            if (rec?.data) {
              pdfDoc = await pdfjsLib.getDocument({ data: rec.data.slice ? rec.data.slice(0) : rec.data }).promise;
            }
          } catch {}
        }

        if (!pdfDoc) {
          if (typeof showToast === 'function') {
            showToast('Original PDF is not currently loaded in memory/storage. Load the source PDF in PDF2CBT Studio to nudge this crop.', 'info');
          }
          return;
        }

        try {
          const pdfPage = await pdfDoc.getPage(Math.min(Math.max(1, pageNum), pdfDoc.numPages));
          const bounds = q.cropNorm ? { ...q.cropNorm } : { x: 0.04, y: 0.12, w: 0.92, h: 0.35 };
          nudgeCtx = { q, pdfPage, pageNum, bounds, latestDataUrl: q.imageDataUrl || '' };
          if (imgEl && q.imageDataUrl) imgEl.src = q.imageDataUrl;
          if (statusEl) statusEl.textContent = `Loaded Page ${pageNum}. Click Top/Bottom controls to adjust crop.`;
          modal.classList.remove('hidden');
          if (window.lucide) lucide.createIcons();
          await renderNudgedPreview();
        } catch (err) {
          if (typeof showToast === 'function') showToast('Could not open PDF page for nudging: ' + (err?.message || err), 'error');
        }
      };

      document.querySelectorAll('.fp-nudge-step').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!nudgeCtx) return;
          const [edge, pxStr] = (btn.dataset.nudge || '').split(':');
          const deltaNorm = (parseFloat(pxStr) || 0) / 1000;
          const b = nudgeCtx.bounds;
          if (edge === 'top') {
            const newY = Math.max(0, Math.min(b.y + b.h - 0.05, b.y + deltaNorm));
            b.h = b.h + (b.y - newY);
            b.y = newY;
          } else if (edge === 'bottom') {
            b.h = Math.max(0.05, Math.min(1 - b.y, b.h + deltaNorm));
          }
          await renderNudgedPreview();
        });
      });

      const closeNudge = () => {
        document.getElementById('fp-nudge-crop-modal')?.classList.add('hidden');
        nudgeCtx = null;
      };
      document.getElementById('fp-nudge-close-btn')?.addEventListener('click', closeNudge);
      document.getElementById('fp-nudge-cancel-btn')?.addEventListener('click', closeNudge);
      document.getElementById('fp-nudge-save-btn')?.addEventListener('click', async () => {
        if (!nudgeCtx || !nudgeCtx.latestDataUrl) return;
        nudgeCtx.q.imageDataUrl = nudgeCtx.latestDataUrl;
        nudgeCtx.q.cropNorm = { ...nudgeCtx.bounds };
        if (typeof idbPut === 'function' && nudgeCtx.q.id) {
          await idbPut('questions', nudgeCtx.q);
        }
        closeNudge();
        if (typeof renderCbtQuestion === 'function' && state?.cbtActive) renderCbtQuestion();
        if (typeof renderStagedQueue === 'function') renderStagedQueue();
        if (typeof showToast === 'function') showToast('Updated question crop boundary!', 'success');
      });

      // =====================================================================
      // 7. STAGED REVIEW KEYBOARD SHORTCUTS (K = Answer Key, D = Delete, N = Nudge)
      // =====================================================================
      document.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
        const importView = document.getElementById('view-import');
        if (!importView || importView.classList.contains('hidden')) return;
        const hovered = document.querySelector('#staged-queue-list > div:hover') || document.querySelector('#staged-queue-list > div');
        if (!hovered) return;
        const k = e.key.toLowerCase();
        if (k === 'k') {
          const ansInput = hovered.querySelector('input[placeholder*="Answer"], input[data-staged-ans], select[data-staged-ans]');
          if (ansInput) { e.preventDefault(); ansInput.focus(); ansInput.select?.(); }
        } else if (k === 'd') {
          const delBtn = hovered.querySelector('button[title*="Remove"], button[title*="Delete"], [data-staged-del]');
          if (delBtn) { e.preventDefault(); delBtn.click(); }
        } else if (k === 'n') {
          const qIdx = Number(hovered.dataset.idx ?? 0);
          const stagedArr = (typeof state !== 'undefined' && Array.isArray(state.staged)) ? state.staged : [];
          if (stagedArr[qIdx]) { e.preventDefault(); window.openInteractiveNudgeCrop(stagedArr[qIdx]); }
        }
      });

      // =====================================================================
      // 8. SINGLE-FILE .FORGEPREP TEST PACK EXPORT & IMPORT (Strips geminiApiKey)
      // =====================================================================
      window.exportForgePrepTestPack = function exportForgePrepTestPack(title, questionsList) {
        const qs = (questionsList || []).filter(Boolean);
        if (qs.length === 0) {
          if (typeof showToast === 'function') showToast('No questions to export in this test pack.', 'error');
          return;
        }
        const safePack = {
          format: 'forgeprep-test-pack',
          schemaVersion: 1,
          appVersion: 'v3.3.55',
          exportedAt: new Date().toISOString(),
          title: title || 'ForgePrep Test Pack',
          questions: qs.map((q) => {
            const copy = { ...q };
            delete copy.geminiApiKey;
            return copy;
          })
        };
        const safeJson = JSON.stringify(safePack, (k, v) => (k === 'geminiApiKey' ? undefined : v), 2);
        const blob = new Blob([safeJson], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const slug = String(title || 'forgeprep_test').replace(/[^a-z0-9_-]+/gi, '_').slice(0, 48);
        a.href = url;
        a.download = `${slug}.forgeprep`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        if (typeof showToast === 'function') showToast(`Exported ${qs.length} questions as ${slug}.forgeprep (API key stripped).`, 'success');
      };

      // Shared .forgeprep Test Pack Importer (adds questions + creates a ready Saved Test in Tests tab)
      window.importForgePrepTestPack = async function importForgePrepTestPack(file) {
        if (!file) return;
        try {
          const txt = await file.text();
          const pack = JSON.parse(txt);
          if (pack.format !== 'forgeprep-test-pack' || !Array.isArray(pack.questions) || pack.questions.length === 0) {
            throw new Error('Invalid .forgeprep test pack format.');
          }
          const importedIds = [];
          const existingIds = new Set((state.questions || []).map((q) => q.id));
          for (const rawQ of pack.questions) {
            const q = { ...rawQ };
            delete q.geminiApiKey;
            if (!q.id || existingIds.has(q.id)) {
              q.id = 'fp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
            }
            existingIds.add(q.id);
            state.questions.push(q);
            importedIds.push(q.id);
            if (typeof idbPut === 'function') await idbPut('questions', q);
          }
          // Also create a ready-to-take Saved Test in Tests Hub
          const first = pack.questions[0] || {};
          const subjs = Array.from(new Set(pack.questions.map((q) => q.subject).filter(Boolean)));
          const isMultiSubj = subjs.length > 1;
          const cat = isMultiSubj ? (importedIds.length >= 60 ? 'full' : 'part') : (first.topic ? 'chapter' : 'subject');
          const packTitle = String(pack.title || file.name.replace(/\.forgeprep$/i, '') || 'Imported Test Pack').trim();
          const newTest = {
            id: 'st_imp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            title: packTitle,
            folderId: '',
            category: cat,
            subject: isMultiSubj ? 'All Subjects (PCM)' : (subjs[0] || 'Physics'),
            topic: cat === 'chapter' ? (first.topic || '') : '',
            questionIds: importedIds,
            durationMin: Math.max(15, Math.min(180, Number(pack.durationMin || Math.round(importedIds.length * 2.4)))),
            marking: pack.marking || { pos: 4, neg: 1 },
            sourcePdf: packTitle,
            createdAt: Date.now()
          };
          state.savedTests = state.savedTests || [];
          state.savedTests.unshift(newTest);
          if (typeof persistSavedTests === 'function') persistSavedTests();
          if (typeof updateSidebarCounts === 'function') updateSidebarCounts();
          if (typeof renderTestsHub === 'function') renderTestsHub();
          if (typeof renderBankAllQuestions === 'function') renderBankAllQuestions();
          if (typeof showToast === 'function') {
            showToast(`Imported "${packTitle}" (${importedIds.length} Qs) into Tests & Practice Bank!`, 'success');
          }
        } catch (err) {
          if (typeof showToast === 'function') showToast('Failed to import .forgeprep pack: ' + (err?.message || err), 'error');
        }
      };

      // Wire Tests Hub Import .forgeprep button
      const testsImpBtn = document.getElementById('tests-import-pack-btn');
      const testsImpInput = document.getElementById('tests-import-pack-input');
      if (testsImpBtn && testsImpInput) {
        testsImpBtn.addEventListener('click', () => testsImpInput.click());
        testsImpInput.addEventListener('change', async (e) => {
          const f = e.target?.files?.[0];
          if (f) await window.importForgePrepTestPack(f);
          testsImpInput.value = '';
        });
      }

      // Intercept .forgeprep files on #import-db-input before default handler
      const importInput = document.getElementById('import-db-input');
      if (importInput) {
        importInput.addEventListener('change', async (e) => {
          const file = e.target?.files?.[0];
          if (!file || !/\.forgeprep$/i.test(file.name)) return;
          e.stopImmediatePropagation();
          await window.importForgePrepTestPack(file);
          importInput.value = '';
        }, true);
      }

      // =====================================================================
      // 9. MISTAKE VAULT ("RE-TEST MISTAKES") & MULTI-TAG DRILL LAUNCHER
      // =====================================================================
      window.launchCbtFromQuestionSet = function launchCbtFromQuestionSet(title, questionList, durationMin) {
        const gradable = (questionList || []).filter((q) => q && q.type !== 'Subjective');
        if (gradable.length === 0) {
          if (typeof showToast === 'function') showToast('No objective/numerical questions available to launch a CBT drill.', 'info');
          return;
        }
        const mins = durationMin || Math.max(5, Math.round(gradable.length * 2));
        state.cbtActive = {
          id: 'drill_' + Date.now(),
          title: title || 'Targeted Weak-Area Drill',
          ntaMode: false,
          pendingResponse: '',
          durationSec: mins * 60,
          remainingSec: mins * 60,
          marking: { pos: 4, neg: 1 },
          questions: gradable,
          currentIndex: 0,
          filterSubject: 'ALL',
          statuses: gradable.map((_, idx) => (idx === 0 ? 'not_answered' : 'not_visited')),
          responses: gradable.map(() => ''),
          timeSpent: gradable.map(() => 0)
        };
        if (typeof beginActiveCbtSession === 'function') beginActiveCbtSession();
        const tEl = document.getElementById('active-cbt-title');
        const mEl = document.getElementById('active-cbt-meta');
        if (tEl) tEl.textContent = state.cbtActive.title;
        if (mEl) mEl.textContent = `${gradable.length} Questions • +4 / -1 Marking`;
        clearInterval(state.cbtTimerId);
        state.cbtTimerId = setInterval(() => {
          if (!state.cbtActive || state.cbtActive.paused) return;
          state.cbtActive.remainingSec--;
          state.cbtActive.timeSpent[state.cbtActive.currentIndex]++;
          if (typeof updateCbtTimerUI === 'function') updateCbtTimerUI();
          if (state.cbtActive.remainingSec <= 0) {
            clearInterval(state.cbtTimerId);
            if (typeof finalizeCbtTest === 'function') finalizeCbtTest();
          }
        }, 1000);
        if (typeof updateCbtTimerUI === 'function') updateCbtTimerUI();
        if (typeof renderCbtSubjectTabs === 'function') renderCbtSubjectTabs();
        if (typeof renderCbtQuestion === 'function') renderCbtQuestion();
        if (typeof renderCbtPalette === 'function') renderCbtPalette();
      };

      function injectBankMistakeVaultAndTagFilters() {
        const bankView = document.getElementById('view-bank');
        if (!bankView || document.getElementById('fp-v32-bank-bar')) return;
        const bar = document.createElement('div');
        bar.id = 'fp-v32-bank-bar';
        bar.className = 'hidden rounded-2xl border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-xs text-xs';
        bar.innerHTML = `
          <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <span class="font-extrabold text-slate-700 w-full sm:w-auto">Smart Drills:</span>
            <input id="fp-filter-subtopic" type="text" placeholder="Filter micro-concept..." class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs flex-1 min-w-[130px] sm:flex-none sm:w-40" />
            <input id="fp-filter-pyq" type="text" placeholder="PYQ year (e.g. 2024)" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs flex-1 min-w-[115px] sm:flex-none sm:w-32" />
            <button type="button" id="fp-launch-tag-drill-btn" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition w-full sm:w-auto whitespace-nowrap">Launch Filtered Drill</button>
          </div>
          <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button type="button" id="fp-retest-mistakes-btn" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold transition flex-1 sm:flex-none whitespace-nowrap">Re-Test Mistakes Vault</button>
            <button type="button" id="fp-export-pack-btn" class="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold transition flex-1 sm:flex-none whitespace-nowrap">Export .forgeprep Pack</button>
          </div>
        `;
        const headerRow = document.getElementById('bank-header-row');
        if (headerRow && headerRow.parentNode === bankView) {
          headerRow.insertAdjacentElement('afterend', bar);
        } else {
          const firstChild = bankView.children[1] || bankView.firstChild;
          bankView.insertBefore(bar, firstChild);
        }

        const drillsToggleBtn = document.getElementById('bank-smart-drills-toggle');
        if (drillsToggleBtn && !drillsToggleBtn.dataset.wired) {
          drillsToggleBtn.dataset.wired = '1';
          drillsToggleBtn.addEventListener('click', () => {
            const isHidden = bar.classList.toggle('hidden');
            drillsToggleBtn.classList.toggle('bg-amber-50', !isHidden);
            drillsToggleBtn.classList.toggle('border-amber-300', !isHidden);
            drillsToggleBtn.classList.toggle('text-amber-800', !isHidden);
          });
        }

        document.getElementById('fp-launch-tag-drill-btn').onclick = () => {
          const subQ = (document.getElementById('fp-filter-subtopic')?.value || '').trim().toLowerCase();
          const pyqQ = (document.getElementById('fp-filter-pyq')?.value || '').trim().toLowerCase();
          const matched = (state.questions || []).filter((q) => {
            if (q.type === 'Subjective') return false;
            const subOk = !subQ || String(q.subtopic || q.chapter || '').toLowerCase().includes(subQ);
            const pyqOk = !pyqQ || String(q.pyqYear || q.chapter || '').toLowerCase().includes(pyqQ);
            return subOk && pyqOk;
          });
          window.launchCbtFromQuestionSet(`Weak-Area Drill (${subQ || pyqQ || 'All'})`, matched.slice(0, 30));
        };

        document.getElementById('fp-retest-mistakes-btn').onclick = () => {
          const wrongIds = new Set();
          (state.tests || []).forEach((t) => {
            (t.items || []).forEach((it) => {
              if (it.status === 'WRONG' && it.questionId) wrongIds.add(it.questionId);
            });
          });
          const mistakes = (state.questions || []).filter((q) => q.type !== 'Subjective' && (wrongIds.has(q.id) || q.lastStatus === 'WRONG'));
          if (mistakes.length === 0) {
            if (typeof showToast === 'function') showToast('No wrong questions recorded in your Mistake Vault yet!', 'info');
            return;
          }
          window.launchCbtFromQuestionSet(`Mistake Vault Re-Test (${mistakes.length} Qs)`, mistakes.slice(0, 45));
        };

        document.getElementById('fp-export-pack-btn').onclick = () => {
          window.exportForgePrepTestPack('ForgePrep_Question_Bank', (state.questions || []).slice(0, 100));
        };
      }
