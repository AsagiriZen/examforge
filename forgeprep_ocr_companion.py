#!/usr/bin/env python3
"""
ForgePrep Local OCR Companion v1.3
Runs locally on http://127.0.0.1:8765 so ForgePrep (even when hosted on HTTPS Vercel)
can convert image-only / scanned PDFs into fast, searchable text-layer PDFs using
your laptop's multi-core CPU via OCRmyPDF + Tesseract (100% offline, zero AI cost).

v1.3:
- Async Job API (/ocr/start, /ocr/status/<id>, /ocr/result/<id>) so large PDFs taking
  2+ minutes NEVER trigger browser idle-socket timeouts (WinError 10053).
- Uses --output-type pdf and auto-repairs malformed /FlateDecode PDFs via pypdfium2 + img2pdf.
"""

import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = os.environ.get("FORGEPREP_OCR_HOST", "127.0.0.1")
PORT = int(os.environ.get("FORGEPREP_OCR_PORT", "8765"))
CPU_JOBS = max(1, min(os.cpu_count() or 2, int(os.environ.get("FORGEPREP_OCR_JOBS", str(max(1, (os.cpu_count() or 2) - 1))))))
OCR_LANG = os.environ.get("FORGEPREP_OCR_LANG", "eng")

# Automatically add standard Windows Tesseract install path if not yet on PATH
for _tess_dir in (r"C:\Program Files\Tesseract-OCR", r"C:\Program Files (x86)\Tesseract-OCR"):
    if os.path.isdir(_tess_dir) and _tess_dir.lower() not in os.environ.get("PATH", "").lower():
        os.environ["PATH"] = os.environ.get("PATH", "") + os.pathsep + _tess_dir


def _probe_engine():
    ocrmypdf_bin = shutil.which("ocrmypdf")
    tesseract_bin = shutil.which("tesseract")
    py_ocrmypdf = False
    if not ocrmypdf_bin:
        try:
            r = subprocess.run([sys.executable, "-m", "ocrmypdf", "--version"], capture_output=True, text=True, timeout=15)
            py_ocrmypdf = r.returncode == 0
        except Exception:
            py_ocrmypdf = False
    has_ocr = bool(ocrmypdf_bin or py_ocrmypdf)
    return {
        "ok": has_ocr and bool(tesseract_bin),
        "version": "1.3",
        "async_jobs": True,
        "engine": "ocrmypdf" if has_ocr else "missing",
        "ocrmypdf": has_ocr,
        "ocrmypdf_cmd": [ocrmypdf_bin] if ocrmypdf_bin else ([sys.executable, "-m", "ocrmypdf"] if py_ocrmypdf else []),
        "tesseract": bool(tesseract_bin),
        "jobs": CPU_JOBS,
        "lang": OCR_LANG,
    }


CACHED_ENGINE = None


def detect_engine(force=False):
    global CACHED_ENGINE
    if CACHED_ENGINE is None or force:
        CACHED_ENGINE = _probe_engine()
    return dict(CACHED_ENGINE)


def _rebuild_clean_pdf_with_pypdfium2(src_pdf: Path, dst_pdf: Path) -> bool:
    """Re-renders a malformed/broken PDF into a clean image PDF via pypdfium2 + img2pdf."""
    try:
        import img2pdf
        import pypdfium2 as pdfium
    except Exception:
        return False
    try:
        doc = pdfium.PdfDocument(str(src_pdf))
        page_jpegs = []
        for idx in range(len(doc)):
            page = doc[idx]
            bitmap = page.render(scale=2.2)
            pil_img = bitmap.to_pil().convert("RGB")
            buf = io.BytesIO()
            pil_img.save(buf, format="JPEG", quality=88)
            page_jpegs.append(buf.getvalue())
            page.close()
        doc.close()
        if not page_jpegs:
            return False
        dst_pdf.write_bytes(img2pdf.convert(page_jpegs))
        return True
    except Exception as exc:
        print(f"[OCR] Rebuild fallback error: {exc}", flush=True)
        return False


def _run_ocrmypdf_cmd(base_cmd, in_pdf: Path, out_pdf: Path):
    cmd = base_cmd + [
        "--output-type", "pdf",
        "--skip-text",
        "--deskew",
        "--rotate-pages",
        "--optimize", "0",
        "--jobs", str(CPU_JOBS),
        "-l", OCR_LANG,
        str(in_pdf),
        str(out_pdf),
    ]
    return subprocess.run(cmd, capture_output=True, text=True, timeout=1800)


