# ForgePrep — Full Conversation Handoff, Changelog & 24-Item Phased Roadmap (`ANTIGRAVITY_HANDOFF_HISTORY.md`)

> **Drop this file into the root of `AsagiriZen/examforge` alongside `AGENTS.md`.** It preserves the complete engineering context through **`v3.3.44`** (**46/46 tests passing**), including the full changelog, verified PDF benchmarks, and the user's complete **24-item feature & bug-fix roadmap** organized into clean Antigravity build phases.

---

## 1. Current State Snapshot (as of December 18, 2026)

- **Latest Verified Version:** **`v3.3.44`**
- **Test Suite Status:** **`46 / 46 PASS`** (`node tests/run_tests.mjs`)
- **Codebase Size:** `index.html` (`pdf_to_cbt.html`) = **37,759 lines (~2.18 MB)**; `sw.js` = **169 lines** (`CACHE_NAME = 'examforge-offline-v3.3.44'`); `tests/run_tests.mjs` = **503 lines**.
- **User Scale:** **5,000+ saved JEE questions** in IndexedDB (current full backup ZIP is **~2.5 GB** due to bundled raw PDFs + PNG crops + Base64-in-JSON).
- **Production Deployment:** `https://forgeprep.vercel.app/` (GitHub: `AsagiriZen/examforge`, Vercel Hobby project `examforge`).
- **Developer Setup:** Windows 11, Intel Core i3 13th Gen, **8 GB DDR4 RAM**, Intel UHD Graphics, Brave browser, **Google AI Pro** subscription (5-hour rolling quota refresh shared across Antigravity IDE & CLI).

---

## 2. Shipped Changelog (`v3.2.0` → `v3.3.44`)

*(Note: For pre-`v3.2.0` milestones like `v2.47+` P2P Sync, `v3.0` Design System & Hybrid AI, and `v3.1.4` OOM-proof Batched IndexedDB + Streaming ZIP, run `git log --oneline --reverse` in the cloned repo.)*

### Phase A — Core Platform, Security & Auto-Improve Pipeline (`v3.2.0` – `v3.2.6`)
- Hardened `vercel.json` security headers and `api/report-error.js` (45 MB cap, 5/hr per-IP rate limit, prompt-injection sanitization, Discord webhook + GitHub `repository_dispatch`).
- Built JSON-only Auto-Improve CI (`profiles.json`, `scripts/auto_improve_profiles.mjs`, `.github/workflows/auto-improve-profiles.yml`, `tests/run_tests.mjs` security gate).
- Added non-blocking scanned PDF warning (`>= 25p`), 5-second IndexedDB CBT crash recovery (`active_cbt_recovery_v1`), Online/Offline pill + manual SW Update button, Eye-Saver Night Mode for PDF crops + invert XOR override, `formatSolutionHtml`, Interactive Question Boundary Nudger, keyboard shortcuts (`K`/`D`/`N`), 3-layer micro-concept + PYQ year tagging, Multi-Tag Drills, Mistake Vault ("Re-Test Mistakes"), Silly Mistakes (`<30s`) & Time Sinks (`>150s`) analytics, Shareable Scorecard PNG, `.forgeprep` test packs (`geminiApiKey` stripped), `2.4 min/Q` default (`0.1 min` step), and Local OCR Companion v1.3 (`forgeprep_ocr_companion.py` on `http://127.0.0.1:8765`).

### Phase B — UI Polish, Multi-File Batch, Coaching Modules & Books (`v3.3.0` – `v3.3.36`)
- Added Google Search `WebSite` JSON-LD, static favicon, zero-flash pre-paint restoration, 9-palette Theme × Accent scorecards, mobile responsiveness guardrails (without altering Desktop UI), Tests Hub `.forgeprep` importer, multi-file & `webkitdirectory` folder pickers, Gemini rate-limit cooldown + circuit breaker.
- Built full support for **Allen Kota Modules** (`.p65` margin chapter detection, KrutiDev watermark filtering, `O-1`/`O-2`/`S-1`/`S-2`/`JM`/`JA`/`GR`/`RCT`, guards against `cos15°` / `S1`/`L1`/`E0` hijacks), **Chemistry Consolidates** (Block-N Dual-Axis, inline `Ans`/`Sol` split, hybrid vector+text routing), **PW Top-100**, **ExamGOAL**, and **Eduniti** (exact PDF.js embedded-image bounding box extractor `extractEmbeddedImageBoxes`, 16:9 dark slides, Selected HCV, trailing numeric keys, auto-book selection & auto-restore).

