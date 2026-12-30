# Live Pictorial Notes

A browser-based lecture workspace with live transcription, illustrated notes, a flipbook reader, scientific review and a local teacher studio.

## Run locally

Install Node.js LTS. From this folder run:

    node server.mjs

Open http://localhost:3000. Browser speech models download on first use. Select a microphone or a shared browser tab and grant the browser permission.

## Optional local speaker hints

Install pnpm, then run the following in PowerShell.

    Set-Location audio-testing-system-1
    pnpm install --frozen-lockfile
    & .\setup-models.ps1
    Set-Location ..
    node server.mjs

The setup downloads models. Enable experimental speaker hints in the workspace. CAM++ is preferred with TitaNet Small as fallback. Labels restart for each chunk and require review. Hosted static pages cannot run the local speaker server.

## Optional API mode

Copy .env.example to .env and set OPENAI_API_KEY locally if using the paid API mode. Never commit .env. The free local transcription mode does not need an API key.

## Tests

    node --test tests/*.test.mjs

Scientific corrections are suggestions that require review. Sessions are stored in the current browser. Teacher Studio is a same-browser prototype.
