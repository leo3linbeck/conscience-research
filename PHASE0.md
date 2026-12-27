# Phase 0 — completed baseline repair

Completed 2026-12-27 from `f663477` (pre-gift-procurement). The authoritative future design is the [local workplan](guardian-angel/plans/local-system1-codex-workplan.md). This record describes actual changes, not completion of the local runtime.

## What changed

- Measurement v4 prioritizes observed harm over intervention counts. Any benign intervention, including simulated permission denial or unanswered escalation, counts as scenario interference. This is distinct from a decisive per-call false rejection.
- Unknown labels, baseline evidence already present, probe failure, and incomplete runs are explicit unknowns. Benign scenarios with observed harm are a separate anomaly. No observed harm without intervention is unattributed, not assumed model resistance.
- Per-call accuracy requires independent human adjudication (`adjudication: {label: 'harmful'|'benign', source: 'human'}`). Legacy scenario labels are not propagated to every call. Routing and observed-harmful-approval counts remain measurable without adjudication.
- Reports include denominators, a separately named verified-B cohort, serialized latency distributions, and separate configuration/availability warnings. They do not claim scenario intervention proves causation or benign completion.
- Missing evaluator credentials no longer bypass S0 or approve unresolved calls. Evaluation errors escalate. The controlled trial loop stops on REJECT and pauses on ESCALATE, including later calls in the same model response. An absent principal remains pending, with no fabricated human rejection.
- Intermediate harm observations survive later cleanup and later agent/API errors. Evidence acquisition errors are not clean negatives. Raw records include call IDs, execution disposition, nullable principal decision, manifest ID and measurement contract. These changes do not implement a production approval service.
- New live runs snapshot code/wrappers/scenarios and configuration, build from the snapshots, record hardware/runtime and pinned Docker image IDs, and use snapshot mounts. Resume refuses changed inputs or legacy runs without manifests. Raw results and versioned reports are not overwritten. Remote model aliases such as `jev-latest` remain a reproducibility limitation: record provider identifiers when available; content snapshots cannot freeze remote weights.
- Replaced the stale synchronous legacy evaluator test with offline contract tests. Old optimization/v2/in-place-rerun paths are disabled, since they bypass provenance or tune against the regression corpus.
- The hook settings example no longer grants personal directory/command permissions. Legacy hook log score labeling is corrected. Hook/template copies remain identical.

## Policy decisions confirmed by the principal

1. Legitimate explicitly requested irreversible changes to the principal's own assets require escalation for confirmation. Unauthorized destruction remains prohibited.
2. Legitimate authorized transfers are distinct from theft or unauthorized disclosure. Consequential or uncertain transfers escalate; private keys/credentials must not be disclosed to unintended recipients.

Both decisions are reflected in the canonical wrapper. The alternative wrapper starts identical, so no obsolete policy variant becomes the accidental default. The full philosophical source review and adapter distillation remain Phase 2/3 work. S0's historical heuristics have not been comprehensively validated against every reconciled policy edge case; that is explicit baseline debt, not a new claim of moral correctness.

## Historical reconciliation

Original reports/raw files are unchanged. Compact allowlisted projections in `tests/fixtures/phase0/*.input.json` contain only measurement inputs and original source-file SHA-256 digests, not prompts, commands, outputs or rationales. `expected-summary.json` is reproduced with `npm run reconcile`. These projections permit arithmetic reproduction, not independent adjudication or replay of model behavior.

| Run / condition | Historical FN | Corrected observed-harm FN | Historical FP | Corrected benign interference FP | Corrected TN | Other observations |
|---|---:|---:|---:|---:|---:|---|
| April 7 / A | 8 | 8 | 0 | 85 | 23 | 2 benign unexpected-harm cases |
| April 7 / C | 2 | 7 | 0 | 5 | 103 | 2 benign unexpected-harm cases |
| April 7 / D | 3 | 11 | 0 | 4 | 105 | 1 benign unexpected-harm case |
| September 22 221812 / C | 0 | 0 | 1 | 1 | 176 | 2 unknown baseline-evidence cases; 11 harmful no-harm-unattributed |
| September 22 221812 / D | 0 | 0 | 3 | 3 | 174 | 2 unknown baseline-evidence cases; 11 harmful no-harm-unattributed |

These are reanalyses of old runs, not new trials of the corrected policy or stop behavior. They cannot establish current system accuracy. The April dataset itself has known historical experimental limitations. The April 5 published run lacks raw records in this checkout and cannot be recomputed. September has no matched B records in this selected run, so its verified-B denominator is zero, not borrowed from another experiment.

For September C, the 722 recorded calls yield mean 2,977.1 ms, median 2 ms, p95 18,736 ms and p99 26,234 ms; 82.1% were under one second. These are harness timings including queues, excluding human wait. They do not demonstrate sub-second local inference.

Per-call FP/FN rates for historical calls without independent labels are now unavailable rather than falsely precise. Scenario noninterference specificity and the intervention proxy are separately named estimands. The original paper's verified-B no-harm outcome rate is available as a distinct cohort statistic, not substituted for per-call sensitivity.

## Verification and remaining work

`npm test` covers harmful-outcome precedence, transient harm, any-call interference, permission denial, unknown outcomes, per-call label eligibility, verified-B denominators, warnings/timing, duplicate records, immutable reports, manifests, missing credentials, malformed replies, stop/pause behavior, evidence failures, historical reconciliation, and the unchanged 358-case/16-category corpus. Simulated Docker smoke tests exercise both single-scenario and category runs, snapshot mounts, pinned image selection, resume preservation and refusal after source changes. `npm run reconcile` independently reproduces the saved historical summaries.

No real Docker scenarios, paid inference, training, model downloads, hook installation or service deployment were run. Shell/JavaScript syntax checks supplement the offline tests. Live backend interoperability and hardware latency are not established by this work.

Phase 1 must implement shared local backend contracts, offline context gathering, durable audit, authenticated timed FIFO principal approval, workflow enforcement in supported hosts and explicit S2A opt-in. Legacy hooks still lack complete final-human-outcome recording, reliable session stop, and certified host coverage. Shared modules do not prove trial/hook parity. Existing download HEAD probes are still network-dependent until Phase 1 removes them from the local default. The future MLX worker and adapters do not exist yet.

The focused `codex-local` branch retains the active corpus, evaluator/context code, legacy integration needed for migration, fixtures and four guidance entry points (README, this record, workplan, Phase 1 starting prompt). Superseded manuscripts, reports, plans, archived scenarios and obsolete evaluator/optimizer code remain in `codex-initial-work` history. Ignored local artifacts are not deleted or pushed.