def _process_pdf_bytes(pdf_bytes: bytes, fname: str, info: dict, status_cb=None):
    t0 = time.time()
    print(f"[OCR] Received '{fname}' ({len(pdf_bytes) / (1024 * 1024):.2f} MB) — running OCRmyPDF ({CPU_JOBS} cores)...", flush=True)
    with tempfile.TemporaryDirectory(prefix="forgeprep_ocr_") as tmpdir:
        in_pdf = Path(tmpdir) / "input.pdf"
        out_pdf = Path(tmpdir) / "output.pdf"
        in_pdf.write_bytes(pdf_bytes)

        if status_cb:
            status_cb(f"Running OCRmyPDF ({CPU_JOBS} cores)...")
        proc = _run_ocrmypdf_cmd(info["ocrmypdf_cmd"], in_pdf, out_pdf)

        if proc.returncode not in (0, 6) or not out_pdf.exists():
            rebuilt_pdf = Path(tmpdir) / "rebuilt.pdf"
            print(f"[OCR] Malformed PDF streams in '{fname}' — auto-repairing via pypdfium2 and retrying...", flush=True)
            if status_cb:
                status_cb("Auto-repairing malformed PDF streams & running OCR...")
            if _rebuild_clean_pdf_with_pypdfium2(in_pdf, rebuilt_pdf):
                if out_pdf.exists():
                    out_pdf.unlink()
                proc = _run_ocrmypdf_cmd(info["ocrmypdf_cmd"], rebuilt_pdf, out_pdf)

        if proc.returncode not in (0, 6) or not out_pdf.exists():
            err_tail = (proc.stderr or proc.stdout or "Unknown OCRmyPDF error").strip().splitlines()[-4:]
            msg = " | ".join(err_tail)
            print(f"[OCR] Failed for '{fname}': {msg}", flush=True)
            return None, 0.0, msg

        out_bytes = out_pdf.read_bytes()
        elapsed = time.time() - t0
        print(f"[OCR] Done '{fname}' in {elapsed:.1f}s ({len(out_bytes) / (1024 * 1024):.2f} MB)", flush=True)
        return out_bytes, elapsed, ""


# In-memory async job store (cleaned up after retrieval or 20 min TTL)
JOBS_LOCK = threading.Lock()
JOBS = {}
OCR_SEMAPHORE = threading.Semaphore(1)  # Serialize heavy multi-core OCR jobs so CPU doesn't thrash


def _cleanup_old_jobs():
    now = time.time()
    with JOBS_LOCK:
        stale = [jid for jid, j in JOBS.items() if now - j.get("updated_at", now) > 1200]
        for jid in stale:
            JOBS.pop(jid, None)


def _run_async_job(job_id: str, pdf_bytes: bytes, fname: str, info: dict):
    def set_stage(msg):
        with JOBS_LOCK:
            if job_id in JOBS:
                JOBS[job_id]["stage"] = msg
                JOBS[job_id]["updated_at"] = time.time()

    try:
        with OCR_SEMAPHORE:
            out_bytes, elapsed, err = _process_pdf_bytes(pdf_bytes, fname, info, status_cb=set_stage)
        with JOBS_LOCK:
            if job_id in JOBS:
                if out_bytes is not None:
                    JOBS[job_id]["status"] = "done"
                    JOBS[job_id]["result_bytes"] = out_bytes
                    JOBS[job_id]["duration_sec"] = round(elapsed, 1)
                    JOBS[job_id]["stage"] = f"Done in {elapsed:.1f}s"
                else:
                    JOBS[job_id]["status"] = "error"
                    JOBS[job_id]["error"] = err or "OCRmyPDF failed"
                JOBS[job_id]["updated_at"] = time.time()
    except Exception as exc:
        with JOBS_LOCK:
            if job_id in JOBS:
                JOBS[job_id]["status"] = "error"
                JOBS[job_id]["error"] = str(exc)
                JOBS[job_id]["updated_at"] = time.time()


class OCRCompanionHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _send_cors_headers(self):
        origin = self.headers.get("Origin") or "*"
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Filename")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Expose-Headers", "X-OCR-Duration-Sec, X-OCR-Engine")

    def _send_json(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        try:
            self.send_response(code)
            self._send_cors_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (ConnectionAbortedError, BrokenPipeError, ConnectionResetError):
            pass

    def _send_pdf(self, pdf_bytes: bytes, elapsed: float):
        try:
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Content-Type", "application/pdf")
            self.send_header("Content-Length", str(len(pdf_bytes)))
            self.send_header("X-OCR-Duration-Sec", f"{elapsed:.1f}")
            self.send_header("X-OCR-Engine", "ocrmypdf")
            self.end_headers()
            self.wfile.write(pdf_bytes)
        except (ConnectionAbortedError, BrokenPipeError, ConnectionResetError):
            print("[OCR] Client disconnected before PDF transfer finished.", flush=True)

    def do_OPTIONS(self):
        try:
            self.send_response(204)
            self._send_cors_headers()
            self.send_header("Content-Length", "0")
            self.end_headers()
        except (ConnectionAbortedError, BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        path = self.path.rstrip("/")
        if path in ("", "/health"):
            info = detect_engine()
            info.pop("ocrmypdf_cmd", None)
            self._send_json(200, info)
            return

        if path.startswith("/ocr/status/"):
            job_id = path.split("/ocr/status/", 1)[1]
            with JOBS_LOCK:
                j = JOBS.get(job_id)
                if not j:
                    self._send_json(404, {"ok": False, "error": "Job not found"})
                    return
                elapsed = round(time.time() - j["started_at"], 1)
                self._send_json(200, {
                    "ok": True,
                    "job_id": job_id,
                    "status": j["status"],
                    "stage": j.get("stage", ""),
                    "elapsed_sec": elapsed,
                    "duration_sec": j.get("duration_sec", 0),
                    "error": j.get("error", ""),
                })
            return

        if path.startswith("/ocr/result/"):
            job_id = path.split("/ocr/result/", 1)[1]
            with JOBS_LOCK:
                j = JOBS.get(job_id)
                if not j or j.get("status") != "done" or not j.get("result_bytes"):
                    self._send_json(404, {"ok": False, "error": "Result not ready or expired"})
                    return
                out_bytes = j["result_bytes"]
                dur = j.get("duration_sec", 0.0)
                JOBS.pop(job_id, None)
            self._send_pdf(out_bytes, dur)
            return

        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self):
        path = self.path.rstrip("/")
        if path not in ("/ocr", "/ocr/start"):
            self._send_json(404, {"ok": False, "error": "Use POST /ocr/start or POST /ocr"})
            return

        info = detect_engine()
        if not info["ok"]:
            missing = []
            if not info["ocrmypdf"]:
                missing.append("ocrmypdf (python -m pip install ocrmypdf)")
            if not info["tesseract"]:
                missing.append("Tesseract OCR (winget install UB-Mannheim.TesseractOCR)")
            self._send_json(503, {"ok": False, "error": "Missing local dependency: " + ", ".join(missing)})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            content_length = 0
        if content_length <= 0:
            self._send_json(400, {"ok": False, "error": "Empty request body — send raw PDF bytes."})
            return

        pdf_bytes = self.rfile.read(content_length)
        fname = urllib.parse.unquote(self.headers.get("X-Filename", "scanned.pdf"))

        if path == "/ocr/start":
            _cleanup_old_jobs()
            job_id = uuid.uuid4().hex[:12]
            now = time.time()
            with JOBS_LOCK:
                JOBS[job_id] = {
                    "status": "running",
                    "stage": f"Queued for OCRmyPDF ({CPU_JOBS} cores)...",
                    "started_at": now,
                    "updated_at": now,
                    "result_bytes": None,
                    "duration_sec": 0.0,
                    "error": "",
                }
            t = threading.Thread(target=_run_async_job, args=(job_id, pdf_bytes, fname, info), daemon=True)
            t.start()
            self._send_json(202, {"ok": True, "job_id": job_id})
            return

        # Legacy synchronous POST /ocr
        with OCR_SEMAPHORE:
            out_bytes, elapsed, err = _process_pdf_bytes(pdf_bytes, fname, info)
        if out_bytes is None:
            self._send_json(500, {"ok": False, "error": err or "OCRmyPDF failed"})
            return
        self._send_pdf(out_bytes, elapsed)

    def log_message(self, fmt, *args):
        pass


def main():
    print("Checking OCRmyPDF and Tesseract (one-time startup check)...", flush=True)
    info = detect_engine(force=True)
    print("=" * 62)
    print("  ForgePrep Local OCR Companion v1.3 (Async Timeout-Free)")
    print(f"  Listening on: http://{HOST}:{PORT}")
    print(f"  CPU Workers : {CPU_JOBS} cores | Language: {OCR_LANG}")
    print(f"  OCRmyPDF    : {'OK' if info['ocrmypdf'] else 'NOT FOUND (run: python -m pip install ocrmypdf)'}")
    print(f"  Tesseract   : {'OK' if info['tesseract'] else 'NOT FOUND (run: winget install UB-Mannheim.TesseractOCR)'}")
    print("=" * 62)
    print("Keep this window open while processing scanned PDFs in ForgePrep.")
    print("Press Ctrl+C to stop.\n", flush=True)

    server = ThreadingHTTPServer((HOST, PORT), OCRCompanionHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped ForgePrep Local OCR Companion.")
        server.server_close()


if __name__ == "__main__":
    main()