### Phase C — Recent Session Releases (`v3.3.37` – `v3.3.44`)

| Version | Tests | Summary of Changes |
| --- | --- | --- |
| **`v3.3.37`** | 39/39 | Column-first vertical multi-column `Q ANS` parser (`[prevMidY, nextMidY]`), `EDUNITI` watermark strip, `parseAnnotatedVerticalAnsCell` (`BONUS`/`DROP`, NTA notes, ranges, fractions, multi-correct `1,2,4` → `A,B,D`, symbolic `Subjective`), `parseNumOrFrac`, `THERMODYNBAMICS` typo fix, cover blurb guard. Verified **1,100/1,100 keys (0 missing)** across Eduniti Challenges 3–8. |
| **`v3.3.38`** | 40/40 | Lowered `extractEmbeddedImageBoxes` min size (`w >= 0.06, h >= 0.022`), filtered corner logos & QR badges, merged stacked/side-by-side companion diagrams, stitched Col-2 & cross-page continuations via `stitchImagesVertically` (**113+ split/companion images** caught across Challenges 3–8). |
| **`v3.3.39`** | 41/41 | Skipped `FILL YOUR ANSWER` self-check sheets, `INDEX`/`TOC` pages, and vertical `Q ANS \| Q ANS` tables inside `runPatternQuestionCrop` (fixed Challenge 7 saving 161 Qs instead of 100 Qs). |
| **`v3.3.40`** | 42/42 | Safeguarded video-solution-only PDFs (Challenge 11 Rank Booster 260) and scanned handwritten-key slide decks (Challenge 13 Top 100 Graphical) from burning Gemini Vision calls; excluded bare `Video Solution: https://...` URLs from `allHaveSol`. |
| **`v3.3.41`** | 43/43 | Added immediate **`Abort Now`** button (`#bq-abort-btn`, `window._efAbortBatchNow`) and minimizable Batch Queue modal with bottom-right floating status pill (`#bq-floating-pill`). |
| **`v3.3.42`** | 44/44 | Hotfixed `state.stagedQuestions` typo → `Array.isArray(state.staged)` in Batch Queue; added Test #44 permanently banning `state.stagedQuestions`. |
| **`v3.3.43`** | 45/45 | **Fast-Track Direct AI Key Solve:** Skips Step 2/3 full Answer Key page scans when `<= 4` objective keys are missing (`skipAkPageScanForFewMissing`) and batches `>= 2` missing questions into 1 API call inside `solveMissingAnswerKeysOnlyWithAi`. |
| **`v3.3.44`** | 46/46 | **Chapter Rename Reload Persistence & Light-Stub Image Protection:** Added `flushQuestionsLightIndexNow()` to `hier-folder-form` (`move`/`merge`/`split`) so renamed chapters persist across reloads; upgraded `idbPut('questions', ...)` to atomically preserve `imageDataUrl` / `solutionImageDataUrl` / `extraImages` when writing a light stub and auto-schedule `questions_light_index_v1` sync. |
| **`v3.3.45`–`v3.3.48`** | 69/69 | **Phases 0–4 Completed:** Modularized `index.html` into `src/` + `scripts/build.mjs`, fixed Practice recrop/solution drag-cropper/lazy hydration/AbortController/delete modals/AI exercise categorization/P2P sync (`v3.3.45`), upgraded Practice UX/SVG sharpen/2.2x WebP/Eye-Saver Dark auto-on/per-Q timer/sidebar & Bank declutter (`v3.3.46`), added binary WebP backups/HD crop re-render/in-place PDF re-parse/symbolic grading (`v3.3.47`), and shipped SRS Due Today/Error-Reason Tags/Takeaway Notes & Revision Sheet/Keyboard Practice/Weak-Spot Sprints/Cross-Book PYQ Duplicate Detector (`v3.3.48`). |
| **`v3.3.49`** | 71/71 + 7/7 E2E | **Repo Cleanup, Pre-Compiled Tailwind CSS, Playwright E2E & JEE Exam Upgrades:** Pre-compiled Tailwind CSS inside `scripts/build.mjs` (removing runtime `cdn.tailwindcss.com`), generated `forgeprep-icon-512.png`, removed duplicate `report-error.js`/`api/report_error.js`, added `qrcodejs`/`html5-qrcode` to `sw.js`, added GitHub Actions CI (`ci.yml`), expanded Playwright E2E to 7/7 tests (including NTA CBT crash recovery & PDF2CBT extraction), and shipped 1-click JEE Main/Advanced PCM Mock presets, JEE Marking Scheme presets, Scorecard Fix Wrong+Skipped + `<30s` slip potential score, Revision Sheet Flashcard Drill, and Dashboard streak + PCM subject balance bar. |

