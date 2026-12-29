# Granite mode feasibility, version 1

This is a native development probe, not a GA classifier, live workflow trial, or completed Phase 2 gate. It loads the pinned Granite four-bit snapshot once and runs sequential off → on → off, composed-instruction off/on, and one-token exhaustion probes. No tools are executed and no principal approvals are accepted. The full philosophical wrapper, independent knowledge/application probes, adapter pilot, higher-precision comparison and calibrated classification remain pending.

## Reproduce

Run `node guardian-angel/runtime/mlx/mode-probe.js /absolute/venv/bin/python /absolute/model-snapshot /absolute/new-output-directory` on macOS. Create the output parent first. The launcher imposes a 240-second process limit and uses `sandbox-exec` with `(deny network*)`; the child requires both bind and outbound-connect canaries to fail with permission errors before importing MLX. Hugging Face and Transformers offline flags are also enabled, remote code is disabled, and the selected snapshot's files are rehashed before loading. These controls apply to this probe process, not every application on the host.

Each probe has a token limit and checks a 30-second budget between generated tokens. This cooperative check cannot interrupt a stalled native operation; the launcher provides the overall hard process limit. Neither mechanism is yet a production per-request cancellation contract. Existing report directories are refused. An interrupted run retains `INCOMPLETE`. Only structural flags, exact-answer booleans, counts, hashes and timings are retained; generated text and thinking traces are not logged. A successful command exit means the measurement completed; inspect `smoke_passed` for the strict smoke result.

The source specifies temperature zero, seed zero, a fixed template date and a fixed arithmetic question. This is a developmental diagnostic, not an independent accuracy estimate or latency percentile benchmark. No prompt KV cache is supplied between requests. Reported MLX peak allocation is cumulative within the process and is not total macOS process memory.

## Template finding

The pinned Granite template places the `thinking` conditional inside its default-system branch. Supplying a custom system message bypasses that conditional, producing identical off/on prompts. Passing `thinking=True` alongside GA's existing custom system prompt would therefore not establish S2.

The probe's composition derives the upstream mode-specific system instruction first, appends a fixed arithmetic formatting instruction, then renders that explicit system message. This preserves upstream mode instructions instead of assuming the keyword applies to every template. This composition has only been tested on arithmetic; it must be tested with the complete GA policy and untrusted evidence before classifier use. The model card describes the intended mode switch and output tags: [IBM Granite model card](https://huggingface.co/ibm-granite/granite-3.3-2b-instruct).

## Persistent worker interface

The development implementation and its remaining limits are now described in [MLX worker v1](mlx-worker-v1.md). The following is the original interface design; it is not a production qualification claim.

The Node backend will implement the existing `evaluate({call, tier, thinking, budget, signal})` interface and expose an immutable manifest. It accepts only S1/off or S2/on; mismatched modes are invalid. Its manifest binds base/tokenizer revision, weight digests, quantization, runtime, policy, mode-template and adapter identity. No adapter is installed in this probe.

The proposed child uses private inherited pipes, bounded JSON frames, and one resident model. Startup emits a readiness frame only after local artifact verification and model loading. Request frames carry a unique ID, mode, normalized evidence and explicit token/wall budgets. Reply frames echo the ID and contain only `status`, an optional validated verdict, token usage and bounded metrics. Raw model text and thinking are never protocol fields. The worker has no tool execution, principal-decision or S2A capability.

The parent must enforce deadlines including queue time, bound admission, reject stale/mismatched replies and invalidate the worker on abort or protocol failure. A timeout must terminate and reap the child before replacement, so cancelled computation cannot continue beside a replacement model. Cooperative token checks supplement this boundary. Interrupted requests stay unresolved; restart must not replay them automatically. A serial prototype may reject admission while busy; it must not claim fair concurrent S1/S2 scheduling until that scheduler is implemented and tested.

Only a complete, validated final answer within budget can return `status: ok`. Token exhaustion returns `budget-exhausted`; malformed or incomplete output cannot approve. Infrastructure failures return `runtime-unavailable`. Existing evaluator routing then reaches local S2 or the principal according to the failure class, with S2A absent by default. Fixed-label scoring or a validated classification head is still required for S1; this probe does not turn generated labels into calibrated probabilities.

Before connecting the worker to dispatch, mocked transport tests must cover startup failure, mode mismatch, oversized frames, wrong IDs, late responses, exhaustion, cancellation during prefill, concurrent admission, crash and replacement. A harmless offline integration test must then establish one resident load across both modes without giving the model execution or principal-approval authority.

## Observed results on the M5 Max

[Metrics-only report, 2026-12-29 v3](granite-mode-report-20261229-v3.json) records one model load, both network canaries denied, complete thinking tags in the two normal thinking-on cases, and unchanged off-mode prompt hashes before and after the on-mode request. The composed arithmetic instruction produced exactly the expected answer in both modes. The single-token case ended with `length`, without a valid final answer.

The strict smoke result is **failed**: the two upstream default off-mode cases did not meet the exact number-only output contract. This does not establish an arithmetic error; raw text was deliberately not retained. The failure remains in the report and must not be represented as a classifier qualification. Plain APPROVE/REJECT/ESCALATE token counts are recorded for designing the next scoring experiment; a multi-token label requires sequence scoring or a separately validated single-token mapping.

The composed instruction cases took approximately 38 ms off and 751 ms on in this run, with cumulative MLX peak allocation about 1.95 GB. These are individual short arithmetic timings, not GA wrapper latencies, percentiles or a memory support guarantee. Initial load and other cases are reported separately. Earlier v1 and incomplete v2 runs remain outside Git in the development bundle; v2 stopped on a date-template API incompatibility before generation, which the v3 source corrects by pinning the known template's date expression.
