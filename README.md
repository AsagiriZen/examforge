# ForgePrep (PDF2CBT Studio)

<p align="center">
  <img src="forgeprep-icon-512.png" alt="ForgePrep Icon" width="96" height="96" />
</p>

<p align="center">
  <strong>Offline-first Progressive Web App (PWA) for turning JEE Main &amp; JEE Advanced PDFs into realistic Computer-Based Tests (CBT), structured practice banks, and analytics.</strong>
</p>

<p align="center">
  <a href="https://forgeprep.vercel.app/">Live App</a> ·
  <span>Version <strong>v3.3.55</strong></span> ·
  <span>100% Local-First</span>
</p>

---

## Features

- **PDF2CBT Studio (Offline-First + Hybrid AI)**
  - Single PDF, multi-PDF, drag-and-drop, and folder uploads with a RAM-safe **Batch Queue**.
  - Offline Pattern Auto-Crop using PDF.js text layer + embedded-image bounding boxes, companion diagram merging, and cross-column / cross-page continuation stitching.
  - Universal answer-key parsers (column-first vertical `Q ANS` tables, inline regexes, `BONUS`/`DROP`, numerical ranges, fractions, multi-correct normalization, and symbolic subjective detection).
  - Optional **Gemini Vision AI Scan & Repair** (bring your own API key) only for scanned/vector-outlined pages or leftover faults.
- **Practice Bank, Books & Drills**
  - Subject → Chapter → Module/Collection → Exercise hierarchy with dual-axis Book filtering, bookmarks, 1-line takeaway notes, and auto Chapter Revision Sheets.
  - Spaced-repetition **Due Today** queue (`1d → 3d → 7d → 21d`), error-reason tags, and 1-click weak-spot timed sprints (*Subjective* questions excluded from mock/timed tests).
- **Authentic CBT Engine & Analytics**
  - NTA Light Mode CBT interface with 5-second IndexedDB crash recovery, partial/full multi-correct & range grading, *Silly Mistakes* / *Time Sinks* insights, and shareable 9-palette scorecards.
- **Themes & Eye-Care**
  - 3 theme modes (**Light → Soft Grey → Dark**) × 3 accent palettes (**Deep Indigo**, **Emerald Teal**, **Charcoal & Amber**), including accent-aware daily goal bar, activity heatmap, and subject balance bar.
  - Eye-Saver Night Mode for PDF crops with per-image invert override.
- **Portability & P2P Sync**
  - Streaming ZIP backups (**Compact** or **Full Archive** with linked source PDFs only), orphan PDF cleanup & deduplication, `.forgeprep` test packs, and encrypted **P2P WebRTC** device-to-device sync via QR pairing.

## Privacy & Security

- **Zero Cloud Storage:** Questions, crops, mock tests, scorecards, and settings stay **100% locally** in your browser's IndexedDB and `localStorage`.
- **API Key Isolation:** Your Gemini API key is never included in exports, `.forgeprep` packs, JSON backups, error-report ZIPs, or P2P sync payloads. It is sent only directly from your browser to Google's Gemini API when you trigger an AI feature.
- **Public Source Transparency:** Source code is published for transparency and inspection.

## Tech Stack & Architecture

ForgePrep is built as a zero-framework, offline-first PWA assembled from modular sources under `src/` into a single production `index.html` with pre-compiled Tailwind CSS and a Service Worker (`sw.js`).

| Path | Description |
| --- | --- |
| `src/html/` | HTML partials (sidebar, views, NTA CBT UI, modals) |
| `src/js/` | Modular JavaScript (IndexedDB, PDF parser, AI Vision/Repair, CBT engine, Practice Bank, P2P sync, backups) |
| `src/styles.css` | Custom CSS & Theme × Accent design tokens |
| `scripts/build.mjs` | Zero-dependency assembler + Tailwind CSS build & syntax check |
| `profiles.json` | Declarative PDF layout rules |
| `sw.js` | Offline Service Worker cache |
| `api/report-error.js` | Optional Vercel serverless endpoint for user-submitted error-report ZIPs |
| `tests/run_tests.mjs` | Automated Node.js regression & syntax test suite (**81/81 passing**) |
| `tests/e2e.spec.mjs` | Playwright Chromium E2E smoke suite |

## Local Development

**Prerequisites:** Node.js LTS (and Python 3 optional for a lightweight local static server).

```bash
# Install dev dependencies (Tailwind CSS & Playwright)
npm install

# Build index.html from src/ modules (including Tailwind CSS)
npm run build

# Verify index.html matches src/ without writing
npm run build:check

# Run unit & regression test suite
npm test

# Serve locally
python -m http.server 8080
# Open http://127.0.0.1:8080/index.html
```

To run the optional Playwright E2E smoke suite:

```bash
npm run test:e2e
```

## Optional Local OCR Companion

For scanned PDFs, ForgePrep includes an optional Windows companion script (`forgeprep_ocr_companion.py`) that runs locally on `http://127.0.0.1:8765` using `ocrmypdf` + Tesseract.

## License

Licensed under the [MIT License](LICENSE). Copyright © 2026 AsagiriZen.
