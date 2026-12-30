@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  if not exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" (
    echo Node.js was not found. Please install Node.js LTS from https://nodejs.org/
    pause
    exit /b 1
  )
  "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" configure-openai.mjs
) else (
  node configure-openai.mjs
)
pause
