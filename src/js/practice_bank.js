    // ==================== VIEW 2: QUESTION BANK (BOOKS, FOLDERS, SUBJECTS) ====================
    const BOOK_THEMES = {
      obsidian: 'from-slate-950 via-slate-900 to-zinc-800 text-white',
      indigo: 'from-blue-950 via-indigo-900 to-blue-800 text-white',
      crimson: 'from-stone-950 via-rose-950 to-orange-900 text-white',
      emerald: 'from-emerald-950 via-teal-900 to-emerald-800 text-white',
      violet: 'from-indigo-950 via-violet-900 to-purple-800 text-white',
      amber: 'from-amber-950 via-orange-900 to-amber-800 text-white'
    };

    const SUBJECT_STYLES = {
      Physics: { icon: '⚛️', bg: 'from-sky-50 via-blue-50 to-indigo-50', accent: 'text-blue-600', ring: '#2563eb' },
      Chemistry: { icon: '🧪', bg: 'from-emerald-50 via-teal-50 to-cyan-50', accent: 'text-emerald-600', ring: '#059669' },
      Mathematics: { icon: '📐', bg: 'from-amber-50 via-orange-50 to-rose-50', accent: 'text-orange-600', ring: '#ea580c' },
      Biology: { icon: '🧬', bg: 'from-lime-50 via-emerald-50 to-green-50', accent: 'text-green-600', ring: '#16a34a' }
    };

    function getSubjectStyle(subj) {
      return SUBJECT_STYLES[subj] || { icon: '📚', bg: 'from-violet-50 via-purple-50 to-indigo-50', accent: 'text-violet-600', ring: '#7c3aed' };
    }

    function computeGroupStats(qs) {
      const total = qs.length;
      const solved = qs.filter((q) => (q.stats?.attempts || 0) > 0).length;
      const attempts = qs.reduce((a, q) => a + (q.stats?.attempts || 0), 0);
      const correct = qs.reduce((a, q) => a + (q.stats?.correct || 0), 0);
      const wrong = Math.max(0, attempts - correct);
      const pctSolved = total > 0 ? Math.round((solved / total) * 100) : 0;
      const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
      return { total, solved, attempts, correct, wrong, pctSolved, accuracy };
    }

    function sortFoldersByOrder(list) {
      return [...list].sort((a, b) => {
        const ao = Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER;
        const bo = Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
    }

    function bindFolderDragAndDrop(container, onReordered) {
      if (!container) return;
      let dragId = null;
      const cards = container.querySelectorAll('[data-drag-folder-id]');
      cards.forEach((card) => {
        card.addEventListener('dragstart', (e) => {
          dragId = card.dataset.dragFolderId;
          card.classList.add('opacity-50');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', dragId);
          }
        });
        card.addEventListener('dragend', () => {
          dragId = null;
          cards.forEach((c) => c.classList.remove('opacity-50', 'ring-2', 'ring-blue-500'));
        });
        card.addEventListener('dragover', (e) => {
          if (!dragId || dragId === card.dataset.dragFolderId) return;
          const src = state.folders.find((f) => f.id === dragId);
          const dst = state.folders.find((f) => f.id === card.dataset.dragFolderId);
          if (!src || !dst) return;
          if ((src.parentId || '') !== (dst.parentId || '')) return;
          if (!(src.parentId || '') && Boolean(src.isBook) !== Boolean(dst.isBook)) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          card.classList.add('ring-2', 'ring-blue-500');
        });
        card.addEventListener('dragleave', () => {
          card.classList.remove('ring-2', 'ring-blue-500');
        });
        card.addEventListener('drop', async (e) => {
          e.preventDefault();
          card.classList.remove('ring-2', 'ring-blue-500');
          const targetId = card.dataset.dragFolderId;
          const srcId = dragId || e.dataTransfer?.getData('text/plain');
          if (!srcId || !targetId || srcId === targetId) return;
          const src = state.folders.find((f) => f.id === srcId);
          const dst = state.folders.find((f) => f.id === targetId);
          if (!src || !dst) return;
          const parentId = src.parentId || '';
          if (parentId !== (dst.parentId || '')) return;
          if (!parentId && Boolean(src.isBook) !== Boolean(dst.isBook)) return;

          const siblings = sortFoldersByOrder(
            state.folders.filter((f) => (f.parentId || '') === parentId && (parentId ? true : Boolean(f.isBook) === Boolean(src.isBook)))
          );
          const fromIdx = siblings.findIndex((f) => f.id === srcId);
          const toIdx = siblings.findIndex((f) => f.id === targetId);
          if (fromIdx < 0 || toIdx < 0) return;

          const [moved] = siblings.splice(fromIdx, 1);
          siblings.splice(toIdx, 0, moved);
          for (let i = 0; i < siblings.length; i++) {
            siblings[i].order = i * 10;
            await saveFolderToDB(siblings[i]);
          }
          showToast('Folder order updated', 'success');
          if (typeof onReordered === 'function') onReordered();
        });
      });
    }

    function renderBookCardHtml(f, mode = 'bank') {
      const qs = getQuestionsInFolder(f.id, true);
      const st = computeGroupStats(qs);
      const subCount = state.folders.filter((x) => x.parentId === f.id).length;
      const grad = BOOK_THEMES[f.theme] || BOOK_THEMES.indigo;
      const dragAttrs = mode === 'bank'
        ? `draggable="true" data-drag-folder-id="${escapeHtml(f.id)}" title="Drag to reorder"`
        : '';

      if (f.isBook) {
        return `
          <div class="group relative rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-200 flex flex-col justify-between min-h-[250px] bg-gradient-to-br ${grad} cursor-pointer" data-open-folder="${escapeHtml(f.id)}" data-folder-ctx="${mode}" ${dragAttrs}>
            ${f.coverImageDataUrl ? `<img src="${f.coverImageDataUrl}" alt="${escapeHtml(f.name)}" class="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition duration-300" />` : ''}
            <div class="relative z-10 p-4 flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-xs">ForgePrep Book</span>
              <div class="flex items-center gap-1.5">
                ${mode === 'bank' ? '<span class="text-white/60 hover:text-white cursor-grab text-xs px-1 select-none" title="Drag to reorder">⋮⋮</span>' : ''}
                <span class="text-xl">${escapeHtml(f.icon || '📘')}</span>
              </div>
            </div>
            <div class="relative z-10 p-4 pt-2 space-y-2">
              <h3 class="text-lg font-extrabold leading-tight tracking-tight">${escapeHtml(f.name)}</h3>
              ${f.subtitle ? `<p class="text-[11px] text-white/75 line-clamp-2">${escapeHtml(f.subtitle)}</p>` : ''}
              <div class="pt-2 space-y-1.5">
                <div class="flex items-center justify-between text-[11px] text-white/85">
                  <span><strong>${st.total}</strong> Qs${subCount > 0 ? ` • ${subCount} subfolders` : ''}</span>
                  <span>${st.pctSolved}% solved</span>
                </div>
                <div class="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                  <div class="h-full bg-emerald-400 rounded-full" style="width:${st.pctSolved}%"></div>
                </div>
              </div>
              <div class="pt-2 flex items-center gap-1.5">
                <button type="button" data-prac-folder="${escapeHtml(f.id)}" class="flex-1 py-1.5 px-2.5 rounded-lg bg-white text-slate-900 hover:bg-blue-50 text-xs font-bold shadow-xs transition">
                  Practice →
                </button>
                <button type="button" data-open-folder="${escapeHtml(f.id)}" data-folder-ctx="${mode}" class="py-1.5 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition">
                  Open
                </button>
                <button type="button" data-report-folder="${escapeHtml(f.id)}" class="p-1.5 rounded-lg bg-white/15 hover:bg-rose-500/80 text-white/85 hover:text-white transition" title="Report error in this Book (Send to Dev)">
                  <i data-lucide="flag" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
          </div>`;
      }

      return `
        <div class="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 p-4 shadow-xs hover:shadow-md transition cursor-pointer flex flex-col justify-between gap-3" data-open-folder="${escapeHtml(f.id)}" data-folder-ctx="${mode}" ${dragAttrs}>
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-xl shrink-0">${escapeHtml(f.icon || '📁')}</div>
              <div class="min-w-0">
                <h3 class="font-bold text-slate-900 text-sm truncate">${escapeHtml(f.name)}</h3>
                <p class="text-[11px] text-slate-500 truncate">${st.total} Q${st.total === 1 ? '' : 's'}${subCount > 0 ? ` • ${subCount} subfolder${subCount > 1 ? 's' : ''}` : ''}</p>
              </div>
            </div>
            ${mode === 'bank' ? '<span class="text-slate-400 hover:text-slate-600 cursor-grab text-xs px-1 select-none shrink-0" title="Drag to reorder">⋮⋮</span>' : ''}
          </div>
          <div class="space-y-1.5">
            <div class="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div class="h-full bg-blue-600 rounded-full" style="width:${st.pctSolved}%"></div>
            </div>
            <div class="flex items-center justify-between text-[11px]">
              <span class="text-slate-500">${st.pctSolved}% completed</span>
              <div class="flex items-center gap-1.5">
                <button type="button" data-report-folder="${escapeHtml(f.id)}" class="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error in this Folder (Send to Dev)">
                  <i data-lucide="flag" class="w-3 h-3"></i>
                </button>
                <button type="button" data-prac-folder="${escapeHtml(f.id)}" class="font-semibold text-blue-600 hover:text-blue-800">Practice →</button>
              </div>
            </div>
          </div>
        </div>`;
    }

    function buildFolderBreadcrumbs(folderId) {
      const chain = [];
      let cur = state.folders.find((f) => f.id === folderId);
      while (cur) {
        chain.unshift(cur);
        cur = cur.parentId ? state.folders.find((f) => f.id === cur.parentId) : null;
      }
      return chain;
    }

    function renderBank() {
      // Update KPI pills (Practice Bank questions only — saved tests live exclusively in the Tests tab)
      const bankPracticeQs = state.questions.filter((q) => !q.isTestOnly && !q.savedTestId && !q.sourceTestId);
      document.getElementById('stat-total-q').textContent = bankPracticeQs.length;
      document.getElementById('stat-subjects-count').textContent = new Set(bankPracticeQs.map((q) => q.subject).filter(Boolean)).size;
      document.getElementById('stat-bookmarked-count').textContent = bankPracticeQs.filter((q) => q.bookmarked).length;
      const totalAtt = bankPracticeQs.reduce((acc, q) => acc + (q.stats?.attempts || 0), 0);
      const totalCor = bankPracticeQs.reduce((acc, q) => acc + (q.stats?.correct || 0), 0);
      document.getElementById('stat-accuracy').textContent = totalAtt > 0 ? `${Math.round((totalCor / totalAtt) * 100)}%` : '—';

      // Subtab pill styles
      document.querySelectorAll('.bank-subtab').forEach((btn) => {
        const active = btn.dataset.bankSubtab === state.bankSubTab;
        btn.className = active
          ? 'bank-subtab px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold bg-blue-600 text-white shadow-xs transition'
          : 'bank-subtab px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition';
      });

      document.getElementById('bank-panel-subjects').classList.toggle('hidden', state.bankSubTab !== 'subjects');
      document.getElementById('bank-panel-books').classList.toggle('hidden', state.bankSubTab !== 'books');
      document.getElementById('bank-panel-all').classList.toggle('hidden', state.bankSubTab !== 'all');
      const customPanel = document.getElementById('bank-panel-custom');
      if (customPanel) customPanel.classList.toggle('hidden', state.bankSubTab !== 'custom');

      if (state.bankSubTab === 'subjects') renderBankSubjectsPanel();
      else if (state.bankSubTab === 'books') renderBankBooksPanel();
      else if (state.bankSubTab === 'custom') updatePracticeCustomCount();
      else renderBankAllQuestions();

      if (window.lucide) lucide.createIcons();
    }

    function renderBankBooksPanel() {
      const container = document.getElementById('bank-panel-books');
      const curId = state.bankOpenFolderId;

      if (!curId) {
        const rootBooks = sortFoldersByOrder(state.folders.filter((f) => !f.parentId && f.isBook));
        const rootFolders = sortFoldersByOrder(state.folders.filter((f) => !f.parentId && !f.isBook));

        container.innerHTML = `
          <div class="space-y-5">
            <div>
              <div class="flex flex-wrap items-start sm:items-center justify-between gap-2 mb-3">
                <div class="min-w-0">
                  <p class="text-[11px] font-bold uppercase tracking-wider text-blue-600">My Bookshelf</p>
                  <h2 class="text-base font-bold text-slate-900">Custom Revision Books <span class="hidden sm:inline text-[11px] font-normal text-slate-400 ml-1">• Drag ⋮⋮ to reorder</span></h2>
                </div>
                <button type="button" id="books-create-quick-btn" class="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0">+ Create Book</button>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                ${rootBooks.map((b) => renderBookCardHtml(b, 'bank')).join('')}
                ${rootBooks.length === 0 ? '<div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">No books yet. Click <strong>New Book / Folder</strong> to create your first custom Book!</div>' : ''}
              </div>
            </div>

            ${rootFolders.length > 0 ? `
              <div>
                <h2 class="text-sm font-bold text-slate-800 mb-2.5">Folders <span class="text-[11px] font-normal text-slate-400 ml-1">• Drag ⋮⋮ to reorder</span></h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  ${rootFolders.map((f) => renderBookCardHtml(f, 'bank')).join('')}
                </div>
              </div>` : ''}
          </div>`;
        const quickBtn = document.getElementById('books-create-quick-btn');
        if (quickBtn) quickBtn.addEventListener('click', () => openFolderModal(null, ''));
        bindFolderDragAndDrop(container, renderBankBooksPanel);
        return;
      }

      // Inside a Book or Folder
      const folder = state.folders.find((f) => f.id === curId);
      if (!folder) { state.bankOpenFolderId = ''; renderBankBooksPanel(); return; }
      const crumbs = buildFolderBreadcrumbs(curId);
      const children = sortFoldersByOrder(state.folders.filter((f) => f.parentId === curId));
      const directQs = getQuestionsInFolder(curId, false);
      state.bankLastVisibleIds = directQs.map((q) => q.id);
      const allQs = getQuestionsInFolder(curId, true);

      container.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div class="flex items-center gap-2 min-w-0 flex-wrap">
            <button type="button" data-open-folder="" data-folder-ctx="bank" class="text-xs font-semibold text-blue-600 hover:underline">Bookshelf</button>
            ${crumbs.map((c) => `<span class="text-slate-300">›</span><button type="button" data-open-folder="${escapeHtml(c.id)}" data-folder-ctx="bank" class="text-xs font-bold ${c.id === curId ? 'text-slate-900' : 'text-blue-600 hover:underline'}">${escapeHtml(c.icon || '')} ${escapeHtml(c.name)}</button>`).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="fld-prac-this-btn" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs">Practice (${allQs.length})</button>
            <button type="button" id="fld-new-sub-btn" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">+ Subfolder</button>
            <button type="button" id="fld-report-this-btn" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-rose-200 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-xs font-semibold transition" title="Report error in this Folder (Send to Dev)">
              <i data-lucide="flag" class="w-3.5 h-3.5"></i>
              <span>Report</span>
            </button>
            <button type="button" id="fld-edit-this-btn" class="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold">Edit</button>
            <button type="button" id="fld-del-this-btn" class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold">Delete</button>
          </div>
        </div>

        ${children.length > 0 ? `
          <div>
            <p class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Subfolders</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              ${children.map((ch) => renderBookCardHtml(ch, 'bank')).join('')}
            </div>
          </div>` : ''}

        <div id="bank-book-dual-axis-slot"></div>
        ${renderImageHealthBannerHtml(allQs, 'book-folder')}
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Questions in ${escapeHtml(folder.name)} (${directQs.length})</p>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            ${directQs.length > 0 ? directQs.slice(0, 80).map((q) => renderQuestionBankCard(q, true)).join('') : `
              <div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                <p class="text-xs font-semibold text-slate-700 mb-1">No questions directly in this folder yet</p>
                <p class="text-[11px] text-slate-500">Switch to <strong>All Questions</strong> and click <strong>+ Book/Folder</strong> on any question to add it here.</p>
              </div>`}
          </div>
        </div>
      `;

      document.getElementById('fld-prac-this-btn').addEventListener('click', () => startPracticeWithList(allQs, `${folder.icon || ''} ${folder.name}`));
      document.getElementById('fld-new-sub-btn').addEventListener('click', () => openFolderModal(null, curId));
      document.getElementById('fld-report-this-btn')?.addEventListener('click', () => {
        openReportIssueModal('Other PDF Parsing Issue', {
          kind: 'book_folder',
          label: `${folder.isBook ? 'Book' : 'Folder'}: ${folder.name} (${allQs.length} Qs)`,
          affectedLabel: folder.name,
          folderId: folder.id,
          questionCount: allQs.length
        });
      });
      document.getElementById('fld-edit-this-btn').addEventListener('click', () => openFolderModal(folder, folder.parentId || ''));
      document.getElementById('fld-del-this-btn').addEventListener('click', () => {
        const subCount = state.folders.filter((x) => x.parentId === folder.id).length;
        const kindLabel = folder.isBook ? 'Book' : (folder.parentId ? 'Sub-folder' : 'Folder');
        openModal(
          `Delete ${kindLabel} "${folder.name}"?`,
          `This action is irreversible. Permanently delete ${kindLabel.toLowerCase()} "${folder.name}"${subCount ? ` and its ${subCount} sub-folder(s)` : ''}? (${allQs.length} linked question(s) will remain in your Question Bank.)`,
          `Delete ${kindLabel}`,
          async () => {
            const parent = folder.parentId || '';
            await deleteFolderFromDB(folder.id);
            state.bankOpenFolderId = parent;
            renderBank();
            showToast('Deleted folder', 'info');
          },
          true
        );
      });
      if (typeof window.mountBookDualAxisFilterUI === 'function') {
        window.mountBookDualAxisFilterUI(document.getElementById('bank-book-dual-axis-slot'), folder, allQs, 'bank');
      }
      bindFolderDragAndDrop(container, renderBankBooksPanel);
    }

    function renderSubjectHeaderBanner(subj, qs, backAttr, pracBtnId) {
      const st = computeGroupStats(qs);
      const sty = getSubjectStyle(subj);
      const r = 28, circ = 2 * Math.PI * r;
      const offset = circ - (st.pctSolved / 100) * circ;
      return `
        <div class="rounded-2xl bg-gradient-to-r ${sty.bg} border border-slate-200/80 p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-3">
              <button type="button" ${backAttr} class="p-2 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-slate-700 shadow-xs">
                <i data-lucide="arrow-left" class="w-4 h-4"></i>
              </button>
              <div class="w-10 h-10 rounded-xl bg-white shadow-xs border border-slate-200 flex items-center justify-center text-xl">${sty.icon}</div>
              <div>
                <p class="text-[10px] font-bold uppercase tracking-wider text-blue-600">Subject Overview</p>
                <h2 class="text-lg sm:text-xl font-extrabold text-slate-900">${escapeHtml(subj)}</h2>
              </div>
            </div>
            <button type="button" id="${pracBtnId}" class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm">
              Practice All ${escapeHtml(subj)} (${st.total}) →
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-4">
            <div class="flex items-center gap-3">
              <svg width="68" height="68" class="-rotate-90 shrink-0">
                <circle cx="34" cy="34" r="${r}" stroke="#e2e8f0" stroke-width="6" fill="none"></circle>
                <circle cx="34" cy="34" r="${r}" stroke="${sty.ring}" stroke-width="6" fill="none" stroke-dasharray="${circ}" stroke-dashoffset="${offset}" stroke-linecap="round"></circle>
              </svg>
              <div>
                <p class="text-xl font-extrabold text-slate-900">${st.pctSolved}% <span class="text-xs font-medium text-slate-500">solved</span></p>
                <p class="text-xs text-slate-600"><strong>${st.solved}</strong> of ${st.total} questions</p>
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <div class="bg-white/90 border border-slate-200/80 rounded-xl px-3.5 py-2 min-w-[85px]">
                <p class="text-[10px] font-semibold text-slate-500">Accuracy</p>
                <p class="text-sm font-bold text-slate-900">${st.attempts > 0 ? st.accuracy + '%' : '—'}</p>
              </div>
              <div class="bg-white/90 border border-slate-200/80 rounded-xl px-3.5 py-2 min-w-[85px]">
                <p class="text-[10px] font-semibold text-emerald-600">Correct</p>
                <p class="text-sm font-bold text-emerald-700">${st.correct}</p>
              </div>
              <div class="bg-white/90 border border-slate-200/80 rounded-xl px-3.5 py-2 min-w-[85px]">
                <p class="text-[10px] font-semibold text-rose-600">Wrong</p>
                <p class="text-sm font-bold text-rose-700">${st.wrong}</p>
              </div>
            </div>
          </div>
        </div>`;
    }

    function getBarAccentClass(name, level) {
      const s = String(name || '').toLowerCase();
      if (s.includes('phys')) return 'bg-blue-600';
      if (s.includes('chem')) return 'bg-emerald-500';
      if (s.includes('math')) return 'bg-violet-600';
      if (s.includes('bio')) return 'bg-teal-500';
      if (level === 'module') return 'bg-indigo-500';
      if (level === 'exercise') return 'bg-sky-500';
      return 'bg-blue-500';
    }

    function bindFolderTestBarActions(container) {
      container.querySelectorAll('[data-test-take]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation(); launchSavedTest(btn.dataset.testTake, 'cbt');
      }));
      container.querySelectorAll('[data-test-prac]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation(); launchSavedTest(btn.dataset.testPrac, 'practice');
      }));
      container.querySelectorAll('[data-test-syl]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation(); openSyllabusModal(btn.dataset.testSyl);
      }));
      container.querySelectorAll('[data-test-qpdf]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.testQpdf);
        if (t) openQuestionPdfModal({ sourcePdfId: t.sourcePdfId, sourcePdf: t.title, pageNum: 1 });
      }));
      container.querySelectorAll('[data-test-spdf]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.testSpdf);
        if (t) openSolutionPdfModal({ solutionPdfId: t.solutionPdfId, sourcePdf: t.title });
      }));
      container.querySelectorAll('[data-test-del]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = state.savedTests.find((x) => x.id === btn.dataset.testDel);
        if (!t) return;
        openModal('Delete Saved Test', `Delete "${t.title}"? Questions inside this test will also be removed.`, 'Delete Test', async () => {
          const ids = new Set(t.questionIds || []);
          for (const qid of ids) {
            const q = state.questions.find((x) => x.id === qid && x.sourceTestId === t.id);
            if (q) await deleteQuestionFromDB(q.id);
          }
          state.savedTests = state.savedTests.filter((x) => x.id !== t.id);
          persistSavedTests();
          renderTestsHub();
          renderBank();
          showToast('Saved test deleted.');
        }, true);
      }));
    }

    function renderBankSubjectsPanel() {
      const container = document.getElementById('bank-panel-subjects');
      const subj = state.bankOpenSubject;
      const showKeys = document.getElementById('bank-show-answers')?.checked ?? true;
      // Practice-bank questions ONLY (Saved Tests appear exclusively in the Tests tab!)
      const bookIdSet = new Set((state.folders || []).filter((f) => f && f.isBook).map((f) => f.id));
      const isDedicatedBookQ = (q) => Boolean(
        q && (q.bookOnly || q.bookName || (Array.isArray(q.folderIds) && q.folderIds.some((fid) => bookIdSet.has(fid))))
      );
      const practiceQsAll = state.questions.filter((q) => !q.isTestOnly && !q.savedTestId && !q.sourceTestId && !isDedicatedBookQ(q));
      const savedTestsAll = [];

      if (!subj) {
        const subjects = getOrderedSubjects([
          ...practiceQsAll.map((q) => q.subject || 'General'),
          ...savedTestsAll.map((t) => t.subject).filter((s) => s && s !== 'All Subjects (PCM)'),
          ...state.hierFolders.map((f) => f.subject).filter(Boolean)
        ]);
        container.innerHTML = `
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs font-semibold text-slate-500">${subjects.length} Subject${subjects.length === 1 ? '' : 's'}</p>
              <button type="button" id="bank-add-subject-btn" class="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition">+ Add Subject</button>
            </div>
            <div id="bank-add-subject-bar" class="hidden bg-white rounded-xl border border-blue-300 p-3 shadow-2xs flex flex-wrap items-center gap-2">
              <input type="text" id="bank-new-subject-input" placeholder="Subject name (e.g. Biology, Computer Science, English...)" class="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <button type="button" id="bank-new-subject-save" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">Create</button>
              <button type="button" id="bank-new-subject-cancel" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold">Cancel</button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              ${subjects.map((s) => {
                const qs = practiceQsAll.filter((q) => (q.subject || 'General') === s);
                const ts = savedTestsAll.filter((t) => t.subject === s);
                const st = computeGroupStats(qs);
                const extraChaps = Array.from(new Set([
                  ...Object.keys(state.categories?.tree?.[s] || {}),
                  ...qs.map((q) => q.topic).filter(Boolean),
                  ...ts.map((t) => t.topic).filter(Boolean),
                  ...state.hierFolders.filter((f) => f.level === 'chapter' && f.subject === s).map((f) => f.topic)
                ]));
                const chapCount = getSubjectChapterSections(s, extraChaps).reduce((acc, sec) => acc + sec.chapters.length, 0);
                const accent = getBarAccentClass(s, 'subject');
                return `
                  <div class="group bg-white rounded-xl border border-slate-200 hover:border-blue-400 p-4 shadow-2xs hover:shadow-sm transition cursor-pointer flex flex-col justify-between gap-3" data-bank-subj="${escapeHtml(s)}">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <h3 class="font-extrabold text-slate-900 text-sm sm:text-base truncate group-hover:text-blue-700 transition">${escapeHtml(s)}</h3>
                        <p class="text-[11px] text-slate-500 mt-0.5 truncate">${chapCount} Chapter${chapCount === 1 ? '' : 's'} • ${st.total} Q${st.total === 1 ? '' : 's'}${ts.length ? ` • ${ts.length} Test${ts.length > 1 ? 's' : ''}` : ''}</p>
                        <div class="flex items-center gap-1.5 mt-2 text-[11px]">
                          <span class="font-semibold text-slate-700">${st.solved}/${st.total} solved</span>
                          ${st.attempted > 0 ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">${st.accuracy}% Acc</span>` : ''}
                        </div>
                      </div>
                      <div class="relative w-14 h-14 shrink-0 flex items-center justify-center">
                        <svg class="fp-ring-svg w-full h-full" viewBox="0 0 60 60">
                          <circle class="fp-ring-track" cx="30" cy="30" r="26" stroke-width="5"></circle>
                          <circle class="fp-ring-fill" cx="30" cy="30" r="26" stroke-width="5" stroke-dasharray="163.36" stroke-dashoffset="${(163.36 * (1 - (st.pctSolved || 0) / 100)).toFixed(2)}"></circle>
                        </svg>
                        <span class="absolute text-[11px] font-extrabold text-slate-800 tabular-nums">${st.pctSolved}%</span>
                      </div>
                    </div>
                    <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button type="button" data-report-hier="subject" data-rep-subj="${escapeHtml(s)}" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error in ${escapeHtml(s)}">
                        <i data-lucide="flag" class="w-3 h-3"></i><span>Report</span>
                      </button>
                      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold group-hover:opacity-90 transition">Open →</span>
                    </div>
                  </div>`;
              }).join('')}
            </div>
          </div>`;
        const addSubjBtn = document.getElementById('bank-add-subject-btn');
        const addSubjBar = document.getElementById('bank-add-subject-bar');
        const addSubjInp = document.getElementById('bank-new-subject-input');
        const commitNewSubj = async () => {
          const val = (addSubjInp?.value || '').trim();
          if (!val) { showToast('Enter a subject name.', 'error'); return; }
          addSubjectToStore(val);
          await saveCategoriesToDB();
          renderBank();
          renderPracticeHub();
          renderHome();
          showToast(`Added subject "${val}"!`, 'success');
        };
        addSubjBtn?.addEventListener('click', () => {
          addSubjBar?.classList.remove('hidden');
          addSubjInp?.focus();
        });
        document.getElementById('bank-new-subject-cancel')?.addEventListener('click', () => {
          if (addSubjInp) addSubjInp.value = '';
          addSubjBar?.classList.add('hidden');
        });
        document.getElementById('bank-new-subject-save')?.addEventListener('click', commitNewSubj);
        addSubjInp?.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); commitNewSubj(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); addSubjBar?.classList.add('hidden'); }
        });
        return;
      }

      const subjQs = practiceQsAll.filter((q) => (q.subject || 'General') === subj);
      const subjTests = savedTestsAll.filter((t) => t.subject === subj);
      const chap = state.bankOpenChapter;
      const mod = state.bankOpenModule;
      const ex = state.bankOpenExercise;

      const crumbBar = (items, pracLabel, pracCount, addBtnHtml = '') => `
        <div class="hier-crumb-bar bg-white rounded-xl border border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
          <div class="hier-crumb-trail flex items-center gap-1.5 flex-wrap text-xs">
            <button type="button" data-bank-nav="root" class="font-semibold text-blue-600 hover:underline">All Subjects</button>
            ${items.map((c, idx) => `<span class="text-slate-300">›</span><button type="button" data-bank-nav="${c.nav}" class="font-bold ${idx === items.length - 1 ? 'text-slate-900' : 'text-blue-600 hover:underline'}">${escapeHtml(c.label)}</button>`).join('')}
          </div>
          <div class="hier-crumb-actions flex flex-wrap items-center gap-1.5">
            ${addBtnHtml}
            <button type="button" data-report-hier="hierarchy" data-rep-subj="${escapeHtml(subj)}" data-rep-chap="${escapeHtml(chap || '')}" data-rep-mod="${escapeHtml(mod || '')}" data-rep-ex="${escapeHtml(ex || '')}" class="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-rose-200 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-xs font-semibold transition" title="Report error in ${escapeHtml(pracLabel)} (Send to Dev)" aria-label="Report error">
              <i data-lucide="flag" class="w-3.5 h-3.5"></i>
              <span class="hidden sm:inline">Report</span>
            </button>
            ${pracCount > 0 ? `<button type="button" id="bank-hier-prac-btn" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs whitespace-nowrap max-w-full truncate">Practice<span class="hidden sm:inline"> ${escapeHtml(pracLabel)}</span> (${pracCount}) →</button>` : ''}
          </div>
        </div>`;

      // Level 1: Chapters (ABOVE Module / GRP / SQB / RACE) — Grouped Sections
      if (!chap) {
        const extraChapters = Array.from(new Set([
          ...Object.keys(state.categories?.tree?.[subj] || {}),
          ...subjQs.map((q) => q.topic).filter(Boolean),
          ...subjTests.map((t) => t.topic).filter(Boolean),
          ...state.hierFolders.filter((f) => f.level === 'chapter' && f.subject === subj).map((f) => f.topic)
        ]));
        const chapQuery = (state.bankChapterSearch || '').trim().toLowerCase();
        const sections = getSubjectChapterSections(subj, extraChapters);
        const directSubjQs = subjQs.filter((q) => !q.topic);
        const directSubjTests = subjTests.filter((t) => !t.topic);
        const sortedDirect = sortAndFilterQuestions(directSubjQs, 'bank');
        state.bankLastVisibleIds = sortedDirect.map((q) => q.id);
        const accent = getBarAccentClass(subj, 'chapter');
        const bankBulkSt = getBulkChapState('bank', subj);
        const bankVisibleChaps = [];
        const bankEmptyChaps = [];

        const renderChapterCard = (ch, secId) => {
          const chQs = subjQs.filter((q) => (q.topic || '') === ch);
          const chTs = subjTests.filter((t) => (t.topic || '') === ch);
          const st = computeGroupStats(chQs);
          bankVisibleChaps.push(ch);
          if (chQs.length === 0 && chTs.length === 0) bankEmptyChaps.push(ch);
          const isSel = bankBulkSt.active && bankBulkSt.selected.has(ch);
          const modList = Array.from(new Set([
            ...chQs.map((q) => q.module).filter(Boolean),
            ...chTs.map((t) => t.module).filter(Boolean)
          ])).sort();
          return `
            <div class="group rounded-xl border ${isSel ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-300' : 'bg-white border-slate-200 hover:border-blue-400'} px-3.5 py-3 shadow-2xs hover:shadow-sm transition cursor-pointer flex items-center justify-between gap-2.5" data-bank-open-chap="${escapeHtml(ch)}" data-chap-sec-id="${escapeHtml(secId)}" ${hfCardAttrs('chapter', subj, ch, '', '')} ${bankBulkSt.active ? 'draggable="false"' : ''}>
              <div class="flex items-center gap-2.5 min-w-0">
                ${bankBulkSt.active
                  ? `<input type="checkbox" data-bank-chap-chk="${escapeHtml(ch)}" ${isSel ? 'checked' : ''} class="w-4 h-4 rounded accent-blue-600 shrink-0 cursor-pointer" />`
                  : `<span class="text-slate-300 group-hover:text-slate-400 cursor-grab active:cursor-grabbing text-xs select-none shrink-0" title="Drag onto center of another chapter to merge, or edges to reorder">⋮⋮</span>`}
                <span class="w-1 h-8 rounded-full ${accent} shrink-0"></span>
                <div class="min-w-0">
                  <h3 class="font-bold text-slate-900 text-sm truncate group-hover:text-blue-700 transition">${escapeHtml(ch)}</h3>
                  <p class="text-[11px] text-slate-500 mt-0.5 truncate">${modList.length ? modList.join(' • ') : 'Open chapter'}</p>
                </div>
              </div>
              <div class="flex items-center gap-2.5 shrink-0">
                <div class="text-right">
                  ${chQs.length > 0 ? `<span class="text-xs font-bold text-slate-700">${st.total} Q${st.total === 1 ? '' : 's'}</span>` : ''}
                  ${chTs.length > 0 ? `<span class="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">${chTs.length} Test${chTs.length > 1 ? 's' : ''}</span>` : ''}
                  ${chQs.length === 0 && chTs.length === 0 ? `<span class="text-[11px] text-slate-400">0 Qs</span>` : ''}
                </div>
                ${bankBulkSt.active ? '' : `
                <button type="button" data-report-hier="chapter" data-rep-subj="${escapeHtml(subj)}" data-rep-chap="${escapeHtml(ch)}" class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error in ${escapeHtml(ch)}">
                  <i data-lucide="flag" class="w-3.5 h-3.5"></i>
                </button>
                <span class="text-slate-400 group-hover:text-blue-600 font-bold text-base transition">›</span>`}
              </div>
            </div>`;
        };

        const renderedSections = sections.map((sec, secIdx) => {
          const filteredChaps = chapQuery
            ? sec.chapters.filter((ch) => ch.toLowerCase().includes(chapQuery))
            : sec.chapters;
          if (chapQuery && filteredChaps.length === 0) return '';
          const canMoveUp = !sec.isVirtualOther && secIdx > 0;
          const canMoveDown = !sec.isVirtualOther && secIdx < sections.filter((s) => !s.isVirtualOther).length - 1;
          return `
            <div class="space-y-2.5 rounded-xl transition" data-chap-sec-wrap="${escapeHtml(sec.id)}" data-chap-drop-sec="${escapeHtml(sec.id)}">
              <div class="flex items-center justify-between gap-2 rounded-lg px-1 py-0.5 transition" ${sec.isVirtualOther ? '' : `draggable="true" data-sec-drag-id="${escapeHtml(sec.id)}"`}>
                <div class="flex items-center gap-2 min-w-0" data-sec-header="${escapeHtml(sec.id)}">
                  ${sec.isVirtualOther ? '' : '<span class="text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing text-xs select-none" title="Drag category to reorder">⋮⋮</span>'}
                  <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-500" data-sec-title="${escapeHtml(sec.id)}">${escapeHtml(sec.name)}</h3>
                  <span class="text-[11px] font-semibold text-slate-400">(${filteredChaps.length})</span>
                  <button type="button" data-rename-sec="${escapeHtml(sec.id)}" data-rename-sec-cur="${escapeHtml(sec.name)}" class="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-blue-600 transition" title="Rename category">
                    <i data-lucide="pencil" class="w-3 h-3"></i>
                  </button>
                </div>
                ${sec.isVirtualOther ? '' : `
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" data-move-sec-up="${escapeHtml(sec.id)}" ${canMoveUp ? '' : 'disabled'} class="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 disabled:opacity-30 transition" title="Move category up">
                    <i data-lucide="arrow-up" class="w-3.5 h-3.5"></i>
                  </button>
                  <button type="button" data-move-sec-down="${escapeHtml(sec.id)}" ${canMoveDown ? '' : 'disabled'} class="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 disabled:opacity-30 transition" title="Move category down">
                    <i data-lucide="arrow-down" class="w-3.5 h-3.5"></i>
                  </button>
                  <button type="button" data-del-sec="${escapeHtml(sec.id)}" data-del-sec-name="${escapeHtml(sec.name)}" data-del-sec-cnt="${sec.chapters.length}" class="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-red-600 transition" title="Delete category">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                  </button>
                </div>`}
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5" data-chap-drop-sec="${escapeHtml(sec.id)}">
                ${filteredChaps.length > 0
                  ? filteredChaps.map((ch) => renderChapterCard(ch, sec.id)).join('')
                  : `<div class="col-span-full rounded-xl border border-dashed border-slate-200 px-4 py-3 text-[11px] text-slate-400 text-center" data-chap-drop-sec="${escapeHtml(sec.id)}">Empty category — drag a chapter here or click + Add Chapter</div>`}
              </div>
            </div>`;
        }).join('');

        container.innerHTML = `
          ${renderSubjectHeaderBanner(subj, subjQs, 'data-bank-nav="root"', 'bank-prac-subj-all')}
          <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-2.5">
              <div class="flex items-center gap-2 flex-1 min-w-[200px] max-w-sm">
                <input type="text" id="bank-chap-search" value="${escapeHtml(state.bankChapterSearch || '')}" placeholder="Search chapters..." class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" id="bank-chap-select-toggle" class="px-2.5 py-1.5 rounded-lg ${bankBulkSt.active ? 'bg-blue-600 text-white border border-blue-600' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'} text-xs font-semibold transition flex items-center gap-1.5">
                  <i data-lucide="check-square" class="w-3.5 h-3.5"></i> ${bankBulkSt.active ? 'Cancel Select' : 'Select Chapters'}
                </button>
                <div class="relative" id="bank-chap-new-wrap">
                  <button type="button" id="bank-chap-new-btn" class="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition inline-flex items-center gap-1" title="Add Chapter or Category (or drag ⋮⋮ / right-click chapters to manage)">
                    <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                    <span>Add</span>
                    <i data-lucide="chevron-down" class="w-3 h-3 opacity-75"></i>
                  </button>
                  <div id="bank-chap-new-menu" class="hidden absolute left-0 sm:left-auto sm:right-0 top-full mt-1 w-44 max-w-[calc(100vw-24px)] rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-30 text-xs">
                    <button type="button" data-hf-add="chapter" data-hf-subj="${escapeHtml(subj)}" class="w-full px-3 py-2 text-left hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-2 transition">+ Add Chapter</button>
                    <button type="button" id="bank-add-category-btn" class="w-full px-3 py-2 text-left hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-2 transition">+ Add Category</button>
                  </div>
                </div>
              </div>
            </div>
            ${renderBulkChapterBarHtml('bank', subj, bankVisibleChaps, bankEmptyChaps)}
            <div id="bank-add-category-bar" class="hidden bg-white rounded-xl border border-blue-300 p-3 shadow-2xs flex flex-wrap items-center gap-2">
              <input type="text" id="bank-new-category-input" placeholder="Category name (e.g. Mechanics, Organic Chemistry, Calculus...)" class="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <button type="button" id="bank-new-category-save" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">Add Category</button>
              <button type="button" id="bank-new-category-cancel" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold">Cancel</button>
            </div>
            ${renderedSections || '<div class="bg-white rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">No chapters match your search.</div>'}
            ${directSubjTests.length > 0 ? `
              <div class="space-y-2 pt-2 border-t border-slate-200">
                <p class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Mock Tests in ${escapeHtml(subj)} (${directSubjTests.length})</p>
                <div class="space-y-2">${directSubjTests.map((t) => renderSavedTestBar(t)).join('')}</div>
              </div>` : ''}
            ${directSubjQs.length > 0 ? `
              <div class="space-y-2.5 pt-2 border-t border-slate-200">
                <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Questions directly in ${escapeHtml(subj)} (${sortedDirect.length})</p>
                ${renderSortFilterBarHtml('bank', directSubjQs.length, sortedDirect.length)}
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  ${sortedDirect.map((q) => renderQuestionBankCard(q, showKeys)).join('')}
                </div>
              </div>` : ''}
          </div>`;
        document.getElementById('bank-prac-subj-all')?.addEventListener('click', () => startPracticeWithList(sortAndFilterQuestions(subjQs, 'bank'), subj));
        const searchInp = document.getElementById('bank-chap-search');
        if (searchInp) {
          searchInp.addEventListener('input', (e) => {
            const pos = e.target.selectionStart;
            state.bankChapterSearch = e.target.value;
            renderBankSubjectsPanel();
            const restored = document.getElementById('bank-chap-search');
            if (restored) { restored.focus(); restored.setSelectionRange(pos, pos); }
          });
        }
        // + Add menu & + Add Category bar
        const chapNewBtn = document.getElementById('bank-chap-new-btn');
        const chapNewMenu = document.getElementById('bank-chap-new-menu');
        chapNewBtn?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          chapNewMenu?.classList.toggle('hidden');
        });
        chapNewMenu?.addEventListener('click', () => chapNewMenu.classList.add('hidden'));
        const addCatBtn = document.getElementById('bank-add-category-btn');
        const addCatBar = document.getElementById('bank-add-category-bar');
        const addCatInp = document.getElementById('bank-new-category-input');
        const commitNewCat = () => {
          const val = (addCatInp?.value || '').trim();
          if (!val) { showToast('Enter a category name.', 'error'); return; }
          addCategoryToSubject(subj, val);
          renderBank();
          renderPracticeHub();
          showToast(`Added category "${val}"!`, 'success');
        };
        addCatBtn?.addEventListener('click', () => {
          chapNewMenu?.classList.add('hidden');
          addCatBar?.classList.remove('hidden');
          addCatInp?.focus();
        });
        document.getElementById('bank-new-category-cancel')?.addEventListener('click', () => {
          if (addCatInp) addCatInp.value = '';
          addCatBar?.classList.add('hidden');
        });
        document.getElementById('bank-new-category-save')?.addEventListener('click', commitNewCat);
        addCatInp?.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); commitNewCat(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); addCatBar?.classList.add('hidden'); }
        });
        // Category reorder buttons & delete
        container.querySelectorAll('[data-move-sec-up]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (moveCategoryInSubject(subj, btn.dataset.moveSecUp, -1)) {
              renderBank();
              renderPracticeHub();
            }
          });
        });
        container.querySelectorAll('[data-move-sec-down]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (moveCategoryInSubject(subj, btn.dataset.moveSecDown, 1)) {
              renderBank();
              renderPracticeHub();
            }
          });
        });
        container.querySelectorAll('[data-del-sec]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const secId = btn.dataset.delSec;
            const secName = btn.dataset.delSecName || 'Category';
            const cnt = parseInt(btn.dataset.delSecCnt || '0', 10);
            const secObj = sections.find((s) => s.id === secId);
            const secChaps = new Set(secObj?.chapters || []);
            const affectedQs = subjQs.filter((q) => secChaps.has(q.topic || '')).length;
            openModal(
              `Delete Category "${secName}"?`,
              `This action is irreversible. Remove category "${secName}" (${cnt} chapter(s), ${affectedQs} question(s))? Chapters and questions will NOT be deleted — chapters will shift into an adjacent category.`,
              'Delete Category',
              () => {
                deleteCategoryFromSubject(subj, secId);
                renderBank();
                renderPracticeHub();
                showToast(`Deleted category "${secName}" (${affectedQs} question(s) kept safe).`);
              },
              true
            );
          });
        });
        // Drag-and-drop category reordering
        let draggedSecId = null;
        container.querySelectorAll('[data-sec-drag-id]').forEach((hdr) => {
          hdr.addEventListener('dragstart', (e) => {
            if (e.target.closest('[data-hf-card]')) return;
            draggedSecId = hdr.dataset.secDragId;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/examforge-sec', draggedSecId);
            hdr.closest('[data-chap-sec-wrap]')?.classList.add('opacity-50');
          });
          hdr.addEventListener('dragend', () => {
            draggedSecId = null;
            container.querySelectorAll('[data-chap-sec-wrap]').forEach((w) => w.classList.remove('opacity-50', 'ring-2', 'ring-blue-400', 'bg-blue-50/40'));
          });
        });
        container.querySelectorAll('[data-chap-sec-wrap]').forEach((wrap) => {
          wrap.addEventListener('dragover', (e) => {
            if (draggedSecId && wrap.dataset.chapSecWrap !== draggedSecId) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              wrap.classList.add('ring-2', 'ring-blue-400', 'bg-blue-50/40');
            }
          });
          wrap.addEventListener('dragleave', () => {
            wrap.classList.remove('ring-2', 'ring-blue-400', 'bg-blue-50/40');
          });
          wrap.addEventListener('drop', (e) => {
            wrap.classList.remove('ring-2', 'ring-blue-400', 'bg-blue-50/40');
            if (!draggedSecId) return;
            const dstId = wrap.dataset.chapSecWrap;
            if (dstId && dstId !== draggedSecId) {
              e.preventDefault();
              e.stopPropagation();
              const rect = wrap.getBoundingClientRect();
              const after = e.clientY > rect.top + rect.height / 2;
              if (reorderCategoryInSubject(subj, draggedSecId, dstId, after)) {
                renderBank();
                renderPracticeHub();
              }
            }
            draggedSecId = null;
          });
        });
        container.querySelectorAll('[data-rename-sec]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const secId = btn.dataset.renameSec;
            const curName = btn.dataset.renameSecCur || '';
            const hdr = container.querySelector(`[data-sec-header="${CSS.escape(secId)}"]`);
            if (!hdr) return;
            hdr.innerHTML = `
              <input type="text" class="px-2.5 py-1 rounded-lg border border-blue-400 bg-white text-xs font-bold uppercase tracking-wider text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" value="${escapeHtml(curName)}" data-sec-edit-input="${escapeHtml(secId)}" />
              <button type="button" data-sec-edit-save="${escapeHtml(secId)}" class="px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold">Save</button>
              <button type="button" data-sec-edit-cancel="${escapeHtml(secId)}" class="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold">Cancel</button>`;
            const inp = hdr.querySelector(`[data-sec-edit-input="${CSS.escape(secId)}"]`);
            if (inp) { inp.focus(); inp.select(); }
            const commit = () => {
              const val = (inp?.value || '').trim();
              if (val) {
                renameCategoryInSubject(subj, secId, val);
                showToast(`Renamed category to "${val}"`, 'success');
              }
              renderBank();
              renderPracticeHub();
            };
            hdr.querySelector(`[data-sec-edit-save="${CSS.escape(secId)}"]`)?.addEventListener('click', commit);
            hdr.querySelector(`[data-sec-edit-cancel="${CSS.escape(secId)}"]`)?.addEventListener('click', () => renderBank());
            inp?.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
              else if (ev.key === 'Escape') { ev.preventDefault(); renderBank(); }
            });
          });
        });
        bindBulkChapterBarEvents('bank', subj, bankVisibleChaps, bankEmptyChaps, renderBank);
        container.querySelectorAll('[data-bank-chap-chk]').forEach((chk) => {
          chk.addEventListener('click', (e) => {
            e.stopPropagation();
            const ch = chk.dataset.bankChapChk || '';
            if (chk.checked) bankBulkSt.selected.add(ch);
            else bankBulkSt.selected.delete(ch);
            renderBank();
          });
        });
        container.querySelectorAll('[data-bank-open-chap]').forEach((el) => el.addEventListener('click', () => {
          const ch = el.dataset.bankOpenChap;
          if (bankBulkSt.active) {
            if (bankBulkSt.selected.has(ch)) bankBulkSt.selected.delete(ch);
            else bankBulkSt.selected.add(ch);
            renderBank();
            return;
          }
          state.bankOpenChapter = ch; state.bankOpenModule = ''; state.bankOpenExercise = ''; renderBank();
        }));
        bindFolderTestBarActions(container);
        bindSortFilterBar(container, 'bank', renderBank);
        if (window.lucide) lucide.createIcons();
        return;
      }

      const chapQs = subjQs.filter((q) => (q.topic || '') === chap);
      const chapTests = subjTests.filter((t) => (t.topic || '') === chap);

      // Level 2: Module / GRP / SQB / RACE — Sleek Bar Rows
      if (!mod) {
        const modules = Array.from(new Set([
          ...chapQs.map((q) => q.module).filter(Boolean),
          ...chapTests.map((t) => t.module).filter(Boolean),
          ...state.hierFolders.filter((f) => f.level === 'module' && f.subject === subj && f.topic === chap).map((f) => f.module)
        ])).sort();
        const directChapQs = chapQs.filter((q) => !q.module);
        const directChapTests = chapTests.filter((t) => !t.module);
        const sortedDirect = sortAndFilterQuestions(directChapQs, 'bank');
        state.bankLastVisibleIds = sortedDirect.map((q) => q.id);

        const addModBtn = `
          <div class="hier-mod-actions-wrap relative">
            <button type="button" id="bank-chap-tools-btn" class="sm:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold whitespace-nowrap transition" aria-expanded="false" aria-haspopup="true">
              <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-slate-500"></i>
              <span>Tools</span>
              <i data-lucide="chevron-down" class="w-3 h-3 text-slate-400"></i>
            </button>
            <div id="bank-chap-tools-menu" class="hier-mod-actions hidden sm:flex sm:flex-wrap sm:items-center sm:gap-1.5">
              <button type="button" data-rev-sheet-chap="${escapeHtml(chap)}" class="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition whitespace-nowrap" title="View all 1-line takeaway notes for ${escapeHtml(chap)}">📝 Revision Sheet</button>
              <button type="button" data-rerender-hd-chap="${escapeHtml(chap)}" class="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition whitespace-nowrap" title="Re-render crops in this chapter at 2.2x WebP from stored PDFs (zero lost progress)">✨ Re-Render HD</button>
              <button type="button" data-reparse-pdf-chap="${escapeHtml(chap)}" class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition whitespace-nowrap" title="Re-run latest parser on stored PDF while keeping bookmarks, stats &amp; notes">🔄 Re-Parse PDF</button>
              <button type="button" data-autocat-chap="${escapeHtml(chap)}" class="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition whitespace-nowrap" title="Assign O-1, S-1, O-2, S-2, JM, JA sub-folders without losing progress">📂 Auto-Categorize Sub-Folders</button>
              <button type="button" data-hf-add="module" data-hf-subj="${escapeHtml(subj)}" data-hf-chap="${escapeHtml(chap)}" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold whitespace-nowrap">+ Add Folder</button>
            </div>
          </div>`;
        container.innerHTML = `
          ${crumbBar([{ label: subj, nav: 'subj' }, { label: chap, nav: 'chap' }], chap, chapQs.length, addModBtn)}
          <div class="space-y-4">
            ${modules.length > 0 ? `
              <div>
                <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 truncate">Collections in ${escapeHtml(chap)}<span class="hidden sm:inline"> (Module / GRP / SQB / RACE)</span></p>
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  ${modules.map((m) => {
                    const mQs = chapQs.filter((q) => (q.module || '') === m);
                    const mTs = chapTests.filter((t) => (t.module || '') === m);
                    const isTestOnlyFolder = mTs.length > 0 && mQs.length === 0;
                    const st = computeGroupStats(mQs);
                    const exList = Array.from(new Set(mQs.map((q) => q.exercise).filter(Boolean)));
                    return `
                      <div class="group bg-white rounded-xl border ${isTestOnlyFolder ? 'border-indigo-200 hover:border-indigo-400' : 'border-slate-200 hover:border-blue-400'} px-4 py-3 shadow-2xs hover:shadow-sm transition cursor-pointer flex items-center justify-between gap-3" data-bank-open-mod="${escapeHtml(m)}" ${hfCardAttrs('module', subj, chap, m, '')}>
                        <div class="flex items-center gap-3 min-w-0">
                          <span class="w-1 h-8 rounded-full ${isTestOnlyFolder ? 'bg-indigo-600' : 'bg-emerald-500'} shrink-0"></span>
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5">
                              <h3 class="font-bold text-slate-900 text-sm truncate group-hover:text-blue-700 transition">${escapeHtml(m)}</h3>
                              ${isTestOnlyFolder ? `<span class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">Mock Tests</span>` : ''}
                            </div>
                            <p class="text-[11px] text-slate-500 mt-0.5 truncate">${isTestOnlyFolder ? `${mTs.length} Saved Test${mTs.length > 1 ? 's' : ''}` : (exList.length > 0 ? exList.join(' • ') : `${st.solved}/${st.total} solved`)}</p>
                          </div>
                        </div>
                        <div class="flex items-center gap-2.5 shrink-0">
                          ${isTestOnlyFolder
                            ? `<span class="text-xs font-bold text-indigo-700">${mTs.length} Test${mTs.length > 1 ? 's' : ''}</span>`
                            : `<span class="text-xs font-bold text-slate-700">${st.total} Q${st.total === 1 ? '' : 's'}</span>`}
                          <button type="button" data-report-hier="module" data-rep-subj="${escapeHtml(subj)}" data-rep-chap="${escapeHtml(chap)}" data-rep-mod="${escapeHtml(m)}" class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error in ${escapeHtml(m)}">
                            <i data-lucide="flag" class="w-3.5 h-3.5"></i>
                          </button>
                          <span class="text-slate-400 group-hover:text-blue-600 font-bold text-base transition">›</span>
                        </div>
                      </div>`;
                  }).join('')}
                </div>
              </div>` : ''}
            ${directChapTests.length > 0 ? `
              <div class="space-y-2 ${modules.length > 0 ? 'pt-2 border-t border-slate-200' : ''}">
                <p class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Mock Tests in ${escapeHtml(chap)} (${directChapTests.length})</p>
                <div class="space-y-2">${directChapTests.map((t) => renderSavedTestBar(t)).join('')}</div>
              </div>` : ''}
            ${directChapQs.length > 0 ? `
              <div class="space-y-2.5 ${modules.length > 0 || directChapTests.length > 0 ? 'pt-2 border-t border-slate-200' : ''}">
                <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Questions in ${escapeHtml(chap)} (${sortedDirect.length})</p>
                ${renderSortFilterBarHtml('bank', directChapQs.length, sortedDirect.length)}
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  ${sortedDirect.map((q) => renderQuestionBankCard(q, showKeys)).join('')}
                </div>
              </div>` : (modules.length === 0 && directChapTests.length === 0 ? '<div class="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">This chapter is empty. Click <strong>+ Add Folder</strong> or save a Mock Test / Questions here.</div>' : '')}
          </div>`;
        document.getElementById('bank-hier-prac-btn')?.addEventListener('click', () => startPracticeWithList(sortAndFilterQuestions(chapQs, 'bank'), `${subj} › ${chap}`));
        const chapToolsBtn = document.getElementById('bank-chap-tools-btn');
        const chapToolsMenu = document.getElementById('bank-chap-tools-menu');
        if (chapToolsBtn && chapToolsMenu) {
          const closeChapTools = () => {
            chapToolsMenu.classList.add('hidden');
            chapToolsBtn.setAttribute('aria-expanded', 'false');
          };
          chapToolsBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const willOpen = chapToolsMenu.classList.contains('hidden');
            chapToolsMenu.classList.toggle('hidden', !willOpen);
            chapToolsBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
          });
          chapToolsMenu.addEventListener('click', () => closeChapTools());
          if (window._fpChapToolsDocClose) document.removeEventListener('click', window._fpChapToolsDocClose);
          window._fpChapToolsDocClose = (ev) => {
            if (!ev.target.closest('.hier-mod-actions-wrap')) closeChapTools();
          };
          document.addEventListener('click', window._fpChapToolsDocClose);
        }
        container.querySelector('[data-rev-sheet-chap]')?.addEventListener('click', () => {
          window.openChapterRevisionSheetModal?.({ subject: subj, chapter: chap });
        });
        container.querySelector('[data-rerender-hd-chap]')?.addEventListener('click', () => {
          window.rerenderQuestionCropsInHd?.(chapQs, { scopeLabel: `${subj} › ${chap}` });
        });
        container.querySelector('[data-reparse-pdf-chap]')?.addEventListener('click', () => {
          window.promptReparseScopeStoredPdfs?.(chapQs, `${subj} › ${chap}`);
        });
        container.querySelectorAll('[data-bank-open-mod]').forEach((el) => el.addEventListener('click', () => {
          state.bankOpenModule = el.dataset.bankOpenMod; state.bankOpenExercise = ''; renderBank();
        }));
        bindFolderTestBarActions(container);
        bindSortFilterBar(container, 'bank', renderBank);
        return;
      }

      const modQs = chapQs.filter((q) => (q.module || '') === mod);
      const modTests = chapTests.filter((t) => (t.module || '') === mod);

      // Level 3: Inside Module/GRP/RACE — Enforces Folder Exclusivity (Tests OR Practice Questions)
      if (!ex) {
        if (modTests.length > 0 && modQs.length === 0) {
          state.bankLastVisibleIds = [];
          container.innerHTML = `
            ${crumbBar([{ label: subj, nav: 'subj' }, { label: chap, nav: 'chap' }, { label: mod, nav: 'mod' }], mod, 0)}
            <div class="space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <p class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Saved Mock Tests in ${escapeHtml(mod)} (${modTests.length})</p>
                <span class="text-[11px] text-slate-400">Mock Test folder — click Take Test or Practice</span>
              </div>
              <div class="space-y-2">${modTests.map((t) => renderSavedTestBar(t)).join('')}</div>
            </div>`;
          bindFolderTestBarActions(container);
          return;
        }

        const exercises = Array.from(new Set([
          ...modQs.map((q) => q.exercise).filter(Boolean),
          ...state.hierFolders.filter((f) => f.level === 'exercise' && f.subject === subj && f.topic === chap && f.module === mod).map((f) => f.exercise)
        ])).sort();
        const directModQs = modQs.filter((q) => !q.exercise);
        const sortedDirect = sortAndFilterQuestions(directModQs, 'bank');
        state.bankLastVisibleIds = sortedDirect.map((q) => q.id);

        const addExBtn = `
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-rerender-hd-mod="${escapeHtml(mod)}" class="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition" title="Re-render crops in this folder at 2.2x WebP from stored PDFs (zero lost progress)">✨ Re-Render HD</button>
            <button type="button" data-reparse-pdf-mod="${escapeHtml(mod)}" class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition" title="Re-run latest parser on stored PDF while keeping bookmarks, stats &amp; notes">🔄 Re-Parse PDF</button>
            <button type="button" data-autocat-mod="${escapeHtml(mod)}" class="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition" title="Assign O-1, S-1, O-2, S-2, JM, JA sub-folders without losing progress">📂 Auto-Categorize Sub-Folders</button>
            <button type="button" data-hf-add="exercise" data-hf-subj="${escapeHtml(subj)}" data-hf-chap="${escapeHtml(chap)}" data-hf-mod="${escapeHtml(mod)}" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">+ Add Sub-folder</button>
          </div>`;
        container.innerHTML = `
          ${crumbBar([{ label: subj, nav: 'subj' }, { label: chap, nav: 'chap' }, { label: mod, nav: 'mod' }], mod, modQs.length, addExBtn)}
          <div class="space-y-4">
            ${modTests.length > 0 ? `
              <div class="space-y-2">
                <p class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Saved Mock Tests (${modTests.length})</p>
                <div class="space-y-2">${modTests.map((t) => renderSavedTestBar(t)).join('')}</div>
              </div>` : ''}
            ${exercises.length > 0 ? `
              <div>
                <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Sub-folders (${exercises.length})</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  ${exercises.map((exName) => {
                    const exQs = modQs.filter((q) => (q.exercise || '') === exName);
                    const st = computeGroupStats(exQs);
                    return `
                      <div class="group bg-white rounded-xl border border-slate-200 hover:border-indigo-400 px-4 py-3 shadow-2xs hover:shadow-sm transition cursor-pointer flex items-center justify-between gap-3" data-bank-open-ex="${escapeHtml(exName)}" ${hfCardAttrs('exercise', subj, chap, mod, exName)}>
                        <div class="flex items-center gap-3 min-w-0">
                          <span class="w-1 h-7 rounded-full bg-indigo-500 shrink-0"></span>
                          <div class="min-w-0">
                            <h3 class="font-bold text-slate-900 text-sm truncate group-hover:text-indigo-700 transition">${escapeHtml(exName)}</h3>
                            <p class="text-[11px] text-slate-500 mt-0.5">${st.pctSolved}% solved</p>
                          </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <span class="text-xs font-bold text-slate-700">${st.total} Q${st.total === 1 ? '' : 's'}</span>
                          <button type="button" data-report-hier="exercise" data-rep-subj="${escapeHtml(subj)}" data-rep-chap="${escapeHtml(chap)}" data-rep-mod="${escapeHtml(mod)}" data-rep-ex="${escapeHtml(exName)}" class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error in ${escapeHtml(exName)}">
                            <i data-lucide="flag" class="w-3.5 h-3.5"></i>
                          </button>
                          <span class="text-slate-400 group-hover:text-indigo-600 font-bold text-base transition">›</span>
                        </div>
                      </div>`;
                  }).join('')}
                </div>
              </div>` : ''}
            ${directModQs.length > 0 ? `
              <div class="space-y-2.5 ${exercises.length > 0 || modTests.length > 0 ? 'pt-2 border-t border-slate-200' : ''}">
                <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Questions in ${escapeHtml(mod)} (${sortedDirect.length})</p>
                ${renderSortFilterBarHtml('bank', directModQs.length, sortedDirect.length)}
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  ${sortedDirect.map((q) => renderQuestionBankCard(q, showKeys)).join('')}
                </div>
              </div>` : (exercises.length === 0 && modTests.length === 0 ? '<div class="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">No questions or sub-folders here yet.</div>' : '')}
          </div>`;
        document.getElementById('bank-hier-prac-btn')?.addEventListener('click', () => startPracticeWithList(sortAndFilterQuestions(modQs, 'bank'), `${subj} › ${chap} › ${mod}`));
        container.querySelector('[data-rerender-hd-mod]')?.addEventListener('click', () => {
          window.rerenderQuestionCropsInHd?.(modQs, { scopeLabel: `${chap} › ${mod}` });
        });
        container.querySelector('[data-reparse-pdf-mod]')?.addEventListener('click', () => {
          window.promptReparseScopeStoredPdfs?.(modQs, `${chap} › ${mod}`);
        });
        container.querySelectorAll('[data-bank-open-ex]').forEach((el) => el.addEventListener('click', () => {
          state.bankOpenExercise = el.dataset.bankOpenEx; renderBank();
        }));
        bindFolderTestBarActions(container);
        bindSortFilterBar(container, 'bank', renderBank);
        return;
      }

      // Level 4: Questions inside selected Exercise Sub-folder
      const rawLeafQs = modQs.filter((q) => (q.exercise || '') === ex);
      const leafQs = sortAndFilterQuestions(rawLeafQs, 'bank');
      state.bankLastVisibleIds = leafQs.map((q) => q.id);
      const crumbs = [{ label: subj, nav: 'subj' }, { label: chap, nav: 'chap' }, { label: mod, nav: 'mod' }, { label: ex, nav: 'ex' }];
      container.innerHTML = `
        ${crumbBar(crumbs, ex, leafQs.length)}
        <div class="space-y-3">
          ${renderImageHealthBannerHtml(rawLeafQs, 'bank-leaf')}
          ${renderSortFilterBarHtml('bank', rawLeafQs.length, leafQs.length)}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            ${leafQs.length > 0 ? leafQs.map((q) => renderQuestionBankCard(q, showKeys)).join('') : '<div class="col-span-full bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">No questions match this filter.</div>'}
          </div>
        </div>`;
      document.getElementById('bank-hier-prac-btn')?.addEventListener('click', () => startPracticeWithList(leafQs, crumbs.map((c) => c.label).join(' › ')));
      bindSortFilterBar(container, 'bank', renderBank);
    }

    function renderImageHealthBannerHtml(list, scopeKey = 'bank') {
      if (typeof window.diagnoseQuestionImageHealth !== 'function' || !Array.isArray(list) || list.length === 0) return '';
      const diag = window.diagnoseQuestionImageHealth(list);
      if (!diag || diag.missingCount === 0) return '';
      return `
        <div data-img-health-banner="${escapeHtml(scopeKey)}" class="rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <div class="min-w-0">
            <span class="font-bold">⚠️ ${diag.missingCount} question${diag.missingCount === 1 ? '' : 's'} missing image crop in local DB</span>
            <span class="text-amber-800 ml-1">(${diag.recoverableCount} auto-recoverable from stored PDFs${diag.unrecoverableCount > 0 ? `, ${diag.unrecoverableCount} need PDF re-import/recrop` : ''})</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${diag.recoverableCount > 0
              ? `<button type="button" data-recover-missing-batch="${escapeHtml(scopeKey)}" data-recover-ids="${escapeHtml(diag.recoverable.map((q) => q.id).join(','))}" class="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold shadow-2xs">Repair ${diag.recoverableCount} Image${diag.recoverableCount === 1 ? '' : 's'}</button>`
              : ''}
          </div>
        </div>`;
    }

    function renderQuestionBankCard(q, showKeys) {
      const diffColor = { Easy: 'text-emerald-600 bg-emerald-500/10', Medium: 'text-amber-600 bg-amber-500/10', Hard: 'text-rose-600 bg-rose-500/10' };
      const breadcrumb = [q.subject, q.topic, q.module, q.exercise].filter(Boolean);
      const qFolders = (q.folderIds || []).map((id) => state.folders.find((f) => f.id === id)).filter(Boolean);
      const isSel = state.bankSelectedIds.has(q.id);
      const isBm = typeof isQuestionBookmarked === 'function' ? isQuestionBookmarked(q) : !!q.bookmarked;
      const shouldLazyHydrate = !q.imageDataUrl && (q._isLightStub || (!q._missingImageInDb && !String(q.text || '').trim()));
      if (shouldLazyHydrate) scheduleHydrateVisibleBankImages();
      return `
        <div data-bank-qcard="${escapeHtml(q.id)}" class="bg-white rounded-2xl border ${isSel ? 'border-blue-500 ring-2 ring-blue-200 bg-blue-50/20' : 'border-slate-200/80 hover:border-blue-400'} p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 transition shadow-2xs cursor-pointer" title="Click to open in Practice Mode • Hold right-click to open Question PDF page">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <input type="checkbox" data-bank-select-q="${escapeHtml(q.id)}" ${isSel ? 'checked' : ''} class="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer" title="Select for Move / Copy / Delete" />
                <span class="text-[11px] font-semibold text-slate-500 truncate">
                  ${breadcrumb.map((b, i) => `<span class="${i === 0 ? 'text-blue-600 font-bold' : ''}">${escapeHtml(b)}</span>`).join(' <span class="text-slate-300">›</span> ')}
                </span>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${diffColor[q.difficulty] || diffColor.Medium}">${escapeHtml(q.difficulty)}</span>
                <span class="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md ${isParagraphType(q.type) ? 'bg-violet-500/10 text-violet-700' : 'bg-slate-100 text-slate-600'}">${escapeHtml(q.type)}</span>
                ${(q.solution || q.solutionImageDataUrl) ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600">Sol ✓</span>` : ''}
                <button data-action="bookmark" data-id="${escapeHtml(q.id)}" class="p-1 rounded-lg hover:bg-slate-100 shrink-0 ${isBm ? 'text-amber-500' : 'text-slate-400'}" title="Bookmark">
                  <i data-lucide="bookmark" class="w-4 h-4 ${isBm ? 'fill-amber-400' : ''}"></i>
                </button>
              </div>
            </div>
            ${qFolders.length > 0 ? `<div class="flex flex-wrap items-center gap-1.5">${qFolders.map((f) => `<span class="inline-flex items-center gap-1 text-[10px] font-semibold bg-indigo-500/10 text-indigo-600 px-2 py-0.5 rounded-md">${escapeHtml(f.icon || '📘')} ${escapeHtml(f.name)}</span>`).join('')}</div>` : ''}
            ${(q.paragraphImageDataUrl || q.paragraphText) ? `
              <div class="rounded-xl border border-violet-200/80 bg-violet-50/40 p-2 space-y-1">
                <p class="text-[10px] font-bold text-violet-800">${escapeHtml(q.paragraphTitle || 'Paragraph / Passage')}</p>
                ${q.paragraphImageDataUrl ? `<img src="${q.paragraphImageDataUrl}" alt="Passage" class="max-w-full max-h-28 h-auto rounded border border-violet-200 bg-white" />` : ''}
                ${q.paragraphText ? `<p class="text-[11px] text-violet-900 line-clamp-2 whitespace-pre-line">${escapeHtml(q.paragraphText)}</p>` : ''}
              </div>` : ''}
            ${q.imageDataUrl
              ? `<img src="${q.imageDataUrl}" alt="Question" class="max-w-full max-h-44 h-auto rounded-lg border border-slate-200 bg-white" />`
              : (shouldLazyHydrate
                  ? `<div data-lazy-qimg="${escapeHtml(q.id)}" class="h-24 rounded-lg border border-slate-200 bg-slate-50 animate-pulse flex items-center justify-center text-[11px] text-slate-400">Loading question image...</div>`
                  : (q._missingImageInDb && !String(q.text || '').trim() && typeof renderMissingQImageFallbackHtml === 'function' ? renderMissingQImageFallbackHtml(q) : ''))}
            ${q.text ? `<p class="text-xs sm:text-sm text-slate-800 leading-relaxed line-clamp-3">${escapeHtml(q.text)}</p>` : ''}
          </div>
          <div class="pt-2 border-t border-slate-100/90 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div class="flex items-center gap-2 text-slate-400 min-w-0 truncate">
              ${showKeys && q.type !== 'Subjective' ? `<span class="font-semibold text-emerald-700 bg-emerald-500/10 px-2 py-0.5 rounded-md shrink-0">Key: ${escapeHtml(q.correctAnswer)}</span>` : ''}
              <span class="truncate">${escapeHtml(q.sourcePdf || 'Manual')}</span>
            </div>
            <div class="flex flex-wrap items-center gap-0.5">
              <button data-action="assign-folder" data-id="${escapeHtml(q.id)}" class="px-2 py-1 rounded-lg text-indigo-600 hover:bg-indigo-50 font-semibold" title="Add to Book or Folder">+ Book</button>
              ${(q.sourcePdfId || state.storedPdfs.some((p) => p.role === 'questions')) ? `<button data-action="view-q-pdf" data-id="${escapeHtml(q.id)}" class="px-2 py-1 rounded-lg text-blue-600 hover:bg-blue-50 font-semibold" title="Open Question PDF">Q PDF</button>` : ''}
              ${(q.solutionPdfId || state.storedPdfs.some((p) => p.role === 'solutions')) ? `<button data-action="verify-sol" data-id="${escapeHtml(q.id)}" class="px-2 py-1 rounded-lg text-emerald-600 hover:bg-emerald-50 font-semibold" title="Open Solution PDF">Sol PDF</button>` : ''}
              <button data-action="report" data-id="${escapeHtml(q.id)}" class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error on this question (Send to Dev)">
                <i data-lucide="flag" class="w-3.5 h-3.5"></i>
              </button>
              <button data-action="edit" data-id="${escapeHtml(q.id)}" class="px-2 py-1 rounded-lg text-slate-500 hover:bg-slate-100 font-semibold">Edit</button>
              <button data-action="delete" data-id="${escapeHtml(q.id)}" class="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold">Delete</button>
            </div>
          </div>
        </div>`;
    }

    function renderBankAllQuestions() {
      const search = document.getElementById('bank-search').value.trim().toLowerCase();
      const subj = document.getElementById('bank-filter-subject').value;
      const chap = document.getElementById('bank-filter-chapter').value;
      const mod = document.getElementById('bank-filter-module').value;
      const ex = document.getElementById('bank-filter-exercise').value;
      const diff = document.getElementById('bank-filter-difficulty').value;
      const type = document.getElementById('bank-filter-type').value;
      const onlyBookmarked = document.getElementById('bank-filter-bookmarked').checked;
      const showKeys = document.getElementById('bank-show-answers').checked;
      const includeTests = document.getElementById('bank-all-include-tests')?.checked ?? true;
      const hiddenDupIds = (typeof getHiddenSolvedDuplicateIdSet === 'function') ? getHiddenSolvedDuplicateIdSet() : null;

      const basePool = includeTests
        ? state.questions
        : state.questions.filter((q) => !q.isTestOnly && !q.savedTestId && !q.sourceTestId);

      const filtered = basePool.filter((q) => {
        if (hiddenDupIds && hiddenDupIds.size > 0 && hiddenDupIds.has(q.id)) return false;
        if (subj !== 'ALL' && q.subject !== subj) return false;
        if (chap !== 'ALL' && q.topic !== chap) return false;
        if (mod !== 'ALL' && q.module !== mod) return false;
        if (ex !== 'ALL' && q.exercise !== ex) return false;
        if (diff !== 'ALL' && q.difficulty !== diff) return false;
        if (type !== 'ALL' && q.type !== type) return false;
        if (onlyBookmarked && !q.bookmarked) return false;
        if (search) {
          const hay = `${q.text} ${q.subject} ${q.topic} ${q.module} ${q.exercise} ${q.sourcePdf}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

      const cntBadge = document.getElementById('bank-all-total-count');
      if (cntBadge) {
        cntBadge.textContent = filtered.length === basePool.length
          ? `${filtered.length} Total Qs${includeTests ? ' (incl. Tests)' : ' (Bank only)'}`
          : `Showing ${filtered.length} of ${basePool.length} Qs`;
      }
      const listEl = document.getElementById('bank-list');
      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="col-span-full bg-white rounded-2xl border border-slate-200 p-10 text-center"><p class="text-sm font-semibold text-slate-700 mb-1">No matching questions found</p><p class="text-xs text-slate-500">Adjust your filters or import questions from a PDF.</p></div>`;
        return;
      }
      const allSort = document.getElementById('bank-all-sort')?.value || 'asc';
      filtered.sort((a, b) => {
        const qa = getQuestionOrderValue(a), qb = getQuestionOrderValue(b);
        const sameGroup = (a.sourcePdf || '') === (b.sourcePdf || '') && (a.topic || '') === (b.topic || '') && (a.module || '') === (b.module || '') && (a.exercise || '') === (b.exercise || '');
        const cmp = (sameGroup && qa && qb && qa !== qb) ? (qa - qb) : ((a.createdAt || 0) - (b.createdAt || 0));
        return allSort === 'desc' ? -cmp : cmp;
      });
      state.bankLastVisibleIds = filtered.map((q) => q.id);
      listEl.innerHTML = filtered.map((q) => renderQuestionBankCard(q, showKeys)).join('');
    }

    // ==================== FOLDER / BOOK MODAL HELPERS ====================
    function openFolderModal(editFolder = null, defaultParentId = '') {
      document.getElementById('fld-edit-id').value = editFolder ? editFolder.id : '';
      document.getElementById('folder-modal-title').innerHTML = editFolder
        ? '<i data-lucide="pencil" class="w-4 h-4 text-blue-600"></i><span>Edit Book / Folder</span>'
        : '<i data-lucide="book-plus" class="w-4 h-4 text-blue-600"></i><span>Create Book or Folder</span>';
      document.getElementById('fld-name').value = editFolder ? editFolder.name : '';
      document.getElementById('fld-subtitle').value = editFolder ? (editFolder.subtitle || '') : '';
      document.getElementById('fld-icon').value = editFolder ? (editFolder.icon || '📘') : (defaultParentId ? '📁' : '📘');
      document.getElementById('fld-theme').value = editFolder ? (editFolder.theme || 'indigo') : 'indigo';
      setFolderDraftKind(editFolder ? !!editFolder.isBook : !defaultParentId);

      // Populate parent dropdown (excluding self & descendants)
      const excluded = editFolder ? getFolderDescendantIds(editFolder.id) : new Set();
      const parentSel = document.getElementById('fld-parent');
      parentSel.innerHTML = '<option value="">Root Library (Top Level)</option>' +
        state.folders.filter((f) => !excluded.has(f.id)).map((f) => {
          const path = buildFolderBreadcrumbs(f.id).map((c) => c.name).join(' › ');
          return `<option value="${escapeHtml(f.id)}">${escapeHtml(f.icon || '')} ${escapeHtml(path)}</option>`;
        }).join('');
      parentSel.value = editFolder ? (editFolder.parentId || '') : defaultParentId;

      state.folderDraftCover = editFolder ? (editFolder.coverImageDataUrl || '') : '';
      const prev = document.getElementById('fld-cover-preview');
      const clr = document.getElementById('fld-clear-cover-btn');
      if (state.folderDraftCover) { prev.src = state.folderDraftCover; prev.classList.remove('hidden'); clr.classList.remove('hidden'); }
      else { prev.classList.add('hidden'); clr.classList.add('hidden'); }
      document.getElementById('fld-cover-input').value = '';
      document.getElementById('folder-modal').classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    function setFolderDraftKind(isBook) {
      state.folderDraftIsBook = isBook;
      document.getElementById('fld-kind-book').className = isBook
        ? 'py-2 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-700 font-semibold'
        : 'py-2 rounded-xl border border-slate-200 bg-white text-slate-600 font-medium';
      document.getElementById('fld-kind-folder').className = !isBook
        ? 'py-2 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-700 font-semibold'
        : 'py-2 rounded-xl border border-slate-200 bg-white text-slate-600 font-medium';
    }

    function openAssignFolderModal(qId) {
      const q = state.questions.find((x) => x.id === qId);
      if (!q) return;
      state.assignTargetQId = qId;
      const cur = new Set(q.folderIds || []);
      const list = document.getElementById('assign-folder-list');
      if (state.folders.length === 0) {
        list.innerHTML = '<p class="text-xs text-slate-500 text-center py-4">No books or folders yet. Create one first!</p>';
      } else {
        list.innerHTML = state.folders.map((f) => {
          const path = buildFolderBreadcrumbs(f.id).map((c) => c.name).join(' › ');
          return `
            <label class="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs">
              <input type="checkbox" data-assign-fid="${escapeHtml(f.id)}" ${cur.has(f.id) ? 'checked' : ''} class="rounded border-slate-300 text-blue-600" />
              <span class="text-base">${escapeHtml(f.icon || '📘')}</span>
              <span class="font-semibold text-slate-800 truncate">${escapeHtml(path)}</span>
            </label>`;
        }).join('');
      }
      document.getElementById('assign-folder-modal').classList.remove('hidden');
    }
