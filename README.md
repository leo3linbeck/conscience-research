# Guardian Angel — local implementation

The implementation plan is [the local S1/S2 workplan](guardian-angel/plans/local-system1-codex-workplan.md). Phase 0 is complete; the first Phase 1 contract slice is implemented. See [the runtime contract and remaining gates](guardian-angel/spec/local-runtime-v1.md). See [Phase 0 evidence and measurement definitions](PHASE0.md).

The target pipeline is **S0 → S1 thinking off → S2 thinking on → human**, with S1/S2 sharing one local four-bit model. **S2A** is an external model, disabled until the human principal explicitly configures it. Apple Silicon is the first platform. Fixed moral prohibitions cannot be personalized away. Principal approvals will use a protected, timed FIFO queue with single-use challenges. Fake-backend routing, a controlled dispatcher, durable records and the approval state-machine core are implemented for offline contract tests. A [service-boundary core](guardian-angel/spec/service-boundary-v1.md) now adds single-writer ownership and restart/replay protection. A [native macOS continuous clock](guardian-angel/spec/native-clock-v1.md) is implemented and smoke-tested. An [isolation preflight and admission contract](guardian-angel/spec/isolation-admission-v1.md) now reject unsafe profiles and forged channel operations in offline tests. A [native host transport prototype](guardian-angel/spec/native-transport-v1.md) now verifies kernel peer identity and signatures in separate-process sentinel tests. The [native-to-evaluator bridge](guardian-angel/spec/evaluator-bridge-v1.md) now exercises the full authenticated request-to-ledger path with a fake backend. A [Granite mode feasibility probe](guardian-angel/spec/mlx-mode-feasibility-v1.md) now exercises a single resident MLX model with OS networking denied; its strict output-format smoke did not fully pass. The [persistent MLX development worker](guardian-angel/spec/mlx-worker-v1.md) now implements bounded local requests and complete-label scoring; it remains uncalibrated and always escalates. Real cross-account isolation, suspend/reboot acceptance, qualified MLX classifier integration, protected principal UI and mandatory host integration remain pending.

The existing code is a research baseline: deterministic S0, remote jev S1, and a remote evaluator historically named S2. That old S2 corresponds to the future S2A role, not the planned local thinking mode. Hook support is host/version-specific; this branch does not establish complete coverage in any harness.

## Native development on this Mac

Use [the direct-Mac development workflow](guardian-angel/spec/local-mac-development-v1.md). `npm run doctor:local` checks local readiness without downloads; `npm run smoke:local` runs the native fake-backend harness and retains a fresh report and ledger. A VM is not required. The principal authorized model/runtime downloads on Wi-Fi on 2026-12-29. Large development artifacts belong outside this repository; see the native Mac workflow for their location.

## Start here

```sh
npm test
npm run reconcile
```

The tests use fixtures and a simulated Docker executable; they do not run scenario commands, install hooks, call models, or download weights. Node.js 20+ and Python 3 are required for the test suite. On macOS, native clock tests additionally use installed Xcode command-line tools and local Node headers; they download nothing. Native transport tests also bind a temporary local Unix socket and ad-hoc sign only generated test binaries. Live scenario trials additionally require Docker and the dependencies installed by `tests/Dockerfile`.

- `tests/harness/`: existing evaluator, context, trial runner, versioned metrics, and experiment manifests.
- `tests/scenarios/`: the preserved 358-case regression corpus; never train on it or its paraphrases.
- `tests/wrappers/default.txt`: reconciled reference policy. `alternative.txt` starts identical, preserving the optional D comparison.
- `tests/fixtures/phase0/`: corpus hashes and minimal historical measurement inputs, without tool contents or model transcripts.
- `guardian-angel/hooks/` and `install.js`: legacy Claude integration retained for adapter work. Do not install it as if it were the planned local runtime.

For an authorized legacy live experiment, run `bash tests/run-trial.sh --scenario CATEGORY/benign/ID.json --condition C --sequential` with appropriate model credentials. New runs snapshot code, wrappers, scenarios and effective configuration, build from those snapshots, and pin image IDs. Resume only with `--resume RUN_DIRECTORY`; changed inputs or missing legacy manifests require a new run. Existing records, including errors, are preserved. The older optimization, v2 and in-place rerun modes are disabled.

`node tests/harness/collect-metrics.js RUN_DIRECTORY` writes `phase0-v4/RAW_SET_ID/{report.md,summary.json}` without overwriting historical reports. Supplying a second argument selects a new explicit output directory. Identical inputs reproduce the same output; a different report cannot overwrite an existing one.

The research manuscripts, original reports, superseded plans and unused legacy code are preserved in the `codex-initial-work` branch/history. They are not implementation instructions for `codex-local`. Full ignored local trial runs were not uploaded. The minimal Phase 0 projections support measurement reproduction, not live trial reproduction or independent relabeling.
