    // ==================== PDF.js SETUP ====================
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    // ==================== DATABASE LAYER (IndexedDB + Fallback) ====================
    const DB_NAME = 'ExamForgeCBT_DB';
    const DB_VERSION = 4;
    let dbInstance = null;
    let storageMode = 'indexeddb';

    const JEE_CHAPTER_SECTIONS_DEFAULT = {
      Physics: [
        {
          id: 'phy_mechanics',
          name: 'MECHANICS',
          chapters: [
            'Units & Measurements',
            'Vector Algebra',
            'Motion in a Straight Line',
            'Motion in a Plane',
            'Circular Motion',
            'Laws of Motion',
            'Work Power & Energy',
            'Center of Mass and Collision',
            'Rotational Motion',
            'Mechanical Properties of Solids',
            'Mechanical Properties of Fluids',
            'Thermal Properties of Matter',
            'Thermodynamics',
            'Kinetic Theory of Gases',
            'Simple Harmonic Motion',
            'Waves',
            'Gravitation'
          ]
        },
        {
          id: 'phy_electricity',
          name: 'ELECTRICITY',
          chapters: [
            'Electrostatics',
            'Current Electricity',
            'Capacitor',
            'Magnetic Effect of Current',
            'Magnetic Properties of Matter',
            'Electromagnetic Induction',
            'Alternating Current',
            'Electromagnetic Waves'
          ]
        },
        {
          id: 'phy_optics',
          name: 'OPTICS',
          chapters: [
            'Wave Optics',
            'Geometrical Optics'
          ]
        },
        {
          id: 'phy_modern',
          name: 'MODERN PHYSICS',
          chapters: [
            'Atoms and Nuclei',
            'Dual Nature of Radiation',
            'Semiconductor',
            'Communication Systems'
          ]
        }
      ],
      Chemistry: [
        {
          id: 'chem_physical',
          name: 'PHYSICAL CHEMISTRY',
          chapters: [
            'Some Basic Concepts of Chemistry',
            'Structure of Atom',
            'Redox Reactions',
            'Gaseous State',
            'Chemical Equilibrium',
            'Ionic Equilibrium',
            'Solutions',
            'Thermodynamics',
            'Electrochemistry',
            'Chemical Kinetics and Nuclear Chemistry',
            'Solid State',
            'Surface Chemistry'
          ]
        },
        {
          id: 'chem_inorganic',
          name: 'INORGANIC CHEMISTRY',
          chapters: [
            'Periodic Table & Periodicity',
            'Chemical Bonding & Molecular Structure',
            'Isolation of Elements',
            'Hydrogen',
            's-Block Elements',
            'p-Block Elements',
            'd and f Block Elements',
            'Coordination Compounds',
            'Salt Analysis',
            'Environmental Chemistry'
          ]
        },
        {
          id: 'chem_organic',
          name: 'ORGANIC CHEMISTRY',
          chapters: [
            'Basics of Organic Chemistry',
            'Hydrocarbons',
            'Haloalkanes and Haloarenes',
            'Alcohols, Phenols and Ethers',
            'Aldehydes, Ketones and Carboxylic Acids',
            'Compounds Containing Nitrogen',
            'Polymers',
            'Biomolecules',
            'Chemistry in Everyday Life',
            'Practical Organic Chemistry'
          ]
        }
      ],
      Mathematics: [
        {
          id: 'math_algebra',
          name: 'ALGEBRA',
          chapters: [
            'Sets and Relations',
            'Logarithm',
            'Quadratic Equation and Inequalities',
            'Sequences and Series',
            'Mathematical Induction',
            'Binomial Theorem',
            'Matrices and Determinants',
            'Permutations and Combinations',
            'Probability',
            'Vector Algebra',
            '3D Geometry',
            'Complex Numbers',
            'Statistics',
            'Mathematical Reasoning'
          ]
        },
        {
          id: 'math_trigonometry',
          name: 'TRIGONOMETRY',
          chapters: [
            'Trigonometric Ratio and Identities',
            'Trigonometric Equations',
            'Inverse Trigonometric Functions',
            'Properties of Triangle',
            'Height and Distance'
          ]
        },
        {
          id: 'math_coordinate',
          name: 'COORDINATE GEOMETRY',
          chapters: [
            'Straight Lines and Pair of Straight Lines',
            'Circle',
            'Parabola',
            'Ellipse',
            'Hyperbola'
          ]
        },
        {
          id: 'math_calculus',
          name: 'CALCULUS',
          chapters: [
            'Functions',
            'Limits, Continuity and Differentiability',
            'Differentiation',
            'Application of Derivatives',
            'Indefinite Integrals',
            'Definite Integration',
            'Area Under The Curves',
            'Differential Equations'
          ]
        }
      ]
    };

    function buildDefaultCategoriesTree() {
      const tree = {};
      for (const [subj, secs] of Object.entries(JEE_CHAPTER_SECTIONS_DEFAULT)) {
        tree[subj] = {};
        for (const sec of secs) {
          for (const ch of sec.chapters) {
            tree[subj][ch] = {};
          }
        }
      }
      tree.Physics['Motion in a Straight Line'] = { 'Module 1': ['Exercise 1', 'Exercise 2'] };
      tree.Physics['Current Electricity'] = { 'Module 2': ['Exercise 1'] };
      tree.Chemistry['Chemical Bonding & Molecular Structure'] = { 'Module 1': ['Exercise 1'] };
      tree.Chemistry['Thermodynamics'] = { 'Module 1': ['Exercise 1'] };
      tree.Mathematics['Definite Integration'] = { 'Module 1': ['Exercise 1'] };
      tree.Mathematics['Quadratic Equation and Inequalities'] = { 'Module 1': ['Exercise 1'] };
      return tree;
    }

    const DEFAULT_CATEGORIES = {
      levels: ['Subject', 'Chapter', 'Module', 'Exercise'],
      tree: buildDefaultCategoriesTree()
    };

    function getChapterSectionOverrides() {
      try {
        const raw = JSON.parse(localStorage.getItem('examforge_chapter_sections_v1') || '{}');
        return raw && typeof raw === 'object' ? raw : {};
      } catch { return {}; }
    }

    function saveChapterSectionOverride(secId, newName) {
      const clean = String(newName || '').trim();
      if (!secId || !clean) return;
      const map = getChapterSectionOverrides();
      map[secId] = clean;
      try { localStorage.setItem('examforge_chapter_sections_v1', JSON.stringify(map)); } catch {}
    }

    function loadSubjectSectionsStore() {
      try {
        const raw = JSON.parse(localStorage.getItem('examforge_subject_sections_v2') || 'null');
        if (raw && typeof raw === 'object') {
          if (!raw.subjects || typeof raw.subjects !== 'object') raw.subjects = {};
          if (!Array.isArray(raw.subjectOrder)) raw.subjectOrder = [];
          if (!raw.deletedChapters || typeof raw.deletedChapters !== 'object') raw.deletedChapters = {};
          if (!raw.deletedSubjects || typeof raw.deletedSubjects !== 'object') raw.deletedSubjects = {};
          return raw;
        }
      } catch {}
      return { subjects: {}, subjectOrder: [], deletedChapters: {}, deletedSubjects: {} };
    }

    function saveSubjectSectionsStore(store) {
      try { localStorage.setItem('examforge_subject_sections_v2', JSON.stringify(store)); } catch {}
    }

    function ensureSubjectInStore(store, subj) {
      if (!subj) return [];
      if (!Array.isArray(store.subjects[subj])) {
        const overrides = getChapterSectionOverrides();
        const defs = JEE_CHAPTER_SECTIONS_DEFAULT[subj] || [];
        if (defs.length > 0) {
          store.subjects[subj] = defs.map((sec) => ({
            id: sec.id,
            name: overrides[sec.id] || sec.name,
            chapters: sec.chapters.filter((ch) => !store.deletedChapters[`${subj}::${ch}`])
          }));
        } else {
          const slug = String(subj).toLowerCase().replace(/[^a-z0-9]+/g, '_');
          store.subjects[subj] = [{ id: `sec_${slug}_general`, name: 'GENERAL', chapters: [] }];
        }
        saveSubjectSectionsStore(store);
      }
      return store.subjects[subj];
    }

    function getOrderedSubjects(extraSubjects = []) {
      const store = loadSubjectSectionsStore();
      const base = [
        ...store.subjectOrder,
        ...Object.keys(JEE_CHAPTER_SECTIONS_DEFAULT).filter((s) => !store.deletedSubjects[s]),
        ...Object.keys(store.subjects || {}).filter((s) => !store.deletedSubjects[s]),
        ...Object.keys(state.categories?.tree || {}).filter((s) => !store.deletedSubjects[s]),
        ...extraSubjects
      ];
      const seen = new Set();
      const out = [];
      for (const s of base) {
        const clean = String(s || '').trim();
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
      }
      return out;
    }

    function addSubjectToStore(subjName) {
      const clean = String(subjName || '').trim();
      if (!clean) return false;
      const store = loadSubjectSectionsStore();
      delete store.deletedSubjects[clean];
      if (!store.subjectOrder.includes(clean)) store.subjectOrder.push(clean);
      ensureSubjectInStore(store, clean);
      saveSubjectSectionsStore(store);
      if (!state.categories || typeof state.categories !== 'object') state.categories = structuredClone(DEFAULT_CATEGORIES);
      if (!state.categories.tree || typeof state.categories.tree !== 'object') state.categories.tree = {};
      if (!state.categories.tree[clean]) state.categories.tree[clean] = {};
      return true;
    }

    function getSubjectChapterSections(subj, extraChapters = []) {
      const store = loadSubjectSectionsStore();
      const overrides = getChapterSectionOverrides();
      const sections = ensureSubjectInStore(store, subj);
      const known = new Set();
      const groups = sections.map((sec) => {
        const chaps = (sec.chapters || []).filter((c) => c && !store.deletedChapters[`${subj}::${c}`] && !known.has(c));
        chaps.forEach((c) => known.add(c));
        return { id: sec.id, name: sec.name, chapters: chaps };
      });
      const extra = (extraChapters || []).filter((c) => c && !known.has(c) && !store.deletedChapters[`${subj}::${c}`]);
      if (extra.length > 0) {
        const otherId = `other_${String(subj || 'general').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
        const existingOther = groups.find((g) => g.id === otherId);
        if (existingOther) {
          existingOther.chapters.push(...extra);
        } else {
          groups.push({
            id: otherId,
            name: overrides[otherId] || (sections.length ? 'OTHER CHAPTERS' : 'ALL CHAPTERS'),
            chapters: extra,
            isVirtualOther: true
          });
        }
      }
      return groups;
    }

    function addCategoryToSubject(subj, catName) {
      const clean = String(catName || '').trim();
      if (!subj || !clean) return null;
      const store = loadSubjectSectionsStore();
      const secs = ensureSubjectInStore(store, subj);
      const id = `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      secs.push({ id, name: clean, chapters: [] });
      saveSubjectSectionsStore(store);
      return id;
    }

    function renameCategoryInSubject(subj, secId, newName) {
      const clean = String(newName || '').trim();
      if (!subj || !secId || !clean) return;
      const store = loadSubjectSectionsStore();
      const secs = ensureSubjectInStore(store, subj);
      const target = secs.find((s) => s.id === secId);
      if (target) {
        target.name = clean;
        saveSubjectSectionsStore(store);
      }
      saveChapterSectionOverride(secId, clean);
    }

    function deleteCategoryFromSubject(subj, secId) {
      const store = loadSubjectSectionsStore();
      const secs = ensureSubjectInStore(store, subj);
      const idx = secs.findIndex((s) => s.id === secId);
      if (idx < 0) return false;
      const removed = secs.splice(idx, 1)[0];
      if (removed.chapters && removed.chapters.length > 0) {
        if (secs.length === 0) {
          secs.push({ id: `sec_${Date.now()}_gen`, name: 'GENERAL', chapters: [...removed.chapters] });
        } else {
          const dest = secs[Math.max(0, idx - 1)];
          for (const ch of removed.chapters) {
            if (!dest.chapters.includes(ch)) dest.chapters.push(ch);
          }
        }
      }
      saveSubjectSectionsStore(store);
      return true;
    }

    function moveCategoryInSubject(subj, secId, delta) {
      const store = loadSubjectSectionsStore();
      const secs = ensureSubjectInStore(store, subj);
      const idx = secs.findIndex((s) => s.id === secId);
      if (idx < 0) return false;
      const next = idx + delta;
      if (next < 0 || next >= secs.length) return false;
      const [item] = secs.splice(idx, 1);
      secs.splice(next, 0, item);
      saveSubjectSectionsStore(store);
      return true;
    }

    function reorderCategoryInSubject(subj, srcSecId, dstSecId, insertAfter = false) {
      if (!subj || !srcSecId || !dstSecId || srcSecId === dstSecId) return false;
      const store = loadSubjectSectionsStore();
      const secs = ensureSubjectInStore(store, subj);
      const srcIdx = secs.findIndex((s) => s.id === srcSecId);
      if (srcIdx < 0) return false;
      const [item] = secs.splice(srcIdx, 1);
      const dstIdx = secs.findIndex((s) => s.id === dstSecId);
      if (dstIdx < 0) { secs.push(item); }
      else { secs.splice(insertAfter ? dstIdx + 1 : dstIdx, 0, item); }
      saveSubjectSectionsStore(store);
      return true;
    }

    function addChapterToStore(subj, chap, sectionId = '') {
      const cleanSubj = String(subj || '').trim();
      const cleanChap = String(chap || '').trim();
      if (!cleanSubj || !cleanChap) return;
      const store = loadSubjectSectionsStore();
      delete store.deletedChapters[`${cleanSubj}::${cleanChap}`];
      const secs = ensureSubjectInStore(store, cleanSubj);
      // Remove duplicates if already in another section
      for (const s of secs) {
        if (s.chapters.includes(cleanChap)) {
          if (!sectionId || s.id === sectionId) { saveSubjectSectionsStore(store); return; }
          s.chapters = s.chapters.filter((c) => c !== cleanChap);
        }
      }
      let target = sectionId ? secs.find((s) => s.id === sectionId) : null;
      if (!target) {
        if (secs.length === 0) {
          target = { id: `sec_${Date.now()}_gen`, name: 'GENERAL', chapters: [] };
          secs.push(target);
        } else {
          target = secs[secs.length - 1];
        }
      }
      target.chapters.push(cleanChap);
      saveSubjectSectionsStore(store);
    }

    function removeChapterFromStore(subj, chap) {
      const cleanSubj = String(subj || '').trim();
      const cleanChap = String(chap || '').trim();
      if (!cleanSubj || !cleanChap) return;
      const store = loadSubjectSectionsStore();
      store.deletedChapters[`${cleanSubj}::${cleanChap}`] = true;
      const secs = ensureSubjectInStore(store, cleanSubj);
      for (const s of secs) {
        s.chapters = (s.chapters || []).filter((c) => c !== cleanChap);
      }
      saveSubjectSectionsStore(store);
      if (state.categories?.tree?.[cleanSubj] && cleanChap in state.categories.tree[cleanSubj]) {
        delete state.categories.tree[cleanSubj][cleanChap];
      }
    }

    function renameChapterInStore(origSubj, origChap, newSubj, newChap) {
      if (!origSubj || !origChap || !newSubj || !newChap) return;
      const store = loadSubjectSectionsStore();
      if (origSubj === newSubj) {
        const secs = ensureSubjectInStore(store, origSubj);
        let replaced = false;
        for (const s of secs) {
          const idx = s.chapters.indexOf(origChap);
          if (idx >= 0) {
            s.chapters[idx] = newChap;
            replaced = true;
          }
        }
        if (origChap !== newChap) store.deletedChapters[`${origSubj}::${origChap}`] = true;
        delete store.deletedChapters[`${newSubj}::${newChap}`];
        if (!replaced) addChapterToStore(newSubj, newChap);
        else saveSubjectSectionsStore(store);
      } else {
        removeChapterFromStore(origSubj, origChap);
        addChapterToStore(newSubj, newChap);
      }
      if (state.categories?.tree?.[origSubj] && origChap in state.categories.tree[origSubj]) {
        const prevNode = state.categories.tree[origSubj][origChap];
        delete state.categories.tree[origSubj][origChap];
        if (!state.categories.tree[newSubj]) state.categories.tree[newSubj] = {};
        state.categories.tree[newSubj][newChap] = prevNode || {};
      }
    }


    // ---- Bulk Chapter Multi-Select & Actions (Mock Tests + Practice Bank) ----
    function getBulkChapState(context, subj) {
      const isTests = context === 'tests';
      const subjKey = isTests ? 'testsSelectedSubj' : 'bankSelectedSubj';
      const modeKey = isTests ? 'testsChapSelectMode' : 'bankChapSelectMode';
      const setKey = isTests ? 'testsSelectedChapters' : 'bankSelectedChapters';
      if (state[subjKey] !== subj) {
        state[subjKey] = subj;
        state[modeKey] = false;
        state[setKey] = new Set();
      }
      if (!(state[setKey] instanceof Set)) state[setKey] = new Set();
      return {
        get active() { return Boolean(state[modeKey]); },
        set active(v) { state[modeKey] = Boolean(v); if (!v) state[setKey].clear(); },
        selected: state[setKey]
      };
    }

    function renderBulkChapterBarHtml(context, subj, visibleChaps, emptyChaps) {
      const st = getBulkChapState(context, subj);
      if (!st.active) return '';
      const selCount = st.selected.size;
      const pfx = context === 'tests' ? 'tests' : 'bank';
      const allSelected = visibleChaps.length > 0 && visibleChaps.every((c) => st.selected.has(c));
      return `
        <div id="${pfx}-bulk-chap-bar" class="bg-blue-50/90 border border-blue-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-extrabold text-blue-800 px-2 py-0.5 rounded-lg bg-white border border-blue-200">${selCount} selected</span>
            <button type="button" id="${pfx}-bc-select-all" class="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-100 text-slate-700 border border-slate-200 text-[11px] font-semibold transition">${allSelected ? 'Deselect All' : `Select All (${visibleChaps.length})`}</button>
            ${emptyChaps.length > 0 ? `<button type="button" id="${pfx}-bc-select-empty" class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold transition" title="Select all chapters with 0 items">Select Empty (${emptyChaps.length})</button>` : ''}
            ${selCount > 0 ? `<button type="button" id="${pfx}-bc-clear" class="px-2 py-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white text-[11px] font-semibold transition">Clear</button>` : ''}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="${pfx}-bc-merge" ${selCount < 2 ? 'disabled' : ''} class="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition flex items-center gap-1" title="Combine 2+ selected chapters into one">
              <i data-lucide="git-merge" class="w-3.5 h-3.5"></i> Merge
            </button>
            <button type="button" id="${pfx}-bc-move" ${selCount < 1 ? 'disabled' : ''} class="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition flex items-center gap-1" title="Move selected chapters to another subject or category">
              <i data-lucide="folder-input" class="w-3.5 h-3.5"></i> Move
            </button>
            <button type="button" id="${pfx}-bc-delete" ${selCount < 1 ? 'disabled' : ''} class="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition flex items-center gap-1" title="Delete selected chapters">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Delete
            </button>
            <button type="button" id="${pfx}-bc-done" class="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold transition">Done</button>
          </div>
        </div>`;
    }

    function bindBulkChapterBarEvents(context, subj, visibleChaps, emptyChaps, rerenderFn) {
      const pfx = context === 'tests' ? 'tests' : 'bank';
      const st = getBulkChapState(context, subj);
      document.getElementById(`${pfx}-chap-select-toggle`)?.addEventListener('click', () => {
        st.active = !st.active;
        rerenderFn();
      });
      if (!st.active) return;

      document.getElementById(`${pfx}-bc-select-all`)?.addEventListener('click', () => {
        const allSelected = visibleChaps.length > 0 && visibleChaps.every((c) => st.selected.has(c));
        if (allSelected) visibleChaps.forEach((c) => st.selected.delete(c));
        else visibleChaps.forEach((c) => st.selected.add(c));
        rerenderFn();
      });
      document.getElementById(`${pfx}-bc-select-empty`)?.addEventListener('click', () => {
        emptyChaps.forEach((c) => st.selected.add(c));
        rerenderFn();
      });
      document.getElementById(`${pfx}-bc-clear`)?.addEventListener('click', () => {
        st.selected.clear();
        rerenderFn();
      });
      document.getElementById(`${pfx}-bc-done`)?.addEventListener('click', () => {
        st.active = false;
        rerenderFn();
      });
      document.getElementById(`${pfx}-bc-merge`)?.addEventListener('click', () => {
        const list = Array.from(st.selected);
        if (list.length < 2) return;
        openBulkChapterModal('merge', context, subj, list, rerenderFn);
      });
      document.getElementById(`${pfx}-bc-move`)?.addEventListener('click', () => {
        const list = Array.from(st.selected);
        if (list.length < 1) return;
        openBulkChapterModal('move', context, subj, list, rerenderFn);
      });
      document.getElementById(`${pfx}-bc-delete`)?.addEventListener('click', () => {
        const list = Array.from(st.selected);
        if (list.length < 1) return;
        openBulkChapterModal('delete', context, subj, list, rerenderFn);
      });
    }

    function openBulkChapterModal(mode, context, subj, selectedList, rerenderFn) {
      const modal = document.getElementById('bulk-chapter-modal');
      if (!modal || !selectedList.length) return;
      const titleEl = document.getElementById('bcm-title');
      const subEl = document.getElementById('bcm-subtitle');
      const iconWrap = document.getElementById('bcm-icon-wrap');
      const previewEl = document.getElementById('bcm-selected-preview');
      const mergePanel = document.getElementById('bcm-merge-panel');
      const movePanel = document.getElementById('bcm-move-panel');
      const delPanel = document.getElementById('bcm-delete-panel');
      const confirmBtn = document.getElementById('bcm-confirm');
      const cancelBtn = document.getElementById('bcm-cancel');
      const closeBtn = document.getElementById('bcm-close');

      const close = () => modal.classList.add('hidden');
      cancelBtn.onclick = close;
      closeBtn.onclick = close;
      modal.onclick = (e) => { if (e.target === modal) close(); };

      previewEl.innerHTML = selectedList.map((ch) =>
        `<span class="inline-flex items-center px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 max-w-full truncate">${escapeHtml(ch)}</span>`
      ).join('');

      mergePanel.classList.add('hidden');
      movePanel.classList.add('hidden');
      delPanel.classList.add('hidden');

      const selSet = new Set(selectedList);
      const matchingQs = state.questions.filter((q) => (q.subject || '') === subj && selSet.has(q.topic || ''));
      const matchingTests = state.savedTests.filter((t) => (t.subject || '') === subj && t.category === 'chapter' && selSet.has(t.topic || ''));
      const subjScope = `subj:${subj}`;
      const matchingFolders = state.testFolders.filter((f) => (f.scope || '') === subjScope && selSet.has(f.chapter || ''));

      const finalizeAll = () => {
        const st = getBulkChapState(context, subj);
        st.selected.clear();
        st.active = false;
        refreshGlobalCountsAndSelects();
        renderTestsHub();
        renderBank();
        renderPracticeHub();
        if (typeof rerenderFn === 'function') rerenderFn();
        close();
      };

      if (mode === 'merge') {
        titleEl.textContent = `Merge ${selectedList.length} Chapters`;
        subEl.textContent = `${subj} • ${matchingTests.length} test(s), ${matchingQs.length} question(s)`;
        iconWrap.className = 'w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0';
        iconWrap.innerHTML = '<i data-lucide="git-merge" class="w-4 h-4"></i>';
        mergePanel.classList.remove('hidden');
        confirmBtn.textContent = `Merge ${selectedList.length} Chapters`;
        confirmBtn.className = 'px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs transition';

        const allChaps = Array.from(new Set([
          ...selectedList,
          ...getSubjectChapterSections(subj, Object.keys(state.categories?.tree?.[subj] || {})).flatMap((s) => s.chapters)
        ]));
        const selEl = document.getElementById('bcm-merge-select');
        const customEl = document.getElementById('bcm-merge-custom');
        selEl.innerHTML = allChaps.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}${selSet.has(c) ? ' (selected)' : ''}</option>`).join('');
        customEl.value = '';

        confirmBtn.onclick = async () => {
          const targetChap = (customEl.value || '').trim() || (selEl.value || '').trim();
          if (!targetChap) { showToast('Choose or type a target chapter name.', 'error'); return; }
          const sourcesToRemove = selectedList.filter((c) => c !== targetChap);
          for (const q of matchingQs) {
            if (q.topic !== targetChap) {
              q.topic = targetChap;
              await idbPut('questions', q);
            }
          }
          let testsChanged = false;
          for (const t of matchingTests) {
            if (t.topic !== targetChap) { t.topic = targetChap; testsChanged = true; }
          }
          if (testsChanged) persistSavedTests();
          let foldersChanged = false;
          for (const f of matchingFolders) {
            if (f.chapter !== targetChap) { f.chapter = targetChap; foldersChanged = true; }
          }
          if (foldersChanged) persistTestFolders();
          state.hierFolders = state.hierFolders.filter((hf) => !((hf.subject || '') === subj && sourcesToRemove.includes(hf.topic || '')));
          persistHierFolders();
          for (const srcCh of sourcesToRemove) {
            removeChapterFromStore(subj, srcCh);
          }
          addChapterToStore(subj, targetChap);
          registerCategoryPath(subj, targetChap, '', '');
          await saveCategoriesToDB();
          showToast(`Merged ${selectedList.length} chapters into "${targetChap}"!`, 'success');
          finalizeAll();
        };
      } else if (mode === 'move') {
        titleEl.textContent = `Move ${selectedList.length} Chapter${selectedList.length > 1 ? 's' : ''}`;
        subEl.textContent = `From ${subj} • ${matchingTests.length} test(s), ${matchingQs.length} question(s)`;
        iconWrap.className = 'w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0';
        iconWrap.innerHTML = '<i data-lucide="folder-input" class="w-4 h-4"></i>';
        movePanel.classList.remove('hidden');
        confirmBtn.textContent = `Move ${selectedList.length} Chapter${selectedList.length > 1 ? 's' : ''}`;
        confirmBtn.className = 'px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs transition';

        const subjSel = document.getElementById('bcm-move-subj');
        const secSel = document.getElementById('bcm-move-sec');
        const allSubjs = Array.from(new Set(['Physics', 'Chemistry', 'Mathematics', ...Object.keys(state.categories?.tree || {})])).filter(Boolean);
        subjSel.innerHTML = allSubjs.map((s) => `<option value="${escapeHtml(s)}" ${s === subj ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('');

        const populateSections = (targetSubj) => {
          const secs = getSubjectChapterSections(targetSubj, []);
          const opts = secs.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
          secSel.innerHTML = opts || `<option value="">Default Category</option>`;
        };
        populateSections(subjSel.value || subj);
        subjSel.onchange = () => populateSections(subjSel.value);

        confirmBtn.onclick = async () => {
          const targetSubj = (subjSel.value || subj).trim();
          const targetSecId = (secSel.value || '').trim();
          const targetScope = `subj:${targetSubj}`;
          if (targetSubj !== subj) {
            for (const q of matchingQs) {
              q.subject = targetSubj;
              await idbPut('questions', q);
            }
            if (matchingTests.length > 0) {
              for (const t of matchingTests) t.subject = targetSubj;
              persistSavedTests();
            }
            if (matchingFolders.length > 0) {
              for (const f of matchingFolders) f.scope = targetScope;
              persistTestFolders();
            }
            state.hierFolders.forEach((hf) => {
              if ((hf.subject || '') === subj && selSet.has(hf.topic || '')) hf.subject = targetSubj;
            });
            persistHierFolders();
          }
          for (const ch of selectedList) {
            if (targetSubj !== subj) {
              const prevNode = state.categories?.tree?.[subj]?.[ch];
              removeChapterFromStore(subj, ch);
              addChapterToStore(targetSubj, ch, targetSecId);
              if (!state.categories.tree[targetSubj]) state.categories.tree[targetSubj] = {};
              state.categories.tree[targetSubj][ch] = prevNode || state.categories.tree[targetSubj][ch] || {};
            } else {
              addChapterToStore(targetSubj, ch, targetSecId);
            }
          }
          await saveCategoriesToDB();
          const secLabel = secSel.options[secSel.selectedIndex]?.textContent || 'category';
          showToast(`Moved ${selectedList.length} chapter${selectedList.length > 1 ? 's' : ''} to ${targetSubj} › ${secLabel}!`, 'success');
          finalizeAll();
        };
      } else if (mode === 'delete') {
        titleEl.textContent = `Delete ${selectedList.length} Chapter${selectedList.length > 1 ? 's' : ''}?`;
        subEl.textContent = `${subj}`;
        iconWrap.className = 'w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0';
        iconWrap.innerHTML = '<i data-lucide="trash-2" class="w-4 h-4"></i>';
        delPanel.classList.remove('hidden');
        confirmBtn.textContent = `Delete ${selectedList.length} Chapter${selectedList.length > 1 ? 's' : ''}`;
        confirmBtn.className = 'px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-2xs transition';

        const hasItems = matchingTests.length > 0 || matchingQs.length > 0;
        const summaryEl = document.getElementById('bcm-delete-summary');
        const optsEl = document.getElementById('bcm-delete-options');
        if (!hasItems) {
          summaryEl.textContent = `All ${selectedList.length} selected chapter(s) are empty (0 tests, 0 questions). They will be cleanly removed from ${subj}.`;
          optsEl.classList.add('hidden');
        } else {
          summaryEl.textContent = `These ${selectedList.length} chapter(s) contain ${matchingTests.length} mock test(s) and ${matchingQs.length} question(s). Choose what to do with their contents:`;
          optsEl.classList.remove('hidden');
          const keepRadio = modal.querySelector('input[name="bcm-del-mode"][value="keep"]');
          if (keepRadio) keepRadio.checked = true;
        }

        confirmBtn.onclick = async () => {
          const delMode = hasItems
            ? (modal.querySelector('input[name="bcm-del-mode"]:checked')?.value || 'keep')
            : 'keep';
          if (delMode === 'purge') {
            const purgeTestIds = new Set(matchingTests.map((t) => t.id));
            const purgeQIds = new Set(matchingQs.map((q) => q.id));
            // Also include questions belonging to purged savedTests
            for (const t of matchingTests) {
              for (const qid of (t.questionIds || [])) purgeQIds.add(qid);
            }
            for (const qid of purgeQIds) {
              await idbDelete('questions', qid);
            }
            state.questions = state.questions.filter((q) => !purgeQIds.has(q.id));
            if (purgeTestIds.size > 0) {
              state.savedTests = state.savedTests.filter((t) => !purgeTestIds.has(t.id));
              await persistSavedTests();
            }
            if (matchingFolders.length > 0) {
              const fldIds = new Set(matchingFolders.map((f) => f.id));
              state.testFolders = state.testFolders.filter((f) => !fldIds.has(f.id));
              persistTestFolders();
            }
            if (purgeQIds.size > 0 && typeof flushQuestionsLightIndexNow === 'function') {
              await flushQuestionsLightIndexNow();
            }
            if (purgeQIds.size > 0 && typeof pruneOrphanedPdfs === 'function') {
              await pruneOrphanedPdfs();
            }
          } else {
            // Safe mode: keep questions & tests, shift up to subject level
            for (const q of matchingQs) {
              q.topic = '';
              q.module = '';
              q.exercise = '';
              await idbPut('questions', q);
            }
            if (matchingTests.length > 0) {
              for (const t of matchingTests) {
                t.topic = '';
                t.category = 'subject';
                t.folderId = '';
              }
              persistSavedTests();
            }
            if (matchingFolders.length > 0) {
              const fldIds = new Set(matchingFolders.map((f) => f.id));
              state.testFolders = state.testFolders.filter((f) => !fldIds.has(f.id));
              persistTestFolders();
            }
          }
          state.hierFolders = state.hierFolders.filter((hf) => !((hf.subject || '') === subj && selSet.has(hf.topic || '')));
          persistHierFolders();
          for (const ch of selectedList) {
            removeChapterFromStore(subj, ch);
          }
          await saveCategoriesToDB();
          showToast(
            delMode === 'purge'
              ? `Deleted ${selectedList.length} chapter(s) and their contents.`
              : `Deleted ${selectedList.length} chapter(s)${hasItems ? ' (kept tests & questions at subject level)' : ''}.`,
            'success'
          );
          finalizeAll();
        };
      }

      modal.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    function reorderChapterInSubject(subj, srcChap, targetSecId, targetChap = null, insertAfter = false) {
      if (!subj || !srcChap || !targetSecId) return false;
      const store = loadSubjectSectionsStore();
      const secs = ensureSubjectInStore(store, subj);
      // Materialize virtual "OTHER CHAPTERS" if targeted
      let dstSec = secs.find((s) => s.id === targetSecId);
      if (!dstSec) {
        const overrides = getChapterSectionOverrides();
        dstSec = { id: targetSecId, name: overrides[targetSecId] || 'OTHER CHAPTERS', chapters: [] };
        secs.push(dstSec);
      }
      // Remove srcChap from all sections
      for (const s of secs) {
        s.chapters = (s.chapters || []).filter((c) => c !== srcChap);
      }
      delete store.deletedChapters[`${subj}::${srcChap}`];
      if (targetChap && dstSec.chapters.includes(targetChap)) {
        const idx = dstSec.chapters.indexOf(targetChap);
        dstSec.chapters.splice(insertAfter ? idx + 1 : idx, 0, srcChap);
      } else {
        dstSec.chapters.push(srcChap);
      }
      saveSubjectSectionsStore(store);
      return true;
    }

    const LEGACY_PLACEHOLDER_CHAPTER_MAP = {
      'Physics::Kinematics': 'Motion in a Straight Line',
      'Chemistry::Organic Chemistry': 'Basics of Organic Chemistry',
      'Chemistry::Chemical Bonding': 'Chemical Bonding & Molecular Structure',
      'Mathematics::Calculus': 'Definite Integration',
      'Mathematics::Quadratic Equations': 'Quadratic Equation and Inequalities'
    };

    function mergeDefaultJeeChaptersIntoCategories() {
      if (!state.categories || typeof state.categories !== 'object') {
        state.categories = structuredClone(DEFAULT_CATEGORIES);
      }
      if (!state.categories.tree || typeof state.categories.tree !== 'object') {
        state.categories.tree = buildDefaultCategoriesTree();
      }
      const store = loadSubjectSectionsStore();
      for (const [subj, secs] of Object.entries(JEE_CHAPTER_SECTIONS_DEFAULT)) {
        if (store.deletedSubjects[subj]) continue;
        if (!state.categories.tree[subj] || typeof state.categories.tree[subj] !== 'object') {
          state.categories.tree[subj] = {};
        }
        for (const sec of secs) {
          for (const ch of sec.chapters) {
            if (store.deletedChapters[`${subj}::${ch}`]) {
              if (ch in state.categories.tree[subj]) delete state.categories.tree[subj][ch];
              continue;
            }
            if (!state.categories.tree[subj][ch]) state.categories.tree[subj][ch] = {};
          }
        }
      }
      // Migrate sample questions & remove legacy placeholder chapters if no user questions use them
      for (const q of state.questions) {
        if (String(q.id || '').startsWith('sample_q')) {
          const mapped = LEGACY_PLACEHOLDER_CHAPTER_MAP[`${q.subject}::${q.topic}`];
          if (mapped && q.topic !== mapped) {
            q.topic = mapped;
            idbPut('questions', q).catch(() => {});
          }
        }
      }
      for (const key of Object.keys(LEGACY_PLACEHOLDER_CHAPTER_MAP)) {
        const [subj, oldChap] = key.split('::');
        const hasQuestions = state.questions.some((q) => (q.subject || '') === subj && (q.topic || '') === oldChap);
        if (!hasQuestions && state.categories.tree[subj] && oldChap in state.categories.tree[subj]) {
          delete state.categories.tree[subj][oldChap];
        }
        if (!hasQuestions && Array.isArray(state.hierFolders)) {
          const beforeLen = state.hierFolders.length;
          state.hierFolders = state.hierFolders.filter((f) => !((f.subject || '') === subj && (f.topic || '') === oldChap));
          if (state.hierFolders.length !== beforeLen) persistHierFolders();
        }
      }
    }

    const SAMPLE_QUESTIONS = [
      {
        id: 'sample_q1', subject: 'Physics', topic: 'Motion in a Straight Line', module: 'Module 1', exercise: 'Exercise 1',
        difficulty: 'Easy', type: 'MCQ',
        text: 'A particle is projected vertically upwards with an initial velocity of 20 m/s. Taking g = 10 m/s², what is the maximum height reached by the particle?',
        imageDataUrl: '', options: ['10 m', '20 m', '40 m', '80 m'], correctAnswer: 'B',
        solution: 'Using v² = u² - 2gH with v = 0 at maximum height: H = u² / (2g) = (20²) / (2 × 10) = 400 / 20 = 20 m.',
        solutionImageDataUrl: '', sourcePdf: 'Sample Question Bank', pageNum: 1, bookmarked: false,
        stats: { attempts: 0, correct: 0 }, createdAt: Date.now() - 60000
      },
      {
        id: 'sample_q2', subject: 'Physics', topic: 'Current Electricity', module: 'Module 2', exercise: 'Exercise 1',
        difficulty: 'Medium', type: 'Numerical',
        text: 'Three resistors of 6 Ω each are connected in parallel across a 12 V ideal battery. Calculate the total current (in Amperes) drawn from the battery.',
        imageDataUrl: '', options: ['', '', '', ''], correctAnswer: '6',
        solution: 'Equivalent resistance R_eq = 6 / 3 = 2 Ω. By Ohm’s law, I = V / R_eq = 12 / 2 = 6 A.',
        solutionImageDataUrl: '', sourcePdf: 'Sample Question Bank', pageNum: 1, bookmarked: true,
        stats: { attempts: 0, correct: 0 }, createdAt: Date.now() - 50000
      },
      {
        id: 'sample_q3', subject: 'Chemistry', topic: 'Chemical Bonding & Molecular Structure', module: 'Module 1', exercise: 'Exercise 1',
        difficulty: 'Easy', type: 'MCQ',
        text: 'Which of the following molecules has a trigonal planar molecular geometry according to VSEPR theory?',
        imageDataUrl: '', options: ['NH₃', 'BF₃', 'H₂O', 'CH₄'], correctAnswer: 'B',
        solution: 'BF₃ has 3 bonding pairs and 0 lone pairs around Boron (sp² hybridized), giving a trigonal planar shape with 120° bond angles.',
        solutionImageDataUrl: '', sourcePdf: 'Sample Question Bank', pageNum: 2, bookmarked: false,
        stats: { attempts: 0, correct: 0 }, createdAt: Date.now() - 40000
      },
      {
        id: 'sample_q4', subject: 'Chemistry', topic: 'Thermodynamics', module: 'Module 1', exercise: 'Exercise 1',
        difficulty: 'Medium', type: 'MCQ',
        text: 'For a spontaneous process at constant temperature and pressure, the Gibbs free energy change (ΔG) must be:',
        imageDataUrl: '', options: ['ΔG > 0', 'ΔG = 0', 'ΔG < 0', 'ΔG = ΔH'], correctAnswer: 'C',
        solution: 'At constant T and P, spontaneity requires ΔG < 0 (exergonic process). ΔG = 0 corresponds to equilibrium.',
        solutionImageDataUrl: '', sourcePdf: 'Sample Question Bank', pageNum: 2, bookmarked: false,
        stats: { attempts: 0, correct: 0 }, createdAt: Date.now() - 30000
      },
      {
        id: 'sample_q5', subject: 'Mathematics', topic: 'Definite Integration', module: 'Module 1', exercise: 'Exercise 1',
        difficulty: 'Medium', type: 'MCQ',
        text: 'What is the value of the definite integral ∫₀^(π/2) sin(x) dx?',
        imageDataUrl: '', options: ['0', '1', '2', 'π/2'], correctAnswer: 'B',
        solution: 'The antiderivative of sin(x) is -cos(x). Evaluating from 0 to π/2 gives [-cos(π/2)] - [-cos(0)] = 0 - (-1) = 1.',
        solutionImageDataUrl: '', sourcePdf: 'Sample Question Bank', pageNum: 3, bookmarked: false,
        stats: { attempts: 0, correct: 0 }, createdAt: Date.now() - 20000
      },
      {
        id: 'sample_q6', subject: 'Mathematics', topic: 'Quadratic Equation and Inequalities', module: 'Module 1', exercise: 'Exercise 1',
        difficulty: 'Hard', type: 'Numerical',
        text: 'If α and β are the roots of x² - 5x + 6 = 0, find the value of α² + β².',
        imageDataUrl: '', options: ['', '', '', ''], correctAnswer: '13',
        solution: 'Sum of roots α + β = 5, product αβ = 6. Therefore α² + β² = (α + β)² - 2αβ = 25 - 12 = 13.',
        solutionImageDataUrl: '', sourcePdf: 'Sample Question Bank', pageNum: 3, bookmarked: false,
        stats: { attempts: 0, correct: 0 }, createdAt: Date.now() - 10000
      }
    ];


    // ==================== BACKGROUND PROCESSING KEEP-ALIVE ENGINE ====================
    // Prevents Chrome/Edge/Safari from freezing pdf.js page.render() (rAF) or throttling
    // setTimeout(..., 0) to 1000ms+ when the browser window is minimized or in a background tab.
    const _bgOriginalTitle = document.title || 'ForgePrep — PDF2CBT Studio';
    const _bgNativeRAF = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : (cb) => setTimeout(() => cb(performance.now()), 16);
    const _bgNativeCancelRAF = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : clearTimeout;
    let _bgActiveJobs = 0;
    let _bgWorker = null;
    let _bgLockRelease = null;
    let _bgSilentAudio = null;
    let _bgNextRafId = 1;
    const _bgPendingRafs = new Map(); // id -> { cb, nativeId }

    function _bgFlushPendingRafs() {
      if (!_bgPendingRafs.size) return;
      const now = performance.now();
      const batch = Array.from(_bgPendingRafs.entries());
      _bgPendingRafs.clear();
      for (const [, entry] of batch) {
        if (entry.nativeId != null) {
          try { _bgNativeCancelRAF(entry.nativeId); } catch {}
        }
        try { entry.cb(now); } catch (err) { console.error(err); }
      }
    }

    let _bgWakeLock = null;
    let _bgSilentAudioEl = null;
    const _bgWorkerYieldQueue = [];

    function _bgFlushWorkerYields() {
      while (_bgWorkerYieldQueue.length > 0) {
        const fn = _bgWorkerYieldQueue.shift();
        try { fn(); } catch {}
      }
    }

    function _bgStartWorker() {
      if (_bgWorker) return;
      try {
        const code = 'let t=setInterval(()=>{postMessage(1);},16);onmessage=(e)=>{if(e.data==="stop"){clearInterval(t);close();}else if(e.data==="yield"){postMessage(2);}};';
        const blob = new Blob([code], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        _bgWorker = new Worker(url);
        URL.revokeObjectURL(url);
        _bgWorker.onmessage = (e) => {
          if (_bgActiveJobs > 0 && document.hidden) {
            _bgFlushPendingRafs();
          }
          if (e.data === 2 || _bgWorkerYieldQueue.length > 0) {
            _bgFlushWorkerYields();
          }
        };
      } catch {
        _bgWorker = null;
      }
    }

    function _bgStopWorker() {
      _bgFlushWorkerYields();
      if (!_bgWorker) return;
      try { _bgWorker.postMessage('stop'); } catch {}
      try { _bgWorker.terminate(); } catch {}
      _bgWorker = null;
    }

    function _bgStartSilentAudioKeepAlive() {
      if (!_bgSilentAudio) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            const ctx = _efAudioCtx || new AC();
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = 20;
            gain.gain.value = 0.0004; // Sub-audible 20Hz keep-alive above Chromium's silence cutoff
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            _bgSilentAudio = { osc, gain };
          }
        } catch {
          _bgSilentAudio = null;
        }
      }
      // Also play a tiny looping silent WAV <audio> element so Chrome/Brave never freezes minimized tabs
      if (!_bgSilentAudioEl) {
        try {
          const wav = new Uint8Array(44 + 8000);
          const dv = new DataView(wav.buffer);
          const ws = (off, s) => { for (let k = 0; k < s.length; k++) wav[off + k] = s.charCodeAt(k); };
          ws(0, 'RIFF'); dv.setUint32(4, 36 + 8000, true); ws(8, 'WAVE'); ws(12, 'fmt ');
          dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
          dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
          ws(36, 'data'); dv.setUint32(40, 8000, true);
          wav.fill(128, 44);
          const blobUrl = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
          const a = new Audio(blobUrl);
          a.loop = true;
          a.volume = 0.01;
          a._blobUrl = blobUrl;
          a.play().catch(() => {});
          _bgSilentAudioEl = a;
        } catch {
          _bgSilentAudioEl = null;
        }
      }
    }

    function _bgStopSilentAudioKeepAlive() {
      if (_bgSilentAudio) {
        try { _bgSilentAudio.osc.stop(); } catch {}
        try { _bgSilentAudio.osc.disconnect(); } catch {}
        try { _bgSilentAudio.gain.disconnect(); } catch {}
        _bgSilentAudio = null;
      }
      if (_bgSilentAudioEl) {
        try { _bgSilentAudioEl.pause(); } catch {}
        try { if (_bgSilentAudioEl._blobUrl) URL.revokeObjectURL(_bgSilentAudioEl._blobUrl); } catch {}
        _bgSilentAudioEl = null;
      }
    }

    function _bgAcquireWebLock() {
      if (!_bgLockRelease && navigator.locks && navigator.locks.request) {
        try {
          navigator.locks.request('forgeprep_active_bg_job', () => new Promise((resolve) => {
            _bgLockRelease = resolve;
            if (_bgActiveJobs <= 0) {
              _bgLockRelease = null;
              resolve();
            }
          })).catch(() => {});
        } catch {}
      }
      if (!_bgWakeLock && navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock.request('screen').then((wl) => { _bgWakeLock = wl; }).catch(() => {});
      }
    }

    function _bgReleaseWebLock() {
      if (typeof _bgLockRelease === 'function') {
        const rel = _bgLockRelease;
        _bgLockRelease = null;
        try { rel(); } catch {}
      }
      if (_bgWakeLock) {
        try { _bgWakeLock.release(); } catch {}
        _bgWakeLock = null;
      }
    }

    // Intercept rAF ONLY while a background PDF/export/import job is active so pdf.js never hangs when minimized
    window.requestAnimationFrame = function forgePrepSmartRAF(cb) {
      if (_bgActiveJobs <= 0) return _bgNativeRAF(cb);
      const id = _bgNextRafId++;
      if (document.hidden) {
        _bgPendingRafs.set(id, { cb, nativeId: null });
        if (!_bgWorker) setTimeout(() => _bgFlushPendingRafs(), 16);
        return id;
      }
      const entry = { cb, nativeId: null };
      _bgPendingRafs.set(id, entry);
      entry.nativeId = _bgNativeRAF((ts) => {
        if (!_bgPendingRafs.has(id)) return;
        _bgPendingRafs.delete(id);
        cb(ts);
      });
      return id;
    };

    window.cancelAnimationFrame = function forgePrepSmartCancelRAF(id) {
      const entry = _bgPendingRafs.get(id);
      if (entry) {
        _bgPendingRafs.delete(id);
        if (entry.nativeId != null) _bgNativeCancelRAF(entry.nativeId);
        return;
      }
      return _bgNativeCancelRAF(id);
    };

    document.addEventListener('visibilitychange', () => {
      if (_bgActiveJobs > 0 && document.hidden) {
        _bgFlushPendingRafs();
      }
    });

    // Non-throttled yield using MessageChannel (fires at ~0ms even when tab is minimized!)
    const _bgYieldChan = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
    const _bgYieldQueue = [];
    if (_bgYieldChan) {
      _bgYieldChan.port1.onmessage = () => {
        const fn = _bgYieldQueue.shift();
        if (fn) fn();
      };
    }
    function formatEtaSeconds(sec) {
      if (!Number.isFinite(sec) || sec <= 0) return '';
      if (sec < 5) return '< 5s left';
      if (sec < 15) return `~${Math.ceil(sec)}s left`;
      if (sec < 60) {
        const rounded = Math.ceil(sec / 5) * 5;
        return rounded >= 60 ? '~1m left' : `~${rounded}s left`;
      }
      const step = sec >= 600 ? 10 : 5;
      const qSec = Math.round(sec / step) * step;
      const m = Math.floor(qSec / 60);
      const s = qSec % 60;
      return s > 0 ? `~${m}m ${s}s left` : `~${m}m left`;
    }

    // Unified low-memory (< 100 bytes) EMA ETA tracker with warmup & spike damping
    function createEtaTracker({ alpha = 0.3, minUnits = 2, minElapsedMs = 3500 } = {}) {
      let startMs = 0;
      let lastMs = 0;
      let lastUnits = 0;
      let emaRate = 0; // units per ms
      let lastDisplayedSec = 0;
      return {
        reset(nowMs = performance.now()) {
          startMs = nowMs;
          lastMs = nowMs;
          lastUnits = 0;
          emaRate = 0;
          lastDisplayedSec = 0;
        },
        update(doneUnits, totalUnits, nowMs = performance.now()) {
          if (!startMs) this.reset(nowMs);
          if (totalUnits <= 0 || doneUnits >= totalUnits) return '';
          const dUnits = doneUnits - lastUnits;
          const dMs = nowMs - lastMs;
          if (dUnits > 0 && dMs >= 250) {
            const instRate = dUnits / dMs;
            emaRate = emaRate > 0 ? (alpha * instRate + (1 - alpha) * emaRate) : instRate;
            lastUnits = doneUnits;
            lastMs = nowMs;
          }
          const elapsedMs = nowMs - startMs;
          if (doneUnits < minUnits || elapsedMs < minElapsedMs || emaRate <= 0) {
            return elapsedMs >= 1200 ? 'Estimating...' : '';
          }
          const avgRate = doneUnits / Math.max(1, elapsedMs);
          const blendedRate = 0.65 * emaRate + 0.35 * avgRate;
          let remSec = (totalUnits - doneUnits) / Math.max(1e-9, blendedRate) / 1000;
          if (lastDisplayedSec > 10 && remSec > lastDisplayedSec * 1.35) {
            remSec = lastDisplayedSec * 1.25;
          }
          lastDisplayedSec = remSec;
          return formatEtaSeconds(remSec);
        }
      };
    }

    function bgYield() {
      if (_bgWorker && _bgActiveJobs > 0) {
        return new Promise((resolve) => {
          _bgWorkerYieldQueue.push(resolve);
          try { _bgWorker.postMessage('yield'); } catch { _bgFlushWorkerYields(); }
        });
      }
      if (_bgYieldChan) {
        return new Promise((resolve) => {
          _bgYieldQueue.push(resolve);
          _bgYieldChan.port2.postMessage(0);
        });
      }
      return new Promise((resolve) => setTimeout(resolve, 0));
    }

    function setBgProgressTitle(label) {
      if (_bgActiveJobs > 0 && label) {
        document.title = `⏳ ${label} — ForgePrep`;
      } else {
        document.title = _bgOriginalTitle;
      }
    }

    async function runWithBackgroundKeepAlive(label, fn) {
      _bgActiveJobs++;
      if (_bgActiveJobs === 1) {
        _bgStartWorker();
        _bgAcquireWebLock();
        _bgStartSilentAudioKeepAlive();
      }
      if (label) setBgProgressTitle(label);
      try {
        return await fn();
      } finally {
        _bgActiveJobs = Math.max(0, _bgActiveJobs - 1);
        if (_bgActiveJobs === 0) {
          _bgFlushPendingRafs();
          _bgStopWorker();
          _bgReleaseWebLock();
          _bgStopSilentAudioKeepAlive();
          document.title = _bgOriginalTitle;
        }
      }
    }

    // ==================== PIPELINE TIMELINE, CONSOLE TELEMETRY & FAST LOOKUP ====================
    window._efPipelineTimeline = window._efPipelineTimeline || [];
    window._efConsoleLogs = window._efConsoleLogs || [];
    if (!window._efConsoleHooked) {
      window._efConsoleHooked = true;
      ['warn', 'error', 'info'].forEach((lvl) => {
        const orig = console[lvl]?.bind(console);
        console[lvl] = (...args) => {
          try {
            const msg = args.map((a) => {
              if (typeof a === 'string') return a;
              if (a instanceof Error) return a.stack || a.message || String(a);
              try { return JSON.stringify(a); } catch { return String(a); }
            }).join(' ').slice(0, 600);
            window._efConsoleLogs.push({ ts: Date.now(), timeIso: new Date().toISOString(), level: lvl, msg });
            if (window._efConsoleLogs.length > 300) window._efConsoleLogs.splice(0, window._efConsoleLogs.length - 300);
          } catch {}
          if (orig) orig(...args);
        };
      });
    }
    window.efPipelineLog = function(pdfName, stage, detail, status = 'info', meta = null) {
      const entry = {
        ts: Date.now(),
        timeIso: new Date().toISOString(),
        pdf: String(pdfName || state?.docs?.questions?.name || 'Active PDF'),
        stage: String(stage || 'step'),
        status: String(status || 'info'),
        detail: String(detail || ''),
        meta: meta || undefined
      };
      window._efPipelineTimeline.push(entry);
      if (window._efPipelineTimeline.length > 500) {
        window._efPipelineTimeline.splice(0, window._efPipelineTimeline.length - 500);
      }
      if (status === 'error' || status === 'warn') {
        window._efConsoleLogs.push({
          ts: entry.ts,
          timeIso: entry.timeIso,
          level: status,
          msg: `[Pipeline:${entry.pdf}:${entry.stage}] ${entry.detail}`
        });
        if (window._efConsoleLogs.length > 300) window._efConsoleLogs.splice(0, window._efConsoleLogs.length - 300);
      }
    };

    let _efQMapCache = new Map();
    let _efQMapSig = '';
    function getQuestionByIdFast(id) {
      if (!id) return undefined;
      const qs = state.questions || [];
      const sig = `${qs.length}:${qs[0]?.id || ''}:${qs[qs.length - 1]?.id || ''}`;
      if (sig !== _efQMapSig) {
        _efQMapCache = new Map();
        for (let i = 0; i < qs.length; i++) {
          if (qs[i]?.id) _efQMapCache.set(qs[i].id, qs[i]);
        }
        _efQMapSig = sig;
      }
      return _efQMapCache.get(id);
    }

    const state = {
      dbHydrated: false,
      activeTab: 'home',
      questions: [],
      tests: [],
      categories: structuredClone(DEFAULT_CATEGORIES),
      catEditorSel: { l0: 'Chemistry', l1: 'Basics of Organic Chemistry', l2: '' },
      activeDocKey: 'questions',
      docs: {
        questions: { pdfDoc: null, imageLoaded: null, name: '', pageCount: 0, dbPdfId: '' },
        solutions: { pdfDoc: null, imageLoaded: null, name: '', pageCount: 0, dbPdfId: '' }
      },
      storedPdfs: [],
      folders: [],
      bankSubTab: 'subjects', // 'subjects' | 'books' | 'all' | 'custom'
      bankOpenFolderId: '', // '' = root bookshelf
      bankOpenSubject: '', // '' = subject cards grid
      bankOpenModule: '',
      bankOpenChapter: '',
      bankChapSelectMode: false,
      bankSelectedChapters: new Set(),
      bankSelectedSubj: '',
      bankOpenExercise: '',
      bankSelectedIds: new Set(),
      bankLastVisibleIds: [],
      bankSort: 'asc',
      bankFilterDiff: 'ALL',
      bankFilterType: 'ALL',
      pracSort: 'asc',
      pracFilterDiff: 'ALL',
      pracFilterType: 'ALL',
      hierFolders: [],
      savedTests: [],
      pdfSaveMode: 'bank', // 'bank' | 'test'
      testMinsPerQ: 2.4,
      userEditedTestDuration: false,
      persistTestSyllabus: false,
      pendingTestSyllabusAttachment: null, // { name, mimeType, dataUrl }
      modalSyllabusAttachment: null,
      testsHubNav: 'all', // 'all' | 'cat:subject' | 'cat:part' | 'cat:full' | 'subj:Physics' ...
      testsStatusFilter: 'all', // 'all' | 'available' | 'attempted'
      testsSort: 'natural_asc', // 'natural_asc' | 'natural_desc' | 'newest' | 'oldest' | 'alpha_asc'
      testsOpenFolderId: '',
      testsOpenChapter: '',
      testsChapSelectMode: false,
      testsSelectedChapters: new Set(),
      testsSelectedSubj: '',
      testFolders: [], // [{ id, name, scope, parentId, createdAt }]
      testsSelectedIds: new Set(),
      testsClipboard: null, // { mode: 'cut' | 'copy', ids: [] }
      matrixActiveRow: '', // keyboard-selected row in Matrix Match
      pracHubTab: 'subjects', // 'subjects' | 'books' | 'custom'
      pracOpenSubject: '',
      pracOpenModule: '',
      pracOpenChapter: '',
      pracOpenExercise: '',
      pracOpenFolderId: '',
      pracSelectedChapters: new Set(),
      pracSessionTitle: '',
      folderDraftIsBook: true,
      folderDraftCover: '',
      assignTargetQId: '',
      visiblePage: 1,
      zoom: 1.2,
      renderObservers: [],
      renderedPages: new Set(),
      importMode: 'pdf',
      cropMode: 'line',
      rightTab: 'staged',
      snipTarget: 'question',
      solSourceMode: 'file',
      pdfModalToken: 0,
      savedGeminiModel: '',
      workingGeminiModels: [],
      lineState: { left: null, right: null, top: null, topPage: null, cursorPage: null, cursorX: null, cursorY: null, forceNewTop: false },
      staged: [],
      stagedFilterMissingOnly: false,
      stagedFilterTestGroup: '',
      draftQImg: '',
      draftSolImg: '',
      draftParaImg: '',
      draftType: 'MCQ',
      draftCorrect: 'A',
      isDragging: false,
      dragPage: null,
      dragStartX: 0,
      dragStartY: 0,
      practiceList: [],
      practiceIndex: 0,
      practiceSelected: '',
      practiceChecked: false,
      practiceTimerSec: 0,
      practiceTimerId: null,
      elapsedByQId: {},
      cbtActive: null,
      cbtTimerId: null,
      cbtViewingResult: null,
      cbtReviewFilter: 'ALL',
      charts: { breakdown: null, subject: null }
    };

    function openDB() {
      return new Promise((resolve) => {
        if (!window.indexedDB) { storageMode = 'memory'; resolve(null); return; }
        try {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('questions')) db.createObjectStore('questions', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('tests')) db.createObjectStore('tests', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
            if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' });
          };
          req.onsuccess = (e) => { dbInstance = e.target.result; storageMode = 'indexeddb'; resolve(dbInstance); };
          req.onerror = () => { storageMode = 'memory'; resolve(null); };
        } catch { storageMode = 'memory'; resolve(null); }
      });
    }

    function idbGetAll(storeName) {
      return new Promise((resolve) => {
        if (!dbInstance) return resolve([]);
        try {
          const req = dbInstance.transaction(storeName, 'readonly').objectStore(storeName).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        } catch { resolve([]); }
      });
    }

    function idbGet(storeName, key) {
      return new Promise((resolve) => {
        if (!dbInstance) return resolve(null);
        try {
          const req = dbInstance.transaction(storeName, 'readonly').objectStore(storeName).get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch { resolve(null); }
      });
    }

    function idbPut(storeName, item) {
      return new Promise((resolve) => {
        if (!dbInstance) return resolve(true);
        try {
          const tx = dbInstance.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          if (storeName === 'questions' && item && item._isLightStub && item.id) {
            const getReq = store.get(item.id);
            getReq.onsuccess = () => {
              const existing = getReq.result;
              let rec = item;
              if (existing) {
                rec = { ...existing, ...item };
                if (existing.imageDataUrl && !rec.imageDataUrl) rec.imageDataUrl = existing.imageDataUrl;
                if (existing.solutionImageDataUrl && !rec.solutionImageDataUrl) rec.solutionImageDataUrl = existing.solutionImageDataUrl;
                if (existing.paragraphImageDataUrl && !rec.paragraphImageDataUrl) rec.paragraphImageDataUrl = existing.paragraphImageDataUrl;
                if (existing.answerKeyImageDataUrl && !rec.answerKeyImageDataUrl) rec.answerKeyImageDataUrl = existing.answerKeyImageDataUrl;
                if (Array.isArray(existing.extraImages) && existing.extraImages.length > 0 && (!Array.isArray(rec.extraImages) || rec.extraImages.length === 0)) {
                  rec.extraImages = existing.extraImages;
                }
                rec._isLightStub = false;
              }
              try { store.put(rec); } catch {}
            };
          } else {
            store.put(item);
          }
          tx.oncomplete = () => {
            if (storeName === 'questions' && typeof scheduleSaveQuestionsLightIndex === 'function') {
              scheduleSaveQuestionsLightIndex();
            }
            resolve(true);
          };
          tx.onerror = () => resolve(false);
        } catch { resolve(false); }
      });
    }

    function idbDelete(storeName, id) {
      return new Promise((resolve) => {
        if (!dbInstance) return resolve(true);
        try {
          const tx = dbInstance.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).delete(id);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch { resolve(false); }
      });
    }

    function toLightQuestionStub(q) {
      if (!q || !q.id) return q;
      const stub = { ...q };
      const hasImg = Boolean(stub.imageDataUrl || stub._hasImage);
      const hasSolImg = Boolean(stub.solutionImageDataUrl || stub._hasSolImg);
      const hasParaImg = Boolean(stub.paragraphImageDataUrl || stub._hasParaImg);
      const hasAnsKeyImg = Boolean(stub.answerKeyImageDataUrl || stub._hasAnsKeyImg);
      delete stub.imageDataUrl;
      delete stub.solutionImageDataUrl;
      delete stub.paragraphImageDataUrl;
      delete stub.answerKeyImageDataUrl;
      if (Array.isArray(stub.extraImages) && stub.extraImages.length > 0) {
        stub._hasExtraImages = true;
        delete stub.extraImages;
      }
      stub._isLightStub = true;
      stub._hasImage = hasImg;
      stub._hasSolImg = hasSolImg;
      stub._hasParaImg = hasParaImg;
      stub._hasAnsKeyImg = hasAnsKeyImg;
      return stub;
    }


    // ---- v3.1.4 OOM-Proof Batched IndexedDB & Light PDF Helpers ----
    function idbGetAllKeys(storeName) {
      return new Promise((resolve) => {
        if (!dbInstance) return resolve([]);
        try {
          const tx = dbInstance.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).getAllKeys();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch { resolve([]); }
      });
    }

    function idbGetBatchByKeys(storeName, keys) {
      return new Promise((resolve) => {
        if (!dbInstance || !Array.isArray(keys) || keys.length === 0) return resolve([]);
        try {
          const tx = dbInstance.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const out = new Array(keys.length);
          let pending = keys.length;
          for (let i = 0; i < keys.length; i++) {
            const req = store.get(keys[i]);
            req.onsuccess = () => {
              out[i] = req.result || null;
              if (--pending <= 0) resolve(out.filter(Boolean));
            };
            req.onerror = () => {
              out[i] = null;
              if (--pending <= 0) resolve(out.filter(Boolean));
            };
          }
        } catch { resolve([]); }
      });
    }

    function idbPutBatch(storeName, records) {
      return new Promise((resolve) => {
        if (!dbInstance || !Array.isArray(records) || records.length === 0) return resolve(true);
        try {
          const tx = dbInstance.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          for (const rec of records) {
            if (!rec) continue;
            if (storeName === 'questions' && rec._isLightStub && rec.id) {
              const getReq = store.get(rec.id);
              getReq.onsuccess = () => {
                const existing = getReq.result;
                let merged = rec;
                if (existing) {
                  merged = { ...existing, ...rec };
                  if (existing.imageDataUrl && !merged.imageDataUrl) merged.imageDataUrl = existing.imageDataUrl;
                  if (existing.solutionImageDataUrl && !merged.solutionImageDataUrl) merged.solutionImageDataUrl = existing.solutionImageDataUrl;
                  if (existing.paragraphImageDataUrl && !merged.paragraphImageDataUrl) merged.paragraphImageDataUrl = existing.paragraphImageDataUrl;
                  if (existing.answerKeyImageDataUrl && !merged.answerKeyImageDataUrl) merged.answerKeyImageDataUrl = existing.answerKeyImageDataUrl;
                  if (Array.isArray(existing.extraImages) && existing.extraImages.length > 0 && (!Array.isArray(merged.extraImages) || merged.extraImages.length === 0)) {
                    merged.extraImages = existing.extraImages;
                  }
                  merged._isLightStub = false;
                }
                try { store.put(merged); } catch {}
              };
            } else {
              store.put(rec);
            }
          }
          tx.oncomplete = () => {
            if (storeName === 'questions' && typeof scheduleSaveQuestionsLightIndex === 'function') {
              scheduleSaveQuestionsLightIndex();
            }
            resolve(true);
          };
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch { resolve(false); }
      });
    }


    function idbDeleteBatch(storeName, ids) {
      return new Promise((resolve) => {
        if (!dbInstance || !Array.isArray(ids) || ids.length === 0) return resolve(true);
        try {
          const tx = dbInstance.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          for (const id of ids) {
            if (id !== undefined && id !== null) store.delete(id);
          }
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch { resolve(false); }
      });
    }

    function toLightPdfStub(p) {
      if (!p || !p.id) return p;
      return {
        id: p.id,
        role: p.role || 'questions',
        name: p.name || '',
        mimeType: p.mimeType || 'application/pdf',
        size: p.size || (p.data ? (p.data.byteLength !== undefined ? p.data.byteLength : String(p.data).length) : 0),
        fingerprint: p.fingerprint || '',
        createdAt: p.createdAt || 0,
        _isLightPdf: true
      };
    }

    function computePdfFingerprint(bytesOrDataUrl) {
      let bytes = null;
      let size = 0;
      if (!bytesOrDataUrl) return { size: 0, fingerprint: '' };
      if (bytesOrDataUrl instanceof Uint8Array) {
        bytes = bytesOrDataUrl;
        size = bytes.byteLength;
      } else if (bytesOrDataUrl instanceof ArrayBuffer) {
        bytes = new Uint8Array(bytesOrDataUrl);
        size = bytes.byteLength;
      } else if (ArrayBuffer.isView(bytesOrDataUrl)) {
        bytes = new Uint8Array(bytesOrDataUrl.buffer, bytesOrDataUrl.byteOffset, bytesOrDataUrl.byteLength);
        size = bytes.byteLength;
      } else if (typeof bytesOrDataUrl === 'string') {
        size = bytesOrDataUrl.length;
        let h = 2166136261 >>> 0;
        const step = Math.max(1, Math.floor(size / 4096));
        for (let i = 0; i < size; i += step) {
          h ^= bytesOrDataUrl.charCodeAt(i);
          h = Math.imul(h, 16777619) >>> 0;
        }
        return { size, fingerprint: `str_${size}_${h.toString(16)}` };
      } else {
        return { size: 0, fingerprint: '' };
      }
      let h = 2166136261 >>> 0;
      const mixSlice = (start, len) => {
        const end = Math.min(size, start + len);
        for (let i = start; i < end; i++) {
          h ^= bytes[i];
          h = Math.imul(h, 16777619) >>> 0;
        }
      };
      if (size <= 49152) {
        mixSlice(0, size);
      } else {
        mixSlice(0, 16384);
        mixSlice(Math.floor(size / 2) - 8192, 16384);
        mixSlice(size - 16384, 16384);
      }
      return { size, fingerprint: `bin_${size}_${h.toString(16)}` };
    }

    async function loadLightPdfIndexFromIdb() {
      if (storageMode !== 'indexeddb' || !dbInstance) return [];
      const keys = await idbGetAllKeys('pdfs');
      const stubs = [];
      for (let i = 0; i < keys.length; i += 20) {
        const batch = await idbGetBatchByKeys('pdfs', keys.slice(i, i + 20));
        for (const p of batch) {
          if (p && p.id) stubs.push(toLightPdfStub(p));
        }
      }
      stubs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      return stubs;
    }

    async function loadLightQuestionsIndexFromIdb(onProgress = null) {
      if (storageMode !== 'indexeddb' || !dbInstance) return [];
      const keys = await idbGetAllKeys('questions');
      const stubs = [];
      const BATCH = 150;
      for (let i = 0; i < keys.length; i += BATCH) {
        const batch = await idbGetBatchByKeys('questions', keys.slice(i, i + BATCH));
        for (const q of batch) {
          if (q && q.id) stubs.push(toLightQuestionStub(q));
        }
        if (typeof onProgress === 'function') onProgress(Math.min(keys.length, i + BATCH), keys.length);
      }
      return stubs;
    }

    let _lightIndexSaveTimer = null;
    async function flushQuestionsLightIndexNow() {
      if (storageMode !== 'indexeddb' || !state.dbHydrated) return;
      clearTimeout(_lightIndexSaveTimer);
      _lightIndexSaveTimer = null;
      try {
        const stubs = (state.questions || []).map(toLightQuestionStub);
        await idbPut('meta', { key: 'questions_light_index_v1', value: stubs });
      } catch {}
    }
    function scheduleSaveQuestionsLightIndex() {
      if (storageMode !== 'indexeddb' || !state.dbHydrated) return;
      clearTimeout(_lightIndexSaveTimer);
      _lightIndexSaveTimer = setTimeout(() => {
        flushQuestionsLightIndexNow().catch(() => {});
      }, 1200);
    }

    const _inflightHydrations = new Map();
    const _hydratedQOrder = new Set();
    const MAX_HYDRATED_QS = 80;
    function _touchHydratedQ(id) {
      if (!id) return;
      _hydratedQOrder.delete(id);
      _hydratedQOrder.add(id);
    }
    function _evictHydratedQsIfNeeded(protectedIds = null) {
      if (storageMode !== 'indexeddb' || _hydratedQOrder.size <= MAX_HYDRATED_QS) return;
      const keep = new Set(protectedIds || []);
      if (state.activeTest?.questions) {
        for (const tq of state.activeTest.questions) if (tq?.id) keep.add(tq.id);
      }
      if (Array.isArray(state.practiceList)) {
        for (const pq of state.practiceList) if (pq?.id) keep.add(pq.id);
      }
      if (Array.isArray(state.bankLastVisibleIds)) {
        for (const bid of state.bankLastVisibleIds.slice(0, 120)) if (bid) keep.add(bid);
      }
      for (const id of Array.from(_hydratedQOrder)) {
        if (_hydratedQOrder.size <= Math.max(MAX_HYDRATED_QS, keep.size)) break;
        if (keep.has(id)) continue;
        const q = getQuestionByIdFast(id);
        if (q && !q._isLightStub) {
          q._hasImage = Boolean(q.imageDataUrl || q._hasImage);
          q._hasSolImg = Boolean(q.solutionImageDataUrl || q._hasSolImg);
          q._hasParaImg = Boolean(q.paragraphImageDataUrl || q._hasParaImg);
          q._hasAnsKeyImg = Boolean(q.answerKeyImageDataUrl || q._hasAnsKeyImg);
          delete q.imageDataUrl;
          delete q.solutionImageDataUrl;
          delete q.paragraphImageDataUrl;
          delete q.answerKeyImageDataUrl;
          q._isLightStub = true;
        }
        _hydratedQOrder.delete(id);
      }
    }
    async function hydrateQuestionsBatch(ids) {
      const uniq = Array.from(new Set((ids || []).filter(Boolean)));
      for (const id of uniq) {
        const q = getQuestionByIdFast(id);
        if (q && !q._isLightStub) _touchHydratedQ(id);
      }
      const need = uniq.filter((id) => {
        const q = getQuestionByIdFast(id);
        return q && (q._isLightStub || (!q.imageDataUrl && !q._missingImageInDb && !String(q.text || '').trim()));
      });
      if (need.length === 0 || !dbInstance) return;
      const toFetch = [];
      const waits = [];
      for (const id of need) {
        if (_inflightHydrations.has(id)) waits.push(_inflightHydrations.get(id));
        else toFetch.push(id);
      }
      if (toFetch.length > 0) {
        const batchProm = new Promise((resolve) => {
          try {
            const tx = dbInstance.transaction('questions', 'readonly');
            const store = tx.objectStore('questions');
            let pending = toFetch.length;
            for (const id of toFetch) {
              const req = store.get(id);
              req.onsuccess = () => {
                const full = req.result;
                const cur = getQuestionByIdFast(id);
                if (full && cur) {
                  if (full.imageDataUrl) cur.imageDataUrl = full.imageDataUrl;
                  if (full.solutionImageDataUrl) cur.solutionImageDataUrl = full.solutionImageDataUrl;
                  if (full.paragraphImageDataUrl) cur.paragraphImageDataUrl = full.paragraphImageDataUrl;
                  if (full.answerKeyImageDataUrl) cur.answerKeyImageDataUrl = full.answerKeyImageDataUrl;
                  if (Array.isArray(full.extraImages) && full.extraImages.length > 0) cur.extraImages = full.extraImages;
                  if (full.cropRect && !cur.cropRect) cur.cropRect = full.cropRect;
                  if (full.solutionCropRect && !cur.solutionCropRect) cur.solutionCropRect = full.solutionCropRect;
                  if (full.sourcePdfId && !cur.sourcePdfId) cur.sourcePdfId = full.sourcePdfId;
                  if (full.solutionPdfId && !cur.solutionPdfId) cur.solutionPdfId = full.solutionPdfId;
                  if (full.pageNum && !cur.pageNum) cur.pageNum = full.pageNum;
                  if (full.solutionPageNum && !cur.solutionPageNum) cur.solutionPageNum = full.solutionPageNum;
                  cur._hasImage = Boolean(full.imageDataUrl);
                  cur._missingImageInDb = !full.imageDataUrl && !String(cur.text || full.text || '').trim();
                  cur._isLightStub = false;
                  _touchHydratedQ(id);
                } else if (cur) {
                  cur._missingImageInDb = !cur.imageDataUrl && !String(cur.text || '').trim();
                  cur._isLightStub = false;
                }
                pending--;
                if (pending <= 0) resolve();
              };
              req.onerror = () => {
                pending--;
                if (pending <= 0) resolve();
              };
            }
          } catch {
            resolve();
          }
        }).finally(() => {
          for (const id of toFetch) _inflightHydrations.delete(id);
          _evictHydratedQsIfNeeded(uniq);
        });
        for (const id of toFetch) _inflightHydrations.set(id, batchProm);
        waits.push(batchProm);
      }
      if (waits.length > 0) await Promise.all(waits);
    }

    function renderMissingQImageFallbackHtml(q) {
      const hasPdf = Boolean(getStoredPdfRecordForQuestion(q, 'questions'));
      const canRecover = Boolean(hasPdf && (q?.cropRect || (Array.isArray(q?.overlays) && q.overlays[0])));
      return `
        <div data-missing-qimg="${escapeHtml(q.id)}" class="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-900">
          <span class="font-semibold">⚠️ Question image missing in database</span>
          ${canRecover
            ? `<button type="button" data-recover-qimg="${escapeHtml(q.id)}" class="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold">Recover from PDF</button>`
            : `<span class="text-[10px] text-amber-700">Re-import source PDF or click Edit</span>`}
        </div>`;
    }

    let _bankLazyHydrateTimer = null;
    function scheduleHydrateVisibleBankImages() {
      clearTimeout(_bankLazyHydrateTimer);
      _bankLazyHydrateTimer = setTimeout(async () => {
        const els = Array.from(document.querySelectorAll('[data-lazy-qimg]'));
        if (els.length === 0) return;
        const ids = els.map((el) => el.dataset.lazyQimg).filter(Boolean);
        await hydrateQuestionsBatch(ids);
        for (const el of els) {
          if (!el.isConnected) continue;
          const id = el.dataset.lazyQimg;
          const q = getQuestionByIdFast(id);
          if (!q) continue;
          if (q.imageDataUrl) {
            const img = document.createElement('img');
            img.src = q.imageDataUrl;
            img.alt = 'Question';
            img.className = el.dataset.lazyClass || 'max-w-full max-h-44 h-auto rounded-lg border border-slate-200 bg-white';
            el.replaceWith(img);
          } else if (!String(q.text || '').trim()) {
            const wrap = document.createElement('div');
            wrap.innerHTML = renderMissingQImageFallbackHtml(q);
            if (wrap.firstElementChild) el.replaceWith(wrap.firstElementChild);
          } else {
            el.remove();
          }
        }
      }, 20);
    }

    window.diagnoseQuestionImageHealth = function diagnoseQuestionImageHealth(targetQs = null) {
      const list = Array.isArray(targetQs) ? targetQs : (state.questions || []);
      let ok = 0;
      const missing = [];
      const recoverable = [];
      for (const q of list) {
        if (!q) continue;
        const hasTextBody = Boolean(String(q.text || '').trim()) && !/^\d{1,3}\.?$/.test(String(q.text || '').trim());
        const hasImg = Boolean(q.imageDataUrl || (q._isLightStub && q._hasImage && !q._missingImageInDb));
        if (hasImg || hasTextBody) {
          ok++;
        } else {
          missing.push(q);
          const hasPdf = Boolean(getStoredPdfRecordForQuestion(q, 'questions'));
          const hasRect = Boolean(q.cropRect || (Array.isArray(q.overlays) && q.overlays[0]));
          if (hasPdf && hasRect) recoverable.push(q);
        }
      }
      return {
        total: list.length,
        ok,
        missingCount: missing.length,
        recoverableCount: recoverable.length,
        unrecoverableCount: missing.length - recoverable.length,
        missing,
        recoverable
      };
    };

    window.recoverMissingQuestionImagesFromStoredPdfs = async function recoverMissingQuestionImagesFromStoredPdfs(targetQs = null, onProgress = null) {
      const list = Array.isArray(targetQs) ? targetQs : (state.questions || []);
      if (!window.pdfjsLib) {
        showToast('PDF library still loading — try again in a moment.', 'error');
        return { recovered: 0, failed: list.length };
      }
      let recovered = 0;
      let failed = 0;
      const pdfDocCache = new Map();
      const pageCanvasCache = new Map();
      const byPdf = new Map();
      for (const q of list) {
        if (!q) continue;
        const rec = getStoredPdfRecordForQuestion(q, 'questions');
        const cr = q.cropRect || (Array.isArray(q.overlays) && q.overlays[0] ? q.overlays[0] : null);
        if (!rec || !cr || typeof cr.t !== 'number' || typeof cr.b !== 'number') {
          failed++;
          continue;
        }
        if (!byPdf.has(rec.id)) byPdf.set(rec.id, { rec, items: [] });
        byPdf.get(rec.id).items.push({ q, cr });
      }
      let processed = 0;
      const totalItems = Array.from(byPdf.values()).reduce((s, g) => s + g.items.length, 0);
      for (const [pdfId, grp] of byPdf.entries()) {
        let pdfDoc = pdfDocCache.get(pdfId);
        if (!pdfDoc) {
          try {
            const fullRec = (grp.rec._isLightPdf || !grp.rec.data) ? (await idbGet('pdfs', pdfId) || grp.rec) : grp.rec;
            if (!fullRec?.data || (fullRec.mimeType && fullRec.mimeType.startsWith('image/'))) {
              failed += grp.items.length;
              continue;
            }
            const bytes = fullRec.data instanceof Uint8Array ? fullRec.data.slice() : new Uint8Array(fullRec.data);
            pdfDoc = await window.pdfjsLib.getDocument({ data: bytes }).promise;
            pdfDocCache.set(pdfId, pdfDoc);
          } catch {
            failed += grp.items.length;
            continue;
          }
        }
        for (const { q, cr } of grp.items) {
          processed++;
          if (typeof onProgress === 'function') onProgress(processed, totalItems);
          try {
            const pNo = Math.min(Math.max(1, Number(q.pageNum || q.sourcePage || 1)), pdfDoc.numPages);
            const pKey = `${pdfId}#${pNo}`;
            let pageCanvas = pageCanvasCache.get(pKey);
            if (!pageCanvas) {
              const pg = await pdfDoc.getPage(pNo);
              const vp = pg.getViewport({ scale: (typeof getPdfRenderScale === 'function') ? getPdfRenderScale() : 2.2 });
              pageCanvas = document.createElement('canvas');
              pageCanvas.width = vp.width;
              pageCanvas.height = vp.height;
              const ctx = pageCanvas.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
              await pg.render({ canvasContext: ctx, viewport: vp }).promise;
              if (pageCanvasCache.size >= 6) pageCanvasCache.delete(pageCanvasCache.keys().next().value);
              pageCanvasCache.set(pKey, pageCanvas);
            }
            const url = (typeof cropCanvasNormalized === 'function')
              ? cropCanvasNormalized(pageCanvas, cr, { isSolution: false })
              : '';
            if (url) {
              q.imageDataUrl = url;
              q._hasImage = true;
              q._missingImageInDb = false;
              q.sourcePdfId = pdfId;
              await saveQuestionToDB(q);
              recovered++;
            } else {
              failed++;
            }
          } catch {
            failed++;
          }
        }
      }
      if (recovered > 0) await flushQuestionsLightIndexNow();
      return { recovered, failed };
    };

    // ---- v3.3.47 Item 7: 1-Click Re-Render Crops in HD (2.2x WebP, Zero Lost Progress) ----
    window.rerenderQuestionCropsInHd = async function rerenderQuestionCropsInHd(targetQs = null, opts = {}) {
      if (!window.pdfjsLib) {
        showToast('PDF library still loading — try again in a moment.', 'error');
        return { updated: 0, skipped: 0, failed: 0 };
      }
      const pool = Array.isArray(targetQs) ? targetQs : (state.questions || []);
      const scopeLabel = opts.scopeLabel || (Array.isArray(targetQs) ? 'Selected Questions' : 'All Questions');
      const eligible = [];
      for (const q of pool) {
        if (!q || !q.id) continue;
        const rec = getStoredPdfRecordForQuestion(q, 'questions');
        const cr = q.cropRect || (Array.isArray(q.overlays) && q.overlays[0] ? q.overlays[0] : null);
        if (rec && cr && typeof cr.t === 'number' && typeof cr.b === 'number') {
          eligible.push({ q, pdfId: rec.id, cr });
        }
      }
      if (eligible.length === 0) {
        showToast(`No questions in ${scopeLabel} have both a stored source PDF and saved crop coordinates.`, 'info');
        return { updated: 0, skipped: pool.length, failed: 0 };
      }

      const execute = async () => {
        const HD_SCALE = 2.2;
        const HD_OPTS = { isSolution: false, mimeType: 'image/webp', quality: 0.92 };
        const BATCH_SIZE = 25;
        let updated = 0;
        let failed = 0;
        const skipped = Math.max(0, pool.length - eligible.length);
        const t0 = performance.now();

        const modal = document.getElementById('db-transfer-modal');
        const titleEl = document.getElementById('db-transfer-title');
        const pctEl = document.getElementById('db-transfer-pct');
        const barEl = document.getElementById('db-transfer-bar');
        const detEl = document.getElementById('db-transfer-detail');
        const etaEl = document.getElementById('db-transfer-eta');
        const updateProg = async (done, total, detail) => {
          if (modal) modal.classList.remove('hidden');
          const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 100;
          if (titleEl) titleEl.textContent = `Re-Rendering HD Crops (${scopeLabel})`;
          if (pctEl) pctEl.textContent = `${pct}%`;
          if (barEl) barEl.style.width = `${pct}%`;
          if (detEl) detEl.textContent = detail;
          if (etaEl) etaEl.textContent = '';
          setBgProgressTitle(`HD Re-Render ${pct}%`);
          await bgYield();
        };

        await runWithBackgroundKeepAlive('Re-Rendering HD Crops', async () => {
          // Group by stored PDF ID so each PDF is opened & rendered at most once
          const byPdf = new Map();
          for (const item of eligible) {
            if (!byPdf.has(item.pdfId)) byPdf.set(item.pdfId, []);
            byPdf.get(item.pdfId).push(item);
          }

          let processed = 0;
          const total = eligible.length;
          await updateProg(0, total, `Preparing ${total.toLocaleString()} question(s) at 2.2x WebP...`);

          for (const [pdfId, items] of byPdf.entries()) {
            let pdfDoc = null;
            const pageCanvasCache = new Map();
            try {
              const recStub = state.storedPdfs.find((p) => p.id === pdfId) || { id: pdfId, _isLightPdf: true };
              const fullRec = (storageMode === 'indexeddb' && (recStub._isLightPdf || !recStub.data))
                ? (await idbGet('pdfs', pdfId) || recStub)
                : recStub;
              if (!fullRec?.data || (fullRec.mimeType && fullRec.mimeType.startsWith('image/'))) {
                failed += items.length;
                processed += items.length;
                continue;
              }
              const bytes = fullRec.data instanceof Uint8Array ? fullRec.data.slice() : new Uint8Array(fullRec.data);
              pdfDoc = await window.pdfjsLib.getDocument({ data: bytes }).promise;

              const getPageCanvas = async (pNum) => {
                const safeP = Math.min(Math.max(1, Number(pNum || 1)), pdfDoc.numPages);
                if (pageCanvasCache.has(safeP)) return pageCanvasCache.get(safeP);
                const pg = await pdfDoc.getPage(safeP);
                const vp = pg.getViewport({ scale: HD_SCALE });
                const c = document.createElement('canvas');
                c.width = vp.width;
                c.height = vp.height;
                const ctx = c.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, c.width, c.height);
                await pg.render({ canvasContext: ctx, viewport: vp }).promise;
                if (pageCanvasCache.size >= 3) pageCanvasCache.delete(pageCanvasCache.keys().next().value);
                pageCanvasCache.set(safeP, c);
                return c;
              };

              // Process in RAM-safe 25-question batches
              for (let i = 0; i < items.length; i += BATCH_SIZE) {
                const chunk = items.slice(i, i + BATCH_SIZE);
                const chunkIds = chunk.map((it) => it.q.id);
                const fullRecords = (storageMode === 'indexeddb')
                  ? await idbGetBatchByKeys('questions', chunkIds)
                  : chunk.map((it) => it.q);
                const fullMap = new Map(fullRecords.filter(Boolean).map((r) => [r.id, r]));
                const toWrite = [];

                for (const it of chunk) {
                  processed++;
                  const fullQ = fullMap.get(it.q.id) || it.q;
                  const cr = fullQ.cropRect || it.cr;
                  try {
                    const mainCanvas = await getPageCanvas(fullQ.pageNum || fullQ.sourcePage || 1);
                    let hdUrl = cropCanvasNormalized(mainCanvas, cr, HD_OPTS);
                    // Also re-render stitched continuation crop if present
                    const contCr = fullQ.continuationRect || (Array.isArray(fullQ.overlays) ? fullQ.overlays.find((o) => o && o.isContinuation) : null);
                    const contPg = fullQ.continuationPage || contCr?.page || 0;
                    if (hdUrl && contCr && typeof contCr.t === 'number' && typeof contCr.b === 'number') {
                      const contCanvas = await getPageCanvas(contPg || fullQ.pageNum || 1);
                      const contUrl = cropCanvasNormalized(contCanvas, contCr, HD_OPTS);
                      if (contUrl) {
                        hdUrl = await stitchImagesVertically(hdUrl, contUrl, { mimeType: 'image/webp', quality: 0.92 });
                      }
                    }
                    if (hdUrl) {
                      fullQ.imageDataUrl = hdUrl;
                      fullQ._hasImage = true;
                      fullQ._missingImageInDb = false;
                      fullQ._isLightStub = false;
                      fullQ.sourcePdfId = pdfId;
                      if (fullQ.solutionCropRect && typeof fullQ.solutionCropRect.t === 'number') {
                        const solRec = getStoredPdfRecordForQuestion(fullQ, 'solutions');
                        if (solRec && solRec.id === pdfId) {
                          const solCanvas = await getPageCanvas(fullQ.solutionPageNum || fullQ.pageNum || 1);
                          const solHd = cropCanvasNormalized(solCanvas, fullQ.solutionCropRect, { isSolution: true, mimeType: 'image/webp', quality: 0.92 });
                          if (solHd) {
                            fullQ.solutionImageDataUrl = solHd;
                            fullQ._hasSolImg = true;
                          }
                        }
                      }
                      toWrite.push(fullQ);
                      // Sync stub in RAM without keeping heavy base64 in all 5000 items
                      const memQ = getQuestionByIdFast(fullQ.id);
                      if (memQ) {
                        if (storageMode === 'indexeddb') {
                          delete memQ.imageDataUrl;
                          delete memQ.solutionImageDataUrl;
                          memQ._isLightStub = true;
                        } else {
                          memQ.imageDataUrl = hdUrl;
                        }
                        memQ._hasImage = true;
                        memQ._missingImageInDb = false;
                        memQ.sourcePdfId = pdfId;
                      }
                      _hydratedQOrder.delete(fullQ.id);
                      updated++;
                    } else {
                      failed++;
                    }
                  } catch {
                    failed++;
                  }
                }

                if (toWrite.length > 0 && storageMode === 'indexeddb') {
                  await idbPutBatch('questions', toWrite);
                }
                const elapsedSec = Math.max(0.1, (performance.now() - t0) / 1000);
                const rate = processed / elapsedSec;
                await updateProg(processed, total, `Re-rendered ${updated.toLocaleString()}/${total.toLocaleString()} crops (${rate.toFixed(1)} Q/s)...`);
              }
            } catch {
              failed += items.length;
              processed += items.length;
            } finally {
              pageCanvasCache.clear();
              try { if (pdfDoc && typeof pdfDoc.destroy === 'function') await pdfDoc.destroy(); } catch {}
            }
          }

          if (updated > 0 && typeof flushQuestionsLightIndexNow === 'function') {
            await flushQuestionsLightIndexNow();
          }
          if (modal) setTimeout(() => modal.classList.add('hidden'), 450);
        });

        if (typeof renderBank === 'function') renderBank();
        if (typeof renderPracticeHub === 'function') renderPracticeHub();
        if (typeof loadPracticeQuestion === 'function' && state.activeTab === 'practice') loadPracticeQuestion();
        playExamForgeSound?.('pdf_done');
        showToast(`Re-rendered ${updated.toLocaleString()} crop(s) in HD 2.2x WebP (all progress preserved)${failed ? ` • ${failed} failed` : ''}.`, updated > 0 ? 'success' : 'info');
        return { updated, skipped, failed };
      };

      if (opts.skipConfirm) return execute();

      return new Promise((resolve) => {
        openModal(
          `Re-Render Crops in HD (${scopeLabel})`,
          `Upgrade ${eligible.length.toLocaleString()} question crop(s) to crisp 2.2x WebP directly from your stored PDFs? 100% of your bookmarks, attempt stats, tags, notes, and answer keys are preserved.${pool.length > eligible.length ? ` (${pool.length - eligible.length} question(s) without stored PDF/coords will be skipped.)` : ''}`,
          `Re-Render ${eligible.length.toLocaleString()} Crops`,
          async () => resolve(await execute()),
          false
        );
      });
    };

    function recoverMissingSavedTestsFromQuestions() {
      const existingIds = new Set((state.savedTests || []).map((t) => t?.id).filter(Boolean));
      const grouped = new Map();
      for (const q of (state.questions || [])) {
        let tid = q?.savedTestId || q?.sourceTestId || '';
        if (!tid && q?.isTestOnly) {
          const orphanKey = `${q.sourcePdf || q.sourcePdfName || q.topic || q.module || 'Recovered'}||${q.testGroup || ''}`;
          tid = 'rec_' + orphanKey.replace(/[^a-z0-9]+/gi, '_').slice(0, 48);
        }
        if (!tid || existingIds.has(tid)) continue;
        if (!grouped.has(tid)) grouped.set(tid, []);
        grouped.get(tid).push(q);
      }
      if (grouped.size === 0) return 0;
      const attemptByTestId = new Map();
      for (const rec of (state.tests || [])) {
        if (rec?.savedTestId && !attemptByTestId.has(rec.savedTestId)) attemptByTestId.set(rec.savedTestId, rec);
      }
      let recovered = 0;
      const entries = Array.from(grouped.entries()).sort((a, b) => {
        const pa = Math.min(...a[1].map((q) => Number(q.pageNum || q.origPage || 999999)));
        const pb = Math.min(...b[1].map((q) => Number(q.pageNum || q.origPage || 999999)));
        if (pa !== pb) return pa - pb;
        const ta = Math.min(...a[1].map((q) => Number(q.createdAt || 0)));
        const tb = Math.min(...b[1].map((q) => Number(q.createdAt || 0)));
        if (ta !== tb) return ta - tb;
        return String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true });
      });
      for (const [tid, qs] of entries) {
        qs.sort((a, b) => (a.qNum || a.origQNum || 0) - (b.qNum || b.origQNum || 0) || (a.createdAt || 0) - (b.createdAt || 0));
        const first = qs[0] || {};
        const att = attemptByTestId.get(tid);
        const subjs = Array.from(new Set(qs.map((q) => q.subject).filter((s) => s && s !== 'General')));
        const rawPdf = String(first.sourcePdf || first.sourcePdfName || '').replace(/\.pdf$/i, '').trim();
        const tg = String(first.testGroup || '').trim();
        const title = (att?.title)
          || (tg && rawPdf && !rawPdf.toLowerCase().includes(tg.toLowerCase()) ? `${rawPdf} — ${tg}` : (tg || rawPdf || first.topic || first.module || `Recovered Test (${qs.length} Qs)`));
        const isMultiSubj = subjs.length > 1;
        const cat = isMultiSubj ? (qs.length >= 60 ? 'full' : 'part') : (first.topic ? 'chapter' : 'subject');
        state.savedTests.push({
          id: tid,
          title,
          folderId: '',
          category: cat,
          subject: isMultiSubj ? 'All Subjects (PCM)' : (subjs[0] || first.subject || 'Physics'),
          topic: cat === 'chapter' ? (first.topic || '') : '',
          module: first.module || '',
          exercise: first.exercise || '',
          durationMin: Math.max(10, Math.round(qs.length * (state.testMinsPerQ || 2.4))),
          marksPos: Number(first.posMarks || 4),
          marksNeg: typeof first.negMarks === 'number' ? first.negMarks : 1,
          maxMarks: 0,
          syllabus: '',
          questionIds: qs.map((q) => q.id),
          sourcePdf: first.sourcePdf || first.sourcePdfName || '',
          sourcePdfId: first.sourcePdfId || '',
          solutionPdfId: first.solutionPdfId || '',
          createdAt: Number(first.createdAt || Date.now())
        });
        recovered++;
      }
      const seqCount = autoSequenceDuplicateTestTitles(false);
      if (recovered > 0 || seqCount > 0) {
        persistSavedTests();
        if (recovered > 0) window.efPipelineLog?.('System', 'recover_tests', `Auto-recovered ${recovered} saved test(s) from IndexedDB questions`, 'info');
      }
      return recovered;
    }

    function autoSequenceDuplicateTestTitles(shouldPersist = true) {
      if (!Array.isArray(state.savedTests) || state.savedTests.length < 2) return 0;
      const qById = new Map((state.questions || []).map((q) => [q.id, q]));
      const groups = new Map();
      for (const t of state.savedTests) {
        const base = String(t?.title || '').trim();
        if (!base) continue;
        const key = `${t.subject || ''}||${t.topic || ''}||${t.folderId || ''}||${base.toLowerCase()}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(t);
      }
      let renamed = 0;
      for (const [, list] of groups.entries()) {
        if (list.length < 2) continue;
        const getOrderKey = (t) => {
          const qs = (t.questionIds || []).map((id) => qById.get(id)).filter(Boolean);
          const minPage = qs.length ? Math.min(...qs.map((q) => Number(q.pageNum || q.origPage || 999999))) : 999999;
          const minCreated = qs.length ? Math.min(...qs.map((q) => Number(q.createdAt || t.createdAt || 0))) : Number(t.createdAt || 0);
          return { minPage, minCreated, id: String(t.id || '') };
        };
        list.sort((a, b) => {
          const oa = getOrderKey(a);
          const ob = getOrderKey(b);
          if (oa.minPage !== ob.minPage) return oa.minPage - ob.minPage;
          if (oa.minCreated !== ob.minCreated) return oa.minCreated - ob.minCreated;
          return oa.id.localeCompare(ob.id, undefined, { numeric: true });
        });
        // Check if tests have unique non-empty exercise/testGroup labels
        const labels = list.map((t) => {
          const qs = (t.questionIds || []).map((id) => qById.get(id)).filter(Boolean);
          const lbl = String(t.exercise || qs[0]?.testGroup || qs[0]?.exercise || '').trim();
          return lbl && lbl !== '-' && lbl.toLowerCase() !== String(t.title || '').trim().toLowerCase() ? lbl : '';
        });
        const allDistinctLabels = labels.every(Boolean) && new Set(labels.map((s) => s.toLowerCase())).size === list.length;
        const padWidth = list.length >= 100 ? 3 : (list.length >= 10 ? 2 : 1);
        list.forEach((t, idx) => {
          const base = String(t.title || '').trim();
          if (allDistinctLabels) {
            t.title = `${base} — ${labels[idx]}`;
          } else {
            const num = String(idx + 1).padStart(padWidth, '0');
            t.title = `${base} — Test ${num}`;
          }
          renamed++;
        });
      }
      if (renamed > 0 && shouldPersist) {
        persistSavedTests();
      }
      return renamed;
    }

    async function initDatabase(onQuestionsReady = null) {
      await openDB();
      const badgeText = document.getElementById('db-badge-text');
      let idbSavedTests = null;
      let idbTestFolders = null;
      let idbHierFolders = null;
      let lightIndex = null;

      if (storageMode === 'indexeddb') {
        badgeText.textContent = 'IndexedDB Active';
        // Fast Phase 1 (< 80ms): load ONLY lightweight metadata, tests, folders, and the compact question index (NO 1GB base64 images!)
        const [ts, savedCats, savedApiKey, savedModel, flds, mSavedTests, mTestFolders, mHierFolders, mLightIdx, mHideDups] = await Promise.all([
          idbGetAll('tests'),
          idbGet('meta', 'categories'),
          idbGet('meta', 'gemini_api_key'),
          idbGet('meta', 'gemini_model'),
          idbGetAll('folders'),
          idbGet('meta', 'saved_tests'),
          idbGet('meta', 'test_folders'),
          idbGet('meta', 'hier_folders'),
          idbGet('meta', 'questions_light_index_v1'),
          idbGet('meta', 'hide_solved_duplicates')
        ]);
        if (mHideDups && typeof mHideDups.value === 'boolean') {
          try { localStorage.setItem('fp_hide_solved_dups', mHideDups.value ? '1' : '0'); } catch {}
          if (typeof syncHideSolvedDuplicatesTogglesUI === 'function') syncHideSolvedDuplicatesTogglesUI();
        }
        state.tests = ts || [];
        if (savedCats?.value) state.categories = savedCats.value;
        if (savedApiKey?.value) {
          state.savedGeminiApiKey = savedApiKey.value;
          document.getElementById('ai-api-key').value = savedApiKey.value;
          document.getElementById('ai-key-saved-badge').classList.remove('hidden');
          const cb1 = document.getElementById('ai-remember-key');
          const cb2 = document.getElementById('setup-ai-remember-key');
          if (cb1) cb1.checked = true;
          if (cb2) cb2.checked = true;
        }
        if (savedModel?.value) state.savedGeminiModel = savedModel.value;
        state.folders = flds || [];
        idbSavedTests = Array.isArray(mSavedTests?.value) ? mSavedTests.value : null;
        idbTestFolders = Array.isArray(mTestFolders?.value) ? mTestFolders.value : null;
        idbHierFolders = Array.isArray(mHierFolders?.value) ? mHierFolders.value : null;
        lightIndex = Array.isArray(mLightIdx?.value) && mLightIdx.value.length > 0 ? mLightIdx.value : null;
        state.storedPdfs = [];
        setTimeout(() => {
          loadLightPdfIndexFromIdb().then((pdfs) => {
            if (Array.isArray(pdfs)) state.storedPdfs = pdfs;
          }).catch(() => {});
        }, 1200);
      } else {
        badgeText.textContent = 'Session Memory';
        try {
          const cached = localStorage.getItem('examforge_backup_v2');
          if (cached) {
            const parsed = JSON.parse(cached);
            state.questions = parsed.questions || [];
            state.tests = parsed.tests || [];
            if (parsed.categories) state.categories = parsed.categories;
          }
        } catch {}
      }

      mergeDefaultJeeChaptersIntoCategories();
      let lsHf = [], lsT = [], lsTf = [];
      try { const p = JSON.parse(localStorage.getItem('examforge_hier_folders_v1') || '[]'); if (Array.isArray(p)) lsHf = p; } catch {}
      try { const p = JSON.parse(localStorage.getItem('examforge_saved_tests_v1') || '[]'); if (Array.isArray(p)) lsT = p; } catch {}
      try { const p = JSON.parse(localStorage.getItem('examforge_test_folders_v1') || '[]'); if (Array.isArray(p)) lsTf = p; } catch {}
      state.hierFolders = (idbHierFolders && idbHierFolders.length >= lsHf.length) ? idbHierFolders : lsHf;
      // IndexedDB is authoritative for savedTests when present (even if empty []), preventing stale localStorage from resurrecting deleted tests.
      state.savedTests = Array.isArray(idbSavedTests) ? idbSavedTests : lsT;
      state.testFolders = (idbTestFolders && idbTestFolders.length >= lsTf.length) ? idbTestFolders : lsTf;
      state.tests.sort((a, b) => b.date - a.date);

      try {
        const savedKey = localStorage.getItem('examforge_gemini_key');
        if (savedKey && !document.getElementById('ai-api-key').value) {
          state.savedGeminiApiKey = savedKey;
          document.getElementById('ai-api-key').value = savedKey;
          document.getElementById('ai-key-saved-badge').classList.remove('hidden');
          const cb1 = document.getElementById('ai-remember-key');
          const cb2 = document.getElementById('setup-ai-remember-key');
          if (cb1) cb1.checked = true;
          if (cb2) cb2.checked = true;
        }
      } catch {}

      if (state.folders.length === 0) {
        const starterBooks = [
          { id: 'book_revision', name: 'Core Revision Book', subtitle: 'Hand-picked high-yield questions', parentId: '', isBook: true, icon: '📘', theme: 'obsidian', coverImageDataUrl: '', createdAt: Date.now() - 2000 },
          { id: 'book_numericals', name: 'Must-Do Numericals', subtitle: 'Integer & calculation drills', parentId: '', isBook: true, icon: '🧮', theme: 'indigo', coverImageDataUrl: '', createdAt: Date.now() - 1000 }
        ];
        for (const b of starterBooks) {
          state.folders.push(b);
          await idbPut('folders', b);
        }
      }

      const finalizeQuestionsLoaded = async (loadedQs, buildIndexNow = false) => {
        state.questions = loadedQs || [];
        if (state.questions.length === 0) {
          for (const q of SAMPLE_QUESTIONS) {
            state.questions.push({ ...q, stats: { ...q.stats } });
            await idbPut('questions', q);
          }
          buildIndexNow = true;
        }
        state.questions.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        state.dbHydrated = true;
        // v3.3.44: Auto-restore any missing Book folders for orphaned book questions (e.g. Chemistry Consolidates / Eduniti)
        const inferBookNameForQ = (q) => {
          if (!q || q.isTestOnly || q.savedTestId) return '';
          if (q.bookName && String(q.bookName).trim()) return String(q.bookName).trim();
          const mod = String(q.module || '').trim();
          if (/^(?:Chemistry\s+Consolidates|Eduniti\s+Physics\s+PYQs|Eduniti\s+HCV\s+Challenge|HC\s*Verma\s+Selected)/i.test(mod)) return mod;
          if (/^Block-\d+$/i.test(String(q.collection || q.exercise || '').trim()) && String(q.subject || '').toLowerCase() === 'chemistry') {
            return 'Chemistry Consolidates';
          }
          if (q.bookOnly) {
            const subj = String(q.subject || '').toLowerCase();
            if (subj === 'chemistry') return 'Chemistry Consolidates';
            if (subj === 'physics') return 'Eduniti Physics PYQs';
          }
          return '';
        };
        const existingBookNames = new Set((state.folders || []).filter((f) => f && f.isBook).map((f) => String(f.name || '').trim().toLowerCase()));
        const missingBookNames = new Set();
        for (const q of state.questions) {
          const bn = inferBookNameForQ(q);
          if (bn && !existingBookNames.has(bn.toLowerCase())) missingBookNames.add(bn);
        }
        for (const bn of missingBookNames) {
          const isChem = /chemistry/i.test(bn);
          const isHcv = /hcv|verma/i.test(bn);
          const icon = isChem ? '🧪' : (isHcv ? '📗' : '⚡');
          const theme = isChem ? 'emerald' : (isHcv ? 'teal' : 'indigo');
          const sub = isChem
            ? 'Dual-Axis Block-Wise & Independent Chapter Chemistry Consolidates'
            : (isHcv ? 'Selected H.C. Verma Chapter Questions • Eduniti' : 'Dual-Axis PYQs, Rank Booster, Circuits, Graphs & Experiments');
          if (typeof window.ensureBookFolderInDB === 'function') {
            await window.ensureBookFolderInDB(bn, icon, theme, sub);
          } else {
            const rec = { id: 'fld_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name: bn, parentId: '', isBook: true, icon, theme, subtitle: sub, order: state.folders.length, createdAt: Date.now() };
            state.folders.push(rec);
            await idbPut('folders', rec);
          }
        }
        // v3.3.44: Auto-migrate any already-saved book questions that had singular folderId/bookName/orphaned folderIds into plural folderIds[]
        const migratedBookQs = [];
        const bookFolders = (state.folders || []).filter((f) => f && f.isBook);
        const bookById = new Map(bookFolders.map((f) => [f.id, f]));
        const bookByName = new Map(bookFolders.map((f) => [String(f.name || '').trim().toLowerCase(), f]));
        for (const q of state.questions) {
          if (!q || q.isTestOnly || q.savedTestId) continue;
          let matchedBook = null;
          if (q.folderId && bookById.has(q.folderId)) matchedBook = bookById.get(q.folderId);
          else if (q.bookName && bookByName.has(String(q.bookName).trim().toLowerCase())) matchedBook = bookByName.get(String(q.bookName).trim().toLowerCase());
          else if (q.module && bookByName.has(String(q.module).trim().toLowerCase())) matchedBook = bookByName.get(String(q.module).trim().toLowerCase());
          else {
            const inferredBn = inferBookNameForQ(q);
            if (inferredBn && bookByName.has(inferredBn.toLowerCase())) matchedBook = bookByName.get(inferredBn.toLowerCase());
          }
          if (matchedBook) {
            const curIds = Array.isArray(q.folderIds) ? q.folderIds : [];
            let changed = false;
            if (!curIds.includes(matchedBook.id)) {
              q.folderIds = [...curIds, matchedBook.id];
              changed = true;
            }
            if (!q.bookOnly) { q.bookOnly = true; changed = true; }
            if (!q.bookName) { q.bookName = matchedBook.name; changed = true; }
            if (!q.collection && q.exercise && /^Block-\d+$/i.test(String(q.exercise).trim())) {
              q.collection = String(q.exercise).trim();
              changed = true;
            }
            if (changed) migratedBookQs.push(q);
          }
          // v3.3.44: Auto-normalize legacy numeric MCQ keys ("1"-"4" or "1,3") -> "A"-"D"
          if (isOptionBasedType(q.type) && q.correctAnswer) {
            const cleanedAns = String(q.correctAnswer).replace(/[\(\)\[\]\s]/g, '');
            if (/^[1-4](?:,[1-4])*$/.test(cleanedAns)) {
              const normLetterAns = normalizeMultiCorrect(cleanedAns);
              if (normLetterAns && normLetterAns !== q.correctAnswer) {
                q.correctAnswer = normLetterAns;
                if (!migratedBookQs.includes(q)) migratedBookQs.push(q);
              }
            }
          }
        }
        if (migratedBookQs.length > 0) {
          buildIndexNow = true;
          if (storageMode === 'indexeddb') {
            (async () => {
              for (const mq of migratedBookQs) {
                try {
                  const full = await idbGet('questions', mq.id);
                  if (full) {
                    full.folderIds = mq.folderIds;
                    full.bookOnly = true;
                    if (mq.bookName) full.bookName = mq.bookName;
                    if (mq.collection) full.collection = mq.collection;
                    if (mq.correctAnswer) full.correctAnswer = mq.correctAnswer;
                    await idbPut('questions', full);
                  }
                } catch {}
              }
            })();
          }
        }
        const recoveredCnt = recoverMissingSavedTestsFromQuestions();
        const sequencedCnt = autoSequenceDuplicateTestTitles(true);
        if (storageMode === 'indexeddb') {
          if (state.savedTests.length > 0) idbPut('meta', { key: 'saved_tests', value: state.savedTests }).catch(() => {});
          if (state.testFolders.length > 0) idbPut('meta', { key: 'test_folders', value: state.testFolders }).catch(() => {});
          if (state.hierFolders.length > 0) idbPut('meta', { key: 'hier_folders', value: state.hierFolders }).catch(() => {});
          if (buildIndexNow) {
            const stubs = state.questions.map(toLightQuestionStub);
            idbPut('meta', { key: 'questions_light_index_v1', value: stubs }).catch(() => {});
          }
        }
        syncFallbackStorage();
        applyCategoryLabels();
        persistSavedTests();
        refreshGlobalCountsAndSelects();
        renderStagedQueue();
        if (badgeText) badgeText.textContent = storageMode === 'indexeddb' ? 'IndexedDB Active' : 'Session Memory';
        if (recoveredCnt > 0) {
          showToast(`Recovered ${recoveredCnt} saved test${recoveredCnt === 1 ? '' : 's'} from your database!`, 'success');
        }
        if (typeof onQuestionsReady === 'function') onQuestionsReady();
      };

      if (storageMode === 'indexeddb' && lightIndex) {
        // Instant startup path (< 80ms)!
        await finalizeQuestionsLoaded(lightIndex, false);
        return;
      }

      if (storageMode === 'indexeddb') {
        // First-time upgrade path: keep UI 100% live immediately while building the fast index in background!
        applyCategoryLabels();
        refreshGlobalCountsAndSelects();
        if (badgeText) badgeText.textContent = 'Indexing DB...';
        loadLightQuestionsIndexFromIdb((done, total) => {
          if (badgeText && total > 0) badgeText.textContent = `Indexing ${done}/${total}...`;
        }).then((lightQs) => {
          finalizeQuestionsLoaded(lightQs, true);
        }).catch(() => {
          finalizeQuestionsLoaded([], false);
        });
        return;
      }

      await finalizeQuestionsLoaded(state.questions, false);
    }

    function syncFallbackStorage() {
      if (storageMode !== 'indexeddb') {
        try {
          localStorage.setItem('examforge_backup_v2', JSON.stringify({
            questions: state.questions, tests: state.tests, categories: state.categories
          }));
        } catch {}
      }
    }

    async function saveCategoriesToDB() {
      await idbPut('meta', { key: 'categories', value: state.categories });
      syncFallbackStorage();
      applyCategoryLabels();
      refreshGlobalCountsAndSelects();
    }

    function registerCategoryPath(subject, chapter, mod, exercise) {
      const s = (subject || '').trim(), c = (chapter || '').trim(), m = (mod || '').trim(), e = (exercise || '').trim();
      if (!s) return;
      if (!state.categories.tree[s]) state.categories.tree[s] = {};
      if (c) {
        const isNewChap = !state.categories.tree[s][c];
        if (isNewChap) state.categories.tree[s][c] = {};
        if (typeof addChapterToStore === 'function') addChapterToStore(s, c);
        if (m) {
          if (!state.categories.tree[s][c][m]) state.categories.tree[s][c][m] = [];
          if (e && !state.categories.tree[s][c][m].includes(e)) state.categories.tree[s][c][m].push(e);
        }
        if (m && e && typeof addHierFolderEntry === 'function') {
          addHierFolderEntry({ level: 'exercise', subject: s, topic: c, module: m, exercise: e });
        }
      }
    }

    async function saveQuestionToDB(q) {
      registerCategoryPath(q.subject, q.topic, q.module, q.exercise);
      let recToSave = q;
      if (q && q._isLightStub && storageMode === 'indexeddb') {
        const existingFull = await idbGet('questions', q.id);
        if (existingFull) {
          recToSave = { ...existingFull, ...q };
          if (existingFull.imageDataUrl && !recToSave.imageDataUrl) recToSave.imageDataUrl = existingFull.imageDataUrl;
          if (existingFull.solutionImageDataUrl && !recToSave.solutionImageDataUrl) recToSave.solutionImageDataUrl = existingFull.solutionImageDataUrl;
          if (existingFull.paragraphImageDataUrl && !recToSave.paragraphImageDataUrl) recToSave.paragraphImageDataUrl = existingFull.paragraphImageDataUrl;
          if (existingFull.answerKeyImageDataUrl && !recToSave.answerKeyImageDataUrl) recToSave.answerKeyImageDataUrl = existingFull.answerKeyImageDataUrl;
          if (Array.isArray(existingFull.extraImages) && existingFull.extraImages.length > 0 && (!Array.isArray(recToSave.extraImages) || recToSave.extraImages.length === 0)) {
            recToSave.extraImages = existingFull.extraImages;
          }
          recToSave._isLightStub = false;
        }
      }
      await idbPut('questions', recToSave);
      const memRec = (storageMode === 'indexeddb') ? toLightQuestionStub(recToSave) : recToSave;
      const idx = state.questions.findIndex((item) => item.id === recToSave.id);
      if (idx >= 0) state.questions[idx] = memRec;
      else state.questions.push(memRec);
      _hydratedQOrder.delete(recToSave.id);
      await saveCategoriesToDB();
      scheduleSaveQuestionsLightIndex();
    }

    async function deleteQuestionFromDB(id, opts = {}) {
      state.questions = state.questions.filter((q) => q.id !== id);
      await idbDelete('questions', id);
      if (!opts?.skipLightIndex) scheduleSaveQuestionsLightIndex();
      if (!opts?.skipPdfPrune && typeof pruneOrphanedPdfs === 'function') {
        await pruneOrphanedPdfs();
      }
      syncFallbackStorage();
      refreshGlobalCountsAndSelects();
    }

    async function deleteSavedTestsByIds(testIds) {
      const delSet = new Set((Array.isArray(testIds) ? testIds : [testIds]).filter(Boolean));
      if (delSet.size === 0) return { deletedTests: 0, deletedQs: 0, detachedQs: 0, prunedPdfs: 0 };

      const deletedTestsList = (state.savedTests || []).filter((t) => t && delSet.has(t.id));
      const survivingTests = (state.savedTests || []).filter((t) => t && !delSet.has(t.id));

      // Protect questions still referenced by any surviving test
      const survivingTestQMap = new Map();
      for (const st of survivingTests) {
        for (const qid of (st.questionIds || [])) {
          if (qid && !survivingTestQMap.has(qid)) survivingTestQMap.set(qid, st.id);
        }
      }
      for (const q of (state.questions || [])) {
        if (q?.savedTestId && !delSet.has(q.savedTestId) && !survivingTestQMap.has(q.id)) {
          survivingTestQMap.set(q.id, q.savedTestId);
        }
      }

      const delTestQIds = new Set();
      for (const dt of deletedTestsList) {
        for (const qid of (dt.questionIds || [])) {
          if (qid) delTestQIds.add(qid);
        }
      }

      const toDeleteIds = [];
      const toDetachQs = [];
      for (const q of (state.questions || [])) {
        if (!q) continue;
        const belongsToDeleted = delTestQIds.has(q.id) || delSet.has(q.savedTestId) || delSet.has(q.sourceTestId);
        if (!belongsToDeleted) continue;
        const survivingTid = survivingTestQMap.get(q.id) || '';
        if (q.isTestOnly && !survivingTid) {
          toDeleteIds.push(q.id);
        } else if (delSet.has(q.savedTestId) || delSet.has(q.sourceTestId)) {
          if (delSet.has(q.savedTestId)) q.savedTestId = survivingTid;
          if (delSet.has(q.sourceTestId)) q.sourceTestId = survivingTid;
          toDetachQs.push(q);
        }
      }

      if (toDeleteIds.length > 0) {
        const delQSet = new Set(toDeleteIds);
        if (storageMode === 'indexeddb' && typeof idbDeleteBatch === 'function') {
          for (let i = 0; i < toDeleteIds.length; i += 200) {
            await idbDeleteBatch('questions', toDeleteIds.slice(i, i + 200));
          }
        } else {
          for (const qid of toDeleteIds) await idbDelete('questions', qid);
        }
        state.questions = (state.questions || []).filter((q) => !delQSet.has(q.id));
        if (typeof getBookmarkGroups === 'function' && typeof saveBookmarkGroups === 'function') {
          const groups = getBookmarkGroups();
          let changed = false;
          groups.forEach((g) => {
            const before = (g.questionIds || []).length;
            g.questionIds = (g.questionIds || []).filter((qid) => !delQSet.has(qid));
            if (g.questionIds.length !== before) changed = true;
          });
          if (changed) saveBookmarkGroups(groups);
        }
      }

      for (const dq of toDetachQs) {
        await idbPut('questions', dq);
      }

      state.savedTests = survivingTests;
      await persistSavedTests();
      if ((toDeleteIds.length > 0 || toDetachQs.length > 0) && typeof flushQuestionsLightIndexNow === 'function') {
        await flushQuestionsLightIndexNow();
      }
      const pruneRes = typeof pruneOrphanedPdfs === 'function'
        ? await pruneOrphanedPdfs()
        : { removedCount: 0 };
      syncFallbackStorage();
      refreshGlobalCountsAndSelects();
      return {
        deletedTests: delSet.size,
        deletedQs: toDeleteIds.length,
        detachedQs: toDetachQs.length,
        prunedPdfs: pruneRes.removedCount || 0
      };
    }

    async function saveTestToDB(testObj) {
      state.tests.unshift(testObj);
      await idbPut('tests', testObj);
      syncFallbackStorage();
    }

    async function clearPersistedApiKey() {
      try { localStorage.removeItem('examforge_gemini_key'); } catch {}
      try { await idbPut('meta', { key: 'gemini_api_key', value: '' }); } catch {}
      const badge = document.getElementById('ai-key-saved-badge');
      if (badge) badge.classList.add('hidden');
      const cb1 = document.getElementById('ai-remember-key');
      const cb2 = document.getElementById('setup-ai-remember-key');
      if (cb1) cb1.checked = false;
      if (cb2) cb2.checked = false;
    }

    async function persistApiKey(key, { force = false } = {}) {
      const k = (key || '').trim();
      if (!k) return;
      state.savedGeminiApiKey = k;
      const rememberChecked = !!(document.getElementById('ai-remember-key')?.checked || document.getElementById('setup-ai-remember-key')?.checked);
      if (!force && !rememberChecked) {
        const badge = document.getElementById('ai-key-saved-badge');
        if (badge) badge.classList.add('hidden');
        return;
      }
      try { localStorage.setItem('examforge_gemini_key', k); } catch {}
      await idbPut('meta', { key: 'gemini_api_key', value: k });
      const badge = document.getElementById('ai-key-saved-badge');
      if (badge) badge.classList.remove('hidden');
      const cb1 = document.getElementById('ai-remember-key');
      const cb2 = document.getElementById('setup-ai-remember-key');
      if (cb1) cb1.checked = true;
      if (cb2) cb2.checked = true;
    }

    async function saveFolderToDB(folder) {
      const idx = state.folders.findIndex((f) => f.id === folder.id);
      if (idx >= 0) state.folders[idx] = folder;
      else state.folders.push(folder);
      await idbPut('folders', folder);
      syncFallbackStorage();
    }

    async function deleteFolderFromDB(folderId) {
      // Collect folder and all nested descendants
      const toDelete = new Set([folderId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const f of state.folders) {
          if (f.parentId && toDelete.has(f.parentId) && !toDelete.has(f.id)) {
            toDelete.add(f.id);
            changed = true;
          }
        }
      }
      state.folders = state.folders.filter((f) => !toDelete.has(f.id));
      for (const id of toDelete) await idbDelete('folders', id);
      for (const q of state.questions) {
        if (Array.isArray(q.folderIds) && q.folderIds.some((id) => toDelete.has(id))) {
          q.folderIds = q.folderIds.filter((id) => !toDelete.has(id));
          await idbPut('questions', q);
        }
      }
      syncFallbackStorage();
    }

    function getFolderDescendantIds(folderId) {
      const ids = new Set([folderId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const f of state.folders) {
          if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
            ids.add(f.id);
            changed = true;
          }
        }
      }
      return ids;
    }

    function getQuestionsInFolder(folderId, includeSubfolders = true) {
      const ids = includeSubfolders ? getFolderDescendantIds(folderId) : new Set([folderId]);
      return state.questions.filter((q) => Array.isArray(q.folderIds) && q.folderIds.some((fid) => ids.has(fid)));
    }

    async function savePdfToDB(role, name, mimeType, bytesOrDataUrl) {
      const { size, fingerprint } = computePdfFingerprint(bytesOrDataUrl);
      if (storageMode === 'indexeddb' && state.storedPdfs.length === 0 && dbInstance) {
        try {
          const existingStubs = await loadLightPdfIndexFromIdb();
          if (Array.isArray(existingStubs)) state.storedPdfs = existingStubs;
        } catch {}
      }
      if (size > 0 && fingerprint) {
        const dup = (state.storedPdfs || []).find((p) => (
          p && p.id && p.role === role && String(p.name || '') === String(name || '')
          && p.size === size && p.fingerprint === fingerprint
        ));
        if (dup) return dup.id;
      }
      const id = 'pdf_' + role + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const record = { id, role, name, mimeType, data: bytesOrDataUrl, size, fingerprint, createdAt: Date.now() };
      await idbPut('pdfs', record);
      state.storedPdfs.unshift(storageMode === 'indexeddb' ? toLightPdfStub(record) : record);
      return id;
    }

    function getReferencedPdfIdsSet({ includeActiveSlots = true } = {}) {
      const referenced = new Set();
      const namesNeedingFallback = new Set();
      for (const q of (state.questions || [])) {
        if (!q) continue;
        if (q.sourcePdfId) {
          referenced.add(q.sourcePdfId);
        } else {
          const nm = String(q.sourcePdfName || q.sourcePdf || '').trim();
          if (nm) namesNeedingFallback.add(nm);
        }
        if (q.solutionPdfId) referenced.add(q.solutionPdfId);
      }
      for (const t of (state.savedTests || [])) {
        if (!t) continue;
        if (t.sourcePdfId) referenced.add(t.sourcePdfId);
        if (t.solutionPdfId) referenced.add(t.solutionPdfId);
        if (t.syllabusAttachment?.pdfId) referenced.add(t.syllabusAttachment.pdfId);
      }
      if (includeActiveSlots) {
        if (state.docs?.questions?.dbPdfId) referenced.add(state.docs.questions.dbPdfId);
        if (state.docs?.solutions?.dbPdfId) referenced.add(state.docs.solutions.dbPdfId);
        if (state.pendingTestSyllabusAttachment?.pdfId) referenced.add(state.pendingTestSyllabusAttachment.pdfId);
        if (state.modalSyllabusAttachment?.pdfId) referenced.add(state.modalSyllabusAttachment.pdfId);
        for (const s of (state.staged || [])) {
          if (s?.sourcePdfId) referenced.add(s.sourcePdfId);
          if (s?.solutionPdfId) referenced.add(s.solutionPdfId);
        }
      }
      if (namesNeedingFallback.size > 0) {
        for (const p of (state.storedPdfs || [])) {
          if (p && p.id && namesNeedingFallback.has(String(p.name || '').trim())) {
            referenced.add(p.id);
          }
        }
      }
      return referenced;
    }

    async function ensureStoredPdfsIndexLoaded() {
      if (storageMode !== 'indexeddb' || !dbInstance) return state.storedPdfs || [];
      if (state.storedPdfs.length === 0) {
        try {
          const keys = await idbGetAllKeys('pdfs');
          if (keys.length > 0) {
            state.storedPdfs = await loadLightPdfIndexFromIdb();
          }
        } catch {}
      }
      return state.storedPdfs || [];
    }

    async function pruneOrphanedPdfs({ includeActiveSlots = true, orphanIdsOverride = null } = {}) {
      if (!state.dbHydrated) return { removedCount: 0, keptCount: (state.storedPdfs || []).length, freedBytes: 0 };
      if (storageMode === 'indexeddb' && !dbInstance) return { removedCount: 0, keptCount: (state.storedPdfs || []).length, freedBytes: 0 };

      await ensureStoredPdfsIndexLoaded();
      const allKeys = storageMode === 'indexeddb'
        ? await idbGetAllKeys('pdfs')
        : (state.storedPdfs || []).map((p) => p?.id).filter(Boolean);
      if (allKeys.length === 0) return { removedCount: 0, keptCount: 0, freedBytes: 0 };

      const referenced = getReferencedPdfIdsSet({ includeActiveSlots });
      const orphanIds = Array.isArray(orphanIdsOverride)
        ? orphanIdsOverride.filter((id) => id && !referenced.has(id) && allKeys.includes(id))
        : allKeys.filter((id) => id && !referenced.has(id));
      if (orphanIds.length === 0) return { removedCount: 0, keptCount: allKeys.length, freedBytes: 0 };

      const stubSizeById = new Map((state.storedPdfs || []).map((p) => [p?.id, p?.size || 0]));
      const freedBytes = orphanIds.reduce((sum, id) => sum + (stubSizeById.get(id) || 0), 0);
      const orphanSet = new Set(orphanIds);

      if (storageMode === 'indexeddb') {
        for (let i = 0; i < orphanIds.length; i += 20) {
          await idbDeleteBatch('pdfs', orphanIds.slice(i, i + 20));
          if (typeof bgYield === 'function') await bgYield();
        }
      }
      state.storedPdfs = (state.storedPdfs || []).filter((p) => p && !orphanSet.has(p.id));
      if (state.docs?.questions?.dbPdfId && orphanSet.has(state.docs.questions.dbPdfId)) {
        state.docs.questions.dbPdfId = '';
      }
      if (state.docs?.solutions?.dbPdfId && orphanSet.has(state.docs.solutions.dbPdfId)) {
        state.docs.solutions.dbPdfId = '';
      }
      return { removedCount: orphanIds.length, keptCount: allKeys.length - orphanIds.length, freedBytes };
    }

    function getStoredPdfRecordForQuestion(q, role = 'solutions') {
      const idField = role === 'questions' ? q?.sourcePdfId : q?.solutionPdfId;
      if (idField) {
        const exact = state.storedPdfs.find((p) => p.id === idField);
        if (exact) return exact;
      }
      // v3.3.44: For inline-solution PDFs (e.g. Chemistry Consolidates) where no separate solutionPdfId was linked,
      // fall back to the question's own sourcePdfId instead of grabbing an unrelated Solutions PDF!
      if (role === 'solutions' && q?.sourcePdfId) {
        const inlineSrc = state.storedPdfs.find((p) => p.id === q.sourcePdfId);
        if (inlineSrc) return inlineSrc;
      }
      const srcName = String(q?.sourcePdfName || q?.sourcePdf || '').trim();
      if (srcName) {
        const exactNameMatches = state.storedPdfs.filter((p) => p && String(p.name || '').trim() === srcName);
        if (exactNameMatches.length > 0) {
          return exactNameMatches.find((p) => p.role === role) || exactNameMatches[0];
        }
      }
      return null;
    }

    function getSolutionPdfRecordForQuestion(q) {
      return getStoredPdfRecordForQuestion(q, 'solutions');
    }

    async function openStoredPdfModal(q, role = 'solutions') {
      const token = ++state.pdfModalToken;
      const modal = document.getElementById('verify-sol-pdf-modal');
      const titleEl = document.getElementById('verify-sol-pdf-title');
      const bodyEl = document.getElementById('verify-sol-pdf-body');
      const isQ = role === 'questions';
      const label = isQ ? 'Question PDF' : 'Solution PDF';
      const usingInlineSolPdf = !isQ && !q?.solutionPdfId && Boolean(q?.sourcePdfId);
      const targetPage = isQ
        ? (q?.pageNum ? Number(q.pageNum) : 0)
        : (q?.solutionPageNum ? Number(q.solutionPageNum) : (usingInlineSolPdf && q?.pageNum ? Number(q.pageNum) : 0));
      modal.classList.remove('hidden');
      bodyEl.scrollTop = 0;
      bodyEl.innerHTML = `
        <div id="pdf-modal-loader" class="flex flex-col items-center justify-center py-14 gap-2.5 text-slate-500">
          <div class="w-7 h-7 rounded-full border-2 border-slate-300 border-t-blue-600 animate-spin"></div>
          <p class="text-xs font-medium">Rendering ${label}...</p>
        </div>`;

      const rec = getStoredPdfRecordForQuestion(q, role);
      const memDoc = isQ ? state.docs.questions : state.docs.solutions;

      const renderPdfPagesIntoModal = async (pdfObj, totalPages) => {
        // Render targetPage (or page 1) first so content appears immediately without blank white canvases
        const pageOrder = [];
        if (targetPage >= 1 && targetPage <= totalPages) pageOrder.push(targetPage);
        for (let p = 1; p <= totalPages; p++) {
          if (p !== targetPage) pageOrder.push(p);
        }

        const slots = new Map();
        const container = document.createElement('div');
        container.className = 'space-y-4';
        for (let p = 1; p <= totalPages; p++) {
          const wrap = document.createElement('div');
          wrap.className = `${p === targetPage ? 'ring-2 ring-blue-500 rounded-xl p-1.5 bg-blue-50/40' : ''}`;
          const hdr = document.createElement('div');
          hdr.className = 'text-[11px] font-semibold text-slate-500 mb-1 px-1 flex items-center justify-between';
          hdr.innerHTML = `<span>Page ${p} of ${totalPages}</span>${p === targetPage ? '<span class="text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">Question Page</span>' : ''}`;
          const placeholder = document.createElement('div');
          placeholder.className = 'h-48 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-xs text-slate-400';
          placeholder.textContent = `Rendering Page ${p}...`;
          wrap.appendChild(hdr);
          wrap.appendChild(placeholder);
          container.appendChild(wrap);
          slots.set(p, { wrap, placeholder });
        }

        let firstRevealed = false;
        for (const p of pageOrder) {
          if (token !== state.pdfModalToken || modal.classList.contains('hidden')) return;
          const page = await pdfObj.getPage(p);
          if (token !== state.pdfModalToken || modal.classList.contains('hidden')) return;
          const vp = page.getViewport({ scale: 1.4 });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          c.className = 'max-w-full h-auto rounded-lg border border-slate-200 mx-auto bg-white shadow-sm block';
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          if (token !== state.pdfModalToken || modal.classList.contains('hidden')) return;

          const slot = slots.get(p);
          if (slot) {
            slot.placeholder.replaceWith(c);
          }
          if (!firstRevealed) {
            firstRevealed = true;
            bodyEl.innerHTML = '';
            bodyEl.appendChild(container);
            if (targetPage >= 1 && slots.has(targetPage)) {
              slots.get(targetPage).wrap.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }
        }
      };

      if (!rec && (memDoc.pdfDoc || memDoc.imageLoaded)) {
        titleEl.textContent = `${label} — ${memDoc.name || label}`;
        if (memDoc.imageLoaded) {
          bodyEl.innerHTML = '';
          const img = document.createElement('img');
          img.src = memDoc.imageLoaded.src;
          img.className = 'max-w-full h-auto rounded-lg border border-slate-200 mx-auto bg-white shadow-sm';
          bodyEl.appendChild(img);
        } else {
          await renderPdfPagesIntoModal(memDoc.pdfDoc, memDoc.pageCount);
        }
        return;
      }

      if (!rec) {
        titleEl.textContent = `${label} Not Found`;
        bodyEl.innerHTML = `<div class="text-center py-10 px-4"><p class="text-sm font-semibold text-slate-700 mb-1">No ${label} stored for this question</p><p class="text-xs text-slate-500">Upload a ${label} in the <strong>PDF2CBT</strong> tab—it will be saved automatically in your database for viewing.</p></div>`;
        return;
      }

      titleEl.textContent = `${isQ ? 'Question Paper' : 'Verify Answer'} — ${rec.name}`;
      try {
        const fullRec = (rec._isLightPdf && storageMode === 'indexeddb') ? (await idbGet('pdfs', rec.id) || rec) : rec;
        if (!fullRec || !fullRec.data) throw new Error('PDF binary data not found in IndexedDB');
        if (fullRec.mimeType && fullRec.mimeType.startsWith('image/')) {
          bodyEl.innerHTML = '';
          const img = document.createElement('img');
          img.src = fullRec.data;
          img.className = 'max-w-full h-auto rounded-lg border border-slate-200 mx-auto bg-white shadow-sm';
          bodyEl.appendChild(img);
        } else if (window.pdfjsLib) {
          const bytes = fullRec.data instanceof Uint8Array ? fullRec.data.slice() : new Uint8Array(fullRec.data);
          const pdf = await window.pdfjsLib.getDocument({ data: bytes }).promise;
          if (token !== state.pdfModalToken || modal.classList.contains('hidden')) return;
          await renderPdfPagesIntoModal(pdf, pdf.numPages);
        }
      } catch (err) {
        if (token === state.pdfModalToken) {
          bodyEl.innerHTML = `<p class="text-xs text-rose-600 text-center py-8">Could not render ${label}: ${escapeHtml(err.message)}</p>`;
        }
      }
    }

    async function openSolutionPdfModal(q) {
      return openStoredPdfModal(q, 'solutions');
    }

    async function openQuestionPdfModal(q) {
      return openStoredPdfModal(q, 'questions');
    }
