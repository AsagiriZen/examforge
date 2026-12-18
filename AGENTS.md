# ForgePrep (PDF2CBT Studio) — Project Specification & Agent Rules (`AGENTS.md`)

> **Drop this file into the root of `AsagiriZen/examforge`.** Antigravity (IDE & CLI) reads `AGENTS.md` automatically as the authoritative specification, architecture reference, and set of non-negotiable engineering rules for this repository.

---

## 1. Project Identity & Production Environment

- **App Name:** ForgePrep (formerly ExamForge / PDF2CBT Studio)
- **Production URL:** `https://forgeprep.vercel.app/`
- **GitHub Repository:** `AsagiriZen/examforge`
- **Hosting:** Vercel Hobby (project name: `examforge`, auto-deploys from `main`)
- **Current Version:** **`v3.3.49`** (**71/71** unit & regression tests passing, **7/7** Playwright E2E smoke tests passing)
- **Architecture:** Offline-first Progressive Web App (PWA). Source modules live cleanly under `src/` (`src/html/*.html`, `src/js/*.js`, `src/styles.css`, `src/tailwind.input.css`) and assemble into `index.html` via `node scripts/build.mjs` (including pre-compiled Tailwind CSS), paired with a Service Worker (`sw.js`), declarative parser profiles (`profiles.json`), Node regression suite (`tests/run_tests.mjs`), Playwright E2E suite (`tests/e2e.spec.mjs`), and a single Vercel serverless error-reporting endpoint (`api/report-error.js`).
- **Developer Environment:** Windows 11 laptop — **Intel Core i3 (13th Gen)**, **8 GB DDR4 RAM**, Intel UHD Graphics, **Brave browser** (Shields lowered for `forgeprep.vercel.app`), Python 3.11 + Node.js LTS + Git for Windows. Keep local workflows, dev servers, and tests lightweight for 8 GB RAM.

---

## 2. Repository File Map

| File | Role | Notes |
| --- | --- | --- |
| `index.html` (built from `src/`) | Assembled PWA UI, pre-compiled Tailwind + CSS, IndexedDB store, PDF.js parser, AI Vision, CBT engine, Practice Bank, Scorecards, P2P Sync | Edit `src/` modules and run `node scripts/build.mjs` to assemble `index.html`. Inline `<script>` blocks must pass `node --check`. |
| `sw.js` | Offline Service Worker cache | `CACHE_NAME = 'examforge-offline-v3.3.49'`. Must stay in exact lockstep with `index.html`. |
| `profiles.json` | Declarative coaching/book PDF layout rules | Validated by strict schema + security gates in `tests/run_tests.mjs`. |
| `tests/run_tests.mjs` | Node.js automated regression & syntax test suite | Run `node tests/run_tests.mjs` before **every** commit/push. Currently **71/71 PASS**. |
| `tests/e2e.spec.mjs` | Playwright Chromium-only E2E smoke suite | Run `npm run test:e2e` on-demand (`workers: 1`). Currently **7/7 PASS**. |
| `api/report-error.js` | Vercel serverless endpoint for user error-ZIP reports | 45 MB cap, 5/hr per-IP rate limit, prompt-injection sanitization, Discord webhook + GitHub `repository_dispatch`. |
| `vercel.json` | Security headers & Vercel routing config | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `CSP`. |
| `scripts/auto_improve_profiles.mjs` | GitHub Actions script for JSON-only profile auto-improvement | Prioritizes `gemini-3.5-flash-lite` with live model discovery & 35s fetch timeouts. |
| `.github/workflows/auto-improve-profiles.yml` | CI workflow triggered by `repository_dispatch` | Hard security gate blocks edits to any file outside `profiles.json`. |
| `robots.txt` & `sitemap.xml` | SEO & Google Search Console indexing | Active in GSC. |
| `forgeprep-icon-512.png`, `forgeprep-og.jpg` | PWA icon & Open Graph / Discord / Twitter social embed | Keep exact icon geometry (`Path2D` in scorecard canvas). |
| `package.json` | Repo metadata & scripts | Minimal dependencies. |

---

## 3. Non-Negotiable Engineering & Product Rules

**Never violate these rules under any circumstances:**

### 3.1 Lockstep Version-Bumping Rule
On **every** change to `index.html` (`pdf_to_cbt.html`), you MUST bump the version string (`v3.3.XX`) in **exact lockstep** across all of these locations:
1. `index.html` — visible sidebar version badge
2. `index.html` — `appVersion` constant/field (all occurrences)
3. `index.html` — `CURRENT_APP_VERSION` constant
4. `index.html` — offline update toast/label
5. `sw.js` — `CACHE_NAME = 'examforge-offline-v3.3.XX'`
6. `tests/run_tests.mjs` — version assertions & version-labeled tests

