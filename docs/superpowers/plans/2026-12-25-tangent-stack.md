# Tangent Stack implementation plan

> Use Superpowers executing-plans in this new repository. Check off each task after verification.

**Goal** Bring the daily Sunday Stack study loop to all three calculus courses.

**Architecture** A loopback Python process reads UI files on demand and saves one versioned local profile atomically. Browser modules own math, study scheduling, the interface and user-directed folder merges.

**Stack** Python 3, browser modules, local KaTeX, Node test runner and Playwright.

**Spec** [Tangent Stack design](../specs/2026-12-25-tangent-stack-design.md)

## Global constraints

Open a blank Sunday reset. Keep the source in Ubuntu, separate from both personal study data and Sunday Stack. No cloud or signed installer. Preserve 5/20/5 and 2/3/7 timings.

## Review focus

- Local midnight and Saturday to Sunday boundaries must preserve the prior week.
- A stale second tab cannot overwrite newer data.
- Imported text must remain inert. Preserve quoted CSV fields and Word paragraphs.
- Unsupported math should give help without a false grade.
- A stale backup must not bring back deleted records.

## Tasks

- [x] Write tests in tests/server_test.py for local-only access, imports, versions and persistent writes. Verify failures with python3 -m unittest discover -s tests -p '*_test.py'. Implement server.py with GET /api/data and POST /api/save, /api/docx, /api/problems. Re-run.
- [x] Test weekStart, activation, merge, matching, recommendations, timer and plan parsing in tests/study.test.js using node --test. Implement web/study.js and retest. Verify that imported work stays in its course and that a later independent attempt clears a weak topic.
- [x] Test numeric, algebraic and vector inputs including malformed and unsupported expressions. Add web/math.js, web/catalog.js and locally served KaTeX. Validate every key and formula.
- [x] Use tests/browser.mjs against a temporary data path on a different port. First observe missing interface behavior. Implement web/index.html, CSS, web/app.js and companion modules with seven routes, practice, backup and import dialogs. Verify full learner journeys, persistence and responsive layout.
- [x] Provide Windows shortcut creation and Ubuntu start instructions, document update and data behavior in README.md. Run the entire suite and inspect the live app from Windows. Keep the local repo unpublished.

## Verification record

The automated checks cover local Sunday rollover, import errors, conflicting writes, data persistence across a live file update and server reload, the math bank, review scheduling and a Chromium workflow at desktop and mobile sizes. Folder tests use a temporary browser directory. Real cloud transport between two computers is outside the local test.

The shipped Windows shortcut uses the existing system WSL executable. No signing key or package build is required. The Windows launch and an in-place Python reload were both checked against the local health endpoint.
