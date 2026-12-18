    function renderStagedQueue() {
      const totalStaged = state.staged.length;
      const missingCount = state.staged.filter((it) => !hasStagedAnswer(it)).length;
      document.getElementById('staged-count-badge').textContent = totalStaged;
      document.getElementById('save-all-staged-btn').disabled = totalStaged === 0;
      document.getElementById('clear-staged-btn').classList.toggle('hidden', totalStaged === 0);
      const hasBatchArchive = Array.isArray(state.batchReportArchive) && state.batchReportArchive.length > 0;
      document.getElementById('staged-open-report-btn')?.classList.toggle('hidden', totalStaged === 0 && !hasBatchArchive);

      const missBtn = document.getElementById('staged-filter-missing-btn');
      const missCntEl = document.getElementById('staged-missing-count');
      if (missBtn) {
        if (totalStaged === 0) {
          missBtn.classList.add('hidden');
          state.stagedFilterMissingOnly = false;
          state.stagedFilterTestGroup = '';
        } else {
          missBtn.classList.remove('hidden');
          if (missCntEl) missCntEl.textContent = String(missingCount);
          if (missingCount === 0 && state.stagedFilterMissingOnly) {
            state.stagedFilterMissingOnly = false;
            state.stagedFilterTestGroup = '';
          }
          if (state.stagedFilterMissingOnly) {
            missBtn.className = 'px-2 py-1 rounded-md text-[10px] font-bold border border-rose-600 bg-rose-600 text-white shadow-2xs transition';
            missBtn.innerHTML = `Showing No Answer (${missingCount}) ✕`;
          } else if (missingCount > 0) {
            missBtn.className = 'px-2 py-1 rounded-md text-[10px] font-bold border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 transition';
            missBtn.innerHTML = `<span id="staged-missing-count">${missingCount}</span> Missing Keys`;
          } else {
            missBtn.className = 'px-2 py-1 rounded-md text-[10px] font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 transition';
            missBtn.innerHTML = `All Answered ✓`;
          }
        }
      }

      const listEl = document.getElementById('staged-list');
      if (totalStaged === 0) {
        const saveFill = document.getElementById('save-all-staged-progress-fill');
        const saveLbl = document.getElementById('save-all-staged-label');
        const saveBtn = document.getElementById('save-all-staged-btn');
        if (saveFill) saveFill.style.width = '0%';
        if (saveLbl) saveLbl.textContent = state.pdfSaveMode === 'test' ? 'Save as Mock Test' : 'Save All Staged to Database';
        if (saveBtn) {
          const iconEl = saveBtn.querySelector('svg, i[data-lucide]');
          if (iconEl) {
            const freshI = document.createElement('i');
            freshI.setAttribute('data-lucide', 'database');
            freshI.className = 'w-4 h-4';
            iconEl.replaceWith(freshI);
            if (window.lucide) lucide.createIcons();
          }
        }
        listEl.innerHTML = `
          <div class="text-center py-9 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200">
            <p class="text-xs font-semibold text-slate-700 mb-1">No cropped questions staged yet</p>
            <p class="text-[11px] text-slate-500 leading-relaxed">Click <strong>1-Click Offline</strong> to extract your entire PDF + Solutions automatically, or slice manually with Line / Box Mode.</p>
          </div>`;
        renderMultiTestSplitBanner();
        return;
      }

      const batchPdfNames = Array.from(new Set(state.staged.map((it) => it.sourcePdfName).filter(Boolean)));
      if (state.stagedFilterPdf && !batchPdfNames.includes(state.stagedFilterPdf)) {
        state.stagedFilterPdf = '';
      }
      let visibleItems = state.staged;
      if (state.stagedFilterPdf) {
        visibleItems = visibleItems.filter((it) => it.sourcePdfName === state.stagedFilterPdf);
      }
      if (state.stagedFilterTestGroup) {
        visibleItems = visibleItems.filter((it) => it.testGroup === state.stagedFilterTestGroup);
      }
      if (state.stagedFilterMissingOnly) {
        visibleItems = visibleItems.filter((it) => !hasStagedAnswer(it));
      }

      const batchPdfBarHtml = batchPdfNames.length > 0
        ? `<div class="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-2 space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-[10.5px]">
              <span class="font-bold text-indigo-900">Batch Faults (${batchPdfNames.length} PDF${batchPdfNames.length === 1 ? '' : 's'})</span>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" id="staged-batch-export-errors-btn" class="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold shadow-2xs transition" title="Download a diagnostic ZIP containing all faulty questions & all affected source PDFs">Export All Errors ZIP</button>
                <button type="button" id="staged-batch-report-dev-btn" class="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold shadow-2xs transition" title="Send all faulty questions & affected PDFs to Developer">Report to Dev</button>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <button type="button" data-staged-pdf-filter="" class="px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${!state.stagedFilterPdf ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-100'}">All (${totalStaged})</button>
              ${batchPdfNames.map((pn) => {
                const cnt = state.staged.filter((x) => x.sourcePdfName === pn).length;
                const act = state.stagedFilterPdf === pn;
                return `<button type="button" data-staged-pdf-filter="${escapeHtml(pn)}" class="px-2 py-0.5 rounded-full text-[10px] font-semibold border transition truncate max-w-[180px] ${act ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-100'}" title="${escapeHtml(pn)}">${escapeHtml(pn)} (${cnt})</button>`;
              }).join('')}
            </div>
          </div>`
        : '';

      const filterBannerHtml = batchPdfBarHtml + ((state.stagedFilterMissingOnly || state.stagedFilterTestGroup)
        ? `<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800">
            <span class="font-semibold truncate">Filter: ${state.stagedFilterTestGroup ? `${escapeHtml(state.stagedFilterTestGroup)} • ` : ''}${state.stagedFilterMissingOnly ? `No Answer Only (${visibleItems.length})` : `${visibleItems.length} Qs`}</span>
            <div class="flex items-center gap-2 shrink-0">
              ${missingCount > 0 ? `<button type="button" id="staged-export-errors-btn" class="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold shadow-2xs transition" title="Download a diagnostic ZIP of all unanswered/glitched questions and PDFs">Export Errors</button><button type="button" id="staged-report-dev-btn" class="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold shadow-2xs transition" title="Upload this error ZIP directly to the ForgePrep developer so this parsing issue can be fixed">Report to Dev</button>` : ''}
              <button type="button" id="staged-clear-filter-btn" class="text-[10px] font-bold text-rose-700 underline hover:text-rose-900">Show All (${totalStaged})</button>
            </div>
          </div>`
        : '');

      if (visibleItems.length === 0) {
        listEl.innerHTML = filterBannerHtml + `
          <div class="text-center py-8 px-4 rounded-xl bg-emerald-50 border border-emerald-200">
            <p class="text-xs font-bold text-emerald-800">All questions in this view have answer keys ✓</p>
          </div>`;
        document.getElementById('staged-clear-filter-btn')?.addEventListener('click', () => {
          state.stagedFilterMissingOnly = false;
          state.stagedFilterTestGroup = '';
          renderStagedQueue();
        });
        renderPdfTestSectionSchemes();
        renderMultiTestSplitBanner();
        return;
      }

      const STAGED_PAGE_SIZE = 40;
      const totalPages = Math.max(1, Math.ceil(visibleItems.length / STAGED_PAGE_SIZE));
      if (!state.stagedPage || state.stagedPage < 1) state.stagedPage = 1;
      if (state.stagedPage > totalPages) state.stagedPage = totalPages;
      const pageStartIdx = (state.stagedPage - 1) * STAGED_PAGE_SIZE;
      const pageItems = visibleItems.slice(pageStartIdx, pageStartIdx + STAGED_PAGE_SIZE);
      const pagerHtml = totalPages > 1
        ? `<div class="sticky top-0 z-10 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100/95 backdrop-blur-xs border border-slate-200 shadow-xs text-[10.5px] text-slate-700">
            <span class="font-semibold">Showing ${pageStartIdx + 1}–${Math.min(pageStartIdx + STAGED_PAGE_SIZE, visibleItems.length)} of ${visibleItems.length} (Page ${state.stagedPage}/${totalPages})</span>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-staged-page="${Math.max(1, state.stagedPage - 1)}" ${state.stagedPage <= 1 ? 'disabled' : ''} class="px-2 py-0.5 rounded bg-white border border-slate-300 font-bold hover:bg-slate-50 disabled:opacity-40">← Prev</button>
              <button type="button" data-staged-page="${Math.min(totalPages, state.stagedPage + 1)}" ${state.stagedPage >= totalPages ? 'disabled' : ''} class="px-2 py-0.5 rounded bg-white border border-slate-300 font-bold hover:bg-slate-50 disabled:opacity-40">Next →</button>
            </div>
          </div>`
        : '';

      listEl.innerHTML = filterBannerHtml + pagerHtml + pageItems.map((item) => {
        const pathParts = [item.subject, item.topic, item.module, isSuppressedExercise(item.exercise) ? "" : item.exercise].filter(Boolean);
        const answered = hasStagedAnswer(item);
        const secShort = shortSectionLabel(item.section);
        return `
        <div draggable="true" data-staged-card="${item.qNum}" class="staged-card rounded-xl border ${answered ? 'border-slate-200 bg-slate-50/70' : 'border-rose-400 bg-rose-50/80 ring-1 ring-rose-200'} p-2.5 space-y-2 transition">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex flex-wrap items-center gap-1 min-w-0">
              <span class="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 p-0.5 shrink-0" title="Drag to reorder &amp; renumber">
                <i data-lucide="grip-vertical" class="w-3.5 h-3.5"></i>
              </span>
              <label class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md ${answered ? 'bg-blue-600' : 'bg-rose-600'} text-white font-bold text-[10px] whitespace-nowrap shrink-0" title="Edit question number">
                <span>${secShort ? `${escapeHtml(secShort)} #` : 'Q'}</span>
                <input type="number" min="1" data-staged-qnum-edit="${item.qNum}" value="${item.qNum}" class="w-10 ${answered ? 'bg-blue-700/80' : 'bg-rose-700/80'} text-white text-center font-bold text-[10px] rounded px-1 py-0 focus:outline-none focus:ring-1 focus:ring-white" />
              </label>
              ${!answered ? `<span class="text-[10px] font-bold text-rose-700 bg-rose-100 border border-rose-200 px-1.5 py-0.5 rounded whitespace-nowrap">No Answer</span>` : ''}
              ${item.sourcePdfName ? `<button type="button" data-staged-load-pdf="${escapeHtml(item.sourcePdfName)}" class="text-[10px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-1.5 py-0.5 rounded truncate max-w-[145px] transition" title="Click to load ${escapeHtml(item.sourcePdfName)} into the PDF viewer">📄 ${escapeHtml(item.sourcePdfName)}</button>` : ''}
              <span class="text-[10px] font-semibold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded truncate max-w-[165px]" title="${escapeHtml(pathParts.join(' › '))}">${escapeHtml(pathParts.join(' › '))}</span>
              ${(item.solutionImageDataUrl || item.solution) ? `<span class="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded whitespace-nowrap">Ans/Sol ✓</span>` : ''}
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <button type="button" data-staged-crop-para="${item.qNum}" class="text-[10px] font-semibold px-1.5 py-0.5 rounded border ${item.paragraphImageDataUrl || item.paragraphText ? 'border-violet-300 bg-violet-100 text-violet-800' : 'border-violet-200 bg-violet-50 text-violet-700'} hover:bg-violet-100" title="Crop & bundle a Paragraph / Passage for this question (and its related questions)">
                ${item.paragraphImageDataUrl || item.paragraphText ? 'Para ✓' : '+ Para'}
              </button>
              <button type="button" data-staged-toggle-sol="${item.qNum}" class="text-[10px] font-semibold px-1.5 py-0.5 rounded border ${item.solution ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600'} hover:bg-indigo-100" title="Add or edit step-by-step worked solution">
                ${item.solution ? 'Edit Sol ✓' : '+ Solution'}
              </button>
              <button type="button" data-staged-crop-sol="${item.qNum}" class="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700" title="Crop & bundle an answer/solution image from PDF for this question">
                + Crop Ans
              </button>
              <button type="button" data-staged-type="${item.qNum}" class="text-[10px] font-mono px-1.5 py-0.5 rounded border ${isParagraphType(item.type) ? 'border-violet-300 bg-violet-50 text-violet-800 font-bold' : 'border-slate-200 bg-white text-slate-700'} hover:bg-slate-100" title="Click to cycle Question Type">${escapeHtml(item.type)}</button>
              <button type="button" data-staged-report="${item.qNum}" class="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Report error on this question (Send to Dev)">
                <i data-lucide="flag" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" data-staged-edit="${item.qNum}" class="p-1 rounded ${item._editBoxOpen ? 'bg-blue-100 text-blue-700 ring-1 ring-blue-300' : 'text-slate-600 hover:text-blue-600 hover:bg-blue-50'}" title="Edit crop box (Expand / Shrink / Re-crop / Form)">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" data-staged-del="${item.qNum}" class="p-1 rounded text-rose-500 hover:bg-rose-50" title="Remove">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
          ${item._editBoxOpen ? `
            <div class="rounded-lg border border-blue-200 bg-blue-50/80 px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
              <div class="flex flex-wrap items-center gap-1">
                <span class="font-bold text-blue-900 mr-0.5">Crop Box:</span>
                <button type="button" data-staged-nudge="${item.qNum}" data-edge="top" data-delta="-0.018" class="px-1.5 py-0.5 rounded bg-white border border-blue-200 hover:bg-blue-100 font-semibold text-blue-800" title="Expand top edge upward">Top ↑</button>
                <button type="button" data-staged-nudge="${item.qNum}" data-edge="top" data-delta="0.018" class="px-1.5 py-0.5 rounded bg-white border border-blue-200 hover:bg-blue-100 font-semibold text-blue-800" title="Trim top edge downward">Top ↓</button>
                <button type="button" data-staged-nudge="${item.qNum}" data-edge="bottom" data-delta="0.018" class="px-1.5 py-0.5 rounded bg-white border border-blue-200 hover:bg-blue-100 font-semibold text-blue-800" title="Expand bottom edge downward">Bot ↓</button>
                <button type="button" data-staged-nudge="${item.qNum}" data-edge="bottom" data-delta="-0.018" class="px-1.5 py-0.5 rounded bg-white border border-blue-200 hover:bg-blue-100 font-semibold text-blue-800" title="Trim bottom edge upward">Bot ↑</button>
              </div>
              <div class="flex flex-wrap items-center gap-1">
                <button type="button" data-staged-recrop="${item.qNum}" class="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-600 text-white font-semibold" title="Draw a new crop box on the PDF to replace this question">Re-crop PDF</button>
                <button type="button" data-staged-edit-form="${item.qNum}" class="px-2 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold" title="Open full text & category form">Edit Form</button>
                <button type="button" data-staged-del="${item.qNum}" class="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold" title="Delete this question">Delete</button>
              </div>
            </div>` : ''}

          ${(item.paragraphImageDataUrl || item.paragraphText) ? `
            <div class="rounded-lg border border-violet-200 bg-violet-50/60 p-1.5 space-y-1">
              <div class="flex items-center justify-between gap-1">
                <span class="text-[10px] font-bold text-violet-800 truncate">${escapeHtml(item.paragraphTitle || 'Bundled Paragraph / Passage')}</span>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" data-staged-share-para="${item.qNum}" class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-violet-200 text-violet-700 hover:bg-violet-100" title="Copy this paragraph onto other related questions">Pair Q#s</button>
                  <button type="button" data-staged-del-para="${item.qNum}" class="text-[10px] text-rose-500 hover:text-rose-700 px-1" title="Remove paragraph from this question">&times;</button>
                </div>
              </div>
              ${item.paragraphImageDataUrl ? `<img src="${item.paragraphImageDataUrl}" alt="Paragraph" class="max-w-full max-h-28 h-auto rounded border border-violet-200 bg-white" />` : ''}
              ${item.paragraphText ? `<p class="text-[10px] text-violet-900 line-clamp-2 whitespace-pre-line">${escapeHtml(item.paragraphText)}</p>` : ''}
            </div>` : ''}

          ${item.imageDataUrl ? `<img src="${item.imageDataUrl}" data-lightbox-src="1" data-staged-img-page="${item.pageNum || 1}" data-lightbox-cap="Q${item.qNum}${item.testGroup ? ` • ${escapeHtml(item.testGroup)}` : ''}${secShort ? ` (${escapeHtml(secShort)})` : ''}" alt="Q${item.qNum}" title="Left-click to zoom • Hold right-click to teleport to Page ${item.pageNum || 1}" class="max-w-full max-h-40 h-auto rounded-lg border border-slate-200 bg-white cursor-zoom-in hover:ring-2 hover:ring-blue-400 transition" />` : ''}
          ${item.text ? `<p class="text-[11px] text-slate-700 line-clamp-2">${escapeHtml(item.text)}</p>` : ''}
          ${item.solutionImageDataUrl ? `
            <div data-staged-sol-box="${item.qNum}" class="rounded-lg border border-emerald-200 bg-emerald-50/50 p-1.5" title="Left-click image to enlarge • Hold right-click to open Solutions PDF page">
              <p class="text-[10px] font-semibold text-emerald-700 mb-1">Bundled Answer / Solution Image${item.solutionPageNum ? ` (Sol p.${item.solutionPageNum})` : ''}:</p>
              <img src="${item.solutionImageDataUrl}" data-lightbox-src="1" data-lightbox-cap="Solution for Q${item.qNum}" alt="Solution" title="Click to zoom solution" class="max-w-full max-h-24 h-auto rounded border border-emerald-200 bg-white cursor-zoom-in hover:ring-2 hover:ring-emerald-400 transition" />
            </div>` : ''}
          ${item._solOpen ? `
            <div class="rounded-lg border border-violet-200 bg-violet-50/50 p-2 space-y-1">
              <label class="block text-[10px] font-semibold text-violet-800">Worked Solution / Solving Steps:</label>
              <textarea data-staged-sol="${item.qNum}" rows="3" placeholder="Type or paste the step-by-step solution (or auto-generate with AI)..." class="w-full px-2 py-1.5 rounded-lg border border-violet-200 bg-white text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-400">${escapeHtml(item.solution || '')}</textarea>
            </div>` : (item.solution ? `
            <div class="rounded-lg border border-violet-200/80 bg-violet-50/40 px-2 py-1.5 space-y-1">
              <p class="text-[10px] font-semibold text-violet-700">Answer Key / Worked Solution:</p>
              ${item.answerKeyImageDataUrl ? `<img src="${item.answerKeyImageDataUrl}" alt="Answer Key" class="max-w-full max-h-16 h-auto rounded border border-violet-200 bg-white p-0.5" />` : ''}
              <p class="text-[11px] text-slate-700 line-clamp-2 whitespace-pre-line">${escapeHtml(item.solution)}</p>
            </div>` : '')}

          <div class="flex items-center justify-between gap-2 pt-1">
            <span class="text-[11px] font-semibold text-slate-500">${item.type === 'Subjective' ? 'Subjective:' : item.type === 'Matrix Match' ? 'Matrix Key:' : 'Key:'}</span>
            ${isOptionBasedType(item.type) ? `
              <div class="flex items-center gap-1">
                ${['A', 'B', 'C', 'D'].map((L) => {
                  const selectedLetters = normalizeMultiCorrect(item.correctAnswer).split(',').filter(Boolean);
                  const isSel = isMultipleCorrectQuestion(item) || selectedLetters.length > 1
                    ? selectedLetters.includes(L)
                    : item.correctAnswer === L;
                  return `<button type="button" data-staged-key="${item.qNum}" data-val="${L}" class="w-7 h-7 rounded-lg text-xs font-bold border transition ${isSel ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}">${L}</button>`;
                }).join('')}
              </div>
            ` : item.type === 'Matrix Match' ? `
              <input type="text" data-staged-num="${item.qNum}" value="${escapeHtml(item.correctAnswer)}" placeholder="P-A,B Q-A,B,C" class="w-40 px-2 py-1 rounded-lg border border-indigo-200 bg-white font-mono text-[11px]" />
            ` : item.type === 'Numerical' ? `
              <input type="text" data-staged-num="${item.qNum}" value="${escapeHtml(item.correctAnswer)}" placeholder="Numeric key" class="w-28 px-2 py-1 rounded-lg border border-slate-200 bg-white font-mono text-xs" />
            ` : `
              <span class="text-[11px] text-amber-700 font-medium">${item.solutionImageDataUrl ? 'Bundled image ready' : 'Use "+ Crop Ans" to bundle answer'}</span>
            `}
          </div>
        </div>
      `;
      }).join('');

      document.getElementById('staged-clear-filter-btn')?.addEventListener('click', () => {
        state.stagedFilterMissingOnly = false;
        state.stagedFilterTestGroup = '';
        renderStagedQueue();
      });
      document.getElementById('staged-export-errors-btn')?.addEventListener('click', () => {
        exportMissingAnswerErrorsReport();
      });
      document.getElementById('staged-report-dev-btn')?.addEventListener('click', () => {
        reportErrorsToDeveloper();
      });
      document.getElementById('staged-batch-export-errors-btn')?.addEventListener('click', () => {
        exportMissingAnswerErrorsReport();
      });
      document.getElementById('staged-batch-report-dev-btn')?.addEventListener('click', () => {
        reportErrorsToDeveloper();
      });
      listEl.querySelectorAll('[data-staged-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const np = parseInt(btn.dataset.stagedPage || '1', 10);
          if (!Number.isNaN(np) && np >= 1) {
            state.stagedPage = np;
            renderStagedQueue();
            listEl.scrollTop = 0;
          }
        });
      });
      listEl.querySelectorAll('[data-staged-pdf-filter]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const pn = btn.dataset.stagedPdfFilter || '';
          state.stagedFilterPdf = pn;
          state.stagedPage = 1;
          renderStagedQueue();
          if (pn && state.docs?.questions?.name !== pn && typeof window._efLoadBatchPdfIntoViewer === 'function' && state.batchSourceFiles?.has(pn)) {
            await window._efLoadBatchPdfIntoViewer(pn);
          }
        });
      });
      listEl.querySelectorAll('[data-staged-load-pdf]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pn = btn.dataset.stagedLoadPdf || '';
          if (pn && typeof window._efLoadBatchPdfIntoViewer === 'function') {
            window._efLoadBatchPdfIntoViewer(pn);
          }
        });
      });
      renderPdfTestSectionSchemes();
      renderMultiTestSplitBanner();
      populatePdfTestFolderSelect();
      const newPdfFldBtn = document.getElementById('pdf-test-folder-new-btn');
      if (newPdfFldBtn && !newPdfFldBtn.dataset.bound) {
        newPdfFldBtn.dataset.bound = '1';
        newPdfFldBtn.addEventListener('click', () => {
          const testCat = document.getElementById('pdf-test-cat')?.value || 'chapter';
          const subjVal = (document.getElementById('batch-cat-0')?.value || '').trim() || 'Physics';
          const scope = getTestsScopeForSave(testCat, subjVal);
          const prevNav = state.testsHubNav;
          const prevOpen = state.testsOpenFolderId;
          state.testsHubNav = scope;
          state.testsOpenFolderId = '';
          openTestFolderModal({ mode: 'create' });
          const sub = document.getElementById('tfm-submit');
          const origClick = sub.onclick;
          sub.onclick = () => {
            const beforeLen = state.testFolders.length;
            origClick();
            state.testsHubNav = prevNav;
            state.testsOpenFolderId = prevOpen;
            populatePdfTestFolderSelect();
            if (state.testFolders.length > beforeLen) {
              const created = state.testFolders[state.testFolders.length - 1];
              const sel = document.getElementById('pdf-test-folder-select');
              if (sel && created) sel.value = created.id;
            }
          };
        });
      }
      document.getElementById('pdf-test-cat')?.addEventListener('change', (e) => { e.target.dataset.userEdited = '1'; populatePdfTestFolderSelect(); });
      document.getElementById('batch-cat-0')?.addEventListener('change', populatePdfTestFolderSelect);
      if (window.lucide) lucide.createIcons();
    }
