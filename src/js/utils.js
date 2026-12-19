    // ==================== CATEGORY HIERARCHY HELPERS ====================
    function applyCategoryLabels() {
      const lvls = state.categories.levels || ['Subject', 'Chapter', 'Module', 'Exercise'];
      for (let i = 0; i < 4; i++) {
        const bLbl = document.getElementById(`lbl-batch-l${i}`);
        const fLbl = document.getElementById(`lbl-form-l${i}`);
        const mHdr = document.getElementById(`cat-col-hdr-${i}`);
        const mInp = document.getElementById(`cat-lvl-name-${i}`);
        if (bLbl) bLbl.textContent = lvls[i];
        if (fLbl) fLbl.textContent = lvls[i];
        if (mHdr) mHdr.textContent = lvls[i];
        if (mInp) mInp.value = lvls[i];
      }
    }

    function updateCategoryDatalists() {
      const tree = state.categories.tree || {};
      const subjects = new Set(Object.keys(tree)), chapters = new Set(), modules = new Set(), exercises = new Set();
      Object.values(tree).forEach((chObj) => {
        Object.entries(chObj || {}).forEach(([ch, modObj]) => {
          chapters.add(ch);
          Object.entries(modObj || {}).forEach(([mod, exArr]) => {
            modules.add(mod);
            (exArr || []).forEach((ex) => exercises.add(ex));
          });
        });
      });
      state.questions.forEach((q) => {
        if (q.subject) subjects.add(q.subject);
        if (q.topic) chapters.add(q.topic);
        if (q.module) modules.add(q.module);
        if (q.exercise) exercises.add(q.exercise);
      });
      [subjects, chapters, modules, exercises].forEach((set, idx) => {
        const dl = document.getElementById(`dl-cat-${idx}`);
        if (dl) dl.innerHTML = Array.from(set).sort().map((v) => `<option value="${escapeHtml(v)}"></option>`).join('');
      });
    }

    function renderCategoryEditor() {
      const tree = state.categories.tree;
      const sel = state.catEditorSel;
      const subjects = Object.keys(tree).sort();
      if (!subjects.includes(sel.l0)) sel.l0 = subjects[0] || '';
      const chapters = sel.l0 ? Object.keys(tree[sel.l0] || {}).sort() : [];
      if (!chapters.includes(sel.l1)) sel.l1 = chapters[0] || '';
      const modules = (sel.l0 && sel.l1) ? Object.keys(tree[sel.l0][sel.l1] || {}).sort() : [];
      if (!modules.includes(sel.l2)) sel.l2 = modules[0] || '';
      const exercises = (sel.l0 && sel.l1 && sel.l2) ? [...(tree[sel.l0][sel.l1][sel.l2] || [])].sort() : [];

      const renderCol = (elId, items, activeVal, lvl) => {
        const el = document.getElementById(elId);
        if (items.length === 0) {
          el.innerHTML = '<p class="text-[11px] text-slate-400 italic py-2 text-center">None yet</p>';
          return;
        }
        el.innerHTML = items.map((val) => `
          <div class="flex items-center justify-between gap-1 px-2 py-1 rounded-lg text-xs cursor-pointer transition ${val === activeVal ? 'bg-blue-600 text-white font-semibold' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'}" data-cat-sel="${lvl}" data-val="${escapeHtml(val)}">
            <span class="truncate">${escapeHtml(val)}</span>
            <button type="button" data-cat-del="${lvl}" data-val="${escapeHtml(val)}" class="opacity-70 hover:opacity-100 shrink-0" title="Remove">×</button>
          </div>
        `).join('');
      };

      renderCol('cat-list-0', subjects, sel.l0, 0);
      renderCol('cat-list-1', chapters, sel.l1, 1);
      renderCol('cat-list-2', modules, sel.l2, 2);
      renderCol('cat-list-3', exercises, '', 3);
    }

    // ==================== UTILITIES ====================
    function showToast(message, type = 'success') {
      const container = document.getElementById('toast-container');
      const el = document.createElement('div');
      const colors = type === 'error' ? 'bg-rose-600 text-white' : type === 'info' ? 'bg-slate-800 text-white' : 'bg-emerald-600 text-white';
      el.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium flex items-center gap-2 transition-all duration-200 ${colors}`;
      el.textContent = message;
      container.appendChild(el);
      setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; setTimeout(() => el.remove(), 220); }, 3000);
    }

    let modalConfirmCallback = null;
    function openModal(title, message, confirmLabel, onConfirm, isDanger = false) {
      document.getElementById('modal-title').textContent = title;
      document.getElementById('modal-message').textContent = message;
      const btn = document.getElementById('modal-confirm-btn');
      btn.textContent = confirmLabel;
      btn.className = isDanger
        ? 'px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm'
        : 'px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm';
      modalConfirmCallback = onConfirm;
      document.getElementById('modal-backdrop').classList.remove('hidden');
    }

    function closeModal() {
      document.getElementById('modal-backdrop').classList.add('hidden');
      modalConfirmCallback = null;
    }

    function escapeHtml(str) {
      return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function formatTime(totalSec) {
      const s = Math.max(0, Math.floor(totalSec));
      const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
      return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    }

    function getUniqueValues(field, filterFn = () => true) {
      return Array.from(new Set(state.questions.filter(filterFn).map((q) => q[field]).filter(Boolean))).sort();
    }

    function populateSelect(elId, values, allLabel) {
      const el = document.getElementById(elId);
      if (!el) return;
      const prev = el.value;
      el.innerHTML = `<option value="ALL">${escapeHtml(allLabel)}</option>` +
        values.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
      if (values.includes(prev)) el.value = prev;
    }

    function refreshGlobalCountsAndSelects() {
      const count = state.questions.filter((q) => !q.isTestOnly && !q.savedTestId && !q.sourceTestId).length;
      document.getElementById('nav-bank-count').textContent = count;
      const _nbcm = document.getElementById('nav-bank-count-mobile'); if (_nbcm) _nbcm.textContent = count;
      const _bmCnt = document.getElementById('nav-bookmarks-count');
      if (_bmCnt && typeof getAllBookmarkedQuestionIds === 'function') _bmCnt.textContent = getAllBookmarkedQuestionIds().length;

      const lvls = state.categories.levels || ['Subject', 'Chapter', 'Module', 'Exercise'];
      const subjects = getUniqueValues('subject'), chapters = getUniqueValues('topic'), modules = getUniqueValues('module'), exercises = getUniqueValues('exercise');

      populateSelect('bank-filter-subject', subjects, `All ${lvls[0]}s`);
      populateSelect('bank-filter-chapter', chapters, `All ${lvls[1]}s`);
      populateSelect('bank-filter-module', modules, `All ${lvls[2]}s`);
      populateSelect('bank-filter-exercise', exercises, `All ${lvls[3]}s`);

      populateSelect('practice-subject', subjects, `All ${lvls[0]}s`);
      populateSelect('practice-chapter', chapters, `All ${lvls[1]}s`);
      populateSelect('practice-module', modules, `All ${lvls[2]}s`);

      updateCategoryDatalists();
      if (typeof renderCustomTestBuilder === 'function') renderCustomTestBuilder();
    }

    function normalizeMultiCorrect(val) {
      const raw = String(val || '').toUpperCase().trim();
      const letters = raw.match(/[A-D]/g) || [];
      if (letters.length > 0) return Array.from(new Set(letters)).sort().join(',');
      // v3.3.44: Map numeric option keys (1)/(2)/(3)/(4) or "1,3" -> A/B/C/D so MCQ Option A-D buttons grade accurately!
      const cleaned = raw.replace(/[\(\)\[\]\s]/g, '');
      if (/^[1-4](?:,[1-4])*$/.test(cleaned)) {
        const dMap = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
        const mapped = cleaned.split(',').map((d) => dMap[d]).filter(Boolean);
        return Array.from(new Set(mapped)).sort().join(',');
      }
      return '';
    }

    function parseMatrixAnswer(val) {
      const map = {};
      const str = String(val || '').replace(/[–—−]/g, '-').trim().toUpperCase();
      if (!str) return map;
      const matches = str.matchAll(/([A-Z0-9]+)\s*(?:->|→|:|-)\s*([A-Z0-9,\s&+]+?)(?=(?:[;\n]|,?\s*[A-Z0-9]+\s*(?:->|→|:|-)|$))/g);
      for (const m of matches) {
        const rowKey = m[1].trim();
        const rhsRaw = m[2].trim();
        const tokens = rhsRaw.split(/[\s,&+]+/).filter(Boolean);
        const cols = [];
        for (const tok of tokens) {
          if (/^[A-Z]{2,5}$/.test(tok)) {
            cols.push(...tok.split(''));
          } else {
            cols.push(tok);
          }
        }
        if (cols.length > 0) {
          map[rowKey] = Array.from(new Set([...(map[rowKey] || []), ...cols])).sort();
        }
      }
      return map;
    }

    function formatMatrixAnswer(map) {
      return Object.keys(map).sort().filter((k) => map[k]?.length > 0).map((k) => `${k}->${map[k].join(',')}`).join('; ');
    }

    function getMatrixSchema(q) {
      const parsed = parseMatrixAnswer(q?.correctAnswer || '');
      const keys = Object.keys(parsed);
      const vals = Object.values(parsed).flat();
      let rows = ['P', 'Q', 'R', 'S'];
      let cols = ['A', 'B', 'C', 'D'];
      if (keys.some((k) => ['A', 'B', 'C', 'D'].includes(k))) {
        rows = ['A', 'B', 'C', 'D'];
        cols = ['P', 'Q', 'R', 'S'];
        if (vals.includes('T')) cols.push('T');
      } else {
        if (keys.includes('T')) rows.push('T');
        if (vals.includes('E')) cols.push('E');
      }
      return { rows, cols };
    }

    function classifyAnswerKeyType(ansRaw, sectionHint = '', currentType = 'MCQ', targetMeta = null) {
      const sec = String(sectionHint || '').trim();
      const explicitSubjSec = /^EXERCISE-S$/i.test(sec) || /subjective/i.test(sec);
      if (explicitSubjSec) {
        return 'Subjective';
      }
      const ans = String(ansRaw || '').replace(/[–—−]/g, '-').trim().toUpperCase();
      if (!ans) return currentType || 'MCQ';
      if (/[A-D]\s*(?:->|→|:|-)\s*[P-T]|[P-T]\s*(?:->|→|:|-)\s*[A-D1-5]/i.test(ans)) {
        return 'Matrix Match';
      }
      if (targetMeta?.isSubjectiveKey) {
        // Never downgrade a question with explicit MCQ options or Matrix Match structure to Subjective due to garbled OCR keys
        if (targetMeta?.hasMcqOptions || currentType === 'Matrix Match') {
          return currentType || 'MCQ';
        }
        return 'Subjective';
      }
      if (/[A-Z0-9]\s*(?:->|→|:|-)\s*[A-Z0-9]/i.test(ans) && !/^-?\d+(\.\d+)?$/.test(ans)) {
        return 'Matrix Match';
      }
      // If question has explicit (1)-(4) or (A)-(D) options and key is 1..4, keep it MCQ (unless section explicitly says Integer/Numerical)
      if (/^[1-4]$/.test(ans) && targetMeta?.hasMcqOptions && !/integer|numerical/i.test(sec)) {
        return isParagraphType(currentType) ? 'Paragraph (Single Correct)' : 'MCQ';
      }
      if (/^(?:-?\d+(?:\.\d+)?(?:\s+(?:TO|OR)\s+-?\d+(?:\.\d+)?)*|-?\d+\s*\/\s*\d+)$/i.test(ans) || /integer|numerical/i.test(sec)) {
        return 'Numerical';
      }
      const multiNorm = normalizeMultiCorrect(ans);
      if (multiNorm.includes(',') && /^(?:[A-D](?:[\s,+&\/]*[A-D])+|[1-4](?:\s*,\s*[1-4])+)$/.test(ans)) {
        return isParagraphType(currentType) ? 'Paragraph (Multiple Correct)' : 'Multiple Correct';
      }
      if (/^[A-D]$/.test(ans)) {
        return isParagraphType(currentType) ? 'Paragraph (Single Correct)' : 'MCQ';
      }
      return currentType || 'MCQ';
    }

    function isParagraphType(t) {
      return t === 'Paragraph' || t === 'Paragraph (Single Correct)' || t === 'Paragraph (Multiple Correct)';
    }

    function isOptionBasedType(t) {
      return t === 'MCQ' || t === 'Multiple Correct' || isParagraphType(t);
    }

    function isMultipleCorrectQuestion(q) {
      if (!q) return false;
      if (q.type === 'Multiple Correct' || q.type === 'Paragraph (Multiple Correct)') return true;
      if (q.type === 'Paragraph' && normalizeMultiCorrect(q.correctAnswer).includes(',')) return true;
      return false;
    }

    // ---- v3.3.47 Item 9.4: Lightweight Symbolic-Equivalence Grading Normalizer (zero eval) ----
    function normalizeSymbolicAnswerExpr(expr) {
      let s = String(expr || '').trim();
      if (!s) return '';
      s = s.replace(/[–—−]/g, '-')
        .replace(/×|·/g, '*')
        .replace(/÷/g, '/')
        .replace(/π/g, 'pi')
        .replace(/\\pi\b/gi, 'pi')
        .replace(/θ/g, 'theta')
        .replace(/\\theta\b/gi, 'theta')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3');
      // Convert LaTeX \frac{a}{b} -> ((a)/(b)) (handles simple nested braces iteratively)
      for (let pass = 0; pass < 4; pass++) {
        const next = s.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/gi, '(($1)/($2))');
        if (next === s) break;
        s = next;
      }
      s = s.replace(/\\sqrt\s*\{([^{}]+)\}/gi, 'sqrt($1)')
        .replace(/\\sqrt\s+([A-Za-z0-9.]+)/gi, 'sqrt($1)')
        .replace(/√\s*\(([^()]+)\)/g, 'sqrt($1)')
        .replace(/√\s*([A-Za-z0-9.]+)/g, 'sqrt($1)')
        .replace(/\\left|\\right/gi, '')
        .replace(/\\cdot/gi, '*')
        .replace(/\\times/gi, '*')
        .replace(/[{}]/g, (ch) => (ch === '{' ? '(' : ')'))
        .replace(/\s+/g, '');
      return s;
    }

    function _parseSymbolicExprAst(rawExpr) {
      const s = normalizeSymbolicAnswerExpr(rawExpr);
      if (!s || s.length > 160) return null;
      const tokens = [];
      let i = 0;
      const FUNCS = new Set(['sqrt', 'cbrt', 'sin', 'cos', 'tan', 'ln', 'log', 'abs']);
      const CONSTS = { pi: Math.PI, e: Math.E };
      while (i < s.length) {
        const ch = s[i];
        if (/[0-9.]/.test(ch)) {
          let j = i;
          while (j < s.length && /[0-9.]/.test(s[j])) j++;
          const numStr = s.slice(i, j);
          const val = parseFloat(numStr);
          if (Number.isNaN(val)) return null;
          tokens.push({ type: 'num', val });
          i = j;
        } else if (/[A-Za-z_]/.test(ch)) {
          let j = i;
          while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
          const word = s.slice(i, j);
          const low = word.toLowerCase();
          if (FUNCS.has(low) && s[j] === '(') {
            tokens.push({ type: 'func', name: low });
          } else if (low === 'pi') {
            tokens.push({ type: 'num', val: CONSTS.pi });
          } else if (low === 'e' && !/[A-Za-z]/.test(s[j] || '')) {
            tokens.push({ type: 'num', val: CONSTS.e });
          } else if (word.length > 1 && !/^(?:theta|alpha|beta|gamma|omega|lambda|mu|rho|sigma|phi|psi|delta)$/i.test(word)) {
            // Split juxtaposed single-letter variables like "mgR" -> m * g * R
            for (const letter of word) tokens.push({ type: 'var', name: letter.toLowerCase() });
          } else {
            tokens.push({ type: 'var', name: low });
          }
          i = j;
        } else if ('+-*/^()'.includes(ch)) {
          tokens.push({ type: 'op', val: ch });
          i++;
        } else {
          return null;
        }
      }
      // Insert implicit multiplication tokens: 2x, 2(, )x, )(, x(, 2sqrt(3)
      const expanded = [];
      for (let ti = 0; ti < tokens.length; ti++) {
        const cur = tokens[ti];
        const prev = expanded[expanded.length - 1];
        if (prev) {
          const prevIsVal = prev.type === 'num' || prev.type === 'var' || (prev.type === 'op' && prev.val === ')');
          const curStartsVal = cur.type === 'num' || cur.type === 'var' || cur.type === 'func' || (cur.type === 'op' && cur.val === '(');
          if (prevIsVal && curStartsVal) expanded.push({ type: 'op', val: '*' });
        }
        expanded.push(cur);
      }

      let pos = 0;
      const peek = () => expanded[pos] || null;
      const consume = () => expanded[pos++];
      const vars = new Set();

      const parseAddSub = () => {
        let left = parseMulDiv();
        if (!left) return null;
        while (peek() && peek().type === 'op' && (peek().val === '+' || peek().val === '-')) {
          const op = consume().val;
          const right = parseMulDiv();
          if (!right) return null;
          left = { kind: 'bin', op, left, right };
        }
        return left;
      };
      const parseMulDiv = () => {
        let left = parseUnary();
        if (!left) return null;
        while (peek() && peek().type === 'op' && (peek().val === '*' || peek().val === '/')) {
          const op = consume().val;
          const right = parseUnary();
          if (!right) return null;
          left = { kind: 'bin', op, left, right };
        }
        return left;
      };
      const parseUnary = () => {
        if (peek() && peek().type === 'op' && (peek().val === '+' || peek().val === '-')) {
          const op = consume().val;
          const sub = parseUnary();
          if (!sub) return null;
          return op === '-' ? { kind: 'neg', sub } : sub;
        }
        return parsePow();
      };
      const parsePow = () => {
        let base = parsePrimary();
        if (!base) return null;
        if (peek() && peek().type === 'op' && peek().val === '^') {
          consume();
          const exp = parseUnary();
          if (!exp) return null;
          return { kind: 'bin', op: '^', left: base, right: exp };
        }
        return base;
      };
      const parsePrimary = () => {
        const tk = peek();
        if (!tk) return null;
        if (tk.type === 'num') { consume(); return { kind: 'num', val: tk.val }; }
        if (tk.type === 'var') { consume(); vars.add(tk.name); return { kind: 'var', name: tk.name }; }
        if (tk.type === 'func') {
          const fname = consume().name;
          if (!peek() || peek().type !== 'op' || peek().val !== '(') return null;
          consume();
          const arg = parseAddSub();
          if (!arg || !peek() || peek().type !== 'op' || peek().val !== ')') return null;
          consume();
          return { kind: 'func', name: fname, arg };
        }
        if (tk.type === 'op' && tk.val === '(') {
          consume();
          const inner = parseAddSub();
          if (!inner || !peek() || peek().type !== 'op' || peek().val !== ')') return null;
          consume();
          return inner;
        }
        return null;
      };

      const ast = parseAddSub();
      if (!ast || pos !== expanded.length) return null;
      return { ast, vars: Array.from(vars).sort() };
    }

    function _evalSymbolicAst(node, env) {
      if (!node) return NaN;
      if (node.kind === 'num') return node.val;
      if (node.kind === 'var') return Object.prototype.hasOwnProperty.call(env, node.name) ? env[node.name] : NaN;
      if (node.kind === 'neg') return -_evalSymbolicAst(node.sub, env);
      if (node.kind === 'func') {
        const a = _evalSymbolicAst(node.arg, env);
        if (!Number.isFinite(a)) return NaN;
        if (node.name === 'sqrt') return a >= 0 ? Math.sqrt(a) : NaN;
        if (node.name === 'cbrt') return Math.cbrt(a);
        if (node.name === 'sin') return Math.sin(a);
        if (node.name === 'cos') return Math.cos(a);
        if (node.name === 'tan') return Math.tan(a);
        if (node.name === 'ln') return a > 0 ? Math.log(a) : NaN;
        if (node.name === 'log') return a > 0 ? Math.log10(a) : NaN;
        if (node.name === 'abs') return Math.abs(a);
        return NaN;
      }
      if (node.kind === 'bin') {
        const l = _evalSymbolicAst(node.left, env);
        const r = _evalSymbolicAst(node.right, env);
        if (!Number.isFinite(l) || !Number.isFinite(r)) return NaN;
        if (node.op === '+') return l + r;
        if (node.op === '-') return l - r;
        if (node.op === '*') return l * r;
        if (node.op === '/') return Math.abs(r) > 1e-12 ? (l / r) : NaN;
        if (node.op === '^') return Math.pow(l, r);
      }
      return NaN;
    }

    function areSymbolicallyEquivalentAnswers(uStr, cStr) {
      const uNorm = normalizeSymbolicAnswerExpr(uStr);
      const cNorm = normalizeSymbolicAnswerExpr(cStr);
      if (!uNorm || !cNorm) return false;
      if (uNorm.toLowerCase() === cNorm.toLowerCase()) return true;
      const uParsed = _parseSymbolicExprAst(uStr);
      const cParsed = _parseSymbolicExprAst(cStr);
      if (!uParsed || !cParsed) return false;
      if (uParsed.vars.join(',') !== cParsed.vars.join(',')) return false;
      if (uParsed.vars.length === 0) {
        const uVal = _evalSymbolicAst(uParsed.ast, {});
        const cVal = _evalSymbolicAst(cParsed.ast, {});
        return Number.isFinite(uVal) && Number.isFinite(cVal) && Math.abs(uVal - cVal) <= 0.01;
      }
      const seeds = [2.317, 3.713, 5.119];
      for (let si = 0; si < seeds.length; si++) {
        const env = {};
        uParsed.vars.forEach((v, vi) => { env[v] = seeds[si] + vi * 1.173; });
        const uVal = _evalSymbolicAst(uParsed.ast, env);
        const cVal = _evalSymbolicAst(cParsed.ast, env);
        if (!Number.isFinite(uVal) || !Number.isFinite(cVal) || Math.abs(uVal - cVal) > 1e-5) return false;
      }
      return true;
    }

    function isAnswerCorrect(q, userAns) {
      if (q.type === 'Subjective') return false; // self-evaluated
      if (userAns === undefined || userAns === null || String(userAns).trim() === '') return false;
      if (/^(?:BONUS|DROP|DROPPED)$/i.test(String(q.correctAnswer || '').trim())) return true;
      if (q.type === 'Numerical') {
        const uStr = String(userAns).trim();
        const cStr = String(q.correctAnswer || '').replace(/[–—−]/g, '-').trim();
        const parseNumOrFrac = (str) => {
          const fm = String(str || '').trim().match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
          if (fm) {
            const den = parseFloat(fm[2]);
            return den !== 0 ? parseFloat(fm[1]) / den : NaN;
          }
          return parseFloat(str);
        };
        const a = parseNumOrFrac(uStr);
        // Support inclusive numerical ranges like "0.33 to 0.34" or "26.75 to 26.91"
        const rangeM = cStr.match(/^(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)$/i);
        if (rangeM && !Number.isNaN(a)) {
          const lo = Math.min(parseFloat(rangeM[1]), parseFloat(rangeM[2]));
          const hi = Math.max(parseFloat(rangeM[1]), parseFloat(rangeM[2]));
          return a >= lo - 0.01 && a <= hi + 0.01;
        }
        // Support discrete numerical / symbolic alternatives like "4 or 5" or "G/20 or 0.05G"
        if (/\bor\b/i.test(cStr)) {
          const alts = cStr.split(/\bor\b/i).map((x) => x.trim()).filter(Boolean);
          if (alts.some((alt) => {
            const v = parseNumOrFrac(alt);
            if (!Number.isNaN(a) && !Number.isNaN(v) && Math.abs(a - v) <= 0.01) return true;
            return areSymbolicallyEquivalentAnswers(uStr, alt);
          })) return true;
        }
        const b = parseNumOrFrac(cStr);
        if (!Number.isNaN(a) && !Number.isNaN(b)) return Math.abs(a - b) <= 0.01;
        return areSymbolicallyEquivalentAnswers(uStr, cStr);
      }
      if (q.type === 'Matrix Match') {
        const uMap = parseMatrixAnswer(userAns);
        const cMap = parseMatrixAnswer(q.correctAnswer);
        const cKeys = Object.keys(cMap);
        if (cKeys.length === 0) return false;
        const uKeys = Object.keys(uMap).filter((k) => uMap[k]?.length > 0);
        if (uKeys.length !== cKeys.length) return false;
        return cKeys.every((k) => (uMap[k] || []).join(',') === (cMap[k] || []).join(','));
      }
      if (isMultipleCorrectQuestion(q)) {
        return normalizeMultiCorrect(userAns) === normalizeMultiCorrect(q.correctAnswer);
      }
      return String(userAns).trim().toUpperCase() === String(q.correctAnswer).trim().toUpperCase();
    }

    function parsePageRange(str, maxPage) {
      const pages = new Set();
      const parts = String(str || '1-L').split(',');
      for (const part of parts) {
        const p = part.trim();
        if (!p) continue;
        if (p.includes('-')) {
          const [aStr, bStr] = p.split('-');
          const a = Math.max(1, parseInt(aStr, 10) || 1);
          const b = !bStr || bStr.trim().toUpperCase() === 'L' ? maxPage : Math.min(maxPage, parseInt(bStr, 10) || maxPage);
          for (let i = a; i <= b; i++) pages.add(i);
        } else {
          const n = parseInt(p, 10);
          if (n >= 1 && n <= maxPage) pages.add(n);
        }
      }
      return Array.from(pages).sort((a, b) => a - b);
    }

    const PDF_RENDER_QUALITY_KEY = 'examforge_pdf_render_quality';

    function getPdfRenderQualityMode() {
      try {
        return localStorage.getItem(PDF_RENDER_QUALITY_KEY) === 'standard' ? 'standard' : 'hd';
      } catch {
        return 'hd';
      }
    }

    function setPdfRenderQualityMode(mode) {
      const val = mode === 'standard' ? 'standard' : 'hd';
      try { localStorage.setItem(PDF_RENDER_QUALITY_KEY, val); } catch {}
      return val;
    }

    function getPdfRenderScale() {
      return getPdfRenderQualityMode() === 'standard' ? 1.6 : 2.2;
    }

    function encodeCropCanvasDataUrl(canvas, opts = {}) {
      const isStd = getPdfRenderQualityMode() === 'standard';
      const mimeType = opts.mimeType || (isStd ? 'image/jpeg' : 'image/webp');
      const quality = typeof opts.quality === 'number' ? opts.quality : (isStd ? 0.88 : 0.92);
      const out = canvas.toDataURL(mimeType, quality);
      if (out && out.startsWith(`data:${mimeType}`)) return out;
      return canvas.toDataURL('image/jpeg', isStd ? 0.88 : 0.92);
    }

    function stitchImagesVertically(dataUrl1, dataUrl2, opts = {}) {
      return new Promise((resolve) => {
        if (!dataUrl1) return resolve(dataUrl2);
        if (!dataUrl2) return resolve(dataUrl1);
        const img1 = new Image(), img2 = new Image();
        let loaded = 0;
        const done = () => {
          loaded++;
          if (loaded < 2) return;
          const c = document.createElement('canvas');
          c.width = Math.max(img1.width, img2.width);
          c.height = img1.height + img2.height + 8;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img1, 0, 0);
          ctx.drawImage(img2, 0, img1.height + 8);
          resolve(encodeCropCanvasDataUrl(c, opts));
        };
        img1.onload = done; img2.onload = done;
        img1.src = dataUrl1; img2.src = dataUrl2;
      });
    }

    function cropCanvasNormalized(srcCanvas, normBox, opts = {}) {
      // normBox: { l, r, t, b } in 0..1 with clear safety padding + white canvas margin for both questions & solutions
      const isSol = Boolean(opts && opts.isSolution);
      const padX = isSol ? 0.014 : 0.012;
      const padTop = isSol ? 0.011 : 0.009;
      const padBot = isSol ? 0.018 : 0.014;
      const l = Math.max(0, Math.min(normBox.l, normBox.r) - padX);
      const r = Math.min(1, Math.max(normBox.l, normBox.r) + padX);
      const t = Math.max(0, Math.min(normBox.t, normBox.b) - padTop);
      const b = Math.min(1, Math.max(normBox.t, normBox.b) + padBot);
      if ((r - l) < 0.015 || (b - t) < 0.01) return '';
      const sx = Math.round(l * srcCanvas.width);
      const sy = Math.round(t * srcCanvas.height);
      const sw = Math.max(1, Math.round((r - l) * srcCanvas.width));
      const sh = Math.max(1, Math.round((b - t) * srcCanvas.height));
      const marginX = isSol ? 14 : 12;
      const marginY = isSol ? 14 : 10;
      const c = document.createElement('canvas');
      c.width = sw + marginX * 2;
      c.height = sh + marginY * 2;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(srcCanvas, sx, sy, sw, sh, marginX, marginY, sw, sh);
      return encodeCropCanvasDataUrl(c, opts);
    }

    // ==================== NAVIGATION ====================
    function switchTab(tab) {
      if (state.cbtActive && tab !== 'cbt') {
        openModal('Mock Test in Progress', 'You have an active CBT test running. Abandon the current test and switch tabs?', 'Abandon Test', () => {
          clearInterval(state.cbtTimerId);
          state.cbtActive = null;
          setTestChromeHidden(false);
      syncThemeForActiveMode();
          document.getElementById('cbt-active-view').classList.add('hidden');
          document.getElementById('cbt-setup-view').classList.remove('hidden');
          doSwitchTab(tab);
        }, true);
        return;
      }
      doSwitchTab(tab);
    }

    const RESTORABLE_TABS = ['home', 'import', 'bank', 'tests', 'cbt', 'analytics', 'bookmarks', 'practice'];
    function doSwitchTab(tab) {
      state.activeTab = tab;
      if (RESTORABLE_TABS.includes(tab)) {
        try {
          sessionStorage.setItem('forgeprep_last_tab', tab);
          if (window.location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
          if (tab !== 'practice') sessionStorage.removeItem('forgeprep_active_practice_v1');
          if (tab !== 'cbt') sessionStorage.removeItem('forgeprep_active_result_id');
        } catch {}
      }
      document.querySelectorAll('.view-section').forEach((sec) => sec.classList.add('hidden'));
      const targetSec = document.getElementById(`view-${tab}`);
      if (targetSec) targetSec.classList.remove('hidden');

      const navTabKey = tab === 'practice' ? 'bank' : tab;
      document.querySelectorAll('.nav-tab').forEach((btn) => {
        const active = btn.dataset.tab === navTabKey;
        const hasBadge = !!btn.querySelector('#nav-bank-count, #nav-tests-count, #nav-bookmarks-count');
        btn.className = active
          ? `nav-tab w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center ${hasBadge ? 'justify-between' : ''} gap-2.5 bg-blue-50 text-blue-700 shadow-2xs transition`
          : `nav-tab w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center ${hasBadge ? 'justify-between' : ''} gap-2.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition`;
      });
      closeMobileSidebar();

      const titleMap = {
        home: 'Home',
        import: 'PDF2CBT Studio',
        bank: 'Practice Bank',
        tests: 'Mock Tests',
        cbt: 'Custom Test & CBT',
        analytics: 'Analytics',
        bookmarks: 'Bookmarks',
        practice: 'Practice Mode'
      };
      const hdrTitle = document.getElementById('header-page-title');
      if (hdrTitle) hdrTitle.textContent = titleMap[tab] || 'ForgePrep';

      if (tab === 'home') renderHomeDashboard();
      if (tab === 'bank') renderBank();
      if (tab === 'tests') renderTestsHub();
      if (tab === 'analytics') renderAnalyticsPage();
      if (tab === 'bookmarks') renderBookmarksView();
      if (tab === 'practice') initPracticeSession();
      else clearInterval(state.practiceTimerId);
      if (tab === 'cbt') renderCbtHistory();
      updateGlobalBackButton();
      if (window.lucide) lucide.createIcons();
    }

    // ==================== DUAL-PDF INFINITE SCROLL ENGINE ====================
    function getActiveDoc() { return state.docs[state.activeDocKey]; }

    function setSnipTarget(target) {
      state.snipTarget = target;
      const qBtn = document.getElementById('snip-target-question');
      const pBtn = document.getElementById('snip-target-paragraph');
      const sBtn = document.getElementById('snip-target-solution');
      const idle = 'px-2 py-0.5 rounded-md font-medium text-slate-600 hover:text-slate-900';
      qBtn.className = target === 'question' ? 'px-2 py-0.5 rounded-md font-semibold bg-blue-600 text-white' : idle;
      pBtn.className = target === 'paragraph' ? 'px-2 py-0.5 rounded-md font-semibold bg-violet-600 text-white' : idle;
      sBtn.className = target === 'solution' ? 'px-2 py-0.5 rounded-md font-semibold bg-emerald-600 text-white' : idle;
      const paraWrap = document.getElementById('para-qrange-wrap');
      if (paraWrap) paraWrap.classList.toggle('hidden', target !== 'paragraph');
    }

    function updateDocSwitcherUI() {
      const hasQ = !!(state.docs.questions.pdfDoc || state.docs.questions.imageLoaded);
      const hasS = !!(state.docs.solutions.pdfDoc || state.docs.solutions.imageLoaded);
      document.getElementById('doc-switcher-wrap').classList.toggle('hidden', !hasQ && !hasS);
      document.getElementById('q-pdf-badge').textContent = hasQ ? `(${state.docs.questions.pageCount}p)` : '';
      document.getElementById('s-pdf-badge').textContent = hasS ? `(${state.docs.solutions.pageCount}p)` : '';

      const qBtn = document.getElementById('view-doc-questions');
      const sBtn = document.getElementById('view-doc-solutions');
      if (state.activeDocKey === 'questions') {
        qBtn.className = 'px-2.5 py-1 rounded-md font-semibold bg-white text-blue-700 shadow-xs';
        sBtn.className = 'px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900';
      } else {
        sBtn.className = 'px-2.5 py-1 rounded-md font-semibold bg-white text-emerald-700 shadow-xs';
        qBtn.className = 'px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900';
      }
    }

    async function switchActiveDoc(docKey) {
      state.activeDocKey = docKey;
      setSnipTarget(docKey === 'solutions' ? 'solution' : 'question');
      state.lineState.top = null;
      state.lineState.topPage = null;
      updateDocSwitcherUI();
      updateLineStepHint();
      await rebuildInfinitePdfStream();
    }

    async function resetForNewQuestionsPdf(fileName, pdfDoc) {
      state.staged = [];
      clearSolutionsPdfSlot();
      const qNumEl = document.getElementById('crop-next-qnum');
      if (qNumEl) qNumEl.value = '1';
      resetLineState();
      resetQuestionForm(false);
      setRightTab('staged');

      let sampleHdr = '';
      if (pdfDoc) {
        try {
          for (let sp = 1; sp <= Math.min(2, pdfDoc.numPages); sp++) {
            const pg = await pdfDoc.getPage(sp);
            const tc = await pg.getTextContent();
            sampleHdr += ' ' + tc.items.slice(0, 45).map((i) => i.str).join(' ');
          }
        } catch {}
      }
      const meta = detectPdfMetadata(fileName || '', sampleHdr);
      const autoBookMeta = window.detectChemConsolidateMeta?.(fileName || '', sampleHdr) || window.detectEdunitiMeta?.(fileName || '', sampleHdr) || null;
      const b0 = document.getElementById('batch-cat-0');
      const b1 = document.getElementById('batch-cat-1');
      const b2 = document.getElementById('batch-cat-2');
      const b3 = document.getElementById('batch-cat-3');
      if (b0) b0.value = autoBookMeta?.subject || meta.subject || '';
      if (b1) b1.value = autoBookMeta?.chapter || meta.chapter || '';
      if (b2) b2.value = autoBookMeta?.bookName || meta.moduleType || '';
      if (b3) b3.value = autoBookMeta?.collection || autoBookMeta?.defaultBlock || '';
      if (autoBookMeta?.bookName) {
        const bkTog = document.getElementById('pdf-to-book-toggle');
        const bkOpts = document.getElementById('pdf-to-book-options');
        const bkName = document.getElementById('pdf-to-book-name');
        const bkTarget = document.getElementById('pdf-to-book-target');
        if (bkTog) bkTog.checked = true;
        if (bkOpts) bkOpts.classList.remove('hidden');
        if (typeof populatePdfToBookSelect === 'function') populatePdfToBookSelect();
        const existingBk = (state.folders || []).find((f) => !f.parentId && f.isBook && String(f.name || '').trim().toLowerCase() === autoBookMeta.bookName.toLowerCase());
        if (bkTarget && existingBk) {
          bkTarget.value = existingBk.id;
          if (bkName) bkName.value = '';
        } else {
          if (bkTarget) bkTarget.value = '__new__';
          if (bkName) bkName.value = autoBookMeta.bookName;
        }
      }
        // Auto-extract Test Title, Duration, Max Marks, Category & Per-Section Marking Schemes from PDF header
        state.userEditedTestDuration = false;
        state.detectedTestMeta = await extractTestMetadataAndSectionSchemes(pdfDoc, fileName);
        const tTitleEl = document.getElementById('pdf-test-title');
        const tDurEl = document.getElementById('pdf-test-duration');
        const tCatEl = document.getElementById('pdf-test-cat');
        const tPosEl = document.getElementById('pdf-test-pos');
        const tNegEl = document.getElementById('pdf-test-neg');
        if (tTitleEl && state.detectedTestMeta.title) tTitleEl.value = state.detectedTestMeta.title;
        if (tDurEl) {
          tDurEl.value = state.detectedTestMeta.hasExplicitTime && state.detectedTestMeta.durationMin
            ? String(state.detectedTestMeta.durationMin)
            : String(Math.max(1, Math.round(10 * state.testMinsPerQ)));
        }
        if (tCatEl && state.detectedTestMeta.category) tCatEl.value = state.detectedTestMeta.category;
        const firstScheme = Object.values(state.detectedTestMeta.sectionSchemes || {}).find((s) => s.pos !== null);
        if (firstScheme) {
          if (tPosEl) tPosEl.value = String(firstScheme.pos);
          if (tNegEl && firstScheme.neg !== null) tNegEl.value = String(firstScheme.neg);
        } else {
          if (tPosEl) tPosEl.value = '4';
          if (tNegEl) tNegEl.value = '1';
        }
        if (!state.persistTestSyllabus) {
          const sylEl = document.getElementById('pdf-test-syllabus');
          if (sylEl) sylEl.value = '';
          state.pendingTestSyllabusAttachment = null;
          renderPendingSyllabusAttachmentBadge();
        }
        renderPdfTestSectionSchemes();
        renderMultiTestSplitBanner();
      renderAllVisibleOverlays();
      renderStagedQueue();
    }

    async function handleFileUpload(file, docKey = 'questions') {
      if (!file) return;
      const slot = state.docs[docKey];
      slot.name = file.name;

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        if (!window.pdfjsLib) { showToast('PDF library still loading—try again in a moment.', 'error'); return; }
        try {
          const arrayBuffer = await file.arrayBuffer();
          const storedBytes = new Uint8Array(arrayBuffer.slice(0));
          const pdfDoc = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
          slot.pdfDoc = pdfDoc;
          slot.imageLoaded = null;
          slot.pageCount = pdfDoc.numPages;
          slot.rawBytes = storedBytes;
          const prevPdfId = slot.dbPdfId || '';
          slot.dbPdfId = await savePdfToDB(docKey, file.name, 'application/pdf', storedBytes);
          if (prevPdfId && prevPdfId !== slot.dbPdfId && typeof pruneOrphanedPdfs === 'function') {
            pruneOrphanedPdfs().catch(() => {});
          }

          if (docKey === 'questions') {
            document.getElementById('pat-pages').value = `1-${pdfDoc.numPages}`;
            document.getElementById('ai-pages-range').value = `1-${pdfDoc.numPages}`;
            await resetForNewQuestionsPdf(file.name, pdfDoc);
          } else {
            document.getElementById('sol-pages-range').value = `1-${pdfDoc.numPages}`;
            document.getElementById('sol-modal-loaded-name').textContent = `(${file.name} • ${pdfDoc.numPages}p)`;
          }

          await switchActiveDoc(docKey);
          showToast(`Loaded ${docKey === 'solutions' ? 'Solutions' : 'Questions'} PDF (${pdfDoc.numPages} pages)`);
        } catch {
          showToast('Could not read PDF file. Ensure it is not password-protected.', 'error');
        }
      } else if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (e) => {
          const img = new Image();
          img.onload = async () => {
            slot.pdfDoc = null;
            slot.imageLoaded = img;
            slot.pageCount = 1;
            const prevPdfId = slot.dbPdfId || '';
            slot.dbPdfId = await savePdfToDB(docKey, file.name, file.type, e.target.result);
            if (prevPdfId && prevPdfId !== slot.dbPdfId && typeof pruneOrphanedPdfs === 'function') {
              pruneOrphanedPdfs().catch(() => {});
            }
            if (docKey === 'questions') {
              await resetForNewQuestionsPdf(file.name, null);
            } else if (docKey === 'solutions') {
              document.getElementById('sol-pages-range').value = '1';
              document.getElementById('sol-modal-loaded-name').textContent = `(${file.name} • image)`;
            }
            await switchActiveDoc(docKey);
            showToast(`Loaded ${docKey === 'solutions' ? 'Solutions' : 'Questions'} image`);
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      } else {
        showToast('Please upload a PDF or image file.', 'error');
      }
    }

    function clearRenderObservers() {
      state.renderObservers.forEach((obs) => obs.disconnect());
      state.renderObservers = [];
      state.renderedPages.clear();
    }

    async function rebuildInfinitePdfStream() {
      clearRenderObservers();
      const doc = getActiveDoc();
      const stream = document.getElementById('pdf-pages-stream');
      const empty = document.getElementById('pdf-empty-state');
      const controls = document.getElementById('pdf-controls');
      const cropBar = document.getElementById('crop-target-bar');

      if (!doc.pdfDoc && !doc.imageLoaded) {
        stream.innerHTML = '';
        stream.classList.add('hidden');
        empty.classList.remove('hidden');
        controls.classList.add('hidden');
        cropBar.classList.add('hidden');
        return;
      }

      empty.classList.add('hidden');
      stream.classList.remove('hidden');
      controls.classList.remove('hidden');
      cropBar.classList.remove('hidden');

      document.getElementById('pdf-filename').textContent = doc.name;
      document.getElementById('pdf-page-count').textContent = doc.pageCount;
      document.getElementById('pdf-page-num').textContent = '1';
      document.getElementById('pdf-zoom-label').textContent = `${Math.round(state.zoom * 100)}%`;
      state.visiblePage = 1;
      stream.innerHTML = '';

      if (doc.imageLoaded) {
        const card = createPageCard(1, 1);
        stream.appendChild(card);
        const canvas = card.querySelector('canvas');
        canvas.width = Math.round(doc.imageLoaded.naturalWidth * state.zoom);
        canvas.height = Math.round(doc.imageLoaded.naturalHeight * state.zoom);
        canvas.getContext('2d').drawImage(doc.imageLoaded, 0, 0, canvas.width, canvas.height);
        state.renderedPages.add(1);
        renderAllVisibleOverlays();
        renderLineGuides();
        return;
      }

      const firstPage = await doc.pdfDoc.getPage(1);
      const firstVp = firstPage.getViewport({ scale: state.zoom });

      for (let p = 1; p <= doc.pageCount; p++) {
        stream.appendChild(createPageCard(p, doc.pageCount, firstVp.width, firstVp.height));
      }

      const dropzone = document.getElementById('pdf-dropzone');
      const lazyObs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) renderSinglePdfPageInStream(parseInt(entry.target.dataset.page, 10));
        });
      }, { root: dropzone, rootMargin: '700px 0px' });

      const visObs = new IntersectionObserver((entries) => {
        let best = null;
        entries.forEach((en) => {
          if (en.isIntersecting && (!best || en.intersectionRatio > best.intersectionRatio)) best = en;
        });
        if (best) {
          const vp = parseInt(best.target.dataset.page, 10);
          state.visiblePage = vp;
          document.getElementById('pdf-page-num').textContent = vp;
          renderSinglePdfPageInStream(vp);
          if (vp > 1) renderSinglePdfPageInStream(vp - 1);
          if (vp < doc.pageCount) renderSinglePdfPageInStream(vp + 1);
        }
      }, { root: dropzone, threshold: [0.05, 0.25, 0.5] });

      stream.querySelectorAll('.pdf-page-card').forEach((card) => { lazyObs.observe(card); visObs.observe(card); });
      state.renderObservers.push(lazyObs, visObs);

      // Scroll-fallback renderer so fast-scrolling 40+ page PDFs never leaves blank gray canvases
      if (state._pdfScrollFallbackHandler) {
        dropzone.removeEventListener('scroll', state._pdfScrollFallbackHandler);
      }
      let _scrollRenderTimer = null;
      state._pdfScrollFallbackHandler = () => {
        if (_scrollRenderTimer) clearTimeout(_scrollRenderTimer);
        _scrollRenderTimer = setTimeout(() => {
          const dzRect = dropzone.getBoundingClientRect();
          const cards = stream.querySelectorAll('.pdf-page-card');
          for (const card of cards) {
            const r = card.getBoundingClientRect();
            if (r.bottom >= dzRect.top - 500 && r.top <= dzRect.bottom + 500) {
              const p = parseInt(card.dataset.page, 10);
              if (p && !state.renderedPages.has(p)) renderSinglePdfPageInStream(p);
            }
          }
        }, 120);
      };
      dropzone.addEventListener('scroll', state._pdfScrollFallbackHandler, { passive: true });

      await renderSinglePdfPageInStream(1);
      if (doc.pageCount >= 2) renderSinglePdfPageInStream(2);
      renderAllVisibleOverlays();
    }

    function createPageCard(pageNum, totalPages, initW = 600, initH = 800) {
      const card = document.createElement('div');
      card.className = 'pdf-page-card flex flex-col items-center';
      card.dataset.page = pageNum;
      card.innerHTML = `
        <div class="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-1 px-1">
          <span>${state.activeDocKey === 'solutions' ? 'Solutions' : 'Questions'} — Page ${pageNum} of ${totalPages}</span>
        </div>
        <div class="pdf-canvas-wrap shadow-md bg-white border border-slate-300/70" data-page="${pageNum}">
          <canvas class="pdf-page-canvas block max-w-none" data-page="${pageNum}" width="${Math.round(initW)}" height="${Math.round(initH)}"></canvas>
          <div class="pdf-overlays-layer absolute inset-0 pointer-events-none" data-page="${pageNum}"></div>
          <div class="line-guides-layer absolute inset-0 pointer-events-none" data-page="${pageNum}"></div>
          <div class="crop-selection-box crop-rect hidden" data-page="${pageNum}"></div>
        </div>
      `;
      return card;
    }

    async function renderSinglePdfPageInStream(pageNum) {
      const doc = getActiveDoc();
      if (!doc.pdfDoc || state.renderedPages.has(pageNum)) return;
      state._renderingPages = state._renderingPages || new Set();
      if (state._renderingPages.has(pageNum)) return;
      const card = document.querySelector(`.pdf-page-card[data-page="${pageNum}"]`);
      if (!card) return;
      state._renderingPages.add(pageNum);
      try {
        const canvas = card.querySelector('canvas');
        const page = await doc.pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: state.zoom });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        state.renderedPages.add(pageNum);
        renderOverlaysForPage(pageNum);
        renderLineGuides();
      } catch (renderErr) {
        console.warn(`PDF page ${pageNum} render deferred:`, renderErr);
      } finally {
        state._renderingPages.delete(pageNum);
      }
    }

    // ==================== OVERLAYS & LINE GUIDES ====================
    function setRightTab(tab) {
      state.rightTab = tab;
      const stagedBtn = document.getElementById('right-tab-staged');
      const singleBtn = document.getElementById('right-tab-single');
      if (tab === 'staged') {
        stagedBtn.className = 'px-3 py-1 rounded-md font-semibold bg-white text-blue-600 shadow-xs';
        singleBtn.className = 'px-3 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900';
        document.getElementById('panel-staged-queue').classList.remove('hidden');
        document.getElementById('panel-single-form').classList.add('hidden');
      } else {
        singleBtn.className = 'px-3 py-1 rounded-md font-semibold bg-white text-blue-600 shadow-xs';
        stagedBtn.className = 'px-3 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900';
        document.getElementById('panel-staged-queue').classList.add('hidden');
        document.getElementById('panel-single-form').classList.remove('hidden');
      }
    }

    function setCropMode(mode) {
      state.cropMode = mode;
      const map = { line: 'crop-mode-line', box: 'crop-mode-box', pattern: 'crop-mode-pattern' };
      Object.entries(map).forEach(([m, id]) => {
        const el = document.getElementById(id);
        el.className = m === mode
          ? 'crop-mode-btn px-2.5 py-1 rounded-md font-semibold bg-blue-600 text-white'
          : 'crop-mode-btn px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900';
      });
      document.getElementById('line-mode-bar').classList.toggle('hidden', mode !== 'line');
      document.getElementById('pattern-mode-bar').classList.toggle('hidden', mode !== 'pattern');
      renderLineGuides();
    }

    function resetLineState() {
      state.lineState = { left: null, right: null, top: null, topPage: null, cursorPage: null, cursorX: null, cursorY: null, forceNewTop: false };
      updateLineStepHint();
      renderLineGuides();
    }

    function updateLineStepHint() {
      const ls = state.lineState;
      const hint = document.getElementById('line-step-hint');
      if (ls.left === null) hint.innerHTML = 'Step 1/4: Click to set <strong>LEFT</strong> column boundary (persists across all pages!)';
      else if (ls.right === null) hint.innerHTML = 'Step 2/4: Click to set <strong>RIGHT</strong> column boundary';
      else if (ls.top === null || ls.forceNewTop) hint.innerHTML = 'Step 3/4: Click to set <strong>TOP</strong> line on any page';
      else hint.innerHTML = `Step 4/4: Click <strong>BOTTOM</strong> line on Page ${ls.topPage} to crop! (Scroll freely—columns stay locked)`;
    }

    function sanitizeLineState() {
      const ls = state.lineState;
      if (!ls) return;
      ['left', 'right', 'top', 'cursorX', 'cursorY'].forEach((k) => {
        if (ls[k] !== null && (typeof ls[k] !== 'number' || !Number.isFinite(ls[k]))) ls[k] = null;
      });
      if (ls.left !== null && ls.right !== null && Math.abs(ls.right - ls.left) < 0.005) {
        ls.right = null;
      }
    }

    function renderLineGuides() {
      sanitizeLineState();
      document.querySelectorAll('.line-guides-layer').forEach((layer) => {
        if (state.cropMode !== 'line') { layer.innerHTML = ''; return; }
        const pNum = parseInt(layer.dataset.page, 10);
        const ls = state.lineState;
        let html = '';
        if (ls.left !== null) html += `<div class="guide-line-v bg-blue-600/80" style="left:${ls.left * 100}%"></div>`;
        if (ls.right !== null) html += `<div class="guide-line-v bg-blue-600/80" style="left:${ls.right * 100}%"></div>`;
        if (ls.top !== null && ls.topPage === pNum && !ls.forceNewTop) {
          const l = Math.min(ls.left, ls.right) * 100, w = Math.abs(ls.right - ls.left) * 100;
          html += `<div class="guide-line-h bg-emerald-600" style="top:${ls.top * 100}%; left:${l}%; width:${w}%"><span class="absolute -top-4 left-0 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold shadow-xs">TOP (right-click to reset)</span></div>`;
        }
        if (ls.cursorPage === pNum && ls.cursorX !== null && ls.cursorY !== null) {
          if (ls.left === null || ls.right === null) {
            html += `<div class="guide-line-v border-l-2 border-dashed border-blue-500/80" style="left:${ls.cursorX * 100}%"></div>`;
          } else {
            const l = Math.min(ls.left, ls.right) * 100, w = Math.abs(ls.right - ls.left) * 100;
            const isSettingTop = (ls.top === null || ls.topPage !== pNum || ls.forceNewTop);
            html += `<div class="guide-line-h border-t-2 border-dashed ${isSettingTop ? 'border-emerald-500' : 'border-rose-500'}" style="top:${ls.cursorY * 100}%; left:${l}%; width:${w}%"></div>`;
          }
        }
        layer.innerHTML = html;
      });
    }

    function renderOverlaysForPage(pageNum) {
      const layer = document.querySelector(`.pdf-overlays-layer[data-page="${pageNum}"]`);
      if (!layer) return;
      layer.innerHTML = '';
      const activeDocName = state.docs[state.activeDocKey]?.name || '';
      const seenParaBoxes = new Set();
      for (const item of state.staged) {
        const itemDocName = state.activeDocKey === 'solutions'
          ? (item.sourceSolnPdfName || '')
          : (item.sourcePdfName || item.sourcePdf || '');
        if (activeDocName && itemDocName && itemDocName !== activeDocName) continue;
        for (const ov of (item.overlays || [])) {
          if (ov.page !== pageNum || (ov.docKey || 'questions') !== state.activeDocKey) continue;
          if (ov.target === 'paragraph') {
            const boxKey = `${ov.l.toFixed(3)},${ov.t.toFixed(3)},${ov.r.toFixed(3)},${ov.b.toFixed(3)}`;
            if (seenParaBoxes.has(boxKey)) continue;
            seenParaBoxes.add(boxKey);
          }
          const div = document.createElement('div');
          const ovTarget = ov.target || 'question';
          const isContOv = Boolean(ov.isContinuation) || (ovTarget === 'question' && (item.overlays || []).findIndex((o) => (o.target || 'question') === 'question') < (item.overlays || []).indexOf(ov));
          const cls = ovTarget === 'solution' ? 'sol-overlay' : ovTarget === 'paragraph' ? 'para-overlay' : (isContOv ? 'cont-overlay' : '');
          const isHighlighted = !!(window._efHighlightedOverlay
            && window._efHighlightedOverlay.qNum === item.qNum
            && (window._efHighlightedOverlay.target || 'question') === ovTarget);
          div.className = `saved-overlay ${cls}${isHighlighted ? ' highlight-overlay' : ''}`;
          div.style.left = `${ov.l * 100}%`;
          div.style.top = `${ov.t * 100}%`;
          div.style.width = `${(ov.r - ov.l) * 100}%`;
          div.style.height = `${(ov.b - ov.t) * 100}%`;
          div.dataset.ovQnum = String(item.qNum);
          div.dataset.ovTarget = ovTarget;
          div.dataset.ovBox = `${ov.page}:${ov.l.toFixed(4)},${ov.t.toFixed(4)},${ov.r.toFixed(4)},${ov.b.toFixed(4)}`;
          div.title = state.cropMode === 'line'
            ? 'Right-click to unselect crop & reset TOP line'
            : 'Right-click to unselect / remove this crop';
          const badgeBg = ovTarget === 'solution' ? 'bg-emerald-600' : ovTarget === 'paragraph' ? 'bg-violet-600' : (isContOv ? 'bg-blue-500' : 'bg-blue-600');
          const badgeTxt = ovTarget === 'solution' ? `Sol${item.qNum}` : ovTarget === 'paragraph' ? (ov.label || `Para Q${item.qNum}`) : (isContOv ? `Q${item.qNum} (cont.)` : `Q${item.qNum}`);
          div.innerHTML = `<div class="inline-flex items-center">${`<span class="inline-block px-1.5 py-0.5 text-[10px] font-bold text-white ${badgeBg} rounded-br">${escapeHtml(badgeTxt)}</span>`}<button type="button" data-ov-del="1" class="md:hidden ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold text-white bg-rose-600/95 rounded-b shadow-xs" title="Delete crop">&times;</button></div>`;
          layer.appendChild(div);
        }
      }
      // Also render primary & secondary continuation preview overlays for an active Practice recrop question
      if (state.practiceRecropTarget && state.activeDocKey === 'questions') {
        const pq = state.questions.find((x) => x.id === state.practiceRecropTarget.questionId);
        if (pq) {
          const drawPreview = (rect, isCont) => {
            if (!rect || typeof rect.l !== 'number' || typeof rect.t !== 'number') return;
            const d = document.createElement('div');
            d.className = `saved-overlay ${isCont ? 'cont-overlay' : ''} pointer-events-none`;
            d.style.left = `${rect.l * 100}%`;
            d.style.top = `${rect.t * 100}%`;
            d.style.width = `${(rect.r - rect.l) * 100}%`;
            d.style.height = `${(rect.b - rect.t) * 100}%`;
            const lbl = isCont ? `Q${pq.qNum || ''} (cont.)` : `Q${pq.qNum || ''} (saved)`;
            d.innerHTML = `<span class="inline-block px-1.5 py-0.5 text-[10px] font-bold text-white ${isCont ? 'bg-blue-500' : 'bg-blue-600'} rounded-br">${escapeHtml(lbl)}</span>`;
            layer.appendChild(d);
          };
          if (Number(pq.pageNum || 1) === pageNum && pq.cropRect) drawPreview(pq.cropRect, false);
          if (Number(pq.continuationPage || 0) === pageNum && pq.continuationRect) drawPreview(pq.continuationRect, true);
        }
      }
    }

    function renderAllVisibleOverlays() {
      document.querySelectorAll('.pdf-overlays-layer').forEach((layer) => renderOverlaysForPage(parseInt(layer.dataset.page, 10)));
    }

    function highlightStagedOverlay(qNum, target = 'question', pageNum = null, durationMs = 3800) {
      if (window._efHighlightedOverlay?.timer) clearTimeout(window._efHighlightedOverlay.timer);
      window._efHighlightedOverlay = {
        qNum,
        target,
        pageNum,
        timer: setTimeout(() => {
          const prevPage = window._efHighlightedOverlay?.pageNum;
          window._efHighlightedOverlay = null;
          if (prevPage) renderOverlaysForPage(prevPage);
          else renderAllVisibleOverlays();
        }, durationMs)
      };
      if (pageNum) renderOverlaysForPage(pageNum);
      else renderAllVisibleOverlays();
    }

    function getBatchDefaultCats() {
      return {
        subject: document.getElementById('batch-cat-0').value.trim() || 'General',
        topic: document.getElementById('batch-cat-1').value.trim(),
        module: document.getElementById('batch-cat-2').value.trim(),
        exercise: document.getElementById('batch-cat-3').value.trim()
      };
    }

    function renumberStagedQuestions() {
      state.staged.forEach((item, idx) => {
        const nextNum = idx + 1;
        if (!item.section && !item.testGroup) {
          item.origQNum = nextNum;
        }
        item.qNum = nextNum;
      });
      const qNumInp = document.getElementById('crop-next-qnum');
      if (qNumInp) qNumInp.value = String(state.staged.length + 1);
      renderAllVisibleOverlays();
      renderStagedQueue();
    }

    function updateRecropBanner() {
      const banner = document.getElementById('recrop-mode-banner');
      const txt = document.getElementById('recrop-banner-text');
      if (!banner || !txt) return;
      if (state.practiceRecropTarget) {
        const t = state.practiceRecropTarget;
        const kind = t.mode === 'question' ? 'Practice Question' : 'Practice Solution';
        txt.textContent = `Re-cropping ${kind} (Page ${t.targetPage || 1}) — use Line Mode or Box Mode to crop; saves & returns to Practice automatically.`;
        banner.classList.remove('hidden');
      } else if (state.recropStagedTarget) {
        const t = state.recropStagedTarget;
        txt.textContent = `Re-cropping Staged Q${t.qNum} — draw a Box or Line crop on the PDF to replace its image in place.`;
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
    }

    async function scrollPdfToPage(pageNum) {
      if (!pageNum || pageNum < 1) return;
      const pgCard = document.querySelector(`#pdf-pages-stream .pdf-page-card[data-page="${pageNum}"]`);
      if (pgCard) {
        pgCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        await renderSinglePdfPageInStream(pageNum);
      }
    }

    async function recropStagedOverlayFromPdf(item, edge, delta) {
      if (!item) return;
      const ov = (item.overlays || []).find((o) => o.target === 'question' || !o.target);
      if (!ov) {
        showToast('No PDF crop box saved for this item — click Re-crop PDF instead.', 'info');
        return;
      }
      const minH = 0.02;
      if (edge === 'top') {
        ov.t = Math.max(0, Math.min(ov.b - minH, ov.t + delta));
      } else if (edge === 'bottom') {
        ov.b = Math.min(1, Math.max(ov.t + minH, ov.b + delta));
      }
      const docKey = ov.docKey || 'questions';
      const slot = state.docs[docKey];
      if (!slot || (!slot.pdfDoc && !slot.imageLoaded)) {
        showToast('Load the source PDF to adjust this crop box.', 'info');
        return;
      }
      try {
        let srcCanvas = document.querySelector(`#pdf-pages-stream .pdf-page-canvas[data-page="${ov.page}"]`);
        if (state.activeDocKey !== docKey || !srcCanvas || !state.renderedPages.has(ov.page)) {
          const off = document.createElement('canvas');
          if (slot.pdfDoc) {
            const page = await slot.pdfDoc.getPage(ov.page);
            const vp = page.getViewport({ scale: getPdfRenderScale() });
            off.width = vp.width;
            off.height = vp.height;
            const octx = off.getContext('2d');
            octx.fillStyle = '#ffffff';
            octx.fillRect(0, 0, off.width, off.height);
            await page.render({ canvasContext: octx, viewport: vp }).promise;
            srcCanvas = off;
          } else if (slot.imageLoaded) {
            off.width = slot.imageLoaded.naturalWidth || slot.imageLoaded.width;
            off.height = slot.imageLoaded.naturalHeight || slot.imageLoaded.height;
            off.getContext('2d').drawImage(slot.imageLoaded, 0, 0);
            srcCanvas = off;
          }
        }
        const newUrl = cropCanvasNormalized(srcCanvas, { l: ov.l, r: ov.r, t: ov.t, b: ov.b }, { isSolution: false });
        if (newUrl) {
          item.imageDataUrl = newUrl;
          renderOverlaysForPage(ov.page);
          renderStagedQueue();
        }
      } catch (err) {
        showToast('Could not adjust crop box: ' + (err?.message || err), 'error');
      }
    }

    async function returnFromPracticeRecrop(pt = null) {
      const target = pt || state.practiceRecropTarget;
      state.practiceRecropTarget = null;
      updateRecropBanner();
      if (target && target.reviewContext) state.practiceReviewContext = target.reviewContext;
      doSwitchTab('practice');
      if (Array.isArray(state.practiceList) && state.practiceList.length > 0) {
        if (target && Number.isFinite(target.returnIndex)) {
          state.practiceIndex = Math.max(0, Math.min(state.practiceList.length - 1, target.returnIndex));
        }
        document.getElementById('practice-hub-view')?.classList.add('hidden');
        document.getElementById('practice-solver-view')?.classList.remove('hidden');
        if (state.pracSessionTitle) {
          const lbl = document.getElementById('practice-session-label');
          if (lbl) lbl.textContent = state.pracSessionTitle;
        }
        if (typeof loadPracticeQuestion === 'function') loadPracticeQuestion();
      }
    }

    async function openPracticeRecropInPdf2Cbt(q, mode = 'question') {
      if (!q) return;
      const isQ = mode === 'question';
      const docKey = isQ ? 'questions' : 'solutions';
      const label = isQ ? 'Question PDF' : 'Solution PDF';
      const usingInlineSolPdf = !isQ && !q.solutionPdfId && Boolean(q.sourcePdfId || q.sourcePdfName || q.sourcePdf);
      const targetPage = isQ
        ? (Number(q.pageNum) || 1)
        : (Number(q.solutionPageNum) || (usingInlineSolPdf && Number(q.pageNum) ? Number(q.pageNum) : 1));
      const rec = getStoredPdfRecordForQuestion(q, docKey);
      const slot = state.docs[docKey];

      if (!slot.pdfDoc && !slot.imageLoaded && !rec) {
        showToast(`No stored ${label} found for this question. Upload it in PDF2CBT first.`, 'error');
        return;
      }

      if (rec && (!slot.pdfDoc || slot.dbPdfId !== rec.id)) {
        try {
          const fullRec = ((rec._isLightPdf || !rec.data) && typeof storageMode !== 'undefined' && storageMode === 'indexeddb' && typeof idbGet === 'function')
            ? (await idbGet('pdfs', rec.id) || rec)
            : rec;
          if (!fullRec || !fullRec.data) {
            showToast(`Stored ${label} data is unavailable — upload it in PDF2CBT first.`, 'error');
            return;
          }
          if (fullRec.mimeType && fullRec.mimeType.startsWith('image/')) {
            const img = new Image();
            await new Promise((resolve, reject) => {
              img.onload = resolve;
              img.onerror = reject;
              img.src = fullRec.data;
            });
            slot.name = fullRec.name;
            slot.pdfDoc = null;
            slot.imageLoaded = img;
            slot.pageCount = 1;
            slot.dbPdfId = fullRec.id;
          } else if (window.pdfjsLib && fullRec.data) {
            const bytes = fullRec.data instanceof Uint8Array ? fullRec.data.slice() : new Uint8Array(fullRec.data);
            const pdfDoc = await window.pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
            slot.name = fullRec.name;
            slot.pdfDoc = pdfDoc;
            slot.imageLoaded = null;
            slot.pageCount = pdfDoc.numPages;
            slot.rawBytes = bytes;
            slot.dbPdfId = fullRec.id;
          }
        } catch (err) {
          showToast(`Failed to open ${label}: ${err?.message || err}`, 'error');
          return;
        }
      }

      state.practiceRecropTarget = {
        questionId: q.id,
        mode,
        targetPage,
        returnIndex: state.practiceIndex,
        reviewContext: state.practiceReviewContext || null
      };
      state.recropStagedTarget = null;
      switchTab('import');
      await switchActiveDoc(docKey);
      if (state.cropMode === 'pattern') setCropMode('line');
      resetLineState();
      setSnipTarget(isQ ? 'question' : 'solution');
      updateRecropBanner();
      setTimeout(async () => {
        await scrollPdfToPage(targetPage);
        renderLineGuides();
      }, 120);
      showToast(`Opened ${label} at Page ${targetPage} — crop to update & return to Practice!`);
    }

    async function addCroppedRegion(normRect, canvasEl, pageNumber, explicitQNum = null, explicitTarget = null, extraMeta = {}) {
      const target = explicitTarget || state.snipTarget;
      const dataUrl = cropCanvasNormalized(canvasEl, normRect, { isSolution: target !== 'question' });
      if (!dataUrl) return;

      // Practice Mode one-shot Re-crop handler (saves straight to IndexedDB & returns to Practice)
      if (state.practiceRecropTarget && explicitQNum === null) {
        const pt = state.practiceRecropTarget;
        const pq = state.questions.find((x) => x.id === pt.questionId);
        const listQ = Array.isArray(state.practiceList) ? state.practiceList.find((x) => x && x.id === pt.questionId) : null;
        const applyUpdate = (obj) => {
          if (!obj) return;
          if (pt.mode === 'question') {
            obj.imageDataUrl = dataUrl;
            if (normRect) obj.cropRect = { ...normRect };
            if (pageNumber !== null) obj.pageNum = pageNumber;
          } else {
            obj.solutionImageDataUrl = dataUrl;
            if (normRect) obj.solutionCropRect = { ...normRect };
            if (pageNumber !== null) obj.solutionPageNum = pageNumber;
          }
        };
        applyUpdate(pq);
        if (listQ && listQ !== pq) applyUpdate(listQ);
        if (pt.reviewContext?.items) {
          const revIt = pt.reviewContext.items.find((it) => it && it.questionId === pt.questionId);
          if (revIt) applyUpdate(revIt);
        }
        if (pq) await saveQuestionToDB(pq);
        await returnFromPracticeRecrop(pt);
        showToast(pt.mode === 'question' ? 'Updated Question crop & returned to Practice!' : 'Updated Solution crop & returned to Practice!');
        return;
      }

      // Staged Card in-place Re-crop handler (replaces image & overlay while keeping qNum/testGroup/answer)
      if (state.recropStagedTarget && explicitQNum === null) {
        const rt = state.recropStagedTarget;
        const rItem = state.staged.find((s) => s.qNum === rt.qNum);
        state.recropStagedTarget = null;
        updateRecropBanner();
        if (rItem) {
          rItem.imageDataUrl = dataUrl;
          if (pageNumber !== null) rItem.pageNum = pageNumber;
          rItem.overlays = (rItem.overlays || []).filter((o) => o.target && o.target !== 'question');
          if (pageNumber !== null) {
            rItem.overlays.unshift({ page: pageNumber, docKey: state.activeDocKey, ...normRect, target: 'question' });
          }
          renderAllVisibleOverlays();
          renderStagedQueue();
          showToast(`Re-cropped Q${rItem.qNum} in place!`);
          return;
        }
      }

      if (state.rightTab === 'single' && explicitQNum === null) {
        if (target === 'question') {
          state.draftQImg = dataUrl;
          document.getElementById('q-img-preview').src = dataUrl;
          document.getElementById('q-img-preview-box').classList.remove('hidden');
          showToast('Question image snipped into Single Form');
        } else if (target === 'paragraph') {
          state.draftParaImg = dataUrl;
          document.getElementById('para-img-preview').src = dataUrl;
          document.getElementById('para-img-preview-box').classList.remove('hidden');
          document.getElementById('para-fields').classList.remove('hidden');
          setDraftType('Paragraph (Single Correct)');
          showToast('Paragraph passage snipped into Single Form');
        } else {
          state.draftSolImg = dataUrl;
          document.getElementById('sol-img-preview').src = dataUrl;
          document.getElementById('sol-img-preview-box').classList.remove('hidden');
          showToast('Answer/Solution image bundled into Single Form');
        }
        return;
      }

      if (target === 'paragraph') {
        const rangeStr = (document.getElementById('para-target-qnums')?.value || '').trim();
        const maxQ = Math.max(200, state.staged.reduce((m, s) => Math.max(m, s.qNum), 1) + 20);
        const qList = explicitQNum !== null ? [explicitQNum] : (rangeStr ? parsePageRange(rangeStr, maxQ) : [parseInt(document.getElementById('crop-next-qnum').value, 10) || 1]);
        const defs = getBatchDefaultCats();
        const label = qList.length > 1 ? `Para Q${qList[0]}-${qList[qList.length - 1]}` : `Para Q${qList[0]}`;
        for (const qn of qList) {
          let ex = state.staged.find((s) => s.qNum === qn);
          if (!ex) {
            ex = {
              qNum: qn, origQNum: qn, section: '',
              subject: defs.subject, topic: defs.topic, module: defs.module, exercise: defs.exercise,
              difficulty: 'Medium', type: 'Paragraph (Single Correct)', text: '', imageDataUrl: '',
              paragraphTitle: label, paragraphText: '', paragraphImageDataUrl: dataUrl,
              options: ['', '', '', ''], correctAnswer: '', solution: '', solutionImageDataUrl: '',
              pageNum: pageNumber, overlays: []
            };
            state.staged.push(ex);
          } else {
            ex.type = (ex.type === 'Numerical' || ex.type === 'Subjective') ? ex.type : (ex.type === 'Multiple Correct' || ex.type === 'Paragraph (Multiple Correct)' ? 'Paragraph (Multiple Correct)' : 'Paragraph (Single Correct)');
            ex.paragraphTitle = ex.paragraphTitle || label;
            ex.paragraphImageDataUrl = dataUrl;
          }
          if (pageNumber !== null) {
            ex.overlays = ex.overlays || [];
            ex.overlays.push({ page: pageNumber, docKey: state.activeDocKey, ...normRect, target: 'paragraph', label });
          }
        }
        state.staged.sort((a, b) => a.qNum - b.qNum);
        renderOverlaysForPage(pageNumber);
        renderStagedQueue();
        showToast(`Bundled paragraph passage to ${qList.map((n) => 'Q' + n).join(', ')}!`);
        return;
      }

      const qNumInput = document.getElementById('crop-next-qnum');
      const qNum = explicitQNum !== null ? explicitQNum : (parseInt(qNumInput.value, 10) || 1);
      const defs = getBatchDefaultCats();

      let existing = state.staged.find((s) => s.qNum === qNum);
      if (!existing) {
        let inferredTestGroup = extraMeta.testGroup || '';
        let inferredSection = extraMeta.section || '';
        let inferredOrigQNum = extraMeta.origQNum || qNum;
        if (!inferredTestGroup && pageNumber !== null) {
          if (state.lastDeletedStagedMeta && state.lastDeletedStagedMeta.pageNum === pageNumber) {
            inferredTestGroup = state.lastDeletedStagedMeta.testGroup || '';
            if (!inferredSection) inferredSection = state.lastDeletedStagedMeta.section || '';
            if (!extraMeta.origQNum && state.lastDeletedStagedMeta.origQNum) inferredOrigQNum = state.lastDeletedStagedMeta.origQNum;
            state.lastDeletedStagedMeta = null;
          } else {
            const samePageItem = state.staged.find((s) => s.pageNum === pageNumber && (s.testGroup || s.section));
            if (samePageItem) {
              inferredTestGroup = samePageItem.testGroup || '';
              if (!inferredSection) inferredSection = samePageItem.section || '';
            } else {
              const prevWithGroup = [...state.staged].reverse().find((s) => (s.pageNum || 0) <= pageNumber && s.testGroup);
              if (prevWithGroup) {
                inferredTestGroup = prevWithGroup.testGroup || '';
                if (!inferredSection) inferredSection = prevWithGroup.section || '';
              }
            }
          }
        }
        existing = {
          qNum,
          origQNum: inferredOrigQNum,
          section: inferredSection,
          testGroup: inferredTestGroup,
          subject: extraMeta.subject || defs.subject,
          topic: extraMeta.topic ?? defs.topic,
          module: extraMeta.module ?? defs.module,
          exercise: extraMeta.exercise ?? defs.exercise,
          difficulty: 'Medium',
          type: extraMeta.type || 'MCQ',
          text: extraMeta.text || '',
          imageDataUrl: '',
          options: ['', '', '', ''],
          correctAnswer: extraMeta.correctAnswer || '',
          solution: extraMeta.solution || '',
          solutionImageDataUrl: '',
          pageNum: pageNumber,
          overlays: []
        };
        state.staged.push(existing);
        state.staged.sort((a, b) => a.qNum - b.qNum);
      }

      if (target === 'question') {
        existing.imageDataUrl = existing.imageDataUrl
          ? await stitchImagesVertically(existing.imageDataUrl, dataUrl)
          : dataUrl;
        if (explicitQNum === null) qNumInput.value = qNum + 1;
      } else {
        existing.solutionImageDataUrl = existing.solutionImageDataUrl
          ? await stitchImagesVertically(existing.solutionImageDataUrl, dataUrl)
          : dataUrl;
        if (pageNumber !== null && !existing.solutionPageNum) existing.solutionPageNum = pageNumber;
        if (explicitQNum === null) qNumInput.value = qNum + 1;
      }

      if (pageNumber !== null) {
        existing.overlays.push({ page: pageNumber, docKey: state.activeDocKey, ...normRect, target });
      }
      renderOverlaysForPage(pageNumber);
      renderStagedQueue();
    }