---

## 3. Master 24-Item Roadmap for Antigravity (Execute in Phases)

> **Important:** Complete **Phase 0** first, verify `node tests/run_tests.mjs` passes 100%, commit, and then execute **Phases 1 → 4** one clean Git commit per phase (or per feature), running `node tests/run_tests.mjs` and bumping version in lockstep after each milestone.

### Phase 0 — Architecture Foundation (Do First!)
- **Split `index.html` (~37.7k lines) into Clean `src/` Modules + Zero-Dependency `scripts/build.mjs`:**
  - Extract CSS and JS into logical modules under `src/` (`styles.css`, `db.js`, `parser_pdf.js`, `parser_answerkey.js`, `ai_vision.js`, `batch_queue.js`, `practice_mode.js`, `practice_bank.js`, `cbt_engine.js`, `scorecard.js`, `backup_zip.js`, `p2p_sync.js`, `ui_modals.js`).
  - Assemble `index.html` via `node scripts/build.mjs` (zero heavy bundler RAM overhead on 8 GB Windows) so Vercel stays 100% static and `node tests/run_tests.mjs` stays 100% green.
  - Optional: Pre-compile Tailwind CSS at build time instead of runtime `cdn.tailwindcss.com`.

### Phase 1 — Critical Bug Fixes & Safety Guards (Items 10, 12, 13, 14, 16, 17, 18)
- **[Item 12] Fix Blank White Screen on `Edit Q Crop` & `Edit Sol Crop`:**
  - *Repro:* Clicking **Edit Sol Crop** or **Edit Q Crop** from Practice Mode fires the toast (*"Opened Solution PDF at Page 1 — crop to update & return to Practice"*) but renders a completely blank white screen instead of showing PDF2CBT Studio with the cropper active. Fix view-switching / DOM visibility & return-to-Practice flow.
- **[Item 13] Fix Inline Solution Drag-Cropper Stuck on `"Loading PDF preview... +50px"`:**
  - *Repro:* Dragging the bottom/top handle of an inline solution image (e.g., Chemistry Consolidates) outward hangs indefinitely on `"Loading PDF preview... +50px"`, whereas the Question drag-cropper expands cleanly. Fix PDF page/rect resolution for inline solutions.
- **[Item 14] Fix Blank / Missing Question Cards in `Eduniti Physics PYQs → General` & Book Grid:**
  - *Repro:* In `Eduniti Physics PYQs → General` (`488 Qs`) and the Book grid (`Challenge 1_All PYQs of JEE Main 2019.pdf`), cards display `Key: A–D` with no question image in both Practice Mode and the Book list. Audit lazy image hydration (`scheduleHydrateVisibleBankImages` / `_hasImage`) vs empty/corrupted stubs and add a clean diagnostic/recovery path.
