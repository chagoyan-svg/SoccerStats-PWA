# SoccerStats PWA — v1.0.0

Browser-based port of the supplied SoccerStats SwiftUI source. The original iOS project is not modified.

## Deploy on GitHub Pages

1. Create a new public repository named `SoccerStats-PWA`, separate from the native Xcode project.
2. Extract the ZIP and upload the contents (not the ZIP or a containing folder) to the repository root. Commit directly to main.
3. In Settings → Pages, choose Deploy from a branch → main → / (root), then Save.
4. Once published, open the Pages HTTPS URL on your iPhone in Safari. Share → Add to Home Screen → enable Open as Web App if shown → Add.
5. Launch from the Home Screen. Open Setup and check that Offline cache says Ready and Display mode says Standalone app. Wait for Ready before disconnecting.
6. Load Sample Data in Setup and test each feature. Only load real roster files in the installed app after testing.

## Features

- Game Day: select game, record goals/assists with confirmation, adjust opponent goals and own goals, undo the last player stat.
- Roster: add/edit/delete players, choose a photo and crop by drag, pinch or zoom slider, view player profiles and game/season statistics.
- Schedule: add/edit/delete games, preserve game stats on edits.
- Reports: season and by-game totals, downloadable CSV and multi-page PDF, copy/share game summary and optional date.
- Setup: team name, CSV/TSV or pasted imports, sample data, clear stats, JSON backup and restore, offline/storage status.
- Your original 1024×1024 icon is resized for iOS and other installable browsers. Platform-default startup screens are used.
- No external JS, fonts or analytics. All app records are saved in IndexedDB; the service worker caches only the app's static files.

## Data and backup

Data is local to the current app/browser and device. It is not synchronized to the native app or other devices. Browser storage may be removed if cleared or evicted. Use Setup → Download backup JSON to protect records/photos, and restore in the target installed app. A compatible native `soccer.json` backup can also be restored if exported from the Xcode app container. Native Swift date timestamps and base64 JPEG photos are converted on restore. Backups contain private player data, so do not upload them to a public repository. Browsers may keep the Safari tab's data separate from the installed app's data.

CSV import is a replacement operation, as in the native app. Matching players (case-insensitive name) and games (date + opponent) retain IDs and their associated stats. Removing a player/game during import also removes its dependent stats, after a warning and confirmation, to avoid orphaned scores. Use the editors to set a new player name or reschedule an existing game without breaking its ID. Duplicate names or identical date/opponent entries are rejected. The PDF is a high-resolution image-based report, not selectable text. Browser download, share, and photo format handling vary by device; choose JPEG/PNG if a particular photo cannot open.

## Update

For every deployed release that changes cached assets, update VERSION in both app.js and sw.js and commit all changed files together. The service worker prepares a fresh, versioned cache; Setup offers Reload updated app when a running installation detects a new worker. Back up data before changing versions. Updating app code does not intentionally wipe IndexedDB.

## Verification

The JavaScript files passed syntax validation; model tests covered score/tally calculations, CSV and TSV parsing, state-preserving imports, summaries, clearing stats and backup conversion. A mock UI/IndexedDB test covered core interactions, and a mock service-worker test covered scoped installation, activation and cache-only asset retrieval. A three-page sample PDF was generated and its structure and visual layout inspected. The manifest and all icon sizes were checked. Full live browser, device installation, photo gestures and iPhone download/share behavior still require testing on the published site.
