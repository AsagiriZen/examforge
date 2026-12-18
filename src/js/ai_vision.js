    // ==================== ONE-CLICK AI PROCESSOR (STRUCTURED VISION + GUARANTEED DIAGRAM CROPPING + SOLUTIONS) ====================
    async function probeWorkingModelsForKey(apiKey) {
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const candidates = (data.models || [])
        .filter((m) => {
          const methods = m.supportedGenerationMethods || [];
          const name = m.name || '';
          if (!methods.includes('generateContent')) return false;
          if (!/gemini/i.test(name)) return false;
          if (/embedding|tts|audio|live|imagen|veo|robotics|computer-use|gemini-1\.|thinking|exp/i.test(name)) return false;
          return true;
        })
        .map((m) => m.name.replace(/^models\//, ''));

      // Deduplicate & prioritize stable flash/pro models, then probe which ones actually have quota/access on this key
      const prioritized = Array.from(new Set(candidates)).sort((a, b) => {
        const score = (s) => (s.includes('flash-lite') ? 0 : s.includes('flash') ? 1 : s.includes('pro') ? 2 : 3);
        return score(a) - score(b) || b.localeCompare(a);
      }).slice(0, 12);

      const results = await Promise.all(prioritized.map(async (m) => {
        try {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: 'ok' }] }],
              generationConfig: { maxOutputTokens: 1, temperature: 0 }
            })
          });
          if (r.ok) return { model: m, ok: true };
          const errJson = await r.json().catch(() => ({}));
          const msg = errJson?.error?.message || '';
          // Include transiently busy (503) models as accessible, exclude quota=0 / 403 / 404
          if (r.status === 503 || /overloaded|busy/i.test(msg)) return { model: m, ok: true };
          return { model: m, ok: false };
        } catch {
          return { model: m, ok: false };
        }
      }));

      const working = results.filter((x) => x.ok).map((x) => x.model);
      return working.length > 0 ? working : prioritized.slice(0, 4);
    }

    async function fetchAvailableGeminiModels(silent = false) {
      const apiKey = document.getElementById('ai-api-key').value.trim();
      const errEl = document.getElementById('ai-error-msg');
      if (!silent) errEl.classList.add('hidden');
      if (!apiKey) {
        if (!silent) {
          errEl.textContent = 'Enter your Gemini API key first to check accessible models.';
          errEl.classList.remove('hidden');
        }
        return [];
      }
      await persistApiKey(apiKey);
      try {
        if (!silent) document.getElementById('ai-models-count').textContent = '(testing key access...)';
        const models = await probeWorkingModelsForKey(apiKey);
        if (models.length === 0) throw new Error('No accessible Gemini models found for this key.');

        state.workingGeminiModels = models;
        const sel = document.getElementById('ai-model');
        const prev = state.savedGeminiModel || sel.value;
        sel.innerHTML = models.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('') +
          '<option value="custom">Custom Model ID...</option>';
        const preferred = models.includes(prev) ? prev : models[0];
        sel.value = preferred;
        state.savedGeminiModel = preferred;
        await idbPut('meta', { key: 'gemini_model', value: preferred });

        document.getElementById('ai-models-count').textContent = `(${models.length} accessible)`;
        document.getElementById('ai-custom-model').classList.add('hidden');
        if (!silent) showToast(`Accessible models on your key: ${models.join(', ')}`);
        return models;
      } catch (err) {
        if (!silent) {
          errEl.textContent = `Could not check models: ${err.message}`;
          errEl.classList.remove('hidden');
        }
        return [];
      }
    }

    async function renderDocPageToCanvas(docSlot, pageNum, scale = null) {
      const targetScale = (typeof scale === 'number' && scale > 0) ? scale : ((typeof getPdfRenderScale === 'function') ? getPdfRenderScale() : 2.2);
      const offC = document.createElement('canvas');
      if (docSlot.pdfDoc) {
        const page = await docSlot.pdfDoc.getPage(pageNum);
        const vp = page.getViewport({ scale: targetScale });
        offC.width = vp.width; offC.height = vp.height;
        await page.render({ canvasContext: offC.getContext('2d'), viewport: vp }).promise;
      } else if (docSlot.imageLoaded) {
        offC.width = docSlot.imageLoaded.naturalWidth;
        offC.height = docSlot.imageLoaded.naturalHeight;
        offC.getContext('2d').drawImage(docSlot.imageLoaded, 0, 0);
      }
      return offC;
    }

    function parseJsonArrayResilient(rawText) {
      const cleaned = String(rawText || '[]').replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
      try {
        const parsed = JSON.parse(cleaned);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        // v3.0 Truncated-JSON Recovery: rescue all complete top-level {...} objects before cutoff
        const rescued = [];
        let depth = 0, inStr = false, esc = false, objStart = -1;
        for (let i = 0; i < cleaned.length; i++) {
          const ch = cleaned[i];
          if (inStr) {
            if (esc) { esc = false; continue; }
            if (ch === '\\') { esc = true; continue; }
            if (ch === '"') inStr = false;
            continue;
          }
          if (ch === '"') { inStr = true; continue; }
          if (ch === '{') {
            if (depth === 0) objStart = i;
            depth++;
          } else if (ch === '}') {
            depth--;
            if (depth === 0 && objStart !== -1) {
              try {
                rescued.push(JSON.parse(cleaned.slice(objStart, i + 1)));
              } catch {}
              objStart = -1;
            }
          }
        }
        return rescued;
      }
    }

    function sleepAbortable(ms, signal) {
      if (!signal) return new Promise((r) => setTimeout(r, ms));
      if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          clearTimeout(t);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
      });
    }

    async function callGeminiWithRetryAndFallback(apiKey, preferredModel, payloadBody, onStatus = null, callOpts = {}) {
      const batchSignal = callOpts?.signal || window._efBatchAbortController?.signal || null;
      if (window._efAbortBatchNow || batchSignal?.aborted) {
        throw new DOMException('Aborted by user', 'AbortError');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('You are currently offline. Connect to the internet to use Gemini AI.');
      }
      // v3.3.44 Active Free-Tier Vision Fallback Chain + Per-Model Rate-Limit Cooldown Memory
      if (!state._modelCooldownUntil) state._modelCooldownUntil = {};
      const primary = state._lastHealthyGeminiModel || preferredModel;
      const rawCandidates = Array.from(new Set([
        primary,
        preferredModel,
        ...(state.workingGeminiModels || []),
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.6-flash',
        'gemini-3.1-flash-lite'
      ].filter((m) => m && !/gemini-2\.0|gemini-2\.5-pro/i.test(m))));
      const nowTs = Date.now();
      const nonCooled = rawCandidates.filter((m) => (state._modelCooldownUntil[m] || 0) <= nowTs);
      const candidates = nonCooled.length > 0 ? nonCooled : rawCandidates.slice(0, 2);

      // Adaptive RPM Pacing: fast 900ms gap for single interactive clicks; 2800-3800ms for batch loops
      const minGapMs = callOpts?.interactiveFast ? 900 : (/flash-lite/i.test(candidates[0] || '') ? 2800 : 3800);
      const elapsedSinceLast = nowTs - (state._lastGeminiCallTs || 0);
      if (state._lastGeminiCallTs && elapsedSinceLast < minGapMs) {
        await sleepAbortable(minGapMs - elapsedSinceLast, batchSignal);
      }

      const backoffMs = [1500, 3500];
      let lastErr = new Error('No Gemini model responded.');
      let rateLimitHits = 0;
      for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
        if (window._efAbortBatchNow || batchSignal?.aborted) {
          throw new DOMException('Aborted by user', 'AbortError');
        }
        const mdl = candidates[mIdx];
        for (let attempt = 0; attempt < 2; attempt++) {
          if (window._efAbortBatchNow || batchSignal?.aborted) {
            throw new DOMException('Aborted by user', 'AbortError');
          }
          const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
          const onBatchAbort = () => { try { ctrl?.abort('User aborted batch'); } catch {} };
          if (ctrl && batchSignal) batchSignal.addEventListener('abort', onBatchAbort, { once: true });
          const timerId = ctrl ? setTimeout(() => ctrl.abort(), 30000) : null;
          try {
            state._lastGeminiCallTs = Date.now();
            const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payloadBody),
              ...(ctrl ? { signal: ctrl.signal } : {})
            });
            if (timerId) clearTimeout(timerId);
            if (ctrl && batchSignal) batchSignal.removeEventListener('abort', onBatchAbort);
            if (resp.ok) {
              state._lastHealthyGeminiModel = mdl;
              delete state._modelCooldownUntil[mdl];
              return await resp.json();
            }

            const errData = await resp.json().catch(() => ({}));
            const msg = errData.error?.message || `HTTP ${resp.status}`;
            if (resp.status === 400 && payloadBody?.generationConfig?.thinkingConfig && /thinking/i.test(msg)) {
              const strippedBody = { ...payloadBody, generationConfig: { ...payloadBody.generationConfig } };
              delete strippedBody.generationConfig.thinkingConfig;
              payloadBody = strippedBody;
              continue;
            }
            lastErr = new Error(msg);
            const isRateLimit = resp.status === 429 || /rate|quota|exhausted|resource_exhausted/i.test(msg);
            const isTransient = resp.status === 503 || isRateLimit || (resp.status >= 500 && resp.status <= 504) ||
              /high\s+demand|overloaded|busy|unavailable|temporarily/i.test(msg);
            if (!isTransient) break;

            const retryHdr = parseFloat(resp.headers?.get('Retry-After') || '0');
            const retryMsgMatch = msg.match(/retry\s+in\s+(\d+(?:\.\d+)?)\s*s/i);
            const retrySec = (Number.isFinite(retryHdr) && retryHdr > 0) ? retryHdr : (retryMsgMatch ? parseFloat(retryMsgMatch[1]) : 0);

            if (isRateLimit) {
              rateLimitHits++;
              state._modelCooldownUntil[mdl] = Date.now() + Math.min(60000, Math.max(15000, Math.ceil((retrySec || 25) * 1000)));
              lastErr.isQuotaExhausted = true;
              if (mIdx < candidates.length - 1) {
                window.logAiDebug?.('ai_rotate', `${mdl} HTTP ${resp.status} rate-limited -> rotating to ${candidates[mIdx + 1]}`);
                if (typeof onStatus === 'function') onStatus(`${mdl} rate-limited — switching to ${candidates[mIdx + 1]}...`);
                break;
              }
              if (attempt < 1) {
                const wait = Math.min(10000, Math.max(3000, Math.ceil((retrySec || 6) * 1000)));
                window.logAiDebug?.('ai_retry', `${mdl} HTTP ${resp.status}: ${msg} (short wait ${(wait / 1000).toFixed(1)}s)`);
                if (typeof onStatus === 'function') onStatus(`${mdl} rate-limited — quick retry in ${(wait / 1000).toFixed(0)}s...`);
                await sleepAbortable(wait, batchSignal);
              }
              continue;
            }

            if (attempt < 1) {
              const jitter = Math.round(Math.random() * 500);
              const wait = Math.min(8000, (retrySec > 0 ? Math.ceil(retrySec * 1000) : backoffMs[attempt]) + jitter);
              window.logAiDebug?.('ai_retry', `${mdl} HTTP ${resp.status}: ${msg} (wait ${(wait / 1000).toFixed(1)}s)`);
              if (typeof onStatus === 'function') onStatus(`${mdl} busy — retrying in ${(wait / 1000).toFixed(1)}s...`);
              await sleepAbortable(wait, batchSignal);
            } else if (typeof onStatus === 'function' && mIdx < candidates.length - 1) {
              onStatus(`${mdl} overloaded — switching to ${candidates[mIdx + 1]}...`);
            }
          } catch (netErr) {
            if (timerId) clearTimeout(timerId);
            if (ctrl && batchSignal) batchSignal.removeEventListener('abort', onBatchAbort);
            if (window._efAbortBatchNow || batchSignal?.aborted) {
              throw new DOMException('Aborted by user', 'AbortError');
            }
            lastErr = netErr?.name === 'AbortError' ? new Error(`${mdl} timed out after 30s`) : netErr;
            if (attempt < 1) await sleepAbortable(backoffMs[attempt], batchSignal);
          }
        }
      }
      if (rateLimitHits >= candidates.length) lastErr.isQuotaExhausted = true;
      throw lastErr;
    }

    function extractGeminiResponseText(data) {
      const parts = data?.candidates?.[0]?.content?.parts;
      if (!Array.isArray(parts) || parts.length === 0) return '';
      const visible = parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('');
      if (visible.trim()) return visible.trim();
      return parts.filter((p) => typeof p.text === 'string').map((p) => p.text).join('').trim();
    }

    function parseJsonObjectResilient(rawText) {
      const cleaned = String(rawText || '{}').replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
        if (Array.isArray(parsed) && parsed[0] && typeof parsed[0] === 'object') return parsed[0];
      } catch {}
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try { return JSON.parse(cleaned.slice(start, end + 1)); } catch {}
      }
      // Fallback regex rescue for truncated JSON {"correctAnswer":"...", "solution":"..."}
      const solM = cleaned.match(/"solution"\s*:\s*"((?:[^"\\]|\\.)*)/);
      const ansM = cleaned.match(/"correctAnswer"\s*:\s*"([^"]*)"/);
      if (solM) {
        let solStr = solM[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
        return { correctAnswer: ansM ? ansM[1] : '', solution: solStr };
      }
      return {};
    }

    async function compressDataUrlForAi(dataUrl, maxDim = 960, quality = 0.78) {
      if (!dataUrl || !dataUrl.includes(',')) return { mimeType: 'image/jpeg', data: '' };
      const origMime = (dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/) || [])[1] || 'image/jpeg';
      const origB64 = dataUrl.split(',')[1];
      // Skip re-encoding if already small JPEG (< 65KB base64)
      if (origMime === 'image/jpeg' && origB64.length < 65000) {
        return { mimeType: 'image/jpeg', data: origB64 };
      }
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = dataUrl;
        });
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width || 1, img.naturalHeight || img.height || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = c.toDataURL('image/jpeg', quality);
        return { mimeType: 'image/jpeg', data: compressed.split(',')[1] };
      } catch {
        return { mimeType: origMime, data: origB64 };
      }
    }

    async function callGeminiStructuredVision(apiKey, model, base64Img, prompt, responseSchema, onStatus = null, maxOutputTokens = 8192, extraOpts = {}) {
      const genCfg = {
        temperature: 0.1,
        maxOutputTokens: maxOutputTokens || 8192,
        responseMimeType: 'application/json',
        responseSchema
      };
      if (typeof extraOpts?.thinkingBudget === 'number') {
        genCfg.thinkingConfig = { thinkingBudget: extraOpts.thinkingBudget };
      }
      const parts = [{ text: prompt }];
      if (Array.isArray(extraOpts?.extraImages)) {
        for (const ex of extraOpts.extraImages) {
          if (ex?.data) parts.push({ inline_data: { mime_type: ex.mimeType || 'image/jpeg', data: ex.data } });
        }
      }
      parts.push({ inline_data: { mime_type: extraOpts?.mimeType || 'image/jpeg', data: base64Img } });
      const body = { contents: [{ parts }], generationConfig: genCfg };

      const data = await callGeminiWithRetryAndFallback(apiKey, model, body, onStatus, { interactiveFast: Boolean(extraOpts?.interactiveFast) });
      const isObjSchema = responseSchema?.type === 'OBJECT';
      const rawText = extractGeminiResponseText(data) || (isObjSchema ? '{}' : '[]');
      return isObjSchema ? parseJsonObjectResilient(rawText) : parseJsonArrayResilient(rawText);
    }

    async function runAiSolutionExtraction(docSlot, pageList, apiKey, model, onStatus = null) {
      const solSchema = {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            testGroup: { type: 'STRING' },
            partSubject: { type: 'STRING' },
            section: { type: 'STRING' },
            sectionIndex: { type: 'INTEGER' },
            qNum: { type: 'INTEGER' },
            answer: { type: 'STRING' },
            solutionText: { type: 'STRING' },
            box_2d: { type: 'ARRAY', items: { type: 'INTEGER' } }
          },
          required: ['qNum', 'answer']
        }
      };

      const solPrompt = `You are a precision exam answer-key and solution extractor. Inspect this ENTIRE image carefully (note: a page may contain BOTH worked solutions in one column AND an Answer Key Grid Table in the other column!).
It may contain:
1) An Answer Key Grid Table (rows labeled "Q."/"Que." with numbers and "A."/"Ans." underneath), OR a Bare Horizontal Sequence Grid (chapter heading like "QUADRATIC EQUATIONS" above bare row "1 2 3 ... 10" and answer row "A C A B ... ABCD").
2) Detailed worked solutions (e.g. "1. Ans. (A) Sol...", "7. Ans. (B,D)", or compact "35.(BD)", "95.(9)").

CRITICAL RULES:
- Extract EVERY SINGLE question-answer pair visible on the page. Do NOT skip any column or row!
- Read grid tables strictly column-by-column: pair each number with the EXACT answer directly below it.
- Track "testGroup" (exact chapter or test name from the page header/banner, e.g. "Relations", "Statistics", "Mathematical Reasoning", "RACE # 01"), "partSubject" ("Physics", "Chemistry", "Mathematics"), and "section" (ONLY Exercise/Section banners like "O-1", "O-2", "S-1", "S-2", "JM", "JA", "EXERCISE-1", "EXERCISE-2", "SECTION-I", never topic subheadings; tag "Do yourself" blocks as "DO-YOURSELF"). Increment sectionIndex for each new table.
- For compact answer-key grid tables, leave "box_2d" empty [] and "solutionText" empty "". Only include "box_2d" for detailed worked solutions with diagrams.
- Count Q cells and A cells in each row block and verify 1-to-1 alignment so answers NEVER shift!`;

      const allEntries = [];
      for (let i = 0; i < pageList.length; i++) {
        const pNum = pageList[i];
        if (typeof onStatus === 'function') {
          onStatus(`Reading Answer Key — Page ${pNum} (${i + 1}/${pageList.length})...`);
        }
        try {
          const offC = await renderDocPageToCanvas(docSlot, pNum);
          const b64 = offC.toDataURL('image/jpeg', 0.90).split(',')[1];
          const parsed = await callGeminiStructuredVision(apiKey, model, b64, solPrompt, solSchema, onStatus, 16384);
          if (!Array.isArray(parsed)) continue;
          for (const item of parsed) {
            const qNumVal = parseInt(item.qNum, 10);
            const ansVal = String(item.answer || '').trim().toUpperCase();
            if (!Number.isFinite(qNumVal) || !ansVal) continue;
            let solImg = '';
            if (Array.isArray(item.box_2d) && item.box_2d.length === 4) {
              const [ymin, xmin, ymax, xmax] = item.box_2d.map((v) => Math.max(0, Math.min(1000, Number(v) || 0)) / 1000);
              if (xmax > xmin + 0.04 && ymax > ymin + 0.03) {
                solImg = cropCanvasNormalized(offC, { l: xmin, r: xmax, t: ymin, b: ymax });
              }
            }
            const normSolSec = (typeof window.normalizeAiExerciseSection === 'function')
              ? (window.normalizeAiExerciseSection(item.section) || item.section || '')
              : (item.section || '');
            let solTestGroup = item.testGroup ? normalizePdfKerningText(item.testGroup) : '';
            const solPartSubj = item.partSubject ? (detectPartSubjectFromLine(item.partSubject) || item.partSubject.trim()) : '';
            if (solTestGroup && isDetectedChapterGroup(solTestGroup)) {
              const canonSolChap = matchCanonicalJeeChapter(solTestGroup, solPartSubj || '');
              if (canonSolChap && canonSolChap.score >= 16) solTestGroup = canonSolChap.chapter;
            }
            allEntries.push({
              sectionIdx: item.sectionIndex || 0,
              section: normSolSec,
              testGroup: solTestGroup,
              partSubject: solPartSubj,
              qNum: qNumVal,
              answer: ansVal,
              solution: item.solutionText || '',
              solutionImageDataUrl: solImg
            });
          }
        } catch (solPageErr) {
          console.warn(`AI Solution extraction skipped page ${pNum}:`, solPageErr);
          window.logAiDebug?.('ai_sol_page_error', `Answer Key Page ${pNum} failed`, solPageErr?.message || String(solPageErr));
        }
      }
      if (allEntries.length === 0) return 0;
      return applyParsedAnswerKeysToStaged(allEntries, { allowSequentialFallback: true });
    }

    async function runOneClickAiProcess() {
      if (window._aiModalActiveMode === 'repair' && typeof window.runManualAiRepairFromModal === 'function') {
        return await window.runManualAiRepairFromModal();
      }
      if (typeof window.runV30AiScanAndRepair === 'function') {
        return await window.runV30AiScanAndRepair(null);
      }
      const apiKey = document.getElementById('ai-api-key').value.trim();
      const selModel = document.getElementById('ai-model').value;
      const model = selModel === 'custom' ? document.getElementById('ai-custom-model').value.trim() : selModel;
      const cropDiagrams = document.getElementById('ai-crop-diagrams').checked;
      const includeSolutions = document.getElementById('ai-include-solutions').checked;
      const generateWorkedSolutions = document.getElementById('ai-generate-solutions').checked;

      const progWrap = document.getElementById('ai-progress-wrap');
      const progBar = document.getElementById('ai-progress-bar');
      const statusEl = document.getElementById('ai-status-msg');
      const errEl = document.getElementById('ai-error-msg');
      errEl.classList.add('hidden');

      if (!apiKey) { errEl.textContent = 'Please paste your Gemini API key first.'; errEl.classList.remove('hidden'); return; }
      if (!model) { errEl.textContent = 'Please select or enter a Gemini model ID.'; errEl.classList.remove('hidden'); return; }

      const qSlot = state.docs.questions;
      const sSlot = state.docs.solutions;
      if (!qSlot.pdfDoc && !qSlot.imageLoaded) {
        errEl.textContent = 'Please load a Questions PDF first.';
        errEl.classList.remove('hidden');
        return;
      }

      await persistApiKey(apiKey);

      const qPages = qSlot.pdfDoc ? parsePageRange(document.getElementById('ai-pages-range').value, qSlot.pageCount) : [1];
      const hasSolDoc = includeSolutions && !!(sSlot.pdfDoc || sSlot.imageLoaded);
      const totalSteps = qPages.length + (hasSolDoc ? 1 : 0) + (generateWorkedSolutions ? 1 : 0);

      progWrap.classList.remove('hidden');
      progBar.style.width = '5%';

      const questionSchema = {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            origQNum: { type: 'INTEGER' },
            section: { type: 'STRING' },
            type: { type: 'STRING', enum: ['MCQ', 'Numerical', 'Subjective'] },
            text: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            correctAnswer: { type: 'STRING' },
            solution: { type: 'STRING' },
            box_2d: { type: 'ARRAY', items: { type: 'INTEGER' } }
          },
          required: ['origQNum', 'type', 'box_2d']
        }
      };

      const questionPrompt = `You are an expert exam digitization engine for JEE/NEET/competitive exam papers (including Organic Chemistry structures, Physics diagrams, and Math equations).
Scan this ENTIRE page from top to bottom (left column first, then right column if 2-column) and extract EVERY SINGLE question visible on this page. Do NOT skip ANY question!

CRITICAL RULES FOR ZERO MISTAKES:
1. EVERY question MUST include an accurate "box_2d": [ymin, xmin, ymax, xmax] on a 0 to 1000 scale (where 0 is top/left edge and 1000 is bottom/right edge).
2. The bounding box MUST enclose the ENTIRE visual question from just above its question number all the way down past ALL chemical reaction schemes, benzene rings, diagrams, tables, AND all options (A), (B), (C), (D). Never cut off options or diagrams!
3. If a page starts with the bottom continuation of a previous question (no question number at the top), ignore page headers/footers and instructions, and extract every numbered question starting on this page.
4. Detect "section" (e.g. "O-1", "O-2", "S-1", "S-2", "JM", "JA", "Exercise-1", "SECTION-I", "SECTION-II") whenever a section or exercise banner appears or continues, and classify "type" accurately:
   - "MCQ" ONLY if the question explicitly shows choices (A), (B), (C), (D)
   - "Numerical" for Integer/Numerical value type (NO (A)(B)(C)(D) options—leave "options": [] and never invent options!)
   - "Subjective" for written/proof/subjective questions
5. Keep "text" concise and clean (we rely on the cropped box_2d image to preserve exact chemical structures and diagrams!). ${generateWorkedSolutions && !hasSolDoc ? 'For EVERY question, also solve it carefully and provide a concise step-by-step worked explanation in "solution" and the final answer in "correctAnswer".' : 'If an answer key or solution is printed right below the question, include it in "correctAnswer" / "solution"; otherwise leave them empty "".'}`;

      const defs = getBatchDefaultCats();
      let currentSection = 'SECTION-I';
      let nextSeqQNum = state.staged.length > 0 ? Math.max(...state.staged.map((s) => s.qNum)) + 1 : 1;
      let extractedCount = 0;

      try {
        setRightTab('staged');
        for (let i = 0; i < qPages.length; i++) {
          if (window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted) break;
          const pNum = qPages[i];
          progBar.style.width = `${Math.round(((i + 0.5) / totalSteps) * 100)}%`;
          statusEl.textContent = `Processing Questions PDF — Page ${pNum} of ${qPages.length} with ${model}...`;

          const offC = await renderDocPageToCanvas(qSlot, pNum);
          const b64 = offC.toDataURL('image/jpeg', 0.90).split(',')[1];
          const items = await callGeminiStructuredVision(apiKey, model, b64, questionPrompt, questionSchema);

          if (!Array.isArray(items)) continue;
          for (const q of items) {
            if (q.section && q.section.trim()) {
              const normSec = typeof window.normalizeAiExerciseSection === 'function'
                ? window.normalizeAiExerciseSection(q.section)
                : q.section.trim();
              if (normSec) currentSection = normSec;
            }
            const origQNum = parseInt(q.origQNum, 10) || nextSeqQNum;
            let croppedImg = '';
            const overlays = [];

            if (cropDiagrams && Array.isArray(q.box_2d) && q.box_2d.length === 4) {
              const [ymin, xmin, ymax, xmax] = q.box_2d.map((v) => Math.max(0, Math.min(1000, Number(v) || 0)) / 1000);
              if (xmax > xmin + 0.03 && ymax > ymin + 0.02) {
                croppedImg = cropCanvasNormalized(offC, { l: xmin, r: xmax, t: ymin, b: ymax });
                overlays.push({ page: pNum, docKey: 'questions', l: xmin, r: xmax, t: ymin, b: ymax, target: 'question' });
              }
            }

            // Check if same section + origQNum already exists (continuation across pages)
            let existing = state.staged.find((s) => s.section === currentSection && s.origQNum === origQNum);
            if (!existing) {
              state.staged.push({
                qNum: nextSeqQNum++,
                origQNum,
                section: currentSection,
                subject: defs.subject,
                topic: defs.topic,
                module: defs.module,
                exercise: window.resolveExerciseLabelForBank({ section: currentSection, exercise: '' }, defs.exercise, false),
                difficulty: 'Medium',
                type: ['MCQ', 'Numerical', 'Subjective'].includes(q.type) ? q.type : 'MCQ',
                text: q.text || '',
                imageDataUrl: croppedImg,
                options: Array.isArray(q.options) && q.options.length === 4 ? q.options : ['', '', '', ''],
                correctAnswer: q.correctAnswer || '',
                solution: q.solution || '',
                solutionImageDataUrl: '',
                pageNum: pNum,
                overlays
              });
              extractedCount++;
            } else {
              if (croppedImg) existing.imageDataUrl = await stitchImagesVertically(existing.imageDataUrl, croppedImg);
              if (!Array.isArray(existing.overlays)) existing.overlays = []; existing.overlays.push(...overlays);
            }
          }
          renderStagedQueue();
        }

        let solMatched = 0;
        if (hasSolDoc) {
          progBar.style.width = `${Math.round(((qPages.length + 0.5) / totalSteps) * 100)}%`;
          statusEl.textContent = `Auto-matching Solutions / Answer Key PDF (${sSlot.pageCount}p)...`;
          const sPages = sSlot.pdfDoc ? parsePageRange(`1-${sSlot.pageCount}`, sSlot.pageCount) : [1];
          solMatched = await runAiSolutionExtraction(sSlot, sPages, apiKey, model);
        }

        let aiSolved = 0;
        if (generateWorkedSolutions) {
          progBar.style.width = `${Math.round(((totalSteps - 0.5) / totalSteps) * 100)}%`;
          aiSolved = await generateAiWorkedSolutionsForStaged(apiKey, model, {
            onlyMissing: true,
            onProgress: (idx, total, item) => {
              statusEl.textContent = `Generating worked solution for Q${item.qNum} (${idx}/${total})...`;
            }
          });
        }

        progBar.style.width = '100%';
        renderAllVisibleOverlays();
        renderStagedQueue();
        document.getElementById('ai-extract-modal').classList.add('hidden');
        progWrap.classList.add('hidden');
        const msgParts = [`Extracted ${extractedCount} question(s)`];
        if (hasSolDoc) msgParts.push(`matched ${solMatched} answer(s)`);
        if (aiSolved > 0) msgParts.push(`generated ${aiSolved} worked solution(s)`);
        showToast(`Done! ${msgParts.join(' & ')}!`);
      } catch (err) {
        progWrap.classList.add('hidden');
        errEl.textContent = `AI extraction failed: ${err.message}`;
        errEl.classList.remove('hidden');
      }
    }

    // ==================== INFINITE SCROLL CANVAS EVENTS ====================
    function setupDelegatedSnippingEvents() {
      const stream = document.getElementById('pdf-pages-stream');

      function getPageNormCoords(e, wrap) {
        const canvas = wrap?.querySelector('canvas');
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const px = Math.max(0, Math.min(rect.width, clientX - rect.left));
        const py = Math.max(0, Math.min(rect.height, clientY - rect.top));
        return { px, py, nx: px / rect.width, ny: py / rect.height, canvas, pageNum: parseInt(wrap.dataset.page, 10) };
      }

      function removeOverlayByDataset(ovEl) {
        const qNum = parseInt(ovEl.dataset.ovQnum, 10);
        const target = ovEl.dataset.ovTarget || 'question';
        const boxKey = ovEl.dataset.ovBox || '';
        const matchBox = (ov) => `${ov.page}:${ov.l.toFixed(4)},${ov.t.toFixed(4)},${ov.r.toFixed(4)},${ov.b.toFixed(4)}` === boxKey;

        if (target === 'paragraph') {
          state.staged.forEach((item) => {
            const before = (item.overlays || []).length;
            item.overlays = (item.overlays || []).filter((ov) => !(ov.target === 'paragraph' && matchBox(ov)));
            if (item.overlays.length !== before) {
              item.paragraphImageDataUrl = '';
              item.paragraphTitle = '';
              if (!item.paragraphText) item.type = 'MCQ';
            }
          });
        } else {
          const idx = state.staged.findIndex((s) => s.qNum === qNum);
          if (idx !== -1) {
            const item = state.staged[idx];
            item.overlays = (item.overlays || []).filter((ov) => !((ov.target || 'question') === target && matchBox(ov)));
            if (target === 'solution') {
              item.solutionImageDataUrl = '';
            } else {
              const hasQOv = item.overlays.some((ov) => (ov.target || 'question') === 'question');
              if (!hasQOv) {
                state.lastDeletedStagedMeta = {
                  qNum: item.qNum,
                  origQNum: item.origQNum,
                  testGroup: item.testGroup || '',
                  section: item.section || '',
                  pageNum: item.pageNum
                };
                state.staged.splice(idx, 1);
                renumberStagedQuestions();
                return;
              }
            }
          }
        }
        renderAllVisibleOverlays();
        renderStagedQueue();
      }

      stream.addEventListener('contextmenu', (e) => {
        const ovEl = e.target.closest('.saved-overlay');
        if (ovEl) {
          e.preventDefault();
          e.stopPropagation();
          const labelTxt = ovEl.textContent?.trim() || 'crop';
          removeOverlayByDataset(ovEl);
          let resetTopMsg = '';
          if (state.cropMode === 'line' && state.lineState.top !== null) {
            state.lineState.top = null;
            state.lineState.topPage = null;
            state.lineState.forceNewTop = false;
            updateLineStepHint();
            renderLineGuides();
            resetTopMsg = ' & TOP line reset';
          }
          showToast(`Unselected ${labelTxt}${resetTopMsg}`, 'info');
          return;
        }
        if (state.cropMode === 'line' && state.lineState.top !== null) {
          e.preventDefault();
          state.lineState.top = null;
          state.lineState.topPage = null;
          state.lineState.forceNewTop = false;
          updateLineStepHint();
          renderLineGuides();
          showToast('TOP line reset — left-click to place a new TOP line', 'info');
        }
      });

      stream.addEventListener('click', async (e) => {
        const delOvBtn = e.target.closest('[data-ov-del]');
        if (delOvBtn) {
          e.preventDefault();
          e.stopPropagation();
          const ovEl = delOvBtn.closest('.saved-overlay');
          if (ovEl) {
            const labelTxt = ovEl.dataset.ovQnum ? `Q${ovEl.dataset.ovQnum}` : 'crop';
            removeOverlayByDataset(ovEl);
            showToast(`Deleted ${labelTxt} & renumbered`, 'info');
          }
          return;
        }
        if (state.cropMode !== 'line') return;
        const wrap = e.target.closest('.pdf-canvas-wrap');
        if (!wrap) return;
        const pt = getPageNormCoords(e, wrap);
        if (!pt) return;
        sanitizeLineState();
        const ls = state.lineState;

        if (ls.left === null) ls.left = pt.nx;
        else if (ls.right === null) {
          if (Math.abs(pt.nx - ls.left) < 0.015) {
            showToast('Click the opposite column edge (too close to LEFT line)', 'info');
            return;
          }
          ls.right = pt.nx;
          if (ls.right < ls.left) { const tmp = ls.left; ls.left = ls.right; ls.right = tmp; }
        } else if (ls.top === null || ls.topPage !== pt.pageNum || ls.forceNewTop || e.shiftKey) {
          ls.top = pt.ny;
          ls.topPage = pt.pageNum;
          ls.forceNewTop = false;
        } else {
          const bottom = pt.ny;
          if (bottom <= ls.top + 0.01) ls.top = bottom;
          else {
            if (!state.renderedPages.has(pt.pageNum)) {
              await renderSinglePdfPageInStream(pt.pageNum);
            }
            const wasRecrop = !!(state.practiceRecropTarget || state.recropStagedTarget);
            await addCroppedRegion({ l: ls.left, r: ls.right, t: ls.top, b: bottom }, pt.canvas, pt.pageNum);
            if (wasRecrop) {
              ls.top = null;
              ls.topPage = null;
              ls.forceNewTop = false;
            } else {
              ls.top = bottom;
              showToast(`Cropped into Q${(parseInt(document.getElementById('crop-next-qnum').value, 10) || 2) - 1} — click next bottom line!`);
            }
          }
        }
        updateLineStepHint();
        renderLineGuides();
      });

      stream.addEventListener('mousemove', (e) => {
        if (state.cropMode === 'line') {
          const wrap = e.target.closest('.pdf-canvas-wrap');
          if (wrap) {
            const pt = getPageNormCoords(e, wrap);
            if (pt) {
              state.lineState.cursorPage = pt.pageNum;
              state.lineState.cursorX = pt.nx;
              state.lineState.cursorY = pt.ny;
              renderLineGuides();
            }
          }
        } else if (state.cropMode === 'box' && state.isDragging && state.dragPage !== null) {
          const wrap = stream.querySelector(`.pdf-canvas-wrap[data-page="${state.dragPage}"]`);
          if (!wrap) return;
          const pt = getPageNormCoords(e, wrap);
          if (!pt) return;
          const box = wrap.querySelector('.crop-selection-box');
          box.style.left = `${Math.min(state.dragStartX, pt.px)}px`;
          box.style.top = `${Math.min(state.dragStartY, pt.py)}px`;
          box.style.width = `${Math.abs(pt.px - state.dragStartX)}px`;
          box.style.height = `${Math.abs(pt.py - state.dragStartY)}px`;
        }
      });

      stream.addEventListener('mouseleave', () => { state.lineState.cursorPage = null; renderLineGuides(); });

      stream.addEventListener('mousedown', (e) => {
        if (state.cropMode !== 'box') return;
        if (e.target.closest('.saved-overlay') && !state.recropStagedTarget && !state.practiceRecropTarget) return;
        const wrap = e.target.closest('.pdf-canvas-wrap');
        if (!wrap) return;
        e.preventDefault();
        const pt = getPageNormCoords(e, wrap);
        if (!pt) return;
        state.isDragging = true;
        state.dragPage = pt.pageNum;
        state.dragStartX = pt.px;
        state.dragStartY = pt.py;
        const box = wrap.querySelector('.crop-selection-box');
        box.style.left = `${pt.px}px`; box.style.top = `${pt.py}px`;
        box.style.width = '0px'; box.style.height = '0px';
        box.classList.remove('hidden');
      });

      window.addEventListener('mouseup', async () => {
        if (!state.isDragging || state.cropMode !== 'box' || state.dragPage === null) return;
        const pNum = state.dragPage;
        state.isDragging = false;
        state.dragPage = null;
        const wrap = stream.querySelector(`.pdf-canvas-wrap[data-page="${pNum}"]`);
        if (!wrap) return;
        const box = wrap.querySelector('.crop-selection-box');
        const canvas = wrap.querySelector('canvas');
        const left = parseFloat(box.style.left) || 0, top = parseFloat(box.style.top) || 0;
        const width = parseFloat(box.style.width) || 0, height = parseFloat(box.style.height) || 0;
        box.classList.add('hidden');
        if (width < 15 || height < 15) return;

        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        if (!state.renderedPages.has(pNum)) await renderSinglePdfPageInStream(pNum);
        const wasRecrop = !!(state.practiceRecropTarget || state.recropStagedTarget);
        await addCroppedRegion({ l: left / rect.width, r: (left + width) / rect.width, t: top / rect.height, b: (top + height) / rect.height }, canvas, pNum);
        if (!wasRecrop) showToast('Box cropped into Staged Queue!');
      });
    }

    function setImportMode(mode) {
      state.importMode = mode;
      const pdfPane = document.getElementById('pdf-viewer-pane');
      const formPane = document.getElementById('question-form-pane');
      const manualBtn = document.getElementById('mode-manual-btn');

      if (mode === 'pdf') {
        pdfPane.classList.remove('hidden');
        formPane.className = 'lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden';
        manualBtn.textContent = 'Manual Entry';
        manualBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition';
      } else {
        pdfPane.classList.add('hidden');
        formPane.className = 'lg:col-span-12 max-w-2xl mx-auto w-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden';
        manualBtn.textContent = 'Back to PDF2CBT';
        manualBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white shadow-sm transition';
        setRightTab('single');
        document.getElementById('mcq-option-texts-details').open = true;
      }
    }

    function setDraftType(type) {
      if (type === 'Paragraph') {
        type = normalizeMultiCorrect(state.draftCorrect || '').includes(',') ? 'Paragraph (Multiple Correct)' : 'Paragraph (Single Correct)';
      }
      state.draftType = type;
      const btns = {
        MCQ: 'type-mcq-btn',
        'Multiple Correct': 'type-msq-btn',
        'Matrix Match': 'type-matrix-btn',
        'Paragraph (Single Correct)': 'type-para-single-btn',
        'Paragraph (Multiple Correct)': 'type-para-multi-btn',
        Numerical: 'type-num-btn',
        Subjective: 'type-subj-btn'
      };
      Object.entries(btns).forEach(([t, id]) => {
        const el = document.getElementById(id);
        if (!el) return;
        const activeBg = isParagraphType(t) ? 'bg-violet-600 text-white' : t === 'Matrix Match' ? 'bg-indigo-600 text-white' : 'bg-blue-600 text-white';
        el.className = t === type
          ? `py-1 px-1.5 rounded-md text-[11px] font-semibold ${activeBg}`
          : 'py-1 px-1.5 rounded-md text-[11px] font-medium text-slate-600 hover:text-slate-900';
      });
      const isOptionType = isOptionBasedType(type);
      const isMultiDraft = type === 'Multiple Correct' || type === 'Paragraph (Multiple Correct)';
      document.getElementById('mcq-fields').classList.toggle('hidden', !isOptionType);
      const lbl = document.getElementById('mcq-key-label');
      if (lbl) lbl.textContent = isMultiDraft ? 'Correct Answer Key (Select multiple)' : 'Correct Answer Key';
      document.getElementById('matrix-fields').classList.toggle('hidden', type !== 'Matrix Match');
      document.getElementById('para-fields').classList.toggle('hidden', !isParagraphType(type) && !state.draftParaImg && !document.getElementById('q-para-text').value.trim());
      document.getElementById('num-fields').classList.toggle('hidden', type !== 'Numerical');
      document.getElementById('subj-fields').classList.toggle('hidden', type !== 'Subjective');
      if (isOptionType) setDraftCorrectAns(state.draftCorrect || 'A');
    }

    function setDraftCorrectAns(val) {
      if (state.draftType === 'Multiple Correct' || state.draftType === 'Paragraph (Multiple Correct)') {
        state.draftCorrect = normalizeMultiCorrect(val) || 'A';
        const sel = new Set(state.draftCorrect.split(',').filter(Boolean));
        document.querySelectorAll('.ans-pill').forEach((btn) => {
          const active = sel.has(btn.dataset.ans);
          btn.className = active
            ? 'ans-pill py-1.5 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-700 font-bold text-sm transition'
            : 'ans-pill py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-50 transition';
        });
      } else {
        const single = String(val || 'A').toUpperCase().charAt(0) || 'A';
        state.draftCorrect = single;
        document.querySelectorAll('.ans-pill').forEach((btn) => {
          const active = btn.dataset.ans === single;
          btn.className = active
            ? 'ans-pill py-1.5 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-700 font-bold text-sm transition'
            : 'ans-pill py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-50 transition';
        });
      }
    }

    function resetQuestionForm(keepCats = true) {
      const prevSubj = document.getElementById('q-subject').value;
      const prevTop = document.getElementById('q-topic').value;
      const prevMod = document.getElementById('q-module').value;
      const prevEx = document.getElementById('q-exercise').value;

      document.getElementById('edit-question-id').value = '';
      document.getElementById('form-heading').innerHTML = '<i data-lucide="plus-circle" class="w-4 h-4 text-blue-600"></i><span>Add Question to Database</span>';
      document.getElementById('save-question-btn').innerHTML = '<i data-lucide="save" class="w-4 h-4"></i><span>Save Question to Database</span>';
      document.getElementById('q-text').value = '';
      document.getElementById('opt-a').value = ''; document.getElementById('opt-b').value = '';
      document.getElementById('opt-c').value = ''; document.getElementById('opt-d').value = '';
      document.getElementById('q-num-answer').value = '';
      document.getElementById('q-matrix-answer').value = '';
      document.getElementById('q-solution').value = '';
      document.getElementById('q-para-title').value = '';
      document.getElementById('q-para-text').value = '';
      state.draftQImg = ''; state.draftSolImg = ''; state.draftParaImg = '';
      document.getElementById('q-img-preview-box').classList.add('hidden');
      document.getElementById('sol-img-preview-box').classList.add('hidden');
      document.getElementById('para-img-preview-box').classList.add('hidden');
      if (keepCats) {
        document.getElementById('q-subject').value = prevSubj || 'Physics';
        document.getElementById('q-topic').value = prevTop;
        document.getElementById('q-module').value = prevMod;
        document.getElementById('q-exercise').value = prevEx;
      }
      setDraftType('MCQ');
      setDraftCorrectAns('A');
      if (window.lucide) lucide.createIcons();
    }

    async function loadQuestionIntoForm(q) {
      if (q && q._isLightStub) await hydrateQuestionsBatch([q.id]);
      switchTab('import');
      setRightTab('single');
      if (!q.imageDataUrl && !state.docs.questions.pdfDoc) setImportMode('manual');
      document.getElementById('edit-question-id').value = q.id;
      document.getElementById('form-heading').innerHTML = '<i data-lucide="pencil" class="w-4 h-4 text-amber-600"></i><span>Edit &amp; Classify Question</span>';
      document.getElementById('save-question-btn').innerHTML = '<i data-lucide="check" class="w-4 h-4"></i><span>Update Question</span>';
      document.getElementById('q-subject').value = q.subject || '';
      document.getElementById('q-topic').value = q.topic || '';
      document.getElementById('q-module').value = q.module || '';
      document.getElementById('q-exercise').value = q.exercise || '';
      document.getElementById('q-difficulty').value = q.difficulty || 'Medium';
      document.getElementById('q-text').value = q.text || '';
      document.getElementById('q-solution').value = q.solution || '';
      document.getElementById('q-para-title').value = q.paragraphTitle || '';
      document.getElementById('q-para-text').value = q.paragraphText || '';
      if (q.paragraphImageDataUrl) {
        state.draftParaImg = q.paragraphImageDataUrl;
        document.getElementById('para-img-preview').src = q.paragraphImageDataUrl;
        document.getElementById('para-img-preview-box').classList.remove('hidden');
      } else { state.draftParaImg = ''; document.getElementById('para-img-preview-box').classList.add('hidden'); }
      setDraftType(q.type || 'MCQ');
      if (isOptionBasedType(q.type)) {
        setDraftCorrectAns(q.correctAnswer || 'A');
        document.getElementById('opt-a').value = q.options?.[0] || '';
        document.getElementById('opt-b').value = q.options?.[1] || '';
        document.getElementById('opt-c').value = q.options?.[2] || '';
        document.getElementById('opt-d').value = q.options?.[3] || '';
      } else if (q.type === 'Matrix Match') {
        document.getElementById('q-matrix-answer').value = q.correctAnswer || '';
      } else if (q.type === 'Numerical') {
        document.getElementById('q-num-answer').value = q.correctAnswer || '';
      }
      if (q.imageDataUrl) {
        state.draftQImg = q.imageDataUrl;
        document.getElementById('q-img-preview').src = q.imageDataUrl;
        document.getElementById('q-img-preview-box').classList.remove('hidden');
      } else { state.draftQImg = ''; document.getElementById('q-img-preview-box').classList.add('hidden'); }
      if (q.solutionImageDataUrl) {
        state.draftSolImg = q.solutionImageDataUrl;
        document.getElementById('sol-img-preview').src = q.solutionImageDataUrl;
        document.getElementById('sol-img-preview-box').classList.remove('hidden');
      } else { state.draftSolImg = ''; document.getElementById('sol-img-preview-box').classList.add('hidden'); }
      if (window.lucide) lucide.createIcons();
    }

    function loadStagedIntoForm(qNum) {
      const item = state.staged.find((s) => s.qNum === qNum);
      if (!item) return;
      setRightTab('single');
      document.getElementById('edit-question-id').value = `__staged__${item.qNum}`;
      document.getElementById('form-heading').innerHTML = `<i data-lucide="pencil" class="w-4 h-4 text-blue-600"></i><span>Edit / Recrop Staged Q#${item.qNum}</span>`;
      document.getElementById('save-question-btn').innerHTML = `<i data-lucide="check" class="w-4 h-4"></i><span>Update Staged Q#${item.qNum}</span>`;
      document.getElementById('q-subject').value = item.subject || '';
      document.getElementById('q-topic').value = item.topic || '';
      document.getElementById('q-module').value = item.module || '';
      document.getElementById('q-exercise').value = item.exercise || '';
      document.getElementById('q-difficulty').value = item.difficulty || 'Medium';
      document.getElementById('q-text').value = item.text || '';
      document.getElementById('q-solution').value = item.solution || '';
      document.getElementById('q-para-title').value = item.paragraphTitle || '';
      document.getElementById('q-para-text').value = item.paragraphText || '';
      if (item.paragraphImageDataUrl) {
        state.draftParaImg = item.paragraphImageDataUrl;
        document.getElementById('para-img-preview').src = item.paragraphImageDataUrl;
        document.getElementById('para-img-preview-box').classList.remove('hidden');
      } else { state.draftParaImg = ''; document.getElementById('para-img-preview-box').classList.add('hidden'); }
      setDraftType(item.type || 'MCQ');
      if (isOptionBasedType(item.type)) {
        setDraftCorrectAns(item.correctAnswer || '');
        document.getElementById('opt-a').value = item.options?.[0] || '';
        document.getElementById('opt-b').value = item.options?.[1] || '';
        document.getElementById('opt-c').value = item.options?.[2] || '';
        document.getElementById('opt-d').value = item.options?.[3] || '';
      } else if (item.type === 'Matrix Match') {
        document.getElementById('q-matrix-answer').value = item.correctAnswer || '';
      } else if (item.type === 'Numerical') {
        document.getElementById('q-num-answer').value = item.correctAnswer || '';
      }
      if (item.imageDataUrl) {
        state.draftQImg = item.imageDataUrl;
        document.getElementById('q-img-preview').src = item.imageDataUrl;
        document.getElementById('q-img-preview-box').classList.remove('hidden');
      } else { state.draftQImg = ''; document.getElementById('q-img-preview-box').classList.add('hidden'); }
      if (item.solutionImageDataUrl) {
        state.draftSolImg = item.solutionImageDataUrl;
        document.getElementById('sol-img-preview').src = item.solutionImageDataUrl;
        document.getElementById('sol-img-preview-box').classList.remove('hidden');
      } else { state.draftSolImg = ''; document.getElementById('sol-img-preview-box').classList.add('hidden'); }
      if (window.lucide) lucide.createIcons();
      showToast(`Editing Q#${item.qNum} — crop on the PDF anytime to replace its image!`, 'info');
    }

    // ---- v3.3.47 Item 9.3: Opt-In "OCR Handwritten Key Page" (1 Gemini Vision call on 1 scanned key page) ----
    window.ocrHandwrittenKeyPageWithAi = async function ocrHandwrittenKeyPageWithAi(opts = {}) {
      const apiKey = (document.getElementById('ai-api-key')?.value || state.savedGeminiApiKey || localStorage.getItem('examforge_gemini_key') || '').trim();
      const model = state.savedGeminiModel || document.getElementById('ai-model')?.value || 'gemini-2.5-flash';
      if (!apiKey) {
        showToast('Enter or save your Gemini API key in Settings / AI Scan first to OCR handwritten keys.', 'error');
        return { parsedCount: 0, matchedCount: 0 };
      }
      const docKey = opts.docKey || (state.docs.solutions?.pdfDoc ? 'solutions' : 'questions');
      const slot = state.docs[docKey] || getActiveDoc();
      if (!slot || (!slot.pdfDoc && !slot.imageLoaded)) {
        showToast('Load a PDF or image containing the handwritten/scanned Answer Key page first.', 'error');
        return { parsedCount: 0, matchedCount: 0 };
      }
      const maxP = slot.pageCount || 1;
      const targetPage = Math.min(maxP, Math.max(1, parseInt(opts.pageNum || maxP, 10) || maxP));
      const statusEl = opts.statusEl || document.getElementById('sol-status-msg');
      const setStatus = (msg, cls) => {
        if (!statusEl) return;
        statusEl.className = cls || 'rounded-lg p-2.5 text-xs bg-violet-50 text-violet-800 border border-violet-200';
        statusEl.textContent = msg;
        statusEl.classList.remove('hidden');
      };

      try {
        setStatus(`Rendering page ${targetPage} and running 1 Gemini Vision OCR call...`);
        const pageCanvas = await renderDocPageToCanvas(slot, targetPage, 2.0);
        const rawUrl = pageCanvas.toDataURL('image/jpeg', 0.88);
        const imgPayload = await compressDataUrlForAi(rawUrl, 1600, 0.86);
        if (!imgPayload?.data) throw new Error('Could not encode key page image.');

        const prompt = [
          'You are reading a single scanned or handwritten JEE Answer Key page.',
          'Extract EVERY question number and its exact answer key visible on this page.',
          'Rules:',
          '- Return ONLY a JSON array of objects: [{"qNum": 1, "answer": "A", "section": ""}].',
          '- For MCQ options 1/2/3/4 (like Allen/NTA numeric-letter keys), keep "1", "2", "3", "4" or "A", "B", "C", "D" as written.',
          '- For multiple-correct, join with commas like "A,C" or "1,3".',
          '- For numerical/integer/fraction/symbolic answers, write exact value like "42", "3.14", "1/2", "G/20", "sqrt(3)", "2 to 4", or "BONUS"/"DROP".',
          '- If section headers exist (e.g. "O-1", "S-1", "JM", "JA"), put them in "section", else "".',
          '- Do not guess or invent questions not visible on the page.'
        ].join('\n');

        const body = {
          contents: [{
            parts: [
              { inlineData: { mimeType: imgPayload.mimeType, data: imgPayload.data } },
              { text: prompt }
            ]
          }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json'
          }
        };

        const resp = await callGeminiWithRetryAndFallback(apiKey, model, body, (stMsg) => setStatus(stMsg), { interactiveFast: true });
        const rawText = extractGeminiResponseText(resp);
        const arr = parseJsonArrayResilient(rawText);
        if (!Array.isArray(arr) || arr.length === 0) {
          setStatus('No answer keys were detected on that page.', 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200');
          return { parsedCount: 0, matchedCount: 0 };
        }

        const entries = [];
        for (const row of arr) {
          if (!row) continue;
          const qNum = parseInt(row.qNum, 10);
          let ans = String(row.answer ?? '').trim();
          if (!qNum || !ans) continue;
          if (/^[1-4](?:\s*,\s*[1-4])*$/.test(ans)) {
            const stagedItem = state.staged.find((s) => Number(s.origQNum || s.qNum) === qNum);
            const looksMcq = stagedItem ? (stagedItem.hasMcqOptions || isOptionBasedType(stagedItem.type)) : false;
            if (looksMcq && !stagedItem?.hasNumberOptions) {
              const mapLet = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
              ans = ans.split(',').map((d) => mapLet[d.trim()] || d.trim()).join(',');
            }
          }
          entries.push({
            qNum,
            section: row.section ? (normalizeSectionName?.(row.section) || String(row.section).trim()) : '',
            answer: ans,
            isSubjectiveKey: /^(?:subjective|see\s+sol)/i.test(ans)
          });
        }

        let matched = 0;
        if (entries.length > 0 && state.staged.length > 0 && typeof applyParsedAnswerKeysToStaged === 'function') {
          matched = applyParsedAnswerKeysToStaged(entries, { allowSequentialFallback: true });
          if (typeof renderStagedQueue === 'function') renderStagedQueue();
        }
        setStatus(`OCR extracted ${entries.length} key(s) from page ${targetPage} and matched ${matched} staged question(s) in 1 AI call!`, 'rounded-lg p-2.5 text-xs bg-emerald-50 text-emerald-800 border border-emerald-200');
        showToast(`Handwritten Key OCR: extracted ${entries.length} keys & matched ${matched} staged Q(s) (1 AI call)!`, matched > 0 ? 'success' : 'info');
        return { parsedCount: entries.length, matchedCount: matched, entries };
      } catch (err) {
        setStatus(`Handwritten key OCR failed: ${err?.message || err}`, 'rounded-lg p-2.5 text-xs bg-rose-50 text-rose-700 border border-rose-200');
        showToast(`Handwritten key OCR failed: ${err?.message || err}`, 'error');
        return { parsedCount: 0, matchedCount: 0 };
      }
    };