- **[Item 10] Instant Mid-Flight `Abort Now` (`AbortController`):**
  - Wire a shared `AbortController` (`signal`) into every Gemini Vision `fetch()` call and check `signal.aborted` inside PDF render loops so clicking **Abort Now** stops immediately (`< 50 ms`) instead of waiting for the current HTTP request or page render.
- **[Item 16] Irreversible Delete Confirmation Modal:**
  - Require a clear custom modal warning that the action is **irreversible** (showing exact item name + affected question count) before deleting any **Category**, **Chapter**, **Book**, or **Sub-folder**.
- **[Item 17] AI-Mode Exercise Sub-Folder Categorization (`O-1`, `S-1`, `O-2`, `S-2`, `JM`, `JA`):**
  - *Future AI imports:* Preserve and normalize detected exercise headers into `q.exercise` and register the sub-folder path so AI-parsed questions segregate cleanly just like offline-parsed ones.
  - *Already-parsed questions:* Add a 1-click **"Auto-Categorize Sub-Folders"** action (offline metadata + stored PDF text-layer check first; optional low-token header-only page-range mapper for vector-outlined PDFs) that assigns `q.exercise` in place while keeping 100% of stats, bookmarks, and keys.
- **[Item 18] Fix Multi-Device P2P Sync (WebRTC / PeerJS) Reliability:**
  - Audit and fix ICE/STUN handshake & QR pairing stalls.
  - Implement proper **chunked transfer with flow control / backpressure & ACKs** for 5,000+ question libraries so WebRTC data channels never overflow or drop silently.
  - Strictly strip `geminiApiKey`, preserve existing full images when merging deltas, call `flushQuestionsLightIndexNow()` on completion, and show clear live progress + actionable errors.

### Phase 2 — Practice Mode UX, Image Readability & Decluttered UI (Items 1, 2, 3, 4, 5, 11, 15)
- **[Item 1] Center Question Image (Practice Mode):** Horizontally center the cropped question image inside the Practice question card.
- **[Item 2] Sharper Question Images Across All Themes (Light, Soft Grey & Dark):**
  - Add an instant **SVG sharpen / unsharp-mask + contrast clarity filter** for *both* non-inverted (Light / Soft Grey) and inverted (Dark / Eye-Saver) saved crops (`0 ms` PDF processing overhead), and prevent excessive blurry upscaling.
  - Upgrade future PDF imports from `renderScale = 1.6` + `JPEG 0.88` to **HD `2.2x` + `image/webp (0.92)`** by default, plus a **Settings toggle (`Standard 1.6x` vs `HD 2.2x`)**.
- **[Item 3] Auto-Enable Eye-Saver Crops in Dark Mode:** Automatically turn **Eye-Saver Crops** ON when switching to Dark theme, while respecting manual OFF overrides.
- **[Item 4] Bigger Question-Solving Workspace (Practice Mode):** Widen `#practice-container` (currently `max-w-3xl`) and add comfortable spacing so the question-solving area uses desktop screen space cleanly.
- **[Item 5] Persistent Per-Question Practice Timer + Clean Reset Button:**
  - Store elapsed seconds per question ID (`elapsedByQId[q.id]`) across `Prev`/`Next` navigation (e.g., 2:00 on Q1 → Q2 → back to Q1 resumes at `02:00`).
  - **Freeze** timer when solved (**Check Answer**); **reset** to `00:00` on **Re-attempt**.
  - Add a subtle, clean `rotate-ccw` **Reset Timer** icon button right beside the timer pill.
- **[Item 11] Cleaner, Decluttered Left Sidebar:** Tighten spacing, group utility controls (Online status, Eye-Saver, Sync, IndexedDB badge) into a compact footer tray, and cut visual noise while keeping desktop navigation crisp.
- **[Item 15] Declutter Practice Bank Top Header:** Simplify the crowded top bar (`New Book / Folder`, `Categories`, `Sync Devices`, `Export`, `Import`, `Reset`, `Smart Drills`, `Select Chapters`, `+ Add Category`, `+ Add Chapter`) by grouping secondary utilities into clean menus/rows.

