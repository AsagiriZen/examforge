@echo off
title ForgePrep Local OCR Companion
echo ============================================================
echo   ForgePrep Local OCR Companion Launcher
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python 3 was not found in PATH.
  echo Install Python 3 from https://www.python.org/downloads/ and check "Add Python to PATH".
  pause
  exit /b 1
)

python -m ocrmypdf --version >nul 2>nul
if errorlevel 1 (
  echo [INFO] OCRmyPDF not found. Installing via pip...
  python -m pip install --upgrade ocrmypdf
  if errorlevel 1 (
    echo [ERROR] Could not install ocrmypdf automatically. Run: pip install ocrmypdf
    pause
    exit /b 1
  )
)

where tesseract >nul 2>nul
if errorlevel 1 (
  if exist "C:\Program Files\Tesseract-OCR\tesseract.exe" (
    set "PATH=%PATH%;C:\Program Files\Tesseract-OCR"
  ) else (
    echo [WARN] Tesseract OCR was not found in PATH.
    echo Run in PowerShell: winget install UB-Mannheim.TesseractOCR
    echo Then reopen this script.
    echo.
  )
)

python "%~dp0forgeprep_ocr_companion.py"
pause
