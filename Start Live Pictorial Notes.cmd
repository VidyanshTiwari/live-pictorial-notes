@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  if not exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" (
    echo Node.js is required. Install the current Node.js LTS release from https://nodejs.org/
    pause
    exit /b 1
  )
  echo Open http://localhost:3000 in your browser after the server starts.
  "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" server.mjs
  pause
  exit /b
)
echo Open http://localhost:3000 in your browser after the server starts.
node server.mjs
pause
