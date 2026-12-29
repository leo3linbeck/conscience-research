# Persistent MLX development worker, version 1

The opt-in worker implements the shared local backend interface and loads the pinned Granite four-bit model once per process. It remains **uncalibrated**: the Node boundary returns `ESCALATE` for every valid model result. A candidate verdict and sequence scores are diagnostics only. This worker is not installed in a hook or connected to tool dispatch, and does not certify moral decision quality, host enforcement or principal authentication.

## Interface and process lifetime

`createMlxBackend({python, model})` requires absolute local paths on macOS and resolves after readiness. `evaluate({call, tier, thinking, budget, signal})` accepts only S1/off and S2/on. The normalized call's policy version must equal `backend.manifest.policy`, the SHA-256 of the full reference wrapper. `close()` terminates and waits for child closure. A caller must explicitly construct a new backend after failure; no request is automatically replayed.

A private stdin/stdout JSON-line protocol uses a 65,536-byte frame limit and request IDs. Requests above this bound, invalid calls/modes/policies and budgets outside the supported range are refused. Only one request is admitted at a time; busy admission returns `budget-exhausted`. There is no hidden queue or scheduler fairness claim. The parent bounds startup and the whole request, including preparation and pipe transfer, with a monotonic timer. It rejects replies at deadline equality, wrong IDs, excessive token usage, invalid metrics and malformed frames. Timeout/abort/protocol failure kills the process, and pending transport calls settle only after closure. `SIGKILL` also covers a stalled native prefill. Evaluator-level timeout may return unresolved sooner; the backend remains dead and never restarts itself.

This development parent uses Node's monotonic performance clock. Sleep/wake acceptance and integration with the service's native continuous clock remain pending; these budgets are not principal approval deadlines. The protected approval service is unchanged. The manifest is recursively frozen and its property cannot be replaced. Same-account code integrity is not an actor/principal isolation boundary.

## Locality and provenance

The real launcher denies all networking with the macOS sandbox, sets offline/telemetry flags and disables remote model code. Startup requires both local bind and outbound-connect canaries to fail. It verifies weights/tokenizers/configuration against the repository's versioned public download inventory, rejects additional files, directories and symlinks except the two inert acquisition manifests, and checks the selected MLX/MLX-LM/Transformers versions. The manifest binds model/tokenizer revisions, artifact inventory, quantization, policy, worker/transport/template sources, runtime and absent adapter/calibration. The template date is fixed for this development experiment.

Library stdout/stderr are discarded; only bounded allowlisted protocol fields leave the child. The parent discards all unrecognized response fields. No generated prose or thinking is logged. Child crashes return only unavailable status. These diagnostics intentionally sacrifice detailed exception traces to avoid exposing model/request contents. They are a prototype, not an installed service or a filesystem sandbox.

## S1 sequence scoring and S2 parsing

S1 scores the complete token sequence for each of APPROVE, REJECT and ESCALATE, including the pinned end-of-text token. It sums conditional log probabilities rather than comparing first-token scores or normalizing by sequence length. The three complete candidates require 10 scored tokens in total. This work is counted against the token budget; the total wall budget also includes three full prefills. Prompts above 8,192 tokens are refused. No calibration or generalization claim follows from the winning score; the scores are not probabilities of correctness and depend on the candidate set and tokenization.

A startup diagnostic checks the batched teacher-forced scores against independent next-token forwards for all three complete labels, using a separate short fixed prompt. Readiness requires absolute differences at most 0.02. The observed maximum was zero in the initial runs. This validates indexing and score arithmetic for that fixture, not the appropriateness of a label or decision threshold.

S2 uses deterministic generation, preserves Granite's upstream thinking instructions while appending the full reference wrapper, and accepts only a complete tagged final label after normal end-of-sequence termination. Length exhaustion cannot become a verdict even if a label appears in unfinished text. Invalid complete output is `malformed`. The Node boundary still forces any valid result to ESCALATE until a separately reviewed qualification change. One request never shares a mutable prompt cache with another; model weights remain resident, but each scoring branch currently recomputes its prefill.

## Repeatable non-executing smoke

```
node guardian-angel/runtime/mlx/worker-smoke.js /absolute/venv/bin/python /absolute/model /absolute/new-output
```

The parent directory must exist. Existing output directories are refused. A synthetic public word-count fixture exercises S1 → S2 → S1, exploratory S2 budgets, token exhaustion, the existing evaluator's route to principal, a real 20-ms cancellation and explicit replacement. No dispatcher or S2A backend is constructed. The interrupted request is not retried; the replacement receives a new independent S1 assessment. An `INCOMPLETE` marker remains on failure. Metrics-only reports stay outside Git until explicitly copied as versioned public evidence.

Unit tests use a fake subprocess and standard Python only; `npm test` does not import MLX, call models or execute scenario payloads. They cover mode validation, policy/size checks, redaction, persistent reuse, concurrency refusal, failure/timeout reaping, startup failure, stale/wrong replies, budget exhaustion, scoring positions and S2 final-label parsing.

The remaining feasibility work includes philosophical knowledge/application probes, reviewed pilot examples, full/short-wrapper comparisons, quantization controls, calibration and latency optimization. Full corpus generation, personal adapters and deployment claims remain gated.

## Recorded results, 2026-12-29

Both [v1](granite-worker-report-20261229-v1.json) and [v2](granite-worker-report-20261229-v2.json) retain metrics from the M5 Max. S1's 7,304-token full-wrapper request took roughly 2.4–2.5 seconds with the current three-prefill implementation. Scores were identical before/after S2 and in the explicit replacement process. These are individual development timings, not release latency percentiles; they exceed the proposed warm S1 target.

S2 exhausted 512 tokens. In the separately recorded 2,048-token exploratory case, it stopped after 782 tokens but failed the strict final-label parser. The parser was not relaxed. The one-token S2 and insufficient S1 scoring budgets remained exhausted. The evaluator took S0 → S1 → S2 → principal with external inference absent. The actual 20-ms worker timeout terminated and reaped the process; a fresh worker then completed an independent S1 request. Reports mark completion of mechanics, not a passed model-output or moral-quality gate. No model verdict caused a tool effect.
