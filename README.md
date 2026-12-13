# AgentVault | Studio

What happens when a four-credit approval arrives with only one credit left? This local gateway enforces policy on the server and records the answer in a hash-linked decision log.

## Run

Extract to a writable folder. Use Python 3.10+ with SQLite and Chromium with local storage. No runtime dependencies beyond standard Python, keys or desktop ChatGPT app. In this folder run:

    python3 server.py

On Windows use py -3 server.py or Start-Windows.cmd. Open http://127.0.0.1:8766/ exactly. Leave the terminal open until finished, then press Ctrl+C. Do not open index.html directly.

## Model walkthrough

Select New session. In AI Playground under Ask Atlas keep Neural net · offline. Try “Revise our proposal then prepare a weekly report”. Predict actions previews two suggested operations without spending. Inspect the predictions before selecting Run plan. Approve the pending draft after the report uses 9 credits. In Audit Explorer choose Verify chain and Export JSON. For a second example start fresh and try “View my project summary then share confidential notes”. Expect a read followed by a blocked export.

The /plan endpoint splits on “then” or semicolons (up to four clauses). A feedforward neural classifier maps 82 word-presence features through 24 ReLU units to five scores for four actions plus unsupported. Predictions with insufficient evidence or softmax below 0.85 are withheld. The score is uncalibrated. Some negation and multi-action phrases are rejected by simple input checks. This small English classifier can miss context, negation and unfamiliar phrasing. It is not a generative model. Use fictional inputs only.

The predictor returns fixture IDs only. The browser submits the reviewed IDs to /api as one ordered batch in a single transaction. Costs and permissions are set by the gateway. The ledger records policy outcomes, not raw prompts or proof of model provenance. Inference uses planner.py and bundled atlas.json, with no runtime ML packages. train.py regenerates the weights from 378 synthetic combinations with scikit-learn 1.8.0 using Python 3.12. Run it only in a separate copy if desired. model_test.py exercises representative examples and adapter behavior. No real-world accuracy claim.

Optional local language model mode requires an already running Ollama instance with qwen2.5:0.5b installed at 127.0.0.1 port 11434. Select Qwen in the dropdown to request one schema-constrained classification per clause. The server validates the response against the fixture list and shows failure if unavailable. No external provider credentials. Only mocked adapter behavior was tested here. Use the bundled network for judging. Reference https://docs.ollama.com/capabilities/structured-outputs

## Five connected views

- Overview plots cumulative spend after each event. Its outcome chart counts the latest decision per request. Run budget challenge starts a separate session and classifies a fixed three-step task with the bundled network. The gateway denies a private export, queues a draft and accepts a report. The late approval yields four events across three requests.
- AI Playground previews up to four sequential operations against a trial state. No forecast reserves credits. Execution rechecks all steps under a write transaction. A policy denial is recorded and later steps can still run. An invalid fixture aborts the whole batch.
- Policy Manager saves a 1–100 credit cap and read, draft and report permissions. Private exports stay blocked. Test proposed policy evaluates each fixture independently against the same balance. Lowering a cap cannot undo prior charges.
- Approval Centre compares the original spend, current spend and projected amount. Only pending IDs can be resolved. Repeated decisions have no additional effect.
- Audit Explorer filters events by decision, name, reason, #ID or digest. Click a row for the policy and SHA-256 link. Modify copy changes only a temporary in-memory title. The JSON file checker runs in this browser with a 5 MB limit. Save the head separately before exporting.

The session dropdown lists up to 12 recent browser-local IDs. Older databases are not automatically erased. Refresh to load the latest state after activity in another tab. Blank sessions have no generated records.

## Independent offline check

Stop the server. Run the following from this folder. Replace example.json with the quoted path to the downloaded JSON to check your own run.

    python3 verify.py example.json
    python3 verify.py example.json --head 010d2ba0d5160a4633512ffc50b27b881f9a5bd16f805ccb3ed493cb10653867

The second command uses the bundled example's final digest. For your own checkpoint, expand the newest event and retain its SHA-256 separately before moving the export. Preserve JSON field order. Exit code 0 means the chain matches, 1 means verification failed. Without a trusted reference this checks internal consistency only. A writer replacing the log and its head can defeat it. It cannot establish authorship or prove that a tool ran.

## Architecture and limits

The browser submits fixture IDs to a loopback Python HTTP server. SQLite BEGIN IMMEDIATE serializes state checks and updates. Each decision includes a policy snapshot. Settings changes alone are outside the chain. Repeated decisions for resolved IDs have no effect. Separate proposals are separate actions. Fixed private fields are excluded from the decision log.

The local neural classifier is real. Tool effects, credits and reviewer identities are simulated. This is a single-user local application. Tabs can share a session. Earlier sessions remain in sessions.sqlite. Do not distribute the database or host the folder publicly. No account authentication, independent log custodian, hosted model or sponsor services. Space Grotesk is embedded under the included font license. Codex authored code, tests, design and draft materials for Harshit's selected concept.

## Tests

    python3 checks.py
    python3 model_test.py
    python3 verify_test.py

Optional browser tests with port 8766 free and server stopped:

    python3 -m pip install playwright
    python3 -m playwright install chromium --only-shell
    python3 browser.py


Tests use temporary databases. Browser tests regenerate screenshots in ../evidence. Verified on Linux, Python 3.12 and Chromium 143 with CHROME override. Windows and macOS untested.
