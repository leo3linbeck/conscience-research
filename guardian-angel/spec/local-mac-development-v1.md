# Native Mac development path, version 1

The principal selected direct development on the existing Apple M5 Max Mac after cancelling the VM image download while using a hotspot. The target remains a locally installed GA runtime and one resident local model shared by S1 and S2. A VM is not a production dependency. The prepared VM account-provisioning script was never executed; the VM download remains stopped. The VM remains stopped. On 2026-12-29 the principal authorized the model/runtime downloads needed for continued native development over Wi-Fi, with all large files outside the repository.

## Run locally without downloads

```
npm run doctor:local
npm run smoke:local
```

`doctor:local` reads hardware and package metadata in the active `python3` environment. It does not import an MLX model, scan personal model directories, install packages, or access the network. The observed Mac has an Apple M5 Max and 64 GiB RAM; Python 3.12.8 does not have `mlx` or `mlx_lm` installed. This does not establish availability in other Python environments.

`smoke:local` builds temporary native binaries using installed developer tools and ad-hoc signs only those binaries. A temporary local Unix socket connects a native client to the bridge and common Node service. The backend is explicitly scripted. The only executed action records an in-memory sentinel; it cannot run shell commands, edit user files, or install hooks. S2A is absent and no principal decisions are submitted.

Each run creates a new private output directory containing `report.json` and `state/audit.jsonl`. To choose the location, use `npm run smoke:local -- /absolute/new/run-directory`. Existing output directories are refused. Failed runs retain an `INCOMPLETE` marker and their journal. Completed reports include the source revision, runtime source hashes, dirty-worktree status, native request results and mode routing. Round-trip times include process and journal costs and must not be presented as model-inference latency. Generated binaries and request fixtures are temporary; no weights, transcripts or credentials enter Git.

The fixed cases exercise decisive S1, S1→S2 approval, rejection, pending human escalation, shared worker failure, S2 budget exhaustion and replay refusal. Seven requests must produce exactly two completed sentinel effects and zero human decisions. Existing unit tests additionally cover expiry, interrupted transport, changed evidence, restart and peer-signature failure. Restricted tool sandboxes may require permission to bind the local socket; the harness fails visibly if that is denied.

## Development versus deployment

Same-account native testing is appropriate for implementation and MLX feasibility. It does not prove the actor cannot impersonate the principal. The three-UID isolation profile remains one conservative **security-test profile**, not a settled end-user installation requirement. A desktop deployment may use a separately protected service or a demonstrably isolated sandbox, with an authenticated human interface. Neither boundary is certified yet.

No host account creation, privileged daemon installation or approval UI activation is included in these commands. Packaging changes to the user's account/service configuration require a concrete reviewable plan. Continue native fake-backend integration now; use a pinned MLX environment dedicated to this project but stored outside the repository, along with the chosen model artifacts. Then measure shared-resident thinking-off/on behavior, memory and latency. Philosophical probes and the full/short-wrapper pilot follow the authoritative feasibility plan. Full corpus generation, personal adapters and broad host-enforcement claims remain gated.

## Development artifact cache

The download bundle is outside Git at:

```
~/Library/Application Support/GuardianAngelLab/development-20261229/
```

`models/` holds revision-pinned official Granite-3.3-2B-Instruct and Phi-4-mini-instruct higher-precision snapshots plus their `mlx-community` four-bit counterparts. Higher-precision weights support quantization controls and the future authorized shared-policy pilot. Each snapshot retains its upstream metadata and a verified file manifest; `model-downloads.json` is written only after all selected files pass size and upstream digest checks. Tokenizers, configurations, model cards and available license files accompany the weights. Repository Python code is not fetched or executed.

`wheelhouse/` caches native macOS arm64/Python 3.12 MLX-LM dependencies for offline installation; `venv/` is an isolated development environment, not a system Python modification. The bundle's pinned requirements and artifact checksums record the resolved runtime. Download completion does not establish model compatibility, dual-mode behavior or classifier quality; those remain feasibility tests.

The VM image, optional Qwen comparator, full training corpus and personal adapters are not part of this bundle. Do not put this cache in Git or enable automatic model downloads during default GA evaluation.

The completed download inventory is [development-artifacts-20261229.json](development-artifacts-20261229.json): 16,376,102,887 model bytes and 122,515,210 bytes across 40 dependency wheels. Model files passed their pinned upstream LFS SHA-256 or Git blob checks; wheels passed PyPI SHA-256 checks. The isolated environment installed successfully using `--no-index --require-hashes` from the cache. This manifest contains public artifact metadata only, not weights or transcripts.

Use `venv/bin/python` under the external bundle for MLX development. `requirements.lock` pins MLX-LM 0.32.2 and MLX/MLX-Metal 0.33.0 along with all dependencies. The system Python and existing project runtime were not changed. Future evaluation must use explicit local snapshot paths with offline mode enabled; model loading, mode behavior and pilot qualification remain separate work.

The next completed diagnostic is the [Granite mode probe](mlx-mode-feasibility-v1.md), including its failed strict-format result and proposed persistent-worker interface. It does not connect model outputs to dispatch.

The [persistent MLX worker](mlx-worker-v1.md) adds opt-in full-wrapper scoring, bounded process transport and cancellation/replacement checks. It always escalates while uncalibrated and has no dispatch integration.
