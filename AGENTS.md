AGENTS.md

Project: RaiderGrader (cards-based grading tool)

Purpose
-------
This is a tiny, dependency-free, ES-module web application for measuring player performance in World of Warcraft raiding using a cards-based system. The app is designed to remain small and fast, run entirely in the browser, and avoid build tooling or runtime dependencies so it can be opened directly from disk or served from a static host.

Design goals
------------
- Small, dependency-free codebase: plain ES modules and vanilla browser APIs.
- Snappy UX: minimal DOM and performant updates so the app feels fast.
- Privacy and simplicity: all roster and session data persist only in the user's browser localStorage and are guarded to avoid accidental data loss.
- No server or database required: the entire app runs client-side.

Primary features
----------------
1. Establish and edit the base set of cards
   - Define the deck of cards and their point values.
   - Edit card metadata (name, value, category/notes) through the UI.

2. Roster management
   - Add, edit, and remove player names.
   - Assign one or more cards to each player as part of setup.

3. Grading sessions / events
   - Start a grading session that clears active decks assigned to each player and records a fresh event state.
   - Assign/award cards to players during a session.
   - Sessions isolate point accruals until the event ends.

4. Leaderboard
   - Show a leaderboard ranking players by points for a selected session/event.
   - Support sorting and simple filtering (by name or minimum points) in the UI.

5. Local storage persistence
   - Store roster, cards, and session data in browser localStorage.
   - Guard reads/writes and expose safe defaults if localStorage is unavailable or data is malformed.

Data model (high level)
-----------------------
- cards: array of { id, name, value, category?, notes? }
- roster: array of { id, name, assignedCards: [cardId, ...] }
- sessions: array of { id, name, createdAt, entries: { playerId -> [{cardId, awardedAt}, ...] } }

Usage notes and constraints
---------------------------
- The project intentionally avoids heavy bundlers, polyfills, and external libraries.
- Designed for small-to-medium-sized rosters — localStorage size limits mean extremely large datasets may be impractical.
- Back up important data by exporting JSON from the UI if long-term storage or sharing is required.

Contributing
------------
- Keep changes minimal and avoid adding runtime dependencies.
- Prefer ES modules and small utility functions.
- Add unit tests or manual test notes for larger changes.

Documentation & schema rules
---------------------------
- Always update documentation: Any change to behavior, UX, data model, or public APIs must be accompanied by an update to this `AGENTS.md` (or other relevant docs). Documentation should describe what changed, why, and any migration steps.
- Confirm schema changes or upgrades: Any change to the data model or storage schema (for example, renaming fields, changing types, or reorganizing session/roster/card structures) must be explicitly reviewed and confirmed in the repository. Include a short migration plan in the docs that describes how older localStorage data will be detected and upgraded, and provide a safe fallback if migration cannot be completed automatically.

Status
------
- This file documents the intended scope and primary features as requested. Implementation details belong in the source files and can be expanded later.
