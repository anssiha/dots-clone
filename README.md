# Plink

A touch-friendly browser game. Drag through adjacent dots of the same color to clear them. Close a loop to clear every dot of that color plus everything inside the loop. You have 30 moves.

Plain HTML, CSS and JavaScript (ES modules), no build step.

## Run locally

    npm start

Then open http://localhost:8000.

## Test

    npm test

## Install as an app (PWA)

Open the page on a phone and use "Add to Home Screen" (iOS Safari) or "Install app" (Android Chrome). The game then works offline.

## Releasing an update

The service worker caches the game under a version derived from a hash of the cached files. `npm run stamp` rewrites the `VERSION` line in `sw.js`; the pre-commit hook (see below) runs it for you. Installed copies then show an "Uusi versio saatavilla" bar with an update button.

Install the hook once per clone:

    npm run install-hooks

Regenerate the icons with `python3 scripts/make-icons.py`.
