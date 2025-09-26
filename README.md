RaiderGrader — Bucketed Grading (minimal)

[Try It Out](https://spencerneutron.github.io/RaiderGrader/)

Purpose
-------
Tiny, dependency-free ES-module web app to measure performance using penalty/reward cards (primarily for World of Warcraft raiding). The app runs entirely client-side and stores data in browser localStorage.

Quick start
-----------
1. Open `index.html` in a modern browser (Chrome, Firefox, Safari). No build step required.
2. The UI seeds a few example cards on first run. Use the Card Library and Roster panels to add items.
3. Start a session, assign cards to players, and view the leaderboard.

Files
-----
- `index.html` — main app shell (loads `css/styles.css` and `js/app.js`).
- `css/styles.css` — site styles extracted from the original inline styles.
- `js/app.js` — application logic (ES module).
- `AGENTS.md` — project purpose, features, and documentation/schema rules (please read and update when making changes).

Notes
-----
- Data is stored in `localStorage` under the key `bucketed-grading.v1`. Export/Import and backups are available in the UI.
- Keep the app dependency-free and responsive; update `AGENTS.md` for any schema or behavior changes.

License
-------
Unspecified. Add a LICENSE file if you intend to publish this project.
