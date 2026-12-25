# Tangent Stack

Build a personal Calc I, II and III study app in its own Ubuntu project. Sunday Stack's actual window, colors, controls and study behavior are the reference. Preserve the seven destinations and the quiet two-column Today page. The learner can use an original problem bank immediately or replace the current course's weekly queue with their classwork. Each course retains its own history. Open an empty Sunday reset on first launch, as requested. Calc I is the initial selector value. Never pre-populate the user's queue or results.

## Approaches

A second WPF binary would bring back the signed release process the learner wants to avoid. An online service adds deployment and makes private notes depend on a provider. Use a localhost web app launched in Ubuntu instead. It needs WSL running, but uses existing system programs, reads the UI from disk on refresh, and keeps data separate from project updates. Supply a one-click Windows shortcut path and a terminal launch command. No cloud service, app signing, telemetry, public publishing, or changes to Sunday Stack.

## Study contract

- Today shows the week's recap, a recall question, a suggested exercise, related notes on demand, an optional plan excerpt, a 5/20/5 timer and the original three outcomes with reflection. Bring back unsolved work after 2 days, hint-assisted work after 3, independent work after 7. Allow explicit practice and another question.
- Each course has at least 12 solved original exercises spanning its major topics, short reference notes, progressive hints and worked reasoning. Replace the code runner with a per-problem working area and an answer check with stated limits. Use local equation typesetting. Never execute a learner's text. Always allow self-assessment.
- Sunday reset stages files and pasted material, starts a week on local Sunday, merges extra material on the same week, and keeps earlier weeks. Notes and Problems provide browsing, editing, removal, search and import. Preserve text, Markdown, Word notes, CSV/TSV, plain questions and optional source links. Notes-only weeks draw related bank suggestions. Built-in material stays available separately and attempts are real practice.
- Progress groups the latest results by topic and retains a chronological log. Coach lets the learner copy or download a private Markdown brief and bring a seven-day Dot plan back by file or paste. Show the matching day on Today. No automatic third-party handoff.
- Sync supports offline local use, explicit backup and merge, and a user-chosen shared folder including OneDrive where browser permissions allow it. Use a deliberate Sync now action while connected, with a separate file backup option. Use stable IDs and timestamps, retaining deletions. Do not silently overwrite another open session's newer work or a malformed backup.

## Implementation choices

Use Python 3 standard library on loopback, small browser modules and vendored KaTeX. Store versioned personal data outside the repo under the user's Linux data directory. Protect local writes with origin checks and atomic replacement. Serve the UI without stale app caches. Use an isolated profile for verification. Leave the exact storage format, problem selection, parser grammar, shortcut mechanics and responsive breakpoints to the builder. Verify calculations, state transitions, imports, saving across updates and browser flows at desktop and phone widths.
