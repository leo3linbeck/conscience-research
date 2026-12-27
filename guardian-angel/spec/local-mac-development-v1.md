# Native Mac development path, version 1

The principal selected direct development on the existing Apple M5 Max Mac after cancelling the VM image download while using a hotspot. The target remains a locally installed GA runtime and one resident local model shared by S1 and S2. A VM is not a production dependency. The prepared VM account-provisioning script was never executed; the VM download remains stopped. Do not resume it or download models/packages without renewed authorization.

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

No host account creation, privileged daemon installation or approval UI activation is included in these commands. Packaging changes to the user's account/service configuration require a concrete reviewable plan. Continue native fake-backend integration now; when downloads are authorized, create a pinned, project-local MLX environment and obtain the chosen model artifacts. Then measure shared-resident thinking-off/on behavior, memory and latency. Philosophical probes and the full/short-wrapper pilot follow the authoritative feasibility plan. Full corpus generation, personal adapters and broad host-enforcement claims remain gated.