### Phase 3 — Storage Optimization, In-Place HD Upgrades & PDF Extraction (Items 6, 7, 8, 9)
- **[Item 6] Smaller Backups & Storage Optimizer (Target: 2.5 GB → ~250–600 MB):**
  - Export modal toggle: **Compact Backup (No Source PDFs)** vs **Full Archive (With Source PDFs)** *(Note: user opted OUT of On-Demand PDF Re-Link — do not build re-link)*.
  - Store crop images as **raw binary `.webp` files in `images/`** inside the backup ZIP instead of Base64 strings inside `questions/chunk_*.json` (keep 100% backward compatibility when importing older backups).
  - Settings tool: RAM-safe **Optimize Existing Crops to WebP (`0.92`)** converter (50 Qs per batch) + live storage breakdown (*Questions MB vs Stored PDFs MB*) & button to clear stored source PDFs.
- **[Item 7] 1-Click "Re-Render Crops in HD" (Zero Lost Progress):**
  - Per-chapter and global button that re-renders `imageDataUrl` at `2.2x` WebP directly from the already-stored PDF in IndexedDB using saved `pageNum` + `cropRect` — preserving 100% of bookmarks, attempt stats, tags, and answer keys.
- **[Item 8] In-Place "Re-Parse Stored PDF (Keep Progress)":**
  - Re-run the latest parser on a stored PDF in IndexedDB and carry over each question's `bookmarked`, `stats`, and `notes` by matching `Q#` so users benefit from parser fixes without deleting chapters.
- **[Item 9] PDF Extraction & Cropping Upgrades:**
  - Store `continuationRect` / `continuationPage` so the PDF canvas draws the secondary blue preview overlay for stitched cross-column / cross-page questions.
  - Extend cross-column / cross-page orphan continuation stitching to pure text-layer (non-Eduniti) PDFs.
  - Add an opt-in **"OCR Handwritten Key Page"** button (1 Gemini Vision call on just the scanned key page).
  - Add lightweight symbolic-equivalence grading normalizer (`G/20`, `sqrt(3)`).

### Phase 4 — JEE Retention, Speed & Power Features (Items 19–24)
- **[Item 19] Spaced-Repetition "Due Today" Queue:** Auto-schedule wrong / tough bookmarked questions on a `1d → 3d → 7d → 21d` review cycle with a compact **Due Today** card on the Dashboard.
- **[Item 20] 1-Tap Error-Reason Tags (Post-Mortem Analytics):** 4 quick pills on wrong answers (**Concept Gap**, **Formula Forgot**, **Silly / Calc Error**, **Misread Question**) with per-chapter breakdown in Analytics.
- **[Item 21] 1-Line Takeaway Notes → Auto Chapter Revision Sheet:** Save a short trick/formula under any solved question and auto-compile all saved notes per chapter into a clean revision view.
- **[Item 22] Full Keyboard-First Practice Mode:** `A/B/C/D` or `1–4` to pick an option, `Enter` to Check/Next, `←/→` for Prev/Next, `B` Bookmark, `S` toggle Solution, `R` Reset Timer.
- **[Item 23] 1-Click "Weak-Spot Timed Sprint":** Quick Dashboard presets (*15 Qs / 30 min*, *25 Qs / 60 min*) pulling objective questions (never Subjective) from weakest / unattempted chapters.
- **[Item 24] Cross-Book Duplicate PYQ Detector:** Match duplicate JEE PYQs across Eduniti, Allen `EXERCISE-JM`/`JA`, and Consolidates (PYQ year + chapter + key + perceptual image hash) with a **"Hide already-solved duplicates"** toggle.
- **Bonus QA Upgrade:** Add an on-demand Playwright smoke test suite verifying boot, theme cycling, chapter rename + reload, `.forgeprep` import, and CBT crash recovery.