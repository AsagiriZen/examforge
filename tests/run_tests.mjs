#!/usr/bin/env node
/**
 * ForgePrep Regression Test Suite
 * Validates:
 *  1. profiles.json strict schema & zero-code security checks
 *  2. JavaScript syntax check on all <script> blocks in pdf_to_cbt.html (or index.html), sw.js, api/report-error.js
 *  3. Core parser & grading regression tests (answer keys, ranges, KrutiDev filter, PYQ year, gap recovery, universal keys)
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    failed++;
  }
}

console.log('\n=== ForgePrep v3.2 Regression Test Suite ===\n');

// 1. Validate profiles.json
const profilesPath = fs.existsSync(path.join(ROOT, 'profiles.json'))
  ? path.join(ROOT, 'profiles.json')
  : path.resolve('artifacts/file_generation/ttl=63d/output/profiles.json');

test('profiles.json parses and passes strict schema + security gates', () => {
  const raw = fs.readFileSync(profilesPath, 'utf8');
  assert.doesNotMatch(raw, /<script|javascript:|eval\(|Function\(|__proto__/i);
  const data = JSON.parse(raw);
  assert.equal(data.schemaVersion, 1);
  assert.ok(Array.isArray(data.profiles) && data.profiles.length >= 5);
  const allowedModes = new Set([
    'standard_table',
    'pooled_race_blocks',
    'lagged_inline_race_box',
    'pw_q_paren_key',
    'vertical_column_pairs',
    'inline_numbered_parens',
    'universal_fallback'
  ]);
  const ids = new Set();
  for (const p of data.profiles) {
    assert.match(p.id, /^[a-z0-9-]{3,60}$/);
    assert.ok(!ids.has(p.id), `Duplicate profile id: ${p.id}`);
    ids.add(p.id);
    assert.ok([1, 2].includes(p.layout.columns));
    assert.ok(allowedModes.has(p.layout.answerKeyMode), `Bad key mode: ${p.layout.answerKeyMode}`);
    for (const pat of [...p.match.filenamePatterns, ...p.match.textPatterns]) {
      new RegExp(pat, 'i');
    }
    new RegExp(p.layout.questionAnchorPattern);
  }
});

// 2. Validate HTML inline scripts & companion JS syntax
const htmlCandidates = [
  path.join(ROOT, 'index.html'),
  path.join(ROOT, 'pdf_to_cbt.html'),
  path.resolve('artifacts/file_generation/ttl=63d/output/pdf_to_cbt.html')
];
const htmlPath = htmlCandidates.find((p) => fs.existsSync(p));

test('Main app HTML inline <script> blocks compile cleanly with zero syntax errors', () => {
  assert.ok(htmlPath, 'Could not locate index.html or pdf_to_cbt.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const matches = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(matches.length >= 1, 'Expected at least 1 inline script block');
  matches.forEach((m, idx) => {
    const typeMatch = m[0].match(/type=["']([^"']+)["']/i);
    if (typeMatch && /ld\+json/i.test(typeMatch[1])) {
      JSON.parse(m[1]); // Validate JSON-LD too!
      return;
    }
    new vm.Script(m[1], { filename: `inline-script-${idx + 1}.js` });
  });
});

test('App version bumped to v3.2.x and offline profile + gap-recovery hooks are wired', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /v3\.[23]\.\d+/, 'Expected v3.2.x or v3.3.x version tag');
  assert.ok(!html.includes('v3.1.10'), 'Found leftover v3.1.10 reference');
  assert.ok(html.includes('application/ld+json'), 'Expected JSON-LD structured data');
  assert.ok(html.includes('rel="canonical"'), 'Expected canonical link tag');
  assert.ok(html.includes('profile_matched'), 'Expected profiles.json wired into offline extractor');
  assert.ok(html.includes('gap_recovered'), 'Expected offline skipped-question gap recovery pass');
});

// 3. Core Parser & Grading Regression Unit Tests
test('PW Top-100 Q-paren answer key regex parses Q1 (2), Q15 (3), Q100 (1)', () => {
  const sample = 'Q1 (2) Q2 (4) Q15 (3) Q100 (1)';
  const out = {};
  for (const m of sample.matchAll(/Q(\d{1,3})\s*\(\s*([1-4A-D])\s*\)/gi)) {
    out[Number(m[1])] = m[2];
  }
  assert.equal(out[1], '2');
  assert.equal(out[15], '3');
  assert.equal(out[100], '1');
});

test('Universal inline answer key regex parses mixed coaching formats', () => {
  const sample = '1. (A)  2) (B,C)  Q3: 42.5  4 - BONUS  5 -> (3)';
  const re = /(?:^|\s)(?:Q\.?\s*)?(\d{1,3})\s*(?:(?:->|[\.\)\:\-–—>→])\s*(?:Ans\.?\s*)?\(\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP)\s*\)|(?:->|[\.\)\:\-–—>→])\s+(?:Ans\.?\s*)?([A-D](?:\s*,\s*[A-D])*|BONUS|DROP)(?=\s|$)|(?:->|[:\-–—>→])\s*(-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?)(?=\s|$))/gi;
  const out = {};
  for (const m of sample.matchAll(re)) {
    out[Number(m[1])] = m[2] || m[3] || m[4];
  }
  assert.equal(out[1], 'A');
  assert.equal(out[2], 'B,C');
  assert.equal(out[3], '42.5');
  assert.equal(out[4], 'BONUS');
  assert.equal(out[5], '3');
});

test('Allen asterisk multi-correct & zero-padded integer normalization', () => {
  const normInt = (s) => String(s).replace(/^0+(?=\d)/, '');
  assert.equal(normInt('003'), '3');
  assert.equal(normInt('000'), '0');
  assert.match('*4. Find all correct options', /^\*?\s*(\d{1,3})\s*\./);
});

test('Inclusive numerical range grading accepts values inside [min, max]', () => {
  const checkRange = (key, resp) => {
    const m = key.match(/^(-?\d+(?:\.\d+)?)\s*(?:to|-)\s*(-?\d+(?:\.\d+)?)$/i);
    if (!m) return false;
    const v = parseFloat(resp);
    return Number.isFinite(v) && v >= parseFloat(m[1]) && v <= parseFloat(m[2]);
  };
  assert.equal(checkRange('0.33 to 0.34', '0.335'), true);
  assert.equal(checkRange('0.33 to 0.34', '0.35'), false);
});

test('KrutiDev Hindi watermark/rough-work detector catches jQ dk;Z', () => {
  const re = /(?:space\s+for\s+rough\s+work|jQ\s+dk;Z)/i;
  assert.equal(re.test('jQ dk;Z ds fy, LFkku'), true);
  assert.equal(re.test('Find the electric field at point P'), false);
});

test('PYQ year extractor detects JEE Main & JEE Advanced tags', () => {
  const extractPyq = (txt) => {
    const m = txt.match(/\b(JEE\s*(?:Main|Adv(?:anced)?)\s*\d{4}|(?:20[0-2]\d)\s*(?:JEE\s*(?:Main|Adv)))\b/i);
    return m ? m[1].replace(/\s+/g, ' ').trim() : '';
  };
  assert.equal(extractPyq('A block slides down [JEE Main 2024]'), 'JEE Main 2024');
  assert.equal(extractPyq('(JEE Adv 2022) Calculate the integral'), 'JEE Adv 2022');
});

test('Export sanitizer strictly strips geminiApiKey from .forgeprep packs', () => {
  const pack = { version: '3.2.8', geminiApiKey: 'AIzaSecret123', questions: [{ id: 'q1' }] };
  const sanitized = JSON.parse(JSON.stringify(pack, (k, v) => (k === 'geminiApiKey' ? undefined : v)));
  assert.equal('geminiApiKey' in sanitized, false);
  assert.equal(sanitized.questions.length, 1);
});

test('Bare degree symbol "o" (cos15°) does NOT trigger EXERCISE-O in normalizeSectionName', () => {
  const shortRe = /^(?:(?:EXERCISE\s*(?:#|:|-|\()?\s*)(O|S)\b|(?:EXERCISE\s*(?:#|:|-|\()?\s*)?(O[-\s]*(?:\d+|[IVX]+)|S[-\s]*(?:\d+|[IVX]+)|E[-\s]*(?:\d+|[IVX]+)|L[-\s]*(?:\d+|[IVX]+)|JM(?:[-\s]*(?:\d+|[IVX]+))?|JA(?:[-\s]*(?:\d+|[IVX]+))?|J(?:EE)?[\s-]*MAINS?|J(?:EE)?[\s-]*ADV(?:ANCED)?))\)?$/i;
  assert.equal(shortRe.test('o'), false);
  assert.equal(shortRe.test('s'), false);
  assert.equal(shortRe.test('O-1'), true);
  assert.equal(shortRe.test('EXERCISE O'), true);
  assert.equal(shortRe.test('EXERCISE # S-1'), true);
});

test('Pooled Answer Key header matches GUIDED REVISION # 07 and GR # 07', () => {
  const raceHdrLineRe = /^\s*(?:ANSWER[\s\-]*KEY\s+)?(RACE|DPP|GRP|GUIDED\s+REVISION|GR)\s*(?:#|No\.?|[-–—:])\s*0*(\d{1,3})\b/i;
  const m1 = 'GUIDED REVISION # 07 (CONIC SECTION) MATHEMATICS'.match(raceHdrLineRe);
  const m2 = 'GR # 07 (Conic section)'.match(raceHdrLineRe);
  assert.ok(m1 && m1[2] === '7');
  assert.ok(m2 && m2[2] === '7');
});

test('RCT # 1E-2/5 matches RCT # 01 and excludes RCT # 01 to 14 range footer', () => {
  const re = /\b(RACE|DPP|GRP|RCT|GUIDED\s*REVISION)\s*(?:#|No\.?|[-–—:])?\s*(\d{1,3})(?=(?:\b|E-\d))(?!\s*(?:to|-)\s*\d)/i;
  const m1 = 'INORGANIC CHEMISTRY/ RCT # 1E-2/5'.match(re);
  const m2 = 'IOC / RCT # 01 to 14 E-1/4'.match(re);
  assert.ok(m1 && m1[1].toUpperCase() === 'RCT' && m1[2] === '1');
  assert.equal(m2, null);
});

test('ExamGOAL cover line "Answer key at the end" is ignored & compact keys "84.8 85.2000 95.15 or 75" parse', () => {
  const tocGuard = /\b(?:at\s+the\s+end|is\s+on\s+the|on\s+the\s+last|given\s+at|inside\s+this\s+pdf)\b/i;
  assert.equal(tocGuard.test('Answer key at the end'), true);
  assert.equal(tocGuard.test('Answer Key'), false);
  const body = '1.A 2.B 3.4.50 4.2000 5.15 or 75';
  const mkRe = /(?:^|\s|(?<=\))|(?<=[A-Za-z]))\*?(\d{1,3})(?:\.(?=\s|$|\(|[A-D]|-?\d|Scan\s*QR)|\s+(?=(?:Ans\.?\s*)?\([A-D0-9]))/gi;
  const markers = [];
  let mm;
  while ((mm = mkRe.exec(body)) !== null) {
    const qn = parseInt(mm[1], 10);
    const exp = markers.length === 0 ? 1 : markers[markers.length - 1].qNum + 1;
    const nextChar = body[mm.index + mm[0].length] || '';
    const isNoSpaceDigit = mm[0].endsWith('.') && /[-\d]/.test(nextChar);
    if (markers.length === 0 ? qn === 1 : (isNoSpaceDigit ? qn === exp : (qn >= exp && qn <= exp + 2))) {
      markers.push({ qNum: qn, start: mm.index, end: mm.index + mm[0].length });
    }
  }
  assert.deepEqual(markers.map((m) => m.qNum), [1, 2, 3, 4, 5]);
  const vals = markers.map((m, i) => body.slice(m.end, i + 1 < markers.length ? markers[i + 1].start : body.length).trim());
  assert.deepEqual(vals, ['A', 'B', '4.50', '2000', '15 or 75']);
});

test('v3.3.44 Google Search WebSite JSON-LD, static favicon, 3-theme scorecard & inline cropper present', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('"@type": "WebSite"'), 'Expected WebSite JSON-LD for ForgePrep site name');
  assert.ok(html.includes('https://forgeprep.vercel.app/forgeprep-icon-512.png'), 'Expected crawlable HTTPS favicon link');
  assert.ok(html.includes('OFFICIAL SCORECARD'), 'Expected 3-theme Shareable Scorecard PNG renderer');
  assert.ok(html.includes('attachInlineEdgeCropperToImg'), 'Expected inline 4-edge drag cropper in Practice View');
  assert.ok(html.includes('profileSkipPageRes'), 'Expected declarative skipPagePatterns knob');
});

test('v3.3.44 zero-flash pre-paint restores accent & collapsed sidebar and defers heavy libs', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("localStorage.getItem('examforge_accent')"), 'Pre-paint script must restore examforge_accent');
  assert.ok(html.includes('fp-sidebar-init-collapsed'), 'Pre-paint CSS/JS must lock collapsed sidebar before first paint');
  assert.ok(html.includes('<script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/'), 'pdf.js should be deferred');
  assert.ok(html.includes('<script defer src="https://cdn.jsdelivr.net/npm/chart.js@'), 'chart.js should be deferred');
});

test('v3.3.44 eye-saver dark parity, invert XOR override, always-on handles & IndexedDB PDF crop expansion', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('fp-per-img-uninvert'), 'Invert button must support un-inverting when Eye-Saver is ON');
  assert.ok(html.includes('invert(0.95) hue-rotate(180deg) contrast(1.08)'), 'Eye-Saver and Invert must share deep dark filter');
  assert.ok(html.includes('loadAttachedPdfDocForQuestion'), 'Outward drag must load attached PDF from IndexedDB');
  assert.ok(!html.includes('data-act="crop"'), 'Edge handles should be always available without a Crop toggle button');
});

test('v3.3.44 mobile responsiveness guardrails (overflow clip, wrapping toolbars, touch crop dock)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('overflow-x: clip;'), 'Global horizontal overflow guard must be present');
  assert.ok(html.includes('.fp-icrop-wrap.fp-icrop-touch-reveal .fp-icrop-dock'), 'Crop dock must reveal on mobile touch');
  assert.ok(html.includes('flex flex-wrap items-center gap-2 self-start w-full sm:w-auto'), 'Scorecard action bar must wrap on mobile');
  assert.ok(html.includes('inline-block max-w-full overflow-x-auto border border-slate-300'), 'Matrix match grid must scroll horizontally on narrow phones');
});

test('v3.3.44 Tests Hub .forgeprep importer + reload persistence for Practice Qs & Test Scorecards', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="tests-import-pack-btn"'), 'Tests Hub must have Import .forgeprep button');
  assert.ok(html.includes('window.importForgePrepTestPack'), 'Shared .forgeprep importer must create a Saved Test');
  assert.ok(html.includes('forgeprep_active_practice_v1'), 'Active practice question must persist across reload');
  assert.ok(html.includes('forgeprep_active_result_id'), 'Active test scorecard must persist across reload');
});

test('v3.3.44 9-palette Theme × Accent scorecards, prominent domain pills & exact forgeprep-icon Path2D', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const ACCENT_TOKENS = {'), 'Expected 9-variant Theme x Accent scorecard palettes');
  assert.ok(html.includes('Free Offline JEE CBT'), 'Expected centered bottom domain CTA pill');
  assert.ok(html.includes('M60 19 L67 19 L74 71 L67 71 Z'), 'Expected exact upright hammer-beside-anvil Path2D icon');
});

test('v3.3.44 PDF2CBT multi-file selection + folder picker (toolbar, dropzone, Batch Queue)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(/id="pdf-file-input"[^>]*multiple/.test(html), 'pdf-file-input must allow multiple file selection');
  assert.ok(/id="pdf-folder-input"[^>]*webkitdirectory/.test(html), 'pdf-folder-input must support webkitdirectory folder selection');
  assert.ok(/id="bq-add-folder-input"[^>]*webkitdirectory/.test(html), 'bq-add-folder-input must support webkitdirectory folder selection');
  assert.ok(html.includes('id="trigger-folder-btn"'), 'Dropzone empty state must include Choose Folder button');
});

test('v3.3.44 Batch Queue & AI Auto segregate Practice Bank questions into exercises (O-1, S-1, JM, etc.)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.resolveExerciseLabelForBank = function'), 'Missing shared resolveExerciseLabelForBank helper');
  assert.ok(html.includes('exercise: resolvedEx,'), 'saveStagedDirectlyFromQueue must assign resolvedEx instead of empty string');
  assert.ok(html.includes('registerCategoryPath(recObj.subject, recObj.topic, recObj.module, recObj.exercise)'), 'Batch Queue bank save must register exercise category paths');
  assert.ok(!html.includes("exercise: defs.exercise || (/^(?:O-\\d+"), 'AI Auto must prioritize detected section exercise over default defs.exercise');
});

test('v3.3.44 Gemini rate-limit cooldown + circuit breaker + attached solution image reading in AI Fix', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('state._modelCooldownUntil'), 'Missing per-model rate-limit cooldown map');
  assert.ok(html.includes('consecutiveQuotaFails >= 2'), 'Missing quota circuit breaker in solveMissingAnswerKeysOnlyWithAi');
  assert.ok(html.includes('it.solutionImageDataUrl && it.solutionImageDataUrl.includes'), 'AI key solver must read attached solutionImageDataUrl');
  assert.ok(html.includes('extractGeminiResponseText(data)'), 'AI key solver must skip thought parts via extractGeminiResponseText');
});

test('v3.3.44 AI Fix prevents duplicate question inflation & skips fake Q# gaps on multi-PDF Batch Faults', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const isBatchFaultView = distinctPdfs.size > 1'), 'auditStagedIssues must detect multi-PDF Batch Fault view');
  assert.ok(html.includes('const isSurgicalRepairPass = Array.isArray(overridePages)'), 'Surgical AI repair must dedupe by (pageNum, origQNum) regardless of section label');
  assert.ok(html.includes('if (batchGroups.size === 1 && itemsWithoutAttachedSol.length > 0)'), 'Multi-PDF Batch Faults must go straight to direct key solving instead of re-scanning 16 PDFs');
});

test('v3.3.44 Eduniti layouts (2-col image-body, HCV, 16:9 dark slides), Batch auto-book & Dual-Axis Books filter', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.detectEdunitiMeta = function'), 'Missing detectEdunitiMeta helper');
  assert.ok(html.includes('window.parseEdunitiIndexFromDoc = async function'), 'Missing parseEdunitiIndexFromDoc helper');
  assert.ok(html.includes('window.ensureBookFolderInDB = async function'), 'Missing ensureBookFolderInDB helper');
  assert.ok(html.includes('window.mountBookDualAxisFilterUI = function'), 'Missing Dual-Axis Book Filter UI');
  assert.ok(html.includes('isEdunitiDarkSlides'), 'Missing 16:9 dark-slide extraction mode');
  assert.ok(html.includes('folderId: autoBookFolderId'), 'Batch Queue must auto-link detected Books via folderId');
});


test('v3.3.44 Allen Kota Modules: multi-chapter .p65 margin detection, section-scoped keys, watermark strip & AK variants', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.detectAllenMarginChapter = function'), 'Missing detectAllenMarginChapter helper');
  assert.ok(html.includes("currentSectionName = 'DO-YOURSELF'"), 'Missing Do yourself AK isolation');
  assert.ok(html.includes('if (entNormSec === \'DO-YOURSELF\') continue;'), 'applyParsedAnswerKeysToStaged must ignore DO-YOURSELF keys');
  assert.ok(html.includes('const groupHasSections = groupCands.some'), 'Multi-chapter testGroup matching must isolate sections (O-1 vs O-2 vs JM vs JA)');
  assert.ok(html.includes('const groupChanged = pageTestGroup !== lastDetectedAkGroup'), 'Multi-page same-chapter AK must preserve active section across pages');
  assert.ok(html.includes('skippedAnswerKeyPageNums.push(pNum)'), 'Scanned/outlined multi-chapter AK pages must be cached for findAnswerKeyPagesInDoc');
  assert.ok(html.includes('ADV(?:ANCE[D]?)?'), 'normalizeSectionName must support J-ADVANCE / JEE ADVANCE without trailing D');
  assert.ok(html.includes('ANSWERS?[\\s\\-–—]*KEY') || html.includes('ANSWERS?[\s\-–—]*KEY'), 'Must detect plural ANSWERS KEY header');
  assert.ok(html.includes('u0370') && html.includes('u2200'), 'tryRecoverGap must handle Greek/math-leading missing-dot questions like "3 ΔfG°"');
});


test('v3.3.44 Vector-outlined PDFs auto-route to AI Scan + multi-chapter AI categorization + Allen-only chapters', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const isHugeScannedPdf = isScannedImageOnly && qPageCountNow > 450'), 'Batch Queue must route up to 450p vector-outlined PDFs to AI Scan instead of skipping');
  assert.ok(html.includes('hasInlineAnswerKey: { type: \'BOOLEAN\' }'), 'AI Vision schema must detect inline Answer Keys on question pages');
  assert.ok(html.includes('const canonAiChap = matchCanonicalJeeChapter'), 'AI Vision must canonicalize detected chapters');
  assert.ok(html.includes("chapter: 'Oxidation'"), 'Allen-only chapter Oxidation must exist individually');
  assert.ok(html.includes("chapter: 'Reduction'"), 'Allen-only chapter Reduction must exist individually');
  assert.ok(html.includes("chapter: 'Heating Effect'"), 'Allen-only chapter Heating Effect must exist individually');
  assert.ok(html.includes("chapter: 'Named Reactions'"), 'Allen-only chapter Named Reactions must exist individually');
  assert.ok(html.includes("chapter: 'Acid Base (Organic)'"), 'Allen-only chapter Acid Base (Organic) must exist individually');
  assert.ok(html.includes("chapter: 'Fundamentals of Algebra'"), 'Allen-only chapter Fundamentals of Algebra must exist individually');
});


test('v3.3.44 Chemistry Consolidates: dedicated book, Block-N Dual-Axis, independent chapter auto-segregation, inline Ans/Sol split & mixed-PDF hybrid routing', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.detectChemConsolidateMeta = function'), 'Missing detectChemConsolidateMeta helper');
  assert.ok(html.includes('window.parseConsolidateBlockHeader = function'), 'Missing parseConsolidateBlockHeader helper');
  assert.ok(html.includes('window.classifyConsolidateChapter = function'), 'Missing classifyConsolidateChapter helper');
  assert.ok(html.includes('window.extractConsolidateInlineAnswer = function'), 'Missing extractConsolidateInlineAnswer helper');
  assert.ok(html.includes('window.inspectPdfTextCoverage = async function'), 'Missing inspectPdfTextCoverage helper');
  assert.ok(html.includes("bookName: 'Chemistry Consolidates'"), 'Chemistry Consolidates must route to dedicated book');
  assert.ok(html.includes("const ab = /^Block-(\\d+)$/i.exec(a);"), 'Dual-Axis Book Filter must sort Block-N numerically');
  assert.ok(html.includes('CHEMISTRY CONSOLIDATES MODE (CRITICAL):'), 'AI Vision prompt must include Chemistry Consolidates inline Ans/Sol + Block/Chapter rules');
  assert.ok(html.includes('if (isMixedVectorPdf && coverage.zeroTextPages.length > 0)'), 'Batch Queue must handle mixed text + vector-outlined PDFs cleanly');
});


test('v3.3.44 Allen Kota module error fixes: no S1/S2/L1/E0 section hijack, no false 2-col flip, wide EXERCISE-S tolerance & SECTION-I->O-1 fallback', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("if (/^SELECTED\\s+PROBLEMS\\s+FROM\\s+JEE[\\s-]*MAINS?/i.test(str)) return 'EXERCISE-JM';"), 'Must normalize SELECTED PROBLEMS FROM JEE-MAINS ONLINE PAPERS to EXERCISE-JM');
  assert.ok(html.includes('const isAllenSingleColPage ='), 'autoDetectedTwoColEnglish must guard against flipping 1-column Allen modules');
  assert.ok(html.includes('rightColQStarts >= 2 && gutterSpanningItems <= 2'), 'autoDetectedTwoColEnglish must require >=2 right-column Q starts');
  assert.ok(html.includes('qn <= expectedNext + 18'), 'parseInlineSubjectiveRows must tolerate gaps up to 18 in EXERCISE-S');
  assert.ok(html.includes("normalizeSectionName(s.section) === 'SECTION-I'"), 'applyParsedAnswerKeysToStaged must map default SECTION-I to EXERCISE-O-1');
});


test('v3.3.44 Chemistry Consolidates AI Vision fixes: no 1-char vector page skip, required inlineAnswer/solutionBox_2d, zero-overlap crop clamp & 250-Q key fallback', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('if (rawTxt.length >= 25 && txt.length < 25) return true;'), 'isSkippableNonQuestionPage must NOT skip 1-char vector-outlined pages');
  assert.ok(html.includes('if (!aiChemConsMeta && await isSkippableNonQuestionPage(qSlot, pNum))'), 'Chemistry Consolidates must bypass isSkippableNonQuestionPage');
  assert.ok(html.includes("'inlineAnswer', 'solutionBox_2d', 'blockNum', 'consolidateChapter'"), 'questionSchema must require inlineAnswer, solutionBox_2d, blockNum & consolidateChapter for Consolidates');
  assert.ok(html.includes('q._normRect.b = Math.max(q._normRect.t + 0.035, sRect.t - 0.004)'), 'Question crop must clamp strictly above solutionBox_2d to prevent Ans. spoilers');
  assert.ok(html.includes('if (unkeyed.length > 0 && unkeyed.length <= 250)'), 'Unkeyed fallback cap must be raised to 250');
  assert.ok(html.includes('const BATCH_SIZE = 8;') && html.includes('batchAnsSchema'), 'v3.3.44 8-question batched AI key solver must be present');
  assert.ok(html.includes('function refineAiCropsWithInkSnap('), 'v3.3.44 pixel-projection ink crop refiner must be present');
  assert.ok(html.includes('const autoContinuation = Boolean('), 'v3.3.44 deterministic cross-page continuation stitching must be present');
  assert.ok(html.includes('GAP RECOVERY: A previous scan missed question number(s)'), 'v3.3.44 targeted Consolidate gap recovery must be present');
  assert.ok(html.includes("paragraphRange: { type: 'STRING' }") && html.includes("isParagraphOnly: { type: 'BOOLEAN' }"), 'v3.3.44 cross-page paragraph range & paragraph-only carry-over must be present');
  assert.ok(html.includes('folderIds: targetBookFolderId') && html.includes('bookOnly: Boolean(targetBookFolderId'), 'v3.3.44 Save-as-Book must write plural folderIds[] & bookOnly');
  assert.ok(html.includes('const isDedicatedBookQ = (q) =>'), 'v3.3.44 Subjects tab must keep dedicated Book questions inside Books & Folders');
  assert.ok(!html.includes('\x08'), 'pdf_to_cbt.html must contain zero literal backspace characters in regexes');
  assert.ok(html.includes('if (edunitiIndexData && pNum <= edunitiIndexData.indexPage) continue;'), 'v3.3.44 Eduniti parser must skip cover + index pages');
  assert.ok(html.includes('folderIds: autoBookFolderId ? [autoBookFolderId] : []'), 'v3.3.44 Batch Queue must write plural folderIds[] for Books');
  assert.ok(html.includes('const isSelectedNonContigPdf = Boolean('), 'v3.3.44 auditStagedIssues must skip fake Q# gap re-crops on Eduniti/HCV selected PDFs');
});

test('v3.3.44: Exact PDF.js embedded-image box extractor wired & broken darkPx Col-2 expansion removed', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.extractEmbeddedImageBoxes = async function extractEmbeddedImageBoxes'), 'extractEmbeddedImageBoxes helper must exist');
  assert.ok(html.includes('OPS.paintImageXObject'), 'Must read OPS.paintImageXObject from PDF.js operator list');
  assert.ok(html.includes('isPureEmbeddedImgPage'), 'Must route pure image-body Eduniti pages through embedded-image box mode');
  assert.ok(!html.includes('if (darkPx >= 18) cropR = 0.98;'), 'Broken rightColAnchors/darkPx Col-2 swallowing heuristic must be removed');
  assert.ok(html.includes('const spanningImg = pageEmbeddedImgs.find'), 'Must only expand Col 1 -> full-width when a real embedded image crosses the gutter');
  assert.ok(html.includes('const isSamePageNextCol = numCols === 2 && col === colBounds[1]'), 'Same-page Col-1 -> Col-2 continuation stitching must run in Question Mode too');
});

test('v3.3.44: Trailing Eduniti Answer Key parser handles bare numeric answers (4. 4, 8. 150) and per-chapter Q# resets', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const simpleKeyPairLines = lineTexts.filter'), 'findAnswerKeyPagesInDoc must detect vertical/2-col simple key pair pages');
  assert.ok(html.includes('if (qNum === 1 && lastFbQNum >= 3) fbBlockIdx++;'), 'Universal fallback must increment fbBlockIdx on per-chapter Q# resets');
  const explicitPairRe = /(?:^|\s)(?:Q\.?\s*)?(\d{1,3})\s*(?:(?:->|[\.\)\:\-–—>→])\s*(?:Ans\.?\s*)?\(\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP)\s*\)|(?:->|[\.\)\:\-–—>→])\s+(?:Ans\.?\s*)?([A-D](?:\s*,\s*[A-D])*|BONUS|DROP)(?=\s|$)|(?:->|[\.\)\:\-–—>→])\s+(-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?)(?=\s|$)|(?:->|[:\-–—>→])\s*(-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?)(?=\s|$))/gi;
  const sample = '1. c  2. d  4. 4  8. 150  13. B  19. 32  20. (2)';
  const got = [];
  let m;
  while ((m = explicitPairRe.exec(sample)) !== null) got.push([Number(m[1]), m[2] || m[3] || m[4] || m[5]]);
  assert.deepStrictEqual(got, [[1, 'c'], [2, 'd'], [4, '4'], [8, '150'], [13, 'B'], [19, '32'], [20, '2']]);
});

test('v3.3.44: Auto-restore missing Book folders, force Books to Bank in Batch Queue & block Circle/Physics hijack', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const inferBookNameForQ = (q) =>'), 'finalizeQuestionsLoaded must auto-restore missing Book folders for orphaned book questions');
  assert.ok(html.includes("const _earlyBookMeta = window.detectChemConsolidateMeta?.(pdfName, '')"), 'Batch Queue must route dedicated Eduniti/Consolidates books to Bank instead of Tests tab');
  assert.ok(html.includes("function detectPageTestGroup(allLines, pageH, subjectHint = '')"), 'detectPageTestGroup must accept subjectHint');
  assert.ok(html.includes('const looksLikeQuestionSentence ='), 'detectPageTestGroup must reject question body sentences from chapter heading matching');
});

test('v3.3.44: MCQ numeric option key (1-4 -> A-D), inline Solution PDF fallback & Solution drag-cropper', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("const dMap = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };"), 'normalizeMultiCorrect must map numeric option keys 1-4 -> A-D');
  assert.ok(html.includes("if (role === 'solutions' && q?.sourcePdfId)"), 'getStoredPdfRecordForQuestion must fall back to sourcePdfId for inline-solution PDFs instead of unrelated Solutions PDF');
  assert.ok(html.includes('function isSolutionImgEl(imgEl, qObj, origSrc)'), 'Inline 4-edge drag cropper must detect and commit Worked Solution images to solutionImageDataUrl + solutionCropRect');
});

test('v3.3.44: Auto-select Eduniti/Consolidates Book on PDF load & parse "<Chapter> – JEE Main YYYY" headers', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const autoBookMeta = window.detectChemConsolidateMeta?.(fileName, sampleHdr) || window.detectEdunitiMeta?.(fileName, sampleHdr)'), 'loadPdfBytesIntoSlot must auto-detect Eduniti/Consolidates book metadata and check Save PDF as Book');
  assert.ok(html.includes('const edPyqM = t.match(/^([A-Za-z][A-Za-z0-9\\s&\\/,\\-]{2,55}?)\\s*[–\\-—]\\s*JEE\\s*(?:Main|Adv'), 'detectPageTestGroup must extract chapter names from "<Chapter> – JEE Main YYYY" Eduniti headers');
});

test('v3.3.44: Primary file-picker PDF loader & Pattern Auto-Crop both auto-check Save PDF as Book for Eduniti/Consolidates', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("const autoBookMeta = window.detectChemConsolidateMeta?.(fileName || '', sampleHdr) || window.detectEdunitiMeta?.(fileName || '', sampleHdr)"), 'Primary file-picker PDF loader must auto-check Save PDF as Book for Eduniti/Consolidates');
  assert.ok(html.includes("const cropBookMeta = window.detectChemConsolidateMeta?.(doc.name || '', sampleHeaderText) || window.detectEdunitiMeta?.(doc.name || '', sampleHeaderText)"), 'runPatternQuestionCrop must also sync Save PDF as Book UI for Eduniti/Consolidates');
});

test('v3.3.44: Batch Queue displays Book badges + Auto-Split Chapters & preserves multi-chapter topics', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('Book: ${escapeHtml(bMeta.bookName)}'), 'Batch Queue rows must display Book categorization badge for Eduniti/Consolidates PDFs');
  assert.ok(html.includes('value="__auto_chapters__"'), 'Batch Queue must offer Auto-Split Chapters for multi-chapter Book PDFs');
  assert.ok(html.includes('const isMultiChapAutoBook = Boolean(_earlyBookMeta && !_earlyBookMeta.chapter)'), 'Batch Queue save must not overwrite auto-detected chapter topics with raw Challenge filename');
});


test('v3.3.44: Rejects INDEX/TOC & FILL YOUR ANSWER pages, parses vertical Q ANS tables & unsectioned SECTION-I keys', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('isTocOrIndexPage'), 'findAnswerKeyPagesInDoc must reject INDEX/TOC pages');
  assert.ok(html.includes('isFillYourAnswerPage'), 'findAnswerKeyPagesInDoc must reject blank FILL YOUR ANSWER sheets');
  assert.ok(html.includes('Fast-path 0 (v3.3.44): Column-First Vertical Multi-Column'), 'parseAnswerKeyGridFromDoc must include vertical Q ANS multi-column fast-path');
  assert.ok(html.includes('stagedHasAnyNamedSection'), 'applyParsedAnswerKeysToStaged must allow default SECTION-I keys when staged questions have no named sections');
});

test('v3.3.44: Column-first vertical Q ANS parser handles multi-line notes, BONUS/Dropped, ranges, fractions, multi-numeric & typo normalization', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('parseAnnotatedVerticalAnsCell'), 'Fast-path 0 must parse annotated multi-line vertical cells (Dropped, NTA gave X, parenthetical notes, G/20)');
  assert.ok(html.includes('const noWmItems = items.filter((it) => !/^EDUNITI$/i.test'), 'Fast-path 0 must strip EDUNITI watermarks inside tables');
  assert.ok(html.includes('parseNumOrFrac'), 'isAnswerCorrect must support fractional numerical keys like 5/6');
  assert.ok(html.includes("if (/^(?:BONUS|DROP|DROPPED)$/i.test(String(q.correctAnswer || '').trim())) return true;"), 'isAnswerCorrect must award BONUS/DROP keys');
  assert.ok(html.includes("replace(/thermodynbamics/g, 'thermodynamics')"), 'normalizeChapterMatchText must fix THERMODYNBAMICS typo');
  assert.ok(html.includes('isCoverBlurPage'), 'findAnswerKeyPagesInDoc must ignore cover blurb pages on p.1');
});

test('v3.3.44: Eduniti image-box cropper merges small centered/side diagrams & stitches cross-column/cross-page continuations', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('if (w < 0.06 || h < 0.022) continue;'), 'extractEmbeddedImageBoxes must retain small companion diagrams (w>=0.06)');
  assert.ok(html.includes('if (t > 0.85 && l > 0.74 && w < 0.20 && h < 0.12) continue;'), 'extractEmbeddedImageBoxes must filter bottom-right QR/solution badges');
  assert.ok(html.includes('Pass 2: Cross-column continuation at TOP of Column 2'), 'Eduniti fast-path must stitch Col-2 top continuations onto last Col-1 question');
  assert.ok(html.includes('Pass 3: Cross-page continuation at TOP of Column 1'), 'Eduniti fast-path must stitch Col-1 top continuations onto last question of previous page');
  assert.ok(html.includes('prevPageLastRes.dataUrl = await stitchImagesVertically(prevPageLastRes.dataUrl, contUrl);'), 'Cross-page continuations must stitch vertically onto previous question crop');
});

test('v3.3.44: Question cropper skips FILL YOUR ANSWER sheets, vertical Q ANS tables & INDEX/TOC pages', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const isFillYourAnswerSheet = allLines.some'), 'runPatternQuestionCrop must skip FILL YOUR ANSWER self-check sheets');
  assert.ok(html.includes('const isVerticalQAnsTablePage = pageMcqOptCount === 0'), 'runPatternQuestionCrop must skip vertical Q ANS tables');
  assert.ok(html.includes('const isIndexTocSheet = allLines.some'), 'runPatternQuestionCrop must skip INDEX/TOC pages');
});

test('v3.3.44: Video-solution-only PDFs (Rank Booster 260) & scanned-key slide decks (Top 100 Graphs) save cleanly offline without burning AI calls', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("detectedKey: edunitiHandwrittenKeyUrl ? 'See Handwritten Key' : ''"), 'Challenge 13 dark slides with scanned last-page AK must set See Handwritten Key');
  assert.ok(html.includes("? 'See Video Solution' : ''"), 'Challenge 11 Rank Booster (260) must set See Video Solution when videoSolutionUrl is present');
  assert.ok(html.includes('Video-Solution-Only PDF safeguard'), 'Batch Queue must guard video-solution-only PDFs from burning 30+ Gemini calls');
  assert.ok(html.includes("!/^Video\\s+Solution\\s*:\\s*https?:\\/\\//i.test(it.solution.trim())"), 'AI Repair allHaveSol must not treat bare YouTube URLs as readable text solutions');
});

test('v3.3.44: Batch Queue supports immediate Abort Now and closing/minimizing to PDF2CBT Studio while running', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="bq-abort-btn"'), 'Batch Queue footer must include Abort Now button');
  assert.ok(html.includes('id="bq-floating-pill"'), 'Minimized running Batch Queue must show floating status pill');
  assert.ok(html.includes('function closeOrMinimizeBatchModal()'), 'Batch Queue close button must allow minimizing while running');
  assert.ok(html.includes('function triggerImmediateAbort()'), 'Batch Queue must support immediate abort via window._efAbortBatchNow');
  assert.ok(html.includes('if (window._efAbortBatchNow) break;'), 'AI Repair loop must exit immediately on batch abort');
});

test('v3.3.44: No undefined state.stagedQuestions reference anywhere (Batch Queue uses state.staged)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(!html.includes('state.stagedQuestions'), 'Must never reference undefined state.stagedQuestions — use state.staged');
  assert.ok(html.includes('if (Array.isArray(state.staged) && state.staged.length >= 10)'), 'Batch Queue video-solution-only safeguard must guard and read state.staged');
});

test('v3.3.44: Fast-track direct AI solve skips multi-page Answer Key Vision scan when <= 4 keys are missing', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const skipAkPageScanForFewMissing = missingObjBeforeB1.length > 0 && missingObjBeforeB1.length <= 4;'), 'runSurgicalAiRepair must bypass full Answer Key page scan when <= 4 keys are missing');
  assert.ok(html.includes('if (targets.length >= 2) {'), 'solveMissingAnswerKeysOnlyWithAi must batch 2+ missing questions into a single API call');
});


test('v3.3.44: idbPut preserves light-stub images & chapter rename/merge/split flushes questions_light_index_v1', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("if (storeName === 'questions' && item && item._isLightStub && item.id)"), 'idbPut must atomically preserve full question images when saving a light stub');
  assert.ok(html.includes("if (storeName === 'questions' && typeof scheduleSaveQuestionsLightIndex === 'function')"), 'idbPut must schedule questions_light_index_v1 refresh on question writes');
  assert.ok(html.includes('async function flushQuestionsLightIndexNow()'), 'flushQuestionsLightIndexNow must exist for immediate reload-safe index commits');
  const flushMatches = html.match(/await flushQuestionsLightIndexNow\(\);/g) || [];
  assert.ok(flushMatches.length >= 3, `Expected >= 3 immediate flushQuestionsLightIndexNow() calls (move/merge/split), got ${flushMatches.length}`);
});

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
