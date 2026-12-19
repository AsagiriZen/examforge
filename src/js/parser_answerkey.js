    // ==================== CANONICAL MULTI-TEST GROUP & INLINE ANSWER KEY HELPERS ====================
    async function ensureTesseractWorker() {
      if (state._sharedOcrWorker) return state._sharedOcrWorker;
      if (!window.Tesseract) {
        await new Promise((resolve, reject) => {
          const sc = document.createElement('script');
          sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
          sc.onload = resolve;
          sc.onerror = reject;
          document.head.appendChild(sc);
        });
      }
      if (!window.Tesseract) return null;
      state._sharedOcrWorker = await window.Tesseract.createWorker('eng');
      return state._sharedOcrWorker;
    }

    async function ocrHeaderStripForTestGroup(srcCanvas, pageH) {
      const worker = await ensureTesseractWorker();
      if (!worker || !srcCanvas || srcCanvas.width < 80 || srcCanvas.height < 200) return '';
      const stripH = Math.max(40, Math.floor(srcCanvas.height * 0.22));
      const tmp = document.createElement('canvas');
      tmp.width = srcCanvas.width;
      tmp.height = stripH;
      const tctx = tmp.getContext('2d');
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, tmp.width, tmp.height);
      tctx.drawImage(srcCanvas, 0, 0, srcCanvas.width, stripH, 0, 0, tmp.width, stripH);
      const imgData = tctx.getImageData(0, 0, tmp.width, tmp.height);
      const d = imgData.data;
      for (let k = 0; k < d.length; k += 4) {
        const gray = d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114;
        const bin = gray < 180 ? 0 : 255;
        d[k] = bin; d[k + 1] = bin; d[k + 2] = bin; d[k + 3] = 255;
      }
      tctx.putImageData(imgData, 0, 0);
      const res = await worker.recognize(tmp);
      const rawText = String(res?.data?.text || '');
      const hdrLines = rawText.split(/\r?\n/).map((t, idx) => ({ y: 20 + idx * 18, text: t.trim() })).filter((l) => l.text);
      const topGroup = detectPageTestGroup(hdrLines, pageH || srcCanvas.height);
      if (topGroup) return topGroup;
      // Fallback: OCR bottom 8% footer strip for scanned sheets
      const footH = Math.max(36, Math.floor(srcCanvas.height * 0.08));
      const footY = Math.max(0, srcCanvas.height - footH);
      const ftmp = document.createElement('canvas');
      ftmp.width = srcCanvas.width;
      ftmp.height = footH;
      const fctx = ftmp.getContext('2d');
      fctx.fillStyle = '#ffffff';
      fctx.fillRect(0, 0, ftmp.width, ftmp.height);
      fctx.drawImage(srcCanvas, 0, footY, srcCanvas.width, footH, 0, 0, ftmp.width, footH);
      const fData = fctx.getImageData(0, 0, ftmp.width, ftmp.height);
      const fd = fData.data;
      for (let k = 0; k < fd.length; k += 4) {
        const gray = fd[k] * 0.299 + fd[k + 1] * 0.587 + fd[k + 2] * 0.114;
        const bin = gray < 180 ? 0 : 255;
        fd[k] = bin; fd[k + 1] = bin; fd[k + 2] = bin; fd[k + 3] = 255;
      }
      fctx.putImageData(fData, 0, 0);
      const fRes = await worker.recognize(ftmp);
      const fText = String(fRes?.data?.text || '');
      const baseH = pageH || srcCanvas.height;
      const footLines = fText.split(/\r?\n/).map((t, idx) => ({ y: baseH * 0.90 + idx * 16, text: t.trim() })).filter((l) => l.text);
      return detectPageTestGroup(footLines, baseH);
    }

    function normalizeTestGroupLabel(prefix, numStr) {
      let cleanPrefix = String(prefix || '').replace(/\s+/g, ' ').trim().toUpperCase();
      if (cleanPrefix === 'GUIDED REVISION' || cleanPrefix === 'GR') cleanPrefix = 'GRP';
      const digits = String(numStr || '').replace(/[^\d]/g, '');
      if (!digits) return '';
      const padded = digits.length === 1 ? `0${digits}` : digits;
      return `${cleanPrefix} # ${padded}`;
    }

    function stripWatermarkNoiseText(raw) {
      return String(raw || '')
        .replace(/node\d+\\[^\s]*/gi, ' ')
        .replace(/\\Kota\\JEE[^\s]*/gi, ' ')
        .replace(/(?:JOIN\s*[-–—:]?\s*@[A-Za-z0-9_]+|For\s+More\s+Material\s+Join\s*:?\s*@[A-Za-z0-9_]+|t\.me\/[A-Za-z0-9_\/]+|@[A-Za-z0-9_]{4,})/gi, ' ')
        .replace(/\b(?:Rankers\s+Academy\s+JEE|IIT_JEE_NEET_BOOK|JEEAdvanced_2025|bohring_bot|ALL\s+RIGHTS\s+RESERVED)\b/gi, ' ')
        .replace(/\$\/\/\(1|®/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function normalizePdfKerningText(raw) {
      return String(raw || '')
        .replace(/\bM\s+athematics\b/gi, 'Mathematics')
        .replace(/\bP\s+hysics\b/gi, 'Physics')
        .replace(/\bC\s+hemistry\b/gi, 'Chemistry')
        .replace(/\bPERM\s+UTATIONS\b/gi, 'PERMUTATIONS')
        .replace(/\bCOM\s+BINATIONS\b/gi, 'COMBINATIONS')
        .replace(/\bNUM\s+ERICAL\b/gi, 'NUMERICAL')
        .replace(/\bST\s+RAIGHT\b/gi, 'STRAIGHT')
        .replace(/\s+/g, ' ')
        .trim();
    }

    // ==================== v3.3.44 EDUNITI + MULTI-CHAPTER AUTO-CATEGORIZATION ENGINE ====================
    window.detectEdunitiMeta = function detectEdunitiMeta(pdfName = '', sampleText = '') {
      const fn = String(pdfName || '');
      const txt = String(sampleText || '');
      const hay = `${fn} ${txt}`;
      const isHcv = /selected\s+hcv\s+questions|hcv[\s_-]*selected|selected[\s_-]*hcv/i.test(hay);
      const isEduniti = isHcv || /\beduniti\b|mohit\s+goenka|rank\s+booster\s+series\s*1\.0|top\s+100\s+graph\s+questions|30\s+repeated\s+questions\s*[–\-]\s*experiments|top\s+50\s+circuit\s+questions|challenge\s*\d+[_-\s]+(?:all\s+pyqs|top\s+\d+|theoretical|rank\s+booster|30\s+experiment)/i.test(hay);
      if (!isEduniti) return null;

      const isDarkSlides = /top\s*100\s*graph|graphical\s*questions|challenge\s*13/i.test(hay);
      let collection = '';
      if (isHcv) {
        collection = 'Selected HCV';
      } else if (/rank\s*booster/i.test(hay)) {
        collection = 'Rank Booster (260)';
      } else if (isDarkSlides) {
        collection = 'Top 100 Graphs';
      } else if (/circuit\s*questions|top\s*50\s*circuit/i.test(hay)) {
        collection = 'Top 50 Circuits';
      } else if (/experiment|instrument/i.test(hay)) {
        collection = '30 Experiments & Instruments';
      } else if (/theoretical/i.test(hay)) {
        collection = 'Theoretical (2020-23)';
      } else {
        const yrM = hay.match(/(?:jee\s*main\s*|pyqs?\s*(?:of\s*)?(?:jee\s*main\s*)?)(20(?:19|2[0-6]))/i) || fn.match(/\b(20(?:19|2[0-6]))\b/);
        if (yrM) collection = yrM[1];
        else collection = fn.replace(/\.pdf$/i, '').replace(/^challenge\s*\d+[_\s-]*/i, '').trim() || 'Eduniti Challenge';
      }

      let chapter = '';
      if (isHcv) {
        const hdrM = txt.match(/([A-Z][A-Z0-9\s&\/,-]{2,48}?)\s*[–\-—]\s*SELECTED\s+HCV\s+QUESTIONS/i);
        const rawChap = hdrM ? hdrM[1].trim() : fn.replace(/\.pdf$/i, '').replace(/selected\s*hcv\s*questions|hcv\s*selected\s*questions|selected\s*hcv|hcv/gi, '').replace(/[_-]+/g, ' ').trim();
        const canon = rawChap ? matchCanonicalJeeChapter(rawChap, 'Physics') : null;
        chapter = canon ? canon.chapter : rawChap;
      } else if (/experiment|instrument/i.test(hay)) {
        const canon = matchCanonicalJeeChapter('Experimental Physics', 'Physics');
        chapter = canon ? canon.chapter : 'Experimental Physics';
      } else if (/circuit\s*questions|top\s*50\s*circuit/i.test(hay)) {
        chapter = 'Circuits (Mixed)';
      } else if (isDarkSlides) {
        chapter = 'Graphical Physics (Mixed)';
      }

      return {
        isEduniti: true,
        isHcv,
        isDarkSlides,
        subject: 'Physics',
        bookName: isHcv ? 'Eduniti HCV Challenge' : 'Eduniti Physics PYQs',
        bookIcon: isHcv ? '📘' : '⚡',
        bookTheme: isHcv ? 'teal' : 'indigo',
        bookSubtitle: isHcv ? 'Selected H.C. Verma Chapter Questions • Eduniti' : 'Dual-Axis PYQs, Rank Booster, Circuits, Graphs & Experiments',
        collection,
        chapter
      };
    };

    // v3.3.44 Exact PDF.js Embedded-Image Bounding Box Extractor (OPS.paintImageXObject + CTM stack)
    window.extractEmbeddedImageBoxes = async function extractEmbeddedImageBoxes(page, viewport) {
      if (!page || !viewport || !window.pdfjsLib?.OPS || !window.pdfjsLib?.Util) return [];
      try {
        const opList = await page.getOperatorList();
        const OPS = window.pdfjsLib.OPS;
        const Util = window.pdfjsLib.Util;
        const vpW = viewport.width || 1;
        const vpH = viewport.height || 1;
        let ctm = [1, 0, 0, 1, 0, 0];
        const stack = [];
        const rawBoxes = [];
        const fnArray = opList.fnArray || [];
        const argsArray = opList.argsArray || [];
        for (let i = 0; i < fnArray.length; i++) {
          const fn = fnArray[i];
          if (fn === OPS.save) {
            stack.push(ctm.slice());
          } else if (fn === OPS.restore) {
            ctm = stack.length > 0 ? stack.pop() : [1, 0, 0, 1, 0, 0];
          } else if (fn === OPS.transform) {
            const a = argsArray[i];
            if (Array.isArray(a) && a.length === 6) ctm = Util.transform(ctm, a);
          } else if (
            fn === OPS.paintImageXObject ||
            fn === OPS.paintInlineImageXObject ||
            fn === OPS.paintImageXObjectRepeat ||
            fn === OPS.paintJpegXObject
          ) {
            const m = Util.transform(viewport.transform, ctm);
            const xs = [m[4], m[0] + m[4], m[2] + m[4], m[0] + m[2] + m[4]];
            const ys = [m[5], m[1] + m[5], m[3] + m[5], m[1] + m[3] + m[5]];
            const l = Math.max(0, Math.min(...xs) / vpW);
            const r = Math.min(1, Math.max(...xs) / vpW);
            const t = Math.max(0, Math.min(...ys) / vpH);
            const b = Math.min(1, Math.max(...ys) / vpH);
            const w = r - l;
            const h = b - t;
            // v3.3.44: Keep smaller companion diagrams (e.g. w>=0.06 like Q2 octagon) while filtering corner logos, QR badges & full-page watermarks
            if (w < 0.06 || h < 0.022) continue;
            if (w > 0.94 && h > 0.85) continue;
            if (t < 0.085 && l < 0.20 && w < 0.22 && h < 0.09) continue;
            if (t > 0.85 && l > 0.74 && w < 0.20 && h < 0.12) continue;
            if (t > 0.90 && h < 0.08) continue;
            rawBoxes.push({ l, t, r, b, w, h });
          }
        }
        // Deduplicate near-identical overlapping boxes (e.g. image + soft-mask painted at same coords)
        const deduped = [];
        for (const bx of rawBoxes) {
          let merged = false;
          for (let j = 0; j < deduped.length; j++) {
            const ex = deduped[j];
            const ox = Math.max(0, Math.min(bx.r, ex.r) - Math.max(bx.l, ex.l));
            const oy = Math.max(0, Math.min(bx.b, ex.b) - Math.max(bx.t, ex.t));
            const inter = ox * oy;
            const union = (bx.w * bx.h) + (ex.w * ex.h) - inter;
            if (union > 0 && (inter / union) > 0.82) {
              if ((bx.w * bx.h) > (ex.w * ex.h)) deduped[j] = bx;
              merged = true;
              break;
            }
          }
          if (!merged) deduped.push(bx);
        }
        return deduped;
      } catch {
        return [];
      }
    };

    window.parseEdunitiIndexFromDoc = async function parseEdunitiIndexFromDoc(pdfDoc) {
      if (!pdfDoc) return null;
      const maxProbe = Math.min(4, pdfDoc.numPages || 0);
      for (let p = 1; p <= maxProbe; p++) {
        try {
          const pg = await pdfDoc.getPage(p);
          const vp = pg.getViewport({ scale: 1.0 });
          const tc = await pg.getTextContent();
          const items = tc.items.filter((i) => i.str && i.str.trim()).map((i) => {
            const tx = window.pdfjsLib.Util.transform(vp.transform, i.transform);
            return { str: i.str.trim(), x: tx[4], y: tx[5] };
          });
          items.sort((a, b) => a.y - b.y || a.x - b.x);
          const rows = [];
          for (const it of items) {
            const last = rows[rows.length - 1];
            if (last && Math.abs(last.y - it.y) <= 7) last.parts.push(it.str);
            else rows.push({ y: it.y, parts: [it.str] });
          }
          const lines = rows.map((r) => r.parts.join(' ').replace(/\s+/g, ' ').trim());
          const full = lines.join(' ');
          if (!/\bINDEX\b/i.test(full) || !/\bChapter\b/i.test(full)) continue;
          const entries = [];
          for (const ln of lines) {
            // Matches e.g. "1. Kinematics 15 4 CLICK" or "2. Laws of Motion 12 6" or "1. Units & Dimensions 10 4-6"
            const m = ln.match(/^\d{1,2}\.?\s+([A-Za-z][A-Za-z0-9\s&,\-\/\(\)]{2,55}?)\s+(\d{1,3})\s+(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?(?:\s+CLICK)?$/i);
            if (!m) continue;
            const rawChap = m[1].trim();
            const qCount = parseInt(m[2], 10) || 0;
            const startPage = parseInt(m[3], 10) || 0;
            if (startPage >= 2 && startPage <= pdfDoc.numPages) {
              const canon = matchCanonicalJeeChapter(rawChap, 'Physics');
              entries.push({ rawChap, chapter: canon ? canon.chapter : rawChap, qCount, startPage });
            }
          }
          if (entries.length >= 3) {
            entries.sort((a, b) => a.startPage - b.startPage);
            const pageMap = new Map();
            for (let i = 0; i < entries.length; i++) {
              const cur = entries[i];
              const nextStart = i + 1 < entries.length ? entries[i + 1].startPage : (pdfDoc.numPages + 1);
              for (let pgNum = cur.startPage; pgNum < nextStart; pgNum++) {
                pageMap.set(pgNum, cur.chapter);
              }
            }
            return { indexPage: p, entries, pageMap };
          }
        } catch {}
      }
      return null;
    };

    window.ensureBookFolderInDB = async function ensureBookFolderInDB(bookName, icon = '📘', theme = 'indigo', subtitle = '') {
      const cleanName = String(bookName || '').trim();
      if (!cleanName) return null;
      let existing = (state.folders || []).find((f) => !f.parentId && f.isBook && String(f.name || '').trim().toLowerCase() === cleanName.toLowerCase());
      if (existing) return existing;
      const folderObj = {
        id: 'fld_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        name: cleanName,
        parentId: '',
        isBook: true,
        icon: icon || '📘',
        theme: theme || 'indigo',
        subtitle: subtitle || '',
        order: (state.folders || []).length,
        createdAt: Date.now()
      };
      await saveFolderToDB(folderObj);
      return folderObj;
    };

    // ==================== v3.3.44 CHEMISTRY CONSOLIDATES ENGINE (DUAL-AXIS BLOCK + INDEPENDENT CHAPTER AUTO-SEGREGATOR) ====================
    window.CHEM_CONSOLIDATE_BLOCKS = {
      'Block-1': ['General Chemistry', 'Atomic Structure', 'Stoichiometry', 'Periodic Table'],
      'Block-2': ['Chemical Bonding'],
      'Block-3': ['Gaseous State', 'Thermodynamics', 'Thermochemistry'],
      'Block-4': ['Chemical Equilibrium', 'Ionic Equilibrium'],
      'Block-5': ['General Organic Chemistry', 'Isomerism', 'Aromatic Compound', 'Hydrocarbon'],
      'Block-6': ['Alkyl Halides & Aryl Halides', 'Alcohol, Ether & Phenol', 'Aldehyde & Ketone', 'Carboxylic Acid and Its Derivative', 'Amines'],
      'Block-7': ['Biomolecules', 'Polymers', 'POC', 'Solid State'],
      'Block-8': ['Liquid Solution', 'Electrochemistry'],
      'Block-9': ['Chemical Kinetics', 'Surface Chemistry'],
      'Block-11': ['Transition Elements', 'Co-ordination Compounds', 'Qualitative Analysis'],
      'Block-13': ['Chemistry in Everyday Life', 'Others']
    };

    window.normalizeConsolidateChapterName = function normalizeConsolidateChapterName(raw = '') {
      let s = String(raw || '').replace(/^[\(\[\s]+|[\)\]\s]+$/g, '').replace(/\s+/g, ' ').trim();
      if (!s) return '';
      const fixMap = [
        [/^stoich?i?m?o?metr\w*/i, 'Stoichiometry'],
        [/^general\s+chemistry$/i, 'General Chemistry'],
        [/^atomic\s+structure$/i, 'Atomic Structure'],
        [/^periodic\s+table$/i, 'Periodic Table'],
        [/^chemical\s+bonding$/i, 'Chemical Bonding'],
        [/^gaseous\s+state$/i, 'Gaseous State'],
        [/^thermodynamics$/i, 'Thermodynamics'],
        [/^thermochemistry$/i, 'Thermochemistry'],
        [/^chemical\s+equilibrium$/i, 'Chemical Equilibrium'],
        [/^ionic\s+equilibrium$/i, 'Ionic Equilibrium'],
        [/^general\s+organic\s+chemistry$|^goc$/i, 'General Organic Chemistry'],
        [/^isomerism$/i, 'Isomerism'],
        [/^aromatic\s+compounds?$/i, 'Aromatic Compound'],
        [/^hydrocarbons?$/i, 'Hydrocarbon'],
        [/^alkyl\s+halides?\s*&\s*aryl\s+halides?$/i, 'Alkyl Halides & Aryl Halides'],
        [/^alcohol\s*,?\s*ether\s*&\s*phenol$/i, 'Alcohol, Ether & Phenol'],
        [/^aldehydes?\s*&\s*keton(?:e|es)?$/i, 'Aldehyde & Ketone'],
        [/^carboxylic\s+acids?\s+and\s+its\s+derivatives?$/i, 'Carboxylic Acid and Its Derivative'],
        [/^amines?$/i, 'Amines'],
        [/^biomolecules?$/i, 'Biomolecules'],
        [/^polymers?$/i, 'Polymers'],
        [/^poc$|^practical\s+organic\s+chemistry$/i, 'POC'],
        [/^solid\s+state$/i, 'Solid State'],
        [/^liquid\s+solutions?$/i, 'Liquid Solution'],
        [/^electrochemistry$/i, 'Electrochemistry'],
        [/^chemical\s+kinetics$/i, 'Chemical Kinetics'],
        [/^surface\s+chemistry$/i, 'Surface Chemistry'],
        [/^transition\s+elements?$/i, 'Transition Elements'],
        [/^co[\-\s]*ordination\s+compounds?$/i, 'Co-ordination Compounds'],
        [/^qual[ia]tative\s+analysis$/i, 'Qualitative Analysis'],
        [/^chemistry\s+in\s+every\s*day\s+life$/i, 'Chemistry in Everyday Life'],
        [/^others?$/i, 'Others']
      ];
      for (const [re, canon] of fixMap) {
        if (re.test(s)) return canon;
      }
      return s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
    };

    window.parseConsolidateBlockHeader = function parseConsolidateBlockHeader(lines = []) {
      const arr = Array.isArray(lines) ? lines : String(lines || '').split(/\r?\n/);
      let blockLabel = '';
      let rawChapStr = '';
      for (let i = 0; i < Math.min(arr.length, 10); i++) {
        const t = String(arr[i] || '').trim();
        const bm = t.match(/\bBlock\s*[-–—]?\s*(\d{1,2})\b/i);
        if (bm) {
          blockLabel = `Block-${parseInt(bm[1], 10)}`;
          const after = t.slice(t.indexOf(bm[0]) + bm[0].length).trim();
          const candParts = [];
          if (after && /\(/.test(after)) candParts.push(after);
          for (let j = i + 1; j < Math.min(arr.length, i + 4); j++) {
            const nt = String(arr[j] || '').trim();
            if (!nt) continue;
            if (/^(?:SINGLE\s+CORRECT|ONE\s+OR\s+MORE|COMPARISON\s+TYPE|PARAGRAPH\s+TYPE|MATCH\s+THE\s+COLUMN|INTEGER\s+TYPE|NUMERICAL\s+TYPE|\d{1,3}\s*\.)/i.test(nt)) break;
            if (candParts.length === 0 && !/^\(/.test(nt)) break;
            candParts.push(nt);
            if (/\)\s*$/.test(nt)) break;
          }
          rawChapStr = candParts.join(' ');
          break;
        }
      }
      if (!blockLabel) return null;
      let chapters = [];
      if (rawChapStr) {
        const stripped = rawChapStr.replace(/^[^(]*\(/, '').replace(/\)\s*$/, '').trim();
        const protectedStr = stripped
          .replace(/Alcohol\s*,\s*Ether\s*&\s*Phenol/gi, 'ALCOHOL_ETHER_PHENOL_TOK')
          .replace(/Alkyl\s+Halides?\s*&\s*Aryl\s+Halides?/gi, 'ALKYL_ARYL_HALIDES_TOK')
          .replace(/Aldehydes?\s*&\s*Keton(?:e|es)?/gi, 'ALDEHYDE_KETONE_TOK');
        const parts = protectedStr.split(/\s*,\s*|\s*&\s*(?=[A-Z])/).map((p) => p
          .replace(/ALCOHOL_ETHER_PHENOL_TOK/g, 'Alcohol, Ether & Phenol')
          .replace(/ALKYL_ARYL_HALIDES_TOK/g, 'Alkyl Halides & Aryl Halides')
          .replace(/ALDEHYDE_KETONE_TOK/g, 'Aldehyde & Ketone')
          .trim()
        ).filter(Boolean);
        chapters = [...new Set(parts.map((p) => window.normalizeConsolidateChapterName(p)).filter(Boolean))];
      }
      if (chapters.length === 0 && window.CHEM_CONSOLIDATE_BLOCKS[blockLabel]) {
        chapters = [...window.CHEM_CONSOLIDATE_BLOCKS[blockLabel]];
      }
      return { blockLabel, chapters };
    };

    window.detectChemConsolidateMeta = function detectChemConsolidateMeta(pdfName = '', sampleText = '') {
      const fn = String(pdfName || '');
      const txt = String(sampleText || '');
      const isFnMatch = /consolidated[\s_-]*(?:physical|organic|inorganic)?[\s_-]*chemistry|chemistry[\s_-]*consolidat/i.test(fn);
      const isTxtMatch = /\bCHEMISTRY\b/i.test(txt) && /\bBlock\s*[-–—]?\s*\d{1,2}\b/i.test(txt)
        && /(?:SINGLE\s+CORRECT\s+TYPE\s+QUESTION|ONE\s+OR\s+MORE\s+THAN\s+ONE|INTEGER\s+TYPE\s*\(NUMERICAL|MATCH\s+THE\s+COLUMN\s*\(MATRIX|COMPARISON\s+TYPE\s*\(PARAGRAPH)/i.test(txt);
      if (!isFnMatch && !isTxtMatch) return null;
      const parsedHdr = window.parseConsolidateBlockHeader(txt);
      return {
        isChemConsolidate: true,
        subject: 'Chemistry',
        bookName: 'Chemistry Consolidates',
        bookIcon: '🧪',
        bookTheme: 'emerald',
        bookSubtitle: 'Dual-Axis Block-Wise & Independent Chapter Chemistry Consolidates',
        defaultBlock: parsedHdr ? parsedHdr.blockLabel : '',
        defaultChapters: parsedHdr ? parsedHdr.chapters : []
      };
    };

    window.CONSOLIDATE_CHAPTER_KEYWORDS = {
      'Stoichiometry': [
        [/\b(?:molalit|molarit|normalit|mole\s*fraction|equivalent\s*(?:weight|mass)|n[\s-]*factor|titrat|back\s*titrat|iodometr|iodimetr|limiting\s*reagent|empirical\s*formula|molecular\s*formula|stoichiometr|oleum|volume\s*strength|hardness\s*of\s*water|ppm|ppb|w\/w|w\/v|v\/v|percentage\s*purity|percentage\s*yield|disproportionation|oxidation\s*(?:number|state)|redox|oxidised|oxidized|reduced)\b/i, 5],
        [/\b(?:KMnO4|K2Cr2O7|Na2S2O3|H2C2O4|FeC2O4|H2O2|NaOH|H2SO4|HCl|HNO3|CaCO3|Ba\(OH\)2)\b/, 3],
        [/\b(?:moles?\s+of|molar\s+mass|grams?\s+of|volume\s*\(in\s*ml\)|stock\s+solution|basic\s+medium|acidic\s+medium|complete\s+reaction|neutrali[sz])\b/i, 3]
      ],
      'Atomic Structure': [
        [/\b(?:spectral\s*line|Balmer|Lyman|Paschen|Brackett|Pfund|Bohr|de[\s-]*broglie|Heisenberg|uncertainty|radial\s*(?:distribution|node|wave)|angular\s*(?:node|momentum|dependence)|wave\s*function|quantum\s*number|orbital|photoelectric|work\s*function|threshold\s*(?:frequency|wavelength)|Rydberg|Planck|excited\s*state|ground\s*state|subshell|azimuthal|magnetic\s*quantum|spin\s*(?:only|quantum)|Zeeman|Stark|Schrodinger|nodal\s*plane|emission\s*spectrum|absorption\s*spectrum)\b/i, 6],
        [/\b(?:He\+|Li2\+|Be3\+|H[\s-]*like|hydrogen[\s-]*like|13\.6|54\.4|122\.4|eV|Å|nm\b|photon|transition\s+from|n\s*=\s*\d|l\s*=\s*\d)\b/i, 4]
      ],
      'Periodic Table': [
        [/\b(?:ionis?ation\s*(?:energy|enthalpy|potential)|IE1|IE2|IE3|electron\s*affinity|electron\s*gain\s*enthalpy|electronegativity|atomic\s*radi|ionic\s*radi|covalent\s*radi|van\s*der\s*Waals\s*radi|isoelectronic|Pauling|Mulliken|Allred|Slater|Zeff|effective\s*nuclear|shielding|screening|lanthanoid\s*contraction|diagonal\s*relationship|amphoteric|acidic\s*oxide|basic\s*oxide|neutral\s*oxide|inert\s*pair|alkali\s*metal|alkaline\s*earth|halogen|chalcogen|pnictogen|noble\s*gas|periodic\s*table|group\s*\d+|period\s*\d+|Mendeleev|Moseley)\b/i, 6],
        [/\b(?:Be\s*>\s*B|N\s*>\s*O|Tl\s*>\s*Al|Cu\s*>\s*Zn|Na\s*>\s*Mg|F\s*>\s*Cl|Cl\s*>\s*F)\b/, 4]
      ],
      'General Chemistry': [
        [/\b(?:law\s*of\s*(?:multiple|conservation|definite|reciprocal)|Dalton|Avogadro|significant\s*figure|isotop|isobar|isotone|isodiapher|atomic\s*mass\s*unit|amu|average\s*atomic\s*mass|vapour\s*density|Dulong|specific\s*heat|eudiometry|gas\s*analysis)\b/i, 5]
      ],
      'Chemical Bonding': [
        [/\b(?:hybridis?ation|VSEPR|bond\s*angle|bond\s*order|bond\s*length|bond\s*energy|dipole\s*moment|molecular\s*orbital|MOT\b|LCAO|hydrogen\s*bonding|H[\s-]*bond|Fajan|lattice\s*energy|Born[\s-]*Haber|back\s*bonding|banana\s*bond|3c[\s-]*2e|drago|bent\s*rule|lone\s*pair|formal\s*charge|resonance|paramagnetic|diamagnetic|Keesom|Debye|London\s*force|boiling\s*point|polar\s*covalent|sp3d2?|sp2|dsp2|see[\s-]*saw|T[\s-]*shaped|square\s*planar|octahedral|tetrahedral|trigonal\s*bipyramidal)\b/i, 6]
      ],
      'Gaseous State': [
        [/\b(?:van\s*der\s*Waals|compressibility\s*factor|Boyle|Charles|Gay[\s-]*Lussac|Graham|effusion|diffusion|rms\s*(?:speed|velocity)|most\s*probable|average\s*speed|Maxwell[\s-]*Boltzmann|kinetic\s*theory|critical\s*(?:temperature|pressure|volume)|inversion\s*temperature|Joule[\s-]*Thomson|mean\s*free\s*path|collision\s*frequency|barometer|manometer|ideal\s*gas|real\s*gas|PV\s*=\s*nRT)\b/i, 6]
      ],
      'Thermodynamics': [
        [/\b(?:entropy|Gibbs|Helmholtz|Carnot|isothermal|adiabatic|isobaric|isochoric|reversible|irreversible|internal\s*energy|first\s*law|second\s*law|third\s*law|spontaneous|work\s*done|Cp\s*-\s*Cv|gamma|polytropic|ΔS|ΔG|ΔU)\b/i, 6]
      ],
      'Thermochemistry': [
        [/\b(?:Hess\s*law|enthalpy\s*of\s*(?:formation|combustion|neutralis?ation|atomis?ation|solution|hydration|sublimation|fusion|vaporis?ation|hydrogenation)|bond\s*(?:dissociation\s*)?enthalpy|calorimeter|bomb\s*calorimeter|Kirchhoff|heat\s*of\s*(?:reaction|combustion|formation|neutralis?ation)|ΔH°?f|ΔH°?c)\b/i, 6]
      ],
      'Chemical Equilibrium': [
        [/\b(?:Kp|Kc|Le\s*Chatelier|degree\s*of\s*dissociation|active\s*mass|reaction\s*quotient|vapour\s*density|equilibrium\s*constant|homogeneous\s*equilibrium|heterogeneous\s*equilibrium|Δng)\b/i, 6]
      ],
      'Ionic Equilibrium': [
        [/\b(?:pH\b|pOH\b|pKa\b|pKb\b|Ksp\b|solubility\s*product|buffer|Henderson|hydrolysis|common\s*ion|indicator|phenolphthalein|methyl\s*orange|Ostwald|Bronsted|Lewis\s*acid|conjugate\s*(?:acid|base)|titration\s*curve|amphiprotic|polyprotic|Kw\b)\b/i, 6]
      ],
      'General Organic Chemistry': [
        [/\b(?:inductive|mesomeric|hyperconjugation|resonance|aromaticity|Huckel|carbocation|carbanion|free\s*radical|carbenes?|acidic\s*strength|basic\s*strength|pKa|electromeric|SIR\s*effect|ortho\s*effect|tautomerism|IUPAC|nomenclature)\b/i, 5]
      ],
      'Isomerism': [
        [/\b(?:optical\s*(?:isomer|activity)|enantiomer|diastereomer|meso\s*compound|racemic|chiral|stereoisomer|geometrical\s*isomer|cis[\s-]*trans|E[\s-]*Z|R[\s-]*S|Cahn[\s-]*Ingold|conformational|Newman|chair\s*form|boat\s*form|specific\s*rotation|plane\s*polarised|structural\s*isomer|metamer|functional\s*isomer)\b/i, 6]
      ],
      'Aromatic Compound': [
        [/\b(?:benzene|toluene|Friedel[\s-]*Crafts|electrophilic\s*aromatic|nitration|sulphonation|sulfonation|halogenation\s*of\s*benzene|activating|deactivating|ortho[\s-]*para|meta\s*directing|Birch\s*reduction|Gattermann|Etard|BHC|naphthalene|anthracene)\b/i, 6]
      ],
      'Hydrocarbon': [
        [/\b(?:alkane|alkene|alkyne|Wurtz|Kolbe|Markovnikov|anti[\s-]*Markovnikov|peroxide\s*effect|ozonolysis|Lindlar|hydroboration|oxymercuration|Baeyer\s*reagent|Diels[\s-]*Alder|pyrolysis|cracking|halogenation\s*of\s*alkane|terminal\s*alkyne|ammoniacal\s*AgNO3|Cu2Cl2)\b/i, 6]
      ],
      'Alkyl Halides & Aryl Halides': [
        [/\b(?:SN1|SN2|E1\b|E2\b|E1cb|alkyl\s*halide|aryl\s*halide|haloalkane|haloarene|Grignard|RMgX|Finkelstein|Swarts|Hunsdiecker|Sandmeyer|Dow\s*process|benzyne|Saytzeff|Zaitsev|Hofmann\s*elimination|Walden\s*inversion|chloroform|iodoform|DDT|freon|chlorobenzene|vinyl\s*halide|allyl\s*halide)\b/i, 6]
      ],
      'Alcohol, Ether & Phenol': [
        [/\b(?:alcohol|phenol|ether|Lucas\s*(?:test|reagent)|Victor\s*Meyer|Williamson|Reimer[\s-]*Tiemann|Kolbe[\s-]*Schmidt|epoxide|oxirane|pinacol|dehydration\s*of\s*alcohol|PCC|PDC|Jones\s*reagent|CrO3|FeCl3\s*test|picric\s*acid|anisole|cumene|Zeisel|HI\s*cleavage|glycerol|glycol)\b/i, 6]
      ],
      'Aldehyde & Ketone': [
        [/\b(?:aldehyde|ketone|carbonyl|aldol|Cannizzaro|Perkin|Knoevenagel|Claisen|Clemmensen|Wolff[\s-]*Kishner|Tollens|Fehling|Benedict|Schiff|2,4[\s-]*DNP|Brady|haloform|acetal|ketal|hemiacetal|cyanohydrin|Wittig|Stephen|Rosenmund|Gattermann[\s-]*Koch|Baeyer[\s-]*Villiger|benzoin|oxime|hydrazone|semicarbazone)\b/i, 6]
      ],
      'Carboxylic Acid and Its Derivative': [
        [/\b(?:carboxylic\s*acid|ester|anhydride|acid\s*chloride|acyl\s*chloride|amide|esterification|saponification|HVZ|Hell[\s-]*Volhard|decarboxylation|soda\s*lime|Arndt[\s-]*Eistert|Claisen\s*condensation|malonic\s*ester|acetoacetic\s*ester|formic\s*acid|acetic\s*acid|oxalic\s*acid|benzoic\s*acid|lactone|transesterification)\b/i, 6]
      ],
      'Amines': [
        [/\b(?:amine|aniline|diazonium|Gabriel\s*phthalimide|Hofmann\s*bromamide|carbylamine|isocyanide|Hinsberg|coupling\s*reaction|azo\s*dye|nitrobenzene|nitrile|cyanide|Mendius|Curtius|Schmidt|Lossen|exhaust(?:ive)?\s*methylation|Hofmann\s*mustard|zwitterion|sulphanilic|basicity\s*of\s*amines)\b/i, 6]
      ],
      'Biomolecules': [
        [/\b(?:glucose|fructose|sucrose|maltose|lactose|starch|cellulose|glycogen|carbohydrate|monosaccharide|disaccharide|anomer|epimer|mutarotation|osazone|amino\s*acid|peptide|protein|isoelectric\s*point|denaturation|enzyme|vitamin|nucleic\s*acid|DNA|RNA|nucleotide|nucleoside|purine|pyrimidine|zwitterion)\b/i, 6]
      ],
      'Polymers': [
        [/\b(?:polymer|monomer|nylon|bakelite|teflon|PVC|polythene|polystyrene|dacron|terylene|glyptal|neoprene|buna[\s-]*S|buna[\s-]*N|natural\s*rubber|vulcanis?ation|melamine|novolac|PHBV|elastomer|thermoplastic|thermosetting|condensation\s*polymer|addition\s*polymer|Ziegler[\s-]*Natta)\b/i, 6]
      ],
      'POC': [
        [/\b(?:Lassaigne|Kjeldahl|Dumas|Carius|chromatography|Rf\s*value|distillation|steam\s*distillation|fractional\s*distillation|sublimation|crystallis?ation|Prussian\s*blue|sodium\s*nitroprusside|Liebig|Victor\s*Meyer|quantitative\s*estimation|qualitative\s*test)\b/i, 6]
      ],
      'Solid State': [
        [/\b(?:unit\s*cell|FCC|BCC|HCP|CCP|packing\s*efficiency|void|tetrahedral\s*void|octahedral\s*void|Bragg|Schottky|Frenkel|F[\s-]*centre|rock\s*salt|zinc\s*blende|fluorite|anti[\s-]*fluorite|CsCl|coordination\s*number|density\s*of\s*crystal|edge\s*length|ferromagnetic|antiferromagnetic|ferrimagnetic|Bravais)\b/i, 6]
      ],
      'Liquid Solution': [
        [/\b(?:Raoult|Henry\s*law|colligative|osmotic\s*pressure|boiling\s*point\s*elevation|freezing\s*point\s*depression|relative\s*lowering|vapour\s*pressure|van[\'\u2019]?t\s*Hoff|azeotrope|ideal\s*solution|non[\s-]*ideal|ebullioscopic|cryoscopic|Kb\b|Kf\b|isotonic|hypertonic|hypotonic)\b/i, 6]
      ],
      'Electrochemistry': [
        [/\b(?:Nernst|Faraday|Kohlrausch|conductance|conductivity|molar\s*conductivity|specific\s*conductance|cell\s*constant|galvanic|electrolytic|electrolysis|EMF|electrode\s*potential|standard\s*reduction|SHE\b|calomel|salt\s*bridge|fuel\s*cell|lead\s*storage|corrosion|overpotential|concentration\s*cell|E°cell)\b/i, 6]
      ],
      'Chemical Kinetics': [
        [/\b(?:rate\s*constant|order\s*of\s*reaction|first\s*order|second\s*order|zero\s*order|half[\s-]*life|Arrhenius|activation\s*energy|molecularity|rate\s*law|pseudo\s*first|parallel\s*reaction|consecutive\s*reaction|steady\s*state|radioactive\s*decay|collision\s*theory|pre[\s-]*exponential)\b/i, 6]
      ],
      'Surface Chemistry': [
        [/\b(?:adsorption|Freundlich|Langmuir|physisorption|chemisorption|colloid|sol\b|gel\b|emulsion|micelle|CMC|Tyndall|Brownian|electrophoresis|coagulation|Hardy[\s-]*Schulze|gold\s*number|peptis?ation|dialysis|zeta\s*potential|lyophilic|lyophobic|catalyst|zeolite)\b/i, 6]
      ],
      'Transition Elements': [
        [/\b(?:d[\s-]*block|f[\s-]*block|transition\s*(?:metal|element)|lanthanoid|actinoid|KMnO4|K2Cr2O7|chromate|dichromate|permanganate|manganate|interstitial\s*compound|alloy|magnetic\s*moment|spin[\s-]*only|CuSO4|FeSO4|AgNO3|Zn\b|Cd\b|Hg\b|CrO2Cl2|pyrolusite)\b/i, 5]
      ],
      'Co-ordination Compounds': [
        [/\b(?:coordination|ligand|chelate|denticity|EDTA|CFT|crystal\s*field|CFSE|spectrochemical|Werner|EAN|effective\s*atomic\s*number|synergic|metal\s*carbonyl|ambidentate|linkage\s*isomer|ionisation\s*isomer|geometrical\s*isomer|high\s*spin|low\s*spin|inner\s*orbital|outer\s*orbital|Jahn[\s-]*Teller|Δo|Δt|\[(?:Fe|Co|Ni|Cr|Pt|Cu|Mn|Zn)\()/i, 6]
      ],
      'Qualitative Analysis': [
        [/\b(?:salt\s*analysis|qualitative\s*analysis|precipitate|ppt\b|brown\s*ring|chromyl\s*chloride|Nessler|borax\s*bead|flame\s*test|charcoal\s*cavity|group\s*(?:I|II|III|IV|V)\s*(?:cation|radical)|acid\s*radical|basic\s*radical|H2S\s*gas|NH4OH|NH4Cl|BaCl2|AgNO3\s*test|dil\.\s*H2SO4|conc\.\s*H2SO4|PbS|CuS|CdS|Bi2S3|ZnS|MnS|CoS|NiS)\b/i, 6]
      ],
      'Chemistry in Everyday Life': [
        [/\b(?:analgesic|antipyretic|antiseptic|disinfectant|antibiotic|tranquilizer|antihistamine|antacid|aspirin|paracetamol|penicillin|dettol|bithionol|saccharin|aspartame|sucralose|alitame|soap|detergent|cationic\s*detergent|anionic\s*detergent|sodium\s*benzoate|antifertility|equanil|veronal)\b/i, 6]
      ],
      'Others': []
    };

    window.classifyConsolidateChapter = function classifyConsolidateChapter(qText = '', blockChapters = [], fallbackChap = '') {
      const chaps = Array.isArray(blockChapters) && blockChapters.length > 0 ? blockChapters : [];
      if (chaps.length === 1) return chaps[0];
      const txt = String(qText || '');
      if (!txt.trim() || chaps.length === 0) return chaps[0] || fallbackChap || 'General Chemistry';
      let bestChap = chaps[0];
      let bestScore = -1;
      for (const ch of chaps) {
        const rules = window.CONSOLIDATE_CHAPTER_KEYWORDS[ch] || [];
        let score = 0;
        for (const [re, w] of rules) {
          const m = txt.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'));
          if (m) score += Math.min(3, m.length) * w;
        }
        if (score > bestScore) {
          bestScore = score;
          bestChap = ch;
        }
      }
      return bestScore > 0 ? bestChap : (chaps[0] || fallbackChap || 'General Chemistry');
    };

    window.extractConsolidateInlineAnswer = function extractConsolidateInlineAnswer(rawText = '', hasNumberOpts = false, sectionType = '') {
      const text = String(rawText || '');
      if (!text.trim()) return '';
      const isIntegerSec = /integer|numerical/i.test(sectionType || '');
      const isMatrixSec = /matrix|match/i.test(sectionType || '');
      const mapNumToLetter = (val) => {
        if (!hasNumberOpts || isIntegerSec) return val;
        if (/^[1-4](?:,[1-4])*$/.test(val)) {
          return val.split(',').map((d) => ({ '1': 'A', '2': 'B', '3': 'C', '4': 'D' }[d] || d)).join(',');
        }
        return val;
      };

      // 1. Matrix match explicit arrow/mapping line: e.g. "Ans. (A)→P,S ; (B)→P,R ; (C)→Q,S ; (D)→P,R,T" or "(A)-(P,R), (B)-(Q,R,S)"
      const matM = text.match(/(?:^|\n)\s*(?:\d{1,3}\.\s*)?(?:2?Ans|ns)\.?\s*[:\-]?\s*(\([A-D]\)\s*(?:→|->|–|-)\s*[^\n]+)/i);
      if (matM) {
        return matM[1].replace(/\s+/g, ' ').trim();
      }

      // 2. Bracketed / parenthesized Ans line: "Ans. (A)", "ns.(A)", "2Ans. (C)", ". Ans.(D) Factual", "Ans. [69.64]", "Ans. (20 or 33.33)", "Ans. (Bonus)", "Ans.(75) OMR ANS (3)", "Sol. Ans.(A, C, D)"
      const parenM = text.match(/(?:^|\n)\s*(?:(?:\d{1,3}\s*\.|\.)\s*)?(?:Sol\.?\s*)?(?:2?Ans|ns)\.?\s*[:\-]?\s*[\(\[]\s*([^\)\]\n]{1,42}?)\s*[\)\]]/i);
      if (parenM) {
        let v = parenM[1].replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
        if (/^bonus$/i.test(v)) return 'Bonus';
        if (/\b(?:to|or)\b/i.test(v)) {
          return v.replace(/\s*\b(to|or)\b\s*/gi, (_, kw) => ` ${kw.toLowerCase()} `);
        }
        if (/^\+?\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?$/.test(v)) {
          return v.replace(/\s*-\s*/, ' to ');
        }
        v = v.replace(/\s+/g, '');
        if (/^[+-]\d+(?:\.\d+)?$/.test(v)) return v.replace(/^\+/, '');
        if (/^[A-Da-d](?:,[A-Da-d])*$/.test(v)) return v.toUpperCase();
        if (/^[1-4](?:,[1-4])*$/.test(v)) return mapNumToLetter(v);
        return v;
      }

      // 3. Bare Ans line: "Ans. C", "Ans. 7.95 – 7.96", "Ans. 0.05", "Ans. 316.00", "Ans. 6f"
      const bareM = text.match(/(?:^|\n)\s*(?:(?:\d{1,3}\s*\.|\.)\s*)?(?:2?Ans|ns)\.?\s*[:\-]?\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?(?:\s*(?:to|or|[-–—])\s*-?\d+(?:\.\d+)?)?|Bonus)(?=\s|$|[,\.;\)]|[a-z]\b)/i);
      if (bareM) {
        let v = bareM[1].replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
        if (/^bonus$/i.test(v)) return 'Bonus';
        if (/^-?\d+(?:\.\d+)?\s*-\s*-?\d+(?:\.\d+)?$/.test(v)) {
          return v.replace(/\s*-\s*/, ' to ');
        }
        if (/\b(?:to|or)\b/i.test(v)) {
          return v.replace(/\s*\b(to|or)\b\s*/gi, (_, kw) => ` ${kw.toLowerCase()} `);
        }
        v = v.replace(/\s+/g, '');
        if (/^[A-Da-d](?:,[A-Da-d])*$/.test(v)) return v.toUpperCase();
        return mapNumToLetter(v);
      }

      // 4. Fallback ONLY when no Ans. line exists: "Sol. (A)" or "Sol. (A,B)" at line start
      if (!/(?:^|\n)\s*(?:2?Ans|ns)\./i.test(text)) {
        const solFallback = text.match(/(?:^|\n)\s*Sol\.?\s*\(\s*([A-D](?:\s*,\s*[A-D])*)\s*\)(?:\s|$)/i);
        if (solFallback && !isIntegerSec && !isMatrixSec) {
          return solFallback[1].replace(/\s+/g, '').toUpperCase();
        }
      }
      return '';
    };

    window.inspectPdfTextCoverage = async function inspectPdfTextCoverage(pdfDoc) {
      const totalPages = pdfDoc?.numPages || 0;
      const textPages = [];
      const zeroTextPages = [];
      for (let p = 1; p <= totalPages; p++) {
        try {
          const pg = await pdfDoc.getPage(p);
          const tc = await pg.getTextContent();
          const raw = stripWatermarkNoiseText((tc.items || []).map((it) => it.str || '').join(' '));
          const cleaned = raw
            .replace(/\b(?:ALLEN|JEE[-\s]*(?:MAIN|ADV(?:ANCED)?|PHYSICS|CHEMISTRY|MATHS?)|PAGE\s*\d+|www\.[a-z0-9.\-]+)\b/gi, ' ')
            .replace(/[^A-Za-z0-9]/g, '');
          if (cleaned.length < 25) zeroTextPages.push(p);
          else textPages.push(p);
        } catch {
          zeroTextPages.push(p);
        }
        if (p % 25 === 0) await bgYield();
      }
      return {
        totalPages,
        textPages,
        zeroTextPages,
        isAllZeroText: totalPages > 0 && textPages.length === 0,
        isMixed: textPages.length > 0 && zeroTextPages.length > 0
      };
    };

    window.formatCompactPageRanges = function formatCompactPageRanges(pageNums = []) {
      const sorted = [...new Set(pageNums.map((n) => parseInt(n, 10)).filter((n) => n > 0))].sort((a, b) => a - b);
      if (sorted.length === 0) return '';
      const ranges = [];
      let s = sorted[0], e = sorted[0];
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] === e + 1) e = sorted[i];
        else { ranges.push(s === e ? `${s}` : `${s}-${e}`); s = e = sorted[i]; }
      }
      ranges.push(s === e ? `${s}` : `${s}-${e}`);
      return ranges.join(',');
    };


    // v3.3.44: Detect exact chapter from Allen Kota PageMaker vertical margin path (e.g. "07-DE.p65", "06-AUC.p65", "02_Function.p65", "03_INVERSE.p65")
    // Works on BOTH even and odd pages AND Answer Key pages where top running headers omit the chapter title!
    window.detectAllenMarginChapter = function detectAllenMarginChapter(textContentOrRaw, subjectHint = '') {
      const rawStr = typeof textContentOrRaw === 'string'
        ? textContentOrRaw
        : ((textContentOrRaw?.items || []).map((it) => it.str || '').join(' '));
      if (!rawStr || !/\.p65\b/i.test(rawStr)) return '';
      const m = rawStr.match(/([^\\\r\n]+\.p65)/i);
      if (!m) return '';
      let slug = m[1]
        .replace(/\.p65$/i, '')
        .replace(/^\d{1,3}[\s._-]*/, '')
        .replace(/\b(?:ex(?:e|ercise)?|th\+ex|theory|sheet|module|ans(?:wer)?|key|sol(?:ution)?)\b/gi, ' ')
        .replace(/[_\-.]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!slug || slug.length < 2) return '';
      const abbrevMap = {
        de: 'Differential Equations',
        auc: 'Area Under The Curves',
        inverse: 'Inverse Trigonometric Functions',
        itf: 'Inverse Trigonometric Functions',
        function: 'Functions',
        functions: 'Functions',
        relation: 'Relations',
        relations: 'Relations',
        statistics: 'Statistics',
        stats: 'Statistics',
        reasoning: 'Mathematical Reasoning',
        lcd: 'Limits, Continuity and Differentiability',
        aod: 'Application of Derivatives',
        mod: 'Method of Differentiation',
        pnc: 'Permutations and Combinations',
        bt: 'Binomial Theorem',
        sns: 'Sequences and Series',
        sl: 'Straight Lines',
        qe: 'Quadratic Equations',
        cn: 'Complex Numbers',
        v3d: 'Vectors and 3D Geometry',
        com: 'Center of Mass',
        wpe: 'Work, Power and Energy',
        nlm: 'Laws of Motion',
        shm: 'Simple Harmonic Motion',
        emi: 'Electromagnetic Induction',
        ktg: 'Kinetic Theory of Gases',
        goc: 'General Organic Chemistry',
        cb: 'Chemical Bonding'
      };
      const key = slug.toLowerCase();
      if (abbrevMap[key]) return abbrevMap[key];
      const canon = matchCanonicalJeeChapter(slug, subjectHint || '');
      return (canon && canon.score >= 16) ? canon.chapter : '';
    };

    function detectPageTestGroup(allLines, pageH, subjectHint = '') {
      const safeH = pageH || 1000;
      const edgeLines = (allLines || []).filter((ln) => (ln.y || 0) <= safeH * 0.26 || (ln.y || 0) >= safeH * 0.78);
      // Pass 1: Explicit top-priority test banners (RACE #, DPP #, GRP #, GUIDED REVISION #, PART/FULL/MAJOR/MINOR/UNIT/MOCK TEST #, PHY./R #)
      for (const ln of edgeLines) {
        const t = ln.text || '';
        const prioM = t.match(/\b(RACE|DPP|GRP|RCT|GUIDED\s*REVISION|PART\s*TEST|FULL\s*TEST|MAJOR\s*TEST|MINOR\s*TEST|UNIT\s*TEST|MOCK\s*TEST)\s*(?:#|No\.?|[-–—:])?\s*(\d{1,3})(?=(?:\b|E-\d))(?!\s*(?:to|-)\s*\d)/i) || t.match(/\b(GR)\s*(?:#|No\.?|[-–—:])\s*(\d{1,3})\b/i);
        if (prioM) return normalizeTestGroupLabel(prioM[1], prioM[2]);
        const prioTopicM = t.match(/\b(RACE|DPP|GRP)(?:\b|_)[^\n#]{0,45}#\s*(\d{1,3})\b/i);
        if (prioTopicM) return normalizeTestGroupLabel(prioTopicM[1], prioTopicM[2]);
        const footRaceM = t.match(/\b(?:PHY|CHEM|MATH|MAT|PC|OC|IOC)\.?\s*\/\s*R\s*#\s*(\d{1,3})\b/i);
        if (footRaceM) return normalizeTestGroupLabel('RACE', footRaceM[1]);
      }
      // Pass 2: Generic SHEET / ASSIGNMENT / TEST / PAPER / SET headers (top 20% header only, never body text)
      const topLines = (allLines || []).filter((ln) => (ln.y || 0) <= safeH * 0.20);
      for (const ln of topLines) {
        const t = ln.text || '';
        const genM = t.match(/\b(SHEET|ASSIGNMENT|TEST|PAPER|SET)\s*(?:#|No\.?|[-–—:])\s*(\d{1,3})\b/i);
        if (genM) {
          const prefix = genM[1].toUpperCase();
          if (prefix === 'TEST' && !/JEE|ADV|MAIN|MOCK|ALLEN|RESONANCE|FIITJEE|PHYSICS|CHEMISTRY|MATH/i.test(t)) continue;
          return normalizeTestGroupLabel(prefix, genM[2]);
        }
      }
      // Pass 3: Multi-chapter book/package running headers (e.g. "APP | Chemistry 8 Atomic Structure", "Quadratic Equations 1 Mathematics")
      const hdrTopLines = (allLines || []).filter((ln) => (ln.y || 0) <= safeH * 0.16);
      for (const ln of hdrTopLines) {
        const t = normalizePdfKerningText(ln.text || '');
        if (!t || t.length > 95) continue;
        const pkgM = t.match(/^(?:APP|DPP|MP|MODULE|ASSIGNMENT)\s*\|\s*(?:Physics|Chemistry|Math(?:ematics)?)\s+\d{1,4}\s+(.{3,65})$/i);
        if (pkgM) return pkgM[1].replace(/\s+/g, ' ').trim();
        const pkgTrailM = t.match(/^(?:APP|DPP|MP|MODULE|ASSIGNMENT)\s*\|\s*(.{3,65}?)\s+\d{1,4}\s+(?:Physics|Chemistry|Math(?:ematics)?)$/i);
        if (pkgTrailM) return pkgTrailM[1].replace(/\s+/g, ' ').trim();
        const bareBookM = t.match(/^([A-Z][A-Za-z0-9\s,&\-]{3,55}?)\s+\d{1,4}\s+(?:Physics|Chemistry|Math(?:ematics)?)$/);
        if (bareBookM && !/^(?:Page|Section|Part|Exercise|Test|Paper)\b/i.test(bareBookM[1])) {
          return bareBookM[1].replace(/\s+/g, ' ').trim();
        }
        const advPkgM = t.match(/^Advanced\s+Problem\s+Package\s+(.{3,65})$/i);
        if (advPkgM) return advPkgM[1].replace(/\s+/g, ' ').trim();
        // v3.3.44 Eduniti running headers (Rank Booster / Selected HCV / PYQ chapter headers)
        const edRbM = t.match(/^RANK\s+BOOSTER\s+SERIES\s*[\d.]*\s*:\s*(.{3,60}?)(?:\s+INDEX)?$/i);
        if (edRbM) return edRbM[1].replace(/\s+PART\s*\d+$/i, '').replace(/\s+/g, ' ').trim();
        const edHcvM = t.match(/^([A-Z][A-Z0-9\s&\/,\-]{2,50}?)\s*[–\-—]\s*SELECTED\s+HCV\s+QUESTIONS$/i);
        if (edHcvM) return edHcvM[1].replace(/\s+/g, ' ').trim();
        const edPyqM = t.match(/^([A-Za-z][A-Za-z0-9\s&\/,\-]{2,55}?)\s*[–\-—]\s*JEE\s*(?:Main|Adv(?:anced)?)\s*(?:20\d{2})?(?:\s+INDEX)?$/i);
        if (edPyqM && !/^(?:All\s+PYQs|Top\s+\d+|Challenge\s+\d+)/i.test(edPyqM[1].trim())) {
          return edPyqM[1].replace(/\s+/g, ' ').trim();
        }
        // v3.3.44 Kota multi-chapter combined module transitions (strictly chapter headings only — never body sentences or cross-subject collisions like "circle" in Physics!)
        const looksLikeQuestionSentence = /[.?]$|\b(?:is|are|was|were|find|calculate|moves|moving|particle|mass|block|body|radius|velocity|force|acceleration|energy|charge|field|wire|loop|if\s+a|when\s+a|the\s+value|shown\s+in)\b/i.test(t) || t.split(/\s+/).length > 6;
        // Require capitalized/title-case chapter headers (never lowercase reaction-arrow labels like "reduction" or "hydrolysis"!)
        const startsUpper = /^[A-Z]/.test(t);
        const isSingleWordHeader = t.split(/\s+/).length === 1 && (ln.y || 0) <= safeH * 0.105 && /^[A-Z][A-Za-z-]{3,}$/.test(t);
        if (startsUpper && !looksLikeQuestionSentence && (t.split(/\s+/).length >= 2 || isSingleWordHeader) && t.length >= 4 && t.length <= 52 && !/^(?:EXERCISE|SECTION|PART|PAGE|ANSWER|SOLUTION|INSTRUCTION|INDEX|CONTENTS?|Q\.?\s*\d|\d+[\.\)])/i.test(t) && !/ALLEN|RESONANCE|FIITJEE|EDUNITI|NODE\d+|\b(?:JEE|MAIN|ADV|TARGET|COURSE|NURTURE|ENTHUSIAST|LEADER)\b/i.test(t)) {
          const canonHdr = matchCanonicalJeeChapter(t, subjectHint || '');
          if (canonHdr && canonHdr.score >= 22) {
            const normT = normalizeChapterMatchText(t);
            const normChap = normalizeChapterMatchText(canonHdr.chapter);
            if (normT.length <= Math.max(normChap.length + 10, normChap.length * 1.6)) {
              return canonHdr.chapter;
            }
          }
        }
      }
      return '';
    }

    function isDetectedChapterGroup(tg) {
      const s = String(tg || '').trim();
      if (!s || s.length < 3) return false;
      if (/^(?:RACE|DPP|GRP|GUIDED\s*REVISION|PART\s*TEST|FULL\s*TEST|MAJOR\s*TEST|MINOR\s*TEST|UNIT\s*TEST|MOCK\s*TEST|SHEET|ASSIGNMENT|TEST|PAPER|SET)\b/i.test(s)) return false;
      return true;
    }

    function resolveChapterTopicName(subj, rawChap) {
      const clean = String(rawChap || '').replace(/\s+/g, ' ').trim();
      if (!clean) return '';
      const tree = state.categories?.tree?.[subj] || {};
      const existing = Object.keys(tree);
      const normRaw = normalizeChapterGroupKey(clean);
      const exact = existing.find((c) => normalizeChapterGroupKey(c) === normRaw);
      if (exact) return exact;
      return clean;
    }

    function isBareConsecutiveIntRow(txt) {
      const toks = String(txt || '').trim().split(/\s+/).filter(Boolean);
      if (toks.length < 2) return false;
      if (!toks.every((t) => /^\d{1,3}$/.test(t))) return false;
      const nums = toks.map((t) => parseInt(t, 10));
      let strictSteps = 0;
      let dupTypos = 0;
      for (let i = 1; i < nums.length; i++) {
        const diff = nums[i] - nums[i - 1];
        if (diff === 1) strictSteps++;
        else if (diff === 0 && dupTypos === 0) dupTypos++; // tolerate a single printed typo like "60 61 61" -> 60 61 62
        else return false;
      }
      return strictSteps >= Math.max(1, nums.length - 2);
    }

    function normalizeBareGridAnswerToken(raw) {
      let s = String(raw || '').replace(/[\u0096\u2013\u2014]/g, '-').trim();
      if (!s) return '';
      // Bracketed matrix match: "[A-s] [B-p, q, r, s] [C-p, s] [D-p]" -> "A-S; B-P,Q,R,S; C-P,S; D-P"
      if (/\[A-/i.test(s)) {
        const pairs = [];
        const re = /\[([A-D])\s*-\s*([^\]]+)\]/gi;
        let m;
        while ((m = re.exec(s)) !== null) {
          const rhs = (m[2].toUpperCase().match(/[P-T]/g) || []);
          if (rhs.length) pairs.push(`${m[1].toUpperCase()}-${rhs.join(',')}`);
        }
        if (pairs.length >= 2) return pairs.join('; ');
      }
      // Multi-correct or single-correct bare letters: "ABCD" -> "A,B,C,D", "D" -> "D"
      if (/^[A-D]{1,4}$/i.test(s)) {
        return s.toUpperCase().split('').join(',');
      }
      // Comma-separated MCQ letters: "A,C" -> "A,C"
      if (/^[A-D](?:\s*,\s*[A-D])+$/i.test(s)) {
        return s.toUpperCase().replace(/\s+/g, '');
      }
      // Multi-variable numerical expressions: "x = 6.9, y = 0.26" or "x = 7.5"
      if (/^[a-z]\s*=\s*-?\d+(?:\.\d+)?(?:\s*,\s*[a-z]\s*=\s*-?\d+(?:\.\d+)?)*$/i.test(s)) {
        return s.replace(/\s+/g, ' ').trim();
      }
      // Numerical range or discrete alternative: "0.33 to 0.34", "4 or 5"
      const mRange = s.match(/^(-?\d+(?:\.\d+)?)\s+(to|or)\s+(-?\d+(?:\.\d+)?)$/i);
      if (mRange) return `${mRange[1]} ${mRange[2].toLowerCase()} ${mRange[3]}`;
      // Numerical / Integer value: "-1.22", "0.82", "5", zero-padded "003" -> "3"
      if (/^-?\d+(?:\.\d+)?$/.test(s)) return /^-?0\d+$/.test(s) ? String(parseInt(s, 10)) : s;
      return '';
    }

    function tokenizeBareGridAnswerRow(txt) {
      const s = String(txt || '').replace(/[\u0096\u2013\u2014]/g, '-').trim();
      if (!s) return [];
      const out = [];
      // Match matrix-match blocks, numeric ranges ("0.33 to 0.34" / "4 or 5"), variable expressions, OR single non-space tokens
      const re = /\[A-[^\]]+\](?:\s*\[[B-D]-[^\]]+\])+|-?\d+(?:\.\d+)?\s+(?:to|or)\s+-?\d+(?:\.\d+)?|[a-z]\s*=\s*-?\d+(?:\.\d+)?(?:\s*,\s*[a-z]\s*=\s*-?\d+(?:\.\d+)?)*|\S+/gi;
      let m;
      while ((m = re.exec(s)) !== null) {
        out.push(m[0].trim());
      }
      return out;
    }

    function normalizeChapterGroupKey(s) {
      return String(s || '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/\bcompounds\b/g, 'compound')
        .replace(/\belements\b/g, 'element')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    }

    function isInlineAnswerKeyLine(txt) {
      const s = String(txt || '').trim();
      if (!s) return false;
      // PW 2-column Answer Key lines like "Q1 (2) Q32 (1)" or "Q10 (1) Q41 (3)"
      const pwHits = s.match(/(?:^|\s)Q\.?\s*\d{1,3}\s*\(\s*(?:[A-D1-4]|-?\d+(?:\.\d+)?)\s*\)/gi) || [];
      if (pwHits.length >= 2) return true;
      // Reject MCQ option lines like "(A) 0.100 (B) 0.200 (C) 0.001 (D) 0.002"
      if (/\(A\)[\s\S]{0,140}\(B\)[\s\S]{0,140}\(C\)/i.test(s) && !/(?:^|\s)\*?1\.\s*(?:Ans\.?\s*)?\([A-D]/i.test(s)) return false;
      // Support optional leading asterisk ("*4. (B)"), parenthesized MCQ/multi-correct/integers, or bare letter/numeric answers ("1. B 2. B 3. A,B,D")
      const hits = s.match(/(?:^|\s)\*?\d{1,3}\.\s*(?:Ans\.?\s*)?(?:\([A-D,\s]+\)|\(-?\d+(?:\.\d+)?\)|(?<=\.\s)(?:[A-D](?:,[A-D])*|-?\d+(?:\.\d+)?)(?=\s|$))/gi) || [];
      return hits.length >= 3;
    }

    function normalizeInlineAnswerValue(raw) {
      let s = String(raw || '').trim();
      s = s.replace(/^(?:Ans\.?|Answer\.?)\s*:?\s*/i, '').trim();
      if (!s) return { answer: '', isSubjectiveKey: false };
      // Matrix Match: e.g. "(A) P,S (B) R (C) P, S" or "(A) o (R); (B) o (S)..." or "(A)-Q, (B)-R..." or "(A) →(PQRST)..." or "(A) ↑ P, R" or "(A) ® P, S"
      if (/\(A\)/i.test(s) && /\(B\)/i.test(s) && /[P-U]/i.test(s)) {
        const pairRe = /\(([A-E])\)\s*(?:o|\uF0AE|→|->|®|↑|¾+®|[-–—:])?\s*\(?([P-U](?:[\s,]*[P-U])*)\)?/gi;
        const normPairs = [];
        let pm;
        while ((pm = pairRe.exec(s)) !== null) {
          const lhs = pm[1].toUpperCase();
          const rhsLetters = (pm[2].toUpperCase().match(/[P-U]/g) || []);
          if (rhsLetters.length > 0) normPairs.push(`${lhs}-${rhsLetters.join(',')}`);
        }
        if (normPairs.length >= 2) {
          return { answer: normPairs.join('; '), isSubjectiveKey: false };
        }
      }
      // Normalize common Tesseract OCR confusions inside parenthesized MCQ answers (e.g. "(©)" / "(CO)" / "(C0)" -> "(C)")
      const ocrNorm = s
        .replace(/^\(\s*[©¢]\s*\)/, '(C)')
        .replace(/^\(\s*(?:CO|C0|©0|C\.)\s*\)/i, '(C)');
      // Single or Multiple Correct MCQ: "(B)", "(A, B)", "(A,B,C,D)", or OCR-dropped parens "B)", "(A", "A,C"
      const mMcq = ocrNorm.match(/^\(?\s*([A-D](?:\s*,\s*[A-D])*)\s*\)?\.?$/i);
      if (mMcq) {
        const letters = mMcq[1].split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
        return { answer: letters.join(','), isSubjectiveKey: false };
      }
      // Broader Matrix Match fallback: "A->P,Q; B->R" or "(A) - p, q; (B) - r" or "(A) ↑ P, R" or "A ® R, S, T"
      const broadMatrixRe = /\(?([A-E])\)?\s*(?:->|→|=>|®|↑|¾+®|\uF0AE|[-–—:])\s*\(?([P-U](?:[\s,]*[P-U])*)\)?/gi;
      const broadPairs = [];
      let bm;
      while ((bm = broadMatrixRe.exec(s)) !== null) {
        const lhs = bm[1].toUpperCase();
        const rhsLetters = (bm[2].toUpperCase().match(/[P-U]/g) || []);
        if (rhsLetters.length > 0) broadPairs.push(`${lhs}-${rhsLetters.join(',')}`);
      }
      if (broadPairs.length >= 2) {
        return { answer: broadPairs.join('; '), isSubjectiveKey: false };
      }
      // Valid parenthesized MCQ followed by OCR footer/noise text (e.g. "(D) DLUYVI ID DARE #0 KEY")
      const mMcqTrail = ocrNorm.match(/^\(\s*([A-D](?:\s*,\s*[A-D])*)\s*\)\s+(.+)$/i);
      if (mMcqTrail && !/\([A-D]\)/i.test(mMcqTrail[2])) {
        const trail = mMcqTrail[2].trim();
        const looksLikeFooterNoise = /(?:KEY|RACE|PHY|CHEM|MATH|ALLEN|PAGE|NODE|DARE|#\s*\d)/i.test(trail)
          || (!/[=√^\/]/.test(trail) && /^[A-Z0-9\s#\-\.\/]{8,}$/.test(trail));
        if (looksLikeFooterNoise) {
          const letters = mMcqTrail[1].split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
          return { answer: letters.join(','), isSubjectiveKey: false };
        }
      }
      // Numeric range in parens or bare: "(0.33 to 0.34)", "1.90 to 1.93"
      const mRange = s.replace(/[\u0096\u2013\u2014]/g, '-').match(/^\(?\s*(-?\d+(?:\.\d+)?)\s+(to|or)\s+(-?\d+(?:\.\d+)?)\s*\)?\.?$/i);
      if (mRange) {
        return { answer: `${mRange[1]} ${mRange[2].toLowerCase()} ${mRange[3]}`, isSubjectiveKey: false };
      }
      // Pure number in parens or bare: "(5)", "6", "4.5", "(4.00)", "(003)" -> "3"
      const mNum = s.match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*\)?\.?$/);
      if (mNum) {
        const cleanNum = /^-?0\d+$/.test(mNum[1]) ? String(parseInt(mNum[1], 10)) : mNum[1];
        return { answer: cleanNum, isSubjectiveKey: false };
      }
      // Number with common physics/math unit: "5 N", "400 sec", "5mm", "25 N"
      const mUnit = s.match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*\)?\s*(?:N|m|cm|mm|km|kg|g|s|sec|ms|J|W|V|A|Hz|Pa|rad|deg|°C|K|m\/s|m\/s2|N\/m|N\/m2)\.?$/i);
      if (mUnit) {
        return { answer: mUnit[1], isSubjectiveKey: false };
      }
      return { answer: s.slice(0, 120), isSubjectiveKey: true };
    }

    // ==================== NON-AI GRID + INLINE SUBJECTIVE ANSWER KEY PARSER ====================
    async function parseAnswerKeyGridFromDoc(pdfDoc, pageList, opts = {}) {
      // Returns array of { sectionIdx, section, qNum, answer, isSubjectiveKey }
      const entries = [];
      const seenSections = [];
      let currentSectionIdx = 0;
      let currentSectionName = 'SECTION-I';
      let currentPartSubject = '';
      const partSecCounts = new Map();
      const nextPartSecPos = (ps, sec) => {
        const k = `${ps || ''}||${sec || ''}`;
        const n = partSecCounts.get(k) || 0;
        partSecCounts.set(k, n + 1);
        return n;
      };
      let lastDetectedAkGroup = '';
      let lastDetectedAkGroupPage = 0;
      const pageToGroupMap = opts.pageToGroupMap || null;
      const enableOcr = opts.enableOcr !== false;
      const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
      let ocrWorker = null;
      let ocrCount = 0;
      let pageLoopIdx = 0;
      try {

      const normalizeMatrixArrows = (raw) => String(raw || '')
        .replace(/(\(?[A-E]\)?)\s*(?:®|↑|→|¾+®|\uF0AE)\s*(?=\(?[P-U0-9ivx]+\b)/gi, '$1 -> ')
        .replace(/(\b[P-U0-9ivx]+)\s*(?:®|↑|→|\uF0AE)\s*(?=[ivx0-9]+\b)/gi, '$1 -> ');
      const cleanAnsCell = (raw) => {
        let s = normalizeMatrixArrows(String(raw || ''))
          .replace(/\$\/\/\(1|®/g, ' ')
          .replace(/[–—−]/g, '-')
          .replace(/\s+/g, ' ')
          .trim();
        if (!s) return '';
        if (/^(?:drop|dropped|bonus|all|mta|zero\s*marks\s*to\s*all)$/i.test(s)) return 'BONUS';
        const byDual = s.match(/BY\s*NTA\s*\(?([^\)]+)\)?\s*BY\s*ALLEN\s*\(?([^\)]+)\)?/i);
        if (byDual) return `${byDual[1].trim()} or ${byDual[2].trim()}`.toUpperCase();
        const ntaAllen = s.match(/ALLEN\s*(?:ANS\.?)?\s*[:\(]\s*([A-D0-9\.\-,\s&]+|BONUS|DROP)\)?(?:$|\s)/i);
        if (ntaAllen) {
          const inner = ntaAllen[1].trim().replace(/\s*&\s*/g, ',').replace(/\s+/g, '').toUpperCase();
          return inner;
        }
        const ntaOnly = s.match(/NTA\s*(?:ANS\.?)?\s*[:\(]\s*([A-D0-9\.\-,\s&]+|BONUS|DROP)\)?(?:$|\s)/i);
        if (ntaOnly) {
          const inner = ntaOnly[1].trim().replace(/\s*&\s*/g, ',').replace(/\s+/g, '').toUpperCase();
          return inner;
        }
        if (/\b(?:or|to)\b/i.test(s)) {
          return s.replace(/\s*\b(or|to)\b\s*/gi, (_, kw) => ` ${kw.toLowerCase()} `).replace(/\s*,\s*/g, ',').trim();
        }
        // Matrix Match string (preserve spaces/semicolons/arrows cleanly!)
        if (/[A-E]\s*(?:->|-)\s*[P-U]/i.test(s) && /;|\b[B-D]\b/.test(s)) {
          const normM = normalizeInlineAnswerValue(s);
          if (normM.answer && !normM.isSubjectiveKey) return normM.answer;
        }
        // Compact unseparated multi-correct (e.g. "ABC", "BCD", "AC" in Allen D-block) -> "A,B,C"
        const noSpace = s.toUpperCase().replace(/\s+/g, '');
        if (/^[A-D]{2,4}$/.test(noSpace) && new Set(noSpace.split('')).size === noSpace.length) {
          return noSpace.split('').join(',');
        }
        // "1 & 3" or "1, 3" -> "1,3"
        if (/^[1-4](?:\s*[,&]\s*[1-4])+$/.test(s)) {
          return s.replace(/\s*[,&]\s*/g, ',');
        }
        return noSpace;
      };

      let activeBookChapter = '';
      let activePooledRaceGroup = '';
      let activePooledRaceLastQ = 0;
      for (const pNum of pageList) {
        if (window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted) break;
        const entriesBeforeThisPage = entries.length;
        pageLoopIdx++;
        if (onProgress) onProgress(pageLoopIdx, pageList.length, false);
        const page = await pdfDoc.getPage(pNum);
        const vp = page.getViewport({ scale: 1.5 });
        const tc = await page.getTextContent();

        const marginChapterAk = typeof window.detectAllenMarginChapter === 'function' ? window.detectAllenMarginChapter(tc) : '';
        const items = [];
        for (const it of tc.items) {
          // Strip Allen diagonal watermark "$//(1" — keep standalone "®" momentarily so Matrix Match arrows like "A ® R, S, T" can be normalized before watermark cleanup!
          const s = (it.str || '').replace(/\$\/\/\(1/g, '').trim();
          if (!s) continue;
          const tx = window.pdfjsLib.Util.transform(vp.transform, it.transform);
          items.push({ str: s, x: tx[4], y: tx[5], w: (it.width || 0) * vp.scale });
        }
        // Scanned image-only (or watermark-only, or image-embedded answer tables like GRP p.94-98) Answer Key page fallback via shared Tesseract.js worker
        const meaningfulAkItems = items.filter((it) => {
          const s = it.str.trim();
          return s && !/^(?:\$\/\/\(1|®|ALLEN|E$|node\d+\\)/i.test(s);
        });
        const pageHasAkOrGroupHdr = meaningfulAkItems.some((it) => /\b(?:ANSWERS?\s*KEY|GRP\s*#|RACE\s*#|DPP\s*#|RCT\s*#)\b/i.test(it.str));
        const hasAnswerLikeTokens = meaningfulAkItems.some((it) => /^(?:Q\.?|A\.?|Ans\.?|[A-D](?:\s*,\s*[A-D])*|\([A-D](?:\s*,\s*[A-D])*\)|[A-D]\s*[-–—>→:]\s*[P-T])/i.test(it.str.trim()));
        const needsImageTableOcr = pageHasAkOrGroupHdr && !hasAnswerLikeTokens && meaningfulAkItems.length < 30;
        let isOcrPage = false;
        if ((meaningfulAkItems.length < 3 || needsImageTableOcr) && enableOcr && !window._efSkipBrowserOcrForCurrentDoc) {
          if (meaningfulAkItems.length < 3) items.length = 0;
          try {
            ocrCount++;
            if (onProgress) onProgress(pageLoopIdx, pageList.length, true);
            if (!onProgress) showToast(`Running offline OCR on scanned Answer Key page ${pNum} (${ocrCount}/${pageList.length})...`, 'info');
            if (!window.Tesseract) {
              await new Promise((resolve, reject) => {
                const sc = document.createElement('script');
                sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
                sc.onload = resolve;
                sc.onerror = reject;
                document.head.appendChild(sc);
              });
            }
            if (window.Tesseract) {
              if (!ocrWorker) {
                ocrWorker = await window.Tesseract.createWorker('eng');
              }
              const ocrVp = page.getViewport({ scale: 2.5 });
              const ocrCanvas = document.createElement('canvas');
              ocrCanvas.width = Math.round(ocrVp.width);
              ocrCanvas.height = Math.round(ocrVp.height * 0.91);
              const ocrCtx = ocrCanvas.getContext('2d');
              ocrCtx.fillStyle = '#ffffff';
              ocrCtx.fillRect(0, 0, ocrCanvas.width, ocrCanvas.height);
              await page.render({ canvasContext: ocrCtx, viewport: ocrVp }).promise;
              // Grayscale + high-contrast binarization for crisp printed answer keys
              const imgData = ocrCtx.getImageData(0, 0, ocrCanvas.width, ocrCanvas.height);
              const d = imgData.data;
              for (let k = 0; k < d.length; k += 4) {
                const gray = d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114;
                const bin = gray < 185 ? 0 : 255;
                d[k] = bin; d[k + 1] = bin; d[k + 2] = bin; d[k + 3] = 255;
              }
              ocrCtx.putImageData(imgData, 0, 0);
              const ocrRes = await ocrWorker.recognize(ocrCanvas);
              const ocrWords = Array.isArray(ocrRes?.data?.words) ? ocrRes.data.words : [];
              const scaleRatio = 1.5 / 2.5;
              let addedWordBoxes = 0;
              for (let wIdx = 0; wIdx < ocrWords.length; wIdx++) {
                const wd = ocrWords[wIdx];
                const rawW = String(wd?.text || '').trim();
                if (!rawW || !wd.bbox) continue;
                let cleanW = rawW
                  .replace(/[\[\{]/g, '(')
                  .replace(/[\]\}]/g, ')')
                  .replace(/[©¢]/g, 'C')
                  .replace(/^\(\s*(?:CO|C0|C\.)\s*\)$/i, '(C)')
                  .replace(/(\b\d{1,3})\s*[,:]\s*(?=\([A-D0-9])/g, '$1. ')
                  .replace(/(\b\d{1,3})\s+\./g, '$1.');
                const nextWdRaw = wIdx + 1 < ocrWords.length ? String(ocrWords[wIdx + 1]?.text || '').trim() : '';
                if (/^\d{1,3}[,:]$/.test(cleanW) && /^[\(\[][A-D0-9]/i.test(nextWdRaw)) {
                  cleanW = cleanW.slice(0, -1) + '.';
                }
                const bx0 = wd.bbox.x0 * scaleRatio;
                const by0 = wd.bbox.y0 * scaleRatio;
                const bw = Math.max(4, (wd.bbox.x1 - wd.bbox.x0) * scaleRatio);
                const mergedQAns = cleanW.match(/^(\d{1,3})([A-D1-4])\)$/);
                if (mergedQAns) {
                  items.push({ str: `${mergedQAns[1]}.`, x: bx0, y: by0, w: Math.max(4, bw * 0.55) });
                  items.push({ str: `(${mergedQAns[2]})`, x: bx0 + bw * 0.55, y: by0, w: Math.max(4, bw * 0.45) });
                  addedWordBoxes += 2;
                  continue;
                }
                items.push({ str: cleanW, x: bx0, y: by0, w: bw });
                addedWordBoxes++;
              }
              if (addedWordBoxes < 8) {
                const rawOcr = String(ocrRes?.data?.text || '');
                const ocrLines = rawOcr
                  .split(/\r?\n/)
                  .map((s) => s
                    .replace(/[\[\{]/g, '(')
                    .replace(/[\]\}]/g, ')')
                    .replace(/\(\s*[©¢]\s*\)/g, '(C)')
                    .replace(/\(\s*(?:CO|C0|©0|C\.)\s*\)/gi, '(C)')
                    .replace(/(\b\d{1,3})\s*[,:]\s*(?=\([A-D0-9])/g, '$1. ')
                    .replace(/(\b\d{1,3})\s+\./g, '$1.')
                    .replace(/\s+/g, ' ')
                    .trim())
                  .filter(Boolean);
                ocrLines.forEach((ln, idx) => {
                  items.push({ str: ln, x: 20, y: 30 + idx * 24, w: 400 });
                });
              }
              isOcrPage = true;
            }
          } catch (ocrErr) {
            console.warn('OCR fallback failed on page', pNum, ocrErr);
          }
        }
        // Column-split awareness: when a Solutions/Key page has 2 distinct side-by-side columns (e.g. worked solutions on left + Q/A grid on right),
        // process Left Column rows then Right Column rows so items at the same Y never merge across the center gutter!
        const akLeftItems = items.filter((it) => it.x < vp.width * 0.48);
        const akRightItems = items.filter((it) => it.x >= vp.width * 0.48);
        const akGutterCrossing = items.filter((it) => it.x < vp.width * 0.46 && (it.x + (it.w || 0)) > vp.width * 0.54 && it.str.length >= 6).length;
        const akHasQGridOrAnsBoth = (akLeftItems.some((it) => /^(?:Q\.?|Que\.?|\d{1,3}\.)$/i.test(it.str)) && akRightItems.some((it) => /^(?:Q\.?|Que\.?|PART-\d|\d{1,3}\.)$/i.test(it.str)))
          || (akLeftItems.some((it) => /^Ans\.?$/i.test(it.str)) && akRightItems.some((it) => /^(?:Q\.?|Que\.?|SECTION|PART-|Ans\.?)$/i.test(it.str)));
        const buildRowsFromItems = (colIts) => {
          const outRows = [];
          const sorted = [...colIts].sort((a, b) => a.y - b.y || a.x - b.x);
          for (const it of sorted) {
            const last = outRows[outRows.length - 1];
            if (last && Math.abs(last.y - it.y) <= 9) last.items.push(it);
            else outRows.push({ y: it.y, items: [it] });
          }
          outRows.forEach((r) => {
            r.items.sort((a, b) => a.x - b.x);
            // Convert matrix arrows (including Allen PageMaker "®" & "↑") BEFORE stripping standalone watermark "®"
            const rawJoined = r.items.map((i) => i.str).join(' ');
            const arrowNorm = normalizeMatrixArrows(rawJoined);
            r.text = arrowNorm.replace(/\s*®\s*/g, ' ').replace(/\s+/g, ' ').trim();
            // Keep normalized items with arrow tokens preserved when sandwiched between [A-E] and [P-U0-9]
            const cleanedItems = [];
            for (let k = 0; k < r.items.length; k++) {
              const cur = r.items[k];
              const cs = String(cur.str || '').trim();
              if (cs === '®' || cs === '↑') {
                const prevS = k > 0 ? String(r.items[k - 1].str || '').trim() : '';
                const nextS = k + 1 < r.items.length ? String(r.items[k + 1].str || '').trim() : '';
                if (/^\(?[A-EP-U0-9ivx]+\)?$/i.test(prevS) && /^\(?[P-U0-9ivx]+/i.test(nextS)) {
                  cleanedItems.push({ ...cur, str: '->' });
                }
                continue;
              }
              const sClean = normalizeMatrixArrows(cs).replace(/\s*®\s*/g, ' ').trim();
              if (sClean) cleanedItems.push({ ...cur, str: sClean });
            }
            r.items = cleanedItems;
          });
          return outRows;
        };
        const fullRowsForColCheck = buildRowsFromItems(items);
        // Never vertically 2-col split a full-width inline Answer Key page (e.g. "28. (2) 29. (3) 30. (2) 31. (4)" or centered "EXERCISE # (ADVANCE)")!
        const hasCenteredExerciseHdr = fullRowsForColCheck.some((r) => Boolean(normalizeSectionName(r.text)) && r.items.length > 0 && r.items[0].x >= vp.width * 0.16 && r.items[0].x <= vp.width * 0.56);
        const horizontalInlineKeyRows = fullRowsForColCheck.filter((r) => {
          const hits = r.text.match(/(?:^|\s)\d{1,3}\.?\s*(?:Ans\.?\s*)?\(\s*(?:[A-D](?:\s*,\s*[A-D])*|\d+)\s*\)/gi) || [];
          return hits.length >= 3;
        }).length;
        const rows = (!hasCenteredExerciseHdr && horizontalInlineKeyRows < 2 && akLeftItems.length >= 8 && akRightItems.length >= 8 && akGutterCrossing <= 2 && akHasQGridOrAnsBoth)
          ? [...buildRowsFromItems(akLeftItems), ...buildRowsFromItems(akRightItems)]
          : fullRowsForColCheck;

        let pageTestGroup = detectPageTestGroup(rows, vp.height) || marginChapterAk || '';
        if (!pageTestGroup && pageToGroupMap && pageToGroupMap.has(pNum)) {
          pageTestGroup = pageToGroupMap.get(pNum);
        }
        if (!pageTestGroup && lastDetectedAkGroup && pNum === lastDetectedAkGroupPage + 1) {
          const mInc = lastDetectedAkGroup.match(/^(.*?)(\d+)$/);
          if (mInc) {
            const nextNum = parseInt(mInc[2], 10) + 1;
            const padLen = mInc[2].length;
            pageTestGroup = mInc[1] + String(nextNum).padStart(padLen, '0');
          } else {
            pageTestGroup = lastDetectedAkGroup;
          }
        }
        if (pageTestGroup) {
          const isExplicitTestBanner = /^(?:RACE|DPP|GRP|RCT|GUIDED\s*REVISION|TEST|PAPER|SET|SHEET)\b/i.test(pageTestGroup);
          const groupChanged = pageTestGroup !== lastDetectedAkGroup;
          const hadPrevGroup = Boolean(lastDetectedAkGroup);
          lastDetectedAkGroup = pageTestGroup;
          lastDetectedAkGroupPage = pNum;
          if (groupChanged && (hadPrevGroup || isExplicitTestBanner)) {
            currentSectionName = '';
            currentSectionIdx = 0;
          }
        }

        // Fast-path 0 (v3.3.44): Column-First Vertical Multi-Column "Q ANS | Q ANS | ..." Table (e.g. Eduniti Top 200/100)
        // Groups tokens per column band & vertical Y-band [prevMidY, nextMidY] so 2-3 line annotated cells,
        // EDUNITI watermarks, Dropped/Bonus notes, ranges (266-267), fractions (5/6), and multi-numeric keys (1,2,4) parse 100%.
        {
          const parseAnnotatedVerticalAnsCell = (raw) => {
            let s = String(raw || '')
              .replace(/\$\/\/\(1|®/g, ' ')
              .replace(/[–—−]/g, '-')
              .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2')
              .replace(/\s+/g, ' ')
              .trim();
            if (!s) return null;
            // 1. Dropped / Bonus (including "Dropped (Correct Answer is 32)" or "Dropped (Correct Answer is 5√3)")
            if (/^(?:drop|dropped|bonus|all|mta|zero\s*marks\s*to\s*all)\b/i.test(s)) {
              return { answer: 'BONUS', isSubjectiveKey: false };
            }
            // 2. "NTA gave 5 (It should be 15)" -> "5 or 15"
            const ntaGaveM = s.match(/^NTA\s+(?:gave|key|ans(?:wer)?)\s*:?\s*(-?\d+(?:\.\d+)?|[A-D])\s*\([^)]*?(-?\d+(?:\.\d+)?|[A-D])\s*\)?/i);
            if (ntaGaveM) {
              return { answer: `${ntaGaveM[1]} or ${ntaGaveM[2]}`, isSubjectiveKey: false };
            }
            // 3. "0.20 (But final answer will be Zero)" -> "0.20 or 0"
            const altParenM = s.match(/^(-?\d+(?:\.\d+)?)\s*\([^)]*\b(?:final\s+answer|should\s+be|correct\s+answer)[^)]*\b(zero|-?\d+(?:\.\d+)?)\b[^)]*\)?/i);
            if (altParenM) {
              const altVal = altParenM[2].toLowerCase() === 'zero' ? '0' : altParenM[2];
              return { answer: altVal !== altParenM[1] ? `${altParenM[1]} or ${altVal}` : altParenM[1], isSubjectiveKey: false };
            }
            // 4. Leading value followed by parenthetical note: "2 (NTA assumed...)", "3 (Exact answer...)", "1 (Although ...)"
            const leadParenM = s.match(/^([A-D](?:\s*,\s*[A-D])*|[1-4](?:\s*,\s*[1-4])+|-?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)\s*\([^)]*\)?\s*$/i);
            if (leadParenM) {
              return { answer: leadParenM[1].replace(/\s+/g, '').toUpperCase(), isSubjectiveKey: false };
            }
            // 5. "Correct Answer is G/20" or "Ans: ..."
            const corrAnsM = s.match(/^(?:correct\s+)?ans(?:wer)?\s*(?:is|:)\s*(.+)$/i);
            if (corrAnsM) {
              const inner = corrAnsM[1].trim();
              if (/^(?:[A-D](?:,[A-D])*|-?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)$/i.test(inner)) {
                return { answer: inner.replace(/\s+/g, '').toUpperCase(), isSubjectiveKey: false };
              }
              return { answer: inner, isSubjectiveKey: true };
            }
            // 6. Hyphenated numerical range: "266-267" or "266 - 267" -> "266 to 267"
            const rangeM = s.match(/^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$/);
            if (rangeM) {
              return { answer: `${rangeM[1]} to ${rangeM[2]}`, isSubjectiveKey: false };
            }
            // 7. Fraction: "5/6" or "5 / 6"
            const fracM = s.match(/^(-?\d+)\s*\/\s*(\d+)$/);
            if (fracM) {
              return { answer: `${fracM[1]}/${fracM[2]}`, isSubjectiveKey: false };
            }
            // 8. Multi-numeric options: "1,2,4" or "1, 2, 4" or "1 & 3"
            const multiNumM = s.match(/^([1-4](?:\s*[,&]\s*[1-4])+)$/);
            if (multiNumM) {
              return { answer: multiNumM[1].replace(/\s*[,&]\s*/g, ','), isSubjectiveKey: false };
            }
            // 9. Standard cleanAnsCell fallback
            const cleaned = cleanAnsCell(s);
            if (!cleaned) return null;
            if (/^(?:[A-D](?:,[A-D])*|[1-4](?:,[1-4])+|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|-?\d+\/\d+|BONUS|DROP)$/i.test(cleaned)) {
              return { answer: cleaned, isSubjectiveKey: false };
            }
            return null;
          };

          const noWmItems = items.filter((it) => !/^EDUNITI$/i.test(String(it.str || '').trim()));
          const fullRows = buildRowsFromItems(noWmItems);
          let hdrRowIdx = -1;
          let colPairs = [];
          for (let ri = 0; ri < Math.min(fullRows.length, 15); ri++) {
            const rIts = fullRows[ri].items;
            const pairs = [];
            for (let k = 0; k + 1 < rIts.length; k++) {
              const t1 = String(rIts[k].str || '').trim();
              const t2 = String(rIts[k + 1].str || '').trim();
              if (/^(?:Q\.?|Q\.?\s*No\.?|Que\.?|S\.?\s*No\.?)$/i.test(t1) && /^(?:ANS\.?|ANSWER|KEY)$/i.test(t2)) {
                pairs.push({
                  qX: rIts[k].x + (rIts[k].w || 0) / 2,
                  ansX: rIts[k + 1].x + (rIts[k + 1].w || 0) / 2
                });
                k++;
              }
            }
            if (pairs.length >= 2) {
              hdrRowIdx = ri;
              colPairs = pairs;
              break;
            }
          }
          if (hdrRowIdx >= 0 && colPairs.length >= 2) {
            const hdrY = fullRows[hdrRowIdx].y;
            let footerY = Infinity;
            for (let ri = hdrRowIdx + 1; ri < fullRows.length; ri++) {
              const rTxt = fullRows[ri].text.trim();
              if (/^(?:\*|Note\s*:|LEARN\s+LIKE|Solution\s+Link|Mohit\s+Goenka|YouTube\s+Channel|CLICK\s+FOR)/i.test(rTxt)) {
                footerY = Math.min(footerY, fullRows[ri].y - 4);
              }
            }
            const vertEntries = [];
            const bounds = colPairs.map((cp, ci) => {
              const leftB = ci === 0 ? 0 : (colPairs[ci - 1].ansX + cp.qX) / 2;
              const rightB = ci === colPairs.length - 1 ? vp.width + 20 : (cp.ansX + colPairs[ci + 1].qX) / 2;
              const qRight = cp.qX + Math.min(34, (cp.ansX - cp.qX) * 0.45);
              return { qX: cp.qX, ansX: cp.ansX, leftB, rightB, qRight };
            });
            const bodyItems = noWmItems.filter((it) => it.y > hdrY + 6 && it.y < footerY);
            for (const b of bounds) {
              const colItems = bodyItems.filter((it) => {
                const cx = it.x + (it.w || 0) / 2;
                return cx >= b.leftB && cx < b.rightB;
              });
              const qCandsRaw = colItems
                .filter((it) => (it.x + (it.w || 0) / 2) <= b.qRight)
                .sort((a, c) => (a.y - c.y) || (a.x - c.x));
              const qAnchors = [];
              const anchorItemSet = new Set();
              for (const it of qCandsRaw) {
                const s = String(it.str || '').trim();
                if (s === '.' && qAnchors.length > 0 && Math.abs(it.y - qAnchors[qAnchors.length - 1].y) <= 6) {
                  qAnchors[qAnchors.length - 1].str += '.';
                  anchorItemSet.add(it);
                  continue;
                }
                const qm = s.match(/^(\d{1,3})\.?$/);
                if (qm) {
                  const qNum = parseInt(qm[1], 10);
                  if (qNum >= 1 && qNum <= 500) {
                    qAnchors.push({ qNum, y: it.y, str: s, item: it });
                    anchorItemSet.add(it);
                  }
                }
              }
              qAnchors.sort((a, c) => a.y - c.y);
              if (qAnchors.length === 0) continue;
              const diffs = [];
              for (let i = 0; i + 1 < qAnchors.length; i++) {
                const d = qAnchors[i + 1].y - qAnchors[i].y;
                if (d > 6) diffs.push(d);
              }
              diffs.sort((a, c) => a - c);
              const medPitch = diffs.length > 0 ? diffs[Math.floor(diffs.length / 2)] : 24;
              const ansItems = colItems.filter((it) => {
                if (anchorItemSet.has(it)) return false;
                const cx = it.x + (it.w || 0) / 2;
                if (String(it.str || '').trim() === '.' && cx <= b.qRight + 4) return false;
                return cx > b.qRight - 6;
              });
              for (let ai = 0; ai < qAnchors.length; ai++) {
                const anc = qAnchors[ai];
                const yTop = ai > 0 ? (qAnchors[ai - 1].y + anc.y) / 2 : Math.max(hdrY + 4, anc.y - medPitch * 0.9);
                const yBot = ai + 1 < qAnchors.length ? (anc.y + qAnchors[ai + 1].y) / 2 : anc.y + medPitch * 1.1;
                const cellToks = ansItems
                  .filter((it) => it.y >= yTop && it.y < yBot)
                  .sort((a, c) => (a.y - c.y) || (a.x - c.x));
                if (cellToks.length === 0) continue;
                const lineGrps = [];
                for (const it of cellToks) {
                  if (lineGrps.length > 0 && Math.abs(it.y - lineGrps[lineGrps.length - 1][0].y) <= 6) {
                    lineGrps[lineGrps.length - 1].push(it);
                  } else {
                    lineGrps.push([it]);
                  }
                }
                const ordered = [];
                for (const lg of lineGrps) {
                  lg.sort((a, c) => a.x - c.x);
                  ordered.push(...lg);
                }
                const rawAns = ordered.map((t) => String(t.str || '').trim()).filter(Boolean).join(' ').trim();
                const parsed = parseAnnotatedVerticalAnsCell(rawAns);
                if (!parsed) continue;
                vertEntries.push({
                  sectionIdx: 0,
                  section: '',
                  testGroup: pageTestGroup || '',
                  qNum: anc.qNum,
                  answer: parsed.answer,
                  isSubjectiveKey: parsed.isSubjectiveKey,
                  solutionPageNum: pNum
                });
              }
            }
            if (vertEntries.length >= 4) {
              vertEntries.sort((a, b) => a.qNum - b.qNum);
              entries.push(...vertEntries);
              continue;
            }
          }
        }

        // Fast-path for horizontal inline Answer Keys (e.g. "RACE # 01 ANSWER-KEY PHYSICS" with "1. Ans. (B) 2. Ans. (A)..." or "1. (C) 2. (A)...")
        // Skip fast-path when inside a multi-exercise module (e.g. EXERCISE # O-1 / S-1 / J-MAIN / J-ADVANCED) so section switches & continuation pages (like p.33) flow through the section-aware loop!
        const hasQueGridRow = rows.some((r) => r.items.some((it) => /^(?:Q\.|Que\.?|Q\s*No\.?)$/i.test(it.str.trim())));
        const hasTopicBannerOnPage = rows.some((r) => /^\(\s*\d{1,2}\s*\)\s+[A-Z][A-Za-z0-9\s\-–—,&\(\)αβa-z]{4,64}$/.test(r.text.trim()) && !/\([A-D]\)/.test(r.text));
        const hasNamedSectionOnPage = rows.some((r) => Boolean(normalizeSectionName(r.text))) || hasTopicBannerOnPage;
        const inExerciseSection = /^(?:EXERCISE-|TOPIC-)/i.test(currentSectionName || '');

        // Fast-path for Bare Horizontal Sequence Grids (e.g. multi-chapter book keys: "STOICHIOMETRY-I & II" + "1 2 3 ... 13" / "D B C ...")
        const bareIntRowCount = rows.filter((r) => isBareConsecutiveIntRow(r.text) && r.text.trim().split(/\s+/).length >= 4).length;
        if (!hasQueGridRow && bareIntRowCount >= 1) {
          let bareParsedOnPage = 0;
          for (let ri = 0; ri < rows.length; ri++) {
            const rowTxt = String(rows[ri].text || '').replace(/\s+/g, ' ').trim();
            if (!rowTxt) continue;
            if (isBareConsecutiveIntRow(rowTxt) && ri + 1 < rows.length) {
              const qNums = rowTxt.split(/\s+/).map((n) => parseInt(n, 10));
              for (let qi = 1; qi < qNums.length; qi++) {
                if (qNums[qi] === qNums[qi - 1]) qNums[qi] = qNums[qi - 1] + 1;
              }
              const qNumItems = rows[ri].items.filter((it) => /^\d{1,3}$/.test(it.str.trim()));
              // Detect SRG-style 3-row mixed numerical + split bracketed matrix block:
              //   row ri+1: "[A-T] [B-R, S] [A-Q] [B-R]"
              //   row ri+2: "2 0 5 1 0 4 5 7"
              //   row ri+3: "[C-P, S] [D-T] [C-P] [D-T]"
              if (ri + 3 < rows.length && /\[A-/i.test(rows[ri + 1].text) && /\[(?:C|D)-/i.test(rows[ri + 3].text) && qNumItems.length === qNums.length) {
                const colCenters = qNumItems.map((it) => it.x + (it.w || 0) / 2);
                const colBuckets = qNums.map(() => []);
                const assignToCol = (xCenter, text) => {
                  let bestK = -1, bestD = Infinity;
                  for (let k = 0; k < colCenters.length; k++) {
                    const d = Math.abs(xCenter - colCenters[k]);
                    if (d < bestD) { bestD = d; bestK = k; }
                  }
                  if (bestK !== -1) colBuckets[bestK].push(text);
                };
                for (const subRow of [rows[ri + 1], rows[ri + 2], rows[ri + 3]]) {
                  // Group bracketed tokens like "[A-T]" or "[B-R, S]" and plain tokens by X
                  const subItems = [...subRow.items].sort((a, b) => a.x - b.x);
                  let curGrp = null;
                  for (const it of subItems) {
                    const st = it.str.trim();
                    if (!st) continue;
                    if (curGrp && !st.startsWith('[') && (curGrp.text.includes('[') && !curGrp.text.includes(']'))) {
                      curGrp.text += ' ' + st;
                      curGrp.x1 = it.x + (it.w || 0);
                      continue;
                    }
                    if (curGrp) assignToCol((curGrp.x0 + curGrp.x1) / 2, curGrp.text);
                    curGrp = { x0: it.x, x1: it.x + (it.w || 0), text: st };
                  }
                  if (curGrp) assignToCol((curGrp.x0 + curGrp.x1) / 2, curGrp.text);
                }
                let stitchedAny = 0;
                for (let k = 0; k < qNums.length; k++) {
                  const combined = colBuckets[k].join(' ').trim();
                  const normVal = normalizeBareGridAnswerToken(combined);
                  if (normVal) {
                    entries.push({
                      sectionIdx: 0,
                      section: '',
                      testGroup: activeBookChapter || pageTestGroup || '',
                      qNum: qNums[k],
                      answer: normVal,
                      isSubjectiveKey: false,
                      solutionPageNum: pNum
                    });
                    bareParsedOnPage++;
                    stitchedAny++;
                  }
                }
                if (stitchedAny >= Math.floor(qNums.length * 0.5)) {
                  ri += 3;
                  continue;
                }
              }
              const ansRow = rows[ri + 1];
              const ansToks = tokenizeBareGridAnswerRow(ansRow.text);
              const normAns = ansToks.map(normalizeBareGridAnswerToken);
              const validCount = normAns.filter(Boolean).length;
              if (validCount >= Math.max(1, Math.floor(qNums.length * 0.5))) {
                const pairLen = Math.min(qNums.length, normAns.length);
                for (let k = 0; k < pairLen; k++) {
                  if (!normAns[k]) continue;
                  entries.push({
                    sectionIdx: 0,
                    section: '',
                    testGroup: activeBookChapter || pageTestGroup || '',
                    qNum: qNums[k],
                    answer: normAns[k],
                    isSubjectiveKey: false,
                    solutionPageNum: pNum
                  });
                  bareParsedOnPage++;
                }
                ri++; // skip consumed answer row
                continue;
              }
            }
            // Detect chapter heading above bare grid blocks (e.g. "STOICHIOMETRY-I & II", "QUALITATIVE ANALYSIS", "p-BLOCK ELEMENTS-I")
            const isBareHeading = rowTxt.length >= 5 && rowTxt.length <= 85
              && /[A-Z]{4,}/.test(rowTxt)
              && !/^(?:CHEMISTRY|PHYSICS|MATHEMATICS|MATHS|ANSWER\s*KEY(?:\s*&\s*SOLUTION)?|SOLUTIONS?)$/i.test(rowTxt)
              && !/^([A-D]{1,4}\s*){3,}$/.test(rowTxt)
              && !/\[A-/i.test(rowTxt)
              && !/bohring|@|node\d+\\/i.test(rowTxt);
            if (isBareHeading) {
              activeBookChapter = normalizePdfKerningText(rowTxt);
            }
          }
          if (bareParsedOnPage > 0) continue;
        }
        // Fast-path A: Multi-column PW-style Answer Key ("Q1 (2)  Q32 (1)" / "Q10 (1)  Q41 (3)")
        if (!hasQueGridRow) {
          const pwAllText = rows.map((r) => r.text).join(' ');
          const pwPairRe = /(?:^|\s)Q\.?\s*(\d{1,3})\s*\(\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?(?:\s+(?:to|or)\s+-?\d+(?:\.\d+)?)?)\s*\)/gi;
          const pwMatches = [];
          let pm;
          while ((pm = pwPairRe.exec(pwAllText)) !== null) {
            const qn = parseInt(pm[1], 10);
            const rawA = pm[2].replace(/\s+/g, ' ').trim().toUpperCase();
            if (qn >= 1 && qn <= 300 && rawA) pwMatches.push({ qNum: qn, rawA });
          }
          if (pwMatches.length >= 4) {
            for (const pmItem of pwMatches) {
              const cleanVal = /^-?0\d+$/.test(pmItem.rawA) ? String(parseInt(pmItem.rawA, 10)) : pmItem.rawA;
              entries.push({
                sectionIdx: 0,
                section: '',
                testGroup: pageTestGroup || '',
                qNum: pmItem.qNum,
                answer: cleanVal,
                isSubjectiveKey: false,
                solutionPageNum: pNum
              });
            }
            continue;
          }
        }

        // Fast-path B: Pooled Multi-Race / Inline Numbered Answer Keys (supports multiple "RACE # XX" / "RACE-XX" blocks per page,
        // cross-page continuations like Chem RACE #13/#20 and Maths RACE #15 PART-II, and asterisk-prefixed "*4. (B)" keys!)
        if (!hasQueGridRow && !hasNamedSectionOnPage && !inExerciseSection) {
          const raceHdrLineRe = /^\s*(?:ANSWER[\s\-]*KEY\s+)?(RACE|DPP|GRP|RCT|GUIDED\s+REVISION|GR)\s*(?:#|No\.?|[-–—:])\s*0*(\d{1,3})\b(?!\s*(?:to|-)\s*\d)/i;
          const headerSkipRe = /(?:ANSWER[\s\-]*KEY|JEE\s*\(Main|NURTURE\s*COURSE|ENTHUSIAST|LEADER\s*COURSE|ALLEN\b|CAREER\s*INSTITUTE|Regular\s*Analysis|HSILGNE|^(?:PHYSICS|CHEMISTRY|MATHEMATICS|MATHS)$|^(?:E-\d+\/ADI|ADI\/E-\d+))/i;
          const footerSkipRe = /^(?:node06\\|\$\/\/\(|®|E$|\d{1,3}E$|PHY\.?\s*\/\s*R\s*#|Join-\s*https?:\/\/|E-\d+\/ADI|ADI\/E-\d+)/i;

          // Check if this page contains multiple RACE/DPP/GRP headers (pooled answer key booklet!)
          const raceHdrCount = rows.filter((r) => raceHdrLineRe.test(r.text.trim())).length;
          if (raceHdrCount >= 2 || (activePooledRaceGroup && raceHdrCount >= 1)) {
            const segments = [];
            let curSeg = { group: activePooledRaceGroup || pageTestGroup || '', startQ: activePooledRaceLastQ > 0 ? activePooledRaceLastQ + 1 : 1, lines: [] };
            for (const r of rows) {
              const t = r.text.trim();
              if (!t || footerSkipRe.test(t) || (r.y <= vp.height * 0.14 && headerSkipRe.test(t))) continue;
              const rm = t.match(raceHdrLineRe);
              if (rm) {
                if (curSeg.lines.length > 0 && curSeg.group) segments.push(curSeg);
                const nextGrp = normalizeTestGroupLabel(rm[1], rm[2]);
                curSeg = { group: nextGrp, startQ: 1, lines: [] };
                // Keep any trailing answer tokens on the same line after the race header
                const rest = t.slice(rm[0].length).replace(/^(?:PHYSICS|CHEMISTRY|MATHEMATICS|MATHS|\s)+/i, '').trim();
                if (rest && /^\*?1\./.test(rest)) curSeg.lines.push(rest);
                continue;
              }
              if (/^PART\s*[-–—:]?\s*(?:I|II|III|1|2)\b/i.test(t)) {
                if (curSeg.lines.length > 0) segments.push(curSeg);
                curSeg = { group: curSeg.group, startQ: 1, lines: [] };
                continue;
              }
              curSeg.lines.push(t);
            }
            if (curSeg.lines.length > 0 && curSeg.group) segments.push(curSeg);

            let pooledAdded = 0;
            for (const seg of segments) {
              const segText = seg.lines.join(' ').replace(/[\x00-\x1F]+/g, ' ').replace(/(\b\d{1,3})\s+\./g, '$1.').replace(/\s+/g, ' ').trim();
              const segMarkers = [];
              const segMkRe = /(?:^|\s|(?<=\))|(?<=[A-Za-z]))\*?(\d{1,3})(?:\.(?=\s|$|\(|[A-D])|\s+(?=(?:Ans\.?\s*)?\([A-D0-9]))/gi;
              let sm;
              while ((sm = segMkRe.exec(segText)) !== null) {
                const qn = parseInt(sm[1], 10);
                const exp = segMarkers.length === 0 ? seg.startQ : segMarkers[segMarkers.length - 1].qNum + 1;
                const firstOk = segMarkers.length === 0 && (qn === 1 || (seg.startQ > 1 && qn >= seg.startQ - 1 && qn <= seg.startQ + 5));
                const nextOk = segMarkers.length > 0 && qn >= exp && qn <= exp + 4;
                if (qn >= 1 && qn <= 200 && (firstOk || nextOk)) {
                  segMarkers.push({ qNum: qn, start: sm.index, end: sm.index + sm[0].length });
                }
              }
              for (let k = 0; k < segMarkers.length; k++) {
                const endPos = k + 1 < segMarkers.length ? segMarkers[k + 1].start : segText.length;
                const rawVal = segText.slice(segMarkers[k].end, endPos).replace(/\s*(?:ANSWER[\s\-]*KEY|ENTHUSIAST|LEADER\s+COURSE|NURTURE\s+COURSE|SCORE[\s\-]*ADVANCED|ALLEN\s+CAREER)[\s\S]*$/i, '').trim();
                const parsed = normalizeInlineAnswerValue(rawVal);
                if (parsed.answer) {
                  entries.push({
                    sectionIdx: 0,
                    section: '',
                    testGroup: seg.group,
                    qNum: segMarkers[k].qNum,
                    answer: parsed.answer,
                    isSubjectiveKey: parsed.isSubjectiveKey,
                    solutionPageNum: pNum
                  });
                  pooledAdded++;
                }
              }
              if (seg.group) {
                activePooledRaceGroup = seg.group;
                activePooledRaceLastQ = segMarkers.length > 0 ? segMarkers[segMarkers.length - 1].qNum : 0;
              }
            }
            if (pooledAdded > 0) continue;
          }

          // Re-cluster inline items with a wider 16px Y-band so superscripts/denominators stay on their own row
          const inlineRows = [];
          for (const it of items) {
            const last = inlineRows[inlineRows.length - 1];
            if (last && Math.abs(last.y - it.y) <= 16) last.items.push(it);
            else inlineRows.push({ y: it.y, items: [it] });
          }
          inlineRows.forEach((r) => {
            r.items.sort((a, b) => a.x - b.x);
            r.text = r.items.map((i) => i.str).join(' ');
          });
          const bodyLines = inlineRows
            .filter((r) => {
              const t = r.text.trim();
              if (!t || footerSkipRe.test(t)) return false;
              if ((isOcrPage || r.y <= vp.height * 0.28) && (headerSkipRe.test(t) || raceHdrLineRe.test(t)) && !/(?:^|\s)\*?1\s*\.\s*(?:Ans\.?\s*)?\(?[A-D0-9]/i.test(t)) return false;
              return true;
            })
            .map((r) => r.text.trim());
          const bodyText = bodyLines
            .join(' ')
            .replace(/[\x00-\x1F]+/g, ' ')
            .replace(/(\b\d{1,3})\s+\./g, '$1.')
            .replace(/\b(\d{1,2})\.\d(?=\s*\([A-D])/gi, '$1. ')
            .replace(/\s+/g, ' ')
            .trim();
          const seqMarkers = [];
          const mkRe = /(?:^|\s|(?<=\))|(?<=[A-Za-z]))\*?(\d{1,3})(?:\.(?=\s|$|\(|[A-D]|-?\d|Scan\s*QR)|\s+(?=(?:Ans\.?\s*)?\([A-D0-9]))/gi;
          let mm;
          while ((mm = mkRe.exec(bodyText)) !== null) {
            const qn = parseInt(mm[1], 10);
            const exp = seqMarkers.length === 0 ? 1 : seqMarkers[seqMarkers.length - 1].qNum + 1;
            // For compact no-space numerical keys like "84.8" or "85.2000", require exact next sequential qNum (qn === exp)
            // so decimal answers like "4.50" or "0.25" inside a value never split falsely!
            const nextChar = bodyText[mm.index + mm[0].length] || '';
            const isNoSpaceDigitAfterDot = mm[0].endsWith('.') && /[-\d]/.test(nextChar);
            const ok = seqMarkers.length === 0
              ? qn === 1
              : (isNoSpaceDigitAfterDot ? qn === exp : (qn >= exp && qn <= exp + 2));
            if (qn >= 1 && qn <= 300 && ok) {
              seqMarkers.push({ qNum: qn, start: mm.index, end: mm.index + mm[0].length });
            }
          }
          if (seqMarkers.length >= 2) {
            for (let k = 0; k < seqMarkers.length; k++) {
              const endPos = k + 1 < seqMarkers.length ? seqMarkers[k + 1].start : bodyText.length;
              const rawVal = bodyText.slice(seqMarkers[k].end, endPos).replace(/\s*(?:ANSWER[\s\-]*KEY|GUIDED\s+REVISION|ENTHUSIAST|LEADER\s+COURSE|NURTURE\s+COURSE|SCORE[\s\-]*ADVANCED|ALLEN\s+CAREER|For\s+numerical\s+answers|Keep\s+practising\s+on|Numerical\b|MCQ\s*\()[\s\S]*$/i, '').trim();
              if (/^Scan\s*QR$/i.test(rawVal)) continue;
              const parsed = normalizeInlineAnswerValue(rawVal);
              if (parsed.answer) {
                entries.push({
                  sectionIdx: 0,
                  section: '',
                  testGroup: pageTestGroup,
                  qNum: seqMarkers[k].qNum,
                  answer: parsed.answer,
                  isSubjectiveKey: parsed.isSubjectiveKey,
                  solutionPageNum: pNum
                });
              }
            }
            continue;
          }
        }

        const detectSection = (txt) => {
          if (/^\s*Do\s+yourself\b/i.test(String(txt || '').trim())) {
            currentSectionName = 'DO-YOURSELF';
            return true;
          }
          const pSubj = detectPartSubjectFromLine(txt);
          if (pSubj) {
            currentPartSubject = pSubj;
            return true;
          }
          const norm = normalizeSectionName(txt);
          if (norm) {
            if (!seenSections.includes(norm)) seenSections.push(norm);
            currentSectionIdx = seenSections.indexOf(norm);
            currentSectionName = norm;
            return true;
          } else if (/integer\s*type|numerical\s*(?:value|type)/i.test(txt)) {
            if (!seenSections.includes('INTEGER')) seenSections.push('INTEGER');
            currentSectionIdx = seenSections.indexOf('INTEGER');
            currentSectionName = 'INTEGER';
            return true;
          }
          return false;
        };

        let lastSubjectiveQNum = 0;
        // Helper to flush inline subjective answer key rows using 2D bounding boxes (preserves stacked fractions, m/s², AND crops crisp visual snippets!)
        const parseInlineSubjectiveRows = async (startIdx, prevLastQNum = 0) => {
          const allSubItems = [];
          let endIdx = startIdx;
          const footerNoiseRe = /^(?:node06\\|\$\/\/\(|ALLEN|®|E$|\d{1,3}E$)/i;
          const headerY = startIdx > 0 ? rows[startIdx - 1].y : 0;
          for (let r = startIdx; r < rows.length; r++) {
            const rt = rows[r].text.trim();
            if (r > startIdx && (normalizeSectionName(rt) || /^(?:Q\.?|Que\.?|Q\s*No\.?)$/i.test(rows[r].items[0]?.str || ''))) {
              break;
            }
            endIdx = r;
            if (!rt || footerNoiseRe.test(rt)) continue;
            for (const it of rows[r].items) {
              if (footerNoiseRe.test(it.str)) continue;
              allSubItems.push(it);
            }
          }

          // Render page once to crop crisp visual answer snippets for math-heavy subjective keys
          let pageCanvas = null;
          try {
            pageCanvas = document.createElement('canvas');
            pageCanvas.width = Math.ceil(vp.width);
            pageCanvas.height = Math.ceil(vp.height);
            const pCtx = pageCanvas.getContext('2d');
            pCtx.fillStyle = '#ffffff';
            pCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
            await page.render({ canvasContext: pCtx, viewport: vp }).promise;
          } catch { pageCanvas = null; }

          // Find sequential numbered markers "1.", "2.", ..., "60." (handles continuation pages starting at e.g. 41. AND multiple markers packed in one text run like "1. 80 2. 3 3. 3")
          const sortedForMarkers = [...allSubItems].sort((a, b) => a.y - b.y || a.x - b.x);
          const markers = [];
          for (const it of sortedForMarkers) {
            const multiHits = Array.from(it.str.matchAll(/(?:^|\s)(?:Q\.\s*(\d{1,3})\.?|(\d{1,3})\.)(?=\s|$)/gi));
            if (multiHits.length >= 2) {
              const totalLen = Math.max(1, it.str.length);
              for (let mi = 0; mi < multiHits.length; mi++) {
                const mh = multiHits[mi];
                const qn = parseInt(mh[1] || mh[2], 10);
                const expectedNext = markers.length === 0 ? (prevLastQNum > 0 ? prevLastQNum + 1 : 1) : markers[markers.length - 1].qNum + 1;
                const firstOk = markers.length === 0 && (prevLastQNum > 0 ? (qn >= Math.max(1, prevLastQNum - 1) && qn <= prevLastQNum + 40) : qn <= 25);
                const nextOk = markers.length > 0 && qn >= expectedNext && qn <= expectedNext + 18;
                if (qn >= 1 && qn <= 200 && (firstOk || nextOk)) {
                  const valStart = mh.index + mh[0].length;
                  const valEnd = mi + 1 < multiHits.length ? multiHits[mi + 1].index : it.str.length;
                  const fracX = it.x + (mh.index / totalLen) * (it.w || 80);
                  markers.push({ qNum: qn, x: fracX, y: it.y, inlineRest: it.str.slice(valStart, valEnd).trim() });
                }
              }
              continue;
            }
            const m = it.str.match(/^(?:Q\.\s*(\d{1,3})\.?|(\d{1,3})\.)$/i);
            const mInline = !m && it.str.match(/^(?:Q\.\s*(\d{1,3})\.?|(\d{1,3})\.)\s+(.+)$/i);
            if (m || mInline) {
              const qn = parseInt((m ? (m[1] || m[2]) : (mInline[1] || mInline[2])), 10);
              const expectedNext = markers.length === 0 ? (prevLastQNum > 0 ? prevLastQNum + 1 : 1) : markers[markers.length - 1].qNum + 1;
              const firstOk = markers.length === 0 && (prevLastQNum > 0 ? (qn >= Math.max(1, prevLastQNum - 1) && qn <= prevLastQNum + 40) : qn <= 25);
              const nextOk = markers.length > 0 && qn >= expectedNext && qn <= expectedNext + 18;
              if (qn >= 1 && qn <= 200 && (firstOk || nextOk)) {
                markers.push({ qNum: qn, x: it.x, y: it.y, inlineRest: mInline ? mInline[3] : '' });
              }
            }
          }
          if (markers.length > 0) lastSubjectiveQNum = markers[markers.length - 1].qNum;
          if (markers.length === 0) return endIdx;

          // Group markers into visual horizontal bands (markers within 14px Y belong to the same row band)
          const bands = [];
          for (const mk of markers) {
            const lastB = bands[bands.length - 1];
            if (lastB && Math.abs(lastB.y - mk.y) <= 14) {
              lastB.markers.push(mk);
            } else {
              bands.push({ y: mk.y, markers: [mk] });
            }
          }
          bands.forEach((b) => b.markers.sort((a, c) => a.x - c.x));

          const formatMathBox = (boxItems, baseY, inlineRest) => {
            const sorted = [...boxItems].sort((a, b) => a.x - b.x || a.y - b.y);
            // Cluster items into vertical x-columns so stacked fractions (numerator above baseY, denominator below baseY) combine cleanly
            const cols = [];
            for (const it of sorted) {
              const prevC = cols[cols.length - 1];
              if (prevC && Math.abs(it.x - prevC.maxX) <= 14 && ((it.y < baseY - 5 && prevC.hasBelow) || (it.y > baseY + 5 && prevC.hasAbove) || (Math.abs(it.x - prevC.minX) <= 16 && Math.abs(it.y - prevC.lastY) >= 7))) {
                prevC.items.push(it);
                prevC.minX = Math.min(prevC.minX, it.x);
                prevC.maxX = Math.max(prevC.maxX, it.x);
                prevC.lastY = it.y;
                if (it.y < baseY - 5) prevC.hasAbove = true;
                if (it.y > baseY + 5) prevC.hasBelow = true;
              } else {
                cols.push({
                  items: [it],
                  minX: it.x,
                  maxX: it.x,
                  lastY: it.y,
                  hasAbove: it.y < baseY - 5,
                  hasBelow: it.y > baseY + 5
                });
              }
            }
            const out = [];
            if (inlineRest) out.push(inlineRest);
            for (const col of cols) {
              if (col.hasAbove && col.hasBelow) {
                const above = col.items.filter((i) => i.y < baseY - 2).sort((a, b) => a.x - b.x).map((i) => i.str).join('');
                const below = col.items.filter((i) => i.y >= baseY - 2).sort((a, b) => a.x - b.x).map((i) => i.str).join('');
                if (above && below) {
                  out.push(`${above}/${below}`);
                  continue;
                }
              }
              for (const it of col.items.sort((a, b) => a.x - b.x)) {
                const s = it.str;
                // Superscript formatting (e.g. m/s + raised "2" -> m/s²)
                if (it.y < baseY - 3 && /^[0-9\-]+$/.test(s) && out.length > 0) {
                  const supMap = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
                  const sup = s.split('').map((ch) => supMap[ch] || ch).join('');
                  out[out.length - 1] = out[out.length - 1] + sup;
                } else if (it.y > baseY + 2 && /^[0-9A-Za-z]{1,3}$/.test(s) && out.length > 0 && /[A-Za-z]$/.test(out[out.length - 1])) {
                  // Subscript attachment (e.g. m + 1 -> m1, a + A -> aA, v + 0 -> v0)
                  out[out.length - 1] = out[out.length - 1] + s;
                } else {
                  out.push(s);
                }
              }
            }
            return out.join(' ')
              .replace(/\bm\/s\s*2\b/gi, 'm/s²')
              .replace(/\bm\s*s\s*-\s*2\b/gi, 'm s⁻²')
              .replace(/\b(sin|cos|tan|cot)\s*q\b/gi, '$1θ')
              .replace(/\s+([,;:])/g, '$1')
              .replace(/\s+/g, ' ')
              .trim();
          };

          for (let bIdx = 0; bIdx < bands.length; bIdx++) {
            const band = bands[bIdx];
            const prevBand = bIdx > 0 ? bands[bIdx - 1] : null;
            const nextBand = bIdx + 1 < bands.length ? bands[bIdx + 1] : null;
            const bandTopY = prevBand ? Math.max(headerY + 6, (prevBand.y + band.y) / 2) : Math.max(headerY + 6, band.y - 26);
            const bandBotY = nextBand ? (band.y + nextBand.y) / 2 : Math.min(vp.height - 10, band.y + 30);

            for (let mIdx = 0; mIdx < band.markers.length; mIdx++) {
              const curM = band.markers[mIdx];
              const nextM = band.markers[mIdx + 1];
              const xMin = curM.x + 10;
              const xMax = nextM ? nextM.x - 6 : vp.width * 0.96;

              const boxItems = allSubItems.filter((it) => {
                if (it.y < bandTopY || it.y > bandBotY) return false;
                if (it.x < xMin || it.x > xMax) return false;
                if (it.x === curM.x && it.y === curM.y) return false;
                return true;
              });

              const ansText = formatMathBox(boxItems, curM.y, curM.inlineRest);
              let answerImageDataUrl = '';
              if (pageCanvas) {
                const cropL = Math.max(0.01, (curM.x - 4) / vp.width);
                const cropR = Math.min(0.99, (xMax + 4) / vp.width);
                const cropT = Math.max(0.01, bandTopY / vp.height);
                const cropB = Math.min(0.99, bandBotY / vp.height);
                if (cropR - cropL > 0.03 && cropB - cropT > 0.01) {
                  answerImageDataUrl = cropCanvasNormalized(pageCanvas, { l: cropL, r: cropR, t: cropT, b: cropB }) || '';
                }
              }

              if (ansText || answerImageDataUrl) {
                entries.push({
                  sectionIdx: currentSectionIdx,
                  section: currentSectionName,
                  testGroup: pageTestGroup || '',
                  qNum: curM.qNum,
                  answer: ansText || '(See Answer Key Snippet)',
                  answerKeyImageDataUrl: answerImageDataUrl,
                  isSubjectiveKey: true,
                  solutionPageNum: pNum
                });
              }
            }
          }
          return endIdx;
        };

        let lastEmittedBatch = null;
        let handledContinuationSubj = false;
        let inAkSolBlock = false;
        let lastRowSeqQNum = 0;
        const detectSubTopicSection = (txt) => {
          const t = String(txt || '').trim();
          // Support numbered multi-topic banners (e.g. Name rxn.pdf: "(1) CANNIZARO REACTION" ... "(7) Beayer villiger oxidation")
          if (!/^EXERCISE-/i.test(currentSectionName || '') || /^TOPIC-\d+$/i.test(currentSectionName || '')) {
            const tm = t.match(/^\(\s*(\d{1,2})\s*\)\s+([A-Za-z][A-Za-z0-9\s\-–—,&\(\)αβa-z]{4,64})$/);
            if (tm && !/\([A-D]\)/i.test(t) && !/->|→|;|=|\b(?:is|are|was|were|find|which|what|the\s+product)\b/i.test(t)) {
              const tn = `TOPIC-${tm[1]}`;
              if (!seenSections.includes(tn)) seenSections.push(tn);
              currentSectionIdx = seenSections.indexOf(tn);
              currentSectionName = tn;
              inAkSolBlock = false;
              lastRowSeqQNum = 0;
              return true;
            }
          }
          return false;
        };
        const isObjectiveOrMatrixInlineAhead = (startIdx) => {
          const slice = rows.slice(startIdx, Math.min(rows.length, startIdx + 10));
          return slice.some((r) => {
            const t = String(r.text || '').trim();
            if (/^Sol(?:ution)?\.?\s/i.test(t)) return true;
            if (/\([A-E]\)\s*(?:->|→|[-–—:])\s*[P-U]/i.test(t)) return true;
            if (/(?:^|\s)\d{1,3}\.?\s*(?:(?:Ans|Allen|NTA)\.?\s*)?\(\s*(?:[A-D](?:\s*,\s*[A-D])*|[1-4](?:\s*[,&]\s*[1-4])*|-?\d+(?:\.\d+)?|BONUS|DROP)\s*\)/i.test(t)) return true;
            if (/^\d{1,3}\.\s*(?:[A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?)\b/i.test(t) && /(?:^|\s)\d{1,3}\.\s*(?:[A-D]|-?\d+)/i.test(t.replace(/^\d{1,3}\./, ''))) return true;
            if (/\b(?:Single|Multiple|Comprehension|Matrix\s+Match|Subjective)\s+Type\s*:/i.test(t)) return true;
            return false;
          });
        };
        for (let i = 0; i < rows.length; i++) {
          if (!handledContinuationSubj && /^EXERCISE-S(?:-\d+)?$/i.test(currentSectionName || '')) {
            const rtTrim = rows[i].text.trim();
            if (normalizeSectionName(rtTrim) || /^(?:Q\.|Que\.?|Q\s*No\.?)\b/i.test(rtTrim) || isObjectiveOrMatrixInlineAhead(i)) {
              handledContinuationSubj = true;
            } else if (/^(?:Q\.\s*\d{1,3}|\d{1,3}\.)\s*\S/i.test(rtTrim) && !/^\d{1,3}E$/i.test(rtTrim)) {
              handledContinuationSubj = true;
              i = await parseInlineSubjectiveRows(i, lastSubjectiveQNum);
              continue;
            }
          }
          const rText = rows[i].text;
          let combinedSecText = rText;
          let consumedNextSubLine = false;
          // Handle wrapped two-line section headers: "SECTION-I" on row i followed by "(iii)" on row i+1
          if (i + 1 < rows.length && /^(?:SECTION|PART)\b\s*[-–—:]?\s*(?:[IVX]+|\d+)\s*$/i.test(rText.trim()) && /^\(\s*(?:[ivx]+|\d+)\s*\)$/i.test(rows[i + 1].text.trim())) {
            combinedSecText = `${rText.trim()} ${rows[i + 1].text.trim()}`;
            consumedNextSubLine = true;
          }
          // Update active inline race group when a bottom-of-page lagged box appears (e.g. Maths Race 01-55: "RACE # 14 MATHEMATICS" right above "Q. 1 2 3...")
          const inlineBoxRaceM = combinedSecText.trim().match(/^(RACE|DPP|GRP|RCT|GUIDED\s+REVISION|GR)\s*(?:#|No\.?|[-–—:])\s*0*(\d{1,3})\b(?!\s*(?:to|-)\s*\d)/i);
          if (inlineBoxRaceM) {
            pageTestGroup = normalizeTestGroupLabel(inlineBoxRaceM[1], inlineBoxRaceM[2]);
            currentSectionName = '';
            currentSectionIdx = 0;
            inAkSolBlock = false;
            lastRowSeqQNum = 0;
            continue;
          }
          const switched = detectSection(combinedSecText) || detectSubTopicSection(combinedSecText);
          if (switched) {
            inAkSolBlock = false;
            lastRowSeqQNum = 0;
            // Clear stale matrix/bare state cleanly
          }
          if (consumedNextSubLine) { i++; continue; }

          // Retroactive merged left-column section label placed vertically BELOW Q. 1..10 / A. (e.g. GRP "SECTION-I (i)" centered between rows 1..10 and 11..20)
          if (switched && lastEmittedBatch && lastEmittedBatch.entries.length > 0) {
            const normSwitched = normalizeSectionName(combinedSecText);
            const batchSec = normalizeSectionName(lastEmittedBatch.section || '');
            const isLeftOnly = rows[i].items.length > 0 && rows[i].items.every((it) => it.x < lastEmittedBatch.leftColEdgeX);
            if (isLeftOnly && Math.abs(rows[i].y - lastEmittedBatch.ansY) <= 55 && normSwitched && /\([^)]+\)$/.test(normSwitched) && (!batchSec || batchSec === normSwitched.replace(/\s*\([^)]+\)$/, ''))) {
              for (const be of lastEmittedBatch.entries) {
                be.section = normSwitched;
                be.sectionIdx = currentSectionIdx;
              }
              lastEmittedBatch = null;
              continue;
            }
          }

          // If we are inside EXERCISE-S / EXERCISE-O / EXERCISE-JM / EXERCISE-JA and the next rows are pure formula/text inline answers
          // (NO Que./Ans. grid, NO objective MCQs, NO Matrix Match arrows, NO Sol. derivations), delegate to parseInlineSubjectiveRows.
          if (switched && /^EXERCISE-(?:S|O|JM|JA)(?:-\d+)?$/i.test(currentSectionName || '')) {
            const hasGridAhead = rows.slice(i + 1, i + 4).some((r) => {
              const firstTok = String(r.items[0]?.str || '').trim();
              const numToks = r.items.filter((it) => /^\d{1,3}$/.test(String(it.str || '').trim())).length;
              return (/^(?:Q\.|Que\.?|Q\s*No\.?)$/i.test(firstTok) && numToks >= 2)
                || /^(?:Q\.|Que\.?)\s+\d{1,3}\s+\d{1,3}/i.test(r.text.trim());
            });
            const hasNumberedInlineAhead = rows.slice(i + 1, i + 4).some((r) => /^(?:Q\.\s*1\b|1\.\s+\S)/i.test(r.text.trim()));
            const hasObjOrMatrix = isObjectiveOrMatrixInlineAhead(i + 1);
            if (!hasGridAhead && !hasObjOrMatrix && (/^EXERCISE-S(?:-\d+)?$/i.test(currentSectionName) || hasNumberedInlineAhead)) {
              const beforeLen = entries.length;
              lastSubjectiveQNum = 0;
              i = await parseInlineSubjectiveRows(i + 1, 0);
              if (!/^EXERCISE-S(?:-\d+)?$/i.test(currentSectionName)) {
                for (let ei = beforeLen; ei < entries.length; ei++) entries[ei].isSubjectiveKey = false;
              }
              continue;
            }
          }

          // Matrix Match sub-table: supports single ABCD, dual side-by-side ABCDABCD (e.g. Q71 & Q72), and mixed "Que. 73 A B C D" rows
          const abcdItems = rows[i].items.filter((it) => /^\(?\s*[A-D]\s*\)?$/i.test(it.str.trim()));
          const abcdSeq = abcdItems.map((it) => it.str.replace(/[\(\)\s]/g, '').toUpperCase()).join('');
          if (!switched && (abcdSeq === 'ABCD' || abcdSeq === 'ABCDABCD') && i + 1 < rows.length) {
            const valRow = rows[i + 1];
            const valToks = valRow.items.filter((it) => /^[P-T](?:\s*,\s*[P-T])*$/i.test(it.str.trim()));
            const matrixCount = abcdSeq === 'ABCDABCD' ? 2 : 1;
            if (valToks.length >= 4 * matrixCount) {
              const firstAbcdX = abcdItems[0].x;
              // If there is a regular MCQ column BEFORE the first A B C D header (e.g. "Que. 73 A B C D" / "Ans. C P,Q R S T"), emit that MCQ too!
              const preMcqQs = rows[i].items.filter((it) => it.x < firstAbcdX - 4 && /^\d{1,3}$/.test(it.str.trim()));
              if (preMcqQs.length >= 1) {
                const preAnsToks = valRow.items.filter((it) => it.x < firstAbcdX - 4 && !/^(A\.|Ans\.?|Answer\.?)$/i.test(it.str.trim()));
                for (const pq of preMcqQs) {
                  const pqCx = pq.x + (pq.w || 0) / 2;
                  let bestPre = null, bestD = Infinity;
                  for (const pa of preAnsToks) {
                    const d = Math.abs((pa.x + (pa.w || 0) / 2) - pqCx);
                    if (d < bestD && d <= 45) { bestD = d; bestPre = pa; }
                  }
                  if (bestPre && /^[A-E](?:\s*,\s*[A-E])*$|^-?\d+(?:\.\d+)?$/i.test(bestPre.str.trim())) {
                    entries.push({
                      sectionIdx: currentSectionIdx,
                      section: currentSectionName,
                      partSubject: currentPartSubject,
                      sectionPos: nextPartSecPos(currentPartSubject, currentSectionName),
                      testGroup: pageTestGroup,
                      qNum: parseInt(pq.str.trim(), 10),
                      answer: bestPre.str.trim().toUpperCase().replace(/\s+/g, ''),
                      solutionPageNum: pNum
                    });
                  }
                }
              }

              const findQNumInRow = (rObj, minX = -Infinity) => {
                if (!rObj) return [];
                const found = [];
                for (const it2 of rObj.items) {
                  if (it2.x < minX) continue;
                  const s2 = it2.str.trim();
                  const mQ = s2.match(/^(?:Q\.?|Que\.?)\s*(\d{1,3})$/i);
                  if (mQ) { found.push(parseInt(mQ[1], 10)); continue; }
                  const mBare = s2.match(/^(\d{1,3})$/);
                  if (mBare) { found.push(parseInt(mBare[1], 10)); continue; }
                  const mGlued = s2.match(/^[P-T](\d{1,3})$/i);
                  if (mGlued) found.push(parseInt(mGlued[1], 10));
                }
                return found;
              };
              const minMatX = preMcqQs.length > 0 ? (firstAbcdX - 24) : -Infinity;
              let matQNums = findQNumInRow(rows[i], minMatX);
              let consumedEnd = i + 1;
              if (matQNums.length < matrixCount) {
                const r1Qs = findQNumInRow(rows[i + 1], minMatX);
                if (r1Qs.length > matQNums.length) matQNums = r1Qs;
              }
              if (matQNums.length < matrixCount && i + 2 < rows.length) {
                const belowQs = findQNumInRow(rows[i + 2], -Infinity);
                if (belowQs.length >= matrixCount && Math.abs(rows[i + 2].y - valRow.y) <= 38) {
                  matQNums = belowQs;
                  consumedEnd = i + 2;
                }
              }
              if (matQNums.length < matrixCount && i - 1 >= 0) {
                const aboveQs = findQNumInRow(rows[i - 1], -Infinity);
                if (aboveQs.length >= matrixCount && Math.abs(rows[i].y - rows[i - 1].y) <= 38) matQNums = aboveQs;
              }
              if (matQNums.length >= 1) {
                const countToEmit = Math.min(matrixCount, matQNums.length);
                for (let mc = 0; mc < countToEmit; mc++) {
                  const baseIdx = mc * 4;
                  const pairStr = ['A', 'B', 'C', 'D'].map((ltr, idx2) => `${ltr}->${valToks[baseIdx + idx2].str.trim().toUpperCase().replace(/\s+/g, '')}`).join('; ');
                  entries.push({
                    sectionIdx: currentSectionIdx,
                    section: currentSectionName,
                    partSubject: currentPartSubject,
                    sectionPos: nextPartSecPos(currentPartSubject, currentSectionName),
                    testGroup: pageTestGroup,
                    qNum: matQNums[mc],
                    answer: pairStr,
                    solutionPageNum: pNum
                  });
                }
                i = consumedEnd;
                continue;
              }
            }
          }

          // Inline numbered keys on any row (handles MCQ, multi-correct, numeric, Matrix Match arrows, Allen/NTA labels, no-space dots like "21.(D)", missing dots like "20 (C)", and mixed subjective lines!)
          if (!switched && !/^(?:Q\.|Que\.?|Q\s*No\.?|A\.|Ans\.?|Answer\.?)\b/i.test(rText.trim())) {
            const trimmedR = rText.trim().replace(/(\b\d{1,3})\.\s+\.(?=\s*\()/g, '$1. ');
            // Skip Solution derivation blocks cleanly until the next valid key line (never mistake diagram/ring digits inside Sol. for answers!)
            if (/^(?:Sol(?:ution)?\.?(?:\s|$|:)|Explanation\s*:)/i.test(trimmedR)) {
              inAkSolBlock = true;
              continue;
            }
            // Also handle "Allen Ans. (BONUS)" on the line right after "30. NTA (2)" -> upgrade previous entry to BONUS!
            const allenOverrideM = trimmedR.match(/^Allen\s+(?:Ans(?:wer)?\.?)?\s*\(\s*(BONUS|DROP|[A-D](?:\s*,\s*[A-D])*|[1-4](?:\s*[,&]\s*[1-4])*)\s*\)/i);
            if (allenOverrideM && entries.length > 0 && entries[entries.length - 1].section === currentSectionName) {
              entries[entries.length - 1].answer = cleanAnsCell(allenOverrideM[1]);
              inAkSolBlock = false;
              continue;
            }
            // Skip non-key continuation lines inside a Sol. block (require left-margin X and valid key syntax to exit Sol.!)
            const firstItemX = rows[i].items[0]?.x ?? 0;
            const looksLikeKeyStart = firstItemX <= vp.width * 0.22 && /^\d{1,3}(?:\s*\.|\s+(?:Ans\.?|Allen|NTA|\())/i.test(trimmedR)
              && !/^\d{1,3}\s+(?:m|cm|mm|kg|g|mol|gm|ml|L|K|°C|sec|atm|bar|J|kJ|cal|V|A|W|Hz|nm|pm)\b/i.test(trimmedR);
            if (inAkSolBlock) {
              if (!looksLikeKeyStart) continue;
              // Guard against numbered steps like "1. NBS / h μ" or "2. H O" inside a Sol. diagram
              const qStartM = trimmedR.match(/^(\d{1,3})\s*\.?\s*(?:Ans\.?\s*|Allen\s*(?:Ans\.?)?\s*|NTA\s*(?:Ans\.?)?\s*)?\(\s*([A-D](?:\s*,\s*[A-D])*|[1-4](?:\s*[,&]\s*[1-4])*|-?\d+(?:\.\d+)?(?:\s*(?:to|or|[-–—])\s*-?\d+(?:\.\d+)?)?|BONUS|DROP)\s*\)/i);
              const qBareM = trimmedR.match(/^(\d{1,3})\s*\.\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?)(?=\s|$)/i);
              if (!qStartM && !qBareM && !/^\d{1,3}\.\s*(?:Ans\.?\s*)?\(?[A-E]\)?\s*->/i.test(trimmedR)) {
                continue;
              }
              const candQn = parseInt((qStartM || qBareM || trimmedR.match(/^(\d{1,3})/) || [])[1], 10);
              if (lastRowSeqQNum > 0 && candQn <= lastRowSeqQNum && candQn !== 1) continue;
              inAkSolBlock = false;
            }
            const beforeSol = trimmedR.split(/\bSol(?:ution)?\.?\s+/i)[0];
            if (/\bSol(?:ution)?\.?\s+/i.test(trimmedR)) inAkSolBlock = true;

            // (i) Inline Matrix Match row(s): e.g. "4. (A) -> P, R ; (B) -> P, Q ; (C) -> P ; (D) -> P, Q" or "6. (A) -> Q, R ... 7. (A) -> R ..."
            if (/^\d{1,3}\.?\s*(?:Ans\.?\s*)?\(?[A-E]\)?\s*->\s*[P-U0-9]/i.test(beforeSol) || /\b\d{1,3}\.?\s*(?:Ans\.?\s*)?\(A\)\s*[-–—]\s*[P-U]/i.test(beforeSol)) {
              const matStarts = [];
              const msRe = /(?:^|[\s;])(\d{1,3})(?:\.\s*|\s+)(?:Ans\.?\s*)?(?=\(?A\)?\s*(?:->|[-–—:])\s*\(?[P-U0-9])/gi;
              let msM;
              while ((msM = msRe.exec(beforeSol)) !== null) {
                matStarts.push({ qNum: parseInt(msM[1], 10), start: msM.index, end: msM.index + msM[0].length });
              }
              if (matStarts.length >= 1) {
                let emittedMat = 0;
                for (let mi = 0; mi < matStarts.length; mi++) {
                  const endPos = mi + 1 < matStarts.length ? matStarts[mi + 1].start : beforeSol.length;
                  const seg = beforeSol.slice(matStarts[mi].end, endPos).replace(/;\s*$/, '').trim();
                  const parsedM = normalizeInlineAnswerValue(seg);
                  let finalAns = (parsedM.answer && !parsedM.isSubjectiveKey) ? parsedM.answer : '';
                  let isSubj = false;
                  if (!finalAns) {
                    // Triple-column match like "(A) -> 4 -> iii ; (B) -> 3 -> iv ; ..." or alphanumeric match "(A) -> P,T ; ..."
                    if (/\(?A\)?\s*->/i.test(seg) && /\(?B\)?\s*->/i.test(seg)) {
                      finalAns = seg.slice(0, 140);
                      isSubj = true;
                    }
                  }
                  if (finalAns) {
                    entries.push({
                      sectionIdx: currentSectionIdx,
                      section: currentSectionName,
                      testGroup: pageTestGroup,
                      qNum: matStarts[mi].qNum,
                      answer: finalAns,
                      isSubjectiveKey: isSubj,
                      solutionPageNum: pNum
                    });
                    lastRowSeqQNum = matStarts[mi].qNum;
                    emittedMat++;
                  }
                }
                if (emittedMat > 0) continue;
              }
            }

            // (ii) Mixed/subjective/ordering/MCQ line inside EXERCISE-O / EXERCISE-S (strictly lowercase sub-part markers like "(i)", "(a) 2" — NEVER uppercase "(A) 2."!)
            const hasSubPartMarkers = /\([ivx]+\)|\([a-d]\)\s*(?:[a-z0-9<>\-=]|$)/.test(beforeSol) && !/\b\d{1,3}\.?\s*(?:Ans\.?\s*)?\([A-D](?:\s*,\s*[A-D])*\)/.test(beforeSol);
            if (!hasSubPartMarkers) {
              const inlineKeyRe = /(?:^|\s)(\d{1,3})(?:\s*[\.,:]\s*|\s+)(?:(?:Ans\.?|Allen(?:\s+(?:Ans\.?|Answer))?|NTA(?:\s+(?:Ans\.?|Answer))?)\s*)?(?:\(\s*([A-D](?:\s*,\s*[A-D])*|\d+(?:\s*[,&]\s*\d+)+|-?\d+(?:\.\d+)?\s*(?:to|or|[-–—])\s*-?\d+(?:\.\d+)?|-?\d+(?:\.\d+)?|BONUS|DROP|zero\s*marks\s*to\s*all|[lI|])\s*\)|(?:Ans\.?\s*)([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?%?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?%?)?)(?=\s|$))/gi;
              const rowKeyHits = [];
              let ikm;
              while ((ikm = inlineKeyRe.exec(beforeSol)) !== null) {
                const qn = parseInt(ikm[1], 10);
                // Reject standalone "2. H2O" / "1. NBS" / tiny decimals; ensure if Allen/NTA prefix matched without parens it's valid
                let rawMatched = ikm[2] || ikm[3] || '';
                if (!ikm[2] && !/^(?:\d{1,3}\s*\.|\d{1,3}\s+Ans)/.test(ikm[0].trim())) continue;
                let val = cleanAnsCell(rawMatched);
                if (/^[lI|]$/.test(val)) val = '1';
                if (qn >= 1 && qn <= 200 && val) rowKeyHits.push({ qNum: qn, answer: val });
              }
              if (rowKeyHits.length === 0) {
                const bareInlineRe = /(?:^|\s)(\d{1,3})\.\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?%?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?%?)?|BONUS)(?=\s+\d{1,3}\.|\s*$)/gi;
                const bareHits = [];
                let bm;
                while ((bm = bareInlineRe.exec(beforeSol)) !== null) {
                  const qn = parseInt(bm[1], 10);
                  const val = cleanAnsCell(bm[2] || '');
                  // Guard against chemical formula digits (e.g. "3 3", "2 2") when bareInlineRe fires inside an unlabelled structure diagram
                  if (qn >= 1 && qn <= 200 && val && (lastRowSeqQNum === 0 || (qn > lastRowSeqQNum && qn <= lastRowSeqQNum + 8))) {
                    bareHits.push({ qNum: qn, answer: val });
                  }
                }
                if (bareHits.length >= 1 && (bareHits.length >= 2 || /^EXERCISE-/i.test(currentSectionName || ''))) {
                  rowKeyHits.push(...bareHits);
                }
              }
              // Only fast-commit inlineKeyRe if it captured ALL numbered markers on this row!
              // Otherwise fall through to the mixed MCQ+Subjective splitter (fixes rows like "1. (D) ... 4. (A,B,D) 5. 4(b,d,f,g)" and "16. 3, 3 basic groups... 17. (6)")!
              const totalDotMarkersOnRow = (beforeSol.match(/(?:^|\s)\d{1,3}\.\s*(?!\d|\s*$)\S/g) || []).length;
              const isPartialMixedRow = /^(?:EXERCISE-(?:O|S|JA)|TOPIC-)/i.test(currentSectionName || '') && totalDotMarkersOnRow > rowKeyHits.length;
              if (rowKeyHits.length >= 1 && !isPartialMixedRow) {
                // Only accept if plausible sequence (never grab stray numbers out of a formula/statement!)
                const validHits = rowKeyHits.filter((kh) => {
                  if (!/^EXERCISE-/i.test(currentSectionName || '') && lastRowSeqQNum > 0 && kh.qNum > lastRowSeqQNum + 25) return false;
                  return true;
                });
                if (validHits.length >= 1) {
                  for (const kh of validHits) {
                    entries.push({
                      sectionIdx: currentSectionIdx,
                      section: currentSectionName,
                      testGroup: pageTestGroup,
                      qNum: kh.qNum,
                      answer: kh.answer,
                      isSubjectiveKey: false,
                      solutionPageNum: pNum
                    });
                    lastRowSeqQNum = Math.max(lastRowSeqQNum, kh.qNum);
                  }
                  continue;
                }
              }
            }

            // Also handle "NTA Answer (2) / ALLEN Answer (2), (4)" style keys (e.g. Isomerism JM Q27)
            const ntaAltLineM = trimmedR.match(/^(\d{1,3})\.\s*(?:NTA|ALLEN)\s+Answer\s*\(\s*([A-D1-4](?:\s*,\s*[A-D1-4])*)\s*\)/i);
            if (ntaAltLineM) {
              entries.push({
                sectionIdx: currentSectionIdx,
                section: currentSectionName,
                testGroup: pageTestGroup,
                qNum: parseInt(ntaAltLineM[1], 10),
                answer: cleanAnsCell(ntaAltLineM[2]),
                isSubjectiveKey: false,
                solutionPageNum: pNum
              });
              lastRowSeqQNum = Math.max(lastRowSeqQNum, parseInt(ntaAltLineM[1], 10));
              continue;
            }
            // Also allow "ALLEN Answer (2), (4)" on the line right after "27. NTA Answer (2)" -> upgrade previous entry!
            const allenAltLineM = trimmedR.match(/^ALLEN\s+Answer\s*\(\s*([A-D1-4])\s*\)\s*,\s*\(\s*([A-D1-4])\s*\)/i);
            if (allenAltLineM && entries.length > 0 && entries[entries.length - 1].section === currentSectionName) {
              entries[entries.length - 1].answer = `${allenAltLineM[1]},${allenAltLineM[2]}`.toUpperCase();
              continue;
            }

            // (iii) Split mixed subjective + objective rows inside EXERCISE-O / EXERCISE-S / TOPIC-N (e.g. "2. (a) 2 ; (b) 2 3. (a) 2 4. (C) 5. (B)", "13. C-I bond...", "4 (i) CH3OD...")
            if (/^(?:EXERCISE-(?:O|S|JA)|TOPIC-)/i.test(currentSectionName || '') && (hasSubPartMarkers || /^\d{1,3}\.?\s+\S/.test(beforeSol)) && firstItemX <= vp.width * 0.22) {
              const splitPts = [];
              const spRe = /(?:^|\s)(\d{1,3})(?:\.\s*|\s+(?=(?:Ans\.?\s*)?\([A-D1-4ivx]+\)|\([a-d]\)))(?=(?:\(|[A-Za-z0-9]))/g;
              let spm;
              while ((spm = spRe.exec(beforeSol)) !== null) {
                const qn = parseInt(spm[1], 10);
                const exp = splitPts.length === 0 ? (lastRowSeqQNum > 0 ? lastRowSeqQNum + 1 : 1) : splitPts[splitPts.length - 1].qNum + 1;
                const okSeq = splitPts.length === 0 ? (qn >= 1 && qn <= Math.max(15, lastRowSeqQNum + 6)) : (qn >= exp && qn <= exp + 2);
                if (okSeq && qn >= 1 && qn <= 120) {
                  splitPts.push({ qNum: qn, start: spm.index, end: spm.index + spm[0].length });
                }
              }
              if (splitPts.length >= 1) {
                for (let si = 0; si < splitPts.length; si++) {
                  const endP = si + 1 < splitPts.length ? splitPts[si + 1].start : beforeSol.length;
                  const valRaw = beforeSol.slice(splitPts[si].end, endP).trim();
                  if (!valRaw) continue;
                  const mcqM = valRaw.match(/^(?:Ans\.?\s*)?\(\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?|BONUS)\s*\)$/i);
                  if (mcqM) {
                    entries.push({
                      sectionIdx: currentSectionIdx,
                      section: currentSectionName,
                      testGroup: pageTestGroup,
                      qNum: splitPts[si].qNum,
                      answer: cleanAnsCell(mcqM[1]),
                      isSubjectiveKey: false,
                      solutionPageNum: pNum
                    });
                  } else {
                    entries.push({
                      sectionIdx: currentSectionIdx,
                      section: currentSectionName,
                      testGroup: pageTestGroup,
                      qNum: splitPts[si].qNum,
                      answer: valRaw.slice(0, 140),
                      isSubjectiveKey: true,
                      isOcrPage,
                      solutionPageNum: pNum
                    });
                  }
                  lastRowSeqQNum = Math.max(lastRowSeqQNum, splitPts[si].qNum);
                }
                continue;
              }
            }

            // (iv) Bare 1-col / 2-col IUPAC or text answer rows in EXERCISE-O-2 (e.g. Nomenclature p.23-24: "1 4-Ethyl octane 14 3-Ethyl-4,6-dimethyloctane")
            if (/^EXERCISE-O-2$/i.test(currentSectionName || '') && /^\d{1,2}\s+[A-Za-z0-9\[\(]/.test(trimmedR) && !/^(?:Q\.?|Que\.?|Ans\.?)/i.test(trimmedR)) {
              const barePairs = [];
              const bpRe = /(?:^|\s)(\d{1,2})\s+([A-Za-z0-9,\-\(\)\[\]\s]+?)(?=\s+\d{1,2}\s+[A-Za-z0-9\[\(]|$)/g;
              let bpm;
              while ((bpm = bpRe.exec(trimmedR)) !== null) {
                const qn = parseInt(bpm[1], 10);
                const txtA = bpm[2].trim();
                if (qn >= 1 && qn <= 80 && txtA.length >= 3 && /[A-Za-z]{3,}/.test(txtA)) {
                  barePairs.push({ qNum: qn, answer: txtA.slice(0, 120) });
                }
              }
              if (barePairs.length >= 1) {
                for (const bp of barePairs) {
                  entries.push({
                    sectionIdx: currentSectionIdx,
                    section: currentSectionName,
                    testGroup: pageTestGroup,
                    qNum: bp.qNum,
                    answer: bp.answer,
                    isSubjectiveKey: true,
                    solutionPageNum: pNum
                  });
                  lastRowSeqQNum = Math.max(lastRowSeqQNum, bp.qNum);
                }
                continue;
              }
            }
          }

          const qLabelTok = rows[i].items.find((it) => /^(Q\.|Que\.?|Q\s*No\.?)$/i.test(it.str.trim()));
          const minColX = qLabelTok ? qLabelTok.x + 4 : -Infinity;
          const nums = rows[i].items.filter((it) => it.x >= minColX && /^\d{1,3}(?:\s*\([a-zivx]{1,3}\))?$/i.test(it.str.trim()));
          const hasQLabel = !!qLabelTok;

          if (nums.length >= 1 && (hasQLabel || nums.length >= 3)) {
            const firstNumX = nums[0].x;
            const colCenters = nums.map((n) => n.x + (n.w || 0) / 2);

            // Locate the Ans. label row (if present) within the next 4 rows.
            // IMPORTANT: In GRP answer key tables, the left-column section label (e.g. "SECTION–II : (Integer Type)")
            // is vertically centered in a merged cell BETWEEN the "Q." row and the "A." row!
            // If a row between Q. and A. lies purely in the left label column (left of Q./firstNumX),
            // apply detectSection() to switch currentSectionName for THIS Q./A. pair and DO NOT break!
            const leftColEdgeX = qLabelTok ? (qLabelTok.x - 2) : (firstNumX - 10);
            const isLeftMergedLabelRow = (rowObj) => rowObj.items.length > 0 && rowObj.items.every((it) => it.x < leftColEdgeX);

            let ansLabelIdx = -1;
            let ansMinX = firstNumX - 24;
            for (let j = i + 1; j <= Math.min(rows.length - 1, i + 4); j++) {
              const candRow = rows[j];
              if (candRow.items.some((it) => /^(Q\.|Que\.?|Q\s*No\.?)$/i.test(it.str.trim()))) break;
              const aLabelTok = candRow.items.find((it) => /^(A\.|Ans\.?|Answer\.?)$/i.test(it.str) || (/^A$/i.test(it.str) && it.x < firstNumX - 10));
              if (!aLabelTok && normalizeSectionName(candRow.text)) {
                if (isLeftMergedLabelRow(candRow)) {
                  detectSection(candRow.text);
                  continue;
                }
                break;
              }
              if (aLabelTok) {
                // If the left merged section label happens to share the same Y-line as A., pick it up too!
                if (normalizeSectionName(candRow.text)) detectSection(candRow.text);
                ansLabelIdx = j;
                ansMinX = aLabelTok.x + Math.max(4, (aLabelTok.w || 16) * 0.6);
                break;
              }
            }

            // Collect all rows belonging to this answer band (handles condensed multi-line Matrix Match cells
            // whose top line sits slightly ABOVE "Ans." and bottom line sits slightly BELOW "Ans."!)
            const bandRowIndices = [];
            const isValidAnsItem = (it) => {
              if (it.x < ansMinX) return false;
              if (/^(A\.|Ans\.?|Answer\.?|Q\.|Que\.?)$/i.test(it.str.trim())) return false;
              return /^(?:\b(?:or|to|by|nta|allen|drop|dropped|bonus|all|mta|theoritical|theoretical|subjective)\b|[A-EP-U0-9\.\-,;>→:–—−&%\(\)\[\]\s])+$/i.test(it.str);
            };

            if (ansLabelIdx !== -1) {
              const ansY = rows[ansLabelIdx].y;
              // Include wrapped upper lines between Que. row and Ans. row (within 28px at scale 1.5)
              for (let r = i + 1; r < ansLabelIdx; r++) {
                if (Math.abs(rows[r].y - ansY) <= 28 && !normalizeSectionName(rows[r].text)) {
                  bandRowIndices.push(r);
                }
              }
              bandRowIndices.push(ansLabelIdx);
              // Include wrapped lower lines right below Ans. row (within 32px at scale 1.5)
              for (let r = ansLabelIdx + 1; r <= Math.min(rows.length - 1, ansLabelIdx + 3); r++) {
                const rr = rows[r];
                if (rr.items.some((it) => /^(Q\.|Que\.?|Q\s*No\.?|A\.|Ans\.?|Answer\.?)$/i.test(it.str.trim()))) break;
                if (normalizeSectionName(rr.text)) break;
                if (Math.abs(rr.y - ansY) <= 32 && rr.items.some(isValidAnsItem)) {
                  bandRowIndices.push(r);
                } else {
                  break;
                }
              }
            } else {
              // Unlabeled answer row fallback
              for (let j = i + 1; j <= Math.min(rows.length - 1, i + 3); j++) {
                const candRow = rows[j];
                if (candRow.items.some((it) => /^(Q\.|Que\.?)$/i.test(it.str.trim()))) break;
                if (normalizeSectionName(candRow.text)) {
                  if (isLeftMergedLabelRow(candRow)) { detectSection(candRow.text); continue; }
                  break;
                }
                const validCount = candRow.items.filter(isValidAnsItem).length;
                if (validCount >= Math.max(1, Math.ceil(nums.length * 0.5))) {
                  bandRowIndices.push(j);
                  break;
                }
              }
            }

            if (bandRowIndices.length > 0) {
              // Compute exact horizontal column boundaries [colLeft[k], colRight[k]] from Que. column centers
              const colLeft = colCenters.map((cx, k) => k === 0 ? ansMinX : (colCenters[k - 1] + cx) / 2);
              const colRight = colCenters.map((cx, k) => k === colCenters.length - 1 ? Infinity : (cx + colCenters[k + 1]) / 2);
              const buckets = nums.map(() => []);

              for (const rIdx of bandRowIndices) {
                const rowToks = rows[rIdx].items.filter(isValidAnsItem);
                // Keep multi-token matrix match cells (e.g. "A -> R, S, T ; B -> T ; C -> P, Q ; D -> R") anchored at their leftmost token "A"
                // so wide matrix strings in a mixed Que./Ans. grid (e.g. Aromatic Q10..12 or Nomenclature Q1..7) never bleed left into neighboring MCQ columns!
                const groupedUnits = [];
                for (let ti = 0; ti < rowToks.length; ti++) {
                  const tok = rowToks[ti];
                  const tStr = tok.str.trim();
                  const nextTok = ti + 1 < rowToks.length ? rowToks[ti + 1] : null;
                  const nextStr = nextTok ? nextTok.str.trim() : '';
                  const startsWithInlineA = /^\(?A\)?\s*(?:->|→|=>)\s*[P-U0-9]/i.test(tStr);
                  const startsWithSplitA = /^\(?A\)?$/i.test(tStr) && /^(?:->|→|=>)$/i.test(nextStr);
                  const startsWithAttachedArrow = /^\(?A\)?\s*(?:->|→|=>)$/i.test(tStr);
                  if (startsWithInlineA || startsWithSplitA || startsWithAttachedArrow) {
                    const anchorX = tok.x;
                    const parts = startsWithSplitA ? [tStr, '->'] : [tStr];
                    ti += startsWithSplitA ? 2 : 1;
                    let lastMatLetter = 'A';
                    while (ti < rowToks.length) {
                      const st = rowToks[ti].str.trim();
                      const nx = ti + 1 < rowToks.length ? rowToks[ti + 1].str.trim() : '';
                      if (/^\(?A\)?\s*(?:->|→|=>)/i.test(st) || (/^\(?A\)?$/i.test(st) && /^(?:->|→|=>)$/i.test(nx))) {
                        ti--; // start of a SECOND matrix cell!
                        break;
                      }
                      if (/^[A-D](?:,[A-D])*$/i.test(st) && lastMatLetter === 'D' && parts.length >= 6 && !/^(?:->|→|=>|;|,|[P-U])$/i.test(nx)) {
                        ti--; // standalone MCQ answer (e.g. Aromatic Q11 "C") right between two matrix cells!
                        break;
                      }
                      const lm = st.match(/^\(?([B-E])\)?(?:\s*->)?$/i);
                      if (lm && (st.includes('->') || /^(?:->|→|=>)$/i.test(nx))) lastMatLetter = lm[1].toUpperCase();
                      parts.push(st);
                      ti++;
                    }
                    groupedUnits.push({ str: parts.join(' '), x: anchorX, w: 12, isMatrixUnit: true });
                  } else {
                    groupedUnits.push(tok);
                  }
                }
                for (const it of groupedUnits) {
                  const cleanStr = it.str.trim();
                  // Split glued multi-correct option strings with zero spaces (e.g. "A,CA,CB,CA,CA,CA,BA,C,D" in 03 GR COM Collision)
                  if (!it.isMatrixUnit && /^(?:[A-D](?:,[A-D])*){2,}$/.test(cleanStr) && /[A-D][A-D]/.test(cleanStr)) {
                    const gluedParts = cleanStr.split(/(?<=[A-D])(?=[A-D])/);
                    const spannedCols = [];
                    for (let k = 0; k < nums.length; k++) {
                      if (colCenters[k] >= it.x - 14 && colCenters[k] <= it.x + (it.w || 0) + 14) spannedCols.push(k);
                    }
                    if (spannedCols.length >= 2 && gluedParts.length === spannedCols.length) {
                      for (let g = 0; g < gluedParts.length; g++) buckets[spannedCols[g]].push(gluedParts[g]);
                      continue;
                    }
                  }
                  const tx = it.isMatrixUnit ? (it.x + 6) : (it.x + (it.w || 0) / 2);
                  let colIdx = -1;
                  for (let k = 0; k < nums.length; k++) {
                    if (tx >= colLeft[k] && tx < colRight[k]) { colIdx = k; break; }
                  }
                  if (colIdx === -1) {
                    // Nearest column fallback within reasonable distance
                    let bestK = -1, bestD = 36;
                    for (let k = 0; k < nums.length; k++) {
                      const d = Math.abs(tx - colCenters[k]);
                      if (d < bestD) { bestD = d; bestK = k; }
                    }
                    colIdx = bestK;
                  }
                  if (colIdx !== -1) {
                    // Wide matrix match string whose leading "A" starts slightly left of the midpoint (e.g. Nomenclature Q7 right after Q6 "B")
                    if (it.isMatrixUnit && buckets[colIdx].length > 0 && colIdx + 1 < nums.length && buckets[colIdx + 1].length === 0 && /^[A-D](?:,[A-D])*$/i.test(buckets[colIdx].join('').trim())) {
                      colIdx++;
                    }
                    buckets[colIdx].push(it.str);
                  }
                }
              }

              const batchCreated = [];
              for (let k = 0; k < nums.length; k++) {
                if (buckets[k].length === 0) continue;
                const cellStr = buckets[k].join(' ');
                const newEnt = {
                  sectionIdx: currentSectionIdx,
                  section: currentSectionName,
                  partSubject: currentPartSubject,
                  sectionPos: nextPartSecPos(currentPartSubject, currentSectionName),
                  testGroup: pageTestGroup,
                  qNum: parseInt(nums[k].str, 10),
                  answer: cleanAnsCell(cellStr),
                  solutionPageNum: pNum
                };
                entries.push(newEnt);
                batchCreated.push(newEnt);
              }
              lastEmittedBatch = {
                entries: batchCreated,
                section: currentSectionName,
                leftColEdgeX,
                ansY: ansLabelIdx !== -1 ? rows[ansLabelIdx].y : rows[bandRowIndices[0]].y
              };
              i = bandRowIndices[bandRowIndices.length - 1];
            }
          }
        }

        // Universal Offline Answer Key Fallback: runs ONLY when none of the specialized grid/RACE/PW parsers
        // extracted entries on this page. Catches multi-column vertical key tables ("1  A  26  C", "1  3  26  2")
        // and inline numbered key pairs ("1. (A)", "Q1: B", "1 - 42", "1 -> (C)", "1) BONUS").
        // Profile-driven customAnswerKeyPairRegex (when active JSON profile defines a custom 2-group key regex)
        if (entries.length === entriesBeforeThisPage && rows.length > 0 && window._activeForgePrepProfile?.layout?.customAnswerKeyPairRegex) {
          try {
            const cRe = new RegExp(window._activeForgePrepProfile.layout.customAnswerKeyPairRegex, 'gi');
            const joinedPg = rows.map((r) => r.text).join(' ');
            let cm;
            while ((cm = cRe.exec(joinedPg)) !== null) {
              const qn = parseInt(cm[1], 10);
              const av = cleanAnsCell(cm[2] || '');
              if (qn >= 1 && qn <= 300 && av) {
                entries.push({
                  sectionIdx: currentSectionIdx,
                  section: currentSectionName,
                  partSubject: currentPartSubject,
                  sectionPos: nextPartSecPos(currentPartSubject, currentSectionName),
                  testGroup: activeBookChapter || pageTestGroup || '',
                  qNum: qn,
                  answer: av,
                  isSubjectiveKey: false,
                  solutionPageNum: pNum
                });
              }
            }
          } catch {}
        }
        if (entries.length === entriesBeforeThisPage && rows.length > 0) {
          const fallbackEntries = [];
          const seenFallbackQ = new Set();
          let fbBlockIdx = 0;
          let lastFbQNum = 0;
          let fbGroup = activeBookChapter || pageTestGroup || '';
          const addFallback = (qNum, rawAns, partSubj, secName, grpName = '') => {
            if (!Number.isInteger(qNum) || qNum < 1 || qNum > 300) return;
            const cleaned = cleanAnsCell(rawAns);
            if (!cleaned) return;
            if (qNum === 1 && lastFbQNum >= 3) fbBlockIdx++;
            lastFbQNum = qNum;
            const effGrp = grpName || fbGroup || '';
            const keySig = `${partSubj || ''}||${secName || ''}||${effGrp}||${fbBlockIdx}||${qNum}`;
            if (seenFallbackQ.has(keySig)) return;
            seenFallbackQ.add(keySig);
            fallbackEntries.push({
              sectionIdx: currentSectionIdx + fbBlockIdx,
              section: secName || currentSectionName,
              partSubject: partSubj || currentPartSubject,
              sectionPos: nextPartSecPos(partSubj || currentPartSubject, secName || currentSectionName),
              testGroup: effGrp,
              qNum,
              answer: cleaned,
              isSubjectiveKey: false,
              solutionPageNum: pNum
            });
          };

          // Pass 1: Explicit inline key pairs ("Q1: A", "1. (B)", "1) (3)", "4. 4", "8. 150", "1 - A,C", "1 -> 42.5", "1. BONUS")
          let fbPartSubj = currentPartSubject;
          let fbSecName = currentSectionName;
          const explicitPairRe = /(?:^|\s)(?:Q\.?\s*)?(\d{1,3})\s*(?:(?:->|[\.\)\:\-–—>→])\s*(?:Ans\.?\s*)?\(\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP)\s*\)|(?:->|[\.\)\:\-–—>→])\s+(?:Ans\.?\s*)?([A-D](?:\s*,\s*[A-D])*|BONUS|DROP)(?=\s|$)|(?:->|[\.\)\:\-–—>→])\s+(-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?)(?=\s|$)|(?:->|[:\-–—>→])\s*(-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?)(?=\s|$))/gi;
          for (const r of rows) {
            const rt = String(r.text || '').trim();
            if (!rt) continue;
            const ps = detectPartSubjectFromLine(rt);
            if (ps) { fbPartSubj = ps; continue; }
            const sn = normalizeSectionName(rt);
            if (sn && rt.length <= 70) { fbSecName = sn; continue; }
            // Detect chapter heading lines on multi-chapter Answer Key pages (e.g. Eduniti Top 200 trailing keys)
            if (rt.length >= 4 && rt.length <= 68 && !/\d/.test(rt) && !/^(?:ANSWER\s*KEY|EDUNITI|LEARN\s+LIKE|MOHIT\s+GOENKA|CLICK\s+FOR|SOLUTION)/i.test(rt)) {
              const maybeChap = typeof window.detectPageTestGroup === 'function' ? window.detectPageTestGroup([{ text: rt, y: 10 }], 800) : '';
              if (maybeChap) { fbGroup = maybeChap; lastFbQNum = 0; continue; }
            }
            let em;
            explicitPairRe.lastIndex = 0;
            while ((em = explicitPairRe.exec(rt)) !== null) {
              const qn = parseInt(em[1], 10);
              const av = em[2] || em[3] || em[4] || em[5] || '';
              if (av) addFallback(qn, av, fbPartSubj, fbSecName, fbGroup);
            }
          }

          // Pass 2: Multi-column vertical table pairs (adjacent items on same row: [qNum] [ansTok])
          if (fallbackEntries.length < 3) {
            fallbackEntries.length = 0;
            seenFallbackQ.clear();
            const isVerticalAnsTok = (s) => /^(?:\(?\s*[A-D](?:\s*,\s*[A-D])*\s*\)?|\(\s*[1-4]\s*\)|[1-4]|-?\d+(?:\.\d+)?|BONUS|DROP|ALL)$/i.test(s);
            let vPartSubj = currentPartSubject;
            let vSecName = currentSectionName;
            for (const r of rows) {
              const rt = String(r.text || '').trim();
              if (!rt) continue;
              const ps = detectPartSubjectFromLine(rt);
              if (ps) { vPartSubj = ps; continue; }
              const sn = normalizeSectionName(rt);
              if (sn && rt.length <= 70) { vSecName = sn; continue; }
              const rIts = r.items.filter((it) => String(it.str || '').trim().length > 0);
              for (let k = 0; k < rIts.length - 1; k++) {
                const qTok = rIts[k].str.trim().replace(/^Q\.?\s*/i, '').replace(/[\.\)\:]$/, '');
                if (!/^\d{1,3}$/.test(qTok)) continue;
                const nextIt = rIts[k + 1];
                const dx = nextIt.x - (rIts[k].x + (rIts[k].w || 0));
                if (dx < -4 || dx > vp.width * 0.22) continue;
                const aTok = nextIt.str.trim();
                if (!isVerticalAnsTok(aTok)) continue;
                const strippedA = aTok.replace(/^[\(\s]+|[\)\s]+$/g, '');
                addFallback(parseInt(qTok, 10), strippedA, vPartSubj, vSecName);
                k++; // consume paired answer token
              }
            }
          }

          if (fallbackEntries.length >= 4) {
            entries.push(...fallbackEntries);
          }
        }
      }
      return entries;
      } finally {
        if (ocrWorker) { try { await ocrWorker.terminate(); } catch {} }
      }
    }

    function applyParsedAnswerKeysToStaged(entries, { allowSequentialFallback = true, preserveExistingKey = false } = {}) {
      let matched = 0;
      const usedQNums = new Set();
      const orderedStaged = [...state.staged].sort((a, b) => a.qNum - b.qNum);

      const sectionNames = [];
      orderedStaged.forEach((s) => {
        const norm = normalizeSectionName(s.section) || s.section || '__default__';
        if (!sectionNames.includes(norm)) sectionNames.push(norm);
      });

      // Pre-compute minimum answer-key qNum per (partSubject, section) to distinguish global (e.g. 5..10) vs local (1..6) keys
      const minKeyByPartSec = new Map();
      for (const e of entries) {
        if (!e.partSubject) continue;
        const pk = `${e.partSubject.toLowerCase()}||${normalizeSectionName(e.section) || ''}`;
        const prevMin = minKeyByPartSec.get(pk);
        if (prevMin === undefined || e.qNum < prevMin) minKeyByPartSec.set(pk, e.qNum);
      }

      let lastMatchedPos = -1;

      for (let idx = 0; idx < entries.length; idx++) {
        const ent = entries[idx];
        const rawAns = String(ent.answer || '').trim();
        const ansStr = ent.isSubjectiveKey ? rawAns : rawAns.toUpperCase();
        const rawEntNormSec = normalizeSectionName(ent.section);
        const stagedHasAnyNamedSection = orderedStaged.some((s) => Boolean(normalizeSectionName(s.section)));
        const entNormSec = (rawEntNormSec === 'SECTION-I' && !stagedHasAnyNamedSection) ? '' : rawEntNormSec;
        let target = null;

        // 0. Exact question ID code match (e.g. NL0036) if both have it
        if (ent.qCode) {
          target = orderedStaged.find((s) => !usedQNums.has(s.qNum) && s.qCode && s.qCode === ent.qCode);
        }

        // 0.5 Multi-Test / Multi-Chapter Group + origQNum match (exact -> normalized/fuzzy -> ordinal fallback, keeps groups strictly isolated!)
        if (!target && ent.testGroup) {
          let groupCands = orderedStaged.filter((s) => s.testGroup && s.testGroup === ent.testGroup);
          if (groupCands.length === 0) {
            const entNorm = normalizeChapterGroupKey(ent.testGroup);
            const entToks = entNorm.split(' ').filter((w) => w.length >= 2 && w !== 'and' && w !== 'of' && w !== 'the');
            const stagedGroups = Array.from(new Set(orderedStaged.map((s) => s.testGroup).filter(Boolean)));
            let bestGrp = stagedGroups.find((g) => normalizeChapterGroupKey(g) === entNorm) || '';
            if (!bestGrp && entToks.length > 0) {
              let bestScore = 0;
              for (const g of stagedGroups) {
                const gToks = normalizeChapterGroupKey(g).split(' ').filter((w) => w.length >= 2 && w !== 'and' && w !== 'of' && w !== 'the');
                if (!gToks.length) continue;
                let hits = 0;
                for (const gt of gToks) {
                  if (entToks.some((et) => et === gt || (gt.length >= 3 && et.startsWith(gt)) || (et.length >= 3 && gt.startsWith(et)))) hits++;
                }
                const score = hits / Math.max(gToks.length, 1);
                if (score > bestScore && score >= 0.45) {
                  bestScore = score;
                  bestGrp = g;
                }
              }
            }
            if (!bestGrp) {
              const entGroups = Array.from(new Set(entries.map((x) => x.testGroup).filter(Boolean)));
              const eIdx = entGroups.indexOf(ent.testGroup);
              if (eIdx >= 0 && entGroups.length === stagedGroups.length) bestGrp = stagedGroups[eIdx];
            }
            if (bestGrp) {
              groupCands = orderedStaged.filter((s) => s.testGroup === bestGrp);
            }
          }
          if (groupCands.length === 0 && isDetectedChapterGroup(ent.testGroup)) {
            // Single-chapter PDFs where one side captured the chapter running header and the other had testGroup=""
            const untagged = orderedStaged.filter((s) => !s.testGroup);
            if (untagged.length > 0) groupCands = untagged;
          }
          if (groupCands.length > 0) {
            if (entNormSec === 'DO-YOURSELF') continue;
            const groupHasSections = groupCands.some((s) => Boolean(normalizeSectionName(s.section)));
            if (entNormSec && groupHasSections) {
              const secScoped = groupCands.filter((s) => normalizeSectionName(s.section) === entNormSec);
              target = secScoped.find((s) => !usedQNums.has(s.qNum) && (s.origQNum || s.qNum) === ent.qNum) || null;
            } else {
              target = groupCands.find((s) => !usedQNums.has(s.qNum) && (s.origQNum || s.qNum) === ent.qNum) || null;
            }
            if (!target) continue; // Do not cross-contaminate into another test group or exercise!
          }
        }

        // 0.75 Multi-subject PART-N + Section match (handles global 1..75 answer keys mapped onto per-section 1..N questions!)
        if (!target && ent.partSubject) {
          const partPool = orderedStaged.filter((s) => (s.subject || '').toLowerCase() === ent.partSubject.toLowerCase());
          if (partPool.length > 0) {
            const secPool = entNormSec
              ? partPool.filter((s) => normalizeSectionName(s.section) === entNormSec)
              : partPool;
            const candPool = secPool.length > 0 ? secPool : partPool;
            const pk = `${ent.partSubject.toLowerCase()}||${entNormSec || ''}`;
            const minKeyInSec = minKeyByPartSec.get(pk) ?? 1;
            const firstOrigQ = candPool[0]?.origQNum || candPool[0]?.qNum || 1;
            const poolResetsOrigQ = !entNormSec && candPool.some((s, i) => i > 0 && (s.origQNum || s.qNum) <= (candPool[i - 1].origQNum || candPool[i - 1].qNum));
            const keysAreGlobalLocalMismatch = (minKeyInSec > 1 && firstOrigQ === 1) || poolResetsOrigQ;

            if (keysAreGlobalLocalMismatch) {
              // Keys use global numbering (e.g. Q.46..50) while questions restart locally at origQNum=1..5:
              // Compute exact local question number (ent.qNum - minKeyInSec + 1) FIRST so any skipped question
              // in an earlier section NEVER shifts or drops answer keys in later sections!
              const localKeyQ = (minKeyInSec > 1 && firstOrigQ === 1) ? (ent.qNum - minKeyInSec + 1) : -1;
              if (localKeyQ >= 1) {
                target = candPool.find((s) => !usedQNums.has(s.qNum) && (s.origQNum || s.qNum) === localKeyQ) || null;
              }
              if (!target) {
                target = candPool.find((s) => !usedQNums.has(s.qNum) && s.qNum === ent.qNum) || null;
              }
              if (!target && typeof ent.sectionPos === 'number' && ent.sectionPos >= 0 && ent.sectionPos < candPool.length) {
                const posCand = candPool[ent.sectionPos];
                if (posCand && !usedQNums.has(posCand.qNum)) target = posCand;
              }
            } else {
              // Both sides share the same numbering scheme
              target = candPool.find((s) => !usedQNums.has(s.qNum) && (s.origQNum || s.qNum) === ent.qNum) || null;
              if (!target) {
                target = candPool.find((s) => !usedQNums.has(s.qNum) && s.qNum === ent.qNum) || null;
              }
              if (!target && typeof ent.sectionPos === 'number' && ent.sectionPos >= 0 && ent.sectionPos < candPool.length) {
                const posCand = candPool[ent.sectionPos];
                if (posCand && !usedQNums.has(posCand.qNum)) target = posCand;
              }
            }
          }
        }

        // 1. Exact normalized section name + origQNum match (strictly keeps EXERCISE-O, EXERCISE-S, EXERCISE-JM, EXERCISE-JA separate!)
        if (!target && entNormSec) {
          target = orderedStaged.find((s) => !usedQNums.has(s.qNum)
            && (!ent.partSubject || (s.subject || '').toLowerCase() === ent.partSubject.toLowerCase())
            && normalizeSectionName(s.section) === entNormSec
            && (s.origQNum || s.qNum) === ent.qNum);
          // 1b. Bidirectional parent-section fallback (e.g. SECTION-I (iv) <-> SECTION-I) if sub-section parens were missing on either side
          if (!target) {
            const baseSec = entNormSec.replace(/\s*\([^)]+\)$/, '');
            target = orderedStaged.find((s) => {
              if (usedQNums.has(s.qNum)) return false;
              if (ent.partSubject && (s.subject || '').toLowerCase() !== ent.partSubject.toLowerCase()) return false;
              if ((s.origQNum || s.qNum) !== ent.qNum) return false;
              const sNorm = normalizeSectionName(s.section);
              if (!sNorm) return false;
              const oneHasParens = /\([^)]+\)$/.test(entNormSec) || /\([^)]+\)$/.test(sNorm);
              return oneHasParens && sNorm.replace(/\s*\([^)]+\)$/, '') === baseSec;
            });
          }
          // 1c. Global qNum match within same section (when questions restart 1..5 in Section-II while Answer Key uses 21..25)
          if (!target) {
            target = orderedStaged.find((s) => !usedQNums.has(s.qNum)
              && (!ent.partSubject || (s.subject || '').toLowerCase() === ent.partSubject.toLowerCase())
              && normalizeSectionName(s.section) === entNormSec
              && s.qNum === ent.qNum);
          }
          // 1d. v3.3.44: Allow AI-scanned default "SECTION-I" to match EXERCISE-O-1 / EXERCISE-O when no SECTION-I exists in the Answer Key
          if (!target && /^EXERCISE-O(?:-1)?$/i.test(entNormSec)) {
            target = orderedStaged.find((s) => !usedQNums.has(s.qNum)
              && (!ent.partSubject || (s.subject || '').toLowerCase() === ent.partSubject.toLowerCase())
              && normalizeSectionName(s.section) === 'SECTION-I'
              && (s.origQNum || s.qNum) === ent.qNum);
          }
        }

        // 2. Section index + origQNum match (only when staged doesn't already have a conflicting normalized section)
        if (!target && !entNormSec && sectionNames.length > 1 && ent.sectionIdx !== undefined && sectionNames[ent.sectionIdx]) {
          const secName = sectionNames[ent.sectionIdx];
          target = orderedStaged.find((s) => !usedQNums.has(s.qNum)
            && (normalizeSectionName(s.section) || s.section || '__default__') === secName
            && (s.origQNum || s.qNum) === ent.qNum);
        }

        // 3. Unique origQNum match (only when neither side has conflicting named sections)
        if (!target && !entNormSec) {
          const cands = orderedStaged.filter((s) => !usedQNums.has(s.qNum) && (s.origQNum || s.qNum) === ent.qNum);
          if (cands.length === 1) {
            target = cands[0];
          } else if (cands.length > 1) {
            target = cands.find((s) => orderedStaged.indexOf(s) > lastMatchedPos) || cands[0];
          }
        }

        // 4. For Section 0 when no named sections exist, direct qNum match if unused
        if (!target && !entNormSec && (ent.sectionIdx || 0) === 0) {
          target = orderedStaged.find((s) => !usedQNums.has(s.qNum) && s.qNum === ent.qNum);
        }

        // 5. Sequential fallback ONLY when enabled and no named section mismatch
        if (!target && allowSequentialFallback && !entNormSec) {
          if (idx < orderedStaged.length && !usedQNums.has(orderedStaged[idx].qNum)) {
            target = orderedStaged[idx];
          } else {
            target = orderedStaged.find((s, pos) => pos > lastMatchedPos && !usedQNums.has(s.qNum))
              || orderedStaged.find((s) => !usedQNums.has(s.qNum));
          }
        }

        if (target) {
          usedQNums.add(target.qNum);
          lastMatchedPos = orderedStaged.indexOf(target);

          if (ansStr && (!preserveExistingKey || !target.correctAnswer)) {
            const isExplicitSubj = /^EXERCISE-S$/i.test(String(ent.section || '').trim()) || /subjective/i.test(String(ent.section || '').trim());
            const detectedType = classifyAnswerKeyType(ansStr, ent.section || '', target.type, {
              hasMcqOptions: !!target.hasMcqOptions,
              hasNumberOptions: !!target.hasNumberOptions,
              isSubjectiveKey: !!ent.isSubjectiveKey
            });
            // Do NOT let garbled OCR strings overwrite genuine MCQ answers outside EXERCISE-S
            if (ent.isOcrPage && ent.isSubjectiveKey && !isExplicitSubj && target.hasMcqOptions && detectedType !== 'Matrix Match') {
              continue;
            }
            target.type = detectedType;
            if (detectedType === 'Subjective') {
              target.correctAnswer = rawAns;
              if (!target.solution) target.solution = `Answer: ${rawAns}`;
            } else if (detectedType === 'Multiple Correct') {
              target.correctAnswer = normalizeMultiCorrect(ansStr);
            } else if (detectedType === 'Numerical') {
              target.correctAnswer = ansStr;
              target.options = ['', '', '', ''];
            } else if (detectedType === 'MCQ' || isParagraphType(detectedType)) {
              // Map (1)-(4) numeric answer keys to A-D so ForgePrep MCQ buttons work seamlessly
              const numToLetter = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
              target.correctAnswer = numToLetter[ansStr] || ansStr;
            } else if (detectedType === 'Matrix Match') {
              target.correctAnswer = formatMatrixAnswer(parseMatrixAnswer(ansStr)) || ansStr;
            } else {
              target.correctAnswer = ansStr;
            }
          }
          if (ent.answerKeyImageDataUrl) target.answerKeyImageDataUrl = ent.answerKeyImageDataUrl;
          if (ent.solution && !target.solution) target.solution = ent.solution;
          if (ent.solutionImageDataUrl) target.solutionImageDataUrl = ent.solutionImageDataUrl;
          if (ent.solutionPageNum) target.solutionPageNum = ent.solutionPageNum;
          matched++;
        }
      }
      renderStagedQueue();
      return matched;
    }