Never bump `sw.js` alone without bumping the visible app version, and never bump `index.html` without updating `sw.js`.

### 3.2 Mandatory Verification & Syntax Gate
Before finishing **any** edit:
1. Extract and syntax-check all inline `<script>` blocks (handled automatically by `node tests/run_tests.mjs`).
2. Run `node tests/run_tests.mjs` and confirm **100% PASS** (currently `46/46`).
3. Add a new regression test in `tests/run_tests.mjs` for every bug fix or new parser/persistence rule.

### 3.3 Mandatory `<head>` Tags (Preserve Verbatim)
Always preserve in `<head>` of `index.html`:
```html
<meta name="google-site-verification" content="8k_NFKVGtyy-GsLq0DktsrrRMbW_GW4OOyw7-6XoonA" />
```
Also preserve the `WebSite` JSON-LD block, static favicon, and Open Graph / Twitter Card meta tags (`forgeprep-og.jpg`).

### 3.4 Strict Security & Privacy Rules
- **API Key Isolation:** Strictly strip `geminiApiKey` from **all** exports, imports, `.forgeprep` test packs, JSON backups, error-report ZIPs, and P2P WebRTC sync payloads. Never log or transmit the user's Gemini API key anywhere except direct calls to Google's Gemini API.
- **Zero Cloud Storage:** All user data (questions, crops, tests, scorecards, settings) stays 100% local in **IndexedDB** + `localStorage`. Multi-device sync uses **encrypted P2P WebRTC via PeerJS** with QR pairing only.
- **No Native Browser Dialogs:** Never use `window.alert()`, `window.confirm()`, or `window.prompt()`. Always use ForgePrep's custom in-app modals and toasts.
- **Serverless Safety (`api/report-error.js`):** Preserve the 45 MB payload cap, per-IP rate limiting (5/hr), `allowed_mentions: { parse: [] }`, and prompt-injection sanitization.

### 3.5 IndexedDB Persistence & Light-Stub Invariants (`v3.3.44+`)
- **`questions_light_index_v1` Sync:** ForgePrep boots from `idbGet('meta', 'questions_light_index_v1')` for fast, low-RAM startup. Any bulk mutation (Rename, Move, Merge, Split, P2P Sync, Batch Import, Auto-Categorize) MUST call `await flushQuestionsLightIndexNow()` before completing so an immediate reload never shows stale chapters or vanished questions.
- **Light-Stub Image Protection:** Questions in `state.questions` are RAM-lightweight stubs (`_isLightStub: true`, with base64 images stripped). `idbPut('questions', item)` atomically merges existing `imageDataUrl`, `solutionImageDataUrl`, `paragraphImageDataUrl`, `answerKeyImageDataUrl`, and `extraImages` from IndexedDB before writing — never bypass this guard.

