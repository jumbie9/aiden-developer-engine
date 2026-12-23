# Aiden Developer Engine 1.0

An independent, browser-based programming workspace for Aiden Aether. The core editor, starter source generator, local improvement rules, restricted JavaScript tests, source review, checkpoints, rollback, ZIP export and workspace backups do not need any inference provider or server. Optional Qwen code drafting uses WebGPU on your own device.

## Publish for testing on GitHub Pages

1. Download and extract the release ZIP.
2. Create a NEW public repository named `aiden-developer-engine` under your GitHub account. Keep the existing AI Engine, Image Hub, Knowledge Hub and Render projects intact.
3. Open the repository, choose **Add file → Upload files**, and upload the extracted contents (not the ZIP and not an enclosing directory). Make sure `index.html`, `app.js`, `core.js`, `safe-js.js`, `zip.js`, `model.js`, `browser_engine_worker.js` and `style.css` are at the root. Include `.nojekyll` if available.
4. Commit changes to **main**. Under **Settings → Pages**, select **Deploy from a branch**, branch **main**, folder **/(root)**, then save.
5. Wait for the Pages deployment to finish. For Rohan's account the expected URL is https://jumbie9.github.io/aiden-developer-engine/
6. Open it in a modern browser over HTTPS. Wait for the heading to show the device workspace. No API key is required for the core features.

Do not upload private source, credentials, generated backups or files from a workplace without permission. GitHub Pages is a static site; it does not execute Python on GitHub or supply persistent server-side computation. The release contains no private data.

## First acceptance test

The initial workspace has calculator.js, a README, and four regression tests. It is safe to use the built-in example without any model download.

1. In **Code workspace**, select calculator.js.
2. Under **Automatic improvements**, choose **Handle division by zero**.
3. Click **Propose improvement**. This modifies a draft and adds a test requiring divide(9, 0) to return null. The approved baseline remains unchanged.
4. Click **Run checks & tests** under **Proposals & tests**. Expect **Baseline 4/4**, **Candidate 5/5**.
5. Review the source diff and all five test results. Click **Approve tested checkpoint** and confirm.
6. Under **Version history**, find the Starter calculator, click **Restore**, and confirm. A new rollback checkpoint records the restoration; the improved checkpoint remains available.
7. Under **Export & backup**, export the approved source ZIP and full workspace backup. Refresh the page. Your device workspace should remain available.

Further tests: try the square or clamp rule, or create a new blank workspace and choose the HTML Hello World template. Select index.html and click **Preview markup**. The preview intentionally displays only sanitized structural HTML, not CSS, images, external resources or executable scripts. Existing draft edits are private to the browser until explicitly exported.

## Optional AI programming

In the model panel select the small Qwen 0.5B or larger 1.5B model, click **Load browser AI**, and wait for startup inference. Only enable downloads if allowed on your computer. WebGPU, workers, HTTPS and compatible hardware/drivers are required. Model assets and the pinned WebLLM runtime are downloaded from their existing external distribution sources; this is not a paid inference API. Initial downloads may be large. Availability and speed depend on the browser/device.

Enter a programming task, choose an output path and language, then click **Generate unreviewed draft**. The output is stored as source, never executed automatically. Review it, add appropriate behavior tests where supported and approve a checkpoint. This can draft source in multiple languages, but model generation quality is variable and other languages are not behavior-tested in the browser.

## Test cases

The bounded JS interpreter accepts named pure functions, scalar values, local variables, basic arithmetic and comparisons, `if`/`else`, simple Math methods and explicit returns. It excludes arbitrary browser/host APIs, modules, loops, dynamic code execution and networking. It is not a general-purpose JavaScript engine.

Example test case in the JSON array:

```json
{"id":"divide-zero","file":"calculator.js","fn":"divide","args":[9,0],"expected":null}
```

Protected approved test IDs keep their existing expectations, even if omitted in a candidate. Add new IDs instead. Changed files with no behavior tests are identified. Unsupported source is stored but not behavior-tested; manual review is separate from tested approval. Passing cases do not prove general correctness or security. Changes made after checks invalidate approval. A blank workspace starts a new checkpoint, keeping recent history. Backups contain an integrity digest, not authentication or encryption.

## Local Python verification (optional)

After downloading the source package to a computer with Python 3:

```sh
python local_verify.py your_file.py
python local_verify.py --safe-run your_file.py
```

The first command compiles for syntax only. The second uses the bounded Aiden Python interpreter, not arbitrary CPython execution, and accepts only its explicit safe subset. Neither downloads packages nor deploys anything. The GitHub Pages interface cannot invoke this command.

## Storage and scope

The workspace is stored in browser IndexedDB scoped to the Pages path. Up to 40 text source files (64 KiB each, 512 KiB total), up to 80 tests, and 20 recent checkpoints are retained. Export private backups regularly; browser storage can be cleared. Backups and approved source ZIPs can be transferred manually. Source ZIPs contain source, test JSON and manifest; they are not auto-commits or automatically deployable projects.

The three Aiden hub links are shortcuts to the existing intended repositories, not cross-origin read/write integrations. Developer Engine 1.0 is a separate workspace, not a replacement for the currently deployed Render application. No remote services were deployed and no live Aiden source was rewritten by this release. Full arbitrary project execution, unattended code rewriting and deployment, server-side persistence, and integration with main Aiden are future work.

## Developer tests

With Node.js 18+:
```sh
node tests/test_core.js
node tests/test_ui.js
```
These exercise real restricted JS execution and a simulated DOM/IndexedDB workflow. The optional browser-model UI path is mocked in the simulation. A real GitHub Pages browser and WebGPU model download must still be tested by the user. See TEST_RESULTS.md.
