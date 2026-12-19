    async function extractPdfPageText() {
      const doc = getActiveDoc();
      if (!doc.pdfDoc) { showToast('Text extraction is available for PDF files.', 'info'); return; }
      try {
        const page = await doc.pdfDoc.getPage(state.visiblePage);
        const textContent = await page.getTextContent();
        const text = textContent.items.map((item) => item.str).join(' ').replace(/\s+/g, ' ').trim();
        if (!text) { showToast('No selectable text found on this page (try One-Click AI Process!).', 'info'); return; }
        setRightTab('single');
        document.getElementById('q-text').value = text.slice(0, 1200);
        showToast(`Extracted Page ${state.visiblePage} text into Single Form`);
      } catch { showToast('Failed to extract text from page.', 'error'); }
    }

    function normalizeSectionName(raw) {
      if (!raw) return '';
      const str = String(raw).trim();
      if (/^TOPIC-\d{1,2}$/i.test(str)) return str.toUpperCase();
      if (/^SELECTED\s+PROBLEMS\s+FROM\s+JEE[\s-]*MAINS?/i.test(str)) return 'EXERCISE-JM';
      if (/^SELECTED\s+PROBLEMS\s+FROM\s+JEE[\s-]*ADV/i.test(str)) return 'EXERCISE-JA';
      // Recognize concise canonical exercise codes directly (e.g. "O-1", "O-2", "S-1", "JM", "JA", "JEE-MAIN", "JEE-ADVANCED")
      // v3.3.44: Require explicit hyphen for bare O-1/S-1/O-2/S-2 (digits 1-6 or I-V) so bare diagram labels S1, S2, L1, L2, E0, OX, LX NEVER hijack activeSectionName!
      const exStr = str.replace(/_/g, ' ');
      const shortCode = exStr.match(/^(?:(?:EXERCISE\s*(?:[#:\-–—]+\s*)?\(?\s*)(O|S)\b|(?:EXERCISE\s*(?:[#:\-–—]+\s*)?\(?\s*)(O[-\s]*(?:[1-6]|I{1,3}|IV|V)|S[-\s]*(?:[1-6]|I{1,3}|IV|V)|E[-\s]*(?:[1-6]|I{1,3}|IV|V)|L[-\s]*(?:[1-6]|I{1,3}|IV|V))|(O\s*[-–—]\s*(?:[1-6]|I{1,3}|IV|V)|S\s*[-–—]\s*(?:[1-6]|I{1,3}|IV|V)|JM(?:[-\s]*(?:\d+|[IVX]+))?|JA(?:[-\s]*(?:\d+|[IVX]+))?|J(?:EE)?[\s-]*MAINS?|J(?:EE)?[\s-]*ADV(?:ANCE[D]?)?))\)?$/i);
      if (shortCode) {
        let tag = (shortCode[1] || shortCode[2] || shortCode[3] || '').toUpperCase().replace(/[–—]/g, '-').replace(/\s+/g, '');
        if (/^(?:J(?:EE)?-?)?MAINS?$/.test(tag) || tag === 'JM') return 'EXERCISE-JM';
        if (/^(?:J(?:EE)?-?)?ADV(?:ANCE[D]?)?$/.test(tag) || tag === 'JA') return 'EXERCISE-JA';
        let dash = tag.replace(/^([OSEL]|JM|JA)(\d+|[IVX]+)$/, '$1-$2');
        const romMap = { I: '1', II: '2', III: '3', IV: '4', V: '5' };
        dash = dash.replace(/^([OSEL]|JM|JA)-(I|II|III|IV|V)$/, (_, p, r) => `${p}-${romMap[r] || r}`);
        return `EXERCISE-${dash}`;
      }
      const mEx = exStr.match(/\bEXERCISE\s*(?:[#:\-–—]+\s*)?\(?\s*(J(?:EE)?[\s-]*MAINS?(?:'S)?|MAINS?|IIT[\s-]*QUESTIONS?|J(?:EE)?[\s-]*ADV(?:ANCE[D]?)?|ADV(?:ANCE[D]?)?|JM(?:[-\s]*(?:\d+|[IVX]+))?|JA(?:[-\s]*(?:\d+|[IVX]+))?|O(?:[-\s]*(?:\d+|[IVX]+))?|S(?:[-\s]*(?:\d+|[IVX]+))?|[IVX]+|\d+)(?=\b|[_\(\s\-–—:,]|$)\)?/i);
      if (mEx) {
        let rawTag = mEx[1].toUpperCase().replace(/'S$/i, '').replace(/\s+/g, '');
        if (/^(?:J(?:EE)?-?)?MAINS?$/.test(rawTag) || rawTag === 'JM') return 'EXERCISE-JM';
        if (/^(?:J(?:EE)?-?)?ADV(?:ANCE[D]?)?$/.test(rawTag) || /^IIT-?QUESTIONS?$/.test(rawTag) || rawTag === 'JA') {
          if (/\bSUBJECTIVE\b/i.test(exStr)) return 'EXERCISE-JA (Subjective)';
          return 'EXERCISE-JA';
        }
        // OCR frequently reads letter 'O' in "EXERCISE # O-1" as digit '0' ("EXERCISE # 0-1" or "EXERCISE # 0")
        if (rawTag === '0') rawTag = 'O-1';
        else if (/^0-?([1-4]|[IVX]+)$/.test(rawTag)) rawTag = rawTag.replace(/^0-?/, 'O-');
        let dashNorm = rawTag.replace(/^([OS]|JM|JA)([0-9]+|[IVX]+)$/, '$1-$2');
        const romanToNum = { I: '1', II: '2', III: '3', IV: '4', V: '5' };
        dashNorm = dashNorm.replace(/^([OS]|JM|JA)-(I|II|III|IV|V)$/, (_, pfx, rom) => `${pfx}-${romanToNum[rom] || rom}`);
        if (romanToNum[dashNorm]) dashNorm = romanToNum[dashNorm];
        return `EXERCISE-${dashNorm}`;
      }
      // Guard against prose false positives like "Find density at cross section 2." or "in section 1 of the wire"
      if (/\b(?:cross[-\s]+section|at\s+section|in\s+section|of\s+section|this\s+section|each\s+section|the\s+section|a\s+section|circular\s+section|conic\s+section)\b/i.test(str)) {
        return '';
      }
      // Strict word boundaries & explicit separator so words like "particle" NEVER match "PART I"!
      const m = str.match(/(?:^|[\s:\[\(])(?:SECTION|PART)\b\s*(?:[-–—:]\s*|\s+)([IVX]+|\d+)\b(?:\s*\(\s*([ivx]+|\d+)\s*\))?/i);
      if (!m) return '';
      const main = m[1].toUpperCase();
      const sub = m[2] ? ` (${m[2].toLowerCase()})` : '';
      return `SECTION-${main}${sub}`;
    }

    // ==================== LOCAL OCR COMPANION & DUPLICATE QUESTION DETECTION ====================
    function getLocalOcrSettings() {
      const enabled = localStorage.getItem('forgeprep_local_ocr_enabled') === 'true';
      const url = (localStorage.getItem('forgeprep_local_ocr_url') || 'http://127.0.0.1:8765').trim().replace(/\/+$/, '');
      return { enabled, url: url || 'http://127.0.0.1:8765' };
    }

    async function checkLocalOcrHealth(customUrl = '') {
      const url = (customUrl || getLocalOcrSettings().url).replace(/\/+$/, '');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(`${url}/health`, { method: 'GET', signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
        const data = await res.json();
        return data || { ok: false, error: 'Invalid response' };
      } catch (err) {
        clearTimeout(timer);
        return { ok: false, error: err?.name === 'AbortError' ? 'Connection timed out' : 'Companion not running on this device' };
      }
    }

    async function maybeUpgradeSlotWithLocalOcr(docKey, onStatus = null, opts = {}) {
      const cfg = getLocalOcrSettings();
      if (!opts.forceRun && !cfg.enabled) return false;
      const slot = state.docs?.[docKey];
      if (!slot || !slot.pdfDoc || !slot.rawBytes || slot.localOcrApplied) return false;
      const totalPages = slot.pdfDoc.numPages || 0;
      if (totalPages === 0) return false;

      // Scan pages (skip pure cover page 1 when multi-page) to detect scanned / partially scanned PDFs
      const startPage = totalPages > 2 ? 2 : 1;
      let needsOcr = false;
      for (let pNum = startPage; pNum <= totalPages; pNum++) {
        try {
          const page = await slot.pdfDoc.getPage(pNum);
          const tc = await page.getTextContent();
          const raw = (tc.items || []).map((it) => it.str || '').join(' ');
          const cleaned = raw
            .replace(/node\d+\\[^\s]*/gi, ' ')
            .replace(/\b(?:ALLEN|JEE[-\s]*(?:MAIN|ADV(?:ANCED)?|PHYSICS|CHEMISTRY|MATHS?)|PAGE\s*\d+|www\.[a-z0-9.\-]+)\b/gi, ' ')
            .replace(/[^A-Za-z0-9]/g, '');
          if (cleaned.length < 25) {
            needsOcr = true;
            break;
          }
        } catch {
          needsOcr = true;
          break;
        }
        if (pNum % 16 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      if (!needsOcr) return false;

      const health = await checkLocalOcrHealth();
      if (!health?.ok) return false;

      const label = slot.name || `${docKey}.pdf`;
      window.efPipelineLog?.(label, 'local_ocr_single', `Scanned pages detected in single-PDF ${docKey} slot — sending to Local OCR Companion`, 'info');
      if (typeof onStatus === 'function') onStatus('Local OCR Companion...');
      const ocrRes = await runLocalOcrCompanion(slot.rawBytes, label, onStatus);
      if (ocrRes?.ok && ocrRes.bytes?.length > 100) {
        const copyForPdfJs = ocrRes.bytes.slice(0);
        const copyForStorage = ocrRes.bytes.slice(0);
        const newDoc = await window.pdfjsLib.getDocument({ data: copyForPdfJs }).promise;
        slot.pdfDoc = newDoc;
        slot.pageCount = newDoc.numPages;
        slot.rawBytes = copyForStorage;
        slot.localOcrApplied = true;
        try {
          const prevPdfId = slot.dbPdfId || '';
          slot.dbPdfId = await savePdfToDB(docKey, label, 'application/pdf', copyForStorage);
          if (prevPdfId && prevPdfId !== slot.dbPdfId && typeof pruneOrphanedPdfs === 'function') {
            pruneOrphanedPdfs().catch(() => {});
          }
        } catch {}
        if (state.activeDocKey === docKey && typeof renderPdfPage === 'function') {
          try { await renderPdfPage(slot.currentPage || 1); } catch {}
        }
        window.efPipelineLog?.(label, 'local_ocr_single_done', `Local OCR completed in ${ocrRes.durationSec || '?'}s`, 'info');
        showToast(`Local OCR Companion finished ${label}${ocrRes.durationSec ? ` in ${ocrRes.durationSec}s` : ''}!`, 'success');
        return true;
      }
      window.efPipelineLog?.(label, 'local_ocr_single_fallback', `Local OCR failed (${ocrRes?.error || 'unknown'}) — falling back to browser OCR`, 'warn');
      return false;
    }

    async function runLocalOcrCompanion(pdfBytes, fileName = 'scanned.pdf', onStatus = null) {
      const { url } = getLocalOcrSettings();
      try {
        // Prefer v1.3 Async Job API (immune to browser 2-minute idle-socket timeouts!)
        const startRes = await fetch(`${url}/ocr/start`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/pdf',
            'X-Filename': encodeURIComponent(fileName || 'scanned.pdf')
          },
          body: pdfBytes
        });
        if (startRes.status === 202 || startRes.ok) {
          const sj = await startRes.json();
          if (sj?.ok && sj.job_id) {
            const jobId = sj.job_id;
            const maxWaitMs = 30 * 60 * 1000;
            const t0 = Date.now();
            while (Date.now() - t0 < maxWaitMs) {
              await new Promise((r) => setTimeout(r, 2000));
              const stRes = await fetch(`${url}/ocr/status/${jobId}`);
              if (!stRes.ok) return { ok: false, error: `Status check failed (HTTP ${stRes.status})` };
              const st = await stRes.json();
              if (st.status === 'running') {
                if (typeof onStatus === 'function') onStatus(`${st.stage || 'Running OCRmyPDF...'} (${Math.round(st.elapsed_sec || 0)}s)`);
                continue;
              }
              if (st.status === 'error') {
                return { ok: false, error: st.error || 'Local OCR failed' };
              }
              if (st.status === 'done') {
                const dlRes = await fetch(`${url}/ocr/result/${jobId}`);
                if (!dlRes.ok) return { ok: false, error: `Download failed (HTTP ${dlRes.status})` };
                const outBuf = await dlRes.arrayBuffer();
                return { ok: true, bytes: new Uint8Array(outBuf), durationSec: String(st.duration_sec || '') };
              }
            }
            return { ok: false, error: 'Local OCR timed out (>30 min)' };
          }
        }
        // Fallback for older v1.0-v1.2 companions without /ocr/start
        const res = await fetch(`${url}/ocr`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/pdf',
            'X-Filename': encodeURIComponent(fileName || 'scanned.pdf')
          },
          body: pdfBytes
        });
        if (!res.ok) {
          let errMsg = `HTTP ${res.status}`;
          try { const j = await res.json(); if (j?.error) errMsg = j.error; } catch {}
          return { ok: false, error: errMsg };
        }
        const outBuf = await res.arrayBuffer();
        const durationSec = res.headers.get('X-OCR-Duration-Sec') || '';
        return { ok: true, bytes: new Uint8Array(outBuf), durationSec };
      } catch (err) {
        return { ok: false, error: err?.message || 'Failed to reach Local OCR Companion' };
      }
    }

    function computeImageFingerprint(dataUrl) {
      const s = String(dataUrl || '');
      if (s.length < 120) return '';
      const mid = Math.floor(s.length / 2);
      return `${s.length}:${s.slice(40, 96)}:${s.slice(mid, mid + 56)}:${s.slice(-56)}`;
    }

    function computeCropBoxKey(pdfName, pageNum, cropRect) {
      const pName = String(pdfName || '').trim().toLowerCase();
      if (!pName || !cropRect || typeof cropRect.t !== 'number' || typeof cropRect.b !== 'number') return '';
      const q = (v) => Math.round(Number(v || 0) * 50);
      return `${pName}|p${Number(pageNum || 1)}|${q(cropRect.l)},${q(cropRect.r)},${q(cropRect.t)},${q(cropRect.b)}`;
    }

    function computePdfSecQKey(pdfName, section, origQNum, pageNum = 0, testGroup = '') {
      const pName = String(pdfName || '').trim().toLowerCase();
      const qn = parseInt(origQNum || 0, 10);
      if (!pName || !qn) return '';
      const sec = (normalizeSectionName(section || '') || String(section || '').trim()).toLowerCase();
      const tg = String(testGroup || '').trim().toLowerCase();
      const pg = Number(pageNum || 0) > 0 ? `p${Number(pageNum)}` : '';
      return `${pName}|${tg}|${sec}|${pg}|q${qn}`;
    }

    function computeTextFingerprint(subject, text) {
      const norm = String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (norm.length < 30) return '';
      return `${String(subject || '').trim().toLowerCase()}|${norm.slice(0, 140)}|${norm.length}`;
    }

    function buildQuestionDuplicateIndex(existingList = state.questions, { bankOnly = true } = {}) {
      const pdfSecSet = new Set();
      const cropBoxSet = new Set();
      const imgSet = new Set();
      const txtSet = new Set();

      const addRec = (q) => {
        if (!q) return;
        const pdf = q.sourcePdfName || q.sourcePdf || '';
        const k1 = computePdfSecQKey(pdf, q.section || '', q.origQNum || q.qNum || 0, q.pageNum || 0, q.testGroup || q.topic || '');
        if (k1) pdfSecSet.add(k1);
        const rect = q.cropRect || (Array.isArray(q.overlays) && q.overlays[0] ? q.overlays[0] : null);
        const k2 = computeCropBoxKey(pdf, q.pageNum || 1, rect);
        if (k2) cropBoxSet.add(k2);
        const k3 = computeImageFingerprint(q.imageDataUrl);
        if (k3) imgSet.add(k3);
        const k4 = computeTextFingerprint(q.subject, q.text);
        if (k4) txtSet.add(k4);
      };

      for (const q of (existingList || [])) {
        if (bankOnly && (q?.isTestOnly || q?.savedTestId || q?.sourceTestId)) continue;
        addRec(q);
      }

      return {
        isDuplicate(cand, pdfFallback = '') {
          if (!cand) return false;
          const pdf = cand.sourcePdfName || cand.sourcePdf || pdfFallback || '';
          const k1 = computePdfSecQKey(pdf, cand.section || '', cand.origQNum || cand.qNum || 0, cand.pageNum || 0, cand.testGroup || cand.topic || '');
          if (k1 && pdfSecSet.has(k1)) return true;
          const rect = cand.cropRect || (Array.isArray(cand.overlays) && cand.overlays[0] ? cand.overlays[0] : null);
          const k2 = computeCropBoxKey(pdf, cand.pageNum || 1, rect);
          if (k2 && cropBoxSet.has(k2)) return true;
          const k3 = computeImageFingerprint(cand.imageDataUrl);
          if (k3 && imgSet.has(k3)) return true;
          const k4 = computeTextFingerprint(cand.subject, cand.text);
          if (k4 && txtSet.has(k4)) return true;
          return false;
        },
        remember(cand, pdfFallback = '') {
          if (!cand) return;
          addRec({ ...cand, sourcePdfName: cand.sourcePdfName || cand.sourcePdf || pdfFallback || '' });
        }
      };
    }

    function detectPartSubjectFromLine(raw) {
      if (!raw) return '';
      const str = String(raw).trim();
      const m = str.match(/\bPART\s*[-–—:\s]*(?:[IVX]+|\d+)\s*[:\-–—]\s*(PHYSICS|CHEMISTRY|MATHEMATICS|MATHS?|BIOLOGY)\b/i);
      if (!m) return '';
      const rawS = m[1].toUpperCase();
      if (rawS.startsWith('PHYS')) return 'Physics';
      if (rawS.startsWith('CHEM')) return 'Chemistry';
      if (rawS.startsWith('MATH')) return 'Mathematics';
      if (rawS.startsWith('BIO')) return 'Biology';
      return '';
    }

    function shortSectionLabel(sec) {
      if (!sec) return '';
      let s = String(sec).trim().replace(/\s+/g, ' ');
      if (/^EXERCISE-/i.test(s)) s = s.replace(/^EXERCISE-/i, '');
      else if (/^SECTION-/i.test(s)) s = s.replace(/^SECTION-/i, 'Sec ');
      // Normalize Roman exercise suffixes (O-I -> O-1, S-II -> S-2) and bare numeric exercise codes (1 -> Exercise 1)
      const romMap = { I: '1', II: '2', III: '3', IV: '4', V: '5' };
      const romM = s.match(/^([OSEL])-?(I|II|III|IV|V)$/i);
      if (romM) s = `${romM[1].toUpperCase()}-${romMap[romM[2].toUpperCase()]}`;
      if (/^\d+[A-Z]?$/i.test(s)) s = `Exercise ${s.toUpperCase()}`;
      return s;
    }

    window.resolveExerciseLabelForBank = function resolveExerciseLabelForBank(item, fallbackEx = '', hasMultipleSections = false) {
      if (isSuppressedExercise(item?.exercise) || isSuppressedExercise(fallbackEx)) return '';
      const rawEx = String(item?.exercise || '').trim();
      if (rawEx && !/^SECTION-I$/i.test(rawEx)) {
        return shortSectionLabel(normalizeSectionName(rawEx) || rawEx);
      }
      const rawSec = String(item?.section || '').trim();
      if (rawSec) {
        const normSec = normalizeSectionName(rawSec) || rawSec;
        const isGenericSecOne = /^(?:SECTION-I|Sec\s*I|Sec\s*1)$/i.test(normSec);
        if (!isGenericSecOne || hasMultipleSections) {
          const lbl = shortSectionLabel(normSec);
          if (lbl && !isSuppressedExercise(lbl)) return lbl;
        }
      }
      const fb = String(fallbackEx || '').trim();
      return fb ? shortSectionLabel(fb) : '';
    };

    function hasStagedAnswer(item) {
      if (!item) return false;
      if (item.type === 'Subjective') {
        return Boolean((item.solution && item.solution.trim()) || item.solutionImageDataUrl || item.answerKeyImageDataUrl);
      }
      return Boolean(item.correctAnswer && String(item.correctAnswer).trim());
    }

    function openImageLightbox(src, caption = '') {
      if (!src) return;
      const modal = document.getElementById('image-lightbox-modal');
      document.getElementById('lightbox-img').src = src;
      document.getElementById('lightbox-caption').textContent = caption || '';
      modal.classList.remove('hidden');
    }

    const JEE_CHAPTER_ALIAS_RULES = [
      // Physics
      { subject: 'Physics', chapter: 'Units & Measurements', aliases: ['units & measurements', 'units and measurements', 'u d', 'u&d', 'und', 'u n d', 'unit dimension', 'units dimensions', 'measurements', 'vernier', 'screw gauge', 'significant figures', 'error analysis', 'error', 'errors'] },
      { subject: 'Physics', chapter: 'Vector Algebra', aliases: ['vector algebra', 'vectors', 'scalar product', 'cross product'] },
      { subject: 'Physics', chapter: 'Motion in a Straight Line', aliases: ['motion in a straight line', 'straight line', 'rectilinear', 'kinematics 1d', '1d motion', 'motion in 1d', 'kn'] },
      { subject: 'Physics', chapter: 'Motion in a Plane', aliases: ['motion in a plane', 'projectile', 'relative motion', 'kinematics 2d', '2d motion', 'river boat'] },
      { subject: 'Physics', chapter: 'Circular Motion', aliases: ['circular motion', 'circular', 'centripetal', 'centrifugal', 'banking of road'] },
      { subject: 'Physics', chapter: 'Laws of Motion', aliases: ['laws of motion', 'newtons laws', 'newton laws', 'nlm', 'friction', 'free body', 'fbd', 'constraint motion'] },
      { subject: 'Physics', chapter: 'Work Power & Energy', aliases: ['work power & energy', 'work power and energy', 'work energy power', 'wpe', 'work power', 'work energy', 'potential energy', 'conservation of energy'] },
      { subject: 'Physics', chapter: 'Center of Mass and Collision', aliases: ['center of mass and collision', 'centre of mass', 'center of mass', 'com', 'collision', 'collisions', 'momentum conservation', 'momentum', 'impulse'] },
      { subject: 'Physics', chapter: 'Rotational Motion', aliases: ['rotational motion', 'rotation', 'rotational', 'rbd', 'rigid body', 'moment of inertia', 'moi', 'torque', 'rolling motion', 'angular momentum'] },
      { subject: 'Physics', chapter: 'Mechanical Properties of Solids', aliases: ['mechanical properties of solids', 'elasticity', 'youngs modulus', 'stress strain', 'bulk modulus', 'solids'] },
      { subject: 'Physics', chapter: 'Mechanical Properties of Fluids', aliases: ['mechanical properties of fluids', 'fluid mechanics', 'fluids', 'fluid', 'fluid statics', 'fluid dynamics', 'viscosity', 'surface tension', 'bernoulli', 'archimedes'] },
      { subject: 'Physics', chapter: 'Thermal Properties of Matter', aliases: ['thermal properties of matter', 'thermal properties', 'calorimetry', 'heat transfer', 'thermal expansion', 'conduction', 'newton cooling'] },
      { subject: 'Physics', chapter: 'Thermodynamics', aliases: ['thermodynamics', 'first law of thermodynamics', 'carnot', 'heat engine', 'isothermal', 'adiabatic'] },
      { subject: 'Physics', chapter: 'Kinetic Theory of Gases', aliases: ['kinetic theory of gases', 'kinetic theory', 'ktg', 'degrees of freedom', 'rms speed'] },
      { subject: 'Physics', chapter: 'Simple Harmonic Motion', aliases: ['simple harmonic motion', 'shm', 'oscillation', 'oscillations', 'damped forced oscillation', 'damped oscillation', 'pendulum', 'spring mass'] },
      { subject: 'Physics', chapter: 'Waves', aliases: ['waves', 'wave motion', 'sound wave', 'sound waves', 'wave on string', 'waves on string', 'doppler', 'organ pipe', 'standing wave', 'string wave'] },
      { subject: 'Physics', chapter: 'Gravitation', aliases: ['gravitation', 'gravity', 'kepler', 'satellite', 'escape velocity', 'gravitational'] },
      { subject: 'Physics', chapter: 'Electrostatics', aliases: ['electrostatics', 'electrostats', 'electrostatic', 'coulomb', 'gauss law', 'electric field', 'electric potential', 'dipole'] },
      { subject: 'Physics', chapter: 'Current Electricity', aliases: ['current electricity', 'current', 'kirchhoff', 'wheatstone', 'potentiometer', 'meter bridge', 'ohm law', 'resistivity'] },
      { subject: 'Physics', chapter: 'Capacitor', aliases: ['capacitor', 'capacitors', 'capacitance', 'dielectric', 'rc circuit'] },
      { subject: 'Physics', chapter: 'Magnetic Effect of Current', aliases: ['magnetic effect of current', 'magnetic effect', 'magnetism', 'mec', 'biot savart', 'ampere law', 'moving charges', 'lorentz force', 'solenoid'] },
      { subject: 'Physics', chapter: 'Magnetic Properties of Matter', aliases: ['magnetic properties of matter', 'magnetic properties', 'earth magnetism', 'ferromagnetic', 'paramagnetic', 'diamagnetic'] },
      { subject: 'Physics', chapter: 'Electromagnetic Induction', aliases: ['electromagnetic induction', 'emi', 'faraday law', 'lenz law', 'self inductance', 'mutual inductance'] },
      { subject: 'Physics', chapter: 'Alternating Current', aliases: ['alternating current', 'ac circuit', 'ac', 'lcr', 'impedance', 'transformer', 'power factor'] },
      { subject: 'Physics', chapter: 'Electromagnetic Waves', aliases: ['electromagnetic waves', 'em wave', 'em waves', 'emw', 'displacement current'] },
      { subject: 'Physics', chapter: 'Wave Optics', aliases: ['wave optics', 'ydse', 'interference', 'diffraction', 'polarisation', 'polarization', 'huygens'] },
      { subject: 'Physics', chapter: 'Geometrical Optics', aliases: ['geometrical optics', 'ray optics', 'refraction', 'reflection', 'lens', 'mirror', 'prism', 'optical instrument'] },
      { subject: 'Physics', chapter: 'Atoms and Nuclei', aliases: ['atoms and nuclei', 'modern physics', 'mp 1', 'mp 2', 'mp1', 'mp2', 'atomic physics', 'nuclear physics', 'radioactivity', 'bohr atom', 'nuclei', 'atoms'] },
      { subject: 'Physics', chapter: 'Dual Nature of Radiation', aliases: ['dual nature of radiation', 'dual nature', 'photoelectric', 'de broglie', 'matter waves', 'einstein photoelectric'] },
      { subject: 'Physics', chapter: 'Semiconductor', aliases: ['semiconductor', 'semiconductors', 'pn junction', 'diode', 'zener', 'transistor', 'logic gate'] },
      { subject: 'Physics', chapter: 'Communication Systems', aliases: ['communication systems', 'communication system', 'principle of communication', 'principles of communication', 'modulation', 'amplitude modulation'] },
      // Chemistry (Physical, Inorganic, Organic + Allen-Only Standalone Chapters)
      { subject: 'Chemistry', chapter: 'Some Basic Concepts of Chemistry', aliases: ['some basic concepts of chemistry', 'basic concepts of chemistry', 'mole concept', 'concn terms', 'concentration terms', 'stoichiometry', 'molarity', 'molality', 'limiting reagent'] },
      { subject: 'Chemistry', chapter: 'Structure of Atom', aliases: ['structure of atom', 'atomic structure', 'atomic', 'quantum numbers', 'quantum number', 'quantum no', 'de broglie wavelength', 'heisenberg'] },
      { subject: 'Chemistry', chapter: 'Redox Reactions', aliases: ['redox reactions', 'redox', 'oxidation number', 'equivalent weight', 'n factor', 'iodometric'] },
      { subject: 'Chemistry', chapter: 'Gaseous State', aliases: ['gaseous state', 'real gas', 'ideal gas', 'ideal', 'real', 'van der waals', 'compressibility factor'] },
      { subject: 'Chemistry', chapter: 'Chemical Equilibrium', aliases: ['chemical equilibrium', 'chem eqb', 'chemical eqb', 'le chatelier', 'kp kc', 'equilibrium constant'] },
      { subject: 'Chemistry', chapter: 'Ionic Equilibrium', aliases: ['ionic equilibrium', 'ionic eqb', 'buffer solution', 'solubility product', 'ksp', 'acid base titration', 'hydrolysis'] },
      { subject: 'Chemistry', chapter: 'Solutions', aliases: ['solutions', 'liquid solution', 'liquid solutions', 'liq soln', 'colligative properties', 'raoult', 'osmotic pressure', 'elevation in boiling'] },
      { subject: 'Chemistry', chapter: 'Thermodynamics', aliases: ['chemical thermodynamics', 'thermodynamics', 'thermodynamics 01', 'thermodynamics 02', 'td 1', 'td 2', 'td1', 'td2', 'thermo chem', 'thermochemistry', 'enthalpy', 'entropy', 'gibbs', 'hess law'] },
      { subject: 'Chemistry', chapter: 'Electrochemistry', aliases: ['electrochemistry', 'electrochem', 'nernst', 'conductance', 'kohlrausch', 'electrolysis', 'galvanic'] },
      { subject: 'Chemistry', chapter: 'Chemical Kinetics and Nuclear Chemistry', aliases: ['chemical kinetics and nuclear chemistry', 'chemical kinetics', 'chem kinetics', 'kinetics', 'arrhenius', 'rate law', 'order of reaction', 'half life'] },
      { subject: 'Chemistry', chapter: 'Solid State', aliases: ['solid state', 'crystal lattice', 'unit cell', 'bragg', 'packing efficiency', 'schottky'] },
      { subject: 'Chemistry', chapter: 'Surface Chemistry', aliases: ['surface chemistry', 'surface', 'adsorption', 'freundlich', 'colloids', 'tyndall', 'emulsion'] },
      { subject: 'Chemistry', chapter: 'Periodic Table & Periodicity', aliases: ['periodic table & periodicity', 'periodic table', 'periodicity', 'periodic', 'ionization enthalpy', 'electronegativity', 'electron gain'] },
      { subject: 'Chemistry', chapter: 'Chemical Bonding & Molecular Structure', aliases: ['chemical bonding & molecular structure', 'chemical bonding', 'cb1', 'cb2', 'cb 1', 'cb 2', 'vsepr', 'hybridisation', 'hybridization', 'molecular orbital', 'mot', 'hydrogen bonding'] },
      { subject: 'Chemistry', chapter: 'Isolation of Elements', aliases: ['isolation of elements', 'metallurgy', 'froth flotation', 'elligham', 'extraction of'] },
      { subject: 'Chemistry', chapter: 'Hydrogen', aliases: ['hydrogen', 'heavy water', 'hydrides', 'h2o2'] },
      { subject: 'Chemistry', chapter: 's-Block Elements', aliases: ['s-block elements', 's block', 's-block', 'alkali metals', 'alkaline earth'] },
      { subject: 'Chemistry', chapter: 'p-Block Elements', aliases: ['p-block elements', 'p block', 'p-block', 'boron family', 'carbon family', 'nitrogen family', 'halogens', 'noble gases'] },
      { subject: 'Chemistry', chapter: 'd and f Block Elements', aliases: ['d and f block elements', 'd and f block', 'd & f block', 'd f block', 'd block', 'd-block', 'f block', 'f-block', 'transition elements', 'lanthanoids', 'actinoids', 'kmno4', 'k2cr2o7'] },
      { subject: 'Chemistry', chapter: 'Coordination Compounds', aliases: ['coordination compounds', 'coordination', 'crystal field', 'cft', 'werner', 'chelate', 'ligands'] },
      { subject: 'Chemistry', chapter: 'Salt Analysis', aliases: ['salt analysis', 'qualitative analysis', 'salt', 'cation', 'anion', 'group reagent'] },
      { subject: 'Chemistry', chapter: 'Environmental Chemistry', aliases: ['environmental chemistry', 'environmental', 'photochemical smog', 'acid rain', 'bod', 'cod'] },
      { subject: 'Chemistry', chapter: 'Heating Effect', aliases: ['heating effect', 'heating effects', 'thermal decomposition'] },
      { subject: 'Chemistry', chapter: 'Basics of Organic Chemistry', aliases: ['basics of organic chemistry', 'general organic chemistry', 'goc', 'electronic displacement effect', 'electronic displacement', 'nomenclature', 'common names', 'iupac', 'isomerism', 'structural stereo', 'inductive effect', 'hyperconjugation', 'resonance', 'carbocation'] },
      { subject: 'Chemistry', chapter: 'Acid Base (Organic)', aliases: ['acid base', 'organic acid base', 'acidic strength', 'basic strength'] },
      { subject: 'Chemistry', chapter: 'Hydrocarbons', aliases: ['hydrocarbons', 'hydrocarbon', 'alkane', 'alkene', 'alkyne', 'ozonolysis'] },
      { subject: 'Chemistry', chapter: 'Aromatic Compounds', aliases: ['aromatic compounds', 'aromatic', 'benzene', 'aromaticity', 'electrophilic aromatic'] },
      { subject: 'Chemistry', chapter: 'Haloalkanes and Haloarenes', aliases: ['haloalkanes and haloarenes', 'haloalkanes', 'haloarenes', 'halogen derivative', 'halogen derivatives', 'alkyl halide', 'aryl halide', 'sn1', 'sn2'] },
      { subject: 'Chemistry', chapter: 'Alcohols, Phenols and Ethers', aliases: ['alcohols, phenols and ethers', 'alcohols phenols ethers', 'alcohol ether', 'alcohol', 'phenol', 'ether', 'lucas test'] },
      { subject: 'Chemistry', chapter: 'Aldehydes, Ketones and Carboxylic Acids', aliases: ['aldehydes, ketones and carboxylic acids', 'aldehydes ketones', 'carbonyl', 'aldol', 'cannizzaro', 'carboxylic acid', 'carboxylic acids'] },
      { subject: 'Chemistry', chapter: 'Compounds Containing Nitrogen', aliases: ['compounds containing nitrogen', 'amines', 'aniline', 'diazonium', 'gabriel phthalimide', 'hoffmann bromamide'] },
      { subject: 'Chemistry', chapter: 'Oxidation', aliases: ['oxidation', 'oxidising agent', 'oxidizing agent'] },
      { subject: 'Chemistry', chapter: 'Reduction', aliases: ['reduction', 'reducing agent'] },
      { subject: 'Chemistry', chapter: 'Named Reactions', aliases: ['named reactions', 'name reactions', 'name reaction', 'name rxn'] },
      { subject: 'Chemistry', chapter: 'Polymers', aliases: ['polymers', 'polymer', 'nylon', 'bakelite', 'teflon', 'vulcanization'] },
      { subject: 'Chemistry', chapter: 'Biomolecules', aliases: ['biomolecules', 'carbohydrates', 'glucose', 'fructose', 'amino acids', 'proteins', 'vitamins', 'nucleic acids'] },
      { subject: 'Chemistry', chapter: 'Chemistry in Everyday Life', aliases: ['chemistry in everyday life', 'chem in everyday life', 'everyday life', 'analgesics', 'antibiotics', 'antacids', 'detergents'] },
      { subject: 'Chemistry', chapter: 'Practical Organic Chemistry', aliases: ['practical organic chemistry', 'poc', 'purification', 'lassaigne', 'kjeldahl', 'dumas', 'carius', 'chromatography'] },
      // Mathematics (+ Allen-Only Standalone Chapters)
      { subject: 'Mathematics', chapter: 'Fundamentals of Algebra', aliases: ['fundamentals of algebra', 'fund of algebra', 'fundamental of algebra'] },
      { subject: 'Mathematics', chapter: 'Fundamentals of Geometry', aliases: ['fundamentals of geometry', 'fundamental of geometry', 'fund of geometry'] },
      { subject: 'Mathematics', chapter: 'Sets and Relations', aliases: ['sets and relations', 'set theory', 'relations', 'relation', 'sets', 'set', 'equivalence relation', 'venn diagram'] },
      { subject: 'Mathematics', chapter: 'Logarithm', aliases: ['logarithm', 'logarithms', 'log equation', 'log'] },
      { subject: 'Mathematics', chapter: 'Quadratic Equation and Inequalities', aliases: ['quadratic equation and inequalities', 'quadratic equation', 'quadratic equations', 'quadratic', 'qe', 'inequalities', 'inequality', 'wavy curve'] },
      { subject: 'Mathematics', chapter: 'Sequences and Series', aliases: ['sequences and series', 'sequence and series', 'sns', 's&s', 'progression', 'ap gp', 'am gm'] },
      { subject: 'Mathematics', chapter: 'Mathematical Induction', aliases: ['mathematical induction', 'induction', 'pmi'] },
      { subject: 'Mathematics', chapter: 'Binomial Theorem', aliases: ['binomial theorem', 'binomial', 'bt', 'multinomial'] },
      { subject: 'Mathematics', chapter: 'Matrices and Determinants', aliases: ['matrices and determinants', 'matrices', 'determinants', 'determinant', 'cramer', 'cayley hamilton'] },
      { subject: 'Mathematics', chapter: 'Permutations and Combinations', aliases: ['permutations and combinations', 'permutation and combination', 'p&c', 'pnc', 'derangement'] },
      { subject: 'Mathematics', chapter: 'Probability', aliases: ['probability', 'bayes theorem', 'conditional probability', 'bernoulli trials'] },
      { subject: 'Mathematics', chapter: 'Vector Algebra', aliases: ['vector algebra', 'vectors', 'vector', 'scalar triple product', 'vector triple product'] },
      { subject: 'Mathematics', chapter: '3D Geometry', aliases: ['3d geometry', 'three dimensional geometry', '3d', 'direction cosines', 'skew lines', 'plane and line'] },
      { subject: 'Mathematics', chapter: 'Complex Numbers', aliases: ['complex numbers', 'complex number', 'complex', 'argand', 'de moivre', 'cube roots of unity'] },
      { subject: 'Mathematics', chapter: 'Statistics', aliases: ['statistics', 'stats', 'variance', 'standard deviation', 'mean deviation'] },
      { subject: 'Mathematics', chapter: 'Mathematical Reasoning', aliases: ['mathematical reasoning', 'reasoning', 'tautology', 'contrapositive'] },
      { subject: 'Mathematics', chapter: 'Trigonometric Ratio and Identities', aliases: ['trigonometric ratio and identities', 'trigonometric ratios', 'trigonometry', 'compound angles', 'compound angle'] },
      { subject: 'Mathematics', chapter: 'Trigonometric Equations', aliases: ['trigonometric equations', 'trigonometric equation', 'trig equation', 'te'] },
      { subject: 'Mathematics', chapter: 'Inverse Trigonometric Functions', aliases: ['inverse trigonometric functions', 'inverse trigonometric function', 'inverse trigonometry', 'itf', 'arcsin'] },
      { subject: 'Mathematics', chapter: 'Properties of Triangle', aliases: ['properties of triangle', 'solution of triangle', 'sot', 'pot', 'sine rule', 'cosine rule'] },
      { subject: 'Mathematics', chapter: 'Height and Distance', aliases: ['height and distance', 'heights and distances', 'height distance', 'angle of elevation'] },
      { subject: 'Mathematics', chapter: 'Straight Lines and Pair of Straight Lines', aliases: ['straight lines and pair of straight lines', 'straight lines', 'straight line', 'st line', 'st lines', 'pair of straight lines', 'orthocentre', 'circumcentre'] },
      { subject: 'Mathematics', chapter: 'Circle', aliases: ['circle', 'circles', 'radical axis', 'orthogonal circles'] },
      { subject: 'Mathematics', chapter: 'Conic Sections', aliases: ['conic sections', 'conic section', 'conic'] },
      { subject: 'Mathematics', chapter: 'Parabola', aliases: ['parabola', 'latus rectum', 'focal chord'] },
      { subject: 'Mathematics', chapter: 'Ellipse', aliases: ['ellipse', 'eccentricity', 'auxiliary circle'] },
      { subject: 'Mathematics', chapter: 'Hyperbola', aliases: ['hyperbola', 'rectangular hyperbola', 'asymptotes'] },
      { subject: 'Mathematics', chapter: 'Functions', aliases: ['functions', 'function', 'domain and range', 'periodic function', 'inverse function'] },
      { subject: 'Mathematics', chapter: 'Limits, Continuity and Differentiability', aliases: ['limits, continuity and differentiability', 'limits continuity differentiability', 'lcd', 'limits', 'continuity', 'differentiability', 'l hospital'] },
      { subject: 'Mathematics', chapter: 'Differentiation', aliases: ['differentiation', 'method of differentiation', 'mod', 'implicit differentiation'] },
      { subject: 'Mathematics', chapter: 'Application of Derivatives', aliases: ['application of derivatives', 'aod', 'maxima and minima', 'tangent and normal', 'rolle', 'lagrange'] },
      { subject: 'Mathematics', chapter: 'Indefinite Integrals', aliases: ['indefinite integrals', 'indefinite integration', 'indefinite integral', 'integration'] },
      { subject: 'Mathematics', chapter: 'Definite Integration', aliases: ['definite integration', 'definite integral', 'definite integrals', 'leibniz', 'walli'] },
      { subject: 'Mathematics', chapter: 'Area Under The Curves', aliases: ['area under the curves', 'area under the curve', 'area under curve', 'area under curves', 'auc'] },
      { subject: 'Mathematics', chapter: 'Differential Equations', aliases: ['differential equations', 'differential equation', 'de', 'integrating factor', 'linear differential'] }
    ];

    function normalizeChapterMatchText(raw = '') {
      return String(raw || '')
        .replace(/\.pdf$/i, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\bcleaned\b/gi, ' ')
        .replace(/[^a-zA-Z0-9&\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
        .replace(/thermodynbamics/g, 'thermodynamics');
    }

    function matchCanonicalJeeChapter(rawText = '', subjectHint = '') {
      const cleaned = normalizeChapterMatchText(rawText);
      if (!cleaned) return null;
      const padded = ` ${cleaned} `;
      let best = null;

      for (const rule of JEE_CHAPTER_ALIAS_RULES) {
        if (subjectHint && rule.subject !== subjectHint) continue;
        let score = 0;
        const chapNorm = normalizeChapterMatchText(rule.chapter);
        if (chapNorm && padded.includes(` ${chapNorm} `)) {
          score += 30 + chapNorm.length * 0.25;
        }
        for (const alias of rule.aliases) {
          const a = normalizeChapterMatchText(alias);
          if (!a) continue;
          if (padded.includes(` ${a} `)) {
            const wordCount = a.split(' ').length;
            score += (wordCount >= 2 ? 18 : 10) + Math.min(8, a.length * 0.3);
          }
        }
        if (score > 0) {
          if (!best || score > best.score) {
            best = { subject: rule.subject, chapter: rule.chapter, score };
          }
        }
      }

      // v3.1.3: Do NOT silently cross into a different subject when subjectHint is already known
      // (prevents e.g. Physics PDFs with "MOT"/"Resonance"/"Half Life" from being hijacked into Chemistry!).
      return best;
    }

    function detectPdfMetadata(pdfName = '', sampleText = '') {
      const hay = `${pdfName} ${sampleText}`.toLowerCase();
      let subject = '';
      // v3.3.44: Prioritize explicit subject banners (e.g. "JEE-Chemistry" on Thermodynamics-01/02) before cross-subject chapter keywords
      if (/\b(?:jee[-\s]*chem(?:istry)?|chemistry|physical\s*chemistry|organic\s*chemistry|inorganic\s*chemistry|thermochemistry|thermo\s*chem|td\s*[12]|cb\s*[12]|d[-\s]*block|f[-\s]*block|p[-\s]*block|s[-\s]*block|chemical\s*bonding|coordination)\b/i.test(hay)) {
        subject = 'Chemistry';
      } else if (/\b(?:jee[-\s]*math(?:ematics|s)?|mathematics|maths)\b/i.test(hay)) {
        subject = 'Mathematics';
      } else if (/\b(?:jee[-\s]*physics|physics)\b/i.test(hay)) {
        subject = 'Physics';
      } else if (/\b(?:phy|nlm|newton|kinematics|electrostatics|capacitance|magnetism|optics|mechanics|gravitation|rotation|waves|shm|current\s*electricity|thermodynamics|modern\s*physics)\b/i.test(hay)) {
        subject = 'Physics';
      } else if (/\b(?:chem|organic|inorganic|goc|hydrocarbon|mole\s*concept|equilibrium|electrochemistry|kinetics|aldehydes|amines)\b/i.test(hay)) {
        subject = 'Chemistry';
      } else if (/\b(?:calculus|algebra|trigonometry|matrices|determinants|probability|conic|parabola|ellipse|hyperbola|integration|differentiation|vectors|3d\s*geometry)\b/i.test(hay)) {
        subject = 'Mathematics';
      }

      let moduleType = '';
      if (/\bsqb\b|student\s*question\s*bank/i.test(hay)) moduleType = 'SQB';
      else if (/\b(?:grp|gr)\b|guided\s*revision/i.test(hay)) moduleType = 'GRP';
      else if (/\brace\b/i.test(hay)) moduleType = 'RACE';
      else if (/\bpyq\b|previous\s*year/i.test(hay)) moduleType = 'PYQs';
      else if (/\b(?:module|exercise\s*[#\(]|allen|resonance|fiitjee)\b/i.test(hay)) moduleType = 'Module';
      else if (/\b(?:mock\s*test|part\s*test|full\s*test|major\s*test|minor\s*test|unit\s*test|mathongo|score)\b/i.test(hay)) moduleType = 'Tests';

      // Strip Windows/publishing footer paths (e.g. "node06\...\4-Determinant-St.Line-Circle\...\.p65") so sibling folder names never hijack chapter detection!
      const cleanSampleText = String(sampleText || '')
        .replace(/[A-Za-z0-9_]+\\[^\s]{6,}/g, ' ')
        .replace(/\S+\.p65\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const cleanPdfStem = String(pdfName || '')
        .replace(/\.pdf$/i, '')
        .replace(/\bcleaned\b/gi, ' ')
        .replace(/^\d{1,3}\s*(?:gr|grp|sqb|race)\b\s*/i, '')
        .replace(/[_]+/g, ' ')
        .replace(/\s*,\s*/g, ', ')
        .replace(/\s+/g, ' ')
        .trim();

      // Detect combined multi-chapter filenames (e.g. "DE AUC", "Function ITF", "Relation, stats, reasoning", "Set, inequality")
      // so we preserve them as their own clean chapter instead of mislabeling under only one of the sub-chapters!
      const isSingleChapterWithComma = /\b(?:com\s*,\s*momentum|nomenclature\s*,\s*common\s+names)\b/i.test(cleanPdfStem);
      const isCombinedMultiChapterName = !isSingleChapterWithComma && (/,|\b(?:de\s+auc|function\s+itf|emi\s+ac|ktg\s+thermo|acid\s+amines|polymer\s*,?\s*poc|em\s+wave\s*,?\s*wave\s+optics|und\s*,?\s*vector|elasticity\s+te\s+calorimetry)\b/i.test(cleanPdfStem));

      let chapter = '';
      const topicMatch = cleanSampleText.match(/Topic\s*:\s*([^\n]{3,60})/i);
      const topicMatchRes = (!isCombinedMultiChapterName && topicMatch) ? matchCanonicalJeeChapter(topicMatch[1], subject) : null;
      const fileMatchRes = (!isCombinedMultiChapterName && pdfName) ? matchCanonicalJeeChapter(pdfName, subject) : null;
      const headerMatchRes = (!isCombinedMultiChapterName && !topicMatchRes && !fileMatchRes && cleanSampleText)
        ? matchCanonicalJeeChapter(cleanSampleText.slice(0, 400), subject)
        : null;
      const chosenMatch = fileMatchRes || topicMatchRes || headerMatchRes;

      if (chosenMatch) {
        chapter = chosenMatch.chapter;
        if (!subject) subject = chosenMatch.subject;
      } else if (topicMatch && !isCombinedMultiChapterName) {
        chapter = topicMatch[1].replace(/\s+/g, ' ').trim();
      } else if (cleanPdfStem) {
        // Title-case clean custom chapter name (auto-created under detected subject when saved)
        chapter = cleanPdfStem
          .split(' ')
          .map((w) => (/^(?:de|auc|itf|te|qe|bt|sns|gr|grp|shm|com|emi|ac|emw|3d|2d|lcd|aod|sot|pot)$/i.test(w) ? w.toUpperCase() : (w.length > 2 ? w[0].toUpperCase() + w.slice(1) : w)))
          .join(' ');
        if (!subject) {
          const fallbackMatch = matchCanonicalJeeChapter(cleanPdfStem, '');
          if (fallbackMatch) subject = fallbackMatch.subject;
        }
      }
      const canonicalChapter = chosenMatch ? chosenMatch.chapter : '';
      return { subject, moduleType, chapter, canonicalChapter };
    }

    function detectSubjectsInPdfSample(pdfName = '', sampleText = '', stagedItems = []) {
      const found = new Set();
      if (Array.isArray(stagedItems) && stagedItems.length > 0) {
        for (const it of stagedItems) {
          const ps = String(it?.partSubject || '').trim();
          const sj = String(it?.subject || '').trim();
          if (ps === 'Physics' || ps === 'Chemistry' || ps === 'Mathematics') found.add(ps);
          else if (sj === 'Physics' || sj === 'Chemistry' || sj === 'Mathematics') found.add(sj);
        }
      }
      const hay = `${pdfName} ${sampleText}`;
      if (/\b(?:PHYSICS|PART\s*[-–—:\s]*(?:[IVX]+|\d+)\s*[:\-–—]?\s*PHYSICS)\b/i.test(hay)) found.add('Physics');
      if (/\b(?:CHEMISTRY|PART\s*[-–—:\s]*(?:[IVX]+|\d+)\s*[:\-–—]?\s*CHEMISTRY)\b/i.test(hay)) found.add('Chemistry');
      if (/\b(?:MATHEMATICS|MATHS|PART\s*[-–—:\s]*(?:[IVX]+|\d+)\s*[:\-–—]?\s*MATH(?:S|EMATICS)?)\b/i.test(hay)) found.add('Mathematics');
      return Array.from(found);
    }

    function detectRecommendedTestCategory(pdfName = '', sampleText = '', stagedItems = []) {
      const meta = detectPdfMetadata(pdfName, sampleText);
      const subjectsFound = detectSubjectsInPdfSample(pdfName, sampleText, stagedItems);
      const hay = `${pdfName} ${sampleText}`;
      if (/\b(?:full\s*syllabus|full\s*test|fst|grand\s*test|mock\s*full|all\s*india\s*test)\b/i.test(hay)) {
        return { testCat: 'full', subject: 'All Subjects (PCM)', chapter: '', meta, subjectsFound };
      }
      if (subjectsFound.length >= 2 || /\b(?:part\s*test|minor\s*test|major\s*test|score\s*test|pcm)\b/i.test(hay)) {
        return {
          testCat: 'part',
          subject: subjectsFound.length > 1 ? subjectsFound.join(', ') : (meta.subject || 'All Subjects (PCM)'),
          chapter: '',
          meta,
          subjectsFound
        };
      }
      if (meta.canonicalChapter) {
        return {
          testCat: 'chapter',
          subject: meta.subject || 'Physics',
          chapter: meta.canonicalChapter,
          meta,
          subjectsFound
        };
      }
      return {
        testCat: 'subject',
        subject: meta.subject || 'Physics',
        chapter: '',
        meta,
        subjectsFound
      };
    }
