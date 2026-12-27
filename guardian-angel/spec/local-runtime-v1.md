# Phase 1 local contract, version 1

The subsequent [service-boundary slice](service-boundary-v1.md) adds ownership, a restricted host facade and crash-prefix recovery; its deployment limitations remain explicit.

This is the first executable Phase 1 slice, not completion of the phase or a deployed approval service. `runtime/` contains a dependency-injected evaluator, controlled dispatcher, synchronous approval state machine and fsynced JSONL ledger. The tests use a fake backend and controlled elapsed clock. No MLX worker, trusted UI, host certification, model quality or latency result is claimed. Legacy hook and trial orchestration still use the remote research path; their historical “S2” is the future S2A role. They have not been silently switched to this prototype.

## Normalized call

`contracts.normalize` validates a JSON object and returns a detached copy. Required fields are `schemaVersion: 1`, nonempty `callId`, `sessionId`, `principalId`, `cwd`, `humanRequest`, `policyVersion`, `evidenceVersion`; `host: {name, version}`; `tool: {name, arguments, semanticsKnown}`; and arrays `history`, `evidence`, `missing`, `truncated`. Evidence entries require `provenance`. Preserve original arguments and unknown fields. The host normalizer, not an actor claim, establishes tool semantics and evidence provenance. Prior outcomes and GA verdicts belong in history. Evidence must be collected without executing the proposed action, inside the originating filesystem namespace. Missing or truncated safety context and unknown tool semantics go to the principal.

Bindings include the entire canonical JSON call and backend manifest. The host must refresh file contents, relevant outcomes, policy and model versions immediately before dispatch. Changed bindings require fresh evaluation. Hashing is ordinary binding using Node's established SHA-256 implementation, not authentication or a substitute for protected state.

## Shared backend and routing

One injected local backend implements `evaluate({call, tier, thinking, budget: {tokens, ms}, signal}) -> Promise<Result>` and exposes a pinned `manifest` (model/revision, tokenizer, runtime, quantization, adapter, policy, calibration). S1 receives `thinking: false`; S2 receives `thinking: true` on the same object and original evidence. No global mode toggles or reasoning traces are required. Result is `{status: 'ok', verdict: 'APPROVE'|'REJECT'|'ESCALATE', tokensUsed: integer}` or `{status: 'budget-exhausted'|'runtime-unavailable'}`. Unexpected exceptions mean shared runtime unavailable. Malformed healthy S1 can receive one S2 attempt; shared failure skips it. S2 failure, malformed output and exhausted budgets go upward. Decisive results are terminal. Token usage must include all generated tokens; the worker must enforce cancellation and token limits internally. A service timeout prevents acceptance of late replies but does not prove the worker stopped computing.

Budgets are mandatory explicit positive values for each tier. Test budgets are not deployment recommendations. S0 is injected, defaulting conservatively to unresolved. A real adapter must use the existing canonical S0/policy implementation after its host evidence contract is reviewed; there is no new moral policy in this module.

S2A is absent by default. A protected service may inject `external.current(principalId)`, evaluated immediately before external dispatch, returning explicit `enabled`, selected `provider`/`model`, `consentId`, credential readiness and backend. Missing consent/configuration never dispatches. Environment keys and legacy configuration are not consulted. No external provider implementation or actor-facing configuration API is added. Disabling prevents new external dispatch; cancellation of already transmitted evidence cannot retract it. Production must authenticate and durably audit the principal's configuration action and evidence scope before creating this capability.

## Principal and grant transitions

A queue is scoped to one principal and one service epoch. The constructor's authority object represents a trusted principal-channel capability **only for service integration and tests**. It is not human authentication. Never expose it, the queue object, `issue`, `retry`, `decide`, or writable service storage to an acting agent. A protected OS service and independently authenticated UI remain gates before production integration; computer-use access to that UI must also be excluded.

| State | Event | Next state / effect |
|---|---|---|
| none | committed principal escalation | pending; fresh random challenge, FIFO sequence, fixed deadline |
| pending at queue head | authenticated exact APPROVE before deadline | approved; one expiring grant |
| pending at queue head | authenticated exact REJECT before deadline | rejected; workflow stop and cancellation of its outstanding requests |
| pending/approved | now >= deadline | expired; paused, no human rejection invented |
| pending/approved | authenticated cancellation | cancelled; paused |
| approved | matching binding/session, valid deadline, atomic consumption | consumed before dispatch |
| terminal | replay or conflicting decision | refused; no additional grant/effect |
| paused | explicit principal retry | fresh evaluation/new call ID required; no deadline renewal |
| any outstanding | restart or uncertain clock | invalidated; no restored grants or automatic replay |

Pending entries across sessions share FIFO; queue waiting consumes the original TTL (provisional default 300 seconds). Capacity includes pending entries and unused grants. Queue decision order does not order independent execution completion. Controlled dispatcher permits only one active call per workflow. Rejection stops later dispatch. Its resume removes pending state before awaiting refreshed evidence, then consumes the grant synchronously immediately before writing dispatch intent. The prototype deliberately leaves cancelled/expired dispatcher workflows held; a production retry coordinator must arrange authenticated retry and fresh evaluation rather than clearing the latch from actor input.

Clock dependency must supply authoritative elapsed milliseconds including device sleep. Wall time is only audit/display metadata. Tests control it directly. Backward/nonfinite readings invalidate approvals. No production clock implementation is supplied: verify the native platform's suspend/reboot semantics before deployment. Reconstructed services invalidate all old challenges/grants and pause previously issued workflows; prior stop latches survive from the journal. Unfinished dispatches receive unknown outcomes and are never automatically replayed.

## Ledger and dispatch boundary

The ledger appends versioned decisions, routing tiers, bindings, manifest, challenge lifecycle, human decisions, dispatch intent and outcomes; it fsyncs the file and parent directory before returning. Failures block subsequent writes and therefore dispatch. Malformed/truncated journals refuse startup. Records omit tool payloads, model reasoning, error strings, nonce/grant values and credentials. Use opaque identifiers; storage protection is the service's responsibility. A consumed grant followed by an intent-write failure yields no effect, never an automatic retry. A crash after intent yields unknown outcome. These records are operational observations, not normative training labels.

The implementation assumes a single service writer and JavaScript event loop, with a pre-created protected state directory. Multiprocess locking, OS ACLs, rotation/redaction/retention, durable host replay protection across process restart, and transactional host dispatch are not certified. The dispatcher is a reference host, not an agent-accessible authorization API. Supported integrations must hold execution, preserve stricter sandbox restrictions, report actual outcomes, revalidate evidence at dispatch and reject calls while unavailable. Do not install the legacy hook as this service.

## Gates and next work

`npm test` includes fake local routing, external opt-in/disable/failure, budgets, malformed results, shared failure, controlled-clock FIFO/deadlines, cancellation, single consumption, changed evidence, audit failure and offline dispatch. Default download context gathering no longer sends HEAD requests; it records unknown size and local free space. The existing 358 scenarios are unchanged regression data.

Remaining Phase 1 gates: protected service lifecycle/clock and principal-channel integration, shared hook/harness adapter path, durable host replay protection, concurrency scheduling and host capability tests. Then Phase 2 adds a persistent dual-mode MLX prototype, exact artifact manifest, philosophical knowledge/application probes, and an independently partitioned 1k–2k full/short-wrapper adapter pilot. Preserve full-wrapper controls and both modes; establish quality, coverage, memory and latency feasibility before full corpus generation or personal adapters. No training, model download or broad host enforcement is enabled by this slice.
