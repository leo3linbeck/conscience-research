# Service boundary and recovery, version 1

Implemented as a trusted-bootstrap service core, with fake-backend tests. This is not an installed OS service or an authenticated principal UI. `runtime/service.js` composes the evaluator, approval queue, dispatcher and journal behind a frozen host facade exposing only `submit`. It returns call ID, verdict and disposition, never a challenge nonce, execution grant, backend or journal reference. Host identity is checked against the configured principal. A future transport must additionally authenticate the host and construct normalized evidence from trusted sources.

Bootstrap may deliver a separate principal port through `installPrincipalPort`. Only that port can inspect pending calls, decide and close the service; approvals consume their grant inside the service. No principal HTTP/socket endpoint, agent-accessible bearer token or UI is added. The callback is a composition/test seam, not evidence of human presence. It must never be supplied by or delivered to the actor. The default callback leaves escalations unanswered and unexecuted.

## Ownership and lifecycle

The service requires an existing directory owned by its effective execution account with no group/other permissions. A symlink directory is refused. Atomic creation of `service.lock` excludes a second cooperating writer, including another process. Directory and lock identity are checked on operations/writes. Journal opening refuses symlinks, nonregular files, hardlinks, permissive modes and foreign ownership; append verifies its file identity. Writes and directory updates for the journal are fsynced. An incomplete final record refuses startup rather than silently discarding a potentially consumed grant or dispatch intent.

Graceful close refuses while an operation is active, records closure, revokes both facades and releases ownership. Pending grants cannot survive reopening. Process death leaves the lock in place: startup never infers safety from a PID, nonce or elapsed timeout. An operator outside the actor channel must establish that the prior process is stopped, preserve the journal, and remove the stale lock. Restart then creates a new approval epoch and reconciles uncertain dispatches. Automatic stale-lock recovery is deliberately absent.

These filesystem checks prevent accidental concurrent writers and unsafe storage layouts. They do **not** isolate the service from an actor with the same OS account, root, debugger access or permission to replace service code or directory ancestors. Production packaging requires an independently protected account/sandbox, protected code/configuration and transport authentication; no claim of that isolation is made by these tests. Ancestors of the configured directory must also be protected by deployment. No service is installed by this change.

## Recovery rules

Call receipt is durable before evaluation starts. Reconstructed dispatchers reserve all recorded receipt/decision call IDs. An interrupted call pauses its workflow even when it crashed before its first model result. Completed calls remain non-replayable, while their workflow can continue with refreshed evidence and a new ID.

Recovery treats a recorded classifier or human REJECT as a workflow stop, including a crash before the separate stop record. Pending challenges and unconsumed grants are discarded. Dispatch intent includes session identity. An intent without an outcome becomes `unknown` once, stops that workflow and never causes automatic execution. Recorded unknown outcomes retain the stop on later restarts. Execution exceptions now durably stop the workflow. Other workflows may continue. Legacy intent records lacking session identity cannot establish workflow-level recovery guarantees and need operator reconciliation before deployment.

The principal port currently has no retry/reconciliation UI. Interrupted workflows remain held until a later independently authenticated retry coordinator is implemented. A stopped/unknown workflow is not unlocked through an actor retry. This preserves the fail-closed contract while the recovery UI is absent.

## Clock and remaining gates

The subsequent [native-clock slice](native-clock-v1.md) supplies the default macOS clock; explicit injection remains for tests. This slice originally retained the explicit elapsed-clock dependency. Controlled-clock tests exercise deadline equality, suspend-sized jumps and backwards readings; this is not a verified native sleep-aware clock. Native suspend/reboot semantics, OS isolation, principal authentication and rejection of actor computer-use access to the future UI remain required before deployment. Do not substitute wall time, silence or an agent-generated API response for these gates.

Offline tests cover facade separation, wrong principal, exactly-once effects under duplicate decisions, shutdown during active dispatch, process contention, stale locks, unsafe file layouts, journal replacement, interrupted evaluation, rejection crash prefixes, unknown effects, expired challenges and restart replay. They run only sentinel callbacks and fake backends. The legacy hook/harness remains unchanged; MLX, training and live trials remain deferred.
