# Tangent Stack

A personal Calculus I–III study app based on Sunday Stack. The first screen is an empty Sunday reset. All practice materials, app code and math fonts work on this PC without an internet connection.

## Open the app

In Windows, open **Start** and search for **Tangent Stack**. The local shortcut calls Windows’ WSL launcher to run the project in Ubuntu and open a dedicated Edge window. If you move the project, update the shortcut’s working path in its arguments.

You can also launch it from Ubuntu.

```sh
cd ~/projects/tangent-stack
python3 server.py --open
```

For a regular browser tab, run `python3 server.py` and open [Tangent Stack](http://127.0.0.1:43127/). The server listens on this computer only. If it is already running, use the same address. The only runtime requirement is Python 3.10 or later. The Windows shortcut targets `wsl.exe` with these arguments. Replace <ubuntu-user> with your Ubuntu username.

```text
-d Ubuntu --cd /home/<ubuntu-user>/projects/tangent-stack --exec /usr/bin/python3 server.py --open
```

## Update locally

1. Save any open work. Edit the project inside Ubuntu.
2. For changes under `web/`, press **Ctrl+R** in the app. The server reads those files from disk and sends them with caching disabled.
3. If `server.py` changes, run `python3 server.py --reload` in the repo and refresh after a moment. If the app is closed and the server is off, launch from Start.

No new Windows executable, Store submission, signing subscription, or Azure service is involved. Changes are local. The app does not fetch releases or deploy files to other machines.

## Study

- **Sunday reset** keeps separate Calc I, II and III drafts. Type or import notes and assigned problems, then start the week. The week starts on your local Sunday. Adding to an open week keeps the existing material. Only identical entries are skipped. Past weeks stay available.
- **Notes** accepts text, Markdown and text extracted from Word `.docx` files. Paste LaTeX between dollar signs to typeset equations. Use double dollar signs for display math. Word graphics and equation layout are not preserved.
- **Problems** accepts one question or URL per line, or header-based CSV or TSV. Quote fields containing delimiters. The optional practice bank contains 49 worked exercises, with 16 each in Calc I and II, and 17 in III. Choose **Practice in Today** for immediate practice or **Add to Sunday draft** to build a week. The bank is separate from your material.
- **Today** includes a 30-minute timer for recall, solving and reflection. Use **Solve & check** to save work per question. A course problem can have an optional answer key, hint, worked solution and source. A notes-only week can suggest exercises by topic.
- **Progress** uses the latest result for each problem to surface weak topics. Reviews become due after two days for stuck, three for hint-assisted and seven for independent work. You can pick any exercise manually.
- **Coach** prepares a Markdown brief for Dot. Review it before sharing. Paste or import the returned plan with headings from `## Sunday` through `## Saturday` to see each day in Today.
- **Sync** exports or merges a JSON backup across all courses. For folder sync, select a private folder in Edge or Chrome, such as a shared OneDrive folder, then select **Sync now**. Run it again after studying. Allow the provider time to transfer the file before syncing on another computer. Reconnect the folder in each new session. The newest edit or deletion wins for the same item. Avoid simultaneous edits. Test with a backup first.

Example CSV for **Paste list** or **Import problems**.

```csv
title,question,topic,difficulty,answer,hint,solution,url
Power rule,Find the derivative of $x^3$.,Derivatives,Easy,3*x^2,Use the power rule.,Multiply by 3 and lower the exponent by one.,
A point,"Evaluate $f(1,2)$ for $f(x,y)=x+2y$.",Partial derivatives,Easy,5,Substitute the coordinates.,$1+2(2)=5$.,
```

## Answer checks

Use plain expressions in the answer and key fields. Examples include `2/3`, `pi/2`, `3*x^2`, `sin(x)`, `sqrt(5)`, `exp(x)` and `(1,2,3)`. Angles use radians. Both `log` and `ln` mean natural log. Include `+C` when requested. Supported verdicts include `converges`, `diverges`, `yes`, `no`, `dne` and `infinity`.

The checker compares numerical values with a tolerance of one part per million or an absolute tolerance of 0.000001 near zero. It samples expressions at several points. Matching samples cannot prove an identity, domain or reasoning. For a proof, a sketch, or an unsupported format, compare with your own work and choose the outcome yourself. The app never runs a typed answer as code.

## Local data

The default profile is `~/.local/share/tangent-stack/study.json` in Ubuntu, outside this repository. If `XDG_DATA_HOME` is set, its `tangent-stack` directory is used. Files are local plain text. Back up before moving or deleting an Ubuntu distribution. Keep backup files and exported briefs private.

The app saves data with an atomic file replacement. A stale window will ask you to reload instead of overwriting a newer study file. Click **Save & close** to persist scratchpad work in Ubuntu. The timer and temporary input recovery belong to the current browser tab. Sync does not transfer app updates, timer state, or browser permissions.

## Development

The app serves the files under `web/` directly. Python handles profile storage, Word extraction and list import. Browser modules handle scheduling, answer checking, rendering and folder sync. The local files under `web/vendor/` include KaTeX and its license.

Tests use Node, Playwright Chromium and Python. They run on temporary profiles and random ports.

```sh
npm ci
npx playwright install chromium --only-shell
npm test
```

After changing the pinned KaTeX version, run `npm run vendor` and rerun the tests. Keep the bundled CSS, JS, WOFF2 fonts and license together.
