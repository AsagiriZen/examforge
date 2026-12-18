      // =====================================================================
      // 11. v3.3.44 LIVE-PREVIEW INLINE 4-EDGE DRAG CROPPER + FORGEPREP CORNER DOCK
      // =====================================================================
      window._fpInlinePdfCache = window._fpInlinePdfCache || new Map();
      window._fpInlinePageCanvasCache = window._fpInlinePageCanvasCache || new Map();

      async function loadAttachedPdfDocForQuestion(qObj, isSolTarget = false) {
        if (!qObj || !window.pdfjsLib) return null;
        const useSeparateSol = Boolean(isSolTarget && qObj.solutionPdfId && qObj.solutionPdfId !== qObj.sourcePdfId);
        const role = useSeparateSol ? 'solutions' : (isSolTarget ? 'solutions' : 'questions');
        const pdfId = useSeparateSol ? qObj.solutionPdfId : (qObj.sourcePdfId || qObj.solutionPdfId || '');
        const cacheKey = `${useSeparateSol ? 'sol:' : 'q:'}${pdfId || qObj.sourcePdfName || qObj.sourcePdf || ''}`;
        if (cacheKey && window._fpInlinePdfCache.has(cacheKey)) {
          return window._fpInlinePdfCache.get(cacheKey);
        }
        const memSlot = useSeparateSol ? state?.docs?.solutions : state?.docs?.questions;
        if (memSlot?.pdfDoc && ((pdfId && memSlot.dbPdfId === pdfId) || (!pdfId && (qObj.sourcePdfName || qObj.sourcePdf) && memSlot.name === (qObj.sourcePdfName || qObj.sourcePdf)))) {
          if (cacheKey) window._fpInlinePdfCache.set(cacheKey, memSlot.pdfDoc);
          return memSlot.pdfDoc;
        }
        let rec = (typeof getStoredPdfRecordForQuestion === 'function')
          ? getStoredPdfRecordForQuestion(qObj, role)
          : null;
        if (!rec && isSolTarget && typeof getStoredPdfRecordForQuestion === 'function') {
          rec = getStoredPdfRecordForQuestion(qObj, 'questions');
        }
        if (!rec) return null;
        try {
          const fullRec = ((rec._isLightPdf || !rec.data) && typeof storageMode !== 'undefined' && storageMode === 'indexeddb' && typeof idbGet === 'function')
            ? (await idbGet('pdfs', rec.id) || rec)
            : rec;
          if (!fullRec || !fullRec.data) return null;
          if (fullRec.mimeType && fullRec.mimeType.startsWith('image/')) return null;
          let bytes = null;
          if (fullRec.data instanceof Uint8Array) bytes = fullRec.data.slice();
          else if (fullRec.data instanceof ArrayBuffer) bytes = new Uint8Array(fullRec.data.slice(0));
          else if (typeof fullRec.data === 'string' && fullRec.data.startsWith('data:')) {
            const b64 = fullRec.data.split(',')[1] || '';
            const bin = atob(b64);
            bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          } else {
            bytes = new Uint8Array(fullRec.data);
          }
          const pdfDoc = await window.pdfjsLib.getDocument({ data: bytes }).promise;
          if (cacheKey) window._fpInlinePdfCache.set(cacheKey, pdfDoc);
          return pdfDoc;
        } catch {
          return null;
        }
      }

      async function getRenderedPdfPageCanvasForQuestion(qObj, isSolTarget = false) {
        if (!qObj) return null;
        const pdfDoc = await loadAttachedPdfDocForQuestion(qObj, isSolTarget);
        if (!pdfDoc) return null;
        const useSeparateSol = Boolean(isSolTarget && qObj.solutionPdfId && qObj.solutionPdfId !== qObj.sourcePdfId);
        const rawPage = isSolTarget
          ? (qObj.solutionPageNum || (!useSeparateSol ? (qObj.pageNum || qObj.sourcePage) : 1) || 1)
          : (qObj.pageNum || qObj.sourcePage || 1);
        const pNo = Math.min(Math.max(1, Number(rawPage || 1)), pdfDoc.numPages);
        const key = `${useSeparateSol ? 'sol:' : 'q:'}${qObj.solutionPdfId || qObj.sourcePdfId || qObj.sourcePdfName || qObj.sourcePdf || 'pdf'}#p${pNo}`;
        if (window._fpInlinePageCanvasCache.has(key)) {
          return window._fpInlinePageCanvasCache.get(key);
        }
        try {
          const pg = await pdfDoc.getPage(pNo);
          const vp = pg.getViewport({ scale: (typeof getPdfRenderScale === 'function') ? getPdfRenderScale() : 2.2 });
          const fullC = document.createElement('canvas');
          fullC.width = vp.width;
          fullC.height = vp.height;
          await pg.render({ canvasContext: fullC.getContext('2d'), viewport: vp }).promise;
          // Keep cache bounded to last 8 pages
          if (window._fpInlinePageCanvasCache.size >= 8) {
            const oldestKey = window._fpInlinePageCanvasCache.keys().next().value;
            window._fpInlinePageCanvasCache.delete(oldestKey);
          }
          window._fpInlinePageCanvasCache.set(key, fullC);
          return fullC;
        } catch {
          return null;
        }
      }

      function isSolutionImgEl(imgEl, qObj, origSrc) {
        if (!imgEl) return false;
        const curSrc = imgEl.getAttribute('src') || imgEl.src || '';
        if (imgEl.alt === 'Worked Solution' || Boolean(imgEl.closest('#practice-feedback'))) return true;
        if (qObj && qObj.solutionImageDataUrl && (qObj.solutionImageDataUrl === curSrc || qObj.solutionImageDataUrl === origSrc)) return true;
        return false;
      }

      function findQuestionObjForImg(imgEl, origSrc) {
        if (typeof state === 'undefined') return null;
        const curSrc = imgEl.getAttribute('src') || imgEl.src || '';
        const matchesQ = (q) => q && (
          q.imageDataUrl === curSrc || q.imageDataUrl === origSrc ||
          q.solutionImageDataUrl === curSrc || q.solutionImageDataUrl === origSrc
        );
        if (imgEl.closest('#practice-container') && state.practiceList?.length) {
          const activeQ = state.practiceList[state.practiceIndex ?? 0];
          if (matchesQ(activeQ)) return activeQ;
          const hitP = state.practiceList.find(matchesQ);
          if (hitP) return hitP;
        }
        if (Array.isArray(state.questions)) {
          const hit = state.questions.find(matchesQ);
          if (hit) return hit;
        }
        return null;
      }

      function attachInlineEdgeCropperToImg(imgEl) {
        if (!imgEl || imgEl.dataset.fpIcropWired === '1') return;
        if (imgEl.closest('.fp-icrop-wrap') || imgEl.id === 'lightbox-img' || imgEl.id === 'fp-nudge-preview-img') return;
        const src = imgEl.getAttribute('src') || '';
        if (!src.startsWith('data:image')) return;
        imgEl.dataset.fpIcropWired = '1';

        const wrap = document.createElement('div');
        wrap.className = 'fp-icrop-wrap';
        imgEl.parentNode.insertBefore(wrap, imgEl);
        wrap.appendChild(imgEl);

        const origSrc = src;
        let boundQ = findQuestionObjForImg(imgEl, origSrc);
        const isSolImg = isSolutionImgEl(imgEl, boundQ, origSrc);
        const origCropRect = (isSolImg ? boundQ?.solutionCropRect : boundQ?.cropRect)
          ? { ...(isSolImg ? boundQ.solutionCropRect : boundQ.cropRect) }
          : null;
        let zoomPct = 100;
        let trim = { top: 0, bottom: 0, left: 0, right: 0 };

        const badge = document.createElement('div');
        badge.className = 'fp-icrop-badge';
        wrap.appendChild(badge);

        const dock = document.createElement('div');
        dock.className = 'fp-icrop-dock';
        dock.innerHTML = `
          <button type="button" class="fp-icrop-btn" data-act="invert" title="Toggle Invert for this image (overrides Eye-Saver)">Invert</button>
          <button type="button" class="fp-icrop-btn" data-act="zout" title="Zoom out">−</button>
          <span class="px-1 text-[10px] text-slate-300" data-zlabel>100%</span>
          <button type="button" class="fp-icrop-btn" data-act="zin" title="Zoom in">+</button>
          <button type="button" class="fp-icrop-btn" data-act="reset" title="Reset crop & zoom">Reset</button>
        `;
        wrap.appendChild(dock);

        let touchRevealTimer = null;
        wrap.addEventListener('pointerdown', (ev) => {
          if (ev.pointerType === 'touch') {
            wrap.classList.add('fp-icrop-touch-reveal');
            clearTimeout(touchRevealTimer);
            touchRevealTimer = setTimeout(() => wrap.classList.remove('fp-icrop-touch-reveal'), 3200);
          }
        }, { passive: true });

        ['top', 'bottom', 'left', 'right'].forEach((edge) => {
          const handle = document.createElement('div');
          handle.className = 'fp-icrop-edge';
          handle.dataset.edge = edge;
          handle.title = `Drag ${edge} edge inward to trim or outward to expand from PDF`;
          wrap.appendChild(handle);

          handle.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            handle.setPointerCapture?.(ev.pointerId);
            wrap.classList.add('fp-icrop-dragging');
            handle.classList.add('fp-edge-active');
            const startX = ev.clientX;
            const startY = ev.clientY;
            const rect = imgEl.getBoundingClientRect();
            const startTrim = { ...trim };
            if (!boundQ) boundQ = findQuestionObjForImg(imgEl, origSrc);

            let isDragging = true;
            let lastClientX = startX;
            let lastClientY = startY;
            let outPx = 0;
            let fullPageCanvas = null;
            let liveCanvas = null;
            let liveCropRect = null;
            let baseCropRect = null;
            let rafPending = false;
            let pdfPreviewUnavailableMsg = '';

            const resolveBaseCropRect = (qObj, pgCanvas, solMode) => {
              if (!qObj) return null;
              let cr = solMode
                ? (qObj.solutionCropRect || (Array.isArray(qObj.overlays) ? qObj.overlays.find((o) => o && o.target === 'solution') : null) || null)
                : (qObj.cropRect || (Array.isArray(qObj.overlays) ? (qObj.overlays.find((o) => o && (!o.target || o.target === 'question')) || qObj.overlays[0]) : null));
              if (solMode && !cr) {
                const qCr = qObj.cropRect || (Array.isArray(qObj.overlays) && qObj.overlays[0] ? qObj.overlays[0] : null);
                if (qCr && typeof qCr.b === 'number') {
                  const l = Number(qCr.l ?? 0.02);
                  const r = Number(qCr.r ?? 0.98);
                  const t = Math.min(0.95, Math.max(0.02, Number(qCr.b)));
                  const aspectH = (imgEl.naturalHeight && imgEl.naturalWidth && pgCanvas)
                    ? (imgEl.naturalHeight / imgEl.naturalWidth) * (r - l) * (pgCanvas.width / Math.max(1, pgCanvas.height))
                    : 0.14;
                  const b = Math.min(0.995, Math.max(t + 0.04, t + Math.max(0.05, aspectH)));
                  cr = { l, r, t: Math.min(t, b - 0.03), b };
                }
              }
              if (!cr || typeof cr.t !== 'number' || typeof cr.b !== 'number') return null;
              return { l: Number(cr.l ?? 0.02), r: Number(cr.r ?? 0.98), t: Number(cr.t), b: Number(cr.b) };
            };

            const ensureLiveCanvas = () => {
              if (liveCanvas) return liveCanvas;
              liveCanvas = document.createElement('canvas');
              liveCanvas.className = 'fp-icrop-live-canvas';
              if (imgEl.classList.contains('fp-per-img-invert')) liveCanvas.classList.add('fp-per-img-invert');
              if (imgEl.classList.contains('fp-per-img-uninvert')) liveCanvas.classList.add('fp-per-img-uninvert');
              liveCanvas.style.width = imgEl.style.width || `${Math.round(rect.width)}px`;
              imgEl.style.display = 'none';
              wrap.insertBefore(liveCanvas, imgEl);
              return liveCanvas;
            };

            const drawLivePdfPreview = () => {
              rafPending = false;
              if (!isDragging || !fullPageCanvas || !baseCropRect) return;
              const dx = lastClientX - startX;
              const dy = lastClientY - startY;
              const spanX = Math.max(0.04, baseCropRect.r - baseCropRect.l);
              const spanY = Math.max(0.02, baseCropRect.b - baseCropRect.t);
              const dNormX = (dx / Math.max(24, rect.width)) * spanX;
              const dNormY = (dy / Math.max(24, rect.height)) * spanY;
              const nextCr = { ...baseCropRect };
              const minSpanY = 0.025;
              const minSpanX = 0.08;
              if (edge === 'top') nextCr.t = Math.max(0, Math.min(nextCr.b - minSpanY, baseCropRect.t + dNormY));
              if (edge === 'bottom') nextCr.b = Math.min(1, Math.max(nextCr.t + minSpanY, baseCropRect.b + dNormY));
              if (edge === 'left') nextCr.l = Math.max(0, Math.min(nextCr.r - minSpanX, baseCropRect.l + dNormX));
              if (edge === 'right') nextCr.r = Math.min(1, Math.max(nextCr.l + minSpanX, baseCropRect.r + dNormX));
              liveCropRect = nextCr;

              const sx = Math.max(0, Math.round(nextCr.l * fullPageCanvas.width));
              const sy = Math.max(0, Math.round(nextCr.t * fullPageCanvas.height));
              const sw = Math.max(40, Math.round((nextCr.r - nextCr.l) * fullPageCanvas.width));
              const sh = Math.max(40, Math.round((nextCr.b - nextCr.t) * fullPageCanvas.height));
              const lc = ensureLiveCanvas();
              lc.width = sw;
              lc.height = sh;
              lc.getContext('2d').drawImage(fullPageCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
              // Keep horizontal scale locked to original displayed width so vertical expansion grows naturally!
              const pxPerPdfPx = rect.width / Math.max(1, (baseCropRect.r - baseCropRect.l) * fullPageCanvas.width);
              lc.style.width = `${Math.round(sw * pxPerPdfPx)}px`;
              lc.style.height = `${Math.round(sh * pxPerPdfPx)}px`;
            };

            // Kick off async full-page canvas preload immediately on pointerdown (0ms if cached!)
            const isSolTarget = isSolutionImgEl(imgEl, boundQ, origSrc);
            (async () => {
              const qObj = boundQ;
              if (!qObj) {
                pdfPreviewUnavailableMsg = 'PDF unavailable — drag inward to trim';
                return;
              }
              if ((!qObj.cropRect || (isSolTarget && !qObj.solutionCropRect) || !qObj.sourcePdfId) && qObj.id && typeof idbGet === 'function') {
                try {
                  const fullQ = await idbGet('questions', qObj.id);
                  if (fullQ?.cropRect && !qObj.cropRect) qObj.cropRect = fullQ.cropRect;
                  if (fullQ?.solutionCropRect && !qObj.solutionCropRect) qObj.solutionCropRect = fullQ.solutionCropRect;
                  if (fullQ?.sourcePdfId && !qObj.sourcePdfId) qObj.sourcePdfId = fullQ.sourcePdfId;
                  if (fullQ?.solutionPdfId && !qObj.solutionPdfId) qObj.solutionPdfId = fullQ.solutionPdfId;
                  if (fullQ?.sourcePdf && !qObj.sourcePdf) qObj.sourcePdf = fullQ.sourcePdf;
                  if (fullQ?.sourcePdfName && !qObj.sourcePdfName) qObj.sourcePdfName = fullQ.sourcePdfName;
                  if (fullQ?.pageNum && !qObj.pageNum) qObj.pageNum = fullQ.pageNum;
                  if (fullQ?.solutionPageNum && !qObj.solutionPageNum) qObj.solutionPageNum = fullQ.solutionPageNum;
                  if (Array.isArray(fullQ?.overlays) && !qObj.overlays) qObj.overlays = fullQ.overlays;
                } catch {}
              }
              const pgCanvas = await getRenderedPdfPageCanvasForQuestion(qObj, isSolTarget);
              if (!pgCanvas) {
                pdfPreviewUnavailableMsg = 'PDF not stored — drag inward to trim';
                if (isDragging && outPx > 4) badge.textContent = pdfPreviewUnavailableMsg;
                return;
              }
              const resolvedCr = resolveBaseCropRect(qObj, pgCanvas, isSolTarget);
              if (!resolvedCr) {
                pdfPreviewUnavailableMsg = 'No page rect — use Edit Sol Crop or drag inward';
                if (isDragging && outPx > 4) badge.textContent = pdfPreviewUnavailableMsg;
                return;
              }
              baseCropRect = resolvedCr;
              if (isDragging) {
                fullPageCanvas = pgCanvas;
                imgEl.style.clipPath = '';
                wrap.style.boxShadow = '';
                drawLivePdfPreview();
              }
            })();

            const onMove = (mv) => {
              lastClientX = mv.clientX;
              lastClientY = mv.clientY;
              const dx = mv.clientX - startX;
              const dy = mv.clientY - startY;
              let rawIn = 0;
              if (edge === 'top') rawIn = startTrim.top + dy;
              if (edge === 'bottom') rawIn = startTrim.bottom - dy;
              if (edge === 'left') rawIn = startTrim.left + dx;
              if (edge === 'right') rawIn = startTrim.right - dx;

              if (fullPageCanvas && baseCropRect) {
                // Real-time 60fps PDF page preview!
                if (!rafPending) {
                  rafPending = true;
                  requestAnimationFrame(drawLivePdfPreview);
                }
                const deltaPx = Math.round(Math.abs(rawIn));
                if (deltaPx > 2) {
                  badge.textContent = rawIn < 0 ? `Expand ${edge}: +${deltaPx}px` : `Trim ${edge}: −${deltaPx}px`;
                  badge.style.display = 'block';
                } else {
                  badge.style.display = 'none';
                }
                return;
              }

              // Fallback while PDF page is loading (or if question has no attached PDF)
              const maxX = Math.max(20, rect.width * 0.45);
              const maxY = Math.max(20, rect.height * 0.45);
              if (rawIn >= 0) {
                outPx = 0;
                if (edge === 'top') trim.top = Math.min(maxY, rawIn);
                if (edge === 'bottom') trim.bottom = Math.min(maxY, rawIn);
                if (edge === 'left') trim.left = Math.min(maxX, rawIn);
                if (edge === 'right') trim.right = Math.min(maxX, rawIn);
                imgEl.style.clipPath = `inset(${Math.round(trim.top)}px ${Math.round(trim.right)}px ${Math.round(trim.bottom)}px ${Math.round(trim.left)}px)`;
                wrap.style.boxShadow = '';
                badge.textContent = `Trim ${edge}: −${Math.round(rawIn)}px`;
                badge.style.display = rawIn > 2 ? 'block' : 'none';
              } else {
                outPx = Math.min(320, Math.abs(rawIn));
                if (edge === 'top') trim.top = 0;
                if (edge === 'bottom') trim.bottom = 0;
                if (edge === 'left') trim.left = 0;
                if (edge === 'right') trim.right = 0;
                imgEl.style.clipPath = '';
                badge.textContent = pdfPreviewUnavailableMsg || `Loading PDF preview… +${Math.round(outPx)}px`;
                badge.style.display = outPx > 4 ? 'block' : 'none';
              }
            };

            const onUp = async () => {
              isDragging = false;
              handle.removeEventListener('pointermove', onMove);
              handle.removeEventListener('pointerup', onUp);
              handle.removeEventListener('pointercancel', onUp);
              wrap.classList.remove('fp-icrop-dragging');
              handle.classList.remove('fp-edge-active');
              wrap.style.boxShadow = '';
              badge.style.display = 'none';

              let qObj = boundQ || findQuestionObjForImg(imgEl, origSrc);

              // Case A: Live PDF canvas preview was active — commit exact rendered pixels immediately!
              if (liveCanvas && liveCropRect && qObj) {
                try {
                  const committedUrl = (typeof encodeCropCanvasDataUrl === 'function') ? encodeCropCanvasDataUrl(liveCanvas) : liveCanvas.toDataURL('image/webp', 0.92);
                  imgEl.src = committedUrl;
                  imgEl.style.display = '';
                  imgEl.style.clipPath = '';
                  liveCanvas.remove();
                  liveCanvas = null;
                  trim = { top: 0, bottom: 0, left: 0, right: 0 };
                  if (isSolTarget) {
                    qObj.solutionImageDataUrl = committedUrl;
                    qObj.solutionCropRect = liveCropRect;
                  } else {
                    qObj.imageDataUrl = committedUrl;
                    qObj.cropRect = liveCropRect;
                  }
                  if (typeof idbPut === 'function' && qObj.id) await idbPut('questions', qObj);
                  if (typeof showToast === 'function') showToast('Saved updated crop!', 'success');
                } catch {
                  imgEl.style.display = '';
                  liveCanvas?.remove();
                }
                return;
              }
              if (liveCanvas) {
                imgEl.style.display = '';
                liveCanvas.remove();
                liveCanvas = null;
              }

              // Case B: User released very quickly before async PDF finished loading on outward drag
              if (outPx > 4) {
                if (!qObj) return;
                if ((!qObj.cropRect || (isSolTarget && !qObj.solutionCropRect)) && qObj.id && typeof idbGet === 'function') {
                  try {
                    const fullQ = await idbGet('questions', qObj.id);
                    if (fullQ?.cropRect && !qObj.cropRect) qObj.cropRect = fullQ.cropRect;
                    if (fullQ?.solutionCropRect && !qObj.solutionCropRect) qObj.solutionCropRect = fullQ.solutionCropRect;
                    if (fullQ?.sourcePdfId && !qObj.sourcePdfId) qObj.sourcePdfId = fullQ.sourcePdfId;
                    if (fullQ?.solutionPdfId && !qObj.solutionPdfId) qObj.solutionPdfId = fullQ.solutionPdfId;
                  } catch {}
                }
                const pgC = await getRenderedPdfPageCanvasForQuestion(qObj, isSolTarget);
                if (!pgC) {
                  if (typeof showToast === 'function') showToast(`Attached ${isSolTarget ? 'Solution' : 'Question'} PDF not found in database — drag inward to trim.`, 'info');
                  return;
                }
                const cr = resolveBaseCropRect(qObj, pgC, isSolTarget);
                if (!cr) {
                  if (typeof showToast === 'function') showToast('This crop has no page coordinates — drag inward to trim, or use Edit Crop.', 'info');
                  return;
                }
                try {
                  const nextCr = { ...cr };
                  const dNormY = (outPx / Math.max(24, rect.height)) * Math.max(0.02, nextCr.b - nextCr.t);
                  const dNormX = (outPx / Math.max(24, rect.width)) * Math.max(0.05, nextCr.r - nextCr.l);
                  if (edge === 'top') nextCr.t = Math.max(0, nextCr.t - dNormY);
                  if (edge === 'bottom') nextCr.b = Math.min(1, nextCr.b + dNormY);
                  if (edge === 'left') nextCr.l = Math.max(0, nextCr.l - dNormX);
                  if (edge === 'right') nextCr.r = Math.min(1, nextCr.r + dNormX);
                  const sx = Math.max(0, Math.round(nextCr.l * pgC.width));
                  const sy = Math.max(0, Math.round(nextCr.t * pgC.height));
                  const sw = Math.max(40, Math.round((nextCr.r - nextCr.l) * pgC.width));
                  const sh = Math.max(40, Math.round((nextCr.b - nextCr.t) * pgC.height));
                  const outC = document.createElement('canvas');
                  outC.width = sw; outC.height = sh;
                  outC.getContext('2d').drawImage(pgC, sx, sy, sw, sh, 0, 0, sw, sh);
                  const expandedUrl = (typeof encodeCropCanvasDataUrl === 'function') ? encodeCropCanvasDataUrl(outC) : outC.toDataURL('image/webp', 0.92);
                  imgEl.src = expandedUrl;
                  imgEl.style.clipPath = '';
                  trim = { top: 0, bottom: 0, left: 0, right: 0 };
                  if (isSolTarget) {
                    qObj.solutionImageDataUrl = expandedUrl;
                    qObj.solutionCropRect = nextCr;
                  } else {
                    qObj.imageDataUrl = expandedUrl;
                    qObj.cropRect = nextCr;
                  }
                  if (typeof idbPut === 'function' && qObj.id) await idbPut('questions', qObj);
                  if (typeof showToast === 'function') showToast('Saved updated crop!', 'success');
                } catch {}
                return;
              }

              // Case C: Fallback inward trim (no attached PDF)
              if (trim.top > 2 || trim.bottom > 2 || trim.left > 2 || trim.right > 2) {
                try {
                  const scaleX = (imgEl.naturalWidth || rect.width) / Math.max(1, rect.width);
                  const scaleY = (imgEl.naturalHeight || rect.height) / Math.max(1, rect.height);
                  const sx = Math.round(trim.left * scaleX);
                  const sy = Math.round(trim.top * scaleY);
                  const sw = Math.max(24, Math.round((rect.width - trim.left - trim.right) * scaleX));
                  const sh = Math.max(24, Math.round((rect.height - trim.top - trim.bottom) * scaleY));
                  const c = document.createElement('canvas');
                  c.width = sw; c.height = sh;
                  c.getContext('2d').drawImage(imgEl, sx, sy, sw, sh, 0, 0, sw, sh);
                  const trimmedUrl = (typeof encodeCropCanvasDataUrl === 'function') ? encodeCropCanvasDataUrl(c) : c.toDataURL('image/webp', 0.92);
                  const curRect = isSolTarget ? qObj?.solutionCropRect : qObj?.cropRect;
                  if (qObj && curRect && typeof curRect.t === 'number') {
                    const spanX = Math.max(0.01, curRect.r - curRect.l);
                    const spanY = Math.max(0.01, curRect.b - curRect.t);
                    const updatedCr = {
                      l: curRect.l + (trim.left / Math.max(1, rect.width)) * spanX,
                      r: curRect.r - (trim.right / Math.max(1, rect.width)) * spanX,
                      t: curRect.t + (trim.top / Math.max(1, rect.height)) * spanY,
                      b: curRect.b - (trim.bottom / Math.max(1, rect.height)) * spanY
                    };
                    if (isSolTarget) qObj.solutionCropRect = updatedCr;
                    else qObj.cropRect = updatedCr;
                  }
                  imgEl.src = trimmedUrl;
                  imgEl.style.clipPath = '';
                  trim = { top: 0, bottom: 0, left: 0, right: 0 };
                  if (qObj) {
                    if (isSolTarget) qObj.solutionImageDataUrl = trimmedUrl;
                    else qObj.imageDataUrl = trimmedUrl;
                    if (typeof idbPut === 'function' && qObj.id) await idbPut('questions', qObj);
                  }
                  if (typeof showToast === 'function') showToast(isSolTarget ? 'Trimmed & saved solution crop!' : 'Trimmed & saved question crop!', 'success');
                } catch {}
              }
            };

            handle.addEventListener('pointermove', onMove);
            handle.addEventListener('pointerup', onUp);
            handle.addEventListener('pointercancel', onUp);
          });
        });

        dock.addEventListener('click', async (ev) => {
          const btn = ev.target.closest('[data-act]');
          if (!btn) return;
          ev.stopPropagation();
          const act = btn.dataset.act;
          const zLab = dock.querySelector('[data-zlabel]');
          if (act === 'invert') {
            const eyeOn = document.documentElement.classList.contains('fp-eye-saver-crops');
            if (eyeOn) {
              imgEl.classList.remove('fp-per-img-invert');
              const uninverted = imgEl.classList.toggle('fp-per-img-uninvert');
              btn.classList.toggle('active', uninverted);
            } else {
              imgEl.classList.remove('fp-per-img-uninvert');
              const inverted = imgEl.classList.toggle('fp-per-img-invert');
              btn.classList.toggle('active', inverted);
            }
          } else if (act === 'zin') {
            zoomPct = Math.min(180, zoomPct + 15);
            imgEl.style.width = `${zoomPct}%`;
            imgEl.style.maxWidth = zoomPct > 100 ? 'none' : '100%';
            if (zLab) zLab.textContent = `${zoomPct}%`;
          } else if (act === 'zout') {
            zoomPct = Math.max(60, zoomPct - 15);
            imgEl.style.width = `${zoomPct}%`;
            imgEl.style.maxWidth = zoomPct > 100 ? 'none' : '100%';
            if (zLab) zLab.textContent = `${zoomPct}%`;
          } else if (act === 'reset') {
            zoomPct = 100;
            trim = { top: 0, bottom: 0, left: 0, right: 0 };
            imgEl.src = origSrc;
            imgEl.style.clipPath = '';
            imgEl.style.width = '';
            imgEl.style.maxWidth = '';
            imgEl.classList.remove('fp-per-img-invert', 'fp-per-img-uninvert');
            dock.querySelectorAll('.fp-icrop-btn.active').forEach((b) => b.classList.remove('active'));
            if (zLab) zLab.textContent = '100%';
            if (boundQ) {
              if (isSolImg) {
                boundQ.solutionImageDataUrl = origSrc;
                if (origCropRect) boundQ.solutionCropRect = { ...origCropRect };
              } else {
                boundQ.imageDataUrl = origSrc;
                if (origCropRect) boundQ.cropRect = { ...origCropRect };
              }
              if (typeof idbPut === 'function' && boundQ.id) await idbPut('questions', boundQ);
            }
            if (typeof showToast === 'function') showToast(isSolImg ? 'Reset solution crop & zoom.' : 'Reset question crop & zoom.', 'info');
          }
        });
      }

      const inlineCropObserver = new MutationObserver(() => {
        document.querySelectorAll('#practice-container img, #cbt-result-view img').forEach(attachInlineEdgeCropperToImg);
      });
      inlineCropObserver.observe(document.body, { childList: true, subtree: true });