### 3.6 Strict Product & UI Constraints
- **Exam Scope:** **JEE Main & JEE Advanced only.** Do NOT add a NEET mode.
- **Subjective Questions Exclusion:** Never include `Subjective` questions inside Mock Tests, Custom Tests, or Timed Sprints (they belong in Practice Bank / Books for self-evaluation only).
- **Staged Array Identifier:** The staged question crops array is **`state.staged`** — **NEVER** write `state.stagedQuestions` (banned by Test #44).
- **3-Theme System:** Themes cycle strictly in order: **Light → Soft Grey (Eye-Care) → Dark → Light**, paired with accent palettes (9 Theme × Accent combinations for Scorecards). Keep authentic **NTA Light Mode** inside NTA CBT exams.
- **Zero-Flash Pre-Paint:** Keep the pre-paint `<script>` in `<head>` that restores theme, accent, and collapsed sidebar state before first paint and defers heavy external libraries.
- **Desktop vs. Mobile Isolation:** Never break Desktop UI layout when making mobile responsiveness tweaks.
- **Practice Bank Header:** Keep the Practice Bank header clean — do **not** re-add a `+ Add Q` button there.
- **Default Timing:** Default time-per-question is `2.4 min/Q` with a `0.1 min` slider step.

---

## 4. Core Functional Modules & Requirements

### 4.1 PDF2CBT Extraction Engine (Offline-First + Hybrid AI)
- **Multi-File & Folder Input:** Single PDF, multi-PDF (`multiple`), drag-and-drop, and folder upload (`webkitdirectory`).
- **Offline Pattern Auto-Crop (`runPatternQuestionCrop`):** PDF.js text layer + exact embedded-image bounding box extractor (`extractEmbeddedImageBoxes`), companion diagram merging, cross-column & cross-page continuation stitching (`stitchImagesVertically`), non-question page rejection (`INDEX`/`TOC`, `FILL YOUR ANSWER`, cover blurbs, vertical `Q ANS | Q ANS` tables), and exercise header normalization (`O-1`, `O-2`, `S-1`, `S-2`, `EXERCISE-JM`, `EXERCISE-JA`, `GR # XX`, `RCT # XX`).
- **Answer Key Parsers:** Fast-Path 0 column-first vertical `Q ANS` parser with `parseAnnotatedVerticalAnsCell` (`BONUS`/`DROP`, NTA notes, ranges, fractions, multi-correct `1,2,4` → `A,B,D`, symbolic `Subjective`), universal inline regexes (PW, Allen, ExamGOAL, Chemistry Consolidates), and MCQ numeric `1–4` → `A–D` normalization.
- **Hybrid AI Scan & Repair (Gemini Vision):** Triggers only on leftover faults or vector-outlined/scanned pages; includes rate-limit cooldown + circuit breaker, video-solution-only / handwritten-key guards (`v3.3.40`), and fast-track direct AI key solve (`v3.3.43`, skips Step 2/3 full Answer Key page scan when `<= 4` objective keys are missing and batches `>= 2` questions in 1 API call).
- **Batch PDF Queue (RAM-Safe):** Processes 1 PDF at a time; supports Manual or Auto-Split Chapters, Singular Syllabus PDF, Book badges, minimizable modal + bottom-right floating status pill (`#bq-floating-pill`), **Stop After Current**, and **`Abort Now`** (`#bq-abort-btn`, `window._efAbortBatchNow`).

### 4.2 Practice Bank, Books, CBT Engine & Scorecards
- **Books & Dual-Axis Filtering:** Auto-detects Eduniti, Chemistry Consolidates, and Allen Kota Modules; auto-restores missing Book folders; forces Books to Practice Bank; supports Book × Year/Set/Block-N × Chapter filtering.
- **3-Layer Tagging & Drills:** Subject → Chapter → Micro-Concept + PYQ Year, Multi-Tag Drills, Mistake Vault ("Re-Test Mistakes"), offline LaTeX + Markdown solution formatter (`formatSolutionHtml`), inline Solution PDF fallback, and Solution drag-cropper.
- **NTA CBT & Grading (`isAnswerCorrect`):** Authentic NTA Light Mode, 5-second IndexedDB crash recovery (`active_cbt_recovery_v1`), full/partial multi-correct, inclusive numerical ranges, `or` multi-values, fractions (`parseNumOrFrac`), and `BONUS`/`DROP` credit.
- **Analytics & Portability:** *Silly Mistakes (`< 30s`)* & *Time Sinks (`> 150s`)* analytics, 9-palette Shareable Scorecard PNG, `.forgeprep` test packs, Streaming ZIP backup/import, and Eye-Saver Night Mode for PDF crops with per-image invert XOR override.
- **Local OCR Companion (v1.3):** Optional Windows 11 localhost companion (`forgeprep_ocr_companion.py` on `http://127.0.0.1:8765`, Python 3.11 + `ocrmypdf` + Tesseract, launched via `python` directly to avoid Norton `.bat` false positives).

---

## 5. Development Workflow in Antigravity

### 5.1 Local Dev & Verification Commands
```powershell
# 1. Start lightweight static server (minimal RAM overhead on 8 GB Windows)
python -m http.server 8080

# 2. Open in Brave:
#    http://127.0.0.1:8080/index.html

# 3. Run full syntax + regression suite (MUST be 100% PASS before every commit)
node tests/run_tests.mjs
```

### 5.2 Rules for AI Agents Editing This Repo
1. **Read `ANTIGRAVITY_HANDOFF_HISTORY.md`** in full before making any edits — it contains the complete changelog (`v3.2.0` → `v3.3.44`) and the exact **24-item phased roadmap**.
2. **Never do full-file rewrites of `index.html`** (37.7k lines). Always use targeted diff edits on specific functions until Phase 0 (module split) is complete.
3. **Never alter `profiles.json` schema** without confirming Test #1 passes.
4. **Execute Phase 0 (splitting `index.html` into `src/` modules + `scripts/build.mjs`) FIRST**, verify `node tests/run_tests.mjs` passes 100%, commit cleanly, and then execute Phases 1–4 one phase / feature commit at a time.
5. **Always bump version in lockstep** (`index.html` all places + `sw.js` + `tests/run_tests.mjs`) and paste the test pass count after every commit.